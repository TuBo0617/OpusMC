#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 Release 的整页包重建 payload.bin（不依赖 payload.original.bin）。

官方 build_payload.py 需要上游已删除的原始外壳（里面有「粉丝修复补丁」那一段），
干净 clone 跑不通。本脚本换了个等价做法：把 Release 里已经构建好的整页当作外壳，

  1. 取出整页（本地 payload_pkg/ 或 payload.bin，都没有就从 Release 下载）；
  2. 把整页里残留的旧品牌名（TinyMC / YYMC / yymc）统一刷成 Voxel，跳过 base64 段；
  3. 按页面里 `/* ==== 名字 ==== */` 标记，用 src/ 下同名文件替换每一段（97 个 js + 7 个 misc）；
  4. 校验段数与被替换内容，gzip 后写回 payload.bin。

音效内联块原样保留（它本来就在整页里），所以不用重新打包 4299 个音频文件。

用法：
    python3 tools/rebuild_from_release.py                  # 本地有 payload_pkg/payload.bin 就直接用
    python3 tools/rebuild_from_release.py --download       # 强制从 Release 下载外壳
    python3 tools/rebuild_from_release.py --page shell.html
"""

import argparse
import gzip
import json
import os
import re
import sys
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

from build_payload import MARKER, MISC_ORDER, SRC  # noqa: E402

OUT = os.path.join(ROOT, "payload.bin")
PKG_PAYLOAD = os.path.join(ROOT, "payload_pkg", "payload.bin")
PKG_ZIP = os.path.join(ROOT, "payload_pkg.zip")
CACHE = os.path.join(ROOT, "payload.original.bin")  # 可选：本地缓存的外壳页面

RELEASE_URLS = [
    "https://github.com/TuBo0617/VoxelMC/releases/download/v1.0.0/payload_pkg.zip",
    "https://github.com/AuroraGamesStudio/TinyMC/releases/download/v1.0.0/payload_pkg.zip",
]
EXPECT_MARKERS = 104
EXPECT_JS = 97
EXPECT_MISC = 7
# 已经整个删掉的源码段：外壳里还有，但重建时整段丢掉（连标记一起），页面里不再出现
#   js/shareholders.js — 股东名单，本项目去掉了 B站 账号体系，这个界面一并删除
DROPPED = {"js/shareholders.js"}
DROP_MARKERS = EXPECT_MARKERS - len(DROPPED)
DROP_JS = EXPECT_JS - sum(1 for d in DROPPED if d.startswith("js/"))

# ---- 音效直连 ----
# 官方 resources.download.minecraft.net 没有 Access-Control-Allow-Origin，浏览器 fetch 会拦；
# jsDelivr 上的官方资源镜像内容同字节、带 CORS，且国内有节点，所以默认走它。
SOUND_VERSION = "26.3"
SOUND_MIRRORS = [
    "https://cdn.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@%s/assets/minecraft/sounds/",
    "https://fastly.jsdelivr.net/gh/InventivetalentDev/minecraft-assets@%s/assets/minecraft/sounds/",
]
CACHE_DIR = os.path.join(ROOT, ".cache")

# 外壳里要清洗掉的旧品牌名（TinyMC 是上游品牌，YYMC 更早，OpusMC 是本作改名前的旧名）
NAME_RE = re.compile(r"[Tt][Ii][Nn][Yy][Mm][Cc]|YYMC|yymc|OpusMC|opusmc|OPUSMC")
B64_CHAR = re.compile(r"[A-Za-z0-9+/=]")


def log(msg):
    print(msg, flush=True)


def brand_of(word):
    if word == "YYMC":
        return "Voxel"
    if word in ("yymc", "tinymc", "opusmc"):
        return "voxel"
    if word.isupper():
        return "VOXEL"
    return "Voxel"


def _in_base64(text, start, end, min_len=120):
    a = start
    while a > 0 and B64_CHAR.match(text[a - 1]):
        a -= 1
    b = end
    while b < len(text) and B64_CHAR.match(text[b]):
        b += 1
    return b - a > min_len


def rebrand(text):
    """旧品牌名 → Voxel，跳过 base64 资源段（那里改字会毁贴图/音效）。"""
    out, pos, done, skipped = [], 0, 0, 0
    for m in NAME_RE.finditer(text):
        if _in_base64(text, m.start(), m.end()):
            skipped += 1
            continue
        out.append(text[pos:m.start()])
        out.append(brand_of(m.group(0)))
        pos = m.end()
        done += 1
    out.append(text[pos:])
    return "".join(out), done, skipped


def read_page(args):
    """返回 (来源说明, 整页 HTML 文本)。优先用缓存里的原始外壳，保证每次构建起点一致。"""
    if args.page:
        raw = open(args.page, "rb").read()
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        return args.page, raw.decode("utf-8")

    pristine = os.path.join(CACHE_DIR, "shell_page.bin")
    if not args.download and os.path.isfile(pristine):
        raw = open(pristine, "rb").read()
        if raw[:2] == b"\x1f\x8b":
            raw = gzip.decompress(raw)
        return pristine, raw.decode("utf-8")

    if not args.download:
        for path in (PKG_PAYLOAD, OUT, CACHE):
            if os.path.isfile(path):
                raw = open(path, "rb").read()
                if raw[:2] == b"\x1f\x8b":
                    raw = gzip.decompress(raw)
                return path, raw.decode("utf-8")

    if os.path.isfile(PKG_ZIP) and not args.download:
        with zipfile.ZipFile(PKG_ZIP) as z:
            raw = z.read("payload.bin")
        return PKG_ZIP, gzip.decompress(raw).decode("utf-8")

    last = None
    for url in RELEASE_URLS:
        try:
            log("下载外壳：%s" % url)
            handlers = []
            if args.proxy:
                handlers.append(urllib.request.ProxyHandler({"http": args.proxy, "https": args.proxy}))
            opener = urllib.request.build_opener(*handlers)
            req = urllib.request.Request(url, headers={"User-Agent": "Voxel-build/1.0"})
            with opener.open(req, timeout=180) as resp:
                data = resp.read()
            if zipfile.is_zipfile(__import__("io").BytesIO(data)):
                with zipfile.ZipFile(__import__("io").BytesIO(data)) as z:
                    raw = z.read("payload.bin")
            else:
                raw = data
            if raw[:2] == b"\x1f\x8b":
                raw = gzip.decompress(raw)
            text = raw.decode("utf-8")
            # 存一份原始外壳，后续构建都从它出发（避免"用自己上次的产物当外壳"导致漂移）
            os.makedirs(CACHE_DIR, exist_ok=True)
            with open(pristine, "wb") as f:
                f.write(gzip.compress(raw, compresslevel=6))
            return url, text
        except Exception as exc:  # noqa: BLE001
            last = exc
            log("  失败：%s" % exc)
    sys.exit("拿不到外壳页面（最后一次错误：%s）" % last)


def get_json(url, proxy=None, timeout=180):
    handlers = []
    if proxy:
        handlers.append(urllib.request.ProxyHandler({"http": proxy, "https": proxy}))
    opener = urllib.request.build_opener(*handlers)
    req = urllib.request.Request(url, headers={"User-Agent": "Voxel-build/1.0"})
    with opener.open(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def load_asset_index(version, proxy):
    """Mojang 官方资源索引（缓存到 .cache/，内容哈希永远不变，只需下这一次）。"""
    path = os.path.join(CACHE_DIR, "asset_index_%s.json" % version)
    if os.path.isfile(path):
        return json.load(open(path, encoding="utf-8"))
    log("取资源索引：Minecraft %s ..." % version)
    manifest = get_json("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", proxy)
    url = next((v["url"] for v in manifest["versions"] if v["id"] == version), None)
    if not url:
        sys.exit("版本清单里没有 %s" % version)
    meta = get_json(url, proxy)
    index = get_json(meta["assetIndex"]["url"], proxy)
    os.makedirs(CACHE_DIR, exist_ok=True)
    json.dump(index, open(path, "w", encoding="utf-8"))
    return index


def thin_sounds(page, args):
    """把 49MB 的内联音效 base64 换成「事件表 + 资源镜像地址」。

    页面里只剩下事件表（约 350KB），每个音效第一次播放时才从镜像下载，
    所以首屏要拉的整页从 ~97MB 掉到 ~48MB。
    """
    i = page.find("/* 内联音效包")
    if i < 0:
        log("页面里没有内联音效块，跳过（已经瘦过了？）")
        return page
    st = page.rfind("<script", 0, i)
    en = page.find("</script>", i) + len("</script>")
    if st < 0 or en <= st:
        sys.exit("内联音效块边界找不到")

    block = page[st:en]
    a = block.find("window.SOUND_EVENTS = ")
    b = block.find("\nwindow.SOUNDS = ", a)
    if a < 0 or b < 0:
        sys.exit("内联音效块结构变了：找不到 SOUND_EVENTS / SOUNDS")
    a += len("window.SOUND_EVENTS = ")
    events = json.loads(block[a:b].strip().rstrip(";"))
    names = sorted({s["name"] for lst in events.values() for s in lst})

    have = set()
    try:
        index = load_asset_index(args.sound_version, args.proxy)
        for k in index["objects"]:
            if k.startswith("minecraft/sounds/") and k.endswith(".ogg"):
                have.add(k[len("minecraft/sounds/"):-4])
    except Exception as exc:  # noqa: BLE001
        log("  取不到资源索引（%s），跳过可用性检查" % exc)
        have = set(names)
    missing = [n for n in names if n not in have]

    bases = [m % args.sound_version for m in SOUND_MIRRORS]
    slim = (
        "<script>\n"
        "/* 音效直连资源镜像：只留事件表，每个音效首次播放时才下载（构建时生成）\n"
        "   官方 resources.download.minecraft.net 无 CORS 头，故用 jsDelivr 上的同字节镜像 */\n"
        "window.SOUND_BASES = %s;\n"
        "window.SOUND_EVENTS = %s;\n"
        "window.SOUNDS = { events: window.SOUND_EVENTS, files: null };\n"
        "</script>" % (
            json.dumps(bases, separators=(",", ":")),
            json.dumps(events, separators=(",", ":"), ensure_ascii=False),
        )
    )
    log("音效瘦身：%d 个事件 / %d 个文件，镜像可用 %d 个，缺 %d 个（缺的与原包一样是静音）" % (
        len(events), len(names), len(names) - len(missing), len(missing)))
    if missing:
        log("  缺的样例：%s" % ", ".join(missing[:5]))
    log("  内联块 %.1f MB → %.2f MB" % ((en - st) / 1048576, len(slim.encode()) / 1048576))
    return page[:st] + slim + page[en:]


# 外壳里有一段「原版注入版」补丁，会把 RoomService 强制指回上游的 B站 服务器，
# 那样 netconfig.js 里关掉账号服务的设置就白做了（登录/三连的门又会回来）。
# 这里只摘掉这一行，同一段里的其他内容（AI 标识等）原样保留。
ROOM_OVERRIDE = "RoomService.base = function () { return 'https://xz.honghemc.cn:8443'; };"


def inject_sounds(page):
    """把页面里那段音效表换成 soundpack 里的全套（含 26.3 / 26.4 的新事件）。

    外壳页面带着上一版构建写进去的事件表（26.3 那会儿的，没有 brittle_ice / icicle /
    poplar_leaves / shelf_mushroom 这些），audio.js 一看到 window.SOUNDS 就认为音效包已就绪，
    根本不会再去加载 js/sound_events.js —— 所以新方块的音效永远播不出来。这里直接在整页里替换。
    """
    import json as _json
    try:
        import build_sound_events as BSE
    except ImportError:
        return page, 0
    events, used, sfx = BSE.collect()
    if not events:
        log("soundpack 不完整，跳过音效注入")
        return page, 0
    a = page.find("window.SOUND_EVENTS = ")
    if a < 0:
        log("页面里没有 SOUND_EVENTS，跳过音效注入")
        return page, 0
    a += len("window.SOUND_EVENTS = ")
    b = page.find("\nwindow.SOUNDS = ", a)
    if b < 0:
        log("页面里找不到 SOUNDS 行，跳过音效注入")
        return page, 0
    old_len = b - a
    body = _json.dumps(events, ensure_ascii=False, separators=(",", ":"))
    page = page[:a] + body + page[b:]
    log("音效事件表换成 soundpack 的：%d 个事件 / %d 个文件（表 %.0f KB，原 %.0f KB）" % (
        len(events), len(used), len(body) / 1024, old_len / 1024))
    return page, 1


def fix_sound_bases(page):
    """音效改回同源。

    上一版构建把音效指向 jsDelivr 上的 minecraft-assets 镜像（SOUND_BASES），但那个仓库里
    没有 sounds 目录（实测 403/404），线上每个音效都拿不到，只能退回程序合成音。
    现在音效文件跟着站点一起发（sounds/sfx/*.m4a，见 tools/build_sound_events.py 与
    pages/prepare.py），这里把这组地址清空，audio.js 就会用同源的 sounds/sfx/<name>.m4a。
    """
    page, n = re.subn(r"window\.SOUND_BASES\s*=\s*\[[^\]]*\]", "window.SOUND_BASES = []", page)
    return page, n


def strip_room_override(page):
    if ROOM_OVERRIDE not in page:
        return page, 0
    page = page.replace(ROOM_OVERRIDE,
                        "/* 本项目已去掉 B站 服务器：联机走本机/自建信令，见 js/netconfig.js */")
    return page, 1


# 离线包外壳里这一行让 mods.js 把 6 个模组一股脑设为 active（"离线包：全装"），
# 于是「创建新的世界」里勾选/取消模组全不生效。模组脚本段（src/misc/mods_data.js、
# mods_code.js，由 tools/mods_offline_repack.py 生成）改成按 Mods.stage 加载后，
# 这一行必须摘掉，否则 stage() 还是会被它短路。
OFFLINE_MODS_LINE = re.compile(r"window\.__OFFLINE_MODS\s*=\s*\[[^\]]*\]\s*;?")


def strip_offline_mods(page):
    page, n = OFFLINE_MODS_LINE.subn("", page)
    return page, n


# gen worker 的 importScripts 清单写死了 7 个模组的 data.js：这样不管这个世界选了
# 哪些模组，worker 都全装。改成按本页的 Mods.active 取（内容在 __MODFILES 里，
# 由 misc 段的表提供）。
GEN_WORKER_LIST = re.compile(
    r'for \(var i = 0; i < \[[^\]]*\]\.length; i\+\+\) \{\s*'
    r'var k = \[[^\]]*\]\[i\];',
    re.S,
)
GEN_WORKER_REPL = (
    'var list = ["worldgen_data.js", "blockdata.js", "modapi.js", "worldgen.js", '
    '"structures_data.js", "structgen.js", "structtypes.js"];\n'
    '    if (window.Mods && Mods.active) for (var j = 0; j < Mods.active.length; j++) '
    'list.push("mods/" + Mods.active[j] + "/data.js");\n'
    '    for (var i = 0; i < list.length; i++) {\n'
    '    var k = list[i];'
)


def patch_gen_worker_list(page):
    page, n = GEN_WORKER_LIST.subn(GEN_WORKER_REPL, page)
    return page, n


# 「Voxel 用户模组」两段（数据段/代码段）把 __BUILTIN_MODS + localStorage 里
# 玩家导入的模组一股脑全部 eval：沉浸盔甲（不在模组索引里）保持全装没问题，但
# 幸运方块（索引里的可选模组）也得按选择来。在合并清单后加一道过滤：
# 不在索引里的照常全装，在索引里的只有这个世界选中时才装。
USERMOD_CONCAT = (
    "  try { list = list.concat(JSON.parse(localStorage.getItem('Voxel-usermods') || '[]') || []); } catch (e) {}"
)
USERMOD_FILTER = USERMOD_CONCAT + (
    "\n"
    "  // 离线包按选择加载：索引里的可选模组只在 Mods.active 里才装；\n"
    "  // 不在索引里的（沉浸盔甲、玩家自己导入的）保持全装\n"
    "  try {\n"
    "    var ix = (window.__MODINDEX || {}).mods || [], ids = {};\n"
    "    for (var q = 0; q < ix.length; q++) ids[ix[q].id] = 1;\n"
    "    list = list.filter(function (m) { return !ids[m.id] || (window.Mods && Mods.active || []).indexOf(m.id) >= 0; });\n"
    "  } catch (e) {}"
)


def patch_usermod_loaders(page):
    page, n = page.replace(USERMOD_CONCAT, USERMOD_FILTER), page.count(USERMOD_CONCAT)
    return page, n


# 启动画面（外壳里的蓝底大 Logo 的 #boot）统一成 index.html 下载资源画面那一套深色细条：
# 纯色深底 + 居中细进度条 + 左上阶段/百分比 + 左下版本字，加载过程中不再跳成另一个风格
BOOT_CSS_RE = re.compile(r"  #boot \{.*?\n  #bootnote \{[^\n]*\}\n", re.S)
BOOT_CSS_NEW = (
    "  #boot { position: absolute; inset: 0; z-index: 4; display: flex; flex-direction: column; align-items: center;"
    " justify-content: center; color: #fff;"
    " background: radial-gradient(120% 90% at 50% 42%, #191919 0%, #101010 55%, #080808 100%);"
    " font-family: ui-monospace, SFMono-Regular, \"Cascadia Mono\", Menlo, Consolas, \"Microsoft YaHei\", monospace; }\n"
    "  #bootpanel { width: min(340px, 76vw); display: flex; flex-direction: column; align-items: stretch; gap: 10px; }\n"
    "  #bootrow { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 12.5px;"
    " letter-spacing: .06em; color: #d8d8d8; text-shadow: 1px 1px 0 #000; }\n"
    "  #bootphase { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n"
    "  #bootpct { color: #9a9a9a; font-variant-numeric: tabular-nums; }\n"
    "  #bootbar { height: 3px; background: rgba(255,255,255,.16); overflow: hidden; box-shadow: 0 1px 0 rgba(0,0,0,.6); }\n"
    "  #bootbar i { display: block; height: 100%; width: 0; background: #f2f2f2; transition: width .18s linear; }\n"
    "  #boottext { font-size: 11.5px; letter-spacing: .04em; color: #7d7d7d; min-height: 1.2em; text-shadow: 1px 1px 0 #000; }\n"
    "  #bootnote { position: absolute; left: 8px; bottom: 6px; font-size: 10.5px; color: #5c5c5c; letter-spacing: .04em; }\n"
)
BOOT_HTML_RE = re.compile(
    r'<div id="boot"><b>[^<]*</b><div id="bootbar"><i></i></div>'
    r'<div id="boottext">[^<]*</div><div id="bootnote">[^<]*</div></div>'
)
BOOT_HTML_NEW = (
    '<div id="boot"><div id="bootpanel"><div id="bootrow">'
    '<span id="bootphase">正在加载资源</span><span id="bootpct">0%</span></div>'
    '<div id="bootbar"><i></i></div><div id="boottext"></div></div>'
    '<div id="bootnote">Voxel · 网页版</div></div>'
)
BOOT_JS_VARS_OLD = (
    "var bar = document.querySelector('#bootbar i'), txt = document.getElementById('boottext'),"
    " total = 90, got = 0, shown = 0;"
)
BOOT_JS_VARS_NEW = (
    "var bar = document.querySelector('#bootbar i'), txt = document.getElementById('boottext'),"
    " ph = document.getElementById('bootphase'), pc = document.getElementById('bootpct'),"
    " total = 90, got = 0, shown = 0;"
)
BOOT_JS_TEXT_OLD = (
    "txt.textContent = (more ? '正在加载… ' : (self.BOOT_STEP || '正在准备世界') + '… ')"
    " + Math.floor(shown) + '%';"
)
BOOT_JS_TEXT_NEW = (
    "var stp = Math.floor(shown);\n"
    "      if (pc) pc.textContent = stp + '%';\n"
    "      if (ph) ph.textContent = more ? '正在下载资源' : (self.BOOT_STEP || '正在准备世界');\n"
    "      txt.textContent = more ? '正在准备资源 ' + got + ' / ' + all : '';"
)


def patch_boot_screen(page):
    """把外壳的蓝底大 Logo 启动画面换成和 index.html 下载资源同一套画面。"""
    page, n1 = BOOT_CSS_RE.subn(lambda m: BOOT_CSS_NEW, page, count=1)
    page, n2 = BOOT_HTML_RE.subn(lambda m: BOOT_HTML_NEW, page, count=1)
    n3 = page.count(BOOT_JS_VARS_OLD)
    if n3:
        page = page.replace(BOOT_JS_VARS_OLD, BOOT_JS_VARS_NEW, 1)
    n4 = page.count(BOOT_JS_TEXT_OLD)
    if n4:
        page = page.replace(BOOT_JS_TEXT_OLD, BOOT_JS_TEXT_NEW, 1)
    log("启动画面统一为下载画面风格：CSS %d，HTML %d，脚本变量 %d，文案 %d" % (n1, n2, n3, n4))
    return page


def build(page):
    markers = list(MARKER.finditer(page))
    # 外壳来源不同，段数会不同：上游 v1.0.0 的整页还带着 shareholders.js（104 段），
    # 本项目自己发出去的整页已经把它丢掉了（103 段）。两种都接受。
    if len(markers) not in (EXPECT_MARKERS, DROP_MARKERS):
        sys.exit("页面里的分段标记数量异常：%d（应为 %d 或 %d）" % (len(markers), EXPECT_MARKERS, DROP_MARKERS))
    js_count = sum(1 for m in markers if m.group(1).startswith("js/"))
    if js_count not in (EXPECT_JS, DROP_JS):
        sys.exit("js 段数异常：%d（应为 %d 或 %d）" % (js_count, EXPECT_JS, DROP_JS))

    pieces, pos, misc_i, dropped = [], 0, 0, 0
    for m in markers:
        start = m.end()
        end = page.find("</script>", start)
        if end < 0:
            sys.exit("%s：段尾找不到 </script>" % m.group(1))
        name = m.group(1)
        if name.startswith("js/"):
            rel = name
        else:
            if misc_i >= len(MISC_ORDER):
                sys.exit("misc 段多于 MISC_ORDER 条目")
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        path = os.path.join(SRC, rel)
        if rel in DROPPED or not os.path.isfile(path):
            # 源文件已删：整段（<script> + 标记 + 内容 + </script>）一起丢掉。
            # 只丢到标记会把开头那个空的 <script> 留下，下一页的 <script> 就被它吞掉，
            # 后面的整段脚本全部变成语法错误（2026-12-06: live.js 就是这么没跑的）。
            open_tag = page.rfind("<script", pos, m.start())
            if open_tag < 0:
                sys.exit("%s：段前找不到 <script> 开标签" % name)
            pieces.append(page[pos:open_tag])
            pos = end + len("</script>")
            dropped += 1
            log("丢弃已删除的段：%s" % name)
            continue
        pieces.append(page[pos:start])
        body = open(path, encoding="utf-8").read().rstrip("\n") + "\n"
        if "</script>" in body:
            sys.exit("%s 里有 </script>，无法内联" % rel)
        pieces.append(body)
        pos = end
    pieces.append(page[pos:])
    return "".join(pieces), misc_i, dropped


def main():
    ap = argparse.ArgumentParser(description="从 Release 整页重建 payload.bin")
    ap.add_argument("--page", help="直接用这个整页文件当外壳")
    ap.add_argument("--download", action="store_true", help="强制从 Release 下载外壳")
    ap.add_argument("--proxy", default=os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy"),
                    help="下载外壳用的代理，默认取 HTTPS_PROXY 环境变量")
    ap.add_argument("--out", default=OUT, help="输出的 payload.bin 路径")
    ap.add_argument("--sounds", choices=("cdn", "inline"), default="cdn",
                    help="cdn=音效运行时直连资源镜像（包小、首屏快）；inline=照旧把 4299 个音效内联进整页")
    ap.add_argument("--sound-version", default=SOUND_VERSION, help="音效对应的游戏版本，默认 %s" % SOUND_VERSION)
    args = ap.parse_args()

    src, page = read_page(args)
    log("外壳来源：%s（%.1f MB）" % (src, len(page) / 1048576))

    page, n, skipped = rebrand(page)
    log("外壳品牌统一为 Voxel：%d 处（跳过 base64 段 %d 处）" % (n, skipped))

    if args.sounds == "cdn":
        page = thin_sounds(page, args)

    page, n_room = strip_room_override(page)
    if n_room:
        log("已摘掉外壳里强制指向上游服务器的补丁（%d 处）" % n_room)

    page, n = strip_offline_mods(page)
    if n:
        log("已摘掉外壳的 __OFFLINE_MODS（%d 处）：模组改按世界选择加载" % n)

    page, n = patch_gen_worker_list(page)
    if n:
        log("gen worker 的模组清单改为按 Mods.active 取（%d 处）" % n)

    page, n = patch_usermod_loaders(page)
    if n:
        log("用户模组加载器加了按选择过滤（%d 处）" % n)

    page = patch_boot_screen(page)

    page, n_snd = fix_sound_bases(page)
    if n_snd:
        log("音效地址改回同源（清掉 %d 处失效的镜像地址）" % n_snd)

    page, n_ev = inject_sounds(page)
    if n_ev:
        log("音效事件表已更新")

    new_page, misc_used, dropped = build(page)
    if misc_used != EXPECT_MISC:
        sys.exit("misc 段数异常：%d（应为 %d）" % (misc_used, EXPECT_MISC))

    # 外壳本来就没有这一段（本项目自己发的整页）时 dropped=0，也算正常
    if dropped not in (len(DROPPED), 0):
        sys.exit("丢弃的段数不对：%d（应为 %d 或 0）" % (dropped, len(DROPPED)))

    # 自检：重新解析新页面，逐段与 src 比对
    checks = list(MARKER.finditer(new_page))
    if len(checks) != DROP_MARKERS:
        sys.exit("自检失败：新页面分段数 %d（应为 %d）" % (len(checks), DROP_MARKERS))
    left = [m.group(1) for m in checks if m.group(1) in DROPPED]
    if left:
        sys.exit("自检失败：这些段本该删掉却还在：%s" % ", ".join(left))
    misc_i = 0
    for m in checks:
        start = m.end()
        end = new_page.find("</script>", start)
        name = m.group(1)
        if name.startswith("js/"):
            rel = name
        else:
            rel = "misc/" + MISC_ORDER[misc_i]
            misc_i += 1
        want = open(os.path.join(SRC, rel), encoding="utf-8").read().rstrip("\n")
        if new_page[start:end].rstrip("\n") != want:
            sys.exit("自检失败：%s 段内容与源文件不一致" % rel)
    log("自检通过：%d 段（%d js + %d misc）与 src/ 一致，已丢弃 %d 段" % (
        DROP_MARKERS, DROP_JS, EXPECT_MISC, dropped))

    data = gzip.compress(new_page.encode("utf-8"), compresslevel=6)
    with open(args.out, "wb") as f:
        f.write(data)
    log("已写出 %s：%.2f MB（整页 %.1f MB）" % (
        os.path.relpath(args.out, ROOT), len(data) / 1048576, len(new_page) / 1048576))

    title = re.search(r"<title>(.*?)</title>", new_page)
    log("页面标题：%s" % (title.group(1) if title else "（无）"))


if __name__ == "__main__":
    main()
