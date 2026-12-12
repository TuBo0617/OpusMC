'use strict';

// ---------------------------------------------------------------------------
// Main-thread side of the vanilla structures (the worker places the blocks, see structgen.js):
// block entities with loot tables, template entities, structure references for /locate, and the
// vanilla loot-table evaluator used to fill structure chests.
// ---------------------------------------------------------------------------
const Loot = function () {
  const strip = s => typeof s === 'string' ? s.replace('minecraft:', '') : s;
  const num = (p, r) => {
    if (p === undefined) return 1;
    if (typeof p === 'number') return p;
    const t = strip(p.type || 'uniform');
    if (t === 'constant') return p.value;
    if (t === 'uniform') return num(p.min, r) + r() * (num(p.max, r) - num(p.min, r));
    if (t === 'binomial') {
      let n = 0;
      const k = num(p.n, r),
        q = num(p.p, r);
      for (let i = 0; i < k; i++) if (r() < q) n++;
      return n;
    }
    return 1;
  };
  // `at` is where the loot is being rolled (a chest's position): vanilla's location_check predicates look at it
  const condOk = (conds, r, at) => !conds || conds.every(c => {
    const t = strip(c.condition);
    if (t === 'random_chance') return r() < (typeof c.chance === 'number' ? c.chance : num(c.chance, r));
    if (t === 'inverted') return !condOk([c.term], r, at);
    // (the camp's map entries are 'not in this biome': a chest in a bamboo jungle offers no bamboo camp map)
    if (t === 'location_check') return locationOk(c.predicate, at);
    return true;
  });
  // LootItemCondition's LocationCheck: the few predicate fields that matter here (biomes)
  function locationOk(pred, at) {
    if (!pred || typeof pred !== 'object') return true;
    const bio = pred.biomes;
    if (bio === undefined || !at) return true;
    const g = typeof game !== 'undefined' && game;
    const vb = g && g.vbiomeAt ? g.vbiomeAt(Math.floor(at[0]), Math.floor(at[2])) : null;
    if (!vb) return true; // (no world yet: leave the entry in)
    const here = String(vb.name || '').replace('minecraft:', '');
    const want = [].concat(bio).map(b => strip(String(b).replace(/^#/, '')));
    // a tag in the predicate: this game has no biome tags, so compare the names it lists in STRUCT_DATA if any
    const hit = want.some(b => {
      if (b === here) return true;
      const tag = self.STRUCT_DATA && self.STRUCT_DATA.biome_tags && self.STRUCT_DATA.biome_tags[b];
      return !!(tag && tag.some(x => strip(x) === here));
    });
    return hit;
  }
  const itemId = k => {
    k = strip(k);
    return ITEM_KEY[k] !== undefined ? ITEM_KEY[k] : BID[k] !== undefined && ITEMS[BID[k]] ? BID[k] : null;
  };
  function applyFns(stack, fns, r, at) {
    for (const f of fns || []) {
      if (!condOk(f.conditions, r, at)) continue;
      const t = strip(f.function);
      if (t === 'set_count') stack.count = Math.max(0, Math.floor(f.add ? stack.count + num(f.count, r) : num(f.count, r)));else if (t === 'set_damage' && ITEMS[stack.id] && ITEMS[stack.id].durability) stack.dmg = Math.floor(ITEMS[stack.id].durability * (1 - num(f.damage, r)));else if (t === 'set_potion' && f.id) stack.pot = strip(f.id);
    }
    return applyMapFns(stack, fns, r, at);
  }
  function expand(entry, r, out, at) {
    if (!condOk(entry.conditions, r, at)) return false;
    const t = strip(entry.type);
    switch (t) {
      case 'item':
        {
          const id = itemId(entry.name);
          if (id !== null) {
            const s = applyFns({
              id,
              count: 1,
              dmg: 0
            }, entry.functions, r, at);
            if (s.count > 0) out.push(s);
          }
          return true;
        }
      case 'empty':
        return true;
      case 'loot_table':
        {
          const v = typeof entry.value === 'string' ? strip(entry.value) : null;
          if (v) out.push(...roll(v, r, at));
          return true;
        }
      case 'alternatives':
        for (const c of entry.children || []) if (expand(c, r, out, at)) return true;
        return false;
      case 'group':
        for (const c of entry.children || []) expand(c, r, out, at);
        return true;
      case 'sequence':
        for (const c of entry.children || []) if (!expand(c, r, out, at)) return false;
        return true;
    }
    return true;
  }
  function roll(name, r, at) {
    const T = self.STRUCT_DATA && self.STRUCT_DATA.loot[strip(name)];
    const out = [];
    if (!T) return out;
    for (const pool of T.pools || []) {
      if (!condOk(pool.conditions, r, at)) continue;
      const n = Math.floor(num(pool.rolls, r));
      for (let i = 0; i < n; i++) {
        // vanilla picks an entry by weight, then rolls it; an entry whose conditions fail is picked again from the
        // entries left (LootPool.addRandomItems). Taking the first pick only lost whole rolls: the camp's map pool is
        // eight entries of the same item, each 'not in that biome', so at a dappled forest camp every pick failed and
        // the pool produced nothing at all.
        let pool2 = pool.entries.slice(),
          got = null;
        for (let guard = 0; guard < 64 && pool2.length; guard++) {
          const ents = pool2.filter(e => condOk(e.conditions, () => 0.5, at));
          if (!ents.length) break;
          let tot = 0;
          for (const e of ents) {
            var _e$weight;
            tot += (_e$weight = e.weight) !== null && _e$weight !== void 0 ? _e$weight : 1;
          }
          if (!tot) break;
          let k = r() * tot,
            pick = ents[0];
          for (const e of ents) {
            var _e$weight2;
            k -= (_e$weight2 = e.weight) !== null && _e$weight2 !== void 0 ? _e$weight2 : 1;
            if (k < 0) {
              pick = e;
              break;
            }
          }
          const one = [];
          const ok = expand(pick, r, one, at);
          if (ok) {
            got = one;
            break;
          }
          pool2 = pool2.filter(e => e !== pick); // (its conditions said no: try another)
        }
        for (const s of got || []) out.push(applyFns(s, pool.functions, r, at));
      }
    }
    for (const s of out) applyFns(s, T.functions, r, at);
    return out.filter(s => s.count > 0);
  }
  // LootTable.fill: split stacks over random empty slots. `at` is the container's position, for the functions that
  // need one (an explorer map centres on the chest it was found in until the search answers).
  function fill(slots, name, r, at) {
    const items = roll(name, r, at);
    const empty = [];
    for (let i = 0; i < slots.length; i++) if (!slots[i]) empty.push(i);
    for (let i = empty.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [empty[i], empty[j]] = [empty[j], empty[i]];
    }
    const list = [];
    for (const s of items) {
      const max = maxStack(s.id);
      while (s.count > max) {
        list.push({
          ...s,
          count: max
        });
        s.count -= max;
      }
      list.push(s);
    }
    while (list.length < empty.length) {
      const big = list.filter(s => s.count > 1);
      if (!big.length) break;
      const s = big[Math.floor(r() * big.length)],
        k = 1 + Math.floor(r() * (s.count / 2));
      s.count -= k;
      list.push({
        ...s,
        count: k
      });
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    for (const s of list) {
      if (!empty.length) break;
      slots[empty.pop()] = s;
    }
  }
  // ---- explorer maps (26.3) -------------------------------------------------------------------------
  // A loot entry can name a structure tag ('#minecraft:on_treasure_maps') and ask for a map that points at the
  // nearest one: vanilla's ExplorationMapFunction. The search itself runs in the generation worker (SG.locate),
  // because only it has the generator that knows where the structure sets put their starts. The map is made at
  // once with the place asked for; until the worker answers, the stack carries `pending` and the map's centre
  // is the chest's own position - and the answer only moves the centre, so a late answer is harmless.
  // A destination that finds nothing is discarded, as vanilla's map_id filter would (on_fail: discard).
  const mapDest = name => {
    const D = self.STRUCT_DATA;
    const t = String(name || '').replace(/^#/, '').replace('minecraft:', '');
    const list = D && D.structure_tags && D.structure_tags[t];
    return list && list.length ? list : null;
  };
  function applyMapFns(stack, fns, r, at) {
    for (const f of fns || []) {
      const t = strip(f.function);
      if (t === 'set_name' && f.name) {
        // vanilla's set_name with a translate key: the tooltip shows the language entry, so the item keeps its
        // own name (every camp map is the same item; the name only says which camp it points at)
        stack.mapName = strip(f.name.translate || f.name.text || '');
      } else if (t === 'exploration_map') {
        // (vanilla's ExplorationMapFunction defaults to a treasure map when the entry names no destination -
        // the shipwreck and ocean ruin maps of 26.2 are written that way)
        const dest = mapDest(f.destination || '#minecraft:on_treasure_maps');
        if (!dest) {
          stack.count = 0; // (a structure this game has no set for: vanilla discards it too)
          continue;
        }
        stack.mapDest = dest;
        stack.mapDeco = strip(f.decoration || 'red_x');
        stack.mapZoom = f.zoom === undefined ? 1 : +f.zoom;
        stack.mapAt = at || null;
        stack.pending = true;
      }
    }
    return stack;
  }
  // the map the game makes for a stack (called from Game.prototype.fillLoot when it knows the chest's position)
  function makeExplorerMap(stack, g, x, y, z, be, slot) {
    const dest = stack.mapDest;
    if (!dest || !g) return stack;
    const id = g.newMap(null, 0, {
      cx: x,
      cz: z
    });
    const m = g.mapData(id);
    if (m) {
      m.dest = dest;
      m.deco = stack.mapDeco || 'red_x';
      m.pending = true;
      // the name goes with the map, not just the stack: a copy or a zoom keeps it (the tooltip reads it from here)
      if (stack.mapName) m.name = stack.mapName;
      // where it sits while the search runs: a map that finds no structure is dropped from there (vanilla's
      // map_id filter with on_fail: discard), and the search answers long after the container was filled
      if (be && slot !== undefined && typeof MapSearch !== 'undefined') MapSearch.own(id, be, slot);
    }
    stack.mapId = id;
    delete stack.pending;
    return stack;
  }
  return {
    roll,
    fill,
    itemId,
    applyMapFns,
    makeExplorerMap,
    mapDest
  };
}();

// block entities / entities / references the worker reported for a finished chunk
Game.prototype.structureExtras = function (ch, saved) {
  const w = this.world,
    sx = ch.sx,
    minY = w.minY || 0;
  ch.sx = null;
  if (saved) return;
  // a template's own items: [key, count, slot, potion]
  const stackOf = ([key, n,, pot]) => {
    const sid = Loot.itemId(key);
    if (sid === null) return null;
    const s = {
      id: sid,
      count: n || 1,
      dmg: 0
    };
    if (pot) s.pot = pot;
    return s;
  };
  for (const [x, vy, z, type, data] of sx.loot) {
    const y = vy - minY,
      ci = y << 8 | (z & 15) << 4 | x & 15,
      id = ch.getB(ci),
      b = BLOCKS[id];
    if (!b) continue;
    const k = `${x},${y},${z}`,
      chest = b.key === 'chest' || b.key === 'barrel' || b.key === 'trapped_chest' || /_copper_chest$/.test(b.key);
    if (type === 'loot' && chest) {
      if (!this.blockEntities.has(k)) this.blockEntities.set(k, {
        type: 'chest',
        pos: [x, y, z],
        slots: new Array(27).fill(null),
        loot: data
      });
      if (b.key === 'chest') ch.setM(ci, ch.getM(ci) | 8);
    } else if (this.blockEntities.has(k)) continue;
    // trial chambers' dispensers (filled at once - they are emptied by dispensing) and decorated pots (dropped when broken)
    else if (type === 'loot' && (b.key === 'dispenser' || b.key === 'dropper')) {
      const be = {
        type: b.key,
        pos: [x, y, z],
        slots: new Array(9).fill(null),
        cd: 0,
        loot: data
      };
      this.blockEntities.set(k, be);
      this.fillLoot(be, x, y, z);
    } else if (type === 'loot' && b.key === 'decorated_pot') this.blockEntities.set(k, {
      type: 'pot',
      pos: [x, y, z],
      loot: data
    });
    // items written into the template (the igloo's brewing stand potion, an ancient city furnace and chest, ...)
    else if (type === 'items' && Array.isArray(data)) {
      let be = null;
      if (chest) be = {
        type: 'chest',
        pos: [x, y, z],
        slots: new Array(27).fill(null)
      };else if (b.key === 'dispenser' || b.key === 'dropper' || b.key === 'hopper') be = {
        type: b.key,
        pos: [x, y, z],
        slots: new Array(b.key === 'hopper' ? 5 : 9).fill(null),
        cd: 0
      };else if (b.key === 'brewing_stand') be = {
        type: 'brewing',
        pos: [x, y, z],
        bottles: [null, null, null],
        ingredient: null,
        fuel: null,
        fuelLeft: 0,
        brewTime: 0
      };else if (/^(furnace|smoker|blast_furnace)$/.test(b.key)) be = {
        type: 'furnace',
        pos: [x, y, z],
        input: null,
        fuel: null,
        output: null,
        burn: 0,
        burnMax: 0,
        cook: 0
      };
      if (!be) continue;
      for (const it of data) {
        const s = stackOf(it),
          i = it[2] || 0;
        if (!s) continue;
        if (be.slots) {
          if (i < be.slots.length) be.slots[i] = s;
        } else if (be.bottles) {
          if (i < 3) be.bottles[i] = s;else if (i === 3) be.ingredient = s;else if (i === 4) be.fuel = s;
        } else be[['input', 'fuel', 'output'][i] || 'output'] = s;
      }
      this.blockEntities.set(k, be);
    }
    // a spawner's mob (a template's SpawnData: the bastion's magma cubes, the mansion's spiders; the mineshaft's cave
    // spiders) - they all spawned zombies, the spawner block's default
    if (type === 'spawner' && b.key === 'spawner' && typeof data === 'string') {
      const k = `${x},${y},${z}`;
      if (!this.blockEntities.has(k)) this.blockEntities.set(k, {
        type: 'spawner',
        pos: [x, y, z],
        mob: data
      });
    }
  }
  // the chunk is saved from now on, so its structure mobs are not spawned again when it reloads
  if (sx.ent.length) ch.modified = true;
  for (const [x, vy, z, type, data] of sx.ent) {
    const cart = type === 'minecart:chest' && typeof Minecart !== 'undefined'; // (a mineshaft's chest minecart)
    if (!MOB_TYPES[type] && !cart) continue;
    const m = createMob(this, type, x, vy - minY, z);
    if (!m) continue;
    m.persistent = true;
    if (cart && data && data.loot) m.loot = data.loot;
    if (data && data.profession) m.profession = data.profession;
    if (data && data.type) m.vtype = data.type;
    this.entities.push(m);
  }
};
// structure-feature elements (village decorations, ...) for one chunk, placed in its decoration step
Game.prototype.structureFeatures = function (ch, ctx, rand, place) {
  if (!ch.sx || !ch.sx.feat) return;
  for (const [x, y, z, f] of ch.sx.feat) place(ctx, f, rand, [x, y, z], f);
};
// nearest structure of a kind (from the references seen so far)
Game.prototype.nearestStructure = function (kind, x, z) {
  let best = null,
    bd = Infinity;
  for (const r of (this.world.structRefs || new Map()).values()) {
    if (kind && !r.name.startsWith(kind)) continue;
    const cx = (r.box[0] + r.box[3]) / 2,
      cz = (r.box[2] + r.box[5]) / 2,
      d = Math.hypot(cx - x, cz - z);
    if (d < bd) {
      bd = d;
      best = {
        name: r.name,
        x: Math.round(cx),
        z: Math.round(cz),
        d
      };
    }
  }
  return best;
};