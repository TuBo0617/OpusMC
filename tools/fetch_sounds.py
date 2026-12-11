#!/usr/bin/env python3
"""从官方 26.4 资源索引里取 26.3 / 26.4 新方块的音效，转成 m4a。

产物：
  soundpack/sounds.json      事件表（事件名 → [{name, volume, pitch}]）
  soundpack/sfx/<name>.m4a   每个音效一个文件（AAC，所有浏览器都能解）

官方资源在 resources.download.minecraft.net（无 CORS 头，只能构建期下载，不能运行时 fetch），
所以构建时取下来内联进包体（js/sounds.js），运行时不发额外请求。

用法：
  python3 tools/fetch_sounds.py            # 缺的才下载，已转好的跳过
  python3 tools/fetch_sounds.py --force    # 全部重下
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, ".cache", "sounds")
PACK = os.path.join(ROOT, "soundpack")
SFX = os.path.join(PACK, "sfx")
META = "/tmp/ai264.json"   # 26.4 的 assetIndex（tools/fetch_sounds.py 自己下也行，这里复用）
SOUNDS_JSON = "/tmp/sounds264.json"

BASE = "https://resources.download.minecraft.net/%s/%s"

# 26.3 / 26.4 新方块用到的音效组（SoundType / BlockSoundSets 里的事件名）
GROUPS = {
    "block.poplar_leaves": ["break", "step", "place", "hit", "fall", "ambient"],
    "block.red_shrub": ["break", "place"],
    "block.shelf_mushroom": ["break", "step", "place", "bounce"],
    "block.straw_bed": ["break", "step", "place", "hit", "fall", "break_leave"],
    "entity.cushion": ["break", "place", "sit", "get_up"],
    "block.brittle_ice": ["break", "crack", "step", "place", "hit", "fall"],
    "block.icicle": ["break", "step", "place", "hit", "fall", "land"],
    "block.ice_crystal": ["break", "step", "place", "hit", "fall", "ambient"],
    "block.calcite": ["break", "step", "place", "hit", "fall"],
    "block.packed_ice": ["break", "step", "place", "hit", "fall"],
    "block.snow": ["break", "step", "place", "hit", "fall"],
    "block.wood": ["break", "step", "place", "hit", "fall"],
    "block.glass": ["break", "step", "place", "hit", "fall"],
    "block.wool": ["break", "step", "place", "hit", "fall"],
    "block.chiseled_soulshale": ["break", "step", "place", "hit", "fall"],
}


def ensure_index():
    if not os.path.isfile(META):
        sys.exit("缺 %s：先跑 tools/fetch_jar_assets.py 或把 26.4 的 assetIndex 放过来" % META)
    return json.load(open(META))["objects"]


def snd_names(v):
    out = []
    for x in v.get("sounds", []):
        if isinstance(x, str):
            out.append((x, 1.0, 1.0))
        else:
            out.append((x["name"], x.get("volume", 1.0), x.get("pitch", 1.0)))
    return out


def fetch(objs, name, force=False):
    """下载一个 ogg 到缓存，返回路径。"""
    key = "minecraft/sounds/%s.ogg" % name
    if key not in objs:
        return None
    h = objs[key]["hash"]
    dst = os.path.join(CACHE, name.replace("/", "_") + ".ogg")
    if force or not os.path.isfile(dst):
        os.makedirs(CACHE, exist_ok=True)
        try:
            urllib.request.urlretrieve(BASE % (h[:2], h), dst)
        except Exception as exc:  # noqa: BLE001
            print("  !! %s：%s" % (name, exc))
            return None
    return dst


def to_m4a(src, dst):
    if os.path.isfile(dst) and os.path.getmtime(dst) >= os.path.getmtime(src):
        return True
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src,
                        "-c:a", "aac", "-b:a", "48k", "-ac", "1", "-ar", "44100", dst],
                       capture_output=True)
    if r.returncode:
        print("  !! ffmpeg %s：%s" % (src, r.stderr.decode()[:200]))
        return False
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()

    objs = ensure_index()
    d = json.load(open(SOUNDS_JSON))
    events = {}
    want = set()
    for g, acts in GROUPS.items():
        for a in acts:
            k = g + "." + a
            if k not in d:
                continue
            lst = snd_names(d[k])
            events[k] = [{"name": n, "volume": round(v, 3), "pitch": round(p, 3)} for n, v, p in lst]
            for n, _, _ in lst:
                want.add(n)

    print("事件 %d 个，音效文件 %d 个" % (len(events), len(want)))
    ok = 0
    for i, name in enumerate(sorted(want)):
        src = fetch(objs, name, args.force)
        if not src:
            continue
        if to_m4a(src, os.path.join(SFX, name + ".m4a")):
            ok += 1
        if (i + 1) % 50 == 0:
            print("  %d/%d" % (i + 1, len(want)))

    os.makedirs(PACK, exist_ok=True)
    # 真的转出来的文件（sfx 下按事件分目录，要递归找）
    have = set()
    for root, _, fs in os.walk(SFX):
        for f in fs:
            if f.endswith(".m4a"):
                have.add(os.path.relpath(os.path.join(root, f), SFX)[:-4].replace(os.sep, "/"))
    for k in list(events):
        events[k] = [s for s in events[k] if s["name"] in have]
        if not events[k]:
            del events[k]

    # 并进现有的 sounds.json（soundpack 里原本就有 26.2 的全套音效，不能覆盖掉），格式沿用原版：
    #   { 事件名: { sounds: [ {name, volume?, pitch?, weight?} ] } }
    sj_path = os.path.join(PACK, "sounds.json")
    old = {}
    if os.path.isfile(sj_path):
        try:
            old = json.load(open(sj_path, encoding="utf-8"))
        except Exception:
            old = {}
    added = 0
    for k, lst in events.items():
        if k not in old:
            added += 1
        old[k] = {"sounds": [{"name": s["name"], "volume": s["volume"], "pitch": s["pitch"], "weight": 1} for s in lst]}
    json.dump(old, open(sj_path, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    total = sum(os.path.getsize(os.path.join(root, f)) for root, _, fs in os.walk(SFX) for f in fs if f.endswith(".m4a"))
    print("完成：本次 %d 个文件；soundpack 共 %d 个 m4a / %.1f MB；事件 %d 个（新增 %d）" % (
        ok, len(have), total / 1048576, len(old), added))


if __name__ == "__main__":
    main()
