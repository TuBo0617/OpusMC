#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""改贴图图集（src/js/assets.js）里的小工具：导出 / 追加一张 16×16 图块。

图集是一张 64 列 × N 行的 PNG 条带（每格 16×16，RGBA），全部 base64 内联在 assets.js 里，
外面用 `A.count` 记格数、`A.tiles{名字: 序号}` 查名字。没有官方 jar 时（比如给 26.3/26.4 补
贴图），就靠这个脚本把程序生成的图块接进去。

注意两点（上一轮踩过）：
  * `A.tiles` 有多条 `Object.assign` 批次，要**按顺序全部合并**，只看最后一条会以为图集里只有一张图；
  * `A.count` 取文件里**最后一处**。

用法：
    python3 tools/atlas.py export brittle_ice /tmp/x.png
    python3 tools/atlas.py add brittle_ice_1=/tmp/x.png [更多 name=path ...]
    python3 tools/atlas.py list | grep icicle
"""
import base64
import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "src", "js", "assets.js")
TILE = 16


def _json_object_at(s, start):
    """从 s[start] 处的 '{' 起，按括号配对截出完整 JSON 对象（跳过字符串里的括号）。"""
    assert s[start] == '{'
    depth = 0
    i = start
    while i < len(s):
        c = s[i]
        if c == '"':
            i += 1
            while i < len(s) and s[i] != '"':
                i += 2 if s[i] == '\\' else 1
        elif c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return s[start : i + 1]
        i += 1
    raise ValueError("括号没配平")


def load():
    from PIL import Image

    src = open(ASSETS, encoding="utf-8").read()
    # strip 取文件里**最后一处**：生成器每次都用 `A.strip = "..."` 整条重写，
    # 第一处是原始调色板图，拿它会把 26.4 追加的图块全丢掉
    matches = list(re.finditer(r'(?:"strip":\s*|A\.strip\s*=\s*)"data:image/png;base64,([^"]+)"', src))
    if not matches:
        sys.exit("assets.js 里找不到 strip")
    m = matches[-1]
    img = Image.open(io.BytesIO(base64.b64decode(m.group(1)))).convert("RGBA")
    counts = list(re.finditer(r"A\.count\s*=\s*(\d+);", src))
    count = int(counts[-1].group(1))
    tiles = {}
    # 主表：A = { ..., tiles: { ... } } 里的那一坨（最多的一处）
    tm = re.search(r'"tiles":\s*\{', src)
    if tm:
        tiles.update(json.loads(_json_object_at(src, tm.end() - 1)))
    # 之后每次追加都写成 Object.assign(A.tiles, {...})，按出现顺序合并
    for cm in re.finditer(r"Object\.assign\(A\.tiles,", src):
        brace = src.index('{', cm.end())
        tiles.update(json.loads(_json_object_at(src, brace)))
    if not tiles:
        sys.exit("没解析出 tiles 表")
    return {
        "src": src,
        "img": img,
        "count": count,
        "tiles": tiles,
        "added": {},
        "strip_start": m.start(1),
        "strip_end": m.end(1),
        "count_span": (counts[-1].start(), counts[-1].end()),
    }


def cols(img):
    return img.width // TILE


def tile_box(img, i):
    c = cols(img)
    return ((i % c) * TILE, (i // c) * TILE, (i % c) * TILE + TILE, (i // c) * TILE + TILE)


def get(a, name):
    i = a["tiles"].get(name)
    if i is None:
        sys.exit("图集里没有 %s" % name)
    return a["img"].crop(tile_box(a["img"], i))


def add(a, name, img):
    from PIL import Image

    if name in a["tiles"]:
        i = a["tiles"][name]
        a["img"].paste(img.convert("RGBA"), tile_box(a["img"], i)[:2])
        return i
    i = a["count"]
    c = cols(a["img"])
    need_rows = (i // c) + 1
    if need_rows * TILE > a["img"].height:
        taller = Image.new("RGBA", (a["img"].width, need_rows * TILE), (0, 0, 0, 0))
        taller.paste(a["img"], (0, 0))
        a["img"] = taller
    a["img"].paste(img.convert("RGBA"), ((i % c) * TILE, (i // c) * TILE))
    a["tiles"][name] = i
    a["added"][name] = i
    a["count"] = i + 1
    return i


def save(a, path=ASSETS):
    buf = io.BytesIO()
    a["img"].save(buf, format="PNG", optimize=True)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    src = a["src"]
    # 替换顺序要从后往前，否则前面一改，后面的偏移全错（count 在 strip 之后）
    s, e = a["count_span"]
    src = src[:s] + "A.count = %d;" % a["count"] + src[e:]
    src = src[: a["strip_start"]] + b64 + src[a["strip_end"]:]
    if a["added"]:
        line = "  Object.assign(A.tiles, %s);\n})();\n" % json.dumps(a["added"], ensure_ascii=False, separators=(",", ":"))
        tail = "})();\n"
        if not src.endswith(tail):
            sys.exit("assets.js 结尾不是 })(); ？")
        src = src[: -len(tail)] + line
    open(path, "w", encoding="utf-8").write(src)


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    a = load()
    if cmd == "list":
        for k, v in sorted(a["tiles"].items(), key=lambda kv: kv[1]):
            print("%5d  %s" % (v, k))
        print("count =", a["count"], "size =", a["img"].size)
    elif cmd == "export":
        get(a, sys.argv[2]).save(sys.argv[3])
        print("saved", sys.argv[3])
    elif cmd == "add":
        from PIL import Image

        for spec in sys.argv[2:]:
            name, _, path = spec.partition("=")
            idx = add(a, name, Image.open(path))
            print("%s -> %d" % (name, idx))
        save(a)
        print("assets.js 已更新，count =", a["count"])
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
