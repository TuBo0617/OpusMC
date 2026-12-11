#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把官方 jar 里的方块模型（blockstates + models/*.json，含 parent 链）转成 VMODELS 条目。

游戏里的模型表 models.js 是 26.2 的（tools/build_models.py 生成，那个工具不在仓库里）。
26.3/26.4 新增的方块要还原官方形状，就用这个脚本把它们的模型转成同样的结构，贴到 vmodels.js 末尾。

输出是一段 JS（`;(() => { ... })();`），直接 append 到 src/js/vmodels.js 即可。

用法：
    python3 tools/vanilla_models.py client-26.3.jar shelf_mushroom straw_bed > /tmp/models.js
"""
import json
import sys
import zipfile


def jload(z, path):
    return json.loads(z.read(path).decode("utf-8"))


def resolve(z, name):
    """模型 + parent 链：返回合并后的 {textures, elements}（parent 的元素被子模型覆盖）。"""
    path = "assets/minecraft/models/" + name.split(":", 1)[-1] + ".json"
    m = jload(z, path)
    tex, els = {}, None
    parent = m.get("parent")
    if parent and parent not in ("builtin/generated", "builtin/entity"):
        try:
            base = resolve(z, parent)
            tex = dict(base["textures"])
            els = base["elements"]
        except KeyError:
            pass
    tex.update(m.get("textures") or {})
    if "elements" in m:
        els = m["elements"]
    return {"textures": tex, "elements": els or []}


def tile(v):
    """'minecraft:block/straw_bed' -> 'straw_bed'（图集里的名字）"""
    v = v.split(":", 1)[-1]
    return v[6:] if v.startswith("block/") else v


def convert(model):
    els = []
    for e in model["elements"]:
        if e.get("rotation"):
            sys.stderr.write("!! 跳过带 rotation 的元素 %s\n" % e.get("name"))
            continue
        faces = {}
        for fn, fd in (e.get("faces") or {}).items():
            uv = fd.get("uv")
            if uv is None:
                continue
            t = fd.get("texture", "")
            if t.startswith("#"):
                t = model["textures"].get(t[1:], "")
            faces[fn] = {
                "uv": [round(float(x), 4) for x in uv],
                "tex": tile(t),
                "cull": fd.get("cullface"),
                "tint": fd.get("tintindex", -1),
                "rot": int(fd.get("rotation", 0)),
            }
        els.append({"from": e["from"], "to": e["to"], "faces": faces})
    return {"name": "", "ao": True, "gen": False, "light": "side", "display": {}, "elements": els}


def main():
    jar, names = sys.argv[1], sys.argv[2:]
    z = zipfile.ZipFile(jar)
    models = []          # [(var, model)]
    blocks = []          # ["D.blocks[...] = ..."]
    for name in names:
        bs = jload(z, "assets/minecraft/blockstates/%s.json" % name)
        if "variants" not in bs:
            sys.stderr.write("!! %s 是 multipart，脚本暂不支持\n" % name)
            continue
        idx = {}
        variants = []
        for key, v in bs["variants"].items():
            props = {}
            if key:
                for part in key.split(","):
                    a, b = part.split("=", 1)
                    props[a] = b
            mid = v["model"]
            if mid not in idx:
                idx[mid] = "M%d" % len(models)
                models.append((idx[mid], convert(resolve(z, mid))))
            variants.append([props, [{"m": "@@%s@@" % idx[mid], "x": v.get("x", 0), "y": v.get("y", 0), "uvlock": bool(v.get("uvlock")), "w": 1}]])
        vtxt = json.dumps(variants)
        for var, _ in models:
            vtxt = vtxt.replace('"@@%s@@"' % var, var)
        blocks.append("  D.blocks[%s] = { variants: %s };" % (json.dumps(name), vtxt))

    out = ["\n// ---- 官方方块模型（tools/vanilla_models.py 从 jar 生成，别手改）----", ";(() => {", "  const D = window.VMODELS;", "  if (!D) return;", "  const add = m => { D.models.push(m); return D.models.length - 1; };"]
    for var, model in models:
        out.append("  const %s = add(%s);" % (var, json.dumps(model, separators=(",", ":"))))
    out.extend(blocks)
    out.append("})();\n")
    sys.stdout.write("\n".join(out))


if __name__ == "__main__":
    main()
