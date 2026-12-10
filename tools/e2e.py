#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""在沙箱里跑真 WebGL2 的端到端测试：起静态服务 → Xvfb → Chrome(Playwright) → 进世界 → 执行 JS。

背景（上一轮踩的坑）：
  * 无头 + SwiftShader 起不来 WebGL2（BindToCurrentSequence failed），必须 Xvfb + Mesa llvmpipe；
  * 无焦点窗口里按 Esc 会把界面退回 TitleScreen，所以不要走 UI/键盘，直接调 `game.createWorld()`；
  * `payload_pkg/payload.src.js` 要只列 payload.bin，否则会卡在 jsDelivr 下载；
  * Cache Storage 按 ver 命中，重建后必须换 ver，否则改了代码方块没注册。

用法：
    python3 tools/rebuild_from_release.py            # 先重建 payload.bin
    python3 tools/e2e.py --js /tmp/probe.js          # 进世界后执行 probe.js（表达式，返回值打印出来）
    python3 tools/e2e.py --js /tmp/probe.js --shot /tmp/shot.png --wait 4
    python3 tools/e2e.py --shell                    # 只进世界，留一个交互式 REPL（stdin 一行一个表达式）

probe.js 里可以用：game / world / player / BID / BLOCKS / w.setBlock 等（就是页面里的全局）。
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG = os.path.join(ROOT, "payload_pkg")
GL_ARGS = [
    "--no-sandbox",
    "--use-gl=angle",
    "--use-angle=gl",
    "--ignore-gpu-blocklist",
    "--disable-gpu-sandbox",
    "--mute-audio",
    "--window-size=1280,800",
    "--autoplay-policy=no-user-gesture-required",
]


def sh(cmd, **kw):
    return subprocess.Popen(cmd, shell=isinstance(cmd, str), stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT, **kw)


def ensure_payload(port):
    """payload_pkg 里要有 payload.bin，payload.src.js 只指向同源文件。"""
    src = os.path.join(ROOT, "payload.bin")
    dst = os.path.join(PKG, "payload.bin")
    if not os.path.exists(dst) or (os.path.exists(src) and os.path.getmtime(src) > os.path.getmtime(dst)):
        shutil.copyfile(src, dst)
    # ver 每次都变：否则 Cache Storage 命中旧包
    with open(os.path.join(PKG, "payload.src.js"), "w", encoding="utf-8") as f:
        f.write('window.PAYLOAD_SRC = { ver: "lt-%d", file: "payload.bin", urls: ["payload.bin"] };\n' % time.time())


def ensure_xvfb(display=":99"):
    if subprocess.call(["pgrep", "-f", "Xvfb %s" % display], stdout=subprocess.DEVNULL) != 0:
        sh("Xvfb %s -screen 0 1280x800x24" % display)
        time.sleep(1.0)


def ensure_server(port):
    out = subprocess.run(["bash", "-lc", "ss -lnt 2>/dev/null | grep -c ':%d '" % port], capture_output=True, text=True)
    if out.stdout.strip() in ("0", ""):
        sh([sys.executable, "-m", "http.server", str(port), "-d", PKG])
        time.sleep(0.8)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--js", help="要执行的 JS 表达式文件（进世界之后）")
    ap.add_argument("--shot", help="执行完截图存到这个路径")
    ap.add_argument("--port", type=int, default=8799)
    ap.add_argument("--seed", default="opus-test")
    ap.add_argument("--mode", default="creative")
    ap.add_argument("--wait", type=float, default=3.0, help="执行前额外等待秒数")
    ap.add_argument("--shell", action="store_true", help="执行完进入 REPL，逐行求值")
    args = ap.parse_args()

    ensure_payload(args.port)
    ensure_xvfb()
    ensure_server(args.port)
    # 必须在启动 Playwright 的 driver 之前设好：driver 会继承当时的环境，
    # 之后再改 os.environ 已经晚了（浏览器会报 Missing X server or $DISPLAY）
    os.environ["DISPLAY"] = ":99"

    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit("需要 playwright：sudo pip3 install playwright")

    url = "http://127.0.0.1:%d/?t=%d" % (args.port, time.time())
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            headless=False,
            args=GL_ARGS,
            env={**os.environ, "DISPLAY": ":99"},
        )
        page = browser.new_context(viewport={"width": 1280, "height": 800}).new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)
        # 等加载器把整页注入完
        page.wait_for_function("typeof game === 'object' && game.ui", timeout=90000)
        page.wait_for_timeout(1500)

        # 进世界：绕过 UI 与 Esc 的坑，直接建世界；再屏蔽「失焦自动暂停」
        # （Playwright 拿不到鼠标锁，pointerlockchange 会弹 PauseScreen，把界面和测试都搅乱）
        page.evaluate(
            """async ([seed, mode]) => {
              game.settings.onboarded = true;
              try { game.saveSettings(); } catch (e) {}
              window.__e2e = true;
              if (!game.ui.__e2ePatched) {
                game.ui.__e2ePatched = true;
                const open = game.ui.open.bind(game.ui);
                game.ui.open = s => {
                  if (window.__e2e && s && s.constructor && s.constructor.name === 'PauseScreen') return;
                  return open(s);
                };
              }
              await game.createWorld('e2e', seed, mode, false, { cheats: true });
              for (let i = 0; i < 160 && game.state !== 'play'; i++) await new Promise(r => setTimeout(r, 250));
              for (let i = 0; i < 40 && !game.world; i++) await new Promise(r => setTimeout(r, 250));
              if (game.ui.screen) { try { game.ui.close(); } catch (e) {} }
              await new Promise(r => setTimeout(r, 800));
              return game.state;
            }""",
            [args.seed, args.mode],
        )
        state = page.evaluate("game.state")
        if state != "play":
            print("!! 没进世界，state =", state, file=sys.stderr)
        page.wait_for_timeout(int(args.wait * 1000))

        if args.js:
            expr = open(args.js, encoding="utf-8").read()
            try:
                out = page.evaluate(expr)
                print(out if isinstance(out, str) else json.dumps(out, ensure_ascii=False, indent=1))
            except Exception as e:
                print("!! 求值失败:", e, file=sys.stderr)
                raise

        if args.shot:
            page.screenshot(path=args.shot)
            print("saved", args.shot)

        if args.shell:
            print("REPL（空行退出）")
            for line in sys.stdin:
                line = line.strip()
                if not line:
                    break
                try:
                    out = page.evaluate(line)
                    print(out if isinstance(out, str) else json.dumps(out, ensure_ascii=False))
                except Exception as e:
                    print("!", e)

        if errors:
            print("页面异常：", file=sys.stderr)
            for e in errors[:20]:
                print("  ", e, file=sys.stderr)
        browser.close()


if __name__ == "__main__":
    main()
