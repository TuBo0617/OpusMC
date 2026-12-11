#!/usr/bin/env node
/**
 * 26.4「Deep Freeze」方块数据：往四个生成文件末尾追加，不改动原有内容。
 *
 *   assets.js     新贴图接进图集（strip / count / tiles）
 *   models.js     克隆原版台阶、楼梯、墙、滴水石锥、紫水晶簇的模型，换成新贴图
 *   blockdata.js  24 个方块（方块族 + 冰晶 + 冰锥）
 *   recipedata.js 合成台与切石机配方
 *
 * 先跑 tools/gen_deepfreeze.py 出贴图，再跑这个。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const JS = path.join(ROOT, 'src', 'js');
const patch = JSON.parse(fs.readFileSync('/tmp/df_tiles.json', 'utf8'));

const ctx = { window: {}, console };
ctx.self = ctx.window;
vm.createContext(ctx);
// 读模型表时要先剪掉上一次追加的那一段，否则 V.models.length 把旧模型算进去，
// 新方块的模型索引会整体偏移（指到别的模组的模型上，渲染成红/品红）
const MODELS_SRC = fs.readFileSync(path.join(JS, 'models.js'), 'utf8');
const TAG_AT = MODELS_SRC.indexOf('// ---- 26.4 Deep Freeze');
vm.runInContext(TAG_AT >= 0 ? MODELS_SRC.slice(0, TAG_AT) : MODELS_SRC, ctx, { filename: 'models.js' });
const V = ctx.window.VMODELS;

// ---------------------------------------------------------------------------
// 模型克隆
// ---------------------------------------------------------------------------
const MODEL_BASE = V.models.length;
const newModels = [];

function cloneModel(idx, texMap, name) {
  const m = JSON.parse(JSON.stringify(V.models[idx]));
  m.name = name;
  for (const el of m.elements || []) {
    for (const fn of Object.keys(el.faces || {})) {
      const f = el.faces[fn];
      if (texMap[f.tex]) f.tex = texMap[f.tex];
    }
  }
  return m;
}

function cloneEntry(srcKey, texMap, key) {
  const src = V.blocks[srcKey];
  if (!src) throw new Error('模型表里没有 ' + srcKey);
  const out = JSON.parse(JSON.stringify(src));
  const map = new Map();
  const fix = list => list.map(o => {
    if (!o || typeof o.m !== 'number') return o;
    if (!map.has(o.m)) {
      map.set(o.m, newModels.length);
      newModels.push(cloneModel(o.m, texMap, 'block/' + key + '_' + newModels.length));
    }
    return Object.assign({}, o, { m: MODEL_BASE + map.get(o.m) });
  });
  if (out.variants) out.variants = out.variants.map(([st, list]) => [st, fix(list)]);
  if (out.multipart) out.multipart = out.multipart.map(([st, list]) => [st, fix(list)]);
  return out;
}

const blockModels = {};

// ---------------------------------------------------------------------------
// 方块表
// ---------------------------------------------------------------------------
let nextId = 2090;
const blocks = [];

function cube(key, cn, tex, o) {
  const faces = typeof tex === 'string' ? [tex, tex, tex, tex, tex, tex] : tex;
  blocks.push(Object.assign({ key, cn, id: nextId++, kind: 'cube', tex: faces, modelTint: false }, o));
}
function shaped(key, cn, kind, base, o) {
  const e = Object.assign({ key, cn, id: nextId++, kind: 'model', particle: base, [kind]: true }, o);
  blockModels[key] = cloneEntry({ slab: 'stone_slab', stairs: 'stone_stairs', wall: 'cobblestone_wall' }[kind],
    { stone: base, cobblestone: base }, key);
  blocks.push(e);
}

// 浮冰砖族
cube('packed_ice_bricks', '浮冰砖', 'packed_ice_bricks', { hardness: 0.5, sound: 'packed_ice', tool: 'pickaxe' });
shaped('packed_ice_brick_slab', '浮冰砖台阶', 'slab', 'packed_ice_bricks', { hardness: 0.5, sound: 'packed_ice', tool: 'pickaxe' });
shaped('packed_ice_brick_stairs', '浮冰砖楼梯', 'stairs', 'packed_ice_bricks', { hardness: 0.5, sound: 'packed_ice', tool: 'pickaxe' });
shaped('packed_ice_brick_wall', '浮冰砖墙', 'wall', 'packed_ice_bricks', { hardness: 0.5, sound: 'packed_ice', tool: 'pickaxe' });
cube('chiseled_packed_ice', '雕纹浮冰', 'chiseled_packed_ice', { hardness: 0.5, sound: 'packed_ice', tool: 'pickaxe' });

// 雪砖族（只有用锹挖才掉）
cube('snow_bricks', '雪砖', 'snow_bricks', { hardness: 0.3, sound: 'snow', tool: 'shovel', needsTool: true });
shaped('snow_brick_slab', '雪砖台阶', 'slab', 'snow_bricks', { hardness: 0.3, sound: 'snow', tool: 'shovel', needsTool: true });
shaped('snow_brick_stairs', '雪砖楼梯', 'stairs', 'snow_bricks', { hardness: 0.3, sound: 'snow', tool: 'shovel', needsTool: true });
shaped('snow_brick_wall', '雪砖墙', 'wall', 'snow_bricks', { hardness: 0.3, sound: 'snow', tool: 'shovel', needsTool: true });

// 脆冰：踩上去会碎，只有精准采集能拿到（这里不给掉落）
cube('brittle_ice', '脆冰', 'brittle_ice', { hardness: 0.5, sound: 'brittle_ice', tool: 'pickaxe', drop: 'none', slip: 0.98 });

// 冰晶：紫水晶簇的模型换冰蓝贴图
blockModels.ice_crystal = cloneEntry('amethyst_cluster', { amethyst_cluster: 'ice_crystal' }, 'ice_crystal');
blocks.push({
  key: 'ice_crystal', cn: '冰晶', id: nextId++, kind: 'model', particle: 'ice_crystal',
  hardness: 1.5, sound: 'ice_crystal', tool: 'pickaxe', nonsolid: true, cutout: true, light: 4,
  states: [{ facing: 'down' }, { facing: 'east' }, { facing: 'north' }, { facing: 'south' }, { facing: 'up' }, { facing: 'west' }]
});

// 冰锥：滴水石锥的模型换冰锥贴图
const ICICLE_TEX = {
  pointed_dripstone_down_base: 'icicle_base', pointed_dripstone_up_base: 'icicle_base',
  pointed_dripstone_down_frustum: 'icicle_frustum', pointed_dripstone_up_frustum: 'icicle_frustum',
  pointed_dripstone_down_middle: 'icicle_middle', pointed_dripstone_up_middle: 'icicle_middle',
  pointed_dripstone_down_tip: 'icicle_tip', pointed_dripstone_up_tip: 'icicle_tip',
  pointed_dripstone_down_tip_merge: 'icicle_tip_merge', pointed_dripstone_up_tip_merge: 'icicle_tip_merge'
};
blockModels.icicle = cloneEntry('pointed_dripstone', ICICLE_TEX, 'icicle');
blocks.push({
  key: 'icicle', cn: '冰锥', id: nextId++, kind: 'model', particle: 'icicle_base',
  hardness: 0.5, sound: 'icicle', tool: 'pickaxe', nonsolid: true, cutout: true,
  states: [
    { thickness: 'base', vertical_direction: 'down' }, { thickness: 'base', vertical_direction: 'up' },
    { thickness: 'frustum', vertical_direction: 'down' }, { thickness: 'frustum', vertical_direction: 'up' },
    { thickness: 'middle', vertical_direction: 'down' }, { thickness: 'middle', vertical_direction: 'up' },
    { thickness: 'tip', vertical_direction: 'down' }, { thickness: 'tip', vertical_direction: 'up' },
    { thickness: 'tip_merge', vertical_direction: 'down' }, { thickness: 'tip_merge', vertical_direction: 'up' }
  ]
});

// 方解石族
cube('calcite_pillar', '方解石柱', ['calcite_pillar_side', 'calcite_pillar_side', 'calcite_pillar_top', 'calcite_pillar_top', 'calcite_pillar_side', 'calcite_pillar_side'],
  { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true, axis: true, props: { flammable: false } });
shaped('calcite_slab', '方解石台阶', 'slab', 'calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('calcite_stairs', '方解石楼梯', 'stairs', 'calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('calcite_wall', '方解石墙', 'wall', 'calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
cube('polished_calcite', '磨制方解石', 'polished_calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('polished_calcite_slab', '磨制方解石台阶', 'slab', 'polished_calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('polished_calcite_stairs', '磨制方解石楼梯', 'stairs', 'polished_calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('polished_calcite_wall', '磨制方解石墙', 'wall', 'polished_calcite', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
cube('polished_calcite_bricks', '磨制方解石砖', 'polished_calcite_bricks', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('polished_calcite_brick_slab', '磨制方解石砖台阶', 'slab', 'polished_calcite_bricks', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('polished_calcite_brick_stairs', '磨制方解石砖楼梯', 'stairs', 'polished_calcite_bricks', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });
shaped('polished_calcite_brick_wall', '磨制方解石砖墙', 'wall', 'polished_calcite_bricks', { hardness: 0.75, sound: 'calcite', tool: 'pickaxe', needsTool: true });

// ---------------------------------------------------------------------------
// 配方
// ---------------------------------------------------------------------------
const crafting = [
  ['s', 'packed_ice_bricks', 4, ['##', '##'], { '#': 'packed_ice' }],
  ['s', 'snow_bricks', 4, ['##', '##'], { '#': 'snow_block' }],
  ['s', 'calcite_pillar', 2, ['#', '#'], { '#': 'calcite' }],
  ['s', 'polished_calcite', 4, ['##', '##'], { '#': 'calcite' }],
  ['s', 'polished_calcite_bricks', 4, ['##', '##'], { '#': 'polished_calcite' }]
];
const stairsOf = { packed_ice_bricks: 'packed_ice_brick', snow_bricks: 'snow_brick', calcite: 'calcite', polished_calcite: 'polished_calcite', polished_calcite_bricks: 'polished_calcite_brick' };
for (const [mat, pre] of Object.entries(stairsOf)) {
  crafting.push(['s', pre + '_slab', 6, ['###'], { '#': mat }]);
  crafting.push(['s', pre + '_stairs', 4, ['#  ', '## ', '###'], { '#': mat }]);
  crafting.push(['s', pre + '_wall', 6, ['###', '###'], { '#': mat }]);
}
const stonecutting = [
  ['packed_ice_bricks', 'packed_ice_brick_slab', 2],
  ['packed_ice_bricks', 'packed_ice_brick_stairs', 1],
  ['packed_ice_bricks', 'packed_ice_brick_wall', 1],
  ['packed_ice_bricks', 'chiseled_packed_ice', 1],
  ['calcite', 'calcite_slab', 2], ['calcite', 'calcite_stairs', 1], ['calcite', 'calcite_wall', 1],
  ['calcite', 'calcite_pillar', 1],
  ['polished_calcite', 'polished_calcite_slab', 2], ['polished_calcite', 'polished_calcite_stairs', 1],
  ['polished_calcite', 'polished_calcite_wall', 1],
  ['polished_calcite_bricks', 'polished_calcite_brick_slab', 2],
  ['polished_calcite_bricks', 'polished_calcite_brick_stairs', 1],
  ['polished_calcite_bricks', 'polished_calcite_brick_wall', 1]
];

// ---------------------------------------------------------------------------
// 创意物品栏分类
// ---------------------------------------------------------------------------
const ITEM_TAB = {
  packed_ice_bricks: 'building_blocks', packed_ice_brick_slab: 'building_blocks',
  packed_ice_brick_stairs: 'building_blocks', packed_ice_brick_wall: 'building_blocks',
  chiseled_packed_ice: 'building_blocks', snow_bricks: 'building_blocks',
  snow_brick_slab: 'building_blocks', snow_brick_stairs: 'building_blocks',
  snow_brick_wall: 'building_blocks', brittle_ice: 'natural_blocks',
  ice_crystal: 'natural_blocks', icicle: 'natural_blocks',
  calcite_pillar: 'building_blocks', calcite_slab: 'building_blocks',
  calcite_stairs: 'building_blocks', calcite_wall: 'building_blocks',
  polished_calcite: 'building_blocks', polished_calcite_slab: 'building_blocks',
  polished_calcite_stairs: 'building_blocks', polished_calcite_wall: 'building_blocks',
  polished_calcite_bricks: 'building_blocks', polished_calcite_brick_slab: 'building_blocks',
  polished_calcite_brick_stairs: 'building_blocks', polished_calcite_brick_wall: 'building_blocks'
};
const items = blocks.map(b => ({ key: b.key, stack: 64, tab: ITEM_TAB[b.key] }));

// ---------------------------------------------------------------------------
// 追加写回（只加不删）
// ---------------------------------------------------------------------------
const TAG = '// ---- 26.4 Deep Freeze (generated by tools/gen_deepfreeze.js; safe to delete) ----';

function append(file, code) {
  const p = path.join(JS, file);
  let s = fs.readFileSync(p, 'utf8');
  const i = s.indexOf(TAG);
  if (i >= 0) s = s.slice(0, i); // 重跑时替换上一次追加的整段
  fs.writeFileSync(p, s.replace(/\s*$/, '') + '\n\n' + TAG + '\n' + code + '\n', 'utf8');
  return p;
}

// assets
append('assets.js',
  `;(function () {\n` +
  `  var A = window.ASSETS;\n` +
  `  A.strip = "data:image/png;base64,${patch.strip}";\n` +
  `  A.count = ${patch.count_after};\n` +
  `  Object.assign(A.tiles, ${JSON.stringify(patch.tiles)});\n` +
  `})();`);

// models
append('models.js',
  `;(function () {\n  var V = window.VMODELS;\n` +
  `  Array.prototype.push.apply(V.models, ${JSON.stringify(newModels)});\n` +
  `  Object.assign(V.blocks, ${JSON.stringify(blockModels)});\n})();`);

// blockdata
append('blockdata.js',
  `;(function () {\n  var B = self.BLOCK_DATA || (self.BLOCK_DATA = []);\n` +
  `  Array.prototype.push.apply(B, ${JSON.stringify(blocks)});\n})();`);

// itemdata（创意物品栏分类）
append('itemdata.js',
  `;(function () {\n  var I = self.ITEM_DATA || (self.ITEM_DATA = []);\n` +
  `  Array.prototype.push.apply(I, ${JSON.stringify(items)});\n})();`);

// recipes
append('recipedata.js',
  `;(function () {\n  var R = self.RECIPE_DATA;\n` +
  `  Array.prototype.push.apply(R.crafting, ${JSON.stringify(crafting)});\n` +
  `  Array.prototype.push.apply(R.stonecutting, ${JSON.stringify(stonecutting)});\n})();`);

console.log('方块 +%d（id 2090-%d），模型 +%d，配方 +%d/%d',
  blocks.length, nextId - 1, newModels.length, crafting.length, stonecutting.length);
console.log('贴图 +%d，图集 count %d', Object.keys(patch.tiles).length, patch.count_after);
