#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""程序生成脆冰的四级开裂贴图（brittle_ice_1..3），接进图集。

官方 26.4 的 brittle_ice_0..3.png 拿不到（没有 jar），这里以现有的 brittle_ice 为底，
按「同一组裂纹逐级累积」画上去：1 级 3 条、2 级再加 4 条、3 级再铺满细碎裂纹。

裂纹画成 1 像素宽的浅白细线 + 少量深蓝断口，从中心往边缘裂，带分叉——16×16 的像素画风，
逐级累积，看起来是同一块冰在一点点裂开。

用法：python3 tools/gen_brittle_cracks.py
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
from PIL import Image  # noqa: E402

W = H = 16
CX, CY = 8, 8
LIGHT = (240, 250, 255, 228)
DARK = (104, 138, 194, 210)


def line(px, x0, y0, x1, y1, col):
    """Bresenham，1 像素宽。"""
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        if 0 <= x0 < W and 0 <= y0 < H:
            px[x0, y0] = col
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy


def crack(px, rng, ang, length, branch=2):
    """从中心附近往 ang 方向裂一条，带随机折线；再分叉两条短的。"""
    x, y = CX + rng.uniform(-1, 1), CY + rng.uniform(-1, 1)
    pts = [(x, y)]
    walked = 0.0
    a = ang
    while walked < length:
        step = rng.uniform(1.2, 2.6)
        a += rng.uniform(-0.45, 0.45)
        x += math.cos(a) * step
        y += math.sin(a) * step
        walked += step
        pts.append((x, y))
    for i in range(len(pts) - 1):
        (x0, y0), (x1, y1) = pts[i], pts[i + 1]
        line(px, int(round(x0)), int(round(y0)), int(round(x1)), int(round(y1)), LIGHT)
        # 断口阴影只画隔一个的格子，避免整条变粗
        if i % 3 == 1:
            line(px, int(round(x0)) + 1, int(round(y0)) + 1, int(round(x1)) + 1, int(round(y1)) + 1, DARK)
    # 分叉
    for _ in range(branch):
        if len(pts) < 3:
            break
        bx, by = pts[rng.randrange(1, len(pts) - 1)]
        ba = a + rng.choice([-1, 1]) * rng.uniform(0.6, 1.2)
        bl = rng.uniform(1.5, 3.2)
        line(px, int(round(bx)), int(round(by)), int(round(bx + math.cos(ba) * bl)), int(round(by + math.sin(ba) * bl)), LIGHT)


def main():
    a = atlas.load()
    base = atlas.get(a, "brittle_ice")
    rng = random.Random(20261210)

    # 每一级新添的裂纹：角度分散，长度依次变短（越裂越碎）
    stages = [
        [(0.3, 7.5), (2.4, 8.5), (4.3, 7.0)],
        [(1.2, 6.0), (3.3, 6.5), (5.1, 5.5), (0.9, 5.0)],
        [(2.0, 4.0), (4.8, 4.5), (5.9, 4.0), (1.7, 3.5), (3.9, 4.0), (0.1, 3.0)],
    ]

    for stage in range(1, 4):
        im = base.copy()
        px = im.load()
        for s in stages[:stage]:
            for ang, ln in s:
                crack(px, rng, ang, ln)
        atlas.add(a, "brittle_ice_%d" % stage, im)
    atlas.save(a)
    print("已写入 brittle_ice_1..3，count =", a["count"])


if __name__ == "__main__":
    main()
