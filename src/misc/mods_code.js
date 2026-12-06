'use strict';
// 离线包补回：SDK 在模组 code 之前收尾（注册方块/物品编号与贴图）
if (self.OpusMC) OpusMC._finish();

// 匠魂 Tinkers' Construct (SlimeKnights, MIT licence) - how it plays (its data: data.js; its tool system: tools.js)
// (bundle.js - made by tools/mods/tconstruct_build.py - is tools.js, this file and the rest of its scripts in one: one
// request; this file alone asks for it, before main.js - document.write keeps the order)
if (!self.TCON) {
  document.write('<script src="mods/tconstruct/bundle.js"><\/script>');
} else (function () {
  // its own tab in the creative inventory, with the seared bricks on it
  if (typeof CREATIVE_TABS !== 'undefined' && !CREATIVE_TABS.some(t => t.id === 'tconstruct')) CREATIVE_TABS.push({
    id: 'tconstruct',
    name: '匠魂',
    icon: 'seared_bricks',
    get items() {
      return creativeTabItems('tconstruct');
    }
  });

  // ---- the credits (MIT: its copyright notice and licence; its sounds' authors, CC BY 3.0 / CC0): pages of their own
  // in 制作人员名单与致谢 ----
  window.addEventListener('load', () => {
    if (typeof HELP_PAGES === 'undefined' || HELP_PAGES.some(p => p.tc) || typeof Font === 'undefined') return;
    const wrap = text => {
      const out = [];
      for (const para of String(text || '').split('\n')) {
        let cur = '';
        for (const word of para.split(' ')) {
          const t = cur ? cur + ' ' + word : word;
          if (Font.width(t) > 300 && cur) {
            out.push(cur);
            cur = word;
          } else cur = t;
        }
        out.push(cur);
      }
      return out;
    };
    const pages = (title, lines) => {
      for (let i = 0; i < lines.length; i += 18) HELP_PAGES.push({
        tc: true,
        title,
        lines: lines.slice(i, i + 18)
      });
    };
    pages("模组：匠魂 Tinkers' Construct", ["匠魂 Tinkers' Construct 由 SlimeKnights 制作，", '代码、贴图和数据按 MIT 许可使用（全文如下，', '模组包里另附 LICENSE.txt）。', '', ...wrap(String(self.TCON.license).replace(/([^\n])\n(?!\n)/g, '$1 '))]);
    pages('匠魂的音效', ['匠魂的音效来自 freesound.org，', '按 CC BY 3.0 或 CC0 使用：', '', ...wrap(self.TCON.soundCredits)]);
  });

  // ---- the chests (TinkersChestBlockEntity, PartChestBlockEntity, CastChestBlockEntity) ----
  // 256 places, shown as many as are used plus one (ScalingChestItemHandler); the tinkers' chest takes anything, 16 a
  // place; the part chest tool parts, 8 a place; the cast chest casts, 4 a place - those two keep one kind of item in
  // one place (another of it can only join it)
  const CHESTS = {
    tinkers_chest: {
      max: 16,
      tag: null,
      unique: false
    },
    part_chest: {
      max: 8,
      tag: 'tconstruct:chest_parts',
      unique: true
    },
    cast_chest: {
      max: 4,
      tag: 'tconstruct:casts',
      unique: true
    }
  };
  const SIZE = 256;
  const inTag = (tag, id) => itemIds('#' + tag).includes(id);
  class TinkerChestScreen extends ContainerScreen {
    constructor(game, be, rule, title) {
      super(game, 'generic_54', 176, 114 + 6 * 18, title);
      this.be = be;
      this.rule = rule;
      this.rows = 6;
      this.scroll = 0;
      for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) {
        const k = r * 9 + c,
          at = () => this.scroll * 9 + k;
        this.slots.push({
          x: 8 + c * 18,
          y: 18 + r * 18,
          group: 'container',
          max: rule.max,
          get: () => at() < this.visual() ? be.slots[at()] : null,
          set: s => {
            be.slots[at()] = s;
          },
          accept: st => at() < this.visual() && this.accepts(at(), st)
        });
      }
      this.addPlayerSlots(31 + 6 * 18, 89 + 6 * 18);
      game.openChests.add(be.pos.join(','));
    }
    // the places shown: up to the last one used, plus one empty
    visual() {
      let n = 0;
      for (let i = 0; i < SIZE; i++) if (this.be.slots[i]) n = i + 1;
      return Math.min(SIZE, Math.max(1, n + 1));
    }
    accepts(i, st) {
      const R = this.rule;
      if (R.tag && !inTag(R.tag, st.id)) return false;
      if (R.unique) for (let j = 0; j < SIZE; j++) {
        const o = this.be.slots[j];
        if (o && j !== i && o.id === st.id) return false;
      }
      return true;
    }
    wheel(ui, d) {
      const rows = Math.ceil(this.visual() / 9);
      this.scroll = clamp(this.scroll + Math.sign(d), 0, Math.max(0, rows - 6));
    }
    owns(be) {
      return be === this.be;
    }
    drawBase(ui) {
      ui.dim(0.6);
      const c = ui.ctx,
        im = ui.img.generic_54,
        top = 17 + 6 * 18;
      c.drawImage(im, 0, 0, 176, top, this.x, this.y, 176, top);
      c.drawImage(im, 0, 126, 176, 96, this.x, this.y + top, 176, 96);
      // the places not open yet: darker
      const vis = this.visual();
      c.fillStyle = 'rgba(0,0,0,0.45)';
      for (let k = 0; k < 54; k++) if (this.scroll * 9 + k >= vis) c.fillRect(this.x + 7 + k % 9 * 18, this.y + 17 + Math.floor(k / 9) * 18, 18, 18);
      Font.draw(c, this.title, this.x + 8, this.y + 6, '#404040', false);
      const rows = Math.ceil(vis / 9),
        pg = this.scroll + 1 + '/' + Math.max(1, rows - 5);
      if (rows > 6) Font.draw(c, pg, this.x + 168 - Font.width(pg), this.y + 6, '#404040', false);
      Font.draw(c, '物品栏', this.x + 8, this.y + top + 3, '#404040', false);
    }
    close() {
      this.game.markBlockEntity(this.be);
      this.game.openChests.delete(this.be.pos.join(','));
      const p = this.be.pos;
      Sound.chest([p[0] + 0.5, p[1] + 0.5, p[2] + 0.5], false);
    }
  }
  self.TinkerChestScreen = TinkerChestScreen;
  for (const [key, rule] of Object.entries(CHESTS)) {
    const id = typeof BID !== 'undefined' ? BID[key] : undefined;
    if (id === undefined) continue;
    BLOCKS[id].onUse = function (g, x, y, z) {
      if (g.net) return false;
      const be = g.getBlockEntity(x, y, z, 'chest');
      if (be.slots.length < SIZE) be.slots = be.slots.concat(new Array(SIZE - be.slots.length).fill(null));
      g.ui.open(new TinkerChestScreen(g, be, rule, BLOCKS[id].cn));
      Sound.chest([x + 0.5, y + 0.5, z + 0.5], true);
      return true;
    };
  }
})();

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/tconstruct/code.js"]=document.currentScript.textContent;}catch(e){}
;
'use strict';

// 农夫乐事 Farmer's Delight (vectorwing, MIT licence) - how it plays: bundle.js (made by tools/mods/farmersdelight_build.py)
// is its rules (rules.js) and scripts (core, food, crops, kitchen, storage) in one request, asked for here before main.js -
// document.write keeps the order
if (!self.FDEL) document.write('<script src="mods/farmersdelight/bundle.js"><\/script>');

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/farmersdelight/code.js"]=document.currentScript.textContent;}catch(e){}
;
'use strict';

// 连锁挖矿 (vein mining; our own, no one else's code or art): a switch - the 连锁挖矿 key (` by default, set in 按键设置)
// or a phone's 连 button turns it on and off (the user 11-13: it was held, and on phones it did nothing for players), kept
// in the settings; while it is on, breaking a block takes the blocks joined to it (the 26 around, on and on) that are its
// kind, up to 64:
//   - ores: the same ore, its deepslate form too (iron ore and deepslate iron ore together)
//   - trees: the logs and wood of the same tree (oak log and oak wood together; the leaves fall by themselves)
//   - crops: a ripe crop takes the ripe ones of its kind around it, and each is planted again with a seed of what it
//     gave (wheat, carrots, potatoes, beetroots, nether wart, cocoa, torchflowers); melons and pumpkins their own kind
//   - nothing else (the user 11-13: stone, dirt, sand ... a whole hillside at a time was too much - balance)
// Each block is broken as by hand: the tool needed to drop it, a point of the tool's wear each, hunger; it stops
// before the tool would break. What they drop lands where the first one was. The blocks it would take are outlined
// while it is on. Single player only, as every mod.
(function () {
  const MAX = 64;
  // ---- the switch: the key or the 连 button, on and off (settings.veinOn, saved with the settings - the touch
  // controls' own state was cleared whenever the page lost the focus) ----
  if (typeof KEYBIND_CATS !== 'undefined' && !KEY_DEFAULT.veinmine) {
    KEYBIND_CATS.push(['连锁挖矿', [['veinmine', '连锁挖矿（开 / 关）', 'Backquote']]]);
    KEY_DEFAULT.veinmine = 'Backquote';
    KEY_CN.veinmine = '连锁挖矿（开 / 关）';
  }
  const isOn = g => !!(g && g.settings && g.settings.veinOn);
  const active = g => !g.net && g.player && isOn(g);
  const toggle = g => {
    g.settings.veinOn = !isOn(g);
    if (g.saveSettings) g.saveSettings();
    if (g.ui && g.ui.message) g.ui.message(g.settings.veinOn ? '连锁挖矿：开（再按一次关闭）' : '连锁挖矿：关', g.settings.veinOn ? '#55FF55' : '#AAAAAA');
  };
  // (the key or mouse button bound to it, pressed while playing - not held down again by the key's repeat)
  const pressed = code => {
    const g = typeof game !== 'undefined' ? game : null;
    if (!g || g.state !== 'play' || g.ui.screen || g.net || !g.player) return;
    const k = g.settings.keys && g.settings.keys.veinmine,
      bound = k !== undefined ? k : KEY_DEFAULT.veinmine;
    if (bound && bound === code) toggle(g);
  };
  window.addEventListener('keydown', e => {
    if (!e.repeat) pressed(e.code);
  });
  window.addEventListener('mousedown', e => pressed('Mouse' + e.button));

  // ---- what goes together ----
  const keyOf = id => BLOCKS[id] ? BLOCKS[id].key : '';
  const prop = (id, m, k) => typeof Features !== 'undefined' ? Features.propOf(id, m, k) : undefined;
  const CROP_SEED = {
    wheat: 'wheat_seeds',
    carrots: 'carrot',
    potatoes: 'potato',
    beetroots: 'beetroot_seeds',
    nether_wart: 'nether_wart',
    cocoa: 'cocoa_beans',
    torchflower_crop: 'torchflower_seeds'
  };
  const maxAge = new Map();
  const ageMax = id => {
    if (!maxAge.has(id)) {
      const b = BLOCKS[id];
      maxAge.set(id, b && b.states ? Math.max(...b.states.map(s => +s.age || 0)) : 0);
    }
    return maxAge.get(id);
  };
  // (wheat - the old block 64 - keeps its age in its meta, 0-7; the others in their states)
  const WHEAT = 64;
  const ripe = (id, m) => !!CROP_SEED[keyOf(id)] && (id === WHEAT ? m >= 7 : ageMax(id) > 0 && +(prop(id, m, 'age') || 0) >= ageMax(id));
  const youngMeta = (id, m) => id === WHEAT ? 0 : typeof Features !== 'undefined' ? Features.withProp(id, m, 'age', '0') : 0;
  const isOre = k => /_ore$/.test(k) || k === 'ancient_debris';
  const isLog = k => /_(log|wood|stem|hyphae)$/.test(k) && !/^(mushroom_stem)$/.test(k);
  const FRUIT = new Set(['melon', 'pumpkin']);
  // (a group name: blocks with the same one go together)
  function group(id, m) {
    const k = keyOf(id);
    if (CROP_SEED[k]) return ripe(id, m) ? 'crop:' + k : null;
    if (isOre(k)) return 'ore:' + k.replace(/^deepslate_/, '');
    if (isLog(k)) return 'log:' + k.replace(/_(log|wood|stem|hyphae)$/, '');
    if (FRUIT.has(k)) return 'crop:' + k;
    return null; // (any other block: broken alone, as without the key)
  }
  // (not these: unbreakable, fluids, block entities - a chest's contents -, doors and beds, air)
  const can = id => {
    const b = BLOCKS[id];
    return !!(id && b && !IS_FLUID[id] && b.hardness >= 0 && !b.be && !b.door && !b.bed && !b.chestLike);
  };
  // the blocks a break here would take (the first is this one), by distance
  function vein(w, x, y, z) {
    const id0 = w.getBlock(x, y, z);
    if (!can(id0)) return [];
    const g0 = group(id0, w.getMeta(x, y, z));
    if (!g0) return [];
    const out = [[x, y, z]],
      seen = new Set([x + ',' + y + ',' + z]);
    for (let i = 0; i < out.length && out.length < MAX; i++) {
      const [cx, cy, cz] = out[i];
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        if (out.length >= MAX) break;
        const nx = cx + dx,
          ny = cy + dy,
          nz = cz + dz,
          k = nx + ',' + ny + ',' + nz;
        if (seen.has(k)) continue;
        seen.add(k);
        const id = w.getBlock(nx, ny, nz);
        if (can(id) && group(id, w.getMeta(nx, ny, nz)) === g0) out.push([nx, ny, nz]);
      }
    }
    return out;
  }
  // (how much wear the held tool has left - a Tinkers' tool by its own stats)
  function wearLeft(st) {
    if (!st) return Infinity;
    const d = ITEMS[st.id];
    if (!d) return Infinity;
    if (d.tcTool && self.tcStats) {
      if (self.tcBroken && self.tcBroken(st)) return 0;
      const dur = self.tcStats(st).durability;
      return dur ? dur - (st.dmg || 0) : Infinity;
    }
    return d.durability ? d.durability - (st.dmg || 0) : Infinity;
  }

  // ---- breaking ----
  const bb = Game.prototype.breakBlock;
  Game.prototype.breakBlock = function (x, y, z, natural, silent) {
    if (natural || this.veining || !active(this)) return bb.call(this, x, y, z, natural, silent);
    const w = this.world,
      list = vein(w, x, y, z);
    if (list.length < 2) return bb.call(this, x, y, z, natural, silent);
    const p = this.player,
      held0 = p.inv.held,
      heldId = held0 ? held0.id : null,
      crops = [];
    // (their drops and experience gathered, put down where the first one was at the end)
    const drops = [],
      di = this.dropItem,
      dx = this.dropXp;
    let xp = 0;
    this.dropItem = (px, py, pz, st) => {
      if (st) drops.push(st);
    };
    this.dropXp = (px, py, pz, n) => {
      xp += n;
    };
    this.veining = true;
    try {
      list.forEach(([bx, by, bz], i) => {
        const h = p.inv.held;
        if (i > 0) {
          // (stop: the tool gone or changed, about to break; hungry in survival)
          if (heldId !== null && (!h || h.id !== heldId) || wearLeft(h) <= 1) throw 'stop';
          if (this.mode !== 'creative' && p.food <= 0) throw 'stop';
        }
        const id = w.getBlock(bx, by, bz),
          m = w.getMeta(bx, by, bz);
        if (i > 0 && !can(id)) return;
        if (CROP_SEED[keyOf(id)]) crops.push([bx, by, bz, id, m]);
        bb.call(this, bx, by, bz, false, i > 0);
      });
    } catch (e) {
      if (e !== 'stop') throw e;
    } finally {
      this.veining = false;
      this.dropItem = di;
      this.dropXp = dx;
    }
    // crops planted again, a seed each from what they gave
    for (const [bx, by, bz, id, m] of crops) {
      if (w.getBlock(bx, by, bz)) continue;
      const seed = ITEM_KEY[CROP_SEED[keyOf(id)]],
        st = drops.find(s => s && s.id === seed && s.count > 0);
      if (!st && this.mode !== 'creative') continue;
      const m0 = youngMeta(id, m);
      if (this.supported && !this.supported(bx, by, bz, id, m0)) continue;
      w.setBlock(bx, by, bz, id, m0);
      if (st) st.count--;
    }
    const [ox, oy, oz] = list[0];
    // (alike stacks together, full stacks at most)
    const merged = [];
    for (const st of drops) {
      if (!st || st.count <= 0) continue;
      const ms = typeof maxStack === 'function' ? maxStack(st.id) : 64;
      const same = merged.find(o => o.count < ms && (typeof sameKind === 'function' ? sameKind(o, st) : o.id === st.id));
      if (same) {
        const k = Math.min(st.count, ms - same.count);
        same.count += k;
        if (st.count - k > 0) merged.push({
          ...st,
          count: st.count - k
        });
      } else merged.push({
        ...st
      });
    }
    for (const st of merged) di.call(this, ox + 0.5, oy + 0.5, oz + 0.5, st);
    if (xp > 0) dx.call(this, ox + 0.5, oy + 0.5, oz + 0.5, xp);
    this.flushMesh && this.flushMesh();
  };

  // ---- the outline of what it would take, while it is on ----
  let shown = null;
  const ds = Game.prototype.drawSelection;
  Game.prototype.drawSelection = function (env) {
    ds.call(this, env);
    const t = this.target;
    if (!t || !active(this) || this.ui.hideHud || this.perspective === 2) {
      shown = null;
      return;
    }
    const key = t.pos.join(',') + '|' + t.id + '|' + (this.tickCount / 10 | 0);
    if (!shown || shown.key !== key) shown = {
      key,
      list: vein(this.world, ...t.pos)
    };
    if (shown.list.length < 2) return;
    const v = [],
      e = 0.004;
    for (const [x, y, z] of shown.list) {
      const x0 = x - e,
        y0 = y - e,
        z0 = z - e,
        x1 = x + 1 + e,
        y1 = y + 1 + e,
        z1 = z + 1 + e;
      const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
      const L = (a, b) => v.push(a[0], a[1], a[2], 0, 0, 0, 1, b[0], b[1], b[2], 0, 0, 0, 1);
      for (let i = 0; i < 4; i++) {
        L(c[i], c[(i + 1) % 4]);
        L(c[i + 4], c[(i + 1) % 4 + 4]);
        L(c[i], c[i + 4]);
      }
    }
    this.renderer.gl.enable(this.renderer.gl.DEPTH_TEST);
    this.renderer.drawLines(v, [1, 1, 1, 0.6]);
  };
  // (how many, by the crosshair)
  if (typeof UI !== 'undefined' && UI.prototype.drawHUD) {
    const dh = UI.prototype.drawHUD;
    UI.prototype.drawHUD = function (...a) {
      const r = dh.apply(this, a),
        g = this.game;
      if (g && g.state === 'play' && !this.screen && shown && shown.list.length > 1 && active(g)) Font.center(this.ctx, '连锁挖矿：' + shown.list.length + ' 个', this.w / 2, this.h / 2 + 10, '#FFFFFF');
      return r;
    };
  }

  // ---- on a phone: a 连 button (on / off), above the attack button (put in once every script has loaded: the
  // phone controls' own layout - mobile.js - comes after this file) ----
  const touchSetup = () => {
    if (typeof TouchControls !== 'undefined') {
      const P = TouchControls.prototype;
      const lay = P.layout;
      P.layout = function () {
        const L = lay.call(this),
          g = this.g;
        if (L.attack && g.mode !== 'spectator') {
          const B = L.attack.w,
            gp = 2,
            off = (g.settings.touchLayout || {}).vein,
            sc = (g.settings.touchScale || {}).vein || 1;
          const w = Math.round(B * sc);
          L.vein = {
            x: L.attack.x,
            y: L.attack.y - w - gp - 2,
            w,
            h: w
          };
          if (off) {
            L.vein.x = clamp(L.vein.x + off[0], 0, (L.W || 9999) - w);
            L.vein.y = clamp(L.vein.y + off[1], 0, (L.H || 9999) - w);
          }
        }
        return L;
      };
      const st = P.startPlay;
      P.startPlay = function (s) {
        const L = this.layout(),
          th = this.g.touchHeld;
        if (L.vein && this.hitL(L.vein, s.x, s.y)) {
          s.kind = 'none';
          if (!this.g.net) toggle(this.g);
          return;
        }
        return st.call(this, s);
      };
      const dr = P.draw;
      P.draw = function (ui) {
        var _g$settings$touchOpac;
        dr.call(this, ui);
        const L = this.L,
          g = this.g;
        if (!L || !L.vein || ui.screen) return;
        const c = ui.ctx;
        c.save();
        c.globalAlpha = (_g$settings$touchOpac = g.settings.touchOpacity) !== null && _g$settings$touchOpac !== void 0 ? _g$settings$touchOpac : 0.7;
        this.btn(c, L.vein, null, isOn(g), '连');
        c.restore();
      };
    }
    if (typeof TouchLayoutScreen !== 'undefined') {
      const ids = TouchLayoutScreen.prototype.ids;
      TouchLayoutScreen.prototype.ids = function () {
        return [...ids.call(this), 'vein'];
      };
    }
  };
  if (document.readyState === 'complete') touchSetup();else window.addEventListener('load', touchSetup);
})();

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/veinminer/code.js"]=document.currentScript.textContent;}catch(e){}
;
'use strict';

// 夜视 (our own, no one else's code or art): a world with it on is lit as under a night vision potion that never ends -
// caves, the night, the nether as bright as their brightest light allows. The sky, the stars and the fog keep their
// time of day; blindness and darkness still close in. Single player only, as every mod (in a room: the potion's own).
(function () {
  if (typeof nightVisionScale !== 'function') return;
  const potion = nightVisionScale;
  const on = () => !(self.game && self.game.net);
  // the vanilla light table (render.js updateLightmap) and the shader pack both read it (env.nightVision): always full,
  // without the potion's flicker in its last seconds
  nightVisionScale = function (p) {
    const v = potion(p);
    return on() ? Math.max(v, 1) : v;
  };
  // 光影: the pack's night vision is a dim blue floor light (fxShade minL, 0.5 0.5 0.75 at 1), a dark cave came out at
  // three quarters of the vanilla one; twice it is as bright as vanilla's (11-08: a sealed stone room at midnight, mean
  // luma 10 bare -> 100 vanilla, 74 -> 102 光影 低 to 极限), the noon sun outside 7% more, faces keep their shading
  const K = 2;
  if (typeof ShaderPack === 'function' && ShaderPack.prototype.setLightUniforms) {
    const slu = ShaderPack.prototype.setLightUniforms;
    ShaderPack.prototype.setLightUniforms = function (P) {
      slu.call(this, P);
      const nv = this.env && this.env.nightVision,
        A = this.A;
      if (nv > 0 && on() && P.u.u_tf2) this.r.gl.uniform4f(P.u.u_tf2, A.vsB, nv * K, A.invNoon2, A.dim);
    };
  }
})();

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/nightvision/code.js"]=document.currentScript.textContent;}catch(e){}
;
'use strict';

// 移动光源 (dynamic lights; our own, no one else's code or art): things that give light light up what is around them as
// they move, with and without 光影, and the light spreads the way a placed one does - one level a block, around corners,
// not through walls:
//   - a light-giving item held in either hand or worn on the head, by you, a mob or an armour stand (a torch 14, a
//     lantern / glowstone / lava bucket / jack o'lantern 15 ...: the light of the block it places, and a few items of
//     their own - blaze rods, glow berries, glowstone dust ...), the same lying on the ground or in an item frame
//   - anything burning (15), blazes, magma cubes, glow squids (not while dark), fireballs, dragon fireballs, spectral
//     arrows, eyes of ender, fireworks in flight, falling light blocks, a furnace minecart with fuel
//   - lit TNT (and a lit TNT minecart) and a swelling creeper: 关 / 简单 / 精致 (精致: TNT flashes, a creeper brightens
//     as it swells)
// Torches, campfires, lava buckets and the like go out under water. 视频设置 → 移动光源… : 关 / 流畅 / 平衡 / 精致
// (how often moving lights are redrawn: twice a second, four times, every frame), your own light, the others', under
// water, TNT, creepers. It is not in the world's light: mobs still spawn, crops don't grow by it. Single player only,
// as every mod (in a room: none).
//
// How: a 128 x 64 x 128 volume of block light around the player (vol, R8 3D texture on unit 15) holds the lights'
// levels. Each light has a BFS from its block, by the world's own rule (World.propagate: a step costs max(1, opacity),
// opacity 15 stops it), redone when it enters another block, when a block near it changes and every 2 s; a cell
// gets L + 0.5 - (the exact |dx|+|dy|+|dz| from the light to the cell's centre) - (the detour the BFS found), at most L,
// so a light moving inside its block moves smoothly and is about as bright as one placed in that block. Opaque blocks beside lit cells get the level of that cell - 1 (what a face
// of theirs shows). The terrain's fragment shaders (render.js CHUNK_FS and the 光影 pack's FXCHUNK_FS: both read
// v_light, .y the block light) take the cell in front of each face (the face's normal from the derivatives, half a
// block out), interpolated, and raise the block light to it - nothing is meshed again; particles too (the same
// program). Mobs, held and dropped items (Entity.lightAt) and chests / signs / campfire food / pets ... (World.getLight
// while the world is drawn) read the same volume.
(function () {
  const DEF = {
    mode: 3,
    self: true,
    ents: true,
    water: true,
    tnt: 2,
    creeper: 2
  };
  const cfg = g => {
    const s = g.settings || (g.settings = {});
    let c = s.dynLights;
    if (!c || typeof c !== 'object') c = s.dynLights = {};
    for (const k in DEF) if (c[k] === undefined) c[k] = DEF[k];
    return c;
  };
  const INTERVAL = [0, 500, 250, 0]; // ms between redraws of a moving light: 关, 流畅, 平衡, 精致 (every frame)
  const MAXL = 32; // the nearest this many lights
  let broken = false,
    fails = 0;
  const fail = (where, e) => {
    if (fails++ < 3) {
      console.warn('[移动光源]', where, e);
      try {
        if (typeof Telemetry !== 'undefined') Telemetry.event('dynlights_err', {
          where,
          msg: String(e && e.message || e).slice(0, 160)
        });
      } catch (x) {}
    }
    if (where !== 'compile') broken = true;
  };

  // ---- the volume ----
  const SX = 128,
    SY = 64,
    SZ = 128,
    SXZ = SX * SZ,
    UNIT = 15;
  const vol = new Uint8Array(SXZ * SY); // level * 17, at x + z * SX + y * SXZ (the texture: width x, height z, depth y)
  let ox = 0,
    oy = 0,
    oz = 0,
    placed = false;

  // ---- shaders ----
  const MARK = 'v_light = u_lightOv.z > 0.5 ? u_lightOv.xy : a_light;';
  const VDECL = '\nuniform vec3 u_dynO; out vec4 v_dynP; out vec3 v_dynV;\nvoid main(){';
  const VADD = ' v_dynP = vec4(wp.xyz - u_dynO, u_lightOv.z > 0.5 ? 0.0 : 1.0); v_dynV = u_cam - wp.xyz;';
  const F = n => n.toFixed(1);
  const FDECL = `
uniform mediump sampler3D u_dynVol; uniform float u_dynOn; in vec4 v_dynP; in vec3 v_dynV;
vec2 dynL;
void dynInit(){
  dynL = v_light;
  vec3 p = v_dynP.xyz, n = cross(dFdx(p), dFdy(p));
  if (u_dynOn > 0.5 && v_dynP.w > 0.5) {
    float ln = length(n);
    n = ln > 1e-10 ? n / ln : vec3(0.0, 1.0, 0.0);
    if (dot(n, v_dynV) < 0.0) n = -n;
    vec3 q = p + n * 0.5;
    if (all(greaterThan(q, vec3(0.5))) && all(lessThan(q, vec3(${F(SX - 0.5)}, ${F(SY - 0.5)}, ${F(SZ - 0.5)}))))
      dynL.y = max(dynL.y, textureLod(u_dynVol, q.xzy / vec3(${F(SX)}, ${F(SZ)}, ${F(SY)}), 0.0).r);
  }
}
#define v_light dynL
`;
  const progs = [];
  // (the program that was in use may have been deleted meanwhile - the start-up's one-off programs: using it again is
  // an INVALID_OPERATION)
  const restore = (gl, p) => gl.useProgram(p && gl.isProgram(p) ? p : null);
  if (typeof compile === 'function') {
    const comp = compile;
    compile = function (gl, vs, fs) {
      const okV = !broken && typeof vs === 'string' && vs.includes(MARK) && vs.includes('\nvoid main(){') && vs.includes('uniform vec3 u_cam') && /vec4 wp\b/.test(vs);
      if (!okV) return comp(gl, vs, fs);
      const okF = typeof fs === 'string' && fs.includes('in vec2 v_light;') && fs.split('void main(){').length === 2;
      const vs2 = vs.replace('\nvoid main(){', VDECL).replace(MARK, MARK + VADD);
      const fs2 = okF ? fs.replace('in vec2 v_light;', 'in vec2 v_light;' + FDECL).replace('void main(){', 'void main(){ dynInit();') : fs;
      let P;
      try {
        P = comp(gl, vs2, fs2);
      } catch (e) {
        fail('compile', e);
        return comp(gl, vs, fs);
      }
      if (okF && P && P.u && P.u.u_dynVol && P.u.u_dynOn) {
        const cur = gl.getParameter(gl.CURRENT_PROGRAM);
        gl.useProgram(P.p);
        gl.uniform1i(P.u.u_dynVol, UNIT);
        restore(gl, cur); // (on 0 it would clash with the tiles)
        progs.push({
          gl,
          P,
          on: 0,
          o: null
        });
      }
      return P;
    };
  }

  // ---- what gives light ----
  const EXTRA = {
    blaze_rod: 10,
    blaze_powder: 8,
    glowstone_dust: 8,
    glow_berries: 14,
    glow_ink_sac: 8,
    magma_cream: 8,
    nether_star: 14,
    fire_charge: 12,
    spectral_arrow: 6,
    ender_eye: 6,
    prismarine_crystals: 6,
    amethyst_shard: 4,
    sea_pickle: 6
  };
  const WET = /^(torch|soul_torch|copper_torch|campfire|soul_campfire|fire_charge|blaze_powder|lava_bucket)$/;
  const MOB = {
    blaze: 10,
    magma_cube: 8
  };
  const itemLum = new Map();
  const blockLum = (b, meta) => {
    if (!b) return 0;
    if (!b.stateLight) return b.light || 0;
    if (meta !== undefined) return b.stateLight[meta] | 0;
    // an item: the block as it is placed (its default state) - a campfire and a redstone torch lit, the light block 15;
    // candles, furnaces, lamps, bulbs, redstone ore unlit
    return /campfire$|^redstone_(wall_)?torch$|^light$/.test(b.key || '') ? Math.max(0, ...b.stateLight) : 0;
  };
  const lumOf = st => {
    if (!st || st.id === undefined || st.id === null) return 0;
    let v = itemLum.get(st.id);
    if (v === undefined) {
      const d = ITEMS[st.id];
      v = 0;
      if (d) {
        let b = d.block !== undefined ? BLOCKS[d.block] : null;
        if (!b && d.places && typeof BID !== 'undefined' && BID[d.places] !== undefined) b = BLOCKS[BID[d.places]];
        v = Math.max(blockLum(b), EXTRA[d.key] || 0);
        if (v && WET.test(d.key)) v = -v; // goes out under water
      }
      itemLum.set(st.id, v);
    }
    return v;
  };
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
  const lumOfEntity = (g, e, S, a) => {
    const me = e === g.player;
    if (me ? !S.self || g.mode === 'spectator' : !S.ents) return 0;
    const isLiving = typeof Living === 'function' && e instanceof Living;
    let wet = false;
    if (S.water) {
      if (me) wet = !!(g.headInWater || e.eyeInWater);else if (isLiving) wet = !!e.eyeInWater;else if (e.inWater) wet = true;else if (g.world && e.pos) {
        const x = Math.floor(e.pos[0]),
          y = Math.floor(e.pos[1] + (e.h || 0) * 0.5),
          z = Math.floor(e.pos[2]),
          id = g.world.getBlock(x, y, z);
        wet = id === WATER || !!WLOG[id] && g.world.isWaterlogged(x, y, z);
      }
    }
    const st = s => {
      const v = lumOf(s);
      return v < 0 ? wet ? 0 : -v : v;
    };
    let v = 0;
    if (e.fire > 0 && !e.fireproof && !e.inWater) v = 15;
    if (e.type && MOB[e.type]) v = Math.max(v, MOB[e.type]);
    if (e.type === 'glow_squid') v = Math.max(v, 8 * clamp01(1 - (e.darkT || 0) / 20));
    if (e.type === 'creeper' && e.fuse >= 0 && S.creeper) {
      const f = (e.prevFuse >= 0 ? e.prevFuse + (e.fuse - e.prevFuse) * a : e.fuse) / 30;
      v = Math.max(v, S.creeper === 1 ? 10 : 2 + 13 * clamp01(f));
    }
    const tnt = fuse => S.tnt === 1 ? 10 : Math.floor(fuse / 5) % 2 === 0 ? 15 : 10; // (精致: with its white flashes)
    if (S.tnt) {
      if (typeof PrimedTNT === 'function' && e instanceof PrimedTNT) v = Math.max(v, tnt(e.fuse));
      if (typeof Minecart === 'function' && e instanceof Minecart && e.kind === 'tnt' && e.primed !== undefined) v = Math.max(v, tnt(e.primed));
    }
    if (typeof Minecart === 'function' && e instanceof Minecart && e.kind === 'furnace' && e.fuel > 0) v = Math.max(v, 13);
    if (typeof Fireball === 'function' && e instanceof Fireball) v = Math.max(v, e.small ? 12 : 14);
    if (typeof DragonFireball === 'function' && e instanceof DragonFireball) v = Math.max(v, 12);
    if (typeof EyeOfEnder === 'function' && e instanceof EyeOfEnder) v = Math.max(v, 8);
    if (typeof FireworkRocket === 'function' && e instanceof FireworkRocket) v = Math.max(v, 10);
    if (typeof FallingBlock === 'function' && e instanceof FallingBlock) v = Math.max(v, blockLum(BLOCKS[e.blockId], e.meta | 0));
    if (typeof Arrow === 'function' && e instanceof Arrow) {
      if (e.tip && ITEMS[e.tip.id] && ITEMS[e.tip.id].key === 'spectral_arrow') v = Math.max(v, 8);
      if (e.snowball !== undefined) v = Math.max(v, st({
        id: e.snowball
      }));
    }
    if (e.inv && e.inv.slots) v = Math.max(v, st(e.inv.held), st(e.inv.slots[40]), st(e.inv.slots[36]));
    if (e.hand) v = Math.max(v, st(e.hand));
    if (e.offhand) v = Math.max(v, st(e.offhand));
    if (e.armorItems && e.armorItems[0]) v = Math.max(v, st(e.armorItems[0]));
    if (e.gear && e.type === 'armor_stand') v = Math.max(v, st(e.gear[3]), st(e.gear[4]), st(e.gear[5]));
    if (e.stack) v = Math.max(v, st(e.stack));
    if (e.item && (e.type === 'item_frame' || e.type === 'glow_item_frame')) v = Math.max(v, st(e.item));
    return Math.min(15, v);
  };

  // ---- one light's BFS (in a 37-block cube around its block) ----
  const R = 18,
    D = 2 * R + 1,
    D2 = D * D,
    D3 = D2 * D,
    MAXC = R - 1;
  const LX = new Int8Array(D3),
    LY = new Int8Array(D3),
    LZ = new Int8Array(D3),
    TX = new Uint8Array(D3);
  for (let i = 0; i < D3; i++) {
    const x = i % D,
      z = Math.floor(i / D) % D,
      y = Math.floor(i / D2);
    LX[i] = x - R;
    LY[i] = y - R;
    LZ[i] = z - R;
    TX[i] = Math.abs(x - R) + Math.abs(y - R) + Math.abs(z - R);
  }
  const STEPS = [1, -1, D, -D, D2, -D2];
  const dist = new Uint8Array(D3).fill(255),
    opc = new Uint8Array(D3),
    seenB = new Uint8Array(D3),
    touched = new Int32Array(D3);
  let nT = 0;
  const BK = [];
  for (let c = 0; c <= MAXC; c++) BK.push([]);
  let cw = null,
    ccx = 0,
    ccz = 0,
    cch = null;
  const opAt = (w, x, y, z) => {
    if (y < 0) return 15;
    if (y >= HEIGHT) return 0;
    const cx = x >> 4,
      cz = z >> 4;
    if (cw !== w || cx !== ccx || cz !== ccz) {
      cw = w;
      ccx = cx;
      ccz = cz;
      cch = w.chunks.get(ckey(cx, cz));
    }
    return cch ? OPACITY[cch.getB(y << 8 | (z & 15) << 4 | x & 15)] : 15;
  };
  const grow = a => {
    const b = new Uint32Array(a.length * 2);
    b.set(a);
    return b;
  };
  // rec.air: cell | (cost - its |dx|+|dy|+|dz|) << 16; rec.bnd: an opaque cell beside them | the air cell it was found from << 16
  const bfs = (rec, w) => {
    for (let i = 0; i < nT; i++) {
      const k = touched[i];
      dist[k] = 255;
      opc[k] = 0;
      seenB[k] = 0;
    }
    nT = 0;
    cw = null;
    const sx = rec.sx,
      sy = rec.sy,
      sz = rec.sz,
      maxC = Math.min(MAXC, Math.ceil(rec.L + 2));
    const s0 = R + R * D + R * D2;
    opc[s0] = 1 + opAt(w, sx, sy, sz);
    touched[nT++] = s0;
    if (opc[s0] - 1 < 15) {
      dist[s0] = 0;
      BK[0].push(s0);
    } else for (const s of STEPS) {
      // a light inside a block (a mob's middle in a slab ...): from the blocks beside it
      const k = s0 + s;
      opc[k] = 1 + opAt(w, sx + LX[k], sy + LY[k], sz + LZ[k]);
      touched[nT++] = k;
      if (opc[k] - 1 < 15) {
        dist[k] = 1;
        BK[1].push(k);
      }
    }
    let air = rec.air,
      bnd = rec.bnd,
      nA = 0,
      nB = 0;
    for (let c = 0; c <= maxC; c++) {
      const B = BK[c];
      for (let j = 0; j < B.length; j++) {
        const k = B[j];
        if (dist[k] !== c) continue;
        if (nA >= air.length) air = rec.air = grow(air);
        const ai = nA++;
        air[ai] = k | c - TX[k] << 16;
        if (c === maxC) continue;
        for (let d = 0; d < 6; d++) {
          const n = k + STEPS[d];
          let o = opc[n];
          if (!o) {
            o = opc[n] = 1 + opAt(w, sx + LX[n], sy + LY[n], sz + LZ[n]);
            touched[nT++] = n;
          }
          o--;
          if (o >= 15) {
            if (!seenB[n]) {
              seenB[n] = 1;
              if (nB >= bnd.length) bnd = rec.bnd = grow(bnd);
              bnd[nB++] = (n | ai << 16) >>> 0;
            }
            continue;
          }
          const nc = c + (o > 1 ? o : 1);
          if (nc <= maxC && nc < dist[n]) {
            dist[n] = nc;
            BK[nc].push(n);
          }
        }
      }
      B.length = 0;
    }
    for (let c = maxC + 1; c <= MAXC; c++) BK[c].length = 0;
    rec.nA = nA;
    rec.nB = nB;
    rec.bL = rec.L;
    rec.r = maxC + 1;
  };

  // ---- writing lights into the volume ----
  const tmp = new Float32Array(D3);
  const stamp = (rec, b) => {
    const L = rec.L,
      px = rec.x - ox,
      py = rec.y - oy,
      pz = rec.z - oz,
      cx = rec.sx - ox,
      cy = rec.sy - oy,
      cz = rec.sz - oz;
    const x0 = b[0],
      y0 = b[1],
      z0 = b[2],
      x1 = b[3],
      y1 = b[4],
      z1 = b[5],
      air = rec.air,
      bnd = rec.bnd;
    for (let i = 0, n = rec.nA; i < n; i++) {
      const a = air[i],
        k = a & 0xFFFF,
        vx = cx + LX[k],
        vy = cy + LY[k],
        vz = cz + LZ[k];
      const v = Math.min(L, L + 0.5 - (a >>> 16) - Math.abs(vx + 0.5 - px) - Math.abs(vy + 0.5 - py) - Math.abs(vz + 0.5 - pz));
      tmp[i] = v;
      if (v <= 0 || vx < x0 || vx >= x1 || vy < y0 || vy >= y1 || vz < z0 || vz >= z1) continue;
      const q = v >= 15 ? 255 : v * 17 + 0.5 | 0,
        j = vx + vz * SX + vy * SXZ;
      if (q > vol[j]) vol[j] = q;
    }
    for (let i = 0, n = rec.nB; i < n; i++) {
      const a = bnd[i],
        k = a & 0xFFFF,
        v = tmp[a >>> 16] - 1;
      if (v <= 0) continue;
      const vx = cx + LX[k],
        vy = cy + LY[k],
        vz = cz + LZ[k];
      if (vx < x0 || vx >= x1 || vy < y0 || vy >= y1 || vz < z0 || vz >= z1) continue;
      const q = v >= 15 ? 255 : v * 17 + 0.5 | 0,
        j = vx + vz * SX + vy * SXZ;
      if (q > vol[j]) vol[j] = q;
    }
  };
  // boxes: [x0, y0, z0, x1, y1, z1] in the volume's cells
  const boxOf = rec => {
    const r = rec.r,
      cx = rec.sx - ox,
      cy = rec.sy - oy,
      cz = rec.sz - oz;
    const b = [Math.max(0, cx - r), Math.max(0, cy - r), Math.max(0, cz - r), Math.min(SX, cx + r + 1), Math.min(SY, cy + r + 1), Math.min(SZ, cz + r + 1)];
    return b[0] < b[3] && b[1] < b[4] && b[2] < b[5] ? b : null;
  };
  const vbox = b => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
  const meets = (a, b) => a[0] < b[3] && b[0] < a[3] && a[1] < b[4] && b[1] < a[4] && a[2] < b[5] && b[2] < a[5];
  const union = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]), Math.max(a[4], b[4]), Math.max(a[5], b[5])];
  const merge = list => {
    const out = [];
    for (let b of list) {
      for (let i = 0; i < out.length; i++) {
        const u = union(out[i], b);
        if (meets(out[i], b) || vbox(u) <= 1.3 * (vbox(out[i]) + vbox(b))) {
          out.splice(i, 1);
          b = u;
          i = -1;
        }
      }
      out.push(b);
    }
    return out;
  };
  const clearBox = b => {
    for (let y = b[1]; y < b[4]; y++) for (let z = b[2]; z < b[5]; z++) {
      const j = y * SXZ + z * SX;
      vol.fill(0, j + b[0], j + b[3]);
    }
  };

  // ---- the texture ----
  let tex = null,
    texGl = null;
  const withUnit = (gl, fn) => {
    const act = gl.getParameter(gl.ACTIVE_TEXTURE);
    gl.activeTexture(gl.TEXTURE0 + UNIT);
    gl.bindTexture(gl.TEXTURE_3D, tex);
    try {
      fn();
    } finally {
      gl.activeTexture(act);
    }
  };
  const send = (gl, boxes) => withUnit(gl, () => {
    const keys = [gl.UNPACK_ALIGNMENT, gl.UNPACK_ROW_LENGTH, gl.UNPACK_IMAGE_HEIGHT, gl.UNPACK_SKIP_PIXELS, gl.UNPACK_SKIP_ROWS, gl.UNPACK_SKIP_IMAGES, gl.UNPACK_FLIP_Y_WEBGL, gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL];
    const keep = keys.map(k => gl.getParameter(k)),
      pbo = gl.getParameter(gl.PIXEL_UNPACK_BUFFER_BINDING);
    if (pbo) gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, null);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, SX);
    gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, SZ);
    for (const b of boxes) {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, b[0]);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, b[2]);
      gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, b[1]);
      gl.texSubImage3D(gl.TEXTURE_3D, 0, b[0], b[2], b[1], b[3] - b[0], b[5] - b[2], b[4] - b[1], gl.RED, gl.UNSIGNED_BYTE, vol);
    }
    keys.forEach((k, i) => gl.pixelStorei(k, typeof keep[i] === 'boolean' ? keep[i] : keep[i] | 0));
    if (pbo) gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER, pbo);
  });
  const ensureTex = gl => {
    if (tex && texGl === gl && gl.isTexture(tex)) return false;
    tex = gl.createTexture();
    texGl = gl;
    withUnit(gl, () => {
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
      gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, SX, SZ, SY);
    });
    return true; // (all of vol to send)
  };

  // ---- each frame ----
  const recs = new Map(); // entity -> its light
  let curWorld = null,
    nz = null,
    count = 0,
    frame = 0;
  const update = (g, a) => {
    frame++;
    const r = g.renderer,
      gl = r && r.gl;
    if (!gl || gl.isContextLost()) return;
    const S = cfg(g),
      now = performance.now(),
      p = g.player;
    const on = !broken && S.mode > 0 && !g.net && g.state === 'play' && !!p && !!g.world;
    const dirty = [];
    if (g.world !== curWorld) {
      curWorld = g.world;
      for (const rec of recs.values()) if (rec.box) dirty.push(rec.box);
      recs.clear();
      placed = false;
    }
    // the lights of this frame, nearest first
    const cand = [];
    if (on) {
      const px = p.pos[0],
        py = p.pos[1],
        pz = p.pos[2];
      const look = e => {
        if (!e || e.dead || e.deathTime > 0 || !e.pos) return;
        const v = lumOfEntity(g, e, S, a);
        if (v <= 0) return;
        const q = e.ipos ? e.ipos(a) : e.pos,
          h = e.h || 0;
        const y = q[1] + (e === p ? Math.min(1.2, h * 0.66) : typeof Living === 'function' && e instanceof Living ? h * 0.66 : h * 0.5);
        const d2 = (q[0] - px) ** 2 + (y - py) ** 2 + (q[2] - pz) ** 2;
        if (d2 < 96 * 96) cand.push({
          e,
          d2,
          x: q[0],
          y,
          z: q[2],
          L: v
        });
      };
      look(p);
      for (const e of g.entities || []) if (e !== p) look(e);
      // (the 灯笼小精灵 pet floating by the player - cosmetics.js: a light of its own; not with 自己 off)
      if (S.self !== false && typeof Cosmetics !== 'undefined' && Cosmetics.lights) for (const s of Cosmetics.lights(g)) {
        const d2 = (s.x - px) ** 2 + (s.y - py) ** 2 + (s.z - pz) ** 2;
        if (d2 < 96 * 96) cand.push({
          e: s.key,
          d2,
          x: s.x,
          y: s.y,
          z: s.z,
          L: s.L
        });
      }
      cand.sort((u, w) => u.d2 - w.d2);
      if (cand.length > MAXL) cand.length = MAXL;
      // the volume follows the player (in steps of 8; what was drawn at the old place is cleared)
      const bx = Math.floor(px),
        by = Math.floor(py),
        bz = Math.floor(pz);
      if (!placed || Math.abs(bx - (ox + SX / 2)) > 16 || Math.abs(by - (oy + SY / 2)) > 8 || Math.abs(bz - (oz + SZ / 2)) > 16) {
        if (nz) dirty.push(nz);
        for (const rec of recs.values()) {
          rec.box = null;
          rec.force = true;
        }
        ox = (bx & ~7) - SX / 2;
        oy = (by & ~7) - SY / 2;
        oz = (bz & ~7) - SZ / 2;
        placed = true;
      }
    }
    for (const c of cand) {
      let rec = recs.get(c.e);
      if (!rec) {
        rec = {
          air: new Uint32Array(2048),
          bnd: new Uint32Array(1024),
          nA: -1,
          nB: 0,
          box: null,
          t: 0,
          tB: 0,
          bDirty: false,
          force: true
        };
        recs.set(c.e, rec);
      }
      rec.f = frame;
      rec.lx = c.x;
      rec.ly = c.y;
      rec.lz = c.z;
      rec.lL = c.L;
    }
    for (const [e, rec] of recs) if (rec.f !== frame) {
      if (rec.box) dirty.push(rec.box);
      recs.delete(e);
    }
    const iv = INTERVAL[S.mode] || 0,
      t0 = performance.now();
    let budget = 4;
    for (const c of cand) {
      const rec = recs.get(c.e),
        first = rec.nA < 0;
      const moved = first || rec.force || Math.abs(rec.lx - rec.x) + Math.abs(rec.ly - rec.y) + Math.abs(rec.lz - rec.z) > 0.004 || rec.lL !== rec.L;
      let want = rec.force || first || moved && (iv === 0 || now - rec.t >= iv);
      const cx = Math.floor(rec.lx),
        cy = Math.floor(rec.ly),
        cz = Math.floor(rec.lz);
      const needB = first || rec.bDirty || now - rec.tB > 2000 || want && (cx !== rec.sx || cy !== rec.sy || cz !== rec.sz || Math.ceil(rec.lL) !== Math.ceil(rec.bL));
      if (needB && (c.e === p || budget > 0 && performance.now() - t0 < 3)) {
        if (c.e !== p) budget--;
        rec.sx = cx;
        rec.sy = cy;
        rec.sz = cz;
        rec.L = rec.lL;
        bfs(rec, g.world);
        rec.tB = now + Math.random() * 300;
        rec.bDirty = false;
        want = true;
      }
      if (want && rec.nA >= 0) {
        if (rec.box) dirty.push(rec.box);
        rec.x = rec.lx;
        rec.y = rec.ly;
        rec.z = rec.lz;
        rec.L = rec.lL;
        rec.t = now;
        rec.force = false;
        rec.box = boxOf(rec);
        if (rec.box) dirty.push(rec.box);
      }
    }
    // redraw what changed
    const fresh = ensureTex(gl);
    let boxes = dirty.length ? merge(dirty) : [];
    for (const b of boxes) {
      clearBox(b);
      for (const rec of recs.values()) if (rec.box && rec.nA >= 0 && meets(rec.box, b)) stamp(rec, b);
    }
    if (fresh) boxes = [[0, 0, 0, SX, SY, SZ]];
    if (boxes.length) send(gl, boxes);
    nz = null;
    count = 0;
    for (const rec of recs.values()) if (rec.box) {
      nz = nz ? union(nz, rec.box) : rec.box.slice();
      count++;
    }
    // the programs: on / off and where the volume is
    const onN = count ? 1 : 0;
    let cur = null;
    for (let i = progs.length - 1; i >= 0; i--) {
      const pr = progs[i];
      if (pr.gl !== gl) continue;
      if (!gl.isProgram(pr.P.p)) {
        progs.splice(i, 1);
        continue;
      }
      const o = pr.o;
      if (pr.on === onN && (!onN || o && o[0] === ox && o[1] === oy && o[2] === oz)) continue;
      if (cur === null) cur = gl.getParameter(gl.CURRENT_PROGRAM);
      gl.useProgram(pr.P.p);
      gl.uniform1f(pr.P.u.u_dynOn, onN);
      pr.on = onN;
      if (onN && pr.P.u.u_dynO) {
        gl.uniform3f(pr.P.u.u_dynO, ox, oy, oz);
        pr.o = [ox, oy, oz];
      }
    }
    if (cur !== null) restore(gl, cur);
    if (onN) withUnit(gl, () => {}); // (bound on its unit every frame)
  };

  // ---- the light the volume gives at a point (block light 0..15) ----
  const cellLv = (x, y, z) => {
    const vx = x - ox,
      vy = y - oy,
      vz = z - oz;
    if (vx < 0 || vy < 0 || vz < 0 || vx >= SX || vy >= SY || vz >= SZ) return 0;
    return vol[vx + vz * SX + vy * SXZ] / 17;
  };
  const pointLv = (x, y, z) => {
    const X = x - 0.5,
      Y = y - 0.5,
      Z = z - 0.5,
      i = Math.floor(X),
      j = Math.floor(Y),
      k = Math.floor(Z),
      u = X - i,
      v = Y - j,
      w = Z - k;
    let s = 0;
    for (let c = 0; c < 8; c++) {
      const dx = c & 1,
        dy = c >> 1 & 1,
        dz = c >> 2;
      s += cellLv(i + dx, j + dy, k + dz) * (dx ? u : 1 - u) * (dy ? v : 1 - v) * (dz ? w : 1 - w);
    }
    return s;
  };
  let drawing = false;
  self.DynLights = {
    get count() {
      return count;
    },
    cellLv,
    pointLv,
    recs,
    vol,
    progs,
    cfg,
    origin: () => [ox, oy, oz],
    lumOfEntity
  };
  if (typeof Game === 'function') {
    const render = Game.prototype.render;
    Game.prototype.render = function (a, now) {
      try {
        update(this, a !== null && a !== void 0 ? a : 1);
      } catch (e) {
        fail('update', e);
        count = 0;
      }
      drawing = true;
      try {
        return render.call(this, a, now);
      } finally {
        drawing = false;
      }
    };
  }
  if (typeof UI === 'function' && UI.prototype.draw) {
    // (the interface, F3 among it, shows the world's own light)
    const draw = UI.prototype.draw;
    UI.prototype.draw = function (...args) {
      const was = drawing;
      drawing = false;
      try {
        return draw.apply(this, args);
      } finally {
        drawing = was;
      }
    };
  }
  // chests, signs, bells, campfire food, pets, rain ...: what is drawn with the world's light where it is
  if (typeof World === 'function') {
    const getLight = World.prototype.getLight;
    World.prototype.getLight = function (x, y, z) {
      const l = getLight.call(this, x, y, z);
      if (!drawing || !count || this !== curWorld) return l;
      const b = Math.round(cellLv(x, y, z));
      return b > (l & 15) ? l & 0xF0 | b : l;
    };
    // a block changed near a light: its BFS again
    const setBlock = World.prototype.setBlock;
    World.prototype.setBlock = function (x, y, z, id, meta, flags) {
      const ok = setBlock.call(this, x, y, z, id, meta, flags);
      if (ok && recs.size && this === curWorld) for (const rec of recs.values()) if (Math.abs(x - rec.sx) <= R && Math.abs(y - rec.sy) <= R && Math.abs(z - rec.sz) <= R) rec.bDirty = true;
      return ok;
    };
  }
  // mobs, items lying about, your hand: the light where they are
  if (typeof Entity === 'function') {
    const la = Entity.prototype.lightAt;
    Entity.prototype.lightAt = function () {
      const L = la.call(this);
      if (count && this.world === curWorld) {
        const b = pointLv(this.pos[0], this.pos[1] + (this.h || 0) * 0.5, this.pos[2]) / 15;
        if (b > L[1]) L[1] = b;
      }
      return L;
    };
  }

  // ---- 视频设置 → 移动光源… ----
  if (typeof OptionsListScreen === 'function') {
    const MODES = ['关', '流畅', '平衡', '精致'],
      LV = ['关', '简单', '精致'];
    const options = OptionsListScreen.prototype.options;
    OptionsListScreen.prototype.options = function () {
      const g = this.game;
      if (this.page === 'dynlights') {
        const c = cfg(g),
          onoff = v => v ? '开' : '关';
        const bt = (label, fn, tip, wide) => ({
          label,
          wide,
          tip,
          onClick: () => {
            fn();
            g.saveSettings();
          }
        });
        return [bt(() => '移动光源：' + MODES[c.mode], () => c.mode = (c.mode + 1) % 4, ['拿着火把这类发光物品，周围跟着亮', '流畅：每秒更新 2 次　平衡：每秒 4 次', '精致：每帧都更新（最平滑）'], true), bt(() => '自己发光：' + onoff(c.self), () => c.self = !c.self, ['你手里、头上的发光物品照亮周围']), bt(() => '其他光源：' + onoff(c.ents), () => c.ents = !c.ents, ['生物拿着的、掉在地上的、物品展示框里的发光物品', '着火的生物、烈焰人、岩浆怪、发光鱿鱼、火球、光灵箭……']), bt(() => '水下熄灭：' + onoff(c.water), () => c.water = !c.water, ['火把、营火、岩浆桶这类在水下不发光']), bt(() => '点燃的 TNT：' + LV[c.tnt], () => c.tnt = (c.tnt + 1) % 3, ['简单：一直发光', '精致：随着闪白一明一暗']), bt(() => '苦力怕引爆：' + LV[c.creeper], () => c.creeper = (c.creeper + 1) % 3, ['简单：膨胀时发光', '精致：越接近爆炸越亮'])];
      }
      const o = options.call(this);
      if (this.page === 'video' && Array.isArray(o)) o.push({
        label: '移动光源…',
        tip: ['模组「移动光源」的设置'],
        onClick: () => g.ui.open(new OptionsListScreen(g, this, '移动光源', 'dynlights'))
      });
      return o;
    };
  }
})();

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/dynlights/code.js"]=document.currentScript.textContent;}catch(e){}
;
'use strict';

// 匠魂教程地图 (tutorial map: the 模组 screen's 教程地图 on 匠魂's card; first made for the recording build #V1): a superflat world with 匠魂's play laid out along a route, ① to ⑧ - the
// first tools (part builder, tinker station), the melter, the smeltery (melting, alloys, casting), modifiers, a test
// ground for the big tools, a slime island, finished tools and armour on show - each with its signs and its chests full.
// Built each time the world is entered (the user 11-13: a fresh map every time, whatever was done to it before); /demo reset builds it all again (every block, chest, sign, frame, stand,
// the dropped items and the player's inventory), /demo tp goes back to the start.
// Our own code; the map is laid out by hand here (no one else's map).
(function () {
  if (window.__OFFLINE_MODS) return; // 离线包：停用匠魂教程地图（不再自动建图/传送）
  if (typeof Game !== 'function' || !self.TCON) return;
  const TC = self.TCON,
    M = TC.materials,
    P = TC.parts,
    T = TC.tools;
  const HF = self.tcHandlers;
  // the area (x, z from -R to R), the ground (grass at y 60 in a superflat world), what is built goes from y 61
  const R = 27,
    G = 60,
    TOP = 82,
    BOTTOM = 48;
  const START = [0.5, 61, 23.5];

  // ---- blocks ----
  const idOf = k => BID[k] !== undefined ? BID[k] : -1;
  function metaOf(id, props) {
    const st = BLOCKS[id] && BLOCKS[id].states;
    if (!st || !props) return 0;
    const i = st.findIndex(s => Object.keys(props).every(k => String(s[k]) === String(props[k])));
    return i < 0 ? 0 : i;
  }
  let W = null,
    g0 = null;
  const missing = new Set();
  function set(x, y, z, key, props) {
    const id = key === 'air' ? 0 : idOf(key);
    if (id < 0) {
      missing.add(key);
      return;
    }
    const m = id ? metaOf(id, props) : 0;
    if (W.getBlock(x, y, z) === id && W.getMeta(x, y, z) === m) return;
    W.setBlock(x, y, z, id, m);
  }
  function fill(x0, y0, z0, x1, y1, z1, key, props) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) set(x, y, z, key, props);
  }
  // ---- stacks ----
  const item = (k, n = 1) => ITEM_KEY[k] !== undefined ? {
    id: ITEM_KEY[k],
    count: n,
    dmg: 0
  } : (missing.add(k), null);
  const firstWith = stat => Object.keys(M).find(m => !M[m].hidden && !M[m].compat && M[m].stats[stat]);
  const toolId = k => ITEM_KEY[k] !== undefined && ITEMS[ITEM_KEY[k]].tcTool === k ? ITEM_KEY[k] : ITEM_KEY['tc_' + k];
  // a tool in these materials (one a part, the last for the rest; a part that can't take it: the first that can)
  function tool(k, mats) {
    const t = T[k],
      id = toolId(k);
    if (!t || id === undefined) {
      missing.add(k);
      return null;
    }
    const stats = t.parts.length ? t.parts.map(p => P[p] && P[p].stat) : (t.matStats || []).map(x => x[0]);
    const want = [].concat(mats || []);
    const m = stats.map((s, i) => {
      const w = want[Math.min(i, want.length - 1)];
      return w && M[w] && M[w].stats[s] ? w : firstWith(s);
    });
    return {
      id,
      count: 1,
      dmg: 0,
      tc: {
        m
      }
    };
  }
  const part = (k, mat, n = 1) => ITEM_KEY[k] !== undefined && M[mat] ? {
    id: ITEM_KEY[k],
    count: n,
    dmg: 0,
    tc: {
      m: mat
    }
  } : (missing.add(k + ':' + mat), null);
  function chest(x, y, z, stacks) {
    set(x, y, z, 'chest');
    const be = g0.getBlockEntity(x, y, z, 'chest');
    be.slots = new Array(27).fill(null);
    delete be.loot;
    stacks.filter(Boolean).slice(0, 27).forEach((s, i) => {
      be.slots[i] = s;
    });
    g0.markBlockEntity && g0.markBlockEntity(be);
  }
  // a standing sign turned to face the start (south), or a wall sign; up to 4 lines a side, the back the same
  function sign(x, y, z, lines, wall, color) {
    if (wall) set(x, y, z, 'oak_wall_sign', {
      facing: wall
    });else set(x, y, z, 'oak_sign', {
      rotation: '0'
    });
    const t = g0.signAt(x, y, z),
      L = [0, 1, 2, 3].map(i => lines[i] || '');
    t.f.l = L.slice();
    t.f.c = color || 'black';
    t.f.g = false;
    t.b.l = L.slice();
    t.b.c = color || 'black';
    t.b.g = false;
  }
  const tcBE = (x, y, z, kind) => HF.beAt(g0, x, y, z, kind);

  // ---- clearing the area: the ground back to grass over dirt over stone, air above, nothing left on it ----
  const inArea = (x, y, z) => x >= -R && x <= R && z >= -R && z <= R && y >= BOTTOM && y <= TOP;
  function clear(g) {
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      for (let y = BOTTOM; y <= TOP; y++) set(x, y, z, y > G ? 'air' : y === G ? 'grass_block' : y >= G - 3 ? 'dirt' : 'stone');
    }
    for (const [k, be] of [...g.blockEntities]) if (be.pos && inArea(be.pos[0], be.pos[1], be.pos[2])) g.blockEntities.delete(k);
    if (g.signs) for (const k of [...g.signs.keys()]) {
      const [x, y, z] = k.split(',').map(Number);
      if (inArea(x, y, z)) g.signs.delete(k);
    }
    const p = g.player;
    g.entities = g.entities.filter(e => e === p || !inArea(Math.floor(e.pos[0]), Math.floor(e.pos[1]), Math.floor(e.pos[2])));
  }

  // ---- the map ----
  function build(g) {
    g0 = g;
    W = g.world;
    missing.clear();
    clear(g);
    const Y = G + 1;
    // paths: smooth stone from the start north, and across
    fill(-1, G, -12, 1, G, 25, 'smooth_stone');
    fill(-24, G, 6, 24, G, 7, 'smooth_stone');
    fill(-24, G, -10, 24, G, -9, 'smooth_stone');

    // ---- the start ----
    fill(-5, G, 19, 5, G, 26, 'polished_andesite');
    sign(-2, Y, 21, ['匠魂', '教程地图', '沿路线体验', '①→⑦'], null, 'blue');
    sign(2, Y, 21, ['/demo reset', '整张地图重置', '/demo tp', '回到起点'], null, 'red');
    chest(0, Y, 20, [item('materials_and_you'), item('puny_smelting'), item('mighty_smelting'), item('tinkers_gadgetry'), item('fantastic_foundry'), item('encyclopedia'), item('bread', 32), item('cooked_beef', 16), item('torch', 32)]);
    sign(1, Y, 20, ['匠魂的书', '（教程）', '和食物'], null);

    // ---- ① the first tool: the part builder, the tinker station ----
    fill(-23, G, 9, -11, G, 18, 'stone_bricks');
    set(-20, Y, 12, 'part_builder__oak_planks', {
      facing: 'south'
    });
    set(-18, Y, 12, 'tinker_station__oak_planks', {
      facing: 'south'
    });
    set(-16, Y, 12, 'crafting_station__oak_log', {
      facing: 'south'
    });
    chest(-14, Y, 12, [item('pattern', 64), item('pattern', 64), item('oak_planks', 64), item('oak_log', 32), item('cobblestone', 64), item('flint', 32), item('bone', 32), item('stick', 32), item('string', 32), item('feather', 32), item('leather', 16), item('cactus', 16), item('copper_ingot', 32), item('iron_ingot', 32)]);
    sign(-20, Y, 14, ['部件加工台', '图样 + 材料', '→ 工具部件'], null);
    sign(-18, Y, 14, ['工匠站', '部件放进去', '→ 组装工具'], null);
    sign(-16, Y, 14, ['工作站', '带物品栏的', '工作台'], null);
    sign(-14, Y, 14, ['材料箱', '图样 木头 石头', '燧石 骨头'], null);
    sign(-17, Y, 17, ['① 第一把工具', '木头 / 石头 / 燧石', '做镐头 + 手柄', '+ 绑定结'], null, 'blue');

    // ---- ② the melter: a heater with coal under it, a faucet each side - a casting table, a basin ----
    fill(-23, G, -6, -11, G, 3, 'stone_bricks');
    set(-19, Y, -2, 'seared_heater', {
      facing: 'south',
      active: 'false'
    });
    set(-19, Y + 1, -2, 'seared_melter', {
      facing: 'south',
      active: 'false',
      in_structure: 'false'
    });
    set(-18, Y + 1, -2, 'seared_faucet', {
      facing: 'east'
    });
    set(-18, Y, -2, 'seared_table', {
      facing: 'south'
    });
    set(-20, Y + 1, -2, 'seared_faucet', {
      facing: 'west'
    });
    set(-20, Y, -2, 'seared_basin', {
      facing: 'south'
    });
    {
      const h = tcBE(-19, Y, -2, 'heater');
      h.slots = [item('coal', 64)];
    }
    chest(-15, Y, -2, [item('raw_iron', 32), item('raw_copper', 32), item('raw_gold', 32), item('iron_ore', 16), item('coal', 64), item('grout', 64), item('seared_brick', 64), item('gold_ingot', 32), item('sand', 32)]);
    chest(-13, Y, -2, [item('ingot_cast'), item('nugget_cast'), item('gem_cast'), item('pick_head_cast'), item('small_axe_head_cast'), item('small_blade_cast'), item('tool_binding_cast'), item('tool_handle_cast'), item('repair_kit_cast'), item('blank_sand_cast', 16)]);
    sign(-19, Y, 0, ['焦黑熔化炉', '矿石放进去熔化', '下面加热器烧煤'], null);
    sign(-17, Y, 0, ['浇注口', '右键开 / 关', '流进浇铸台'], null);
    sign(-15, Y, 0, ['矿石 煤', '砂浆（熔炉烧', '成焦黑砖）'], null);
    sign(-13, Y, 0, ['金铸模', '放浇铸台上', '倒熔融金属'], null);
    sign(-17, Y, 2, ['② 熔化与浇铸', '熔化矿石', '浇成锭和部件', '金浇在部件上→铸模'], null, 'blue');

    // ---- ③ the smeltery: 3 x 3 x 3 inside, glass in front, a drain each side with a faucet - table east, basin
    // west - and a tank of lava at the back ----
    const sx0 = -2,
      sx1 = 2,
      sz0 = -22,
      sz1 = -18;
    fill(sx0 - 1, G, sz0 - 1, sx1 + 4, G, sz1 + 5, 'polished_blackstone');
    fill(sx0, Y, sz0, sx1, Y, sz1, 'seared_bricks');
    for (let y = Y + 1; y <= Y + 3; y++) for (let x = sx0; x <= sx1; x++) for (let z = sz0; z <= sz1; z++) {
      const edge = x === sx0 || x === sx1 || z === sz0 || z === sz1;
      if (!edge) continue;
      set(x, y, z, z === sz1 && x > sx0 && x < sx1 ? 'seared_glass' : 'seared_bricks');
    }
    set(0, Y + 1, sz1, 'smeltery_controller', {
      facing: 'south',
      active: 'false',
      in_structure: 'false'
    });
    set(sx1, Y + 1, -20, 'seared_drain', {
      facing: 'east',
      in_structure: 'false'
    });
    set(sx1 + 1, Y + 1, -20, 'seared_faucet', {
      facing: 'east'
    });
    set(sx1 + 1, Y, -20, 'seared_table', {
      facing: 'east'
    });
    set(sx0, Y + 1, -20, 'seared_drain', {
      facing: 'west',
      in_structure: 'false'
    });
    set(sx0 - 1, Y + 1, -20, 'seared_faucet', {
      facing: 'west'
    });
    set(sx0 - 1, Y, -20, 'seared_basin', {
      facing: 'west'
    });
    set(0, Y + 1, sz0, 'seared_fuel_tank');
    {
      const t = tcBE(0, Y + 1, sz0, 'tank');
      t.tank = {
        f: 'lava',
        a: 4000
      };
    }
    set(0, Y + 2, sz0, 'seared_fuel_tank');
    {
      const t = tcBE(0, Y + 2, sz0, 'tank');
      t.tank = {
        f: 'lava',
        a: 4000
      };
    }
    chest(-4, Y, -15, [item('raw_iron', 64), item('raw_gold', 64), item('raw_copper', 64), item('raw_cobalt', 64), item('ancient_debris', 16), item('quartz', 64), item('amethyst_shard', 64), item('obsidian', 32), item('sky_slime_ball', 32), item('slime_ball', 32), item('seared_brick', 32), item('lava_bucket'), item('lava_bucket'), item('bucket', 4)]);
    chest(4, Y, -15, [item('ingot_cast'), item('nugget_cast'), item('gem_cast'), item('pick_head_cast'), item('small_axe_head_cast'), item('small_blade_cast'), item('tool_binding_cast'), item('tool_handle_cast'), item('hammer_head_cast'), item('broad_blade_cast'), item('broad_axe_head_cast'), item('large_plate_cast'), item('tough_handle_cast'), item('tough_binding_cast'), item('adze_head_cast'), item('bow_limb_cast'), item('bow_grip_cast'), item('repair_kit_cast'), item('helmet_plating_cast'), item('chestplate_plating_cast'), item('leggings_plating_cast'), item('boots_plating_cast'), item('maille_cast')]);
    sign(-2, Y, -16, ['冶炼炉控制器', '右键看炉内', '矿石放进炉里'], null);
    sign(2, Y, -16, ['两侧排液孔', '浇注口 → 东边', '浇铸台 西边浇铸盆'], null);
    sign(-4, Y, -13, ['矿石 / 合金料', '钴 远古残骸', '石英 紫水晶'], null);
    sign(4, Y, -13, ['全套金铸模', '工具部件', '和镶板'], null);
    sign(-1, Y, -12, ['③ 冶炼炉', '后面储罐是岩浆', '（燃料）', '炉里自动合金'], null, 'blue');
    sign(1, Y, -12, ['合金举例', '铜+金→玫瑰金', '钴+残骸→钴锰', '铜+紫水晶→紫铜'], null, 'green');

    // ---- ④ modifiers: the tinker's anvil, a tinker station, the modifier worktable; materials, metal parts, tools ----
    fill(11, G, -6, 23, G, 3, 'stone_bricks');
    set(14, Y, -2, 'tinkers_anvil__manyullyn_block', {
      facing: 'south'
    });
    set(16, Y, -2, 'tinker_station__spruce_planks', {
      facing: 'south'
    });
    set(18, Y, -2, 'modifier_worktable', {
      facing: 'south'
    });
    set(20, Y, -2, 'part_builder__spruce_planks', {
      facing: 'south'
    });
    chest(14, Y, -4, [item('redstone', 64), item('redstone_block', 16), item('lapis_lazuli', 64), item('lapis_block', 16), item('quartz', 64), item('quartz_block', 16), item('diamond', 16), item('emerald', 16), item('netherite_ingot', 4), item('gold_ingot', 32), item('glowstone_dust', 32), item('iron_reinforcement', 16), item('obsidian_reinforcement', 8), item('silky_cloth', 8), item('ender_pearl', 16), item('slime_ball', 32), item('sky_slime_ball', 32), item('earth_slime_crystal', 16), item('sky_slime_crystal', 16), item('blaze_powder', 16), item('obsidian', 16), item('feather', 16), item('rabbit_foot', 8), item('string', 32)]);
    chest(16, Y, -4, [part('pick_head', 'cobalt', 2), part('hammer_head', 'cobalt'), part('tool_binding', 'manyullyn', 2), part('tool_handle', 'hepatizon', 2), part('tough_handle', 'hepatizon', 2), part('tough_binding', 'manyullyn', 2), part('large_plate', 'cobalt', 2), part('broad_blade', 'manyullyn'), part('broad_axe_head', 'hepatizon'), part('small_blade', 'cobalt'), part('small_axe_head', 'rose_gold'), part('adze_head', 'slimesteel'), part('bow_limb', 'slimewood', 2), part('bow_grip', 'cobalt'), part('bowstring', 'string')]);
    chest(18, Y, -4, [tool('pickaxe', ['cobalt', 'hepatizon', 'manyullyn']), tool('sword', ['manyullyn', 'hepatizon', 'cobalt']), tool('hand_axe', ['hepatizon', 'cobalt', 'manyullyn']), tool('mattock', ['rose_gold', 'cobalt', 'slimesteel']), tool('dagger', ['amethyst_bronze', 'cobalt']), tool('kama', ['slimesteel', 'cobalt', 'manyullyn'])]);
    sign(14, Y, 0, ['工匠砧', '工具放中间', '周围放强化材料'], null);
    sign(16, Y, 0, ['工匠站', '组装 / 修理'], null);
    sign(18, Y, 0, ['强化工作台', '拆强化', '重新排序'], null);
    sign(20, Y, 0, ['部件加工台', '回收工具'], null);
    sign(17, Y, 2, ['④ 强化', '红石→急迫', '石英→锋利', '钻石 绿宝石…'], null, 'blue');

    // ---- ⑤ the test ground: a wall of stone with ores (hammers, vein hammer), a pit of dirt and gravel (excavator),
    // trees (broad axe) ----
    fill(10, G, 9, 24, G, 24, 'grass_block');
    fill(13, Y, 13, 23, Y + 4, 15, 'stone');
    const ores = ['coal_ore', 'iron_ore', 'copper_ore', 'gold_ore', 'cobalt_ore', 'diamond_ore', 'redstone_ore', 'lapis_ore'];
    let k = 0;
    for (let x = 13; x <= 23; x++) for (let y = Y; y <= Y + 4; y++) for (let z = 13; z <= 15; z++) {
      k = k * 1103515245 + 12345 + x * 7 + y * 13 + z * 31 >>> 0;
      if (k % 7 === 0) set(x, y, z, ores[(k >>> 8) % ores.length]);
    }
    // (a vein for the vein hammer: iron through the middle)
    fill(16, Y + 1, 14, 20, Y + 2, 14, 'iron_ore');
    fill(11, G - 2, 18, 15, G, 22, 'gravel');
    fill(11, G - 2, 18, 13, G, 22, 'dirt');
    for (const [tx, tz] of [[19, 21], [22, 18], [22, 23]]) {
      fill(tx, Y, tz, tx, Y + 5, tz, 'oak_log', {
        axis: 'y'
      });
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = 3; dy <= 6; dy++) {
        if (Math.abs(dx) + Math.abs(dz) > (dy >= 6 ? 1 : 3) || dx === 0 && dz === 0 && dy <= 5) continue;
        if (Math.abs(tx + dx) <= R && Math.abs(tz + dz) <= R) set(tx + dx, Y + dy, tz + dz, 'oak_leaves');
      }
    }
    chest(11, Y, 10, [tool('sledge_hammer', ['cobalt', 'manyullyn', 'hepatizon']), tool('vein_hammer', ['manyullyn', 'cobalt', 'hepatizon']), tool('excavator', ['slimesteel', 'hepatizon', 'cobalt']), tool('broad_axe', ['hepatizon', 'manyullyn', 'cobalt']), tool('scythe', ['queens_slime', 'hepatizon', 'manyullyn']), tool('pickadze', ['rose_gold', 'cobalt']), tool('pickaxe', ['iron', 'wood', 'wood'])]);
    sign(11, Y, 11, ['试用工具箱', '大锤 矿脉锤', '挖掘铲 宽斧'], null);
    sign(15, Y, 17, ['大锤：一次挖', '3×3', '矿脉锤：整条矿'], null);
    sign(12, Y, 17, ['挖掘铲', '挖泥土 / 沙砾', '一次 3×3'], null);
    sign(18, Y, 17, ['宽斧：一下', '砍倒整棵树'], null);
    sign(11, Y, 8, ['⑤ 试挖区', '用大工具试试', '/demo reset', '可以全部恢复'], null, 'blue');

    // ---- ⑥ the slime island: slime dirt and grass, a greenheart and a skyroot tree, vines, a pad of congealed
    // slime to bounce on ----
    const ix = -18,
      iz = -18;
    for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) {
      const d = Math.hypot(dx, dz);
      if (d > 6.2) continue;
      const h = d < 3 ? 3 : d < 5 ? 2 : 1;
      for (let y = 0; y < h; y++) set(ix + dx, Y + y, iz + dz, y === h - 1 ? 'earth_earth_slime_grass' : 'earth_slime_dirt', {
        snowy: 'false'
      });
    }
    const top = Y + 3;
    fill(ix - 3, top - 1, iz - 2, ix - 3, top + 4, iz - 2, 'greenheart_log', {
      axis: 'y'
    });
    fill(ix + 3, top - 1, iz + 2, ix + 3, top + 5, iz + 2, 'skyroot_log', {
      axis: 'y'
    });
    // (a round crown: wide below, narrowing to a cross on top)
    const R2 = [5, 5, 2, 1];
    const blob = (cx, cy, cz, key) => {
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
        if (dx * dx + dz * dz > R2[dy + 1]) continue;
        if (W.getBlock(cx + dx, cy + dy, cz + dz) === 0) set(cx + dx, cy + dy, cz + dz, key);
      }
    };
    blob(ix - 3, top + 4, iz - 2, 'earth_slime_leaves');
    blob(ix + 3, top + 5, iz + 2, 'sky_slime_leaves');
    for (const [vx, vz] of [[ix + 5, iz + 2], [ix + 1, iz + 2]]) for (let y = top + 3; y >= top + 2; y--) if (W.getBlock(vx, y, vz) === 0 && W.getBlock(vx, y + 1, vz) !== 0) set(vx, y, vz, 'sky_slime_vine');else if (W.getBlock(vx, y, vz) === 0 && W.getBlock(vx, y + 1, vz) === idOf('sky_slime_vine')) set(vx, y, vz, 'sky_slime_vine');
    for (const [fx, fz, f] of [[ix, iz + 2, 'earth_slime_fern'], [ix - 1, iz + 3, 'earth_slime_tall_grass'], [ix + 3, iz - 2, 'earth_slime_fern'], [ix - 4, iz, 'earth_slime_tall_grass']]) {
      let y = top + 1;
      while (y > Y && W.getBlock(fx, y - 1, fz) === 0) y--;
      if (W.getBlock(fx, y, fz) === 0) set(fx, y, fz, f);
    }
    fill(ix + 7, Y, iz + 3, ix + 9, Y, iz + 5, 'earth_congealed_slime');
    fill(ix + 7, Y, iz - 2, ix + 9, Y, iz, 'sky_congealed_slime');
    chest(ix + 8, Y, iz + 8, [item('shears'), tool('kama', ['slimesteel', 'cobalt', 'manyullyn']), item('earth_slime_sapling', 4), item('sky_slime_sapling', 4), item('slime_ball', 16)]);
    sign(ix + 8, Y, iz + 7, ['剪刀 镰刀', '史莱姆树苗'], null);
    sign(ix + 6, Y, iz + 9, ['⑥ 史莱姆岛', '史莱姆树叶掉', '树苗和史莱姆球', '跳上凝胶块会弹'], null, 'blue');

    // ---- ⑦ on show: a wall of item frames with finished tools, armour stands in plate, slime and travelers' gear ----
    fill(10, G, -26, 24, G, -12, 'polished_andesite');
    fill(11, Y, -25, 23, Y + 3, -25, 'seared_bricks');
    const show = [tool('cleaver', ['manyullyn', 'hepatizon', 'hepatizon', 'cobalt']), tool('broad_axe', ['hepatizon', 'manyullyn', 'cobalt']), tool('scythe', ['queens_slime', 'hepatizon', 'manyullyn']), tool('sledge_hammer', ['cobalt', 'manyullyn', 'hepatizon']), tool('excavator', ['slimesteel', 'hepatizon', 'cobalt']), tool('vein_hammer', ['manyullyn', 'cobalt']), tool('sword', ['cobalt', 'hepatizon', 'manyullyn']), tool('dagger', ['amethyst_bronze', 'cobalt']), tool('pickaxe', ['rose_gold', 'slimewood', 'cobalt']), tool('longbow', ['slimewood', 'cobalt', 'string']), tool('crossbow', ['cobalt', 'hepatizon', 'string']), tool('javelin', ['cobalt', 'hepatizon']), tool('throwing_axe', ['manyullyn', 'cobalt']), tool('battlesign', ['ancient', 'cobalt']), tool('war_pick', ['cobalt', 'slimewood', 'string']), tool('swasher', ['necrotic_bone', 'iron', 'cobalt']), tool('melting_pan', ['cobalt', 'slimesteel']), tool('earth_staff', []), tool('sky_staff', []), tool('ender_staff', []), tool('flint_and_brick', []), tool('mattock', ['rose_gold', 'cobalt']), tool('kama', ['slimesteel', 'cobalt']), tool('hand_axe', ['hepatizon', 'cobalt'])].filter(Boolean);
    show.forEach((st, i) => {
      const fx = 11 + i % 12 + (i % 12 >= 6 ? 1 : 0),
        fy = Y + 2 - Math.floor(i / 12);
      if (fx > 23 || typeof ItemFrame !== 'function') return;
      const f = new ItemFrame(g, fx, fy, -24, 5);
      f.item = st;
      g.entities.push(f);
    });
    const stand = (x, z, gear) => {
      if (typeof ArmorStand !== 'function') return;
      const s = new ArmorStand(g, x + 0.5, Y, z + 0.5);
      s.arms = true;
      s.yaw = Math.PI;
      s.gear = [gear.boots || null, gear.legs || null, gear.chest || null, gear.head || null, gear.hand || null, null];
      g.entities.push(s);
    };
    stand(12, -18, {
      head: tool('plate_helmet', ['cobalt', 'iron']),
      chest: tool('plate_chestplate', ['cobalt', 'iron']),
      legs: tool('plate_leggings', ['cobalt', 'iron']),
      boots: tool('plate_boots', ['cobalt', 'iron']),
      hand: tool('cleaver', ['manyullyn'])
    });
    stand(15, -18, {
      head: tool('plate_helmet', ['manyullyn', 'cobalt']),
      chest: tool('plate_chestplate', ['hepatizon', 'cobalt']),
      legs: tool('plate_leggings', ['manyullyn', 'cobalt']),
      boots: tool('plate_boots', ['hepatizon', 'cobalt']),
      hand: tool('sword', ['manyullyn'])
    });
    stand(18, -18, {
      head: tool('slime_helmet', ['bone', 'earthslime']),
      chest: item('elytra'),
      legs: tool('slime_leggings', ['leather', 'skyslime']),
      boots: tool('slime_boots', ['leather', 'earthslime']),
      hand: tool('sky_staff', [])
    });
    stand(21, -18, {
      head: tool('travelers_helmet', ['copper', 'leather']),
      chest: tool('travelers_chestplate', ['copper', 'leather']),
      legs: tool('travelers_leggings', ['copper', 'leather']),
      boots: tool('travelers_boots', ['copper', 'leather']),
      hand: tool('longbow', ['slimewood'])
    });
    chest(23, Y, -14, [tool('plate_shield', ['wood', 'cobalt']), tool('travelers_shield', ['copper', 'leather']), tool('slime_wings', ['skyslime']), tool('arrow', ['flint', 'wood', 'feather']), tool('shuriken', ['flint'])]);
    sign(12, Y, -16, ['镶板盔甲', '钴 + 链甲'], null);
    sign(15, Y, -16, ['镶板盔甲', '钴锰 / 黑铜'], null);
    sign(18, Y, -16, ['史莱姆套装', '浇铸做成', '史莱姆头盔'], null);
    sign(21, Y, -16, ['旅行者套装', '铜 + 皮革'], null);
    sign(17, Y, -13, ['⑦ 成品展示', '墙上：各种工具', '盔甲架：三套盔甲', '箱子：盾牌 箭矢'], null, 'blue');

    // ---- around: lamps along the paths ----
    for (const [lx, lz] of [[-3, 15], [3, 15], [-3, 5], [3, 5], [-3, -5], [3, -5], [-8, 6], [8, 6], [-8, -9], [8, -9]]) {
      set(lx, Y, lz, 'stone_brick_wall');
      set(lx, Y + 1, lz, 'lantern', {
        hanging: 'false'
      });
    }

    // the game's time and weather for filming: noon, clear, no mobs
    g.gameRules = Object.assign({}, g.gameRules, {
      advance_time: false,
      advance_weather: false,
      spawn_mobs: false,
      spawn_monsters: false,
      keep_inventory: true
    });
    if (g.worldMeta) g.worldMeta.gameRules = g.gameRules;
    g.worldTime = 6000;
    g.weather = 0;
    g.rainTarget = 0;
    // (no beginners' tutorial popping up over the recording)
    g.tutorial = -1;
    if (g.worldMeta) g.worldMeta.tutorial = -1;
    if (missing.size) console.warn('[tcdemo] not found:', [...missing].join(', '));
    return [...missing];
  }
  function toStart(g) {
    const p = g.player;
    p.pos = [...START];
    p.prev = [...START];
    p.vel = [0, 0, 0];
    p.yaw = 0;
    p.pitch = 0.1;
    p.fallDist = 0;
  }
  function resetPlayer(g) {
    const p = g.player;
    for (let i = 0; i < p.inv.slots.length; i++) p.inv.slots[i] = null;
    p.health = p.maxHealth || 20;
    p.food = 20;
    p.saturation = 5;
    p.fire = 0;
    if (p.effects && p.effects.clear) p.effects.clear();
    toStart(g);
  }
  self.TCDemo = {
    build,
    clear,
    toStart,
    R
  };

  // ---- built each time the world is entered (once its area is loaded): the world's meta object is new for each
  // entry, so the game remembers which one it built for ----
  const loaded = g => {
    const w = g.world;
    for (let x = -R; x <= R; x += 9) for (let z = -R; z <= R; z += 9) if (!w.isLoaded(x, z)) return false;
    return w.isLoaded(R, R);
  };
  const tk = Game.prototype.tick;
  Game.prototype.tick = function () {
    const r = tk.apply(this, arguments);
    if (window.__OFFLINE_MODS) return r; // 离线包：不自动建造教程地图
    if (this.state === 'play' && !this.net && this.worldMeta && this.dim === 'overworld' && this.tcdemoFor !== this.worldMeta && loaded(this)) {
      this.tcdemoFor = this.worldMeta;
      this.worldMeta.tcdemoBuilt = true;
      build(this);
      resetPlayer(this);
      this.ui.message('匠魂教程地图已就绪：沿着 ①→⑦ 走一遍。输入 /demo reset 可以把整张地图重置。', '#FFFF55');
    }
    return r;
  };

  // ---- /demo ----
  if (typeof CMD_RUN !== 'undefined') {
    CMD_RUN.demo = function (ctx, args) {
      const a = String((Array.isArray(args) ? args[0] : args) || '').trim();
      if (this.net) {
        this.ui.message('联机里不能用', '#FF5555');
        return;
      }
      if (this.dim !== 'overworld') {
        this.ui.message('先回到主世界再用 /demo', '#FF5555');
        return;
      }
      if (a === 'reset') {
        const miss = build(this);
        resetPlayer(this);
        this.ui.message('教程地图已重置：方块、箱子、告示牌、展示框、盔甲架和你的物品栏都回到了初始状态。', '#55FF55');
        if (miss.length) this.ui.message('（缺少：' + miss.join('、') + '）', '#AAAAAA');
      } else if (a === 'tp' || a === 'start') {
        toStart(this);
        this.ui.message('已回到起点', '#55FF55');
      } else this.ui.message('/demo reset 重置整张教程地图（含箱子和物品栏）；/demo tp 回到起点', '#FFFF55');
    };
    if (typeof CMDS_LOCAL !== 'undefined') CMDS_LOCAL.push(['demo', '/demo <reset|tp>', '[匠魂教程地图] 重置地图 / 回到起点', [['reset', 'tp']]]);
    (self.CMD_FREE || (self.CMD_FREE = new Set())).add('demo');
  }
})();

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/tcdemo/code.js"]=document.currentScript.textContent;}catch(e){}
;
'use strict';

// 农夫乐事教程地图 (tutorial map: the 模组 screen's 教程地图 on 农夫乐事's card; first made for the recording build #V2): a superflat world with 农夫乐事's play laid out along a route, ① to ⑥ -
// the kitchen (a stew already cooking in the pot on a lit stove, meat roasting on another, the skillet, the cutting
// board with cabbages on it), the farm (cabbages, onions, tomatoes up their ropes, a rice paddy, rich soil with
// mushroom colonies, compost), the wild crops each on its own ground, the feasts and pies on their tables, the cabinets
// / crates / tatami / baskets / rope fence / safety net, and a wall of finished dishes - each with signs and full chests.
// Built each time the world is entered (the user 11-13: a fresh map every time, whatever was done to it before); /demo reset builds it all again (every block, chest, sign, frame, the
// dropped items and the player's inventory), /demo tp goes back to the start. Our own code; the map laid out by hand.
(function () {
  if (window.__OFFLINE_MODS) return; // 离线包：停用教程地图玩法（不再自动建图/传送）
  if (typeof Game !== 'function' || !self.FD) return;
  const FD = self.FD;
  // the area (x, z from -R to R), the ground (grass at y 60 in a superflat world), what is built goes from y 61
  const R = 27,
    G = 60,
    TOP = 82,
    BOTTOM = 48;
  const START = [0.5, 61, 23.5];

  // ---- blocks ----
  const idOf = k => BID[k] !== undefined ? BID[k] : -1;
  function metaOf(id, props) {
    const st = BLOCKS[id] && BLOCKS[id].states;
    if (!st || !props) return 0;
    const i = st.findIndex(s => Object.keys(props).every(k => !(k in s) || String(s[k]) === String(props[k])));
    return i < 0 ? 0 : i;
  }
  let W = null,
    g0 = null;
  const missing = new Set();
  function set(x, y, z, key, props) {
    const id = key === 'air' ? 0 : idOf(key);
    if (id < 0) {
      missing.add(key);
      return;
    }
    const m = id ? metaOf(id, props) : 0;
    if (W.getBlock(x, y, z) === id && W.getMeta(x, y, z) === m) return;
    W.setBlock(x, y, z, id, m);
  }
  function fill(x0, y0, z0, x1, y1, z1, key, props) {
    for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let z = Math.min(z0, z1); z <= Math.max(z0, z1); z++) set(x, y, z, key, props);
  }
  // ---- stacks ----
  const item = (k, n = 1) => ITEM_KEY[k] !== undefined ? {
    id: ITEM_KEY[k],
    count: n,
    dmg: 0
  } : (missing.add(k), null);
  function chest(x, y, z, stacks, facing = 'south') {
    set(x, y, z, 'chest', {
      facing
    });
    const be = g0.getBlockEntity(x, y, z, 'chest');
    be.slots = new Array(27).fill(null);
    delete be.loot;
    stacks.filter(Boolean).slice(0, 27).forEach((s, i) => {
      be.slots[i] = s;
    });
    g0.markBlockEntity && g0.markBlockEntity(be);
  }
  // a standing sign facing the start (south), or a wall sign; up to 4 lines a side, the back the same
  function sign(x, y, z, lines, wall, color) {
    if (wall) set(x, y, z, 'oak_wall_sign', {
      facing: wall
    });else set(x, y, z, 'oak_sign', {
      rotation: '0'
    });
    const t = g0.signAt(x, y, z),
      L = [0, 1, 2, 3].map(i => lines[i] || '');
    t.f.l = L.slice();
    t.f.c = color || 'black';
    t.f.g = false;
    t.b.l = L.slice();
    t.b.c = color || 'black';
    t.b.g = false;
  }
  const be = (x, y, z, kind) => {
    const b = FD.beAt(g0, x, y, z, kind);
    return b;
  };

  // ---- clearing the area: the ground back to grass over dirt over stone, air above, nothing left on it ----
  const inArea = (x, y, z) => x >= -R && x <= R && z >= -R && z <= R && y >= BOTTOM && y <= TOP;
  function clear(g) {
    for (let x = -R; x <= R; x++) for (let z = -R; z <= R; z++) {
      for (let y = BOTTOM; y <= TOP; y++) set(x, y, z, y > G ? 'air' : y === G ? 'grass_block' : y >= G - 3 ? 'dirt' : 'stone');
    }
    for (const [k, b] of [...g.blockEntities]) if (b.pos && inArea(b.pos[0], b.pos[1], b.pos[2])) g.blockEntities.delete(k);
    if (g.signs) for (const k of [...g.signs.keys()]) {
      const [x, y, z] = k.split(',').map(Number);
      if (inArea(x, y, z)) g.signs.delete(k);
    }
    const p = g.player;
    g.entities = g.entities.filter(e => e === p || !inArea(Math.floor(e.pos[0]), Math.floor(e.pos[1]), Math.floor(e.pos[2])));
  }

  // the dishes (as the mod's creative tab has them): finished meals, sweets and drinks, ingredients
  const MEALS = ['fried_egg', 'cooked_rice', 'bone_broth', 'beef_stew', 'chicken_soup', 'vegetable_soup', 'fish_stew', 'fried_rice', 'pumpkin_soup', 'baked_cod_stew', 'noodle_soup', 'onion_soup', 'bacon_and_eggs', 'pasta_with_meatballs', 'pasta_with_mutton_chop', 'mushroom_rice', 'roasted_mutton_chops', 'vegetable_noodles', 'steak_and_potatoes', 'ratatouille', 'squid_ink_pasta', 'grilled_salmon', 'roast_chicken', 'stuffed_pumpkin', 'honey_glazed_ham', 'shepherds_pie', 'gleaming_salad', 'fruit_salad', 'mixed_salad', 'nether_salad', 'barbecue_stick', 'egg_sandwich', 'chicken_sandwich', 'hamburger', 'bacon_sandwich', 'mutton_wrap', 'dumplings', 'stuffed_potato', 'cabbage_rolls', 'salmon_roll', 'cod_roll', 'kelp_roll', 'kelp_roll_slice', 'dog_food', 'horse_feed'];
  const SWEETS = ['milk_bottle', 'hot_cocoa', 'apple_cider', 'melon_juice', 'apple_pie_slice', 'sweet_berry_cheesecake_slice', 'chocolate_pie_slice', 'pumpkin_pie_slice', 'cake_slice', 'sweet_berry_cookie', 'honey_cookie', 'melon_popsicle', 'glow_berry_custard', 'apple_pie', 'sweet_berry_cheesecake', 'chocolate_pie'];
  const INGREDIENTS = ['cabbage', 'tomato', 'onion', 'rice', 'rice_panicle', 'tomato_sauce', 'wheat_dough', 'raw_pasta', 'pumpkin_slice', 'cabbage_leaf', 'minced_beef', 'beef_patty', 'chicken_cuts', 'cooked_chicken_cuts', 'fd_bacon', 'cooked_bacon', 'cod_slice', 'cooked_cod_slice', 'salmon_slice', 'cooked_salmon_slice', 'mutton_chops', 'cooked_mutton_chops', 'ham', 'smoked_ham', 'pie_crust'];

  // ---- the map ----
  function build(g) {
    g0 = g;
    W = g.world;
    missing.clear();
    clear(g);
    const Y = G + 1;
    // paths: smooth stone from the start north, and across
    fill(-1, G, -12, 1, G, 25, 'smooth_stone');
    fill(-24, G, 6, 24, G, 7, 'smooth_stone');
    fill(-24, G, -10, 24, G, -9, 'smooth_stone');

    // ---- the start ----
    fill(-5, G, 19, 5, G, 26, 'polished_andesite');
    sign(-2, Y, 21, ['农夫乐事', '教程地图', '沿路线体验', '①→⑥'], null, 'blue');
    sign(2, Y, 21, ['/demo reset', '整张地图重置', '/demo tp', '回到起点'], null, 'red');
    chest(0, Y, 20, [item('flint_knife'), item('iron_knife'), item('golden_knife'), item('diamond_knife'), item('netherite_knife'), item('skillet'), item('bowl', 32), item('glass_bottle', 16), item('bread', 16)]);
    sign(1, Y, 20, ['五种刀', '平底锅', '碗和玻璃瓶'], null);

    // ---- ① the kitchen: a stew cooking, meat roasting on a stove, the skillet, the cutting board ----
    fill(-23, G, 9, -11, G, 18, 'spruce_planks');
    // the pot on a lit stove, with beef, carrot and potato in it and bowls to serve: 炖牛肉 is cooking
    set(-21, Y, 12, 'stove', {
      facing: 'south',
      lit: 'true'
    });
    set(-21, Y + 1, 12, 'cooking_pot', {
      facing: 'south',
      support: 'none'
    });
    {
      const p = be(-21, Y + 1, 12, 'pot');
      p.slots = [item('beef'), item('carrot'), item('potato'), null, null, null, item('bowl', 8), null];
      p.cook = 0;
    }
    // a stove with meat on top (roasting, as on a campfire)
    set(-18, Y, 12, 'stove', {
      facing: 'south',
      lit: 'true'
    });
    {
      const s = be(-18, Y, 12, 'stove');
      s.slots = [item('beef'), item('chicken'), item('mutton'), item('cod'), item('salmon'), item('porkchop')];
      s.cook = [0, 0, 0, 0, 0, 0];
      s.time = [600, 600, 600, 600, 600, 600];
    }
    // the skillet on a lit stove; the cutting board with cabbages waiting for a knife
    set(-15, Y, 12, 'stove', {
      facing: 'south',
      lit: 'true'
    });
    set(-15, Y + 1, 12, 'skillet', {
      facing: 'south',
      support: 'false'
    });
    {
      const s = be(-15, Y + 1, 12, 'skillet');
      s.skillet = item('skillet');
    }
    set(-13, Y, 12, 'cutting_board', {
      facing: 'south'
    });
    {
      const b = be(-13, Y, 12, 'board');
      b.slots = [item('cabbage', 8)];
      b.carved = false;
    }
    chest(-22, Y, 15, [item('beef', 32), item('chicken', 32), item('porkchop', 32), item('mutton', 32), item('cod', 32), item('salmon', 32), item('rabbit', 16), item('egg', 16), item('ink_sac', 8), item('bone', 16), item('milk_bucket'), item('milk_bucket')]);
    chest(-19, Y, 15, [item('cabbage', 32), item('tomato', 32), item('onion', 32), item('rice', 32), item('potato', 32), item('carrot', 32), item('beetroot', 32), item('pumpkin', 8), item('wheat', 32), item('brown_mushroom', 16), item('red_mushroom', 16), item('kelp', 16), item('baked_potato', 8)]);
    chest(-16, Y, 15, [item('sugar', 32), item('cocoa_beans', 16), item('sweet_berries', 32), item('glow_berries', 16), item('honey_bottle', 8), item('apple', 16), item('melon_slice', 32), item('chorus_fruit', 8), item('bowl', 64), item('glass_bottle', 32), item('water_bucket'), item('water_bucket'), item('stick', 16)]);
    chest(-13, Y, 15, INGREDIENTS.map(k => item(k, 16)));
    sign(-21, Y, 10, ['厨锅', '放在炉灶上', '6 格食材 + 碗', '正在炖牛肉'], null);
    sign(-18, Y, 10, ['炉灶', '右键放食物', '顶上 6 格', '像营火一样烤'], null);
    sign(-15, Y, 10, ['平底锅', '手拿锅对着热源', '按住使用来煎', '潜行才放下'], null);
    sign(-13, Y, 10, ['砧板', '放上食材', '用刀右键切', '切出食材'], null);
    sign(-22, Y, 17, ['肉和鱼'], null);
    sign(-19, Y, 17, ['蔬菜和谷物'], null);
    sign(-16, Y, 17, ['甜的 / 容器'], null);
    sign(-13, Y, 17, ['切好的食材'], null);
    sign(-11, Y, 13, ['① 厨房', '炉灶 厨锅', '平底锅 砧板'], 'east', 'blue');

    // ---- ② the farm: crops on hydrated farmland, tomatoes up their ropes, a rice paddy, rich soil, compost ----
    fill(-23, G, -7, -11, G, 3, 'grass_block');
    // farmland rows x -23..-17 with a water channel at x -20
    for (let z = -6; z <= -1; z++) for (let x = -23; x <= -17; x++) set(x, G, z, x === -20 ? 'water' : 'farmland', {
      moisture: '7'
    });
    const row = (z, key, props) => {
      for (let x = -23; x <= -17; x++) if (x !== -20) set(x, Y, z, key, props);
    };
    row(-6, 'cabbages', {
      age: '7'
    });
    row(-5, 'onions', {
      age: '7'
    });
    row(-4, 'budding_tomatoes', {
      age: '4'
    });
    row(-3, 'cabbages', {
      age: '3'
    });
    row(-2, 'wheat', {
      age: '7'
    });
    row(-1, 'carrots', {
      age: '7'
    });
    // tomatoes on ropes: farmland, the vine, two of it on the rope, the rope, a beam over them
    for (let x = -15; x <= -13; x++) {
      set(x, G, -5, 'farmland', {
        moisture: '7'
      });
      set(x, G, -4, 'water');
      set(x, Y, -5, 'tomatoes', {
        age: '3',
        ropelogged: 'true'
      });
      set(x, Y + 1, -5, 'tomatoes_on_rope', {
        age: '3'
      });
      set(x, Y + 2, -5, 'tomatoes_on_rope', {
        age: '2'
      });
      set(x, Y + 3, -5, 'rope', {
        north: 'false',
        south: 'false',
        east: 'false',
        west: 'false',
        tied_to_bell: 'false'
      });
      set(x, Y + 4, -5, 'spruce_planks');
    }
    set(-16, Y, -5, 'spruce_fence');
    set(-16, Y + 1, -5, 'spruce_fence');
    set(-16, Y + 2, -5, 'spruce_fence');
    set(-16, Y + 3, -5, 'spruce_fence');
    set(-16, Y + 4, -5, 'spruce_planks');
    set(-12, Y, -5, 'spruce_fence');
    set(-12, Y + 1, -5, 'spruce_fence');
    set(-12, Y + 2, -5, 'spruce_fence');
    set(-12, Y + 3, -5, 'spruce_fence');
    set(-12, Y + 4, -5, 'spruce_planks');
    // the rice paddy: dirt under water, ringed by mud bricks; rice grown up to its panicles
    fill(-16, Y, -3, -11, Y, 1, 'mud_bricks');
    for (let x = -15; x <= -12; x++) for (let z = -2; z <= 0; z++) {
      set(x, G, z, 'dirt');
      if ((x + z) % 2 === 0) {
        set(x, Y, z, 'rice', {
          age: '3',
          supporting: 'true'
        });
        set(x, Y + 1, z, 'rice_panicles', {
          age: '3'
        });
      } else set(x, Y, z, 'water');
    }
    // rich soil: mushroom colonies grow on it; compost turns into it
    set(-23, G, 1, 'rich_soil');
    set(-23, Y, 1, 'brown_mushroom_colony', {
      age: '3'
    });
    set(-22, G, 1, 'rich_soil');
    set(-22, Y, 1, 'red_mushroom_colony', {
      age: '3'
    });
    set(-21, G, 1, 'rich_soil');
    set(-21, Y, 1, 'brown_mushroom');
    set(-19, G, 1, 'rich_soil_farmland', {
      moisture: '7'
    });
    set(-19, Y, 1, 'wheat', {
      age: '4'
    });
    set(-18, G, 1, 'water');
    set(-17, Y, 1, 'organic_compost', {
      composting: '5'
    });
    set(-16, Y, 1, 'organic_compost', {
      composting: '0'
    });
    chest(-23, Y, 3, [item('cabbage_seeds', 32), item('tomato_seeds', 32), item('onion', 32), item('rice', 32), item('wheat_seeds', 32), item('carrot', 16), item('potato', 16), item('bone_meal', 64), item('iron_hoe'), item('water_bucket'), item('rope', 32), item('organic_compost', 8), item('rich_soil', 16), item('straw', 16), item('tree_bark', 16)], 'south');
    sign(-21, Y, 3, ['卷心菜 洋葱', '番茄 稻米', '种在耕地上', '骨粉催熟'], null);
    sign(-14, Y, 2, ['番茄长成藤', '往上爬绳子', '稻米种在水里', '长出稻穗'], null);
    sign(-18, Y, 3, ['沃土：作物长得快', '蘑菇长成群落', '堆肥慢慢', '变成沃土'], null);
    sign(-11, Y, -2, ['② 田地', '作物 番茄藤', '稻田 沃土'], 'east', 'blue');

    // ---- ③ the wild crops, each on its own ground ----
    const patch = (x0, z0, ground, plant, props) => {
      fill(x0, G, z0, x0 + 2, G, z0 + 2, ground);
      for (let x = x0; x <= x0 + 2; x++) for (let z = z0; z <= z0 + 2; z++) if ((x + z) % 2 === 0) set(x, Y, z, plant, props);
    };
    patch(-9, -24, 'sand', 'wild_cabbages');
    patch(-5, -24, 'sand', 'wild_beetroots');
    patch(-1, -24, 'grass_block', 'wild_onions');
    patch(3, -24, 'grass_block', 'wild_carrots');
    patch(7, -24, 'podzol', 'wild_potatoes');
    patch(-9, -19, 'red_sand', 'wild_tomatoes');
    patch(-5, -19, 'sand', 'sandy_shrub');
    // wild rice: two blocks tall, standing in water over dirt, in a little pond
    fill(-1, Y, -20, 3, Y, -16, 'mud_bricks');
    for (let x = 0; x <= 2; x++) for (let z = -19; z <= -17; z++) {
      set(x, G, z, 'dirt');
      if ((x + z) % 2 === 0) {
        set(x, Y, z, 'wild_rice', {
          half: 'lower'
        });
        set(x, Y + 1, z, 'wild_rice', {
          half: 'upper'
        });
      } else set(x, Y, z, 'water');
    }
    // tall grass to cut with a knife for straw
    fill(5, G, -19, 8, G, -16, 'grass_block');
    for (let x = 5; x <= 8; x++) for (let z = -19; z <= -16; z++) set(x, Y, z, (x + z) % 3 ? 'short_grass' : 'tall_grass', {
      half: 'lower'
    });
    for (let x = 5; x <= 8; x++) for (let z = -19; z <= -16; z++) if (!((x + z) % 3)) set(x, Y + 1, z, 'tall_grass', {
      half: 'upper'
    });
    sign(-8, Y, -21, ['野卷心菜'], null);
    sign(-4, Y, -21, ['野甜菜'], null);
    sign(0, Y, -21, ['野洋葱'], null);
    sign(4, Y, -21, ['野胡萝卜'], null);
    sign(8, Y, -21, ['野马铃薯'], null);
    sign(-8, Y, -16, ['野番茄'], null);
    sign(-4, Y, -16, ['沙生灌木'], null);
    sign(1, Y, -15, ['野生稻'], null);
    sign(6, Y, -15, ['用刀割草', '得到稻草'], null);
    sign(-1, Y, -13, ['③ 野生作物', '在各自的群系', '里自然生成', '挖掉得到作物'], null, 'blue');

    // ---- ④ the feasts and pies, on their tables ----
    fill(11, G, -7, 23, G, 3, 'oak_planks');
    const FEASTS = [['roast_chicken_block', 4], ['stuffed_pumpkin_block', 4], ['honey_glazed_ham_block', 4], ['shepherds_pie_block', 4], ['gleaming_salad_block', 4], ['rice_roll_medley_block', 8]];
    FEASTS.forEach(([k, n], i) => {
      const x = 12 + i * 2;
      set(x, Y, -4, 'stripped_oak_log', {
        axis: 'x'
      });
      set(x, Y + 1, -4, k, {
        facing: 'south',
        servings: String(n)
      });
    });
    ['apple_pie', 'sweet_berry_cheesecake', 'chocolate_pie', 'fd_pumpkin_pie'].forEach((k, i) => {
      const x = 13 + i * 2;
      set(x, Y, 0, 'stripped_oak_log', {
        axis: 'x'
      });
      set(x, Y + 1, 0, k, {
        facing: 'south',
        bites: '0'
      });
    });
    chest(22, Y, 2, [item('bowl', 64), item('bowl', 64), item('bone', 8), item('iron_knife'), item('flint_knife')]);
    sign(17, Y, -2, ['盛宴：拿碗', '右键盛一份', '盛完剩下', '空盘子'], null);
    sign(15, Y, 2, ['派：右键吃一口', '用刀右键', '切成切片'], null);
    sign(11, Y, -6, ['④ 盛宴与派', '烤鸡 酿南瓜', '蜜汁火腿 牧羊人派', '金光沙拉 饭卷'], 'west', 'blue');

    // ---- ⑤ cabinets, crates, tatami, baskets, the rope fence, the safety net ----
    fill(11, G, 9, 23, G, 18, 'stone_bricks');
    ['oak', 'spruce', 'birch', 'jungle', 'acacia', 'dark_oak', 'mangrove', 'cherry', 'bamboo', 'crimson', 'warped'].forEach((w, i) => set(12 + i, Y, 10, w + '_cabinet', {
      facing: 'south',
      open: 'false'
    }));
    ['carrot_crate', 'potato_crate', 'beetroot_crate', 'cabbage_crate', 'tomato_crate', 'onion_crate', 'rice_bale', 'rice_bag', 'straw_bale'].forEach((k, i) => set(12 + i, Y, 13, k, k === 'rice_bale' || k === 'straw_bale' ? {
      axis: 'y'
    } : {
      facing: 'up'
    }));
    set(12, Y, 15, 'tatami', {
      facing: 'east'
    });
    set(13, Y, 15, 'tatami', {
      facing: 'west'
    });
    set(15, Y, 15, 'full_tatami_mat', {
      facing: 'east',
      part: 'foot'
    });
    set(16, Y, 15, 'full_tatami_mat', {
      facing: 'east',
      part: 'head'
    });
    set(18, Y, 15, 'half_tatami_mat');
    set(19, Y, 15, 'canvas_rug');
    set(12, Y, 17, 'wooden_basket', {
      facing: 'up'
    });
    set(14, Y, 17, 'bamboo_basket', {
      facing: 'up'
    });
    for (let x = 16; x <= 20; x++) set(x, Y, 18, x === 18 ? 'rope_fence_gate' : 'rope_fence', {
      facing: 'south'
    });
    // the safety net: a tower to jump from, the net below
    fill(22, Y, 15, 22, Y + 5, 15, 'oak_planks');
    for (let y = Y; y <= Y + 5; y++) set(22, y, 16, 'ladder', {
      facing: 'south'
    });
    set(23, Y, 15, 'safety_net');
    set(23, Y, 16, 'safety_net');
    set(23, Y, 17, 'safety_net');
    chest(20, Y, 12, [item('wooden_basket', 4), item('bamboo_basket', 4), item('oak_cabinet', 4), item('canvas', 16), item('straw', 32), item('rope', 32), item('safety_net', 8), item('tatami', 8), item('full_tatami_mat', 8), item('canvas_rug', 8), item('canvas_sign', 8), item('red_canvas_sign', 4), item('blue_canvas_sign', 4), item('hanging_canvas_sign', 4)]);
    sign(17, Y, 11, ['橱柜：右键打开', '能放 18 格'], null);
    sign(15, Y, 14, ['作物箱 / 稻米捆', '摔下来伤害小'], null);
    sign(13, Y, 18, ['篮子：开口吸进', '掉在前面的物品'], null);
    sign(21, Y, 17, ['爬上去跳到', '安全网上', '不会摔伤'], null);
    sign(11, Y, 14, ['⑤ 储物与装饰', '橱柜 作物箱', '榻榻米 篮子', '绳栅栏 安全网'], 'west', 'blue');

    // ---- ⑥ the finished dishes: a wall of frames, and every food in chests ----
    fill(10, G, -24, 24, G, -14, 'bricks');
    fill(10, Y, -25, 24, Y + 3, -25, 'spruce_planks');
    const show = MEALS.slice(0, 36).map(k => item(k));
    show.forEach((st, i) => {
      const fx = 11 + i % 12 + (i % 12 >= 6 ? 1 : 0),
        fy = Y + 2 - Math.floor(i / 12);
      if (!st || typeof ItemFrame !== 'function') return;
      const f = new ItemFrame(g, fx, fy, -24, 5);
      f.item = st;
      g.entities.push(f);
    });
    chest(12, Y, -19, MEALS.slice(0, 27).map(k => item(k, 8)));
    chest(14, Y, -19, MEALS.slice(27).map(k => item(k, 8)));
    chest(16, Y, -19, SWEETS.map(k => item(k, 8)));
    chest(18, Y, -19, [item('roast_chicken_block'), item('stuffed_pumpkin_block'), item('honey_glazed_ham_block'), item('shepherds_pie_block'), item('gleaming_salad_block'), item('rice_roll_medley_block'), item('apple_pie'), item('sweet_berry_cheesecake'), item('chocolate_pie'), item('stove', 4), item('cooking_pot', 4), item('cutting_board', 4), item('skillet', 2)]);
    sign(12, Y, -17, ['料理'], null);
    sign(14, Y, -17, ['料理'], null);
    sign(16, Y, -17, ['甜点和饮品'], null);
    sign(18, Y, -17, ['盛宴 派', '厨具'], null);
    sign(20, Y, -16, ['⑥ 料理展示', '墙上：做好的菜', '箱子：全部食物', '吃了有滋养效果'], null, 'blue');

    // ---- around: lamps along the paths ----
    for (const [lx, lz] of [[-3, 15], [3, 15], [-3, 5], [3, 5], [-3, -5], [3, -5], [-8, 6], [8, 6], [-8, -9], [8, -9]]) {
      set(lx, Y, lz, 'stone_brick_wall');
      set(lx, Y + 1, lz, 'lantern', {
        hanging: 'false'
      });
    }

    // the game's time and weather for filming: noon, clear, no mobs; hungry enough to eat what is made
    g.gameRules = Object.assign({}, g.gameRules, {
      advance_time: false,
      advance_weather: false,
      spawn_mobs: false,
      spawn_monsters: false,
      keep_inventory: true
    });
    if (g.worldMeta) g.worldMeta.gameRules = g.gameRules;
    g.worldTime = 6000;
    g.weather = 0;
    g.rainTarget = 0;
    g.tutorial = -1;
    if (g.worldMeta) g.worldMeta.tutorial = -1;
    if (g.flushMesh) g.flushMesh();
    if (missing.size) console.warn('[fddemo] not found:', [...missing].join(', '));
    return [...missing];
  }
  function toStart(g) {
    const p = g.player;
    p.pos = [...START];
    p.prev = [...START];
    p.vel = [0, 0, 0];
    p.yaw = 0;
    p.pitch = 0.1;
    p.fallDist = 0;
  }
  function resetPlayer(g) {
    const p = g.player;
    for (let i = 0; i < p.inv.slots.length; i++) p.inv.slots[i] = null;
    // (hungry, so the dishes can be eaten on camera)
    p.health = p.maxHealth || 20;
    p.food = 8;
    p.saturation = 0;
    p.fire = 0;
    if (p.effects && p.effects.clear) p.effects.clear();
    toStart(g);
  }
  self.FDDemo = {
    build,
    clear,
    toStart,
    R
  };

  // ---- built each time the world is entered (once its area is loaded): the world's meta object is new for each
  // entry, so the game remembers which one it built for ----
  const loaded = g => {
    const w = g.world;
    for (let x = -R; x <= R; x += 9) for (let z = -R; z <= R; z += 9) if (!w.isLoaded(x, z)) return false;
    return w.isLoaded(R, R);
  };
  const tk = Game.prototype.tick;
  Game.prototype.tick = function () {
    const r = tk.apply(this, arguments);
    if (window.__OFFLINE_MODS) return r; // 离线包：不自动建造教程地图
    if (this.state === 'play' && !this.net && this.worldMeta && this.dim === 'overworld' && this.fddemoFor !== this.worldMeta && loaded(this)) {
      this.fddemoFor = this.worldMeta;
      this.worldMeta.fddemoBuilt = true;
      build(this);
      resetPlayer(this);
      this.ui.message('农夫乐事教程地图已就绪：沿着 ①→⑥ 走一遍。输入 /demo reset 可以把整张地图重置。', '#FFFF55');
    }
    return r;
  };

  // ---- /demo ----
  if (typeof CMD_RUN !== 'undefined') {
    CMD_RUN.demo = function (ctx, args) {
      const a = String((Array.isArray(args) ? args[0] : args) || '').trim();
      if (this.net) {
        this.ui.message('联机里不能用', '#FF5555');
        return;
      }
      if (this.dim !== 'overworld') {
        this.ui.message('先回到主世界再用 /demo', '#FF5555');
        return;
      }
      if (a === 'reset') {
        const miss = build(this);
        resetPlayer(this);
        this.ui.message('教程地图已重置：方块、箱子、告示牌、展示框和你的物品栏都回到了初始状态。', '#55FF55');
        if (miss.length) this.ui.message('（缺少：' + miss.join('、') + '）', '#AAAAAA');
      } else if (a === 'tp' || a === 'start') {
        toStart(this);
        this.ui.message('已回到起点', '#55FF55');
      } else this.ui.message('/demo reset 重置整张教程地图（含箱子和物品栏）；/demo tp 回到起点', '#FFFF55');
    };
    if (typeof CMDS_LOCAL !== 'undefined') CMDS_LOCAL.push(['demo', '/demo <reset|tp>', '[农夫乐事教程地图] 重置地图 / 回到起点', [['reset', 'tp']]]);
    (self.CMD_FREE || (self.CMD_FREE = new Set())).add('demo');
  }
})();

;try{window.__SRCS=window.__SRCS||{};window.__SRCS["mods/fddemo/code.js"]=document.currentScript.textContent;}catch(e){}