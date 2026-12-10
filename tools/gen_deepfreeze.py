#!/usr/bin/env python3
"""26.4「Deep Freeze」新方块的贴图，追加进 src/js/assets.js 的图集。

默认从官方客户端 jar 里取真贴图（--jar），取不到才按材质派生近似图。
产物写 /tmp/df_tiles.json，由 gen_deepfreeze.js 追加数据。

用法：
  python3 tools/gen_deepfreeze.py --jar /path/to/client-26.4.jar
  python3 tools/gen_deepfreeze.py            # 没有 jar：派生近似图
"""
import argparse
import base64
import colorsys
import io
import json
import os
import random
import re
import zipfile

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "src", "js", "assets.js")
OUT_JSON = "/tmp/df_tiles.json"
S = 16

# 输出贴图名 → 官方 jar 里的文件名（不带 .png）
OFFICIAL = {
    "packed_ice_bricks": "packed_ice_bricks",
    "chiseled_packed_ice": "chiseled_packed_ice",
    "snow_bricks": "snow_bricks",
    "brittle_ice": "brittle_ice_0",
    "ice_crystal": "ice_crystal",
    "icicle_base": "icicle_base",
    "icicle_frustum": "icicle_frustum",
    "icicle_middle": "icicle_middle",
    "icicle_tip": "icicle_tip",
    "icicle_tip_merge": "icicle_tip_merge",
    "calcite_pillar_side": "calcite_pillar_side",
    "calcite_pillar_top": "calcite_pillar_top",
    "polished_calcite": "polished_calcite",
    "polished_calcite_bricks": "polished_calcite_bricks",
}
ORDER = list(OFFICIAL)


def load_atlas():
    src = open(ASSETS, encoding="utf-8").read()
    # 追加段会再赋值 A.strip，最后一处才是当前生效的图（第一处是原始调色板图）
    strips = re.findall(r'(?:A\.strip\s*=\s*|"strip":\s*)"data:image/png;base64,([A-Za-z0-9+/=]+)"', src)
    b64 = strips[-1]
    cols = int(re.search(r'"cols":\s*(\d+)', src).group(1))
    # 追加段会写 A.count = N，取最大值才是当前真正用到的张数（否则重跑会覆盖已有新贴图）
    counts = [int(n) for n in re.findall(r'A\.count\s*=\s*(\d+)', src)]
    counts.append(int(re.search(r'"count":\s*(\d+)', src).group(1)))
    count = max(counts)
    tiles = {}
    body = src.split('"tiles": {', 1)[1]
    for name, idx in re.findall(r'"([a-z0-9_]+)":\s*(\d+)', body):
        tiles.setdefault(name, int(idx))
    return Image.open(io.BytesIO(base64.b64decode(b64))).convert("RGBA"), cols, count, tiles


def tile(img, cols, idx):
    x, y = (idx % cols) * S, (idx // cols) * S
    return img.crop((x, y, x + S, y + S))


def from_jar(jar):
    """从官方客户端 jar 里取 16×16 的第一帧。"""
    out = {}
    with zipfile.ZipFile(jar) as z:
        names = set(z.namelist())
        for key, fn in OFFICIAL.items():
            p = "assets/minecraft/textures/block/%s.png" % fn
            if p not in names:
                continue
            im = Image.open(io.BytesIO(z.read(p))).convert("RGBA")
            if im.size != (S, S):  # 动画贴图：只取第一帧
                im = im.crop((0, 0, S, S))
            out[key] = im
    return out


# ---------------------------------------------------------------------------
# 派生（没有 jar 时的兜底）
# ---------------------------------------------------------------------------
def shade(c, k):
    rgb = tuple(max(0, min(255, int(v * k))) for v in c[:3])
    return rgb + ((c[3],) if len(c) > 3 else (255,))


def avg_color(im):
    px = [p for p in im.convert("RGBA").getdata() if p[3] > 8]
    n = len(px) or 1
    return tuple(sum(p[i] for p in px) // n for i in range(3))


def brick(base, mortar, row=4, joint=8):
    im = base.copy()
    px = im.load()
    for y in range(S):
        if y % row == 0:
            for x in range(S):
                px[x, y] = mortar
    band = 0
    for y0 in range(0, S, row):
        shift = (joint // 2) if band % 2 else 0
        for x0 in range(0, S, joint):
            x = (x0 + shift) % S
            for y in range(y0, min(y0 + row, S)):
                px[x, y] = mortar
        band += 1
    return im


def smooth(im, k=0.5):
    return Image.blend(im, im.filter(ImageFilter.GaussianBlur(0.7)), k)


def hue_shift(im, deg):
    out = im.copy()
    px = out.load()
    for y in range(S):
        for x in range(S):
            r, g, b, a = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            r2, g2, b2 = colorsys.hsv_to_rgb((h + deg / 360.0) % 1.0, s, v)
            px[x, y] = (int(r2 * 255), int(g2 * 255), int(b2 * 255), a)
    return out


def icy(im, tint=(163, 216, 245)):
    out = Image.new("RGBA", im.size)
    src, dst = im.load(), out.load()
    for y in range(S):
        for x in range(S):
            r, g, b, a = src[x, y]
            lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255.0
            k = 0.55 + 0.65 * lum
            dst[x, y] = (min(255, int(tint[0] * k)), min(255, int(tint[1] * k)),
                         min(255, int(tint[2] * k)), a)
    return out


def cracks(base, seed=7, n=6):
    im = base.copy()
    d = ImageDraw.Draw(im)
    rnd = random.Random(seed)
    for _ in range(n):
        x, y = rnd.randrange(S), rnd.randrange(S)
        pts = [(x, y)]
        for _ in range(rnd.randrange(3, 6)):
            x = max(0, min(S - 1, x + rnd.choice((-2, -1, 1, 2))))
            y = max(0, min(S - 1, y + rnd.choice((-2, -1, 1, 2))))
            pts.append((x, y))
        d.line(pts, fill=(240, 250, 255, 170), width=1)
    return im


def derive(atlas, cols, tiles):
    def t(name):
        return tile(atlas, cols, tiles[name])

    packed, snow, ice = t("packed_ice"), t("snow"), t("ice")
    calcite, amethyst = t("calcite"), t("amethyst_cluster")
    drip = {k: t("pointed_dripstone_down_" + k) for k in ("base", "frustum", "middle", "tip", "tip_merge")}
    out = {}
    out["packed_ice_bricks"] = brick(packed, shade(avg_color(packed), 0.62))
    ch = packed.copy()
    d = ImageDraw.Draw(ch)
    c = avg_color(packed)
    d.rectangle([0, 0, S - 1, S - 1], outline=shade(c, 0.72))
    d.rectangle([2, 2, S - 3, S - 3], outline=shade(c, 1.18))
    out["chiseled_packed_ice"] = ch
    out["snow_bricks"] = brick(snow, (198, 206, 214, 255))
    out["brittle_ice"] = cracks(ice, seed=11)
    out["ice_crystal"] = hue_shift(amethyst, -95)
    for k, im in drip.items():
        out["icicle_" + k] = icy(im)
    side = calcite.copy()
    px = side.load()
    for x in range(S):
        if x % 4 == 0:
            for y in range(S):
                px[x, y] = shade(px[x, y], 0.84)
        elif x % 4 == 2:
            for y in range(S):
                px[x, y] = shade(px[x, y], 1.1)
    out["calcite_pillar_side"] = side
    top = calcite.copy()
    d = ImageDraw.Draw(top)
    cc = avg_color(calcite)
    d.ellipse([2, 2, S - 3, S - 3], outline=shade(cc, 0.78))
    d.ellipse([5, 5, S - 6, S - 6], outline=shade(cc, 1.15))
    out["calcite_pillar_top"] = top
    pol = smooth(calcite, 0.75)
    r, g, b, a = pol.split()
    lut = [min(255, int(v * 1.03 + 2)) for v in range(256)]
    pol = Image.merge("RGBA", (r.point(lut), g.point(lut), b.point(lut), a))
    out["polished_calcite"] = pol
    out["polished_calcite_bricks"] = brick(pol, shade(avg_color(pol), 0.82))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--jar", help="官方客户端 jar（26.4）；不给就派生近似图")
    args = ap.parse_args()

    atlas, cols, count, tiles = load_atlas()
    if args.jar:
        imgs = from_jar(args.jar)
        src = "官方 %s（%d/%d）" % (os.path.basename(args.jar), len(imgs), len(ORDER))
        missing = [k for k in ORDER if k not in imgs]
        if missing:
            print("缺口 %d 张，用派生图补：%s" % (len(missing), ", ".join(missing)))
            imgs.update({k: v for k, v in derive(atlas, cols, tiles).items() if k in missing})
    else:
        imgs = derive(atlas, cols, tiles)
        src = "派生近似图"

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
    b64 = base64.b64encode(buf.getvalue()).decode()

    per = 7
    rows = (need + per - 1) // per
    prev = Image.new("RGBA", (per * (S * 4 + 6) + 6, rows * (S * 4 + 22) + 6), (24, 24, 26, 255))
    dd = ImageDraw.Draw(prev)
    for i, name in enumerate(ORDER):
        bx = 6 + (i % per) * (S * 4 + 6)
        by = 6 + (i // per) * (S * 4 + 22)
        prev.alpha_composite(imgs[name].resize((S * 4, S * 4), Image.NEAREST), (bx, by))
        dd.text((bx, by + S * 4 + 3), str(i), fill=(210, 210, 210))
    os.makedirs("/workspace/_tmp/skins", exist_ok=True)
    prev.save("/workspace/_tmp/skins/df_tiles.png")

    json.dump({"count_before": count, "count_after": count + need, "tiles": mapping,
               "strip": b64, "order": ORDER}, open(OUT_JSON, "w"))
    print("贴图来源：%s" % src)
    print("新增 %d 张，图集 %d → %d" % (need, count, count + need))
    print("预览：/workspace/_tmp/skins/df_tiles.png")


if __name__ == "__main__":
    main()
