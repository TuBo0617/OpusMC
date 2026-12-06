#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 Release 的整页包重建 payload.bin（不依赖 payload.original.bin）。

官方 build_payload.py 需要上游已删除的原始外壳（里面有「粉丝修复补丁」那一段），
干净 clone 跑不通。本脚本换了个等价做法：把 Release 里已经构建好的整页当作外壳，

  1. 取出整页（本地 payload_pkg/ 或 payload.bin，都没有就从 Release 下载）；
  2. 把整页里残留的旧品牌名（TinyMC / YYMC / yymc）统一刷成 OpusMC，跳过 base64 段；
  3. 按页面里 `/* ==== 名字 ==== */` 标记，用 src/ 下同名文件替换每一段（97 个 js + 7 个 misc）；
  4. 校验段数与被替换内容，gzip 后写回 payload.bin。

音效内联块原样保留（它本来就在整页里），所以不用重新打包 4299 个音频文件。

用法：
    python3 tools/rebuild_from_release.py                  # 本地有 payload_pkg/payload.bin 就直接用
    python3 tools/rebuild_from_release.py --download       # 强制从 Release 下载外壳
    python3 tools/rebuild_from_release.py --page shell.html
"""

import argparse
import gzip
import os
import re
import sys
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from build_payload import MARKER, MISC_ORDER, SRC, rebrand  # noqa: E402

OUT = os.path.join(ROOT, "payload.bin")
PKG_PAYLOAD = os.path.join(ROOT, "payload_pkg", "payload.bin")
PKG_ZIP = os.path.join(ROOT, "payload_pkg.zip")
CACHE = os.path.join(ROOT, "payload.original.bin")  # 可选：本地缓存的外壳页面

RELEASE_URLS = [
    "https://github.com/TuBo0617/OpusMC/releases/download/v1.0.0/payload_pkg.zip",
    "https://github.com/AuroraGamesStudio/TinyMC/releases/download/v1.0.0/payload_pkg.zip",
]
EXPECT_MARKERS = 104
EXPECT_JS = 97
EXPECT_MISC = 7


def log(msg):
    print(msg, flush=True)


def read_page(args):
    """返回 (来源说明, 整页 HTML 文本)。"""
    if args.page:
        raw = open(args.page, "rb").read()
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        return args.page, raw.decode("utf-8")

    if not args.download:
        for path in (PKG_PAYLOAD, OUT, CACHE):
            if os.path.isfile(path):
                raw = open(path, "rb").read()
                if raw[:2] == b"\x1f\x8b":
                    raw = gzip.decompress(raw)
                return path, raw.decode("utf-8")

    if os.path.isfile(PKG_ZIP) and not args.download:
        with zipfile.ZipFile(PKG_ZIP) as z:
            raw = z.read("payload.bin")
        return PKG_ZIP, gzip.decompress(raw).decode("utf-8")

    last = None
    for url in RELEASE_URLS:
        try:
            log("下载外壳：%s" % url)
            req = urllib.request.Request(url, headers={"User-Agent": "OpusMC-build/1.0"})
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = resp.read()
            if zipfile.is_zipfile(__import__("io").BytesIO(data)):
                with zipfile.ZipFile(__import__("io").BytesIO(data)) as z:
                    raw = z.read("payload.bin")
            else:
                raw = data
            if raw[:2] == b"\x1f\x8b":
                raw = gzip.decompress(raw)
            return url, raw.decode("utf-8")
        except Exception as exc:  # noqa: BLE001
            last = exc
            log("  失败：%s" % exc)
    sys.exit("拿不到外壳页面（最后一次错误：%s）" % last)


def build(page):
    markers = list(MARKER.finditer(page))
    if len(markers) != EXPECT_MARKERS:
        sys.exit("页面里的分段标记数量异常：%d（应为 %d）" % (len(markers), EXPECT_MARKERS))
    js_count = sum(1 for m in markers if m.group(1).startswith("js/"))
    if js_count != EXPECT_JS:
        sys.exit("js 段数异常：%d（应为 %d）" % (js_count, EXPECT_JS))

    pieces, pos, misc_i = [], 0, 0
    for m in markers:
        start = m.end()
        end = page.find("</script>", start)
        if end < 0:
            sys.exit("%s：段尾找不到 </script>" % m.group(1))
        pieces.append(page[pos:start])
        name = m.group(1)
        if name.startswith("js/"):
            rel = name
        else:
            if misc_i >= len(MISC_ORDER):
                sys.exit("misc 段多于 MISC_ORDER 条目")
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        path = os.path.join(SRC, rel)
        if not os.path.isfile(path):
            sys.exit("缺少源文件：%s" % rel)
        body = open(path, encoding="utf-8").read().rstrip("\n") + "\n"
        if "</script>" in body:
            sys.exit("%s 里有 </script>，无法内联" % rel)
        pieces.append(body)
        pos = end
    pieces.append(page[pos:])
    return "".join(pieces), misc_i


def main():
    ap = argparse.ArgumentParser(description="从 Release 整页重建 payload.bin")
    ap.add_argument("--page", help="直接用这个整页文件当外壳")
    ap.add_argument("--download", action="store_true", help="强制从 Release 下载外壳")
    ap.add_argument("--out", default=OUT, help="输出的 payload.bin 路径")
    args = ap.parse_args()

    src, page = read_page(args)
    log("外壳来源：%s（%.1f MB）" % (src, len(page) / 1048576))

    page, n, skipped = rebrand(page)
    log("外壳品牌统一为 OpusMC：%d 处（跳过 base64 段 %d 处）" % (n, skipped))

    new_page, misc_used = build(page)
    if misc_used != EXPECT_MISC:
        sys.exit("misc 段数异常：%d（应为 %d）" % (misc_used, EXPECT_MISC))

    # 自检：重新解析新页面，逐段与 src 比对
    checks = list(MARKER.finditer(new_page))
    if len(checks) != EXPECT_MARKERS:
        sys.exit("自检失败：新页面分分数 %d" % len(checks))
    misc_i = 0
    for m in checks:
        start = m.end()
        end = new_page.find("</script>", start)
        name = m.group(1)
        if name.startswith("js/"):
            rel = name
        else:
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        want = open(os.path.join(SRC, rel), encoding="utf-8").read().rstrip("\n")
        if new_page[start:end].rstrip("\n") != want:
            sys.exit("自检失败：%s 段内容与源文件不一致" % rel)
    log("自检通过：%d 段（%d js + %d misc）与 src/ 一致" % (EXPECT_MARKERS, EXPECT_JS, EXPECT_MISC))

    data = gzip.compress(new_page.encode("utf-8"), compresslevel=6)
    with open(args.out, "wb") as f:
        f.write(data)
    log("已写出 %s：%.2f MB（整页 %.1f MB）" % (
        os.path.relpath(args.out, ROOT), len(data) / 1048576, len(new_page) / 1048576))

    title = re.search(r"<title>(.*?)</title>", new_page)
    log("页面标题：%s" % (title.group(1) if title else "（无）"))


if __name__ == "__main__":
    main()
