#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 26.4 冰洞群系的矿脉（ice_cave_ore_*）接进 worldgen.js。

26.4 的冰洞矿脉是标准 ore 地物：target 用 tag_match 匹配 `ice_cave_ore_replaceables`
（方解石 / 浮冰），配置里还带 `sequence`（先铺一层石头再放矿）。26.2 的引擎已经支持
sequence / tag_match / discard_chance_on_air_exposure，所以只要把
configured_feature + placed_feature 两份数据搬过来，再挂到 ice_caves 的地物槽里。

用法： python tools/import_icecave_ores.py client-26.4.jar
可反复跑（整段替换）。
"""
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WG = os.path.join(ROOT, 'src', 'js', 'worldgen.js')
MARK = '// ---- 26.4 Deep Freeze：冰洞的矿脉（tools/import_icecave_ores.py）'

# 26.4 的 ice_caves 群系把矿脉放在槽 6（underground_ores），顺序照官方 features 数组
SLOT = 6


def wrap(d):
    """26.4 的 configured_feature 字段在顶层；26.2 引擎读 def.config，包一层。

    `state` 在 26.4 是字符串（'minecraft:stone'），26.2 的 stateOf 要 {Name, Properties}，
    一并转成对象。sequence / 嵌套 feature 递归处理。
    """
    if not isinstance(d, dict):
        return d
    if 'config' in d:
        return d
    body = dict(d)
    t = body.pop('type', None)
    out = {'type': t}
    # 递归：sequence.features[i].feature 也是 configured_feature
    if 'features' in body and isinstance(body['features'], list):
        nf = []
        for f in body['features']:
            if isinstance(f, dict) and 'feature' in f:
                nf.append({**f, 'feature': wrap(f['feature'])})
            else:
                nf.append(f)
        body['features'] = nf
    # targets[].state：字符串 → 状态对象
    if 'targets' in body and isinstance(body['targets'], list):
        nt = []
        for tg in body['targets']:
            if isinstance(tg, dict) and isinstance(tg.get('state'), str):
                nt.append({**tg, 'state': {'Name': tg['state'], 'Properties': {}}})
            else:
                nt.append(tg)
        body['targets'] = nt
    out['config'] = body
    return out


def main():
    if len(sys.argv) < 2:
        sys.exit('用法: python tools/import_icecave_ores.py <client-26.4.jar>')
    z = zipfile.ZipFile(sys.argv[1])

    cfg, placed = {}, {}
    for n in z.namelist():
        if not n.endswith('.json'):
            continue
        if '/worldgen/feature/ice_cave_ore' in n:
            key = n.split('/')[-1][:-5]
            d = json.loads(z.read(n))
            # 26.4 的 configured_feature 把字段直接放在顶层；26.2 的引擎（Features.placeCF）读的是
            # `def.config`，所以这里包一层。嵌套的 feature（sequence.features[i].feature）同样要包。
            cfg[key] = wrap(d)
        elif '/worldgen/placed_feature/ice_cave_ore' in n:
            placed[n.split('/')[-1][:-5]] = json.loads(z.read(n))
    if not cfg:
        sys.exit('jar 里没有 ice_cave_ore_* 的 configured_feature')

    # 官方 ice_caves 群系槽 6 的矿脉列表（按顺序）
    biome = json.loads(z.read('data/minecraft/worldgen/biome/ice_caves.json'))
    order = [f.replace('minecraft:', '') for f in biome['features'][SLOT]]

    payload = {
        'configured_feature': cfg,
        'placed_feature': placed,
        'slot': SLOT,
        'order': order,
    }
    src = open(WG, encoding='utf-8').read()
    i = src.find(MARK)
    if i >= 0:
        src = src[:i].rstrip('\n')
    body = json.dumps(payload, ensure_ascii=False, separators=(',', ':'))
    src += ('\n\n' + MARK + '\n'
            '// 26.4 的冰洞矿脉：目标方块是 ice_cave_ore_replaceables（方解石 / 浮冰），配置里带 sequence。\n'
            '// 引擎的 ore / sequence / tag_match 都已支持，数据搬过来挂到冰洞的地物槽就行。\n'
            ';(function () {\n'
            '  var D = typeof self !== "undefined" && self.WG_DATA;\n'
            '  if (!D || !D.biome || !D.biome.ice_caves) return;\n'
            '  var P = ' + body + ';\n'
            '  for (var k in P.configured_feature) D.configured_feature[k] = P.configured_feature[k];\n'
            '  for (var k2 in P.placed_feature) D.placed_feature[k2] = P.placed_feature[k2];\n'
            '  var list = [];\n'
            '  for (var i = 0; i < P.order.length; i++) if (D.placed_feature[P.order[i]]) list.push("minecraft:" + P.order[i]);\n'
            '  D.biome.ice_caves.features[P.slot] = list;\n'
            '})();\n')
    open(WG, 'w', encoding='utf-8', newline='\n').write(src)
    print('configured_feature %d 个，placed_feature %d 个，槽 %d 挂了 %d 个：%s'
          % (len(cfg), len(placed), SLOT, len(order), ', '.join(order)))


if __name__ == '__main__':
    main()
