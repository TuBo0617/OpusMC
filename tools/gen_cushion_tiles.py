#!/usr/bin/env python3
"""26.3 坐垫的贴图：从官方 26.3 客户端的 entity/cushion/*.png 切出面。

官方坐垫是实体（Cushion extends BlockAttachedEntity），模型是 16×4×16 的一个盒子，
贴图 64×64，UV 按 MC 的 box 展开：
    down  (16,0)-(32,16)   up (32,0)-(48,16)
    east  (0,16)-(16,20)   north (16,16)-(32,20)
    west  (32,16)-(48,20)  south (48,16)-(64,20)

图集是 16×16 一格，所以：
  * 顶/底面直接取 16×16
  * 侧面是 16×4，最近邻拉伸成 16×16（渲染时盒子只有 4px 高，UV 又压回 4px，正好还原）

用法：python3 tools/gen_cushion_tiles.py /tmp/client-26.3.jar
"""
import io
import os
import sys
import zipfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "tools"))
import atlas  # noqa: E402

COLORS = ["white", "orange", "magenta", "light_blue", "yellow", "lime", "pink", "gray",
          "light_gray", "cyan", "purple", "blue", "brown", "green", "red", "black"]


def main():
    jar = sys.argv[1] if len(sys.argv) > 1 else "/tmp/client-26.3.jar"
    z = zipfile.ZipFile(jar)
    tiles = {}
    for c in COLORS:
        p = "assets/minecraft/textures/entity/cushion/%s_cushion.png" % c
        if p not in z.namelist():
            print("缺 %s" % p)
            continue
        im = Image.open(io.BytesIO(z.read(p))).convert("RGBA")
        up = im.crop((32, 0, 48, 16))
        down = im.crop((16, 0, 32, 16))
        north = im.crop((16, 16, 32, 20))
        side = north.resize((16, 16), Image.NEAREST)
        tiles[c + "_cushion_top"] = up
        tiles[c + "_cushion_side"] = side
        tiles[c + "_cushion_bottom"] = down
    print("准备导入 %d 张（%d 色 × 3 面）" % (len(tiles), len(tiles) // 3))
    a = atlas.load()
    for name, im in tiles.items():
        atlas.add(a, name, im)
    atlas.save(a)
    print("图集已更新，count = %d" % a["count"])


if __name__ == "__main__":
    main()
