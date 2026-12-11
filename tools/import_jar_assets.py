#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从官方客户端 jar 里取贴图，接进图集（assets.js）。

没有官方贴图时才有 tools/gen_*.py 那套程序生成；有 jar 就用这个，一比一还原。

用法：
    python3 tools/import_jar_assets.py client-26.4.jar \
        block/brittle_ice_0 block/brittle_ice_1 ... \
        --as brittle_ice_0=block/brittle_ice_0
"""
import argparse
import io
import os
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
from PIL import Image  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("jar")
    ap.add_argument("--as", dest="pairs", action="append", default=[], help="图集名=jar 内路径（textures 下）")
    ap.add_argument("--only", nargs="*", help="只导入这些（textures 下的相对路径），名字取文件名")
    args = ap.parse_args()

    pairs = []
    for spec in args.pairs:
        name, _, path = spec.partition("=")
        pairs.append((name, path))
    for p in args.only or []:
        pairs.append((os.path.splitext(os.path.basename(p))[0], p))
    if not pairs:
        sys.exit("没有要导入的贴图")

    z = zipfile.ZipFile(args.jar)
    a = atlas.load()
    for name, rel in pairs:
        rel = rel.strip("/")
        full = "assets/minecraft/textures/" + rel
        if not full.endswith(".png"):
            full += ".png"
        try:
            data = z.read(full)
        except KeyError:
            print("!! jar 里没有", full)
            continue
        im = Image.open(io.BytesIO(data)).convert("RGBA")
        if im.size != (16, 16):
            # 26.3 起有些方块贴图是 32/64 像素的高清图；图集是 16 像素一格，
            # 用 BOX 正好按 2x/4x 平均缩到 16（不是 2 的整数倍就退 LANCZOS）
            w, h = im.size
            if w % 16 == 0 and h % 16 == 0:
                # 32/64 像素的像素画：用 NEAREST 取样而不是 BOX 平均 —— 平均会把门框、
                # 告示牌的线条糊成一团纯色（白杨木的门第一版就是这样，看着像一块木板）
                im = im.resize((16, 16), Image.NEAREST)
            else:
                im = im.resize((16, 16), Image.LANCZOS)
            print("   （%dx%d 缩到 16x16）" % (w, h))
        idx = atlas.add(a, name, im)
        print("%-24s -> %d  (%s)" % (name, idx, full))
    atlas.save(a)
    print("图集已更新，count =", a["count"])


if __name__ == "__main__":
    main()
