#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把离线包（单页 payload）里**无条件运行**的模组脚本改成「按世界选择加载」。

背景
----
离线包把 7 个模组的 data.js / code.js 和匠魂、农夫乐事两个 bundle 直接内联成
静态 `<script>`（src/misc/mods_data.js、mods_code.js、两个 bundle 文件），页面一
打开就全部执行；再加上外壳里的 `window.__OFFLINE_MODS`，mods.js 把 6 个模组一股脑
设为 `Mods.active`——于是「创建新的世界」里勾选/取消模组根本没有用：进去后永远
是全部模组。

做法
----
1. 把 mods_data.js / mods_code.js 里拼接的各模组脚本按尾部的
   `;try{...__SRCS["mods/<id>/data.js"]=...}catch(e){}` 注册标记拆开；
2. 各段以字符串形式收进 `window.__MODFILES`（键就是 `mods/<id>/data.js` 这类
   相对路径——mods.js 的 `Mods.stage` 本来就认它），两个 bundle 同样收进去；
3. 段里改成 `Mods.stage('data' / 'bundle' / 'code')`：mods.js 只把
   `Mods.active`（本页为这个世界加载的模组）写进页面；
4. `tools/rebuild_from_release.py` 负责把外壳里的 `__OFFLINE_MODS` 摘掉、让
   `__makeGenWorker` 按 `Mods.active` 取、用户模组加载器按选择过滤。

可以重复运行：misc 文件已经是新格式时直接跳过。
"""

import io
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MISC = os.path.join(ROOT, "src", "misc")

NEW_HEAD = "/* 离线包模组脚本（按选择加载）"
TAIL = re.compile(
    r';try\{window\.__SRCS=window\.__SRCS\|\|\{\};'
    r'window\.__SRCS\["(mods/[a-z0-9_]+/[a-z0-9_]+\.js)"\]='
    r'document\.currentScript\.textContent;\}catch\(e\)\{\}'
)
# 尾标记之间夹着的分隔：\n;\n'use strict';\n\n
SEP = re.compile(r"\s*;?\s*(?:'use strict';)?\s*")


# 两段固定的文件头：'use strict' 之后、第 0 段模组脚本之前的部分
#   mods_data（无前缀）  'use strict';\n\n
#   mods_code（有前缀）  'use strict';\n// 离线包补回…\nif (self.OpusMC) OpusMC._finish();\n\n
HEAD_DATA = "'use strict';\n\n"
HEAD_CODE = (
    "'use strict';\n"
    "// 离线包补回：SDK 在模组 code 之前收尾（注册方块/物品编号与贴图）\n"
    "if (self.OpusMC) OpusMC._finish();\n\n"
)


def log(msg):
    print(msg, flush=True)


def read(p):
    return io.open(p, encoding="utf-8").read()


def split_mods(path, head):
    """拆开拼接的模组脚本：返回 (前缀保留段, {key: 脚本内容})。

    原文件的形状：<head> <段0> <尾0> \\n;\\n'use strict';\\n <段1> <尾1> ...
    各段在原文件里都跑在文件级 'use strict' 下，所以逐段补回。
    """
    s = read(path)
    matches = list(TAIL.finditer(s))
    if not matches:
        return s, {}
    if not s.startswith(head):
        log("  %s 的文件头和预期不一样，跳过" % os.path.basename(path))
        return s, {}

    prefix = head[len("'use strict';\n"):]  # 'use strict' 之外要保留的部分
    mods = {}
    pos = len(head)
    for k, mt in enumerate(matches):
        if k > 0:
            sep = SEP.match(s, matches[k - 1].end())
            pos = sep.end() if sep else matches[k - 1].end()
        mods[mt.group(1)] = "'use strict';\n" + s[pos:mt.start()].strip("\n")
    return prefix, mods


def dump(path, prefix, mods, stage_lines, note):
    """写成「__MODFILES 表 + Mods.stage 调用」。"""
    out = [NEW_HEAD + "\n", note + "\n"]
    if prefix.strip():
        out.append(prefix.rstrip("\n") + "\n\n")
    out.append("/* 各模组的脚本内容（mods/<id>/xxx.js）：来自拆分前的内联拼接，tools/mods_offline_repack.py 生成 */\n")
    out.append("Object.assign(window.__MODFILES || (window.__MODFILES = {}), {\n")
    for key in sorted(mods):
        body = json.dumps(mods[key], ensure_ascii=False)
        # 页面里是 <script> 包着：把 < 转义掉，免得脚本里的 </script> 把整段提前结束
        body = body.replace("<", "\\u003c")
        out.append('  %s: %s,\n' % (json.dumps(key, ensure_ascii=False), body))
    out.append("});\n\n")
    out.append(stage_lines)
    io.open(path, "w", encoding="utf-8", newline="\n").write("".join(out))
    return os.path.getsize(path)


def main():
    md = os.path.join(MISC, "mods_data.js")
    mc = os.path.join(MISC, "mods_code.js")
    tc = os.path.join(MISC, "tconstruct_bundle_inline.js")
    fd = os.path.join(MISC, "farmersdelight_bundle_inline.js")

    if NEW_HEAD in read(md)[:400]:
        log("mods_data.js 已是新格式，跳过")
        return

    # ---- data + bundle ----
    prefix, mods = split_mods(md, HEAD_DATA)
    n_data = len(mods)
    for p, key in ((tc, "mods/tconstruct/bundle.js"), (fd, "mods/farmersdelight/bundle.js")):
        if os.path.isfile(p):
            mods[key] = read(p).rstrip("\n")
    n = dump(
        md, prefix, mods,
        "/* 只把这个世界选中的模组写进页面；脚本内容在 __MODFILES，mods.js 的 stage 认这个键 */\n"
        "Mods.stage('data');\nMods.stage('bundle');\n",
        "// data.js（含两个 bundle）：原来拼接的脚本全部执行，勾选模组没有用；现在按选择加载。\n")
    log("mods_data.js：%d 个模组 data 段 + %d 个 bundle → %d KB" % (
        n_data, len(mods) - n_data, n // 1024))

    # ---- code ----
    prefix, mods = split_mods(mc, HEAD_CODE)
    n = dump(
        mc, prefix, mods,
        "Mods.stage('code');\n",
        "// code.js：同上，按这个世界选中的模组加载。\n")
    log("mods_code.js：%d 个模组段 → %d KB" % (len(mods), n // 1024))

    # ---- bundle 段留占位（内容已挪进 mods_data.js 的表）----
    for p, name in ((tc, "匠魂 bundle（tools.js 等合成的一条）"),
                    (fd, "农夫乐事 bundle（rules + 各脚本）")):
        io.open(p, "w", encoding="utf-8", newline="\n").write(
            "// %s：内容已随 mods_data.js 收进 __MODFILES（mods/<id>/bundle.js），\n"
            "// 由 Mods.stage('bundle') 按选中的模组写进页面。此文件是段占位\n"
            "//（tools/rebuild_from_release.py 按 MISC_ORDER 对应页面里的段）。\n" % name)
        log("%s → 占位" % os.path.basename(p))


if __name__ == "__main__":
    main()
