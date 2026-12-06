#!/usr/bin/env python3
"""把当前 payload.bin + index.html 打成 B站 Toy 可上传的多文件包。

Toy 平台要求解压后每个文件都 ≤ 1 MB：payload.bin 是 gzip 过的整页（约 13 MB）——
平台限制针对的是「解压后的 index.html」，payload.bin 只是一个资源文件，不会被当作页面解压，
所以这个方式可以用（最初就是这样部署的）。

包里包含：
  index.html     加载器（带进度接管）
  payload.bin    整页（gzip）
  js/*.js        几个可选资源的空占位（emoji 图集、预设皮肤、方块状态表、音效事件表）

用法：python3 pack_for_toy.py [--check]
"""
import gzip
import os
import re
import shutil
import subprocess
import sys
import zipfile

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "payload_pkg")
ZIP = os.path.join(BASE, "payload_pkg.zip")

# 只保留 JS 占位：平台审核会把 .webp 当图片检查（0 字节的 emoji.webp 被判“图片超过大小限制”），
# 所以不再提供 js/emoji.webp，游戏取不到它时自己改用系统 emoji。
PLACEHOLDERS = {
    "js/skins_data.js": "/* Toy: no preset skins */\n",
    "js/vstates_data.js": "/* Toy: no vanilla block states */\nwindow.VSTATES = window.VSTATES || {};\n",
    "js/sound_events.js": "/* Toy: no sound events */\n",
}


def check_loader(html):
    scripts = re.findall(r"<script>([\s\S]*?)</script>", html)
    problems = []
    for i, code in enumerate(scripts):
        tmp = os.path.join(BASE, ".loader_check.js")
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(code)
        r = subprocess.run(["node", "--check", tmp], capture_output=True, text=True)
        os.unlink(tmp)
        if r.returncode != 0:
            problems.append(f"第 {i + 1} 段脚本语法错误: {r.stderr.strip().splitlines()[:2]}")
    return problems


def main():
    idx = open(os.path.join(BASE, "index.html"), encoding="utf-8").read()
    raw = open(os.path.join(BASE, "payload.bin"), "rb").read()
    if raw[:2] != b"\x1f\x8b":
        sys.exit("payload.bin 不是 gzip")
    page = gzip.decompress(raw).decode("utf-8")
    problems = check_loader(idx)
    if problems:
        sys.exit("\n".join(problems))
    print(f"index.html {len(idx.encode())/1024:.1f} KB，payload.bin {len(raw)/1048576:.2f} MB，解压后整页 {len(page)/1048576:.1f} MB")
    if "<title>OpusMC</title>" not in page:
        sys.exit("payload 里的页面标题不对")
    if "opusmc-build" not in page:
        print("提示: payload 里没有构建号（旧包），仍然打包")

    if os.path.isdir(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, "js"))
    with open(os.path.join(OUT, "index.html"), "w", encoding="utf-8") as f:
        f.write(idx)
    shutil.copyfile(os.path.join(BASE, "payload.bin"), os.path.join(OUT, "payload.bin"))
    for name, data in PLACEHOLDERS.items():
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
            f.write(data)

    files = []
    for root, _, fs in os.walk(OUT):
        for f in sorted(fs):
            files.append(os.path.relpath(os.path.join(root, f), OUT))
    files.sort(key=lambda p: (p != "index.html", p != "payload.bin", p))

    tmp = ZIP + ".tmp"
    with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for rel in files:
            z.write(os.path.join(OUT, rel), rel)
    os.replace(tmp, ZIP)
    print(f"Toy 上传包: {os.path.basename(ZIP)} {os.path.getsize(ZIP)/1048576:.2f} MB，{len(files)} 个文件：")
    for rel in files:
        print(f"  {os.path.getsize(os.path.join(OUT, rel))/1024:9.1f} KB  {rel}")


if __name__ == "__main__":
    main()
