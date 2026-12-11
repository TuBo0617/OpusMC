#!/usr/bin/env python3
"""为 GitHub Pages 准备站点文件。

GitHub Pages 对单个文件有 100 MB 限制，而整页解压后有 ~97 MB（含内联音效），
加上 HTML 本身和 gzip 后仍然偏大，所以 Pages 站点采用和 Toy 包一样的做法：

    index.html   加载器（fetch payload.bin → 解压 → document.write 整页）
    payload.bin  整页 gzip

生成到 pages-dist/，再由 .github/workflows/pages.yml 发布。

用法：python3 pages/prepare.py
"""
import gzip
import os
import shutil
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "pages-dist")


def main():
    pkg = os.path.join(ROOT, "payload_pkg.zip")
    if not os.path.isfile(pkg):
        # 仓库里不放构建产物：先按顺序构建
        import subprocess
        for cmd in (["python3", os.path.join(ROOT, "tools", "rebuild_from_release.py")],
                    ["python3", os.path.join(ROOT, "pack_for_toy.py")]):
            print("+", " ".join(cmd))
            subprocess.run(cmd, cwd=ROOT, check=True)
    if not os.path.isfile(pkg):
        sys.exit("构建失败：没有生成 payload_pkg.zip")
    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(OUT)

    with zipfile.ZipFile(pkg) as z:
        idx = z.read("index.html")
        payload = z.read("payload.bin")
        open(os.path.join(OUT, "index.html"), "wb").write(idx)
        open(os.path.join(OUT, "payload.bin"), "wb").write(payload)
        for name in z.namelist():
            if name.startswith("js/") and not name.endswith("/"):
                os.makedirs(os.path.join(OUT, os.path.dirname(name)), exist_ok=True)
                open(os.path.join(OUT, name), "wb").write(z.read(name))
        # 包体在 CDN 上的地址（没有它加载器就只用同源 payload.bin）
        if "payload.src.js" in z.namelist():
            open(os.path.join(OUT, "payload.src.js"), "wb").write(z.read("payload.src.js"))

    # 音效：事件表 + sounds/sfx/*.m4a（Toy 包用的是空占位，这里补上真的；
    # 站点上 audio.js 先加载 js/sound_events.js，每个音效第一次播放才 fetch 对应的 m4a）
    sfx_js = os.path.join(ROOT, "tools", "build_sound_events.py")
    if os.path.isfile(sfx_js):
        import subprocess
        r = subprocess.run([sys.executable, sfx_js, OUT], capture_output=True, text=True)
        if r.returncode:
            print("音效生成失败：", r.stdout[-400:], r.stderr[-400:])
        else:
            print(r.stdout.strip())

    page = gzip.decompress(payload)
    print("站点文件：index.html %.1f KB，payload.bin %.1f MB（解压后整页 %.1f MB）" % (
        len(idx) / 1024, len(payload) / 1048576, len(page) / 1048576))
    print("输出目录：", OUT)


if __name__ == "__main__":
    main()
