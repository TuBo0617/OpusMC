#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""给游戏接上原版统计（vanilla's Statistics）的埋点。

统计的存储、格式化与界面在 src/js/ui.js 的 `Stats`（追加段）和 screens.js 的 `StatsScreen`；
这里只改"发生动作的地方"，每处一行，全部幂等（已经有标记就跳过）。

统计的键照原版的命名（wiki「统计信息 → 统计信息列表」）：
  custom.<jump|walk_one_cm|damage_dealt|...>  mined.<方块>  crafted.<物品>  used.<物品>
  picked_up.<物品>  dropped.<物品>  killed.<生物>  killed_by.<生物>
"""

import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = os.path.join(ROOT, "src", "js")

TAG = "/*stats*/"


def read(name):
    return io.open(os.path.join(JS, name), encoding="utf-8").read()


def write(name, text):
    io.open(os.path.join(JS, name), "w", encoding="utf-8", newline="\n").write(text)


def patch(name, pairs, label):
    """把 (old, new) 逐条替换；old 必须恰好出现一次（除非已经是新的）。"""
    s = read(name)
    done = 0
    for old, new in pairs:
        if new in s:
            continue
        n = s.count(old)
        if n != 1:
            print("  !! %s：这段出现 %d 次，跳过：%r" % (name, n, old[:70]))
            continue
        s = s.replace(old, new, 1)
        done += 1
    if done:
        write(name, s)
    print("%s：%d 处" % (label, done))
    return done


# ---------------------------------------------------------------------------
# game.js
# ---------------------------------------------------------------------------
def game_js():
    pairs = []

    # 1) the counters: a fresh set of vanilla stat tables (saves from before keep their numbers - Stats.migrate)
    pairs.append((
        """    this.stats = meta.stats || {
      kills: 0,
      placed: 0,
      mined: 0
    };""",
        """    this.stats = Stats.migrate(meta.stats);"""))

    # 2) a block broken by the player: mined.<block>, and the counter the 'build' advancement reads
    pairs.append((
        """        if (xp && this.canHarvest(id, held) && !enchLevel(held, 'silk_touch')) this.dropXp(x + 0.5, y + 0.5, z + 0.5, xp[0] + Math.floor(Math.random() * (xp[1] - xp[0] + 1)));
        this.stats.mined++;""",
        """        if (xp && this.canHarvest(id, held) && !enchLevel(held, 'silk_touch')) this.dropXp(x + 0.5, y + 0.5, z + 0.5, xp[0] + Math.floor(Math.random() * (xp[1] - xp[0] + 1)));
        this.stats.custom.blocks_mined = (this.stats.custom.blocks_mined || 0) + 1;
        Stats.item(this, 'mined', b.key); // 统计信息 → 物品 → 开采"""))

    # 3) a block placed: used.<block> (vanilla counts the placing as ITEM_USED) and the 'build' counter
    pairs.append((
        """    p.swing();
    this.stats.placed++;
    if (this.stats.placed >= 100) this.grant('build');""",
        """    p.swing();
    this.stats.custom.blocks_placed = (this.stats.custom.blocks_placed || 0) + 1;
    Stats.item(this, 'used', BLOCKS[id].key); // 统计信息 → 物品 → 使用
    if (this.stats.custom.blocks_placed >= 100) this.grant('build');"""))

    # 4) a mob killed by the player: killed.<mob> + the 生物击杀数 counter
    pairs.append((
        """  onMobKilled(m, src) {
    if (src && (src.attacker === this.player || src.player)) {
      const xp = m.T.hostile ? 5 : 1 + (Math.random() * 3 | 0);
      if (m.T.hostile) this.grant('kill');""",
        """  onMobKilled(m, src) {
    if (src && (src.attacker === this.player || src.player)) {
      const xp = m.T.hostile ? 5 : 1 + (Math.random() * 3 | 0);
      if (m.T.hostile) this.grant('kill');
      Stats.mob(this, 'killed', m.T.key); // 统计信息 → 生物 → 击杀
      Stats.add(this, 'mob_kills');"""))

    # 5) the player hurt: 承受伤害量 (vanilla's damage_taken is in tenths of a heart)
    pairs.append((
        """  onPlayerHurt(src) {
    this.hurtTilt = 1;
  }""",
        """  onPlayerHurt(src) {
    this.hurtTilt = 1;
    // 统计信息 → 通用 → 承受伤害量（原版单位：1 = 半颗心的十分之一）
    if (src && src.amount) Stats.add(this, 'damage_taken', Math.round(src.amount * 10));
  }"""))

    # 6) play time: one tick of the game's own clock (this tick() already returns while paused - vanilla's own
    #    play_time stops there too), and the world's whole age for 世界打开时间
    pairs.append((
        """    this.tickCount++;
    this.frameA = 0;
    this.tickFov();
    this.world.time++;
    this.worldTime += this.net && this.timeRate != null ? this.timeRate : 1; // a server's clock may be stopped""",
        """    this.tickCount++;
    this.frameA = 0;
    this.tickFov();
    this.world.time++;
    this.worldTime += this.net && this.timeRate != null ? this.timeRate : 1; // a server's clock may be stopped
    // 统计信息 → 通用 → 游戏时长 / 世界打开时间（原版按 tick 记，20 tick = 1 秒）
    Stats.add(this, 'play_time');
    Stats.add(this, 'total_world_time');
    Stats.add(this, 'time_since_death');
    Stats.add(this, 'time_since_rest');"""))

    # 7) the player dies: 死亡次数, and 自上次死亡 starts over
    pairs.append((
        """  onPlayerDeath(src) {
    const p = this.player;
    const msgs = {""",
        """  onPlayerDeath(src) {
    const p = this.player;
    // 统计信息 → 通用 → 死亡次数 / 被<生物>击杀 / 自上次死亡
    Stats.add(this, 'deaths');
    this.stats.custom.time_since_death = 0;
    if (src && src.attacker && src.attacker.T) Stats.mob(this, 'killed_by', src.attacker.T.key);
    const msgs = {"""))

    return patch("game.js", pairs, "game.js")


# ---------------------------------------------------------------------------
# entity.js - walking / sprinting / sneaking / jumping / falling / swimming
# ---------------------------------------------------------------------------
def entity_js():
    pairs = []

    # a jump (the game's own jump: the input, on the ground, not in a liquid)
    pairs.append((
        """      if (input.jump && this.onGround && !this.inWater && !this.inLava) {
        this.vel[1] = 0.42 * jumpFactorOf(this) + effectJumpBoost(this); // (honey: half)""",
        """      if (input.jump && this.onGround && !this.inWater && !this.inLava) {
        this.vel[1] = 0.42 * jumpFactorOf(this) + effectJumpBoost(this); // (honey: half)
        if (this.game && this.game.player === this) Stats.add(this.game, 'jump'); // 统计信息 → 通用 → 跳跃次数"""))

    # the movement block: walking distance & footsteps (Player.tick's tail)
    pairs.append((
        """    const dist = Math.hypot(dx, dz);
    if (this.onGround && !this.flying) {
      this.distWalked += dist;
      if (this.sprinting) this.exhaust(0.1 * dist);""",
        """    const dist = Math.hypot(dx, dz);
    // 统计信息 → 通用 → 行走 / 疾跑 / 潜行距离（原版按厘米记）
    if (this.game && this.game.player === this && dist > 0) {
      if (this.flying) Stats.dist(this.game, 'fly_one_cm', dist);else if (this.inWater) Stats.dist(this.game, 'swim_one_cm', dist);else if (this.sneaking) Stats.dist(this.game, 'crouch_one_cm', dist);else if (this.sprinting) Stats.dist(this.game, 'sprint_one_cm', dist);else Stats.dist(this.game, 'walk_one_cm', dist);
    }
    if (this.onGround && !this.flying) {
      this.distWalked += dist;
      if (this.sprinting) this.exhaust(0.1 * dist);"""))

    return patch("entity.js", pairs, "entity.js")


def main():
    total = 0
    total += game_js()
    total += entity_js()
    print("共 %d 处" % total)


if __name__ == "__main__":
    main()
