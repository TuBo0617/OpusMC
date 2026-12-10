#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""程序生成 26.3 的红色灌木贴图（red_shrub），接进图集。

26.3 的 jar 拿不到，官方的 red_shrub.png 也没有。红色灌木是一片红叶子的灌木，形制和蕨一样是
十字植物：拿 fern 的灰度底图（游戏里靠生物群系染色变绿），把灰度按 (208, 62, 44) 的暖红上色，
再按明度做一点橙/深红的变化，看起来就是一丛干枯的红叶。

用法：python3 tools/gen_red_shrub.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
from PIL import Image  # noqa: E402


def main():
    a = atlas.load()
    src = atlas.get(a, "fern")
    out = Image.new("RGBA", src.size, (0, 0, 0, 0))
    px, po = src.load(), out.load()
    for y in range(src.height):
        for x in range(src.width):
            r, g, b, al = px[x, y]
            if al == 0:
                continue
            # 灰度底图 → 暖红；亮的地方偏橙，暗的地方偏深红
            v = max(r, g, b) / 255.0
            nr = int(168 + 62 * v)
            ng = int(30 + 34 * v * v)
            nb = int(24 + 26 * v * v)
            po[x, y] = (min(255, nr), ng, nb, al)
    atlas.add(a, "red_shrub", out)
    atlas.save(a)
    print("已写入 red_shrub，count =", a["count"])


if __name__ == "__main__":
    main()
