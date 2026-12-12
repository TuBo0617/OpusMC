#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 26.3 的探险家地图物品定义追加进 itemdata.js。

id 取空闲号段（3075-3097 是 itemdata.js 里的空档，blocks 用到 2253，item 用到 3511 但不连续），
固定下来写进文件：存档里的地图物品要一直认得。

用法： python tools/build_map_items.py
可反复跑（整段替换）。
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'src', 'js', 'itemdata.js')
MARK = '// ---- 26.3 Wilderness Bound：探险家地图（tools/build_map_items.py）'

# 名字和中文名取自 26.3 官方 jar 的 lang（item.minecraft.*）
ITEMS = [
    ('abandoned_camp_map', '废弃营地地图'),
    ('buried_ancient_city_map', '埋藏的远古城市地图'),
    ('buried_mineshaft_map', '埋藏的废弃矿井地图'),
    ('buried_trial_chambers_map', '埋藏的试炼密室地图'),
    ('desert_pyramid_map', '沙漠神殿地图'),
    ('jungle_pyramid_map', '丛林神庙地图'),
    ('warm_ocean_ruins_map', '暖水海洋废墟地图'),
    ('woodland_mansion_map', '林地府邸地图'),
    ('desert_village_map', '沙漠村庄地图'),
    ('plains_village_map', '平原村庄地图'),
    ('savanna_village_map', '热带草原村庄地图'),
    ('snowy_village_map', '雪原村庄地图'),
    ('taiga_village_map', '针叶林村庄地图'),
]
FIRST_ID = 3075


def main():
    src = open(DATA, encoding='utf-8').read()
    i = src.find(MARK)
    if i >= 0:
        src = src[:i].rstrip('\n')
    rows = []
    for k, (key, cn) in enumerate(ITEMS):
        rows.append(json.dumps({
            'key': key,
            'stack': 1,          # 和官方一样：地图不堆叠
            'tab': 'tools_and_utilities',
            'id': FIRST_ID + k,
            'cn': cn,
            'tex': 'i_' + key,
            'rar': 'uncommon',
        }, ensure_ascii=False, separators=(',', ':')))
    body = ',\n'.join('  ' + r for r in rows)
    src += ('\n' + MARK + '\n'
            ';(function () {\n'
            '  var I = self.ITEM_DATA || (self.ITEM_DATA = []);\n'
            '  var add = [\n' + body + '\n  ];\n'
            '  for (var i = 0; i < add.length; i++) I.push(add[i]);\n'
            '})();\n')
    open(DATA, 'w', encoding='utf-8', newline='\n').write(src)
    print('已追加 %d 个探险家地图物品（id %d..%d）' % (len(ITEMS), FIRST_ID, FIRST_ID + len(ITEMS) - 1))


if __name__ == '__main__':
    main()
