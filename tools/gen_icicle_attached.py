#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""26.4 的冰锥 attached 状态位。

官方 IcicleBlock 的 `attached` 由 SpeleothemBlock 的两个判定决定（javap 反编译确认）：

    isStalactiteStartPos(s, level, pos) = s.vertical_direction == down && !level.getBlockState(pos.above()).is(s.getBlock())
    isStalagmiteStartPos(s, level, pos) = s.vertical_direction == up   && !level.getBlockState(pos.below()).is(s.getBlock())
    attached = isStalactiteStartPos || isStalagmiteStartPos

也就是「这一节冰锥的根侧邻居不是冰锥」——整列冰锥只有贴着天花板/地面的那一节是 attached=true，
它在模型里多一圈 icicle_side / icicle_top 的底座。

这里做三件事：
  * blockdata.js：冰锥的状态表从 10 个扩到 20 个（追加 attached=true 的 10 个，老 meta 不变）；
  * models.js：10 个 attached 模型 = 原模型的交叉面 + 5 片底座壳（icicle_side / icicle_top），
    并把 attached 的 variants 放在最前面（VM.select 先命中先返回）；
  * game.js 的 speleothemUpdate：按上面的官方公式算出 attached 并写回。

用法： python tools/gen_icicle_attached.py
可反复跑（按 marker 整段替换）。
"""
import io
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, 'src', 'js')

BLOCKDATA_MARK = '// ---- 26.4: 冰锥的 attached 状态（tools/gen_icicle_attached.py）'
MODELS_MARK = '// ---- 26.4: 冰锥 attached 的模型与 variants（tools/gen_icicle_attached.py）'

# template_icicle_base 的 5 片底座壳（官方 JSON 原样；uv 为 [x0,y0,x1,y1]）
def face(tex, uv=(0, 0, 16, 16), cull=None):
    return {'uv': list(uv), 'tex': tex, 'cull': cull, 'tint': -1, 'rot': 0}


SHELLS = [
    {'name': 'top', 'from': [0, 15.9, 0], 'to': [16, 16, 16],
     'faces': {'up': face('icicle_top', cull='up'), 'down': face('icicle_top')}, 'shade': True},
    {'name': 'north', 'from': [0, 0, 0], 'to': [16, 16, 0.1],
     'faces': {'north': face('icicle_side', cull='north'), 'south': face('icicle_side', (16, 0, 0, 16))}, 'shade': True},
    {'name': 'south', 'from': [0, 0, 15.9], 'to': [16, 16, 16],
     'faces': {'north': face('icicle_side', (16, 0, 0, 16)), 'south': face('icicle_side', cull='south')}, 'shade': True},
    {'name': 'west', 'from': [0, 0, 0], 'to': [0.1, 16, 16],
     'faces': {'east': face('icicle_side', (16, 0, 0, 16)), 'west': face('icicle_side', cull='west')}, 'shade': True},
    {'name': 'east', 'from': [15.9, 0, 0], 'to': [16, 16, 16],
     'faces': {'east': face('icicle_side', cull='east'), 'west': face('icicle_side', (16, 0, 0, 16))}, 'shade': True},
]

BLOCKDATA_PATCH = r''';
(function () {
  var B = self.BLOCK_DATA;
  if (!B) return;
  for (var i = 0; i < B.length; i++) {
    if (B[i].key !== 'icicle') continue;
    var st = B[i].states || [];
    if (st.length !== 10) return; // 已经打过补丁
    // 官方状态顺序 = attached, thickness, vertical_direction；把 attached=false 的 10 个保持原样，
    // attached=true 的 10 个按同样的 thickness/vertical_direction 顺序接在后面（老存档的 meta 不用改）
    for (var j = 0; j < 10; j++) {
      st.push({ attached: 'true', thickness: st[j].thickness, vertical_direction: st[j].vertical_direction });
    }
    return;
  }
})();
'''

MODELS_PATCH = r''';
(function () {
  var V = window.VMODELS;
  var B = V && V.blocks && V.blocks.icicle;
  if (!B || !B.variants || B.attachedDone) return;
  var shells = __SHELLS__;
  var off = V.models.length;
  var add = [];
  for (var i = 0; i < B.variants.length; i++) {
    var cond = B.variants[i][0];
    var ref = B.variants[i][1][0];
    var src = V.models[ref.m];
    if (!src) continue;
    var m2 = JSON.parse(JSON.stringify(src));
    m2.name = 'block/icicle_attached_' + i;
    m2.elements = m2.elements.concat(JSON.parse(JSON.stringify(shells)));
    V.models.push(m2);
    // attached 的 variants 必须排在前面：VM.select 按顺序找第一个匹配；
    // 老状态没有 attached 属性，所以它们匹配不到这里的 cond，会落到后面的普通 variants
    add.push([{ attached: 'true', thickness: cond.thickness, vertical_direction: cond.vertical_direction },
      [{ m: off + i, x: ref.x, y: ref.y, uvlock: ref.uvlock, w: ref.w }]]);
  }
  B.variants = add.concat(B.variants);
  B.attachedDone = true;
})();
'''

GAME_MARK = '// ---- 26.4: 冰锥的 attached（官方 isStalactite/StalagmiteStartPos）'

GAME_OLD = """    const nm = F.withProp(id, m, 'thickness', this.dripThickness(x, y, z, down, F.propOf(id, m, 'thickness') === 'tip_merge', id));
    if (nm !== m) w.setBlock(x, y, z, id, nm);"""

GAME_NEW = """    let nm = F.withProp(id, m, 'thickness', this.dripThickness(x, y, z, down, F.propOf(id, m, 'thickness') === 'tip_merge', id));
    // 26.4 的冰锥多一个 attached 状态位（SpeleothemBlock.isStalactiteStartPos / isStalagmiteStartPos）：
    // 根侧（朝下的是上方，朝上的是下方）的邻居不是同种冰锥时为 true，模型上多一圈底座。
    // 注意 F.withProp 对「状态里没有这个属性」的项是跳过的，用它设 attached 会命中第一个没有 attached
    // 的状态（永远改不过来），所以这里按三个属性精确找状态。
    if (id === BID.icicle) {
      const rooted = w.getBlock(x, down ? y + 1 : y - 1, z) !== id,
        wantDir = down ? 'down' : 'up',
        wantTh = F.propOf(id, nm, 'thickness'),
        st = BLOCKS[id].states || [];
      for (let i = 0; i < st.length; i++) {
        const s = st[i];
        if (s.thickness === wantTh && s.vertical_direction === wantDir && (s.attached === 'true') === rooted) {
          nm = i;
          break;
        }
      }
    }
    if (nm !== m) w.setBlock(x, y, z, id, nm);"""


def read(p):
    return io.open(p, encoding='utf-8').read()


def write(p, s):
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)


def strip_marker(s, marker):
    i = s.find(marker)
    return s[:i].rstrip('\n') if i >= 0 else s


def main():
    import json

    # 1) blockdata：状态表扩到 20
    p = os.path.join(JS, 'blockdata.js')
    s = strip_marker(read(p), BLOCKDATA_MARK)
    write(p, s + '\n\n' + BLOCKDATA_MARK + BLOCKDATA_PATCH)
    print('blockdata.js: 冰锥状态追加 attached=true ×10')

    # 2) models.js：10 个 attached 模型 + variants
    p = os.path.join(JS, 'models.js')
    s = strip_marker(read(p), MODELS_MARK)
    body = MODELS_PATCH.replace('__SHELLS__', json.dumps(SHELLS, separators=(',', ':')))
    write(p, s + '\n\n' + MODELS_MARK + body)
    print('models.js: 10 个 attached 模型 + variants（%d 片底座壳）' % len(SHELLS))

    # 3) game.js：按官方公式算 attached
    p = os.path.join(JS, 'game.js')
    s = read(p)
    if GAME_MARK in s:
        # 已经改过：把整段还原成原始形态再重打，避免重复
        i = s.find(GAME_MARK)
        j = s.rfind('\n', 0, i)
        s = s[:j] + '\n' + s[i:]
        k = s.find(GAME_NEW.replace('let nm', 'const nm'))
    if GAME_NEW.strip() in s:
        print('game.js: 已经是新版，跳过')
    elif GAME_OLD in s:
        s = s.replace(GAME_OLD, GAME_NEW, 1)
        write(p, s)
        print('game.js: speleothemUpdate 更新 attached')
    else:
        print('!! game.js 里找不到要替换的片段（可能已经被别的轮次改过）')
        print('   请手工确认 speleothemUpdate 里 dripThickness 的结果如何写回')


if __name__ == '__main__':
    main()
