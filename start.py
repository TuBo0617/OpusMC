#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""OpusMC 启动器

仓库里 index.html 只是加载器，游戏本体在 payload.bin（构建产物，不进 git）。
本脚本负责：确保游戏包就位（缺失时从 Release 下载）→ 把包内品牌统一成 OpusMC
→ 起一个禁用缓存的本地静态服务器 → 打开浏览器。

用法：
    python start.py                 # 一键启动（默认端口 8765）
    python start.py 9000            # 指定端口
    python start.py --no-browser    # 只起服务器
    python start.py --keep-brand    # 不修改下载包里的 TinyMC 字样
    python start.py --refetch       # 重新下载游戏包（覆盖本地）
    python start.py --host 0.0.0.0  # 局域网（手机）可访问
"""

import argparse
import gzip
import http.server
import os
import re
import shutil
import socket
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
import zipfile

ROOT = os.path.dirname(os.path.abspath(__file__))
PKG_DIR = os.path.join(ROOT, "payload_pkg")
PKG_ZIP = os.path.join(ROOT, "payload_pkg.zip")
MARKER = os.path.join(PKG_DIR, ".opusmc_rebranded")
LOCAL_PAYLOAD = os.path.join(ROOT, "payload.bin")

RELEASE_URLS = [
    "https://github.com/AuroraGamesStudio/OpusMC/releases/download/v1.0.0/payload_pkg.zip",
    # 上游仓库（改名前的原始地址）：自己的仓库还没发 Release 时用它兜底
    "https://github.com/AuroraGamesStudio/TinyMC/releases/download/v1.0.0/payload_pkg.zip",
]
MIRROR_PREFIX = "https://ghfast.top/"
DEFAULT_PROXY = "http://127.0.0.1:7890"

DEFAULT_PORT = 8765
PORT_RANGE = 50
REBRAND_TAG = "opusmc-brand-v1"

NAME_RE = re.compile(r"[Tt][Ii][Nn][Yy][Mm][Cc]|YYMC|yymc")
B64_CHAR = re.compile(r"[A-Za-z0-9+/=]")


# ---------------------------------------------------------------- 控制台


def init_console():
    """Windows 控制台显示中文 + 行缓冲，双击运行时也能实时看到进度。"""
    if os.name == "nt":
        try:
            import ctypes

            kernel32 = ctypes.windll.kernel32
            kernel32.SetConsoleOutputCP(65001)
            kernel32.SetConsoleCP(65001)
        except Exception:
            pass
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
        except Exception:
            pass


def log(msg):
    print(msg, flush=True)


# ---------------------------------------------------------------- 品牌替换


def brand_of(word):
    if word == "YYMC":
        return "OpusMC"
    if word == "yymc":
        return "opusmc"
    if word.isupper():
        return "OPUSMC"
    if word.islower():
        return "opusmc"
    return "OpusMC"


def _in_base64(text, start, end, min_len=120):
    """串是否落在一大段 base64 里（那里改字会毁掉贴图/音效数据）。"""
    a = start
    while a > 0 and B64_CHAR.match(text[a - 1]):
        a -= 1
    b = end
    while b < len(text) and B64_CHAR.match(text[b]):
        b += 1
    return b - a > min_len


def rebrand(text):
    out, pos, done, skipped = [], 0, 0, 0
    for m in NAME_RE.finditer(text):
        if _in_base64(text, m.start(), m.end()):
            skipped += 1
            continue
        out.append(text[pos:m.start()])
        out.append(brand_of(m.group(0)))
        pos = m.end()
        done += 1
    out.append(text[pos:])
    return "".join(out), done, skipped


def rebrand_pkg():
    """把下载包里的文字统一成 OpusMC（index.html 与 gzip 过的 payload.bin）。"""
    total, skipped_all = 0, 0

    idx = os.path.join(PKG_DIR, "index.html")
    if os.path.isfile(idx):
        text = open(idx, encoding="utf-8", errors="strict").read()
        new, done, skipped = rebrand(text)
        if done:
            open(idx, "w", encoding="utf-8", newline="").write(new)
        total += done
        skipped_all += skipped

    payload = os.path.join(PKG_DIR, "payload.bin")
    if os.path.isfile(payload):
        raw = open(payload, "rb").read()
        if raw[:2] == b"\x1f\x8b":
            page = gzip.decompress(raw).decode("utf-8")
            new, done, skipped = rebrand(page)
            total += done
            skipped_all += skipped
            if done:
                tmp = payload + ".tmp"
                with open(tmp, "wb") as f:
                    f.write(gzip.compress(new.encode("utf-8"), compresslevel=6, mtime=0))
                os.replace(tmp, payload)
        else:
            log("  ! payload.bin 不是 gzip，跳过品牌替换")

    with open(MARKER, "w", encoding="utf-8") as f:
        f.write(REBRAND_TAG + "\n")
    log("  品牌替换：%d 处（跳过 base64 资源段 %d 处）" % (total, skipped_all))


def rebranded():
    try:
        return open(MARKER, encoding="utf-8").read().strip() == REBRAND_TAG
    except OSError:
        return False


# ---------------------------------------------------------------- 下载


def _download(url, proxy=None, timeout=60):
    handlers = []
    if proxy:
        handlers.append(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    opener = urllib.request.build_opener(*handlers)
    opener.addheaders = [("User-Agent", "OpusMC-launcher/1.0")]
    with opener.open(url, timeout=timeout) as resp, open(PKG_ZIP, "wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        got, last = 0, 0.0
        while True:
            chunk = resp.read(1 << 20)
            if not chunk:
                break
            out.write(chunk)
            got += len(chunk)
            now = time.time()
            if total and now - last > 0.5:
                last = now
                pct = got * 100.0 / total
                log("\r  下载中 %5.1f%%  %6.1f / %.1f MB" % (pct, got / 1048576, total / 1048576))
        log("\r  下载完成 %6.1f MB%s" % (got / 1048576, " " * 20))


def fetch_pkg(proxy):
    """对每个候选地址依次尝试：代理 → 镜像 → 直连。"""
    last_err = None
    for url in RELEASE_URLS:
        attempts = []
        if proxy:
            attempts.append(("代理 %s" % proxy, url, proxy))
        attempts.append(("镜像 ghfast.top", MIRROR_PREFIX + url, None))
        attempts.append(("直连 GitHub", url, None))
        for label, target, px in attempts:
            log("  尝试%s ..." % label)
            if os.path.exists(PKG_ZIP):
                os.remove(PKG_ZIP)
            try:
                _download(target, px, timeout=45)
                if zipfile.is_zipfile(PKG_ZIP):
                    return
                last_err = "%s 返回的不是 zip" % label
            except (urllib.error.URLError, OSError, ValueError) as exc:
                last_err = "%s 失败：%s" % (label, exc)
                log("    失败：%s" % exc)
    raise SystemExit(
        "\n下载游戏包失败（%s）。\n"
        "可以手动下载后放到仓库根目录：\n  %s\n"
        "然后重新运行本脚本。或用 --proxy 指定代理。\n" % (last_err, RELEASE_URLS[1])
    )


def extract_pkg():
    if os.path.isdir(PKG_DIR):
        shutil.rmtree(PKG_DIR, ignore_errors=True)
    os.makedirs(PKG_DIR, exist_ok=True)
    with zipfile.ZipFile(PKG_ZIP) as z:
        z.extractall(PKG_DIR)
    log("  已解压到 payload_pkg/")


def prefer_local_payload():
    """本地服务时把包体地址写成本地：payload_pkg/ 就在本机，绕去 CDN 反而慢得多。"""
    src = os.path.join(PKG_DIR, "payload.src.js")
    body = (
        "/* 本地服务：包体就在同目录，直接用（CDN 留给线上页面） */\n"
        'window.PAYLOAD_SRC = { ver: "local", file: "payload.bin", urls: ["payload.bin"] };\n'
    )
    try:
        with open(src, "w", encoding="utf-8") as f:
            f.write(body)
    except OSError:
        pass


def sync_skins():
    """把 src/js/skins_data.js 同步进正在服务的包。

    Release 包里的 js/skins_data.js 是空占位（上游不带预设皮肤），本地改了预设之后
    光下载包是看不到的；这里每次启动都从源码覆盖一份，保持和服务的一致。
    """
    src = os.path.join(ROOT, "src", "js", "skins_data.js")
    if not os.path.isfile(src):
        return
    dst = os.path.join(PKG_DIR, "js", "skins_data.js")
    try:
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(src, dst)
        log("  预设皮肤：已同步 src/js/skins_data.js（%.1f KB）" % (os.path.getsize(src) / 1024))
    except OSError as e:
        log("  预设皮肤同步失败：%s" % e)


def ensure_pkg(args):
    """确保 payload_pkg/ 就位：本地构建产物优先，其次 Release 包，必要时改品牌。"""
    if args.refetch:
        if os.path.isdir(PKG_DIR):
            shutil.rmtree(PKG_DIR, ignore_errors=True)
        if os.path.exists(PKG_ZIP):
            os.remove(PKG_ZIP)

    pkg_payload = os.path.join(PKG_DIR, "payload.bin")

    # 1) 本地有自己构建的整页（tools/rebuild_from_release.py 的产物）→ 打包成 payload_pkg
    if os.path.isfile(LOCAL_PAYLOAD):
        stale = (not os.path.isfile(pkg_payload)) or \
                os.path.getmtime(LOCAL_PAYLOAD) > os.path.getmtime(pkg_payload)
        if stale:
            log("发现本地 payload.bin，重新打包 payload_pkg/ ...")
            import subprocess

            rc = subprocess.run([sys.executable, os.path.join(ROOT, "pack_for_toy.py")], cwd=ROOT).returncode
            if rc != 0:
                raise SystemExit("打包失败，payload.bin 可能不完整；先跑 python tools/rebuild_from_release.py")
            if not args.keep_brand:
                with open(MARKER, "w", encoding="utf-8") as f:
                    f.write(REBRAND_TAG + "\n")
        prefer_local_payload()
        sync_skins()
        return PKG_DIR

    # 2) 没有本地产物 → 用 Release 包
    if not os.path.isfile(pkg_payload):
        log("本地没有游戏包，开始获取 payload_pkg.zip ...")
        fetch_pkg(args.proxy)
        extract_pkg()

    if args.keep_brand:
        prefer_local_payload()
        sync_skins()
        return PKG_DIR

    if not rebranded():
        log("首次运行：把游戏包里的品牌统一为 OpusMC（约需 10-20 秒）")
        rebrand_pkg()
    prefer_local_payload()
    sync_skins()
    return PKG_DIR


# ---------------------------------------------------------------- 服务器


sys.path.insert(0, os.path.join(ROOT, "tools"))
import p2p_signal  # noqa: E402  （联机信令：tools/p2p_signal.py，纯标准库）


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        kwargs["directory"] = SERVE_DIR
        super().__init__(*args, **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Pragma", "no-cache")
        self.send_header("Expires", "0")
        super().end_headers()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/api/p2p/has":
            code = ""
            if "?" in self.path:
                from urllib.parse import parse_qs
                code = (parse_qs(self.path.split("?", 1)[1]).get("code") or [""])[0]
            body = b'{"has": %s}' % (b"true" if p2p_signal.room_has(code) else b"false")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)
            return
        if path == "/p2p" and self.headers.get("Upgrade", "").lower() == "websocket":
            p2p_signal.serve(self)   # 接管连接，直到对端断开才返回
            return
        super().do_GET()

    def log_message(self, *args):
        pass


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = False


SERVE_DIR = ROOT


def find_free_port(start, host):
    exclusive = getattr(socket, "SO_EXCLUSIVEADDRUSE", None)
    for port in range(start, start + PORT_RANGE):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if exclusive is not None:
                sock.setsockopt(socket.SOL_SOCKET, exclusive, 1)
            try:
                sock.bind((host, port))
            except OSError:
                continue
            return port
    raise SystemExit("找不到可用端口（%d-%d 都被占用）。" % (start, start + PORT_RANGE - 1))


def lan_ip():
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except Exception:
        return None


def main():
    global SERVE_DIR
    init_console()

    parser = argparse.ArgumentParser(description="启动 OpusMC 本地服务器")
    parser.add_argument("port_pos", nargs="?", type=int, default=None, help="端口号")
    parser.add_argument("--port", type=int, default=None, help="端口号，默认 %d" % DEFAULT_PORT)
    parser.add_argument("--host", default="0.0.0.0",
                        help="监听地址，默认 0.0.0.0（同一局域网的设备也能打开、进房间）；只想本机用就传 127.0.0.1")
    parser.add_argument("--proxy", default=DEFAULT_PROXY, help="下载用代理，默认 %s，传空串则不用" % DEFAULT_PROXY)
    parser.add_argument("--no-browser", action="store_true", help="不打开浏览器")
    parser.add_argument("--keep-brand", action="store_true", help="保留下载包里的原始品牌字样")
    parser.add_argument("--refetch", action="store_true", help="重新下载游戏包")
    args = parser.parse_args()

    SERVE_DIR = ensure_pkg(args)
    prefer_local_payload()  # 本机服务一律用同源的包体（打包脚本写的是 CDN 地址，别绕外网）

    if not os.path.isfile(os.path.join(SERVE_DIR, "index.html")):
        raise SystemExit("缺少 index.html：%s" % SERVE_DIR)

    wanted = args.port or args.port_pos or DEFAULT_PORT
    port = find_free_port(wanted, args.host)
    if port != wanted:
        log("端口 %d 已被占用，改用 %d。" % (wanted, port))

    try:
        server = Server((args.host, port), QuietHandler)
    except OSError as exc:
        raise SystemExit("启动服务器失败：%s" % exc)

    shown = "127.0.0.1" if args.host in ("0.0.0.0", "", "::") else args.host
    url = "http://%s:%d/" % (shown, port)

    log("=" * 50)
    log("  OpusMC 已启动")
    log("  地址: %s" % url)
    if args.host in ("0.0.0.0", "", "::"):
        ip = lan_ip()
        if ip:
            log("  局域网: http://%s:%d/  （手机等设备可访问）" % (ip, port))
    log("  目录: %s" % os.path.relpath(SERVE_DIR, ROOT))
    payload_path = os.path.join(SERVE_DIR, "payload.bin")
    if os.path.isfile(payload_path):
        log("  首次加载约 %.0f MB（音效按需从资源镜像下载）" % (os.path.getsize(payload_path) / 1048576))
    log("  联机: 房间里开（暂停菜单 → 开房间），朋友用同一地址打开页面、输邀请码进来")
    log("  Ctrl+C 停止")
    log("=" * 50)

    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        log("\n已停止。")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
