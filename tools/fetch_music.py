#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把原版背景音乐取下来，放进 soundpack/sfx/music/。

原版音乐不在游戏客户端 jar 里（在 assets 索引里），一共 70 首 / 247 MB —— 全下太大，
这里按"每个音乐事件都要有歌可放"挑一组有代表性的（默认控制在 40 MB 内），
`tools/build_sound_events.py` 会把它们并进事件表（有文件的才会进）。

用法：
  python3 tools/fetch_music.py            # 缺的才下
  python3 tools/fetch_music.py --force    # 全部重下
  python3 tools/fetch_music.py --all      # 70 首全下（约 247 MB）
"""
import argparse
import json
import os
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PACK = os.path.join(ROOT, "soundpack")
SFX = os.path.join(PACK, "sfx")
META = os.path.join(ROOT, ".cache", "26.4.json")
INDEX = os.path.join(ROOT, ".cache", "assets36.json")
BASE = "https://resources.download.minecraft.net/%s/%s"
META_URL = "https://piston-meta.mojang.com/v1/packages/f28593f100192e4ff35c66734d29aad86fc7afd8/26.4.json"

# 挑的曲目：菜单 + 主世界几首 + 各维度的代表曲（顺序即尝试顺序，超出预算就停）
PICK = [
    # 菜单（4 首都在预算内）
    "music/menu/beginning_2", "music/menu/floating_trees", "music/menu/moog_city_2", "music/menu/mutation",
    # 主世界（music.game 池子里挑几首有代表性的）
    "music/game/a_familiar_room", "music/game/an_ordinary_day", "music/game/below_and_above",
    "music/game/comforting_memories", "music/game/floating_dream", "music/game/left_to_bloom",
    "music/game/fireflies", "music/game/lilypad", "music/game/crescent_dunes",
    # 下界 / 末地 / 创造 / 水下 / 深暗
    "music/game/nether/concrete_halls", "music/game/nether/dead_voxel", "music/game/nether/warmth",
    "music/game/end/boss", "music/game/end/alpha",
    "music/game/creative/aria_math", "music/game/creative/biome_fest",
    "music/game/water/axolotl", "music/game/deep_dark/ancestry",
]
BUDGET = 52 * 1048576


def get(url, timeout=60):
    req = urllib.request.Request(url, headers={"User-Agent": "OpusMC/1.0"})
    return urllib.request.urlopen(req, timeout=timeout).read()


def ensure_index():
    os.makedirs(os.path.dirname(META), exist_ok=True)
    if not os.path.isfile(META):
        print("取版本清单…")
        open(META, "wb").write(get(META_URL))
    meta = json.load(open(META, encoding="utf-8"))
    ai = meta["assetIndex"]
    if not os.path.isfile(INDEX):
        print("取资源索引 %s（%.1f MB）…" % (ai["id"], ai.get("size", 0) / 1048576))
        open(INDEX, "wb").write(get(ai["url"]))
    return json.load(open(INDEX, encoding="utf-8"))["objects"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--all", action="store_true")
    a = ap.parse_args()
    objs = ensure_index()
    allmusic = {k[len("minecraft/sounds/"):-4]: v for k, v in objs.items()
                if k.startswith("minecraft/sounds/music/") and k.endswith(".ogg")}
    print("索引里共 %d 首音乐" % len(allmusic))
    want = sorted(allmusic) if a.all else [n for n in PICK if n in allmusic]
    missing = [n for n in (allmusic if a.all else PICK) if n not in allmusic]
    if missing:
        print("（索引里没有，跳过：%s）" % ", ".join(missing[:5]))
    n = 0
    total = 0
    for name in want:
        dst = os.path.join(SFX, name + ".ogg")
        o = allmusic[name]
        if os.path.isfile(dst) and not a.force:
            total += os.path.getsize(dst)
            n += 1
            continue
        if total + o["size"] > BUDGET and not a.all:
            print("到预算上限（%.0f MB），剩下的跳过了" % (BUDGET / 1048576))
            break
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        url = BASE % (o["hash"][:2], o["hash"])
        try:
            data = get(url)
        except Exception as e:
            print("  下载失败 %s：%s" % (name, e))
            continue
        open(dst, "wb").write(data)
        n += 1
        total += len(data)
        print("  %-40s %5.1f MB" % (name, len(data) / 1048576))
    print("音乐：%d 个文件 / %.1f MB → %s" % (n, total / 1048576, os.path.relpath(SFX, ROOT)))


if __name__ == "__main__":
    main()
