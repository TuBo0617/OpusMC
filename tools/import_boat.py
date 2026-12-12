#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 26.3 的白杨船贴图接进 assets.js。

两类：
  * 实体贴图 boat_poplar / chest_boat_poplar —— 和 boat_oak 那 20 条一样，整张 PNG 的 base64 放在 ASSETS 顶层；
  * 物品图标 i_poplar_boat / i_poplar_chest_boat —— 走图集（tools/atlas.py 那套 16x16 网格）。

用法： python tools/import_boat.py client-26.3.jar
可反复跑（已存在就覆盖内容）。
"""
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
ASSETS = os.path.join(ROOT, 'src', 'js', 'assets.js')
MARK = '// ---- 26.3 Wilderness Bound：白杨船贴图（tools/import_boat.py）'

PAIRS = [('boat_poplar', 'entity/boat/poplar'), ('chest_boat_poplar', 'entity/chest_boat/poplar')]
ICONS = [('i_poplar_boat', 'item/poplar_boat'), ('i_poplar_chest_boat', 'item/poplar_chest_boat')]


def main():
    if len(sys.argv) < 2:
        sys.exit('用法: python tools/import_boat.py <client-26.3.jar>')
    z = zipfile.ZipFile(sys.argv[1])
    src = open(ASSETS, encoding='utf-8').read()
    i = src.find(MARK)
    if i >= 0:
        src = src[:i].rstrip('\n')
    rows = []
    for name, rel in PAIRS:
        try:
            data = z.read('assets/minecraft/textures/%s.png' % rel)
        except KeyError:
            print('缺少贴图：', rel)
            continue
        b64 = base64.b64encode(data).decode('ascii')
        rows.append((name, b64))
        print('%-18s %6d bytes' % (name, len(data)))
    if not rows:
        sys.exit('没有可导入的贴图')
    body = ',\n'.join('  %s: "data:image/png;base64,%s"' % (json_key(n), b) for n, b in rows)
    # 船的实体贴图要和 boat_oak 那 20 条一样待在 ASSETS.images 里：render.js 起画面时只遍历
    # ASSETS.images 预加载（放在 ASSETS 顶层的话永远加载不到，船就是空白的）
    src += ('\n\n' + MARK + '\n'
            ';(function () {\n'
            '  var A = self.ASSETS;\n'
            '  var I = A.images || (A.images = {});\n'
            '  var add = {\n' + body + '\n  };\n'
            '  for (var k in add) I[k] = add[k];\n'
            '})();\n')
    open(ASSETS, 'w', encoding='utf-8', newline='\n').write(src)
    print('已写入 %d 条白杨船贴图' % len(rows))

    # 物品图标：图集
    a = atlas.load()
    for name, rel in ICONS:
        try:
            data = z.read('assets/minecraft/textures/%s.png' % rel)
        except KeyError:
            print('缺少物品图标：', rel)
            continue
        atlas.add(a, name, Image.open(io.BytesIO(data)))
    atlas.save(a)
    print('图集：白杨船物品图标 %d 张，总数 %d' % (len(ICONS), a['count']))


def json_key(s):
    return '"%s"' % s


if __name__ == '__main__':
    main()
