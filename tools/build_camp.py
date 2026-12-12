#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""把 26.3「荒野行旅」的废弃营地（abandoned camp）从官方客户端 jar 转进 structures_data.js。

数据形状和 tools/build_structures.py（26.2 那套，没在这个仓库里）一致：
  * STRUCT_DATA.states / rot / mir —— 方块状态表与旋转/镜像表（新状态接在末尾，老索引不动）
  * STRUCT_DATA.templates —— 每个模板：size / pal（状态索引）/ off+n（BLOB 里的 5 字节记录）/ jig / be
  * STRUCT_DATA.structure / structure_set / template_pool / biome_tags / loot
  * 模板方块数据装进第二个 gzip 块 STRUCT_CAMP_BLOB（structgen.js 启动时接在 26.2 的 BLOB 后面，
    所以这里 templates[*].off 已经按 26.2 BLOB 的记录数做了偏移）

用法：
    python3 tools/build_camp.py client-26.3.jar

生成的内容全部追加在 src/js/structures_data.js 末尾的“26.3 废弃营地”段里，可以反复跑（整段替换）。
"""
import argparse
import base64
import gzip
import json
import os
import re
import struct
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_JS = os.path.join(ROOT, 'src', 'js', 'structures_data.js')
MARKER = '// ---- 26.3 Wilderness Bound（荒野行旅）：废弃营地 abandoned camp'
STRUCT_DIR = 'data/minecraft/structure/abandoned_camp/'
WORLDGEN = 'data/minecraft/worldgen/'
BIOME_TAG = 'data/minecraft/tags/worldgen/biome/has_structure/'
STRUCT_TAG = 'data/minecraft/tags/worldgen/structure/'
LOOT_DIR = 'data/minecraft/loot_table/'
HOR = ['north', 'east', 'south', 'west']


# ---- NBT（只读；Java 版结构文件是 gzip 的大端 NBT）----------------------------------------------
class Tag(object):
    __slots__ = ('id', 'value')

    def __init__(self, tid, value):
        self.id = tid
        self.value = value


TAG_END, TAG_BYTE, TAG_SHORT, TAG_INT, TAG_LONG, TAG_FLOAT, TAG_DOUBLE = 0, 1, 2, 3, 4, 5, 6
TAG_BYTE_ARRAY, TAG_STRING, TAG_LIST, TAG_COMPOUND, TAG_INT_ARRAY, TAG_LONG_ARRAY = 7, 8, 9, 10, 11, 12


class NBT(object):
    def __init__(self, data):
        self.b = data
        self.i = 0

    def take(self, n):
        v = self.b[self.i:self.i + n]
        self.i += n
        return v

    def payload(self, tid):
        if tid == TAG_BYTE:
            return struct.unpack('>b', self.take(1))[0]
        if tid == TAG_SHORT:
            return struct.unpack('>h', self.take(2))[0]
        if tid == TAG_INT:
            return struct.unpack('>i', self.take(4))[0]
        if tid == TAG_LONG:
            return struct.unpack('>q', self.take(8))[0]
        if tid == TAG_FLOAT:
            return struct.unpack('>f', self.take(4))[0]
        if tid == TAG_DOUBLE:
            return struct.unpack('>d', self.take(8))[0]
        if tid == TAG_BYTE_ARRAY:
            n = struct.unpack('>i', self.take(4))[0]
            return list(self.take(n))
        if tid == TAG_STRING:
            n = struct.unpack('>H', self.take(2))[0]
            return self.take(n).decode('utf-8')
        if tid == TAG_LIST:
            et = self.take(1)[0]
            n = struct.unpack('>i', self.take(4))[0]
            return [self.payload(et) for _ in range(n)]
        if tid == TAG_COMPOUND:
            out = {}
            while True:
                t = self.take(1)[0]
                if t == TAG_END:
                    return out
                n = struct.unpack('>H', self.take(2))[0]
                name = self.take(n).decode('utf-8')
                out[name] = Tag(t, self.payload(t))
        if tid == TAG_INT_ARRAY:
            n = struct.unpack('>i', self.take(4))[0]
            return list(struct.unpack('>%di' % n, self.take(4 * n)))
        if tid == TAG_LONG_ARRAY:
            n = struct.unpack('>i', self.take(4))[0]
            return list(struct.unpack('>%dq' % n, self.take(8 * n)))
        raise ValueError('bad tag %d' % tid)

    def root(self):
        self.take(1)
        n = struct.unpack('>H', self.take(2))[0]
        self.take(n)
        return self.payload(TAG_COMPOUND)


def plain(x):
    if isinstance(x, Tag):
        if x.id == TAG_COMPOUND:
            return dict((k, plain(v)) for k, v in x.value.items())
        if x.id == TAG_LIST:
            return [plain(v) for v in x.value]
        return x.value
    if isinstance(x, dict):
        return dict((k, plain(v)) for k, v in x.items())
    if isinstance(x, list):
        return [plain(v) for v in x]
    return x


def nbt_load(raw):
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    return plain(NBT(raw).root())


# ---- 方块状态字符串 ------------------------------------------------------------------------------
def brace_object(s, start):
    """从 s[start] == '{' 起按括号配对截出完整 JSON 对象（跳过字符串里的括号）。"""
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
                return s[start:i + 1]
        i += 1
    raise ValueError('unbalanced')


def read_structures_data():
    full = open(DATA_JS, encoding='utf-8').read()
    m = re.search(r'self\.STRUCT_DATA\s*=\s*\{', full)
    if not m:
        sys.exit('structures_data.js 里找不到 STRUCT_DATA')
    obj = brace_object(full, m.end() - 1)
    b = re.search(r'self\.STRUCT_BLOB\s*=\s*"([^"]*)"', full)
    if not b:
        sys.exit('structures_data.js 里找不到 STRUCT_BLOB')
    old_blob = gzip.decompress(base64.b64decode(b.group(1)))
    return full, json.loads(obj), old_blob


def strip_ns(n):
    return n.replace('minecraft:', '') if isinstance(n, str) else n


def state_name(state):
    return strip_ns(state.get('id') or state.get('Name'))


def state_props(state):
    return state.get('properties') or state.get('Properties') or {}


def canon(name, props):
    out = dict((k, str(v)) for k, v in props.items())
    if not out:
        return strip_ns(name)
    return '%s[%s]' % (strip_ns(name), ','.join('%s=%s' % (k, out[k]) for k in sorted(out)))


def parse_canon(s):
    k = s.find('[')
    if k < 0:
        return strip_ns(s), {}
    props = {}
    for kv in s[k + 1:-1].split(','):
        a, _, v = kv.partition('=')
        props[a] = v
    return strip_ns(s[:k]), props


def rot_dir(v, n):
    return HOR[(HOR.index(v) + n) % 4] if v in HOR else v


def rot_state(canon_str, n):
    """绕 y 轴顺时针转 n 个 90°（和结构数据 rot 表的约定一致：rot[1] 是 north→east）。"""
    name, props = parse_canon(canon_str)
    out = {}
    for k, v in props.items():
        if k in HOR:
            continue
        if k == 'facing':
            out[k] = rot_dir(v, n)
        elif k == 'axis':
            out[k] = 'y' if v == 'y' else (v if n % 2 == 0 else ('x' if v == 'z' else 'z'))
        elif k == 'orientation':
            out[k] = '_'.join(rot_dir(p, n) for p in v.split('_'))
        elif k == 'rotation':
            out[k] = str((int(v) + 4 * n) % 16)
        else:
            out[k] = v
    for k, v in props.items():
        if k in HOR:
            out[rot_dir(k, n)] = v
    return canon(name, out)


class StateTable(object):
    def __init__(self, states, rot, mir):
        self.states = states
        self.rot = rot
        self.mir = mir
        self.index = dict((s, i) for i, s in enumerate(states))
        self.next = len(states)
        self.new = []

    def get(self, s):
        i = self.index.get(s)
        if i is not None:
            return i
        i = self.next
        self.next += 1
        self.index[s] = i
        self.new.append(s)
        return i

    def finish(self):
        """给所有新状态补四个旋转；旋转出来的变体也补上（闭包）。mir 用恒等：营地是 jigsaw，只转不镜像。"""
        rots = {}
        k = 0
        while k < len(self.new):
            s = self.new[k]
            k += 1
            i = self.index[s]
            rots[i] = [self.get(rot_state(s, n)) for n in range(4)]
        base = len(self.states)
        self.states.extend(self.new)
        for j in range(len(self.new)):
            i = base + j
            self.rot.append(rots[i])
            self.mir.append([i, i])
        return self.new


# ---- 模板转换 ------------------------------------------------------------------------------------
def build_templates(z, table, base_records):
    names = sorted(n for n in z.namelist() if n.startswith(STRUCT_DIR) and n.endswith('.nbt'))
    templates = {}
    blob = bytearray()
    extra_blocks = 0
    record = 0
    for path in names:
        r = nbt_load(z.read(path))
        key = 'abandoned_camp/' + path[len(STRUCT_DIR):-4]
        size = r['size']
        pals = r.get('palettes') or [r['palette']]
        pal_groups = [[table.get(canon(state_name(st), state_props(st))) for st in pal] for pal in pals]
        block_at = dict((tuple(b['pos']), b) for b in r['blocks'])
        records = []  # (x, y, z, palette index)
        jigs = []
        bes = []
        for p, b in block_at.items():
            st = pals[0][b['state']]
            nm = state_name(st)
            props = state_props(st)
            nbt = b.get('nbt') or {}
            if nm == 'jigsaw':
                orientation = props.get('orientation') or 'north_up'
                parts = orientation.split('_')
                front, top = parts[0], parts[1] if len(parts) > 1 else 'up'
                fn, fp = parse_canon(nbt.get('final_state') or 'minecraft:air')
                jigs.append([p[0], p[1], p[2], front + '_' + top,
                             strip_ns(nbt.get('name', '')), strip_ns(nbt.get('target', '')),
                             strip_ns(nbt.get('pool', '')), nbt.get('joint', 'aligned'),
                             table.get(canon(fn, fp)), nbt.get('placement_priority', 0),
                             nbt.get('selection_priority', 0)])
            elif 'LootTable' in nbt:
                bes.append([p[0], p[1], p[2], 'loot', strip_ns(nbt['LootTable'])])
            records.append((p[0], p[1], p[2], b['state']))
        # 坐垫在官方是实体（Cushion extends BlockAttachedEntity）；这个项目里没有实体，落成坐垫方块
        for e in r.get('entities') or []:
            en = e.get('nbt') or {}
            if en.get('id') != 'minecraft:cushion':
                continue
            color = en.get('color') or 'white'
            bp = tuple(e.get('blockPos') or [int(e['pos'][0]), int(e['pos'][1]), int(e['pos'][2])])
            pos = bp if bp not in block_at else (bp[0], bp[1] + 1, bp[2])
            if not (0 <= pos[0] < size[0] and 0 <= pos[1] < size[1] and 0 <= pos[2] < size[2]):
                pos = (min(max(pos[0], 0), size[0] - 1), min(max(pos[1], 0), size[1] - 1), min(max(pos[2], 0), size[2] - 1))
            if pos in block_at:
                continue
            for pal in pal_groups:
                pal.append(table.get(color + '_cushion'))
            records.append((pos[0], pos[1], pos[2], len(pal_groups[0]) - 1))
            extra_blocks += 1
        start = record
        for (bx, by, bz, pi) in records:
            if not (0 <= bx < 256 and 0 <= by < 256 and 0 <= bz < 256):
                raise ValueError('%s: block out of 0..255 %s' % (key, (bx, by, bz)))
            blob += bytes((bx, by, bz, pi & 255, pi >> 8))
            record += 1
        templates[key] = {
            'size': size,
            'pal': pal_groups,
            'off': base_records + start,
            'n': record - start,
        }
        if jigs:
            templates[key]['jig'] = jigs
        if bes:
            templates[key]['be'] = bes
    blob = bytes(blob)
    if len(blob) % 5:
        raise ValueError('blob not a multiple of 5')
    return templates, gzip.compress(blob, 9), record, extra_blocks


# ---- 世界生成 JSON / 战利品 ----------------------------------------------------------------------
def norm_loot(x):
    """26.3 的战利品格式 → 26.2 引擎认的写法。

    * 条目/函数/池子上的 `condition`（单个）→ `conditions`（数组）
    * `modifier`（单个或数组）→ `functions`
    * 函数用 `type` 当函数名 → `function`
    * 条件本身也用 `type` 当条件名 → `condition`（引擎的 condOk 读的是 c.condition），
      并且递归进去：`term`（inverted）、`terms`、以及嵌套条件
    """
    if isinstance(x, list):
        return [norm_loot(v) for v in x]
    if not isinstance(x, dict):
        return x
    out = {}
    for k, v in x.items():
        if k == 'condition':
            out.setdefault('conditions', []).append(norm_cond(v))
        elif k == 'conditions':
            out['conditions'] = [norm_cond(c) for c in (v if isinstance(v, list) else [v])]
        elif k == 'modifier':
            fns = v if isinstance(v, list) else [v]
            out['functions'] = [norm_fn(f) for f in fns]
        elif k == 'type':
            out[k] = v
        else:
            out[k] = norm_loot(v) if k not in ('chance', 'rolls') else v
    return out


def norm_cond(c):
    """条件对象：26.3 的 `type` 是条件名，引擎读 `condition`；嵌套的 term / terms 一起转。"""
    if not isinstance(c, dict):
        return c
    out = {}
    for k, v in c.items():
        if k == 'type':
            out['condition'] = v
        elif k in ('term',):
            out[k] = norm_cond(v)
        elif k in ('terms',):
            out[k] = [norm_cond(t) for t in (v if isinstance(v, list) else [v])]
        elif k == 'condition':
            out['condition'] = v
        else:
            out[k] = v
    return out


def norm_fn(f):
    if not isinstance(f, dict):
        return f
    out = {'function': f.get('type') or f.get('function')}
    for k, v in f.items():
        if k == 'type':
            continue
        if k == 'conditions':
            out['conditions'] = [norm_cond(c) for c in (v if isinstance(v, list) else [v])]
        else:
            out[k] = v
    return out


def build_worldgen(z):
    structure, pool, stset, tags, loot = {}, {}, {}, {}, {}
    stags = {}
    for n in z.namelist():
        if n.startswith(WORLDGEN + 'structure/') and n.endswith('.json'):
            key = n[len(WORLDGEN + 'structure/'):-5]
            if key.startswith('abandoned_camp'):
                structure[key] = json.loads(z.read(n))
        elif n.startswith(WORLDGEN + 'template_pool/abandoned_camp/') and n.endswith('.json'):
            key = n[len(WORLDGEN + 'template_pool/'):-5]
            pool[key] = json.loads(z.read(n))
        elif n.startswith(WORLDGEN + 'structure_set/') and n.endswith('.json'):
            key = n[len(WORLDGEN + 'structure_set/'):-5]
            if key == 'abandoned_camp':
                stset[key] = json.loads(z.read(n))
        elif n.startswith(BIOME_TAG) and n.endswith('.json'):
            key = n[len(BIOME_TAG):-5]
            if not key.startswith('abandoned_camp'):
                continue  # 只要营地的生物群系标签；26.3 里别的结构标签不碰
            d = json.loads(z.read(n))
            tags['has_structure/' + key] = [strip_ns(v) for v in d.get('values', [])]
        elif n.startswith(STRUCT_TAG) and n.endswith('.json'):
            # 结构标签（on_treasure_maps / on_mineshaft_maps / abandoned_camp ...）：探险家地图按标签找目标结构
            key = n[len(STRUCT_TAG):-5]
            d = json.loads(z.read(n))
            stags[key] = [strip_ns(v) for v in d.get('values', [])]
        elif (n.startswith(LOOT_DIR + 'chests/abandoned_camp')
              or n.startswith(LOOT_DIR + 'barrels/abandoned_camp')) and n.endswith('.json'):
            key = n[len(LOOT_DIR):-5]
            loot[key] = norm_loot(json.loads(z.read(n)))
    return structure, pool, stset, tags, loot, stags


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('jar')
    args = ap.parse_args()

    z = zipfile.ZipFile(args.jar)
    src, D, old_blob = read_structures_data()
    if len(old_blob) % 5:
        sys.exit('26.2 的 BLOB 不是 5 字节记录的整数倍：%d' % len(old_blob))
    base_records = len(old_blob) // 5
    table = StateTable(list(D['states']), list(D['rot']), list(D['mir']))

    templates, camp_blob, records, extra = build_templates(z, table, base_records)
    new_states = table.finish()
    structure, pool, stset, tags, loot, stags = build_worldgen(z)

    base = len(D['states'])
    camp = {
        'states': new_states,
        'rot': table.rot[base:],
        'mir': table.mir[base:],
        'templates': templates,
        'structure': structure,
        'structure_set': stset,
        'template_pool': pool,
        'biome_tags': tags,
        'structure_tags': stags,
        'loot': loot,
        'blob': base64.b64encode(camp_blob).decode('ascii'),
    }
    body = json.dumps(camp, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    section = (
        '\n' + MARKER + '\n'
        '// 由 tools/build_camp.py 从 client-26.3.jar 生成（structure / template_pool / NBT / 战利品表）；勿手改。\n'
        '// 模板方块在单独的 gzip 块 STRUCT_CAMP_BLOB 里，structgen.js 启动时接在 26.2 的 BLOB 后面，\n'
        '// 所以这里 templates[*].off 已经加上了 26.2 BLOB 的记录数 %d。\n'
        ';(function () {\n'
        '  var D = self.STRUCT_DATA, C = %s;\n'
        '  for (var i = 0; i < C.states.length; i++) { D.states.push(C.states[i]); D.rot.push(C.rot[i]); D.mir.push(C.mir[i]); }\n'
        '  for (var k in C.templates) D.templates[k] = C.templates[k];\n'
        '  for (var k in C.template_pool) D.template_pool[k] = C.template_pool[k];\n'
        '  for (var k in C.structure) D.structure[k] = C.structure[k];\n'
        '  for (var k in C.structure_set) D.structure_set[k] = C.structure_set[k];\n'
        '  for (var k in C.biome_tags) D.biome_tags[k] = C.biome_tags[k];\n'
        '  D.structure_tags = D.structure_tags || {};\n'
        '  for (var k in C.structure_tags) D.structure_tags[k] = C.structure_tags[k];\n'
        '  for (var k in C.loot) D.loot[k] = C.loot[k];\n'
        '  self.STRUCT_CAMP_BLOB = C.blob;\n'
        '})();\n'
    ) % (base_records, body)

    wrapper = '\n;try{window.__SRCS'
    i = src.find(MARKER)
    j = src.rfind(wrapper)
    if i >= 0:
        head = src[:i].rstrip('\n')
        tail = src[j:] if j > i else '\n'
        out = head + '\n' + section + tail
    elif j >= 0:
        out = src[:j].rstrip('\n') + '\n' + section + src[j:]
    else:
        out = src.rstrip('\n') + '\n' + section
    open(DATA_JS, 'w', encoding='utf-8', newline='\n').write(out)

    print('模板 %d 个，方块记录 %d 条（另加坐垫方块 %d 个）' % (len(templates), records, extra))
    print('新状态 %d 个（旋转表已补），jigsaw 方块 %d 个'
          % (len(new_states), sum(len(t.get('jig', [])) for t in templates.values())))
    print('结构 %d 个，template_pool %d 个，战利品表 %d 个，生物群系标签 %d 个'
          % (len(structure), len(pool), len(loot), len(tags)))
    print('营地 BLOB：%.1f KB（base64 前 %.1f KB），26.2 BLOB 记录数 %d'
          % (len(camp['blob']) / 1024.0, len(camp_blob) / 1024.0, base_records))
    print('已写入', DATA_JS)


if __name__ == '__main__':
    main()
