'use strict';

// ---------------------------------------------------------------------------
// Commands: the chat box's suggestions (like vanilla's CommandSuggestions: the matching commands / sub-commands /
// arguments above the input, Tab takes one, the usage below) and the /help menu (each command and what it does; a click
// puts it in the chat box). Single player runs them itself (cmdrun.js); on a server they are the server's, in
// vanilla's syntax.
//
// 26.4: 这里的 CMDS_LOCAL 是 Java 版 26.4 (client-26.4.jar 的 Commands.registerVanillaCommands) 的全部命令：
//   89 个公开命令 + 5 个别名 (xp / tell / w / tm / tp) + 9 个调试命令 + 本作自带的 /tpdim。
//   每条命令的子命令、参数候选写在 CMD_PATHS（路径语法：字面量 + <参数名>）；/execute 的循环语法单独构造。
//   候选的查找：从命令树根出发，按已经输入完整的词走（字面量优先，其次参数通配；run 之后转入另一条命令的树），
//   再收集当前节点上以正在输入的词开头的候选。树里找不到时退到 CMD_FLAT（该命令的全部子命令字面量），
//   所以任何位置输入前缀都能看到所有子命令。
// ---------------------------------------------------------------------------
const CMD_ITEMS = () => Object.keys(ITEM_KEY);
const CMD_ENTITIES = () => [...Object.keys(MOB_TYPES), 'ender_dragon', 'tnt', 'lightning_bolt', 'experience_orb'];
const CMD_STRUCTS = ['village', 'stronghold', 'fortress', 'bastion_remnant', 'pillager_outpost', 'ancient_city', 'trial_chambers', 'trail_ruins', 'desert_pyramid', 'jungle_pyramid', 'swamp_hut', 'igloo', 'shipwreck', 'ocean_ruin_cold', 'ocean_ruin_warm', 'ruined_portal', 'mineshaft', 'buried_treasure', 'end_city', 'monument', 'mansion', 'abandoned_camp'];
// 目标选择器：单机只有本地玩家；联机房间里把在线玩家名也带上
const CMD_TARGETS = g => ['@s', '@p', '@a', '@r', '@e', '@e[type=', ...(g && g.net && g.net.players ? [...g.net.players.values()].filter(Boolean) : [])];
const CMD_PLAYERS = CMD_TARGETS;
const CMD_DIMS = ['overworld', 'nether', 'end'];
const CMD_MODES = ['survival', 'creative', 'adventure', 'spectator'];
const CMD_SEL = ['@s', '@p', '@a', '@r', '@e', '@e[type='];
const CMD_EFFECTS = () => typeof EFFECTS !== 'undefined' ? Object.keys(EFFECTS) : [];
const CMD_POSTEFFECTS = ['minecraft:blur', 'minecraft:creeper', 'minecraft:entity_outline', 'minecraft:invert', 'minecraft:spider'];
// vanilla 26.3/26.4 environment attributes (service-side sources: dimension / biome / timeline / weather)
const CMD_ENV_ATTR_LIST = ['minecraft:visual/fog_color', 'minecraft:visual/fog_start_distance', 'minecraft:visual/fog_end_distance', 'minecraft:visual/sky_color', 'minecraft:visual/cloud_height', 'minecraft:visual/sky_light_factor', 'minecraft:visual/ambient_particles', 'minecraft:audio/music_volume', 'minecraft:gameplay/sky_light_level', 'minecraft:gameplay/can_start_raid', 'minecraft:gameplay/natural_mob_spawns', 'minecraft:gameplay/creature_world_gen_spawn_probability', 'minecraft:gameplay/straw_bed_rule'];
const CMD_ENCH = () => typeof ENCH !== 'undefined' ? Object.keys(ENCH) : [];
const CMD_BLOCKS = () => Object.keys(BID);
const CMD_RULES = () => typeof GAME_RULES !== 'undefined' ? Object.keys(GAME_RULES) : [];
const CMD_SOUNDS = () => typeof SOUND_EVENTS !== 'undefined' ? Object.keys(SOUND_EVENTS) : [];
const CMD_SOUND_SOURCES = ['master', 'music', 'record', 'weather', 'block', 'hostile', 'neutral', 'player', 'ambient', 'voice'];
const CMD_BIOMES = () => self.WG_DATA && self.WG_DATA.biome_order || ['plains', 'forest', 'desert', 'taiga', 'snowy_plains', 'swamp', 'jungle', 'savanna', 'badlands', 'ocean', 'river', 'nether_wastes', 'the_end'];
// Java 26.4 的粒子 / 伤害类型 / 属性 / 队伍颜色 / 锚点 / 高度图 / 计分板标准（来自 client-26.4.jar）
const CMD26_PARTICLES = ('angry_villager block block_marker bubble sulfur_bubbles noxious_gas noxious_gas_cloud geyser geyser_base geyser_poof geyser_plume cloud copper_fire_flame crit damage_indicator dragon_breath dripping_lava falling_lava landing_lava dripping_water falling_water dust dust_color_transition effect elder_guardian enchanted_hit enchant end_rod entity_effect explosion_emitter explosion freezing gust small_gust gust_emitter_large gust_emitter_small sonic_boom falling_dust firework fishing flame infested cherry_leaves pale_oak_leaves red_poplar_leaves orange_poplar_leaves yellow_poplar_leaves tinted_leaves sculk_soul sculk_charge sculk_charge_pop soul_fire_flame soul flash happy_villager composter heart instant_effect item vibration trail pause_mob_growth reset_mob_growth item_slime item_cobweb large_smoke lava mycelium note poof portal rain smoke white_smoke sneeze spit squid_ink sweep_attack totem_of_undying underwater splash witch bubble_pop current_down bubble_column_up nautilus dolphin campfire_cosy_smoke campfire_signal_smoke dripping_honey falling_honey landing_honey falling_nectar falling_spore_blossom ash crimson_spore warped_spore spore_blossom_air dripping_obsidian_tear falling_obsidian_tear landing_obsidian_tear reverse_portal white_ash small_flame snowflake dripping_dripstone_lava falling_dripstone_lava dripping_dripstone_water falling_dripstone_water glow_squid_ink glow wax_on wax_off electric_spark scrape shriek egg_crack dust_plume trial_spawner_detected_player trial_spawner_detected_player_ominous vault_connection dust_pillar ominous_spawning raid_omen trial_omen block_crumble firefly sulfur_cube_goo').split(' ');
const CMD_DAMAGE = ('arrow bad_respawn_point cactus campfire cramming dragon_breath drown dry_out ender_pearl explosion fall falling_anvil falling_block falling_stalactite fireball fireworks fly_into_wall freeze generic generic_kill hot_floor in_fire in_wall indirect_magic lava lightning_bolt mace_smash magic mob_attack mob_attack_no_aggro mob_projectile on_fire out_of_world outside_border player_attack player_explosion sonic_boom spear spit stalagmite starve sting sulfur_cube_hot sweet_berry_bush thorns thrown trident unattributed_fireball wind_charge wither wither_skull').split(' ');
const CMD_ATTRIBUTES = ('air_drag_modifier armor armor_toughness attack_damage attack_knockback attack_speed below_name_distance block_break_speed block_interaction_range bounciness burning_time camera_distance entity_interaction_range explosion_knockback_resistance fall_damage_multiplier flying_speed follow_range friction_modifier gravity horse.jump_strength jump_strength knockback_resistance luck max_absorption max_health mining_efficiency movement_efficiency movement_speed nameplate_distance oxygen_bonus safe_fall_distance scale sneaking_speed spawn_reinforcements step_height submerged_mining_speed sweeping_damage_ratio tempt_range water_movement_efficiency waypoint_receive_range waypoint_transmit_range zombie.spawn_reinforcements').split(' ');
const CMD_TEAM_COLORS = ['black', 'dark_blue', 'dark_green', 'dark_aqua', 'dark_red', 'dark_purple', 'gold', 'gray', 'dark_gray', 'blue', 'green', 'aqua', 'red', 'light_purple', 'yellow', 'white'];
const CMD_ANCHORS = ['feet', 'eyes'];
const CMD_HEIGHTMAPS = ['world_surface', 'ocean_floor', 'motion_blocking', 'motion_blocking_no_leaves'];
const CMD_SWIZZLE = ['x', 'y', 'z', 'xy', 'xz', 'yz', 'xyz'];
const CMD_OPERATIONS = ['=', '+=', '-=', '*=', '/=', '%=', '><', '<', '>'];
// 计分板显示槽位（DisplaySlot）、挥手动画（SwingAnimationType）、路标样式（WaypointStyleAssets）
const CMD_DISPLAY_SLOTS = ['list', 'sidebar', 'below_name', ...CMD_TEAM_COLORS.map(c => 'sidebar.team.' + c)];
const CMD_SWING_ANIMS = ['none', 'whack', 'stab'];
const CMD_WAYPOINT_STYLES = ['default', 'bowtie'];
const CMD_CRITERIA = ['dummy', 'trigger', 'health', 'food', 'air', 'armor', 'xp', 'level', 'deaths', 'playerKillCount', 'totalKillCount', 'teamkill.red', 'teamkill.blue', 'teamkill.green', 'teamkill.yellow', 'teamkill.aqua', 'teamkill.gold', 'teamkill.gray', 'teamkill.dark_gray', 'teamkill.dark_blue', 'teamkill.dark_green', 'teamkill.dark_aqua', 'teamkill.dark_red', 'teamkill.dark_purple', 'teamkill.light_purple', 'teamkill.white'];
const CMD_TIME_VALUES = ['day', 'noon', 'night', 'midnight', 'sunrise', 'sunset', 'daytime', 'gametime', '10', '100', '1000', '1s', '1d'];
// 背包槽位名（SlotArgument / SlotSourceArgument 的合法写法）
const CMD_SLOTS = (() => {
  const a = ['weapon.mainhand', 'weapon.offhand', 'armor.head', 'armor.chest', 'armor.legs', 'armor.feet', 'armor.body', 'player.cursor', 'player.crafting.0', 'player.crafting.1', 'player.crafting.2', 'player.crafting.3', 'horse.saddle', 'horse.armor', 'horse.chest.0', 'horse.chest.1', 'horse.chest.2'];
  for (let i = 0; i < 27; i++) a.push('container.' + i);
  for (let i = 0; i < 27; i++) a.push('inventory.' + i);
  for (let i = 0; i < 9; i++) a.push('hotbar.' + i);
  for (let i = 0; i < 27; i++) a.push('enderchest.' + i);
  return a;
})();
// 动态候选（记分板 / 队伍 / Boss 栏 / 存储 / 配方 / 函数 / 路标 等在 cmdrun.js 里维护）
const CMD_OBJECTIVES = g => g.scoreboard && g.scoreboard.objectives ? [...g.scoreboard.objectives.keys()] : [];
const CMD_TRIGGERS = g => g.scoreboard && g.scoreboard.objectives ? [...g.scoreboard.objectives.values()].filter(o => o.criteria === 'trigger').map(o => o.name) : [];
const CMD_TEAMS = g => g.teams ? [...g.teams.keys()] : [];
const CMD_BOSS_BARS = g => g.bossBars ? [...g.bossBars.keys()] : [];
const CMD_STOPWATCHES = g => g.stopwatches ? [...g.stopwatches.keys()] : [];
const CMD_STORAGE_IDS = g => g.commandStorage ? [...g.commandStorage.keys()] : [];
const CMD_RECIPE_IDS = () => {
  const out = ['*'],
    R = self.RECIPE_DATA;
  if (R) {
    for (const r of R.crafting || []) if (r && r[1] && !out.includes(r[1])) out.push(r[1]);
    for (const r of R.cooking || []) if (r && r[2] && !out.includes(r[2])) out.push(r[2]);
    for (const r of R.stonecutting || []) if (r && r[1] && !out.includes(r[1])) out.push(r[1]);
    for (const r of R.smithing || []) if (r && r[4] && !out.includes(r[4])) out.push(r[4]);
  }
  return out;
};
const CMD_COMMAND_NAMES = g => cmdList(g).map(c => c[0]);
const CMD_LOOT_TABLES = ['chests/simple_dungeon', 'chests/abandoned_mineshaft', 'chests/nether_bridge', 'chests/stronghold_library', 'chests/end_city_treasure', 'chests/bastion_treasure', 'chests/village/village_plains_house', 'chests/ruined_portal', 'chests/woodland_mansion', 'chests/desert_pyramid', 'chests/jungle_temple', 'chests/igloo_chest', 'chests/shipwreck_treasure', 'chests/trial_chambers/corridor', 'chests/trial_chambers/supply', 'entities/zombie', 'entities/skeleton', 'entities/creeper', 'entities/spider', 'entities/enderman', 'entities/witch', 'entities/blaze', 'gameplay/fishing', 'gameplay/fishing/fish', 'gameplay/fishing/junk', 'gameplay/fishing/treasure', 'blocks/stone', 'blocks/deepslate', 'blocks/grass', 'blocks/oak_leaves', 'blocks/gravel'];

// ---- 26.4 的全部命令：[名字, 用法, 中文说明] -------------------------------------------------------------
// 顺序：先公开命令（字母序，与原版 /help 一致），再是别名、调试命令和本作自带的 /tpdim。
const CMD26 = [
  ['advancement', '/advancement grant|revoke <目标> only|from|until|through|everything ...', '给予、移除或检查玩家的进度'],
  ['attribute', '/attribute <目标> <属性> get|base|modifier ...', '查询、增加、移除或设置实体属性'],
  ['ban', '/ban <玩家> [原因]', '将玩家加入封禁名单（仅专用服务器）'],
  ['ban-ip', '/ban-ip <IP|玩家> [原因]', '将 IP 加入封禁名单（仅专用服务器）'],
  ['banlist', '/banlist [ips|players]', '查看封禁名单（仅专用服务器）'],
  ['bossbar', '/bossbar add|remove|list|set|get ...', '创建和修改 Boss 栏'],
  ['clear', '/clear [目标] [物品] [最大数量]', '清除玩家物品栏里的物品'],
  ['clone', '/clone <x1 y1 z1> <x2 y2 z2> <目标 x y z> [replace|masked|filtered <方块>] [normal|force|move] [strict]', '复制区域，可跨维度（from <维度> … / to <维度> …）'],
  ['compute', '/compute default|block|entity [integer|float] <数值提供器> [倍率]', '在战利品上下文中对数值提供器求值'],
  ['damage', '/damage <目标> <伤害量> [伤害类型] [at <位置>|by <实体> [from <原因>]]', '对实体造成指定类型的伤害'],
  ['data', '/data get|merge|remove|modify <block|entity|storage> ...', '读取、合并、修改或删除方块实体、实体或命令存储的 NBT 数据'],
  ['datapack', '/datapack enable|disable|list|create ...', '管理数据包'],
  ['debug', '/debug start|stop|function <函数>', '开始或结束调试会话'],
  ['defaultgamemode', '/defaultgamemode <模式>', '设置新玩家的默认游戏模式'],
  ['deop', '/deop <玩家>', '撤销玩家的管理员权限（仅专用服务器）'],
  ['dialog', '/dialog show|clear <目标> [对话框]', '向客户端显示或清除对话框（26.4）'],
  ['difficulty', '/difficulty [难度]', '查看或设置难度'],
  ['effect', '/effect give|clear <目标> [效果] [秒数|infinite] [等级] [隐藏粒子]', '给予或清除状态效果'],
  ['enchant', '/enchant <目标> <魔咒> [等级]', '给手上的物品附魔'],
  ['execute', '/execute <as|at|positioned|rotated|facing|align|anchored|in|summon|on|if|unless|store ...> run <命令>', '改变执行上下文后执行另一条命令（可链式叠加）'],
  ['experience', '/experience add|set|query <目标> <数量> [points|levels]', '给予、设置或查询经验（/xp）'],
  ['fetchprofile', '/fetchprofile name|id|entity <...>', '获取玩家档案（26.4）'],
  ['fill', '/fill <x1 y1 z1> <x2 y2 z2> <方块> [outline|hollow|destroy|strict|keep|replace [过滤]]', '填充区域（最多 32768 格）'],
  ['fillbiome', '/fillbiome <x1 y1 z1> <x2 y2 z2> <生物群系> [replace <过滤>]', '填充生物群系（26.4 之前的 1.20 已有）'],
  ['forceload', '/forceload add|remove|query|all ...', '强制加载或取消加载区块'],
  ['function', '/function <函数> [参数] | with block|entity|storage ...', '运行数据包里的函数'],
  ['gamemode', '/gamemode <模式> [目标]', '切换游戏模式'],
  ['gamerule', '/gamerule <规则> [值]', '查看或修改游戏规则'],
  ['give', '/give <目标> <物品> [数量]', '给予物品，如 /give @s diamond 64'],
  ['help', '/help [命令]', '打开命令列表'],
  ['item', '/item replace|fill|override|modify <entity|block> ...', '修改实体物品栏或容器里的物品'],
  ['jfr', '/jfr start|stop', '开始或停止 JFR 性能分析'],
  ['kick', '/kick <玩家> [原因]', '将玩家踢出服务器'],
  ['kill', '/kill [目标]', '杀死实体，如 /kill @e[type=zombie]'],
  ['list', '/list [uuids]', '列出在线玩家'],
  ['locate', '/locate structure|biome|poi <...>', '查找最近的结构、生物群系或兴趣点'],
  ['loot', '/loot <give|spawn|insert|replace> ... <fish|loot|kill|mine> ...', '把战利品表的结果给予玩家、放进容器或掉到地上'],
  ['me', '/me <动作>', '以第三人称说话'],
  ['msg', '/msg <玩家> <消息>', '悄悄话'],
  ['op', '/op <玩家>', '授予管理员权限（仅专用服务器）'],
  ['pardon', '/pardon <玩家>', '把玩家从封禁名单移除（仅专用服务器）'],
  ['pardon-ip', '/pardon-ip <IP>', '把 IP 从封禁名单移除（仅专用服务器）'],
  ['particle', '/particle <粒子> [x y z] [dx dy dz] [速度] [数量] [force|normal] [可见玩家]', '显示粒子'],
  ['perf', '/perf start|stop', '采集性能数据（仅专用服务器）'],
  ['place', '/place feature|jigsaw|structure|template ...', '放置地物、拼图、结构或模板'],
  ['playsound', '/playsound <声音> [来源] [目标] [x y z] [音量] [音调] [最小音量]', '播放声音'],
  ['posteffect', '/posteffect add|clear|list|remove <目标> [后处理效果]', '管理玩家的后处理效果'],
  ['publish', '/publish [allowCommands] [端口]', '将单人世界开放到局域网（单人游戏）'],
  ['random', '/random value|roll <范围> [序列] | reset ...', '抽一个随机数，或控制随机数序列'],
  ['recipe', '/recipe give|take <目标> <配方|*>', '给予或收回玩家的配方'],
  ['reload', '/reload', '重新加载数据包、战利品表等'],
  ['return', '/return <值> | fail | run <命令>', '在函数中返回一个值或提前结束'],
  ['ride', '/ride <目标> mount <载具> | dismount', '让实体骑乘或停止骑乘'],
  ['rotate', '/rotate <目标> <旋转> | facing entity <实体> [锚点] | facing <位置>', '改变实体的朝向（26.4）'],
  ['save-all', '/save-all [flush]', '把服务器保存到磁盘（仅专用服务器）'],
  ['save-off', '/save-off', '关闭自动保存（仅专用服务器）'],
  ['save-on', '/save-on', '开启自动保存（仅专用服务器）'],
  ['say', '/say <消息>', '向所有人说话'],
  ['schedule', '/schedule function <函数> <时间> [append|replace] | clear <函数>', '延迟执行函数'],
  ['scoreboard', '/scoreboard objectives|players ...', '管理记分板的目标与分数'],
  ['seed', '/seed', '显示世界种子'],
  ['setblock', '/setblock <x y z> <方块> [destroy|keep|replace|strict]', '放置方块，可带状态：oak_stairs[facing=east]'],
  ['setidletimeout', '/setidletimeout <分钟>', '设置挂机踢出时间（仅专用服务器）'],
  ['spawnpoint', '/spawnpoint [目标] [x y z] [角度]', '设置玩家的重生点'],
  ['setworldspawn', '/setworldspawn [x y z] [角度]', '设置世界出生点'],
  ['spectate', '/spectate [目标实体] [玩家]', '旁观某个实体'],
  ['spreadplayers', '/spreadplayers <x z> <分散距离> <最大范围> [under <最大高度>] <是否分队> <目标>', '把实体分散到随机位置'],
  ['stop', '/stop', '停止服务器（仅专用服务器）'],
  ['stopsound', '/stopsound <目标> [来源] [声音]', '停止播放声音'],
  ['stopwatch', '/stopwatch create|query|restart|remove <id> [倍率]', '创建和修改实时秒表（26.4）'],
  ['summon', '/summon <实体> [x y z] [NBT]', '生成实体（含 lightning_bolt、tnt）'],
  ['swing', '/swing [目标] [mainhand|offhand] [动画] [持续]', '让实体的手挥动一下（26.4）'],
  ['tag', '/tag <目标> add|remove|list [标签]', '给实体加标签（选择器 tag= 可用）'],
  ['team', '/team list|add|remove|empty|join|leave|modify ...', '管理队伍'],
  ['teammsg', '/teammsg <消息>', '向自己所在的队伍发消息'],
  ['teleport', '/teleport <目标> <x y z> [旋转] | facing ... | <目标> <实体>', '传送（~ 相对位置，^ 视线方向的局部坐标）'],
  ['tellraw', '/tellraw <目标> <JSON 文本>', '发送 JSON 格式的消息'],
  ['tick', '/tick query|rate|step|sprint|stop|freeze|unfreeze ...', '控制游戏刻的速率、步进与冻结'],
  ['time', '/time set|add|query|pause|resume|rate ...', '设置或查询时间（可带 of <世界时钟>）'],
  ['title', '/title <目标> title|subtitle|actionbar|clear|reset|times ...', '在屏幕上显示标题'],
  ['transfer', '/transfer <主机> [端口] [玩家]', '把玩家转移到另一个服务器（仅专用服务器）'],
  ['trigger', '/trigger <目标> [add|set <值>]', '触发记分板的 trigger 目标'],
  ['unpublish', '/unpublish', '关闭局域网开放（单人游戏）'],
  ['version', '/version', '显示游戏版本信息（26.4）'],
  ['waypoint', '/waypoint list | modify <路标> color|hex|reset|style ...', '列出路标，或修改路标的颜色与样式（26.4）'],
  ['weather', '/weather clear|rain|thunder [时长]', '设置天气'],
  ['whitelist', '/whitelist on|off|list|add|remove|reload ...', '管理白名单（仅专用服务器）'],
  ['worldborder', '/worldborder add|set|center|damage|get|warning ...', '管理世界边界'],
  ['environmentattribute', '/environmentattribute <属性> get [<位置>]', '查询服务端环境属性的值'],
  // 别名（原版里 redirect 到上面的命令）
  ['experience', '/experience add|set|query <目标> <数量> [points|levels]', '经验（/xp 的全名）'],
  ['xp', '/xp add|set|query <目标> <数量> [points|levels]', '经验（/experience 的别名）'],
  ['tell', '/tell <玩家> <消息>', '悄悄话（/msg 的别名）'],
  ['w', '/w <玩家> <消息>', '悄悄话（/msg 的别名）'],
  ['tm', '/tm <消息>', '向队伍发消息（/teammsg 的别名）'],
  ['tp', '/tp <目标> <x y z> [旋转] | facing ...', '传送（/teleport 的别名）'],
  // 单机自带
  ['tpdim', '/tpdim <维度>', '直接前往某个维度（本作自带）'],
  // 调试 / 开发命令（原版在 DEBUG_DEV_COMMANDS / DEBUG_CHASE_COMMAND / gametest 下注册）
  ['raid', '/raid start|stop|check|sound|spawnleader|setomen|glow ...', '管理袭击（调试命令）'],
  ['warden_spawn_tracker', '/warden_spawn_tracker clear|set <警告等级>', '设置监守者生成警告等级（调试命令）'],
  ['spawn_armor_trims', '/spawn_armor_trims <纹饰|*_lag_my_game>', '生成盔甲纹饰展示（调试命令）'],
  ['serverpack', '/serverpack push|pop ...', '推送或弹出服务器资源包（调试命令）'],
  ['debugpath', '/debugpath <目标位置>', '调试：显示寻路路径（调试命令）'],
  ['debugmobspawning', '/debugmobspawning <生物类别> <位置>', '调试：在指定位置生成某类生物（调试命令）'],
  ['debugconfig', '/debugconfig config|unconfig|dialog ...', '调试：客户端配置阶段（调试命令）'],
  ['chase', '/chase follow|lead|stop ...', '调试：追踪（调试命令）'],
  ['test', '/test run|runmultiple|verify|locate|reset...|clear...|stop|pos|create|export ...', '游戏测试（gametest 调试命令）']
];
const CMDS_LOCAL = CMD26.map(c => [c[0], c[1], c[2], []]);
// 服务器上能不能用由服务器决定；候选与单机共用同一张 26.4 表（旧表只有 30 条，早就过时了）
const CMDS_NET = CMDS_LOCAL;
const cmdList = g => g.net ? CMDS_NET : CMDS_LOCAL;

// ---- 副命令 / 参数候选：路径语法 ---------------------------------------------------------------------
// CMD_ARG：<名字> 的候选（数组，或 g => 数组）。没列出的名字视为「任意参数」，不给候选值。
const CMD_ARG = {
  players: CMD_TARGETS,
  sel: CMD_TARGETS,
  target: CMD_TARGETS,
  mode: CMD_MODES,
  diff: ['peaceful', 'easy', 'normal', 'hard'],
  item: CMD_ITEMS,
  block: CMD_BLOCKS,
  entity: CMD_ENTITIES,
  effect: CMD_EFFECTS,
  ench: CMD_ENCH,
  sound: CMD_SOUNDS,
  psource: CMD_SOUND_SOURCES,
  particle: CMD26_PARTICLES,
  biome: CMD_BIOMES,
  structure: CMD_STRUCTS,
  dim: CMD_DIMS,
  hm: CMD_HEIGHTMAPS,
  anchor: CMD_ANCHORS,
  swizzle: CMD_SWIZZLE,
  rot: ['~'],
  pos: ['~', '^'],
  bool: ['true', 'false'],
  rule: CMD_RULES,
  attr: CMD_ATTRIBUTES,
  dmg: CMD_DAMAGE,
  slot: CMD_SLOTS,
  dslot: CMD_DISPLAY_SLOTS,
  anim: CMD_SWING_ANIMS,
  wpstyle: CMD_WAYPOINT_STYLES,
  criteria: CMD_CRITERIA,
  obj: CMD_OBJECTIVES,
  triggerobj: CMD_TRIGGERS,
  team: CMD_TEAMS,
  bbar: CMD_BOSS_BARS,
  watch: CMD_STOPWATCHES,
  color: CMD_TEAM_COLORS,
  operation: CMD_OPERATIONS,
  posteffect: CMD_POSTEFFECTS,
  envattr: CMD_ENV_ATTR_LIST,
  storage: CMD_STORAGE_IDS,
  recipe: CMD_RECIPE_IDS,
  loot_table: CMD_LOOT_TABLES,
  command: CMD_COMMAND_NAMES,
  time: CMD_TIME_VALUES,
  timeq: ['gametime', 'daytime', 'day'],
  seconds: ['30', '60', '120', 'infinite'],
  amplifier: ['0', '1', '2', '4', '9', '255'],
  count: ['1', '16', '64'],
  amount: ['1', '10', '100'],
  level: ['1', '2', '3', '5', '10'],
  tick: ['1t', '1s', '60s', '1d'],
  rate: ['20', '10', '5', '100'],
  range: ['1..6', '1..100', '0..1'],
  numrange: ['0..1', '1..10']
};

// 每条命令的子命令路径（空格分词；字面量原样写，<名字> 取 CMD_ARG[名字]；'' 表示无参数）
const CMD_PATHS = {
  advancement: [
    'grant <players> only <adv>', 'grant <players> only <adv> <criterion>', 'grant <players> from <adv>', 'grant <players> until <adv>', 'grant <players> through <adv>', 'grant <players> everything',
    'revoke <players> only <adv>', 'revoke <players> only <adv> <criterion>', 'revoke <players> from <adv>', 'revoke <players> until <adv>', 'revoke <players> through <adv>', 'revoke <players> everything'
  ],
  attribute: [
    '<sel> <attr> get', '<sel> <attr> get <num>', '<sel> <attr> base get', '<sel> <attr> base get <num>', '<sel> <attr> base set <num>', '<sel> <attr> base reset',
    '<sel> <attr> modifier add <id> <num> add_value', '<sel> <attr> modifier add <id> <num> add_multiplied_base', '<sel> <attr> modifier add <id> <num> add_multiplied_total',
    '<sel> <attr> modifier remove <id>', '<sel> <attr> modifier value get <id>', '<sel> <attr> modifier value get <id> <num>'
  ],
  ban: ['<players>', '<players> <reason>'],
  'ban-ip': ['<word>', '<word> <reason>'],
  banlist: ['', 'ips', 'players'],
  bossbar: [
    'add <id> <text>', 'remove <id>', 'list', 'set <id> name <text>', 'get <id> value', 'get <id> max', 'get <id> visible', 'get <id> players',
    'set <id> color pink', 'set <id> color blue', 'set <id> color red', 'set <id> color green', 'set <id> color yellow', 'set <id> color purple', 'set <id> color white',
    'set <id> style progress', 'set <id> style notched_6', 'set <id> style notched_10', 'set <id> style notched_12', 'set <id> style notched_20',
    'set <id> value <num>', 'set <id> max <num>', 'set <id> visible <bool>', 'set <id> players', 'set <id> players <players>'
  ],
  clear: ['', '<players>', '<players> <item>', '<players> <item> <count>'],
  compute: ['default integer <provider>', 'default float <provider>', 'default float <provider> <num>', 'block <pos> <pos> <pos> integer <provider>', 'block <pos> <pos> <pos> float <provider>', 'block <pos> <pos> <pos> float <provider> <num>', 'entity <sel> integer <provider>', 'entity <sel> float <provider>', 'entity <sel> float <provider> <num>'],
  damage: ['<sel> <amount>', '<sel> <amount> <dmg>', '<sel> <amount> <dmg> at <pos> <pos> <pos>', '<sel> <amount> <dmg> by <sel>', '<sel> <amount> <dmg> by <sel> from <sel>'],
  datapack: ['enable <id>', 'enable <id> after <id>', 'enable <id> before <id>', 'enable <id> last', 'enable <id> first', 'disable <id>', 'list', 'list available', 'list enabled', 'create <id> <text>'],
  debug: ['start', 'stop', 'function <func>'],
  defaultgamemode: ['<mode>'],
  deop: ['<players>'],
  dialog: ['show <players> <dialog>', 'clear <players>'],
  difficulty: ['', '<diff>'],
  effect: [
    'give <sel> <effect>', 'give <sel> <effect> <seconds>', 'give <sel> <effect> <seconds> <amplifier>', 'give <sel> <effect> <seconds> <amplifier> <bool>',
    'give <sel> <effect> infinite', 'give <sel> <effect> infinite <amplifier>', 'give <sel> <effect> infinite <amplifier> <bool>',
    'clear', 'clear <sel>', 'clear <sel> <effect>'
  ],
  enchant: ['<sel> <ench>', '<sel> <ench> <level>'],
  experience: ['add <players> <amount>', 'add <players> <amount> points', 'add <players> <amount> levels', 'set <players> <amount>', 'set <players> <amount> points', 'set <players> <amount> levels', 'query <players> points', 'query <players> levels'],
  fetchprofile: ['name <text>', 'id <uuid>', 'entity <sel>'],
  fill: [
    '<pos> <pos> <pos> <pos> <pos> <pos> <block>', '<pos> <pos> <pos> <pos> <pos> <pos> <block> outline', '<pos> <pos> <pos> <pos> <pos> <pos> <block> hollow',
    '<pos> <pos> <pos> <pos> <pos> <pos> <block> destroy', '<pos> <pos> <pos> <pos> <pos> <pos> <block> strict', '<pos> <pos> <pos> <pos> <pos> <pos> <block> keep',
    '<pos> <pos> <pos> <pos> <pos> <pos> <block> replace', '<pos> <pos> <pos> <pos> <pos> <pos> <block> replace <block>'
  ],
  fillbiome: ['<pos> <pos> <pos> <pos> <pos> <pos> <biome>', '<pos> <pos> <pos> <pos> <pos> <pos> <biome> replace <biome>'],
  forceload: ['add <pos> <pos>', 'add <pos> <pos> <pos> <pos>', 'remove <pos> <pos>', 'remove <pos> <pos> <pos> <pos>', 'remove all', 'query', 'query <pos> <pos>'],
  function: ['<func>', '<func> <nbt>', 'with block <pos> <pos> <pos>', 'with block <pos> <pos> <pos> <path>', 'with entity <sel>', 'with entity <sel> <path>', 'with storage <storage>', 'with storage <storage> <path>'],
  gamemode: ['<mode>', '<mode> <players>'],
  gamerule: ['<rule>', '<rule> <bool>'],
  give: ['<players> <item>', '<players> <item> <count>'],
  help: ['', '<command>'],
  jfr: ['start', 'stop'],
  kick: ['<players>', '<players> <reason>'],
  kill: ['', '<sel>'],
  list: ['', 'uuids'],
  locate: ['structure <structure>', 'biome <biome>', 'poi <poi>'],
  me: ['<text>'],
  msg: ['<players> <text>'],
  op: ['<players>'],
  pardon: ['<players>'],
  'pardon-ip': ['<word>'],
  particle: ['<particle>', '<particle> <pos> <pos> <pos>', '<particle> <pos> <pos> <pos> <pos> <pos> <pos>', '<particle> <pos> <pos> <pos> <pos> <pos> <pos> <num>', '<particle> <pos> <pos> <pos> <pos> <pos> <pos> <num> <count>', '<particle> <pos> <pos> <pos> <pos> <pos> <pos> <num> <count> force', '<particle> <pos> <pos> <pos> <pos> <pos> <pos> <num> <count> normal', '<particle> <pos> <pos> <pos> <pos> <pos> <pos> <num> <count> force <players>', '<particle> <pos> <pos> <pos> <pos> <pos> <pos> <num> <count> normal <players>'],
  place: ['feature <feature>', 'feature <feature> <pos> <pos> <pos>', 'structure <structure>', 'structure <structure> <pos> <pos> <pos>', 'jigsaw <pool> <id> <num>', 'jigsaw <pool> <id> <num> <pos> <pos> <pos>', 'template <id>', 'template <id> <pos> <pos> <pos>', 'template <id> <pos> <pos> <pos> <rot>', 'template <id> <pos> <pos> <pos> <rot> <mirror>', 'template <id> <pos> <pos> <pos> <rot> <mirror> <num>', 'template <id> <pos> <pos> <pos> <rot> <mirror> <num> <seed>', 'template <id> <pos> <pos> <pos> <rot> <mirror> <num> <seed> strict'],
  playsound: ['<sound>', '<sound> <psource>', '<sound> <psource> <players>', '<sound> <psource> <players> <pos> <pos> <pos>', '<sound> <psource> <players> <pos> <pos> <pos> <num>', '<sound> <psource> <players> <pos> <pos> <pos> <num> <num>', '<sound> <psource> <players> <pos> <pos> <pos> <num> <num> <num>'],
  posteffect: ['add <players> <posteffect>', 'clear <players>', 'list <players>', 'remove <players> <posteffect>'],
  publish: ['', '<bool>', '<bool> <num>'],
  random: ['value <range>', 'value <range> <seq>', 'roll <range>', 'roll <range> <seq>', 'reset *', 'reset * <seed>', 'reset * <seed> <bool>', 'reset * <seed> <bool> <bool>', 'reset <seq>', 'reset <seq> <seed>', 'reset <seq> <seed> <bool>', 'reset <seq> <seed> <bool> <bool>'],
  recipe: ['give <players> <recipe>', 'take <players> <recipe>'],
  reload: [],
  return: ['<num>', 'fail', 'run <exrun>'],
  ride: ['<sel> mount <sel>', '<sel> dismount'],
  rotate: ['<sel> <rot> <rot>', '<sel> facing <pos> <pos> <pos>', '<sel> facing entity <sel>', '<sel> facing entity <sel> <anchor>'],
  'save-all': ['', 'flush'],
  'save-off': [],
  'save-on': [],
  say: ['<text>'],
  schedule: ['function <func> <time>', 'function <func> <time> append', 'function <func> <time> replace', 'clear <id>'],
  scoreboard: [
    'objectives list', 'objectives add <objective> <criteria>', 'objectives add <objective> <criteria> <text>',
    'objectives remove <obj>', 'objectives modify <obj> displayname <text>', 'objectives modify <obj> displayautoupdate <bool>',
    'objectives modify <obj> rendertype hearts', 'objectives modify <obj> rendertype integer',
    'objectives modify <obj> numberformat blank', 'objectives modify <obj> numberformat fixed <text>', 'objectives modify <obj> numberformat styled <style>',
    'objectives setdisplay <dslot> <obj>', 'objectives setdisplay <dslot>',
    'players list', 'players list <sel>', 'players set <sel> <obj> <num>', 'players get <sel> <obj>', 'players add <sel> <obj> <num>', 'players remove <sel> <obj> <num>',
    'players reset <sel>', 'players reset <sel> <obj>', 'players enable <sel> <triggerobj>',
    'players display name <sel> <obj>', 'players display name <sel> <obj> <text>', 'players display numberformat <sel> <obj> blank', 'players display numberformat <sel> <obj> fixed <text>', 'players display numberformat <sel> <obj> styled <style>',
    'players operation <sel> <obj> <operation> <sel> <obj>'
  ],
  seed: [],
  setblock: ['<pos> <pos> <pos> <block>', '<pos> <pos> <pos> <block> destroy', '<pos> <pos> <pos> <block> keep', '<pos> <pos> <pos> <block> replace', '<pos> <pos> <pos> <block> strict'],
  setidletimeout: ['<num>'],
  spawnpoint: ['', '<players>', '<players> <pos> <pos> <pos>', '<players> <pos> <pos> <pos> <rot> <rot>'],
  setworldspawn: ['', '<pos> <pos> <pos>', '<pos> <pos> <pos> <rot> <rot>'],
  spectate: ['', '<sel>', '<sel> <players>'],
  spreadplayers: ['<pos> <pos> <num> <num> <bool> <sel>', '<pos> <pos> <num> <num> under <num> <bool> <sel>'],
  stop: [],
  stopsound: ['<players>', '<players> <psource>', '<players> <psource> <sound>'],
  stopwatch: ['create <id>', 'query <watch>', 'query <watch> <num>', 'restart <watch>', 'remove <watch>'],
  summon: ['<entity>', '<entity> <pos> <pos> <pos>', '<entity> <pos> <pos> <pos> <nbt>'],
  swing: ['', '<sel>', '<sel> mainhand', '<sel> offhand', '<sel> mainhand <anim>', '<sel> mainhand <anim> <tick>', '<sel> offhand <anim>', '<sel> offhand <anim> <tick>'],
  tag: ['<sel> add <tag>', '<sel> remove <tag>', '<sel> list'],
  team: [
    'list', 'list <team>', 'add <team>', 'add <team> <text>', 'remove <team>', 'empty <team>', 'join <team>', 'join <team> <sel>', 'leave <sel>',
    'modify <team> displayName <text>', 'modify <team> color reset', 'modify <team> color <color>', 'modify <team> friendlyFire <bool>', 'modify <team> seeFriendlyInvisibles <bool>',
    'modify <team> nametagVisibility never', 'modify <team> nametagVisibility hideForOtherTeams', 'modify <team> nametagVisibility hideForOwnTeam', 'modify <team> nametagVisibility always',
    'modify <team> deathMessageVisibility never', 'modify <team> deathMessageVisibility hideForOtherTeams', 'modify <team> deathMessageVisibility hideForOwnTeam', 'modify <team> deathMessageVisibility always',
    'modify <team> collisionRule never', 'modify <team> collisionRule pushOwnTeam', 'modify <team> collisionRule pushOtherTeams', 'modify <team> collisionRule always',
    'modify <team> prefix <text>', 'modify <team> suffix <text>'
  ],
  teammsg: ['<text>'],
  tellraw: ['<players> <text>'],
  tick: ['query', 'rate <rate>', 'step', 'step <tick>', 'step stop', 'sprint <tick>', 'sprint stop', 'freeze', 'unfreeze'],
  time: ['set <time>', 'set <timemarker>', 'add <time>', 'pause', 'resume', 'rate <num>', 'query gametime', 'query time', 'query <timeline>', 'query <timeline> repetition',
    'of <clock> set <time>', 'of <clock> set <timemarker>', 'of <clock> add <time>', 'of <clock> pause', 'of <clock> resume', 'of <clock> rate <num>', 'of <clock> query gametime', 'of <clock> query time', 'of <clock> query <timeline>', 'of <clock> query <timeline> repetition'],
  title: ['<players> clear', '<players> reset', '<players> title <text>', '<players> subtitle <text>', '<players> actionbar <text>', '<players> times <num> <num> <num>'],
  transfer: ['<host>', '<host> <num>', '<host> <num> <players>'],
  trigger: ['<triggerobj>', '<triggerobj> add <num>', '<triggerobj> set <num>'],
  unpublish: [],
  version: [],
  waypoint: ['list', 'modify <sel> color <color>', 'modify <sel> color hex <hex>', 'modify <sel> color reset', 'modify <sel> style reset', 'modify <sel> style set <wpstyle>'],
  weather: ['clear', 'clear <time>', 'rain', 'rain <time>', 'thunder', 'thunder <time>'],
  whitelist: ['on', 'off', 'list', 'add <players>', 'remove <players>', 'reload'],
  worldborder: ['add <num>', 'add <num> <time>', 'set <num>', 'set <num> <time>', 'center <pos> <pos>', 'damage amount <num>', 'damage buffer <num>', 'get', 'warning distance <num>', 'warning time <time>'],
  environmentattribute: ['<envattr> get', '<envattr> get <pos> <pos> <pos>'],
  tpdim: ['<dim>'],
  // 调试命令（扁平候选即可：都是开发时才用的）
  raid: ['start', 'start <num>', 'stop', 'check', 'sound <text>', 'spawnleader', 'setomen <num>', 'glow'],
  warden_spawn_tracker: ['clear', 'set <num>'],
  spawn_armor_trims: ['*_lag_my_game', '<pattern>'],
  serverpack: ['push <url>', 'push <url> <uuid>', 'push <url> <uuid> <hash>', 'pop <uuid>'],
  debugpath: ['<pos> <pos> <pos>'],
  debugmobspawning: ['monster <pos> <pos> <pos>', 'creature <pos> <pos> <pos>', 'ambient <pos> <pos> <pos>', 'axolotls <pos> <pos> <pos>', 'underground_water_creature <pos> <pos> <pos>', 'water_creature <pos> <pos> <pos>', 'water_ambient <pos> <pos> <pos>', 'misc <pos> <pos> <pos>'],
  debugconfig: ['config <players>', 'unconfig <uuid>', 'dialog <uuid> <dialog>'],
  chase: ['follow', 'follow <host>', 'follow <host> <num>', 'lead', 'lead <host>', 'lead <host> <num>', 'stop'],
  test: ['run tests <id>', 'runmultiple tests <id> amount <num>', 'runthese', 'runthese <id>', 'runclosest <num>', 'runthat <pos> <pos> <pos>', 'runfailed', 'verify', 'locate', 'resetclosest <num>', 'resetthese', 'resetthat <pos> <pos> <pos>', 'clearthat <pos> <pos> <pos>', 'clearthese', 'clearall', 'stop', 'pos', 'create <id> <num> <num> <num>', 'export', 'exportclosest', 'exportthese', 'exportthat']
};
// 几条需要展开组合的命令：
// clone：源区域（可 from <维度>）、目标（可 to <维度>）、strict、replace/masked/filtered、normal/force/move
(() => {
  const out = [];
  const dest = ['<pos>', 'to <dim> <pos>'];
  const masks = ['', 'replace', 'masked', 'filtered <block>'];
  const modes = ['', 'normal', 'force', 'move'];
  // 坐标是 3 个词：源区域起点 3 + 终点 3，目标位置 3；from/to 带维度
  for (const src of ['<pos> <pos> <pos> <pos> <pos> <pos>', 'from <dim> <pos> <pos> <pos> <pos> <pos> <pos>']) for (const d of ['<pos> <pos> <pos>', 'to <dim> <pos> <pos> <pos>']) for (const st of ['', 'strict']) for (const m of masks) for (const md of modes) {
    const tail = [st, m, md].filter(Boolean).join(' ');
    out.push((src + ' ' + d + ' ' + tail).trim());
  }
  CMD_PATHS.clone = out;
})();
// data modify 的各种目标 × 操作 × 来源
(() => {
  const out = [];
  for (const tgt of ['block <pos> <pos> <pos>', 'entity <sel>', 'storage <storage>']) for (const op of ['insert <num>', 'prepend', 'append', 'set', 'merge']) for (const src of ['from block <pos> <pos> <pos>', 'from entity <sel>', 'from storage <storage>']) out.push('modify ' + tgt + ' <path> ' + op + ' ' + src);
  CMD_PATHS.data = [
    'get block <pos> <pos> <pos>', 'get block <pos> <pos> <pos> <path>', 'get block <pos> <pos> <pos> <path> <num>',
    'get entity <sel>', 'get entity <sel> <path>', 'get entity <sel> <path> <num>',
    'get storage <storage>', 'get storage <storage> <path>', 'get storage <storage> <path> <num>',
    'merge block <pos> <pos> <pos> <nbt>', 'merge entity <sel> <nbt>', 'merge storage <storage> <nbt>',
    'remove block <pos> <pos> <pos> <path>', 'remove entity <sel> <path>', 'remove storage <storage> <path>',
    'modify block <pos> <pos> <pos> <path> set value <nbt>', 'modify entity <sel> <path> set value <nbt>', 'modify storage <storage> <path> set value <nbt>', ...out
  ];
})();
// item replace|fill|override：目标（entity/block）× 槽位 ×（from 槽位 / with 物品）
(() => {
  const out = [];
  for (const op of ['replace', 'fill', 'override']) {
    for (const tgt of ['entity <sel> <slot>', 'block <pos> <pos> <pos> <slot>']) {
      out.push(op + ' ' + tgt + ' with <item>', op + ' ' + tgt + ' with <item> <count>', op + ' ' + tgt + ' from entity <sel> <slot>', op + ' ' + tgt + ' from block <pos> <pos> <pos> <slot>');
    }
  }
  out.push('modify entity <sel> <slot> <modifier>', 'modify block <pos> <pos> <pos> <slot> <modifier>');
  CMD_PATHS.item = out;
})();
// loot：输出目标（give/spawn/insert/replace …）× 来源（loot/fish/kill/mine）
(() => {
  const out = [];
  const outs = ['give <players>', 'spawn <pos> <pos> <pos>', 'insert <pos> <pos> <pos>', 'replace entity <sel> <slot>', 'replace entity <sel> <slot> <count>', 'replace block <pos> <pos> <pos> <slot>', 'replace block <pos> <pos> <pos> <slot> <count>'];
  const srcs = ['loot <loot_table>', 'kill <sel>', 'mine <pos> <pos> <pos>', 'mine <pos> <pos> <pos> <item>', 'mine <pos> <pos> <pos> mainhand', 'mine <pos> <pos> <pos> offhand', 'fish <loot_table> <pos> <pos> <pos>', 'fish <loot_table> <pos> <pos> <pos> <item>', 'fish <loot_table> <pos> <pos> <pos> mainhand', 'fish <loot_table> <pos> <pos> <pos> offhand'];
  for (const o of outs) for (const s of srcs) out.push(o + ' ' + s);
  CMD_PATHS.loot = out;
})();

// ---- 把路径编译成命令树（NFA 节点：l 字面量分支，a 参数分支，r 之后开始一条新命令）-------------------------
function cmdMergeTwo(a, b) {
  if (!a) return b;
  if (!b || a === b) return a;
  const o = { l: {}, a: [] };
  if (a.l) for (const k in a.l) o.l[k] = a.l[k];
  if (b.l) for (const k in b.l) o.l[k] = o.l[k] && b.l[k] ? cmdMergeTwo(o.l[k], b.l[k]) : o.l[k] || b.l[k];
  if (a.a) for (const x of a.a) o.a.push(x);
  if (b.a) for (const x of b.a) if (!o.a.some(y => y.c === x.c && y.next === x.next)) o.a.push(x);
  if (a.r || b.r) o.r = true;
  return o;
}
function cmdMergeNodes(list) {
  let out = null;
  for (const n of list) if (n) out = out ? cmdMergeTwo(out, n) : n;
  return out;
}
// 把一条路径变成一个节点链；tail 是最后一个词之后接的节点（默认 null = 命令到此为止）
function cmdPathNode(path, tail) {
  const toks = path.split(/\s+/).filter(Boolean);
  let n = tail === undefined ? null : tail;
  for (let i = toks.length - 1; i >= 0; i--) {
    const t = toks[i];
    if (t[0] === '<' && t[t.length - 1] === '>') n = { a: [{ c: CMD_ARG[t.slice(1, -1)] || null, next: n }] };
    else n = { l: { [t]: n } };
  }
  return n;
}
const cmdPathsNode = (paths, tail) => cmdMergeNodes(paths.map(p => cmdPathNode(p, tail)));

const CMD_TREES = {};
for (const name in CMD_PATHS) {
  const t = cmdPathsNode(CMD_PATHS[name]);
  if (t) CMD_TREES[name] = t;
}

// ---- /execute 的循环语法（26.4）：修饰符可以任意串联，最后 run 一条命令 --------------------------------------
(() => {
  const ex = { l: {}, a: [] }; // 每个修饰符执行完都回到这里
  const argEx = c => ({ a: [{ c, next: ex }] });
  ex.l.run = { r: true };
  ex.l.as = argEx(CMD_TARGETS);
  ex.l.at = argEx(CMD_TARGETS);
  ex.l.align = argEx(CMD_SWIZZLE);
  ex.l.anchored = argEx(CMD_ANCHORS);
  ex.l.in = argEx(CMD_DIMS);
  ex.l.summon = argEx(CMD_ENTITIES);
  ex.l.positioned = { l: { as: argEx(CMD_TARGETS), over: argEx(CMD_HEIGHTMAPS) }, a: [{ c: CMD_ARG.pos, next: ex }] };
  ex.l.rotated = { l: { as: argEx(CMD_TARGETS) }, a: [{ c: CMD_ARG.rot, next: ex }] };
  ex.l.facing = { l: { entity: { a: [{ c: CMD_TARGETS, next: { a: [{ c: CMD_ANCHORS, next: ex }] } }] } }, a: [{ c: CMD_ARG.pos, next: ex }] };
  ex.l.on = { l: { owner: ex, leasher: ex, target: ex, attacker: ex, vehicle: ex, controller: ex, origin: ex, passengers: ex } };
  // if / unless 的条件（每条条件后回到 ex）
  const cond = [];
  for (const op of ['=', '<', '<=', '>', '>=']) cond.push('score <sel> <obj> ' + op + ' <sel> <obj>');
  cond.push('score <sel> <obj> matches <range>');
  cond.push('block <pos> <pos> <pos> <block>', 'biome <pos> <pos> <pos> <biome>', 'loaded <pos> <pos> <pos>', 'dimension <dim>', 'entity <sel>', 'predicate <pred>', 'function <func>', 'stopwatch <watch> <numrange>');
  for (const kind of ['all', 'masked']) cond.push('blocks <pos> <pos> <pos> <pos> <pos> <pos> <pos> <pos> <pos> ' + kind);
  cond.push('data block <pos> <pos> <pos> <path>', 'data entity <sel> <path>', 'data storage <storage> <path>');
  cond.push('items entity <sel> <slot> <item>', 'items block <pos> <pos> <pos> <slot> <item>', 'slots entity <sel> <slot>', 'slots block <pos> <pos> <pos> <slot>');
  const condNode = cmdPathsNode(cond, ex);
  ex.l.if = condNode;
  ex.l.unless = condNode;
  // store result|success：score / bossbar / storage / block / entity
  const store = [];
  for (const kind of ['result', 'success']) {
    store.push(kind + ' score <sel> <obj>', kind + ' bossbar <bbar> value', kind + ' bossbar <bbar> max');
    for (const tgt of ['storage <storage> <path>', 'block <pos> <pos> <pos> <path>', 'entity <sel> <path>']) for (const ty of ['int', 'float', 'short', 'long', 'double', 'byte']) store.push(kind + ' ' + tgt + ' ' + ty + ' <num>');
  }
  ex.l.store = cmdPathsNode(store, ex);
  CMD_TREES.execute = ex;
})();

// 每条命令的全部子命令字面量（命令树里找不到合适位置时的兜底候选）
function cmdFlatLits(node, out, seen) {
  if (!node || seen.has(node)) return out;
  seen.add(node);
  if (node.l) for (const k in node.l) {
    out.add(k);
    cmdFlatLits(node.l[k], out, seen);
  }
  if (node.a) for (const x of node.a) cmdFlatLits(x.next, out, seen);
  return out;
}
const CMD_FLAT = {};
for (const name in CMD_TREES) CMD_FLAT[name] = [...cmdFlatLits(CMD_TREES[name], new Set(), new Set())];

// ---- 候选查找 ---------------------------------------------------------------------------------------------
function cmdAdvance(g, states, w) {
  const out = new Set();
  const litHit = states.some(n => n.l && Object.prototype.hasOwnProperty.call(n.l, w));
  for (const n of states) {
    if (n.l && Object.prototype.hasOwnProperty.call(n.l, w)) {
      if (n.l[w]) out.add(n.l[w]);
    } else if (!litHit && n.a) for (const x of n.a) if (x.next) out.add(x.next);
    if (n.r) {
      const target = cmdList(g).find(c => c[0] === w);
      if (target && CMD_TREES[target[0]]) out.add(CMD_TREES[target[0]]);
    }
  }
  return [...out];
}
function cmdTreeWalk(g, root, rest, last) {
  let states = [root];
  for (let i = 0; i < rest.length - 1 && states.length; i++) if (rest[i]) states = cmdAdvance(g, states, rest[i]);
  const lits = new Set(),
    args = new Set();
  let litHit = false;
  for (const n of states) {
    if (n.l) for (const k in n.l) if (k.startsWith(last) && k !== last) {
      lits.add(k);
      litHit = true;
    }
    if (n.r) for (const c of cmdList(g)) if (c[0].startsWith(last) && c[0] !== last) {
      lits.add(c[0]);
      litHit = true;
    }
  }
  for (const n of states) {
    if (n.a) for (const x of n.a) {
      let vals = x.c;
      if (typeof vals === 'function') vals = vals(g);
      if (Array.isArray(vals)) for (const v of vals) if (v.startsWith(last) && v !== last) args.add(v);
    }
    if (n.r) for (const c of cmdList(g)) if (c[0].startsWith(last) && c[0] !== last) args.add(c[0]);
  }
  // 正在输入空词（刚敲完空格）时，字面量与参数候选一起给出（例如 /team modify x color 既有 reset 又有颜色）
  const useBoth = last === '';
  const list = [...(litHit && !useBoth ? lits : useBoth ? new Set([...lits, ...args]) : args)];
  // 名字中段匹配（…_sword）和原来一样只作为补充：已经命中前缀时不再凑数
  if (!litHit && last.length > 1 && list.length < 10) for (const n of states) if (n.a) for (const x of n.a) {
    let vals = x.c;
    if (typeof vals === 'function') vals = vals(g);
    if (Array.isArray(vals)) for (const v of vals) if (!v.startsWith(last) && v.includes('_' + last) && !list.includes(v)) list.push(v);
  }
  return { list };
}

// the suggestions for what is typed so far: { list, at (where the word being completed starts), usage }; null if none
function cmdSuggest(g, text) {
  if (!text.startsWith('/')) return null;
  // (extra spaces don't count as empty words: suggestions went away after a double space)
  const words = text.slice(1).replace(/^ +/, '').split(/ +/),
    last = words[words.length - 1].replace(/^minecraft:/, '');
  const at = text.length - words[words.length - 1].length;
  const cmds = cmdList(g);
  if (words.length === 1) {
    const list = cmds.map(c => c[0]).filter(n => n.startsWith(last));
    const exact = cmds.find(c => c[0] === last);
    return {
      list: exact && list.length === 1 ? [] : list,
      at,
      usage: exact ? exact[1] : null
    };
  }
  const name = words[0].replace(/^minecraft:/, ''),
    spec = cmds.find(c => c[0] === name);
  if (!spec) return null;
  const tree = CMD_TREES[name];
  if (tree) {
    let list = cmdTreeWalk(g, tree, words.slice(1), last).list;
    // 兜底：把这条命令的全部子命令字面量按前缀列出来（保证任何位置都能找到所有子命令）
    if (!list.length) list = (CMD_FLAT[name] || []).filter(v => v.startsWith(last) && v !== last);
    return {
      list: list.slice(0, 200),
      at,
      usage: spec[1]
    };
  }
  // 没有树的命令（modapi 注册的自定义命令）：沿用按位置给的候选
  let ch = spec[3] && spec[3][words.length - 2];
  if (typeof ch === 'function') ch = ch(g);
  const list = (ch || []).filter(v => v.startsWith(last) && v !== last);
  // the ones starting with the word first, then the ones where a part of the name does (… _sword)
  if (last.length > 1 && ch && list.length < 10) for (const v of ch) if (!v.startsWith(last) && v.includes('_' + last) && !list.includes(v)) list.push(v);
  return {
    list: list.slice(0, 50),
    at,
    usage: spec[1]
  };
}

// ---- the chat box: suggestions drawn above it, Up / Down choose among them, Tab takes one ----
(() => {
  const _layout = ChatScreen.prototype.layout,
    _draw = ChatScreen.prototype.draw;
  ChatScreen.prototype.layout = function () {
    _layout.call(this);
    const el = this.game.ui.input,
      prev = el.onkeydown;
    this.sugSel = 0;
    this.sugFor = null;
    el.onkeydown = e => {
      const s = this.sug && this.sug.list.length ? this.sug : null;
      if (s && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        e.stopPropagation();
        this.sugSel = (this.sugSel + (e.key === 'ArrowUp' ? -1 : 1) + s.list.length) % s.list.length;
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        if (s) this.takeSuggestion(el);
        return;
      }
      // /help (with nothing after it) opens the list instead of asking anyone
      if (e.key === 'Enter' && el.value.trim() === '/help') {
        e.preventDefault();
        e.stopPropagation();
        this.game.ui.close();
        this.game.ui.open(new CommandHelpScreen(this.game));
        return;
      }
      prev(e);
    };
  };
  ChatScreen.prototype.takeSuggestion = function (el) {
    const s = this.sug,
      v = s.list[this.sugSel] || s.list[0];
    el.value = el.value.slice(0, s.at) + v + (v.endsWith('=') || v.endsWith('[') ? '' : ' ');
    this.sugSel = 0;
  };
  ChatScreen.prototype.draw = function (ui) {
    _draw.call(this, ui);
    const el = ui.input,
      v = el.value;
    if (v !== this.sugFor) {
      this.sugFor = v;
      this.sug = cmdSuggest(this.game, v);
      this.sugSel = 0;
    }
    const s = this.sug;
    if (!s) return;
    const c = ui.ctx,
      x0 = 4 + Font.width(v.slice(0, s.at)),
      y0 = ui.h - 14;
    // the usage, just above the box (vanilla shows it in grey where the suggestions would be)
    if (!s.list.length) {
      if (s.usage) {
        const w = Font.width(s.usage) + 2;
        c.fillStyle = 'rgba(0,0,0,0.8)';
        c.fillRect(2, y0 - 12, w, 12);
        Font.draw(c, s.usage, 3, y0 - 10, '#AAAAAA');
      }
      return;
    }
    // ten at a time around the chosen one
    const n = Math.min(10, s.list.length),
      first = Math.max(0, Math.min(s.list.length - n, this.sugSel - 4));
    const shown = s.list.slice(first, first + n),
      w = Math.max(...shown.map(t => Font.width(t))) + 2;
    c.fillStyle = 'rgba(0,0,0,0.8)';
    c.fillRect(x0 - 1, y0 - 12 * n, w, 12 * n);
    shown.forEach((t, i) => Font.draw(c, t, x0, y0 - 12 * n + 2 + i * 12, first + i === this.sugSel ? '#FFFF00' : '#AAAAAA'));
    // 用法很长时（比如 /execute）不要画出屏幕
    if (s.usage && x0 + w + 4 + Font.width(s.usage) < ui.w - 4) Font.draw(c, s.usage, x0 + w + 4, y0 - 10, '#AAAAAA');
  };
  // a click on a suggestion takes it
  const _md = ChatScreen.prototype.mouseDown;
  ChatScreen.prototype.mouseDown = function (ui, mx, my, button) {
    const s = this.sug;
    if (s && s.list.length && button === 0) {
      const n = Math.min(10, s.list.length),
        first = Math.max(0, Math.min(s.list.length - n, this.sugSel - 4)),
        y0 = ui.h - 14 - 12 * n;
      const i = Math.floor((my - y0) / 12);
      if (my >= y0 && i >= 0 && i < n) {
        this.sugSel = first + i;
        this.takeSuggestion(ui.input);
        ui.input.focus();
        return;
      }
    }
    if (_md) return _md.call(this, ui, mx, my, button);
  };
})();

// ---- /help: every command and what it does, a page at a time; a click puts it in the chat box ----
class CommandHelpScreen extends MenuScreen {
  constructor(game) {
    super(game, '命令');
    this.page = 0;
  }
  layout() {
    const ui = this.game.ui,
      g = this.game,
      list = cmdList(g),
      cx = ui.w / 2;
    const per = Math.max(4, Math.floor((ui.h - 90) / 22)),
      pages = Math.ceil(list.length / per);
    this.page = clamp(this.page, 0, pages - 1);
    const bw = Math.min(420, ui.w - 20);
    this.widgets = list.slice(this.page * per, this.page * per + per).map((c, i) => ({
      // the usage and, where it fits, what it does
      x: cx - bw / 2,
      y: 44 + i * 22,
      w: bw,
      h: 20,
      label: Font.width(c[1] + '   ' + c[2]) < bw - 12 ? c[1] + '   ' + c[2] : c[1],
      tip: [c[2], '点击填入聊天框'],
      onClick: () => {
        ui.close();
        ui.open(new ChatScreen(g, '/' + c[0] + (c[1].includes(' ') || c[3] && c[3].length ? ' ' : '')));
      }
    }));
    const y = ui.h - 30;
    if (pages > 1) {
      this.widgets.push({
        x: cx - 150,
        y,
        w: 70,
        h: 20,
        label: '<',
        enabled: this.page > 0,
        onClick: () => {
          this.page--;
          this.layout();
        }
      });
      this.widgets.push({
        x: cx + 80,
        y,
        w: 70,
        h: 20,
        label: '>',
        enabled: this.page < pages - 1,
        onClick: () => {
          this.page++;
          this.layout();
        }
      });
      this.widgets.push({
        text: `${this.page + 1} / ${pages}`,
        x: cx,
        y: y - 11,
        color: '#AAAAAA'
      });
    }
    this.widgets.push({
      x: cx - 70,
      y,
      w: 140,
      h: 20,
      label: '完成',
      onClick: () => ui.close()
    });
  }
  drawExtra(ui) {
    Font.center(ui.ctx, this.game.net ? '服务器上能不能用由服务器决定' : this.game.cheats ? '' : '这个世界没有开作弊，只有 /help /seed 等可用', ui.w / 2, 32, '#AAAAAA');
  }
}
