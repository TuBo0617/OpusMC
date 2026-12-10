#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""程序生成 26.3 的书架蘑菇贴图（小 / 大两态），接进图集。

26.3 的 jar 拿不到。书架蘑菇是一种长在树干上的橙色架状菌（类似硫磺菌），画法：
一截棕色菌柄 + 一到两层橙色菌盖（顶面亮、底面暗、边缘深），小态一层架，大态两层更宽。

用法：python3 tools/gen_shelf_mushroom.py
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
from PIL import Image  # noqa: E402

W = H = 16
STEM = (150, 108, 74)
STEM_DK = (118, 84, 58)
CAP_TOP = (232, 148, 58)
CAP_SIDE = (198, 116, 44)
CAP_DK = (156, 88, 36)


def blank():
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    return im, im.load()


def stem(px, x0, x1, y0, y1):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            px[x, y] = STEM if x == x0 else STEM_DK


def cap(px, y0, y1, x0, x1, lip=True):
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            if y == y0:
                px[x, y] = CAP_TOP
            elif y == y1:
                px[x, y] = CAP_DK
            else:
                px[x, y] = CAP_SIDE
    if lip:
        # 菌盖边缘往回收一点，看得出是一层"架子"
        for x in range(x0, x1 + 1):
            px[x, y1] = CAP_DK if (x + y1) % 3 else CAP_SIDE


def main():
    a = atlas.load()

    # 小态：短柄 + 一层架
    im, px = blank()
    stem(px, 7, 8, 10, 15)
    cap(px, 8, 10, 3, 12)
    atlas.add(a, "shelf_mushroom_small", im)

    # 大态：长柄 + 两层架，上层更宽
    im, px = blank()
    stem(px, 7, 8, 6, 15)
    cap(px, 4, 6, 2, 13)
    cap(px, 9, 11, 4, 11)
    atlas.add(a, "shelf_mushroom_large", im)

    atlas.save(a)
    print("已写入 shelf_mushroom_small / large，count =", a["count"])


if __name__ == "__main__":
    main()
