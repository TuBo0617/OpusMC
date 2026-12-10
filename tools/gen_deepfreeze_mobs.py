#!/usr/bin/env python3
"""26.4 生物批次的贴图：冰球物品图标（图集）+ 霜咬实体贴图（ETEX）。

用法：python3 tools/gen_deepfreeze_mobs.py --jar /path/to/client-26.4.jar
"""
import argparse
import base64
import io
import json
import os
import re
import zipfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, "src", "js")
OUT = "/tmp/df_mob.json"
S = 16

# 图集里的物品图标：输出名 → jar 内路径（不带 .png）
ITEMS = {"i_ice_ball": "item/ice_ball"}
# 实体贴图：ETEX 键 → jar 内路径（不带 .png）
ENTITIES = {
    "entity/zombie/frostbite": "entity/zombie/frostbite",
    "entity/zombie/frostbite_baby": "entity/zombie/frostbite_baby",
    "entity/zombie/frostbite_outer_layer": "entity/zombie/frostbite_outer_layer",
}
ORDER = list(ITEMS)


def read_png(z, path):
    p = "assets/minecraft/textures/%s.png" % path
    if p not in z.namelist():
        raise SystemExit("jar 里没有 " + p)
    im = Image.open(io.BytesIO(z.read(p))).convert("RGBA")
    return im


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jar", required=True)
    args = ap.parse_args()

    src = open(os.path.join(JS, "assets.js"), encoding="utf-8").read()
    # 追加段会再赋值 A.strip，最后一处才是当前生效的图（第一处是原始调色板图）
    strips = re.findall(r'(?:A\.strip\s*=\s*|"strip":\s*)"data:image/png;base64,([A-Za-z0-9+/=]+)"', src)
    b64 = strips[-1]
    cols = int(re.search(r'"cols":\s*(\d+)', src).group(1))
    # 生成的追加段会写 A.count = N（可能不止一处），取最大值才是当前真正用到的张数
    counts = [int(n) for n in re.findall(r'A\.count\s*=\s*(\d+)', src)]
    counts.append(int(re.search(r'"count":\s*(\d+)', src).group(1)))
    count = max(counts)
    atlas = Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGBA")

    with zipfile.ZipFile(args.jar) as z:
        imgs = {k: read_png(z, p) for k, p in ITEMS.items()}
        # ETEX 里存的是完整 data URL（带前缀），只写裸 base64 的话 Image 加载失败，
        # 贴图永远是 null，生物就渲染不出来
        etex = {k: "data:image/png;base64," + base64.b64encode(z.read("assets/minecraft/textures/%s.png" % p)).decode()
                for k, p in ENTITIES.items()}

    # 已经加过的贴图原地复用，不重复追加（否则重跑一次图集就多一张）
    have = dict((n, int(i)) for n, i in re.findall(r'"([a-z0-9_]+)":\s*(\d+)', src.split('"tiles": {', 1)[1]))
    ORDER[:] = [n for n in ORDER if n not in have]
    if not ORDER:
        json.dump({"count_after": count, "tiles": {}, "strip": b64, "etex": {}}, open(OUT, "w"))
    need = len(ORDER)
    rows_need = (count + need + cols - 1) // cols
    canvas = atlas
    if rows_need > atlas.height // S:
        canvas = Image.new("RGBA", (atlas.width, rows_need * S))
        canvas.alpha_composite(atlas, (0, 0))

    mapping = {}
    for i, name in enumerate(ORDER):
        idx = count + i
        mapping[name] = idx
        canvas.alpha_composite(imgs[name], ((idx % cols) * S, (idx // cols) * S))

    buf = io.BytesIO()
    canvas.save(buf, format="PNG", optimize=True)

    json.dump({"count_after": count + need, "tiles": mapping,
               "strip": base64.b64encode(buf.getvalue()).decode(), "etex": etex}, open(OUT, "w"))
    print("图集 %d → %d（+%d），实体贴图 +%d" % (count, count + need, need, len(etex)))


if __name__ == "__main__":
    main()
