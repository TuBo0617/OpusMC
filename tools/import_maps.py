#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 26.3 的探险家地图贴图接进图集，并把地图标记（decoration）写进 etex.js。

* 物品贴图：jar 的 textures/item/<name>.png → assets.js 图集里的 i_<name>
* 地图标记：jar 的 textures/map/decorations/<name>.png → etex.js 的 "map/decorations/<name>"
  （etex.js 是生成文件，这里按“追加一段 IIFE”的方式加，和 26.4 的写法一致）

用法： python tools/import_maps.py client-26.3.jar
可以反复跑：已经存在的图块只覆盖内容，已存在的标记跳过。
"""
import argparse
import base64
import io
import os
import re
import sys
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
from PIL import Image  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ETEX = os.path.join(ROOT, 'src', 'js', 'etex.js')
MARK = '// ---- 26.3 Wilderness Bound: 探险家地图的标记（tools/import_maps.py 从官方 jar 取）'

ITEMS = [
    'abandoned_camp_map',
    'buried_ancient_city_map',
    'buried_mineshaft_map',
    'buried_treasure_map',
    'buried_trial_chambers_map',
    'desert_pyramid_map',
    'desert_village_map',
    'jungle_pyramid_map',
    'ocean_monument_map',
    'plains_village_map',
    'savanna_village_map',
    'snowy_village_map',
    'swamp_hut_map',
    'taiga_village_map',
    'warm_ocean_ruins_map',
    'woodland_mansion_map',
]
DECOS = ['abandoned_camp', 'ancient_city', 'desert_pyramid', 'mineshaft', 'warm_ocean_ruins']


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('jar')
    args = ap.parse_args()
    z = zipfile.ZipFile(args.jar)

    # ---- item textures into the atlas ----
    a = atlas.load()
    for name in ITEMS:
        try:
            data = z.read('assets/minecraft/textures/item/%s.png' % name)
        except KeyError:
            print('缺少物品贴图：', name)
            continue
        atlas.add(a, 'i_' + name, Image.open(io.BytesIO(data)))
    atlas.save(a)
    print('图集：新增/更新 %d 张地图贴图，总数 %d' % (len(ITEMS), a['count']))

    # ---- map decorations into etex.js ----
    src = open(ETEX, encoding='utf-8').read()
    i = src.find(MARK)
    if i >= 0:  # 重跑：换掉上一段
        src = src[:i].rstrip('\n')
    have = set(re.findall(r'"map/decorations/([a-z_]+)"', src))
    add = {}
    for name in DECOS:
        if name in have:
            continue
        try:
            data = z.read('assets/minecraft/textures/map/decorations/%s.png' % name)
        except KeyError:
            print('缺少地图标记：', name)
            continue
        add[name] = 'data:image/png;base64,' + base64.b64encode(data).decode('ascii')
    if add:
        body = ',\n'.join('    %s: "%s"' % (json_key('map/decorations/' + k), v) for k, v in add.items())
        src += ('\n\n' + MARK + '\n'
                ';(function () {\n'
                '  var E = window.ETEX;\n'
                '  Object.assign(E, {\n' + body + '\n  });\n'
                '})();\n')
        open(ETEX, 'w', encoding='utf-8', newline='\n').write(src)
    print('etex：新增 %d 个地图标记（%s）' % (len(add), ', '.join(add) or '无'))


def json_key(s):
    return '"%s"' % s


if __name__ == '__main__':
    main()
