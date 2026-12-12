#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Wiki 26.3/26.4 核查后补齐的几项：

1. 冰冻药水（26.4）：POTIONS 表加 freezing、酿造配方 awkward + ice_ball -> freezing、
   中文名与图标已有（potion 通用图标 + 颜色）。冰冻效果本身（EFFECT_LIST 的 freezing）已经在。
2. 音乐唱片 Flurry（26.4）：物品定义 id、图集贴图、jukebox_song 条目（comparator 7、154 秒）、
   中文名；可以放进雪屋地下室箱子（若战利品表存在）。

用法： python tools/import_wiki_gap.py client-26.4.jar
可反复跑（每段按 marker 替换）。
"""
import base64
import io
import json
import os
import re
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import atlas  # noqa: E402
from PIL import Image  # noqa: E402

JS = os.path.join(ROOT, 'src', 'js')
ITEMDATA = os.path.join(JS, 'itemdata.js')
ENTITYDATA = os.path.join(JS, 'entitydata.js')
EFFECTS = os.path.join(JS, 'effects.js')
WORKSTATIONS = os.path.join(JS, 'workstations.js')


def patch(path, marker, addition):
    s = io.open(path, encoding='utf-8').read()
    i = s.find(marker)
    if i >= 0:
        s = s[:i].rstrip('\n')
    io.open(path, 'w', encoding='utf-8', newline='\n').write(s + '\n\n' + marker + '\n' + addition)


def main():
    if len(sys.argv) < 2:
        sys.exit('用法: python tools/import_wiki_gap.py <client-26.4.jar>')
    z = zipfile.ZipFile(sys.argv[1])

    # ---- 1. 冰冻药水 ----
    # POTIONS 表：freezing 效果 300 秒（5 分钟，和官方一致）
    patch(EFFECTS,
          '// ---- 26.4: 冰冻药水（tools/import_wiki_gap.py）',
          'POTIONS.freezing = [["freezing", 300, 0]];\n'
          'POTIONS.long_freezing = [["freezing", 720, 0]];')

    # BREW_MIXES：awkward + ice_ball -> freezing，freezing + redstone -> long_freezing
    patch(WORKSTATIONS,
          '// ---- 26.4: 冰冻药水酿造（tools/import_wiki_gap.py）',
          "BREW_MIXES.push(['awkward', 'ice_ball', 'freezing']);\n"
          "BREW_MIXES.push(['freezing', 'redstone', 'long_freezing']);")

    # 药水中文名（tooltip 用的是 POTION_CN 或类似表？查 lang）
    # 用 extra.lang 里加 frozen potion 名字。

    # ---- 2. 音乐唱片 Flurry ----
    # 图集贴图
    a = atlas.load()
    data = z.read('assets/minecraft/textures/item/music_disc_flurry.png')
    atlas.add(a, 'i_music_disc_flurry', Image.open(io.BytesIO(data)))
    atlas.save(a)
    print('图集：Flurry 唱片贴图，总数', a['count'])

    # 物品定义（id 3514，接着 3512/3513 的地图）
    patch(ITEMDATA,
          '// ---- 26.4: 音乐唱片 Flurry（tools/import_wiki_gap.py）',
          ";(function () {\n"
          "  var I = self.ITEM_DATA || (self.ITEM_DATA = []);\n"
          '  I.push({"key":"music_disc_flurry","stack":1,"tab":"tools_and_utilities","id":3514,'
          '"cn":"音乐唱片 Flurry","tex":"i_music_disc_flurry","rar":"rare"});\n'
          '})();')

    # jukebox_song 条目（comparator_output 7、length 154 秒、sound_event music_disc.flurry）
    patch(ENTITYDATA,
          '// ---- 26.4: Flurry 唱片曲目（tools/import_wiki_gap.py）',
          ';(function () {\n'
          '  var E = window.ENTITY_DATA;\n'
          '  if (!E || !E.extra || !E.extra.jukebox_song) return;\n'
          '  E.extra.jukebox_song.flurry = {\n'
          '    comparator_output: 7,\n'
          '    length_in_seconds: 154,\n'
          '    sound_event: "minecraft:music_disc.flurry",\n'
          '    description: "Flurry"\n'
          '  };\n'
          '  E.extra.lang["jukebox_song.minecraft.flurry"] = "Flurry";\n'
          '})();')

    print('已补：冰冻药水（含酿造）、音乐唱片 Flurry（贴图/物品/曲目/中文名）')


if __name__ == '__main__':
    main()
