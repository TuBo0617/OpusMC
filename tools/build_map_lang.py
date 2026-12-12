#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给 26.3 的探险家地图补中文名（jar 里只有 en_us，中文名按官方 26.3 的 zh_cn 译名写死）。

写进 entitydata.js 的 ENTITY_DATA.extra.lang（地图名字取自战利品表的 set_name 翻译键），
以及 itemdata 里那 8 个物品自己的 cn（背包里直接显示）。

用法： python tools/build_map_lang.py
可反复跑（整段替换）。
"""
import json
import os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ENTITY = os.path.join(ROOT, 'src', 'js', 'entitydata.js')
MARK = '// ---- 26.3 Wilderness Bound：探险家地图的中文名（tools/build_map_lang.py）'

# filled_map.<key> —— 战利品表 set_name 用的键；营地地图按群系各一条
LANG = {
    'filled_map.bamboo_camp_map': '竹林营地地图',
    'filled_map.birch_forest_camp_map': '白桦森林营地地图',
    'filled_map.cherry_grove_camp_map': '樱花树林营地地图',
    'filled_map.dappled_forest_camp_map': '斑驳森林营地地图',
    'filled_map.flower_forest_camp_map': '繁花森林营地地图',
    'filled_map.pale_garden_camp_map': '苍白之园营地地图',
    'filled_map.swamp_camp_map': '沼泽营地地图',
    'filled_map.windswept_forest_camp_map': '风袭森林营地地图',
    'filled_map.buried_treasure': '藏宝图',
    'filled_map.ancient_city': '远古城市地图',
    'filled_map.trial_chambers': '试炼密室地图',
    'filled_map.mineshaft': '废弃矿井地图',
    'filled_map.desert_pyramid': '沙漠神殿地图',
    'filled_map.jungle_temple': '丛林神庙地图',
    'filled_map.ocean_ruin_warm': '暖水海洋废墟地图',
    'filled_map.woodland_mansion': '林地府邸地图',
    'filled_map.village_desert': '沙漠村庄地图',
    'filled_map.village_plains': '平原村庄地图',
    'filled_map.village_savanna': '热带草原村庄地图',
    'filled_map.village_snowy': '雪原村庄地图',
    'filled_map.village_taiga': '针叶林村庄地图',
}


def main():
    src = open(ENTITY, encoding='utf-8').read()
    i = src.find(MARK)
    if i >= 0:
        src = src[:i].rstrip('\n')
    body = ',\n'.join('    %s: %s' % (json.dumps(k), json.dumps(v, ensure_ascii=False)) for k, v in LANG.items())
    src += ('\n\n' + MARK + '\n'
            ';(function () {\n'
            '  var E = window.ENTITY_DATA;\n'
            '  var L = E && E.extra && E.extra.lang;\n'
            '  if (!L) return;\n'
            '  var add = {\n' + body + '\n  };\n'
            '  for (var k in add) L[k] = add[k];\n'
            '})();\n')
    open(ENTITY, 'w', encoding='utf-8', newline='\n').write(src)
    print('已写入 %d 条地图译名' % len(LANG))


if __name__ == '__main__':
    main()
