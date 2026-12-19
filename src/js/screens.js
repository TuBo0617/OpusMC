'use strict';

// ---------------------------------------------------------------------------
// Menu screens
// ---------------------------------------------------------------------------
const SPLASHES = ['也试试 Java 版！', '100% 纯手工打造！', '方块！', '在浏览器里运行！', '无需安装！', '还有苦力怕！', '挖矿与合成！', 'WebGL2！', '平滑光照！', '流动的水！', '会爆炸的 TNT！', '自带昼夜循环！', '小心岩浆！', '钻石！', '羊毛有很多颜色！'];

// importing a vanilla world (anvil.js): progress, then what came over and what didn't
class ImportScreen extends MenuScreen {
  constructor(game, parent, files) {
    super(game, '导入原版存档');
    this.parent = parent;
    this.titleY = 20;
    this.p = 0;
    this.stats = null;
    this.result = null;
    this.error = null;
    VanillaImport.run(game, files, (p, s) => {
      this.p = p;
      this.stats = s;
    }).then(r => {
      this.result = r;
      this.layout();
    }, e => {
      console.error(e);
      this.error = String(e && e.message || e);
      this.layout();
    });
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      g = this.game;
    this.widgets = [];
    if (this.result) {
      this.widgets.push({
        x: cx - 154,
        y: u.h - 40,
        w: 150,
        h: 20,
        label: '进入世界',
        onClick: () => g.loadWorld(this.result.meta.id)
      });
      this.widgets.push({
        x: cx + 4,
        y: u.h - 40,
        w: 150,
        h: 20,
        label: '返回',
        onClick: () => g.ui.open(new WorldListScreen(g))
      });
    } else if (this.error) this.widgets.push({
      x: cx - 100,
      y: u.h - 40,
      w: 200,
      h: 20,
      label: '返回',
      onClick: () => g.ui.open(new WorldListScreen(g))
    });
  }
  drawExtra(ui) {
    const c = ui.ctx,
      cx = ui.w / 2;
    let y = 44;
    const line = (t, col = '#FFFFFF') => {
      Font.center(c, t, cx, y, col);
      y += 11;
    };
    if (this.error) {
      line('导入失败', '#FF5555');
      y += 4;
      line(this.error, '#FFFFFF');
      return;
    }
    const s = this.result ? this.result.stats : this.stats;
    if (!this.result) {
      line('正在读取区块…');
      const bw = 182,
        bx = Math.floor(cx - bw / 2);
      c.fillStyle = '#808080';
      c.fillRect(bx, y + 2, bw, 3);
      c.fillStyle = '#80FF80';
      c.fillRect(bx, y + 2, Math.floor(bw * this.p), 3);
      y += 12;
      if (s) line(`已导入 ${s.chunks} 个区块，区域文件 ${s.regions} 个`, '#A0A0A0');
      return;
    }
    const m = this.result.meta,
      dn = {
        overworld: '主世界',
        nether: '下界',
        end: '末地'
      };
    line(`“${m.name}” 导入完成`, '#55FF55');
    line(`原版 ${m.imported.version}，种子 ${m.seed}`, '#A0A0A0');
    line('区块：' + Object.entries(s.perDim).map(([d, n]) => `${dn[d] || d} ${n}`).join('，') + `；箱子和熔炉 ${s.containers} 个；生物和载具等 ${s.entities || 0} 个`);
    if (s.entitiesMissing && s.entitiesMissing.length) line('本游戏还没有、没导入的实体：' + s.entitiesMissing.slice(0, 4).map(([n, k]) => `${n} ×${k}`).join('，'), '#A0A0A0');
    if (s.partial || s.old || s.skipped) line(`未完成生成的区块 ${s.partial} 个（进入后由生成器补全）` + (s.old ? `，1.18 以前格式 ${s.old} 个` : '') + (s.skipped ? `，无法读取 ${s.skipped} 个` : ''), '#A0A0A0');
    if (s.substituted && s.substituted.length) {
      line(`本游戏还没有、以相近方块代替的：${s.substituted.length} 种`, '#FFFF55');
      line(s.substituted.slice(0, 5).map(([n, k]) => `${n} ×${k}`).join('，'), '#A0A0A0');
    }
    if (s.missing.length) {
      line(`本游戏还没有、以空气代替的：${s.missing.length} 种`, '#FFFF55');
      line(s.missing.slice(0, 5).map(([n, k]) => `${n} ×${k}`).join('，'), '#A0A0A0');
    }
    y += 4;
    line('没探索过的地方会按同一个种子生成，和原版地形一致', '#A0A0A0');
  }
  onEsc() {
    if (this.result || this.error) this.game.ui.open(new WorldListScreen(this.game));
  }
}
class LoadingScreen extends MenuScreen {
  constructor(game, text) {
    super(game, null);
    this.text = text;
    this.blurBg = false;
    this.bgDirt = true;
    this.pauses = false;
    this.queue = null;
  }
  // waiting for a room to start on a full server: the place in the queue, a way out, and after two minutes the
  // public rooms and local rooms suggested
  setQueue(q) {
    const was = !!this.queue;
    this.queue = q ? {
      ...q,
      since: this.queue && this.queue.since || performance.now()
    } : null;
    if (was !== !!q) this.layout();
  }
  layout() {
    const u = this.game.ui,
      g = this.game,
      cx = u.w / 2;
    this.widgets = !this.queue ? [] : [{
      x: cx - 100,
      y: u.h / 2 + 60,
      w: 200,
      h: 20,
      label: '去公开房间（加入正在玩的）',
      onClick: () => {
        g.leaveServer();
        g.ui.open(new MultiplayerScreen(g, null));
      }
    }, {
      x: cx - 100,
      y: u.h / 2 + 84,
      w: 200,
      h: 20,
      label: '取消排队',
      onClick: () => {
        g.leaveServer();
      }
    }];
  }
  drawExtra(ui) {
    const c = ui.ctx,
      g = this.game,
      q = this.queue;
    if (q) {
      Font.center(c, '服务器上的房间已经满了，正在排队', ui.w / 2, ui.h / 2 - 30, '#FFFFFF');
      Font.center(c, `你的房间排在第 ${q.pos} 位（一共 ${q.of} 个在等），有位置时会自动启动`, ui.w / 2, ui.h / 2 - 14, '#A0A0A0');
      const secs = Math.floor((performance.now() - q.since) / 1000);
      Font.center(c, `已经等了 ${Math.floor(secs / 60)} 分 ${secs % 60} 秒`, ui.w / 2, ui.h / 2 + 2, '#A0A0A0');
      if (secs >= 120) Font.center(c, '等太久的话，可以先加入正在玩的公开房间，或者在「联机」里开本地房间', ui.w / 2, ui.h / 2 + 30, '#FFFF55');
      return;
    }
    const msg = this.text || '正在生成地形…';
    Font.center(c, msg, ui.w / 2, ui.h / 2 - 20, '#FFFFFF');
    const p = g.loadProgress || 0,
      bw = 182,
      bx = Math.floor(ui.w / 2 - bw / 2),
      by = Math.floor(ui.h / 2);
    c.fillStyle = '#808080';
    c.fillRect(bx, by, bw, 3);
    c.fillStyle = '#80FF80';
    c.fillRect(bx, by, Math.floor(bw * p), 3);
    Font.center(c, `区块: ${g.world ? g.world.chunks.size : 0}`, ui.w / 2, by + 10, '#A0A0A0');
  }
}

// vanilla 26.x title screen (LogoRenderer / SplashRenderer positions); the live world replaces the panorama
class TitleScreen extends MenuScreen {
  constructor(game) {
    super(game, null);
    this.blurBg = false;
    this.bgDim = 0;
    this.splash = SPLASHES[Math.random() * SPLASHES.length | 0];
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      l = Math.floor(u.h / 4 + 48),
      g = this.game;
    this.widgets = [{
      // 左上角：名字（也就是原来登录/账号按钮的位置）。单人游戏和联机都用它
      x: 4,
      y: 4,
      w: Math.min(150, Font.width('名字：' + nameOf(g)) + 14),
      h: 18,
      label: () => '名字：' + nameOf(g),
      tip: ['起个名字：进游戏、和朋友的联机里都用它'],
      onClick: () => g.ui.open(new NameScreen(g, this))
    }, {
      x: cx - 100,
      y: l,
      w: 200,
      h: 20,
      label: '单人游戏',
      onClick: () => singleGate(g, () => g.ui.open(new WorldListScreen(g)), this)
    }, {
      x: cx - 100,
      y: l + 24,
      w: 200,
      h: 20,
      label: '多人游戏',
      // 没有房间服务时直接进联机大厅（本地房间：邀请码加入 / 进世界后开房间）
      onClick: () => g.ui.open(typeof LocalLobbyScreen !== 'undefined' && !RoomService.base() ? new LocalLobbyScreen(g, this) : new MultiplayerScreen(g, this)),
      tip: ['用邀请码加入朋友的房间；开房间要先进入一个世界，再从暂停菜单开']
    }, {
      x: cx - 100,
      y: l + 48,
      w: 98,
      h: 20,
      label: '皮肤和装饰',
      gold: true,
      tip: ['换皮肤（也可以用正版玩家的皮肤）、穿上原创披风、帽子和宠物'],
      onClick: () => g.ui.open(new WardrobeScreen(g, this))
    }, {
      x: cx + 2,
      y: l + 48,
      w: 98,
      h: 20,
      label: '反馈问题',
      tip: ['遇到 bug、卡顿，或者有建议，发给我们'],
      onClick: () => g.ui.open(new FeedbackScreen(g, this, null))
    }, {
      x: cx - 124,
      y: l + 84,
      w: 20,
      h: 20,
      icon: 'icon_language',
      tip: ['游戏说明'],
      onClick: () => g.ui.open(new HelpScreen(g, this))
    }, {
      x: cx - 100,
      y: l + 84,
      w: 98,
      h: 20,
      label: '选项…',
      onClick: () => g.ui.open(new OptionsScreen(g, this))
    }, {
      x: cx + 2,
      y: l + 84,
      w: 98,
      h: 20,
      label: '退出游戏',
      onClick: () => quitGame(g)
    },
    // (no 全屏 where the page can't go full screen: iPhones - see toggleFullscreen)
    fsSupported() ? {
      x: cx + 104,
      y: l + 84,
      w: 20,
      h: 20,
      icon: 'icon_accessibility',
      tip: ['全屏'],
      onClick: () => toggleFullscreen()
    } : null].filter(Boolean);
  }
  drawExtra(ui) {
    const c = ui.ctx,
      w = ui.w,
      lg = ui.img.logo,
      ed = ui.img.edition;
    // LogoRenderer: blit(logo, w/2-128, 30, 0, 0, 256, 44, 256, 64); blit(edition, w/2-64, 67, 0, 0, 128, 14, 128, 16)
    const lx = Math.floor(w / 2 - 128),
      ly = 30;
    c.imageSmoothingEnabled = true;
    c.drawImage(lg, 0, 0, lg.width, lg.height * 44 / 64, lx, ly, 256, 44);
    c.drawImage(ed, 0, 0, ed.width, ed.height * 14 / 16, lx + 64, ly + 37, 128, 14);
    c.imageSmoothingEnabled = false;
    // SplashRenderer
    c.save();
    c.translate(w / 2 + 123, 69);
    c.rotate(-20 * Math.PI / 180);
    let s = 1.8 - Math.abs(Math.sin(performance.now() % 1000 / 1000 * Math.PI * 2) * 0.1);
    s = s * 100 / (Font.width(this.splash) + 32);
    c.scale(s, s);
    Font.center(c, this.splash, 0, -8, '#FFFF00');
    c.restore();
    // 「退出游戏」could not close the page (quitGame)
    if (this.quitTip && performance.now() - this.quitTip < 6000) {
      const q = '这里不能直接关闭网页，请用返回键或关闭标签页退出',
        l = Math.floor(ui.h / 4 + 48) + (typeof Mods !== 'undefined' ? 120 : 108); // (below the options row, moved down for 模组 - mods_ui.js)
      c.globalAlpha = 0.6;
      c.fillStyle = '#000';
      c.fillRect(Math.floor(w / 2 - Font.width(q) / 2 - 4), l - 2, Font.width(q) + 8, 12);
      c.globalAlpha = 1;
      Font.center(c, q, w / 2, l, '#FFFF55');
    }
    // (the fan-work line, 11-13: shortened when it would meet the left one on a narrow screen, else a row higher)
    const left = 'Voxel · 网页里的 Minecraft';
    Font.draw(c, left, 2, ui.h - 10, '#FFFFFF');
    // 版本号：右下角（原版标题界面右下角是版本/版权行）。26.4.1version1 内测版 1（同步 Minecraft 26.4）
    const vr = typeof VOXEL_VERSION_LABEL !== 'undefined' ? VOXEL_VERSION_LABEL : '';
    if (vr) Font.draw(c, vr, ui.w - 2 - Font.width(vr), ui.h - 10, '#FFFFFF');

  }
}

// vanilla SelectWorldScreen + WorldSelectionList
class WorldListScreen extends MenuScreen {
  constructor(game) {
    super(game, '选择世界');
    this.titleY = 8;
    this.worlds = null;
    this.sel = -1;
    this.scroll = 0;
    this.filter = '';
    this.icons = {};
    // (storage that fails - blocked, full, a broken database: said, instead of 加载世界列表中 for ever)
    DB.listWorlds().then(w => {
      this.worlds = w;
      this.layout();
    }).catch(e => {
      console.error(e);
      this.worlds = [];
      this.loadErr = '读取存档失败: ' + String(e && e.message || e);
      this.layout();
    });
  }
  shown() {
    return (this.worlds || []).filter(w => !this.filter || w.name.toLowerCase().includes(this.filter.toLowerCase()));
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      g = this.game;
    const list = this.shown(),
      has = this.sel >= 0 && !!list[this.sel];
    this.widgets = [{
      x: cx - 154,
      y: u.h - 76,
      w: 150,
      h: 20,
      label: '导入原版存档（文件夹）',
      onClick: () => this.pick(true),
      tip: ['选择原版 Java 版存档的世界文件夹', '（里面有 level.dat），支持 1.18 及以上']
    }, {
      x: cx + 4,
      y: u.h - 76,
      w: 150,
      h: 20,
      label: '导入原版存档（.zip）',
      onClick: () => this.pick(false),
      tip: ['选择打包成 .zip 的原版世界存档', '手机上请用这个']
    }, {
      x: cx - 154,
      y: u.h - 52,
      w: 150,
      h: 20,
      label: '进入选中的世界',
      enabled: has,
      onClick: () => this.play()
    }, {
      x: cx + 4,
      y: u.h - 52,
      w: 150,
      h: 20,
      label: '创建新的世界',
      onClick: () => g.ui.open(new CreateWorldScreen(g, this))
    }, {
      x: cx - 154,
      y: u.h - 28,
      w: 72,
      h: 20,
      label: '编辑',
      enabled: has,
      onClick: () => g.ui.open(new EditWorldScreen(g, this, list[this.sel]))
    }, {
      x: cx - 76,
      y: u.h - 28,
      w: 72,
      h: 20,
      label: '删除',
      enabled: has,
      onClick: () => this.del()
    }, {
      x: cx + 4,
      y: u.h - 28,
      w: 72,
      h: 20,
      label: '重建',
      enabled: has,
      onClick: () => g.ui.open(new CreateWorldScreen(g, this, list[this.sel]))
    }, {
      x: cx + 82,
      y: u.h - 28,
      w: 72,
      h: 20,
      label: '取消',
      onClick: () => this.onEsc()
    }];
    this.listTop = 48;
    this.listBottom = u.h - 88;
    this.rowW = 270;
    this.search = {
      x: cx - 100,
      y: 22,
      w: 200,
      h: 20
    };
    u.showInput(this.search.x + 4, this.search.y + 6, this.search.w - 8, 10, this.filter, () => {
      if (this.sel >= 0) this.play();
    }, {
      onInput: v => {
        this.filter = v;
        this.sel = -1;
        this.scroll = 0;
        this.layout();
      },
      onEsc: () => this.onEsc(),
      max: 32
    });
  }
  play() {
    const w = this.shown()[this.sel];
    if (w) {
      this.game.ui.hideInput();
      this.game.loadWorld(w.id);
    }
  }
  // the browser's file picker: a world folder, or a .zip of one
  pick(folder) {
    const inp = document.createElement('input');
    inp.type = 'file';
    if (folder) {
      inp.webkitdirectory = true;
      inp.multiple = true;
    } else inp.accept = '.zip,application/zip';
    inp.onchange = () => {
      if (inp.files && inp.files.length) {
        this.game.ui.hideInput();
        this.game.ui.open(new ImportScreen(this.game, this, inp.files));
      }
    };
    inp.click();
  }
  del() {
    const w = this.shown()[this.sel];
    if (!w) return;
    const g = this.game;
    g.ui.open(new ConfirmScreen(g, '你确定要删除这个世界吗？', `“${w.name}”将会永久消失！（真的很久！）`, '删除', async yes => {
      if (yes) {
        await DB.deleteWorld(w.id);
        this.worlds = await DB.listWorlds();
        this.sel = -1;
      }
      g.ui.open(this);
    }));
  }
  drawExtra(ui) {
    const c = ui.ctx,
      cx = ui.w / 2,
      top = this.listTop,
      bottom = this.listBottom;
    ui.listBackground(top, bottom);
    ui.nine('text_field_hl', this.search.x, this.search.y, this.search.w, this.search.h, 1);
    if (!ui.input.value && document.activeElement !== ui.input) Font.draw(c, '搜索世界', this.search.x + 4, this.search.y + 6, '#707070');
    if (DB.backend === 'memory') Font.center(c, '注意：当前浏览器禁止本地存储，存档在关闭页面后会丢失', cx, bottom + 2, '#FF5555');
    if (!this.worlds) {
      Font.center(c, '加载世界列表中', cx, top + 20, '#FFFFFF');
      return;
    }
    if (this.loadErr) Font.center(c, fitText(this.loadErr, ui.w - 8), cx, top + 20, '#FF5555');
    const list = this.shown(),
      rowH = 36,
      x0 = Math.floor(cx - this.rowW / 2) + 2;
    const vis = Math.floor((bottom - top - 4) / rowH);
    this.scroll = clamp(this.scroll, 0, Math.max(0, list.length - vis));
    c.save();
    c.beginPath();
    c.rect(0, top, ui.w, bottom - top);
    c.clip();
    list.slice(this.scroll, this.scroll + vis + 1).forEach((w, i) => {
      var _w$cheats;
      const y = top + 4 + i * rowH,
        idx = i + this.scroll;
      if (idx === this.sel) {
        c.fillStyle = '#FFFFFF';
        c.fillRect(x0 - 2, y - 2, this.rowW, 36);
        c.fillStyle = '#000000';
        c.fillRect(x0 - 1, y - 1, this.rowW - 2, 34);
      }
      // world icon: snapshot taken when the world was first played, or vanilla's "unknown" icon
      let icon = this.icons[w.id];
      if (w.icon && !icon) {
        icon = this.icons[w.id] = new Image();
        icon.src = w.icon;
      }
      c.imageSmoothingEnabled = true;
      c.drawImage(icon && icon.complete && icon.naturalWidth ? icon : ui.img.unknown_server, x0, y, 32, 32);
      c.imageSmoothingEnabled = false;
      const hov = ui.mouse.y >= Math.max(top, y - 2) && ui.mouse.y < Math.min(bottom, y + 34) && ui.mouse.x >= x0 - 2 && ui.mouse.x < x0 - 2 + this.rowW;
      if (hov) {
        c.fillStyle = 'rgba(144,144,144,0.627)';
        c.fillRect(x0, y, 32, 32);
        ui.sprite(ui.mouse.x - x0 < 32 ? 'wl_join_hl' : 'wl_join', x0, y);
      }
      Font.draw(c, w.name, x0 + 35, y + 1, '#FFFFFF');
      const d = new Date(w.lastPlayed),
        pad = n => String(n).padStart(2, '0');
      Font.draw(c, `${w.id} (${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())})`, x0 + 35, y + 12, '#808080');
      let tx = x0 + 35;
      const part = (t, col) => {
        Font.draw(c, t, tx, y + 21, col);
        tx += Font.width(t);
      };
      if (w.hardcore) part('极限模式', '#FF0000');else part(w.mode === 'creative' ? '创造模式' : w.mode === 'spectator' ? '旁观模式' : '生存模式', '#808080');
      if ((_w$cheats = w.cheats) !== null && _w$cheats !== void 0 ? _w$cheats : true) part(', 命令', '#808080');
      part(', 26.2', '#808080');
    });
    c.restore();
    if (!list.length && this.filter) Font.center(c, '找不到匹配的世界', cx, top + 20, '#AAAAAA');
    if (list.length > vis) {
      const sx = Math.floor(cx + this.rowW / 2 + 4),
        h = bottom - top,
        bh = clamp(Math.floor(h * h / (list.length * rowH + 4)), 32, h - 8);
      const by = top + Math.floor((h - bh) * this.scroll / Math.max(1, list.length - vis));
      ui.nine('wscroller_bg', sx, top, 6, h, 1);
      ui.nine('wscroller', sx, by, 6, bh, 1);
    }
  }
  mouseDown(ui, mx, my, b) {
    const list = this.shown(),
      x0 = Math.floor(ui.w / 2 - this.rowW / 2) + 2;
    if (this.worlds && my >= this.listTop && my < this.listBottom && mx >= x0 - 2 && mx < x0 - 2 + this.rowW) {
      const i = Math.floor((my - this.listTop - 4 + 2) / 36) + this.scroll;
      if (i < list.length && i >= 0) {
        const now = performance.now();
        Sound.init();
        Sound.click();
        if (mx - x0 < 32 || this.sel === i && now - (this.lastT || 0) < 250) {
          this.sel = i;
          this.play();
          return;
        }
        this.sel = i;
        this.lastT = now;
        this.layout();
      }
      return;
    }
    super.mouseDown(ui, mx, my, b);
  }
  wheel(ui, dy) {
    if (this.worlds) this.scroll += Math.sign(dy);
  }
  onEsc() {
    this.game.ui.hideInput();
    this.game.ui.open(new TitleScreen(this.game));
  }
}

// vanilla ConfirmScreen
class ConfirmScreen extends MenuScreen {
  constructor(game, title, message, yesLabel, cb) {
    super(game, title);
    this.titleY = 70;
    this.message = message;
    this.yesLabel = yesLabel;
    this.cb = cb;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      y = Math.floor(u.h / 6 + 96);
    this.widgets = [{
      x: cx - 155,
      y,
      w: 150,
      h: 20,
      label: this.yesLabel,
      onClick: () => this.cb(true)
    }, {
      x: cx + 5,
      y,
      w: 150,
      h: 20,
      label: '取消',
      onClick: () => this.cb(false)
    }];
  }
  drawExtra(ui) {
    Font.center(ui.ctx, this.message, ui.w / 2, 90, '#FFFFFF');
  }
  onEsc() {
    this.cb(false);
  }
}

// vanilla EditWorldScreen
class EditWorldScreen extends MenuScreen {
  constructor(game, parent, world) {
    super(game, '编辑世界');
    this.titleY = 15;
    this.parent = parent;
    this.world = world;
    this.name = world.name;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    this.field = {
      x: cx - 100,
      y: 53,
      w: 200,
      h: 20
    };
    const no = {
      enabled: false,
      tip: ['网页版无法访问存档文件夹']
    };
    this.widgets = [{
      x: cx - 100,
      y: 77,
      w: 200,
      h: 20,
      label: '重置图标',
      enabled: !!this.world.icon,
      onClick: async () => {
        delete this.world.icon;
        delete this.parent.icons[this.world.id];
        await DB.putWorld(this.world);
        this.layout();
      }
    }, {
      x: cx - 100,
      y: 101,
      w: 200,
      h: 20,
      label: '打开世界文件夹',
      ...no
    }, {
      x: cx - 100,
      y: 125,
      w: 200,
      h: 20,
      label: '进行备份',
      ...no
    }, {
      x: cx - 100,
      y: 149,
      w: 200,
      h: 20,
      label: '打开备份文件夹',
      ...no
    }, {
      x: cx - 100,
      y: 173,
      w: 200,
      h: 20,
      label: '优化世界',
      ...no
    }, {
      x: cx - 100,
      y: u.h - 27,
      w: 98,
      h: 20,
      label: '保存',
      onClick: () => this.save()
    }, {
      x: cx + 2,
      y: u.h - 27,
      w: 98,
      h: 20,
      label: '取消',
      onClick: () => this.back()
    }];
    u.showInput(this.field.x + 4, this.field.y + 6, this.field.w - 8, 10, this.name, () => this.save(), {
      onInput: v => {
        this.name = v;
      },
      onEsc: () => this.back(),
      max: 32
    });
  }
  async save() {
    this.world.name = this.name.trim() || this.world.name;
    await DB.putWorld(this.world);
    this.back();
  }
  back() {
    this.game.ui.hideInput();
    this.game.ui.open(this.parent);
  }
  drawExtra(ui) {
    Font.draw(ui.ctx, '世界名称', this.field.x, 40, '#A0A0A0');
    ui.nine('text_field_hl', this.field.x, this.field.y, this.field.w, this.field.h, 1);
  }
  onEsc() {
    this.back();
  }
}

// vanilla CreateWorldScreen: TabNavigationBar (游戏 / 世界 / 更多) + footer
class CreateWorldScreen extends MenuScreen {
  constructor(game, parent, from) {
    var _from$difficulty, _from$cheats;
    super(game, null);
    this.parent = parent;
    this.tab = 0;
    this.from = from || null;
    this.name = from ? from.name : '新的世界';
    this.seed = from ? String(from.seed) : '';
    this.mode = from ? from.hardcore ? 'hardcore' : from.mode === 'creative' ? 'creative' : 'survival' : 'survival';
    this.flat = from ? !!from.flat : false;
    this.difficulty = from ? (_from$difficulty = from.difficulty) !== null && _from$difficulty !== void 0 ? _from$difficulty : 2 : 2;
    this.cheats = from ? (_from$cheats = from.cheats) !== null && _from$cheats !== void 0 ? _from$cheats : true : false;
    this.structures = from ? from.structures !== false : true;
    this.bonus = from ? !!from.bonus : false;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    const tabsW = Math.min(400, u.w) - 28,
      tw = Math.floor(tabsW / 3),
      tx0 = Math.floor(cx - tw * 3 / 2);
    this.tabs = ['游戏', '世界', '更多'].map((t, i) => ({
      x: tx0 + i * tw,
      y: 0,
      w: tw,
      h: 24,
      label: t
    }));
    const area = u.h - 33 - 24,
      top = h => 24 + Math.floor((area - h) / 6); // GridLayoutTab: aligned at 1/6 of the tab area
    const W = [];
    const MODES = {
      survival: ['生存', '探索未知的世界，尽情建造、收集、合成并与怪物战斗。'],
      hardcore: ['极限', '难度锁定为“困难”的生存模式，且死亡后无法重生。'],
      creative: ['创造', '无拘无束地探索创造。可以飞行，材料取之不尽，且不受怪物伤害。']
    };
    const DIFF = [['和平', '不会生成绝大多数敌对生物。饥饿值不会消耗，且生命值会自然恢复。'], ['简单', '敌对生物会生成，但伤害较低。生命值在饥饿值耗尽后最终会降至5颗心。'], ['普通', '敌对生物会生成，且伤害适中。生命值在饥饿值耗尽后最终会降至半颗心。'], ['困难', '敌对生物会生成，且伤害较高。饥饿值耗尽后最终会饿死。']];
    const hc = this.mode === 'hardcore';
    this.field = null;
    this.fieldLabel = null;
    if (this.tab === 0) {
      const y = top(117),
        cw = cx - 105;
      this.field = {
        x: cx - 104,
        y: y + 13,
        w: 208,
        h: 20
      };
      this.fieldLabel = ['世界名称', y];
      W.push({
        x: cw,
        y: y + 41,
        w: 210,
        h: 20,
        label: () => '游戏模式：' + MODES[this.mode][0],
        tip: [MODES[this.mode][1]],
        onClick: () => {
          this.mode = {
            survival: 'hardcore',
            hardcore: 'creative',
            creative: 'survival'
          }[this.mode];
          this.cheats = this.mode === 'creative';
          this.layout();
        }
      });
      W.push({
        x: cw,
        y: y + 69,
        w: 210,
        h: 20,
        label: () => '难度：' + (hc ? '极限' : DIFF[this.difficulty][0]),
        enabled: !hc,
        tip: hc ? null : [DIFF[this.difficulty][1]],
        onClick: () => {
          this.difficulty = (this.difficulty + 1) % 4;
          this.layout();
        }
      });
      W.push({
        x: cw,
        y: y + 97,
        w: 210,
        h: 20,
        label: () => '允许命令：' + (this.cheats && !hc ? '开' : '关'),
        enabled: !hc,
        tip: ['例如/gamemode、/experience等命令'],
        onClick: () => {
          this.cheats = !this.cheats;
        }
      });
      u.showInput(this.field.x + 4, this.field.y + 6, this.field.w - 8, 10, this.name, () => this.create(), {
        onInput: v => {
          this.name = v;
        },
        onEsc: () => this.back(),
        max: 32
      });
    } else if (this.tab === 1) {
      const y = top(117),
        cw = cx - 155;
      W.push({
        x: cw,
        y,
        w: 150,
        h: 20,
        label: () => '世界类型：' + (this.flat ? '超平坦' : '默认'),
        onClick: () => {
          this.flat = !this.flat;
        }
      });
      W.push({
        x: cw + 160,
        y,
        w: 150,
        h: 20,
        label: '自定义',
        enabled: false
      });
      this.field = {
        x: cx - 154,
        y: y + 41,
        w: 308,
        h: 20
      };
      this.fieldLabel = ['世界生成器的种子', y + 28];
      W.push({
        x: cw,
        y: y + 69,
        w: 310,
        h: 20,
        label: () => '生成结构：' + (this.structures ? '开' : '关'),
        tip: ['村庄、沉船等'],
        onClick: () => {
          this.structures = !this.structures;
        }
      });
      W.push({
        x: cw,
        y: y + 97,
        w: 310,
        h: 20,
        label: () => '奖励箱：' + (this.bonus ? '开' : '关'),
        onClick: () => {
          this.bonus = !this.bonus;
        }
      });
      u.showInput(this.field.x + 4, this.field.y + 6, this.field.w - 8, 10, this.seed, () => this.create(), {
        onInput: v => {
          this.seed = v;
        },
        onEsc: () => this.back(),
        max: 32
      });
    } else {
      const y = top(68),
        cw = cx - 105;
      u.hideInput();
      const no = {
        enabled: false,
        tip: ['本复刻版暂不支持']
      };
      W.push({
        x: cw,
        y,
        w: 210,
        h: 20,
        label: '游戏规则',
        ...no
      });
      W.push({
        x: cw,
        y: y + 24,
        w: 210,
        h: 20,
        label: '实验性内容',
        ...no
      });
      W.push({
        x: cw,
        y: y + 48,
        w: 210,
        h: 20,
        label: '数据包',
        ...no
      });
    }
    W.push({
      x: cx - 154,
      y: u.h - 27,
      w: 150,
      h: 20,
      label: '创建新的世界',
      onClick: () => this.create()
    });
    W.push({
      x: cx + 4,
      y: u.h - 27,
      w: 150,
      h: 20,
      label: '取消',
      onClick: () => this.back()
    });
    this.widgets = W;
  }
  back() {
    this.game.ui.hideInput();
    this.game.ui.open(this.parent);
  }
  create() {
    const g = this.game;
    g.ui.hideInput();
    const hc = this.mode === 'hardcore';
    this.error = null;
    // (a world that could not be made - storage refused, the generator threw: this screen again with why, instead of
    // nothing happening or the loading screen for ever)
    g.createWorld(this.name.trim() || '新的世界', this.seed.trim(), hc ? 'survival' : this.mode, this.flat, {
      hardcore: hc,
      difficulty: hc ? 3 : this.difficulty,
      cheats: !hc && this.cheats,
      structures: this.structures,
      bonus: this.bonus
    }).catch(e => {
      console.error(e);
      this.error = '创建世界失败: ' + String(e && e.message || e);
      if (g.state !== 'play' && g.state !== 'loading') g.ui.open(this);
    });
  }
  drawExtra(ui) {
    const c = ui.ctx,
      t0 = this.tabs[0],
      t2 = this.tabs[2];
    // TabNavigationBar: header background, separator either side of the tabs
    ui.tile('tab_header_bg', 0, 0, ui.w, 24);
    ui.tile(ui.sepName('header'), 0, 22, t0.x, 2);
    ui.tile(ui.sepName('header'), t2.x + t2.w, 22, ui.w - t2.x - t2.w, 2);
    this.tabs.forEach((t, i) => {
      const hov = ui.hit(t),
        sel = i === this.tab;
      ui.nine(sel ? hov ? 'tab_sel_hl' : 'tab_sel' : hov ? 'tab_hl' : 'tab', t.x, t.y, t.w, t.h, 2);
      Font.center(c, t.label, t.x + t.w / 2, t.y + (sel ? 8 : 10), sel ? '#FFFFFF' : '#A0A0A0');
      if (sel) {
        const lw = Math.min(Font.width(t.label), t.w - 4);
        c.fillStyle = '#FFFFFF';
        c.fillRect(Math.floor(t.x + (t.w - lw) / 2), t.y + t.h - 2, lw, 1);
      }
    });
    ui.tile(ui.sepName('footer'), 0, ui.h - 35, ui.w, 2);
    if (this.error) Font.center(c, fitText(this.error, ui.w - 8), ui.w / 2, ui.h - 46, '#FF5555');
    if (this.field) {
      Font.draw(c, this.fieldLabel[0], this.field.x, this.fieldLabel[1], '#FFFFFF');
      ui.nine('text_field_hl', this.field.x, this.field.y, this.field.w, this.field.h, 1);
      if (this.tab === 1 && !ui.input.value && document.activeElement !== ui.input) Font.draw(c, '留空以生成随机种子', this.field.x + 4, this.field.y + 6, '#707070');
    }
  }
  mouseDown(ui, mx, my, b) {
    for (let i = 0; i < this.tabs.length; i++) if (ui.hit(this.tabs[i], mx, my)) {
      if (this.tab !== i) {
        this.tab = i;
        this.layout();
        Sound.init();
        Sound.click();
      }
      return;
    }
    super.mouseDown(ui, mx, my, b);
  }
  onEsc() {
    this.back();
  }
}

// vanilla OptionsScreen: header (title + FOV / difficulty), 2-column grid of sub-menus, 完成
class OptionsScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '选项');
    this.parent = parent;
    this.pauses = game.state === 'play';
    this.titleY = 12;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      s = this.game.settings,
      g = this.game;
    const DIFF = ['和平', '简单', '普通', '困难'];
    const top = 61 + Math.floor((u.h - 33 - 61 - 116) / 2);
    const sub = (i, label, make) => ({
      x: i % 2 ? cx + 5 : cx - 155,
      y: top + Math.floor(i / 2) * 24,
      w: 150,
      h: 20,
      label,
      enabled: !!make,
      tip: make ? null : ['本复刻版暂不支持'],
      onClick: () => make && g.ui.open(make())
    });
    this.widgets = [{
      slider: true,
      x: cx - 155,
      y: 29,
      w: 150,
      h: 20,
      value: (s.fov - 30) / 80,
      label: () => '视场角：' + (Math.round(s.fov) === 70 ? '中' : Math.round(s.fov) === 110 ? '超广角' : Math.round(s.fov)),
      onChange: v => {
        s.fov = Math.round(30 + v * 80);
        g.applySettings();
        g.saveSettings();
      }
    }, g.state === 'play' ? {
      x: cx + 5,
      y: 29,
      w: 150,
      h: 20,
      label: () => '难度：' + (g.hardcore ? '极限' : DIFF[g.difficulty]),
      enabled: !g.hardcore,
      onClick: () => {
        g.difficulty = (g.difficulty + 1) % 4;
      }
    } : {
      x: cx + 5,
      y: 29,
      w: 150,
      h: 20,
      label: '联机…',
      enabled: false
    }, sub(0, () => '名字：' + nameOf(g), () => new NameScreen(g, this)), sub(1, '声音…', () => new OptionsListScreen(g, this, '声音选项', 'sound')), sub(2, '视频设置…', () => new VideoSettingsScreen(g, this)), sub(3, '控制…', () => new OptionsListScreen(g, this, '按键控制', 'controls')), sub(4, '语言…', null), sub(5, '聊天设置…', null), sub(6, '资源包…', () => new ResourcePacksScreen(g, this)), sub(7, '辅助功能设置…', () => new OptionsListScreen(g, this, '辅助功能设置', 'access')), sub(8, '遥测数据…', () => new TelemetryScreen(g, this)), sub(9, '制作人员名单与致谢…', () => creditsRoll(g, this)), {
      x: cx - 100,
      y: u.h - 51,
      w: 200,
      h: 20,
      label: '关于…',
      tip: ['作者：I_Ice冰冰冰 · deepseek', 'Voxel 网页版的介绍与作者 B 站主页'],
      onClick: () => g.ui.open(new AboutScreen(g, this))
    }, {
      x: cx - 100,
      y: u.h - 27,
      w: 200,
      h: 20,
      label: '完成',
      onClick: () => this.done()
    }];
  }
  done() {
    this.game.saveSettings();
    this.game.ui.open(this.parent);
  }
  onEsc() {
    this.done();
  }
}
// 选项 → 制作人员名单与致谢: the credits roll (dims.js CreditsScreen) - the button opened 游戏说明 (players' feedback
// 11-01 to 11-03, 4+). As vanilla's from the options: without the End poem; and a click or a tap goes back (a phone has
// no Esc, and the whole roll takes minutes)
function creditsRoll(g, parent) {
  const sc = new CreditsScreen(g, () => g.ui.open(parent)),
    L = sc.lines,
    i = L.findIndex(l => l.t === '============');
  if (i > 9) sc.lines = [...L.slice(0, 9), ...L.slice(i - 1)]; // (the blank lines and the logo, then the credits)
  sc.pauses = g.state === 'play';
  sc.onEsc = () => sc.finish();
  sc.mouseDown = () => sc.finish();
  return sc;
}

// vanilla OptionsSubScreen: header title, OptionsList (rows of two 150-wide buttons, 25 tall) on the list background, 完成
class OptionsListScreen extends MenuScreen {
  constructor(game, parent, title, page) {
    super(game, title);
    this.parent = parent;
    this.page = page;
    this.pauses = game.state === 'play';
    this.titleY = 12;
    this.scroll = 0;
  }
  options() {
    var _s$fovEffects3;
    const s = this.game.settings,
      g = this.game;
    const sl = (label, val, set, wide) => ({
      slider: true,
      wide,
      value: val,
      label,
      onChange: v => {
        set(v);
        g.applySettings();
        g.saveSettings();
      }
    });
    const bt = (label, fn, extra) => ({
      label,
      onClick: () => {
        fn();
        g.applySettings();
        g.saveSettings();
      },
      ...extra
    });
    const onoff = v => v ? '开' : '关';
    // vanilla accessibility: how much flying, sprinting and drawing a bow change the field of view
    if (this.page === 'access') return [bt(() => '旁白：' + onoff(s.narration !== false), () => s.narration = !(s.narration !== false), {
      tip: ['用键盘操作界面（Tab 切槽组、方向键移动、Enter 点击）时，把当前槽位念出来', '用浏览器自带的语音合成，系统里要有中文语音']
    }), sl(() => {
      var _s$fovEffects, _s$fovEffects2;
      return '视场角效果：' + (((_s$fovEffects = s.fovEffects) !== null && _s$fovEffects !== void 0 ? _s$fovEffects : 1) > 0 ? Math.round(((_s$fovEffects2 = s.fovEffects) !== null && _s$fovEffects2 !== void 0 ? _s$fovEffects2 : 1) * 100) + '%' : '关');
    }, (_s$fovEffects3 = s.fovEffects) !== null && _s$fovEffects3 !== void 0 ? _s$fovEffects3 : 1, v => s.fovEffects = Math.round(v * 20) / 20, true)];
    if (this.page === 'sound') return [sl(() => '主音量：' + (s.volume > 0 ? Math.round(s.volume * 100) + '%' : '关'), s.volume, v => s.volume = v, true), bt(() => '显示字幕：' + onoff(!!s.subtitles), () => s.subtitles = !s.subtitles, {
      tip: ['在屏幕右下角用文字列出听到的声音和方向']
    })];
    // changing one of the options a preset sets makes the preset "custom"
    const own = fn => v => {
      s.preset = 'custom';
      fn(v);
    };
    // (maxFps 0 is 60 on a 90/120 Hz phone or tablet, -1 the display's own rate there - perf.js FramePacer.playLimit)
    const fpsLabel = () => '最大帧率：' + (s.maxFps > 0 ? s.maxFps + ' fps' : s.maxFps !== -1 && this.game.pacer && this.game.pacer.auto60 ? '自动（60 fps）' : '无限制');
    return [bt(() => '画质预设：' + (PRESET_NAMES[s.preset] || '自定义') + (s.preset === 'auto' && s.autoPreset ? '（' + PRESET_NAMES[s.autoPreset] + '）' : ''), () => {
      const order = ['auto', 'low', 'medium', 'high', 'ultra'];
      applyPreset(g, order[(order.indexOf(s.preset) + 1) % order.length]);
    }, {
      tip: ['自动：按设备性能选择（' + TouchDevice.name + '）', '低 / 中 / 高 / 极高：渲染距离、分辨率、云、图形品质']
    }), bt(() => '图形品质：' + (s.graphics === 'fast' ? '流畅' : '高品质'), own(() => {
      s.graphics = s.graphics === 'fast' ? 'fancy' : 'fast';
      g.graphicsChanged();
    }), {
      tip: ['流畅：树叶不透明，相邻树叶之间的面不绘制', '省显存和显卡，森林里更流畅']
    }), bt(() => '光影：' + FX_NAMES[s.shaders || 0] + (g.renderer.fx && !g.renderer.fx.ok ? '（不支持）' : ''), () => {
      if (g.renderer.fx && g.renderer.fx.ok) s.shaders = ((s.shaders || 0) + 1) % FX_NAMES.length;
    }, {
      tip: ['关 / 低 / 中 / 高 / 极限：实时阴影、水面反射、体积光等']
    }), bt(() => '渲染分辨率：' + Math.round(s.resScale * 100) + '%', own(() => {
      s.resScale = s.resScale >= 1 ? 0.5 : s.resScale + 0.25;
    })), sl(() => '渲染距离：' + s.renderDist + '个区块', (s.renderDist - 2) / 14, own(v => s.renderDist = Math.round(2 + v * 14)), true),
    // vanilla: 10 - 260 in steps of 10, the top end is "unlimited"
    sl(fpsLabel, s.maxFps > 0 ? (s.maxFps - 10) / 250 : 1, v => {
      const f = Math.round(v * 25) * 10 + 10;
      s.maxFps = f >= 260 ? s.maxFps === -1 ? -1 : 0 : f;
    }), bt(() => '垂直同步：' + onoff(s.vsync !== false), () => s.vsync = s.vsync === false, {
      tip: ['开：帧与显示器刷新同步，不撕裂', '关：帧率可超过刷新率（浏览器需带 --disable-gpu-vsync 启动才能显示出来）']
    }), bt(() => '动态分辨率：' + onoff(s.dynRes), own(() => s.dynRes = !s.dynRes), {
      tip: ['显卡跟不上时自动降低渲染分辨率（最低 50%），恢复后再调回']
    }), bt(() => '云：' + (s.clouds ? '高品质' : '关'), own(() => s.clouds = !s.clouds)), bt(() => '改进雾效：' + onoff(s.improvedFog !== false), own(() => s.improvedFog = !(s.improvedFog !== false)), {
      tip: ['雾色在地平线处与天空融合，远处的山不再顶着一层色带', '和「改进透明」各管各的；流畅画质下默认关']
    }), bt(() => '改进透明：' + onoff(s.improvedTransparency !== false), own(() => s.improvedTransparency = !(s.improvedTransparency !== false)), {
      tip: ['半透明方块、水与云跟雾一起淡出', '两个都开时云也融进雾里；流畅画质下默认关']
    }), sl(() => '亮度：' + (s.gamma < 0.01 ? '昏暗' : s.gamma > 0.99 ? '明亮' : Math.round(s.gamma * 100) + '%'), s.gamma, v => s.gamma = v), bt(() => '界面尺寸：' + (s.guiScale || '自动'), () => {
      s.guiScale = (s.guiScale + 1) % 5;
      setTimeout(() => g.ui.resize(), 0);
    }), fsSupported() ? bt(() => '全屏：' + onoff(!!fsElement()), () => toggleFullscreen()) : bt('全屏：不支持', () => {}, {
      enabled: false,
      tip: ['这个浏览器不支持网页全屏']
    }), bt(() => '视角摇晃：' + onoff(s.bobbing), () => s.bobbing = !s.bobbing), bt('平滑光照：开', () => {}, {
      enabled: false
    }), bt('复制性能报告', () => copyText(PerfMon.report(g, null, 0)).then(ok => g.ui.message(ok ? '性能报告已复制到剪贴板' : '无法写入剪贴板，报告已输出到浏览器控制台', '#FFFF55')), {
      tip: ['复制最近 240 帧的帧时间、内存和设备信息', '游戏中按 F3 + L 记录 10 秒的完整报告']
    })];
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    this.top = 33;
    this.bottom = u.h - 33;
    const rows = [],
      opts = this.options();
    for (let i = 0; i < opts.length;) {
      const o = opts[i];
      if (o.wide) {
        rows.push([Object.assign(o, {
          x: cx - 155,
          w: 310
        })]);
        i++;
        continue;
      }
      const r = [Object.assign(o, {
        x: cx - 155,
        w: 150
      })];
      if (opts[i + 1] && !opts[i + 1].wide) r.push(Object.assign(opts[i + 1], {
        x: cx + 5,
        w: 150
      }));
      rows.push(r);
      i += r.length;
    }
    this.rows = rows;
    this.doneBtn = {
      x: cx - 100,
      y: u.h - 27,
      w: 200,
      h: 20,
      label: '完成',
      onClick: () => this.back()
    };
    this.place();
  }
  place() {
    const list = [];
    const maxScroll = Math.max(0, this.rows.length * 25 + 4 - (this.bottom - this.top));
    this.scroll = clamp(this.scroll, 0, maxScroll);
    this.rows.forEach((r, i) => {
      const y = this.top + 4 - this.scroll + i * 25 + 2;
      for (const w of r) {
        w.y = y;
        w.h = 20;
        if (y >= this.top && y + 20 <= this.bottom) list.push(w);
      }
    });
    this.widgets = [...list, this.doneBtn];
  }
  back() {
    this.game.saveSettings();
    this.game.ui.open(this.parent);
  }
  drawExtra(ui) {
    ui.listBackground(this.top, this.bottom);
  }
  wheel(ui, dy) {
    this.scroll += Math.sign(dy) * 25;
    this.place();
  }
  onEsc() {
    this.back();
  }
}

// vanilla PauseScreen grid (rows of 204 / 98+98, padding-top 50, aligned at 1/4 of the screen)
class PauseScreen extends MenuScreen {
  constructor(game) {
    super(game, '游戏菜单');
    this.pauses = true;
    this.titleY = 40;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      g = this.game,
      y = Math.floor((u.h - 166) / 4) + 50;
    // in a room the right of the fourth row is 房间…; the game mode (owner, members, administrators) gets a row of its
    // own under it - both sat on the same place and the mode button, first in the list, took every click (10-31)
    const room = !!(g.net && g.net.room),
      roomMode = room && (g.net.opLevel | 0) >= 2;
    this.widgets = [{
      x: cx - 102,
      y,
      w: Companion.shown ? 150 : 204,
      h: 20,
      label: '回到游戏',
      onClick: () => g.ui.close()
    },
    // (the AI companion, companion.js - only where the service has it on)
    !Companion.shown ? null : {
      x: cx + 52,
      y,
      w: 50,
      h: 20,
      label: () => fitText(Companion.name, 44),
      tip: ['AI 伙伴的设置（和它聊天按 V）'],
      onClick: () => g.ui.open(new CompanionScreen(g, this))
    }, {
      x: cx - 102,
      y: y + 24,
      w: 98,
      h: 20,
      label: '进度',
      onClick: () => g.ui.open(new AdvancementsScreen(g, this))
    }, {
      x: cx + 4,
      y: y + 24,
      w: 98,
      h: 20,
      label: '统计信息',
      onClick: () => g.ui.open(new StatsScreen(g, this))
    }, {
      x: cx - 102,
      y: y + 48,
      w: 98,
      h: 20,
      label: '游戏说明',
      onClick: () => g.ui.open(new HelpScreen(g, this))
    }, {
      x: cx + 4,
      y: y + 48,
      w: 98,
      h: 20,
      label: '反馈问题',
      tip: ['遇到 bug、卡顿，或者有建议，发给我们（会附上现在的画面）'],
      onClick: () => g.ui.open(new FeedbackScreen(g, this, feedbackShot(g)))
    }, room && !roomMode ? null : {
      x: roomMode ? cx - 102 : cx + 4,
      y: roomMode ? y + 96 : y + 72,
      w: roomMode ? 204 : 98,
      h: 20,
      label: () => '模式：' + MODE_NAMES[g.mode],
      enabled: !!g.cheats || !!g.net,
      tip: g.cheats || g.net ? ['生存 → 创造 → 旁观（也可按 F3 + F4）'] : ['需要开启“允许命令”'],
      onClick: () => g.requestMode(MODE_NEXT[g.mode])
    }, {
      x: cx - 102,
      y: y + 72,
      w: 98,
      h: 20,
      label: '选项…',
      onClick: () => g.ui.open(new OptionsScreen(g, this))
    }, g.net && g.net.room ? {
      x: cx + 4,
      y: y + 72,
      w: 98,
      h: 20,
      label: '房间…',
      tip: ['邀请朋友、看在场的玩家；房主可以踢人、封禁、禁言'],
      onClick: () => g.ui.open(new RoomScreen(g, this))
    } : null, {
      x: cx - 102,
      y: y + (roomMode ? 120 : 96),
      w: 204,
      h: 20,
      label: '保存并退回到标题屏幕',
      onClick: () => g.quitToTitle()
    }].filter(Boolean);
  }
  onEsc() {
    this.game.ui.close();
  }
}
const MODE_NAMES = {
  survival: '生存',
  creative: '创造',
  spectator: '旁观'
};
const MODE_NEXT = {
  survival: 'creative',
  creative: 'spectator',
  spectator: 'survival'
};
class AdvancementsScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '进度');
    this.parent = parent;
    this.pauses = true;
    this.bgDim = 0.75;
    this.titleY = 16;
  }
  layout() {
    const u = this.game.ui;
    this.widgets = [{
      x: u.w / 2 - 100,
      y: u.h - 28,
      w: 200,
      h: 20,
      label: '完成',
      onClick: () => this.game.ui.open(this.parent)
    }];
  }
  drawExtra(ui) {
    const c = ui.ctx,
      keys = Object.keys(ADVANCEMENTS);
    const done = keys.filter(k => this.game.adv[k]).length;
    Font.center(c, `已完成 ${done} / ${keys.length}`, ui.w / 2, 28, '#AAAAAA');
    // (scrolled by the wheel, or a finger through it: on a tablet the list ran off the bottom - feedback 11-01)
    const cols = 2,
      cw = 150,
      x0 = ui.w / 2 - cw,
      top = 40,
      bot = ui.h - 32,
      rows = Math.ceil(keys.length / cols);
    this.maxScroll = Math.max(0, rows * 20 + 4 - (bot - top));
    this.scroll = clamp(this.scroll || 0, 0, this.maxScroll);
    c.save();
    c.beginPath();
    c.rect(0, top, ui.w, bot - top);
    c.clip();
    keys.forEach((k, i) => {
      const x = x0 + i % cols * cw,
        y = top + 2 + Math.floor(i / cols) * 20 - this.scroll;
      if (y > bot || y + 18 < top) return;
      const got = !!this.game.adv[k];
      c.fillStyle = got ? 'rgba(40,120,40,0.6)' : 'rgba(0,0,0,0.5)';
      c.fillRect(x + 2, y, cw - 4, 18);
      ui.drawItem({
        id: item(ADVANCEMENTS[k][1]),
        count: 1
      }, x + 4, y + 1);
      Font.draw(c, ADVANCEMENTS[k][0], x + 24, y + 5, got ? '#FFFF55' : '#808080');
    });
    c.restore();
  }
  wheel(ui, dy) {
    this.scroll = clamp((this.scroll || 0) + Math.sign(dy) * 20, 0, this.maxScroll || 0);
  }
  onEsc() {
    this.game.ui.open(this.parent);
  }
}
// ---------------------------------------------------------------------------
// 统计信息 (vanilla's StatisticsScreen): the three tabs of the vanilla screen -
//   通用: the custom counters / distances / play time, in two columns
//   物品: every item the game has, with 开采 / 用坏 / 合成 / 使用 / 拾起 / 丢弃; the column clicked sorts
//   生物: killed / killed by
// The wheel (or a finger) scrolls, the tabs are clicked or reached with Tab, and the screen keeps what was
// chosen (a reopening shows the same tab and scroll - the screen is new each time: the game keeps them).
// ---------------------------------------------------------------------------
const STAT_TAB_NAMES = ['通用', '物品', '生物'];
class StatsScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '统计信息');
    this.parent = parent;
    this.pauses = true;
    this.bgDim = 0.75;
    this.titleY = 8;
    this.tab = (StatsScreen.remember && StatsScreen.remember.tab) || 0;
    this.scroll = (StatsScreen.remember && StatsScreen.remember.scroll) || 0;
    this.sortCol = (StatsScreen.remember && StatsScreen.remember.sortCol) || 'used';
    this.rows = [];
    this.maxScroll = 0;
    this.area = {
      x: 0,
      y: 0,
      w: 0,
      h: 0
    };
    this.tabRects = [];
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      W = Math.min(u.w - 20, 420);
    this.area = {
      x: Math.floor(cx - W / 2),
      y: 48,
      w: W,
      h: u.h - 48 - 34
    };
    // the three tabs along the top (vanilla's own words)
    const tw = Math.floor((W - 8) / 3);
    this.tabRects = STAT_TAB_NAMES.map((n, i) => ({
      x: this.area.x + 4 + i * tw,
      y: 26,
      w: tw - 2,
      h: 18,
      label: n,
      act: () => this.setTab(i)
    }));
    this.widgets = [{
      x: cx - 100,
      y: u.h - 28,
      w: 200,
      h: 20,
      label: '完成',
      onClick: () => this.back()
    }];
    this.build();
  }
  back() {
    StatsScreen.remember = {
      tab: this.tab,
      scroll: this.scroll,
      sortCol: this.sortCol
    };
    this.game.ui.open(this.parent);
  }
  setTab(i) {
    if (this.tab === i) return;
    Sound.click();
    this.tab = i;
    this.scroll = 0;
    this.build();
  }
  // the rows of the chosen tab, and how far the list scrolls
  build() {
    const g = this.game;
    if (this.tab === 0) this.rows = Stats.general(g).map(r => ({
      h: 11,
      r
    }));else if (this.tab === 1) {
      const list = Stats.items(g);
      const col = this.sortCol;
      list.sort((a, b) => (b[col] || 0) - (a[col] || 0) || String(a.name).localeCompare(String(b.name), 'zh'));
      this.rows = list.map(r => ({
        h: 12,
        r
      }));
    } else this.rows = Stats.mobs(g).map(r => ({
      h: 12,
      r
    }));
    const total = this.rows.reduce((s, x) => s + x.h, 0);
    this.maxScroll = Math.max(0, total - this.area.h + 4);
    this.scroll = clamp(this.scroll || 0, 0, this.maxScroll);
  }
  // the wheel scrolls the list (a mouse notch is 100 px in the browser: one notch is a few rows)
  wheel(ui, dy) {
    this.scroll = clamp((this.scroll || 0) + Math.sign(dy) * 22, 0, this.maxScroll || 0);
  }
  // touch (touch.js): a finger drags the list
  scrollPx(d) {
    this.scroll = clamp((this.scroll || 0) - d, 0, this.maxScroll || 0);
  }
  mouseDown(ui, mx, my, b) {
    if (b === 0) for (const t of this.tabRects) if (ui.hit(t, mx, my)) {
      t.act();
      return;
    }
    // the item tab's header sorts (vanilla: a click on 开采 / 合成 / 使用 ...)
    if (this.tab === 1 && this.headerCols) for (const h of this.headerCols) if (ui.hit(h, mx, my)) {
      Sound.click();
      this.sortCol = h.col;
      this.scroll = 0;
      this.build();
      return;
    }
    super.mouseDown(ui, mx, my, b);
  }
  drawExtra(ui) {
    const c = ui.ctx,
      a = this.area,
      g = this.game;
    // the tabs (the chosen one lit, as vanilla's button row)
    this.tabRects.forEach((t, i) => {
      const on = this.tab === i;
      c.fillStyle = on ? 'rgba(90,140,220,0.55)' : 'rgba(0,0,0,0.45)';
      c.fillRect(t.x, t.y, t.w, t.h);
      c.fillStyle = on ? 'rgba(170,210,255,0.95)' : 'rgba(255,255,255,0.18)';
      c.fillRect(t.x, t.y, t.w, 1);
      c.fillRect(t.x, t.y + t.h - 1, t.w, 1);
      c.fillRect(t.x, t.y + 1, 1, t.h - 2);
      c.fillRect(t.x + t.w - 1, t.y + 1, 1, t.h - 2);
      Font.center(c, t.label, t.x + t.w / 2, t.y + 5, on ? '#FFFFFF' : '#A0A0A0');
    });
    // the list
    c.save();
    c.beginPath();
    c.rect(a.x, a.y, a.w, a.h);
    c.clip();
    const top = a.y - (this.scroll || 0);
    let y = top;
    if (this.tab === 0) this.drawGeneral(ui, y);else if (this.tab === 1) y = this.drawItems(ui, y);else this.drawMobs(ui, y);
    c.restore();
    // (a bar on the right when the list goes past the box)
    if (this.maxScroll > 0) {
      const h = a.h - 4,
        bh = Math.max(14, Math.round(h * a.h / (a.h + this.maxScroll))),
        f = clamp(this.scroll / this.maxScroll, 0, 1);
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(a.x + a.w - 4, a.y + 2, 3, h);
      c.fillStyle = 'rgba(255,255,255,0.55)';
      c.fillRect(a.x + a.w - 4, a.y + 2 + Math.round((h - bh) * f), 3, bh);
    }
    // (what the tab is: vanilla says how many are listed)
    if (this.tab === 1) Font.center(c, fitText('共 ' + this.rows.length + ' 种物品 · 点表头可按那一列排序', ui.w - 8), ui.w / 2, ui.h - 40, '#909090');else if (this.tab === 2) Font.center(c, fitText('共 ' + this.rows.length + ' 种生物', ui.w - 8), ui.w / 2, ui.h - 40, '#909090');
  }
  // 通用: two columns of "name ..... value" (vanilla's own layout)
  drawGeneral(ui, y) {
    const c = ui.ctx,
      a = this.area,
      half = Math.ceil(this.rows.length / 2);
    this.rows.forEach((row, i) => {
      const col = i < half ? 0 : 1,
        k = i % half;
      const x = a.x + 6 + col * Math.floor(a.w / 2),
        w = Math.floor(a.w / 2) - 12,
        yy = y + k * row.h;
      if (yy + row.h < a.y || yy > a.y + a.h) return;
      const name = fitText(row.r.name, w - 54);
      Font.draw(c, name, x, yy, '#D8D8D8');
      const t = row.r.text,
        tw = Font.width(t);
      Font.draw(c, t, x + w - tw, yy, row.r.value ? '#FFFF55' : '#707070');
    });
  }
  // 物品: a header row that sorts, then one line an item
  drawItems(ui, y) {
    const c = ui.ctx,
      a = this.area,
      x0 = a.x + 4,
      nameW = Math.max(70, Math.floor(a.w * 0.42)),
      cols = STAT_ITEM_TYPES,
      colW = Math.max(28, Math.floor((a.w - nameW - 12) / cols.length));
    // the header (kept for the click test)
    this.headerCols = [];
    Font.draw(c, '物品', x0 + 20, y, '#FFFFFF');
    cols.forEach((t, i) => {
      const x = x0 + nameW + i * colW,
        on = this.sortCol === t;
      const label = fitText(STAT_TYPE_CN[t], colW - 2);
      Font.draw(c, label, x + colW - Font.width(label) - 2, y, on ? '#FFFFFF' : '#909090');
      if (on) {
        c.fillStyle = 'rgba(255,255,255,0.25)';
        c.fillRect(x + colW - Font.width(label) - 4, y + 9, Font.width(label) + 2, 1);
      }
      this.headerCols.push({
        x,
        y: y - 2,
        w: colW,
        h: 12,
        col: t
      });
    });
    let yy = y + 13;
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.fillRect(a.x + 4, yy - 3, a.w - 8, 1);
    for (const row of this.rows) {
      const r = row.r;
      if (yy + row.h < a.y - 12 || yy > a.y + a.h + 12) {
        yy += row.h;
        continue;
      }
      ui.drawItem({
        id: r.id,
        count: 1
      }, x0, yy - 2);
      Font.draw(c, fitText(r.name, nameW - 22), x0 + 20, yy, '#D8D8D8');
      cols.forEach((t, i) => {
        const v = r[t] || 0;
        if (!v) return;
        const x = x0 + nameW + i * colW,
          s = Stats.fmt(v);
        Font.draw(c, s, x + colW - Font.width(s) - 2, yy, '#FFFF55');
      });
      yy += row.h;
    }
    return yy;
  }
  // 生物: killed / killed by
  drawMobs(ui, y) {
    const c = ui.ctx,
      a = this.area,
      x0 = a.x + 6,
      nameW = a.w - 100;
    Font.draw(c, '生物', x0, y, '#FFFFFF');
    const k1 = '击杀',
      k2 = '被击杀';
    Font.draw(c, k2, x0 + a.w - 8 - Font.width(k2) - 2, y, '#909090');
    Font.draw(c, k1, x0 + a.w - 8 - 44 - Font.width(k1) - 2, y, '#909090');
    let yy = y + 13;
    c.fillStyle = 'rgba(255,255,255,0.14)';
    c.fillRect(a.x + 4, yy - 3, a.w - 8, 1);
    for (const row of this.rows) {
      const r = row.r;
      if (yy + row.h < a.y - 12 || yy > a.y + a.h + 12) {
        yy += row.h;
        continue;
      }
      Font.draw(c, fitText(r.name, nameW), x0, yy, '#D8D8D8');
      const s1 = r.killed ? Stats.fmt(r.killed) : '',
        s2 = r.killed_by ? Stats.fmt(r.killed_by) : '';
      if (s1) Font.draw(c, s1, x0 + a.w - 8 - 44 - Font.width(s1) - 2, yy, '#FFFF55');
      if (s2) Font.draw(c, s2, x0 + a.w - 8 - Font.width(s2) - 2, yy, '#FF8080');
      yy += row.h;
    }
    return yy;
  }
  onEsc() {
    this.back();
  }
}
class DeathScreen extends MenuScreen {
  constructor(game) {
    super(game, null);
    this.blurBg = false;
    this.bgDim = 0;
    this.pauses = false;
    this.t = performance.now();
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      y = Math.floor(u.h / 4 + 72),
      g = this.game;
    // (hardcore: saved dead, as vanilla leaves - back in, the death screen again, then only to watch. It respawned the
    // player first, and the world opened again with a live survival player: "极限模式死后点标题屏幕能复活")
    const toTitle = () => {
      if (g.hardcore && !g.net && !g.p2pGuest) {
        g.quitToTitle();
        return;
      }
      g.player.health = 20;
      g.player.deathTime = 0;
      g.respawn();
      g.quitToTitle();
    };
    this.widgets = g.hardcore ? [{
      x: cx - 100,
      y,
      w: 200,
      h: 20,
      label: '旁观世界',
      onClick: () => {
        g.respawn();
        g.setMode('spectator', true);
      }
    }, {
      x: cx - 100,
      y: y + 24,
      w: 200,
      h: 20,
      label: '标题屏幕',
      onClick: toTitle
    }] : [{
      x: cx - 100,
      y,
      w: 200,
      h: 20,
      label: '重生',
      onClick: () => g.respawn()
    }, {
      x: cx - 100,
      y: y + 24,
      w: 200,
      h: 20,
      label: '标题屏幕',
      onClick: toTitle
    }];
  }
  draw(ui) {
    const c = ui.ctx;
    // vanilla DeathScreen: fillGradient(0x60500000 -> 0xA0803030)
    const gr = c.createLinearGradient(0, 0, 0, ui.h);
    gr.addColorStop(0, 'rgba(80,0,0,0.376)');
    gr.addColorStop(1, 'rgba(128,48,48,0.627)');
    c.fillStyle = gr;
    c.fillRect(0, 0, ui.w, ui.h);
    c.save();
    c.scale(2, 2);
    Font.center(c, this.game.hardcore ? '游戏结束！' : '你死了！', ui.w / 4, 30, '#FFFFFF');
    c.restore();
    Font.center(c, this.game.deathMsg || '', ui.w / 2, 85, '#FFFFFF');
    const sc = '分数：',
      sv = String(this.game.deathScore || 0),
      sx = ui.w / 2 - Font.width(sc + sv) / 2;
    Font.draw(c, sc, sx, 100, '#FFFFFF');
    Font.draw(c, sv, sx + Font.width(sc), 100, '#FFFF55');
    const ok = performance.now() - this.t > 1000;
    for (const w of this.widgets) {
      w.enabled = ok;
      ui.button(w);
    }
  }
}
class HelpScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '游戏说明');
    this.parent = parent;
    this.pauses = true;
    this.bgDim = 0.8;
    this.bgDirt = parent instanceof TitleScreen;
    this.page = 0;
    this.titleY = 10;
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2;
    this.widgets = [{
      x: cx - 154,
      y: u.h - 26,
      w: 74,
      h: 20,
      label: '< 上一页',
      onClick: () => this.page = Math.max(0, this.page - 1)
    }, {
      x: cx - 76,
      y: u.h - 26,
      w: 152,
      h: 20,
      label: '完成',
      onClick: () => this.game.ui.open(this.parent)
    }, {
      x: cx + 80,
      y: u.h - 26,
      w: 74,
      h: 20,
      label: '下一页 >',
      onClick: () => this.page = Math.min(HELP_PAGES.length - 1, this.page + 1)
    }];
  }
  drawExtra(ui) {
    const c = ui.ctx,
      pg = HELP_PAGES[this.page];
    Font.center(c, `${pg.title}  (${this.page + 1}/${HELP_PAGES.length})`, ui.w / 2, 24, '#FFFF55');
    let y = 40;
    for (const line of pg.lines) {
      if (y > ui.h - 40) break;
      const [k, v] = line.split('|');
      if (v !== undefined) {
        Font.draw(c, k, ui.w / 2 - 150, y, '#FFFFA0');
        Font.draw(c, v, ui.w / 2 - 60, y, '#FFFFFF');
      } else Font.draw(c, k, ui.w / 2 - 150, y, '#E0E0E0');
      y += 11;
    }
  }
  onEsc() {
    this.game.ui.open(this.parent);
  }
}
const HELP_PAGES = [{
  title: '基本操作',
  lines: ['W A S D|移动', '空格|跳跃 / 游泳上浮 / (创造) 双击切换飞行', '左 Shift|潜行（不会从边缘掉落）/ 飞行下降', '左 Ctrl 或 双击 W|疾跑', '鼠标移动|转动视角', '鼠标左键|挖掘方块 / 攻击生物（按住持续挖掘）', '鼠标右键|放置方块 / 使用物品 / 打开容器 / 吃东西 / 拉弓', '鼠标中键|选取方块', '滚轮 / 1-9|切换快捷栏', 'E|打开物品栏', 'Q|丢弃物品 (Ctrl+Q 丢弃一组)', 'F1 / F3 / F5|隐藏界面 / 调试信息 / 切换视角', 'T 或 /|打开聊天与命令', 'Esc|游戏菜单（暂停）']
}, {
  title: '物品栏操作',
  lines: ['左键|拿起 / 放下整组物品', '右键|拿起一半 / 放下一个', 'Shift + 左键|快速移动物品', '按住左键拖动|在多个格子之间平均分配', '按住右键拖动|每个格子放一个', '双击|收集同类物品', '悬停 + 数字键|与快捷栏交换', '悬停 + Q|丢弃物品', '', '创造模式物品栏：点击顶部标签切换分类，', '滚轮滚动；最后一个标签可以搜索物品。', '把物品放到右下角的 X 格可以删除。']
}, {
  title: '触屏操作',
  lines: ['（选项 → 控制… → 触屏操作；手机和平板默认开启）', '左下方向键|移动（按住上键时出现斜向键）', '方向键中间|潜行（点一下切换）', '跳跃键|跳跃 / 游泳上浮 / (创造) 双击切换飞行', '飞行时|跳跃键上升，下方按钮下降', '疾跑键 / 双击上键|疾跑', '在屏幕上拖动|转动视角', '轻点|放置方块 / 使用物品 / 攻击准星对准的生物', '按住不动|挖掘方块（手持食物、弓等则为使用）', '“互动”按钮|与准星对准的生物互动 / 交易', '点 / 按住快捷栏|选择 / 丢弃整组物品', '快捷栏右侧 …|打开物品栏', '物品栏里|点击=左键，长按=右键，双击=快速移动']
}, {
  title: '生存入门',
  lines: ['1. 徒手撸树获得原木，合成木板（在物品栏 2x2 合成格）', '2. 4 个木板合成工作台，右键打开 3x3 合成', '3. 木板竖放 2 个合成木棍，制作木镐', '4. 挖石头获得圆石，制作石镐、熔炉', '5. 煤炭 + 木棍合成火把，照亮洞穴防止怪物生成', '6. 用熔炉把粗铁冶炼成铁锭，制作铁镐与铁甲', '7. 铁镐可以挖掘钻石矿（在 Y<16 的深层）', '', '饥饿值不足时无法疾跑、不能回血，记得吃东西！', '夜晚会生成僵尸、骷髅、苦力怕和蜘蛛。', '摔落、溺水、岩浆、仙人掌都会造成伤害。', '按 Esc → 进度 查看你的成就目标。']
}, {
  title: '常用配方',
  lines: ['工作台|4 木板 (2x2)', '木棍|2 木板竖放', '镐|上排 3 材料 + 中间竖放 2 木棍', '斧 / 锹 / 剑 / 锄|同原版摆法', '熔炉|8 圆石围一圈', '箱子|8 木板围一圈', '火把|煤炭/木炭 在 木棍 上方', '面包|3 小麦横排', 'TNT|火药与沙子交错 (5 火药 + 4 沙子)', '床|3 羊毛 + 3 木板，夜晚右键睡觉跳过黑夜', '弓 / 箭|木棍+线 / 燧石+木棍+羽毛', '桶|3 铁锭 V 形；可装水和熔岩', '盔甲|皮革/铁/钻石，同原版摆法', '其他: 楼梯、台阶、门、梯子、书架、砖块…']
}, {
  title: '玩法机制',
  lines: ['• 平滑光照与环境光遮蔽，火把/荧石/熔岩发光', '• 真实的水与熔岩流动，水遇熔岩生成黑曜石/圆石', '• 沙子与沙砾会受重力下落', '• TNT 与苦力怕爆炸可以破坏地形并连锁引爆', '• 用锄头耕地、种小麦，骨粉催熟；树苗可以长成树', '• 用剪刀剪羊毛，用小麦/种子/胡萝卜引诱并繁殖动物', '• 熔炉冶炼矿石与烹饪食物，获得经验', '• 昼夜循环、月相、星空、云层、雨雪天气；床可跳过夜晚', '• 多种生物群系：平原、森林、桦木林、针叶林、', '  雪原、沙漠、山地、海洋、河流、沙滩', '• 世界自动保存，可在主菜单管理多个存档', '• 三个维度：主世界、下界、末地（各自独立保存）', '• 使用原版音效（声音来自对应方向和距离）', '• 两个箱子并排放置会合成大型箱子（潜行放置则不合并）', '• 选项 → 光影：关 / 低 / 中 / 高 / 极限（实时阴影、水面反射等）']
}, {
  title: '通关路线',
  lines: ['1. 准备铁装备、弓箭、食物，挖到钻石做钻石镐', '2. 用钻石镐挖 10 块以上黑曜石（水浇在熔岩源上）', '3. 黑曜石搭 4x5 门框，打火石点燃 → 进入下界', '4. 在下界找到下界要塞（暗红色砖块的桥与走廊）', '5. 击杀烈焰人获得烈焰棒 → 合成烈焰粉', '6. 击杀末影人获得末影珍珠（别盯着它的眼睛看！）', '7. 末影珍珠 + 烈焰粉 = 末影之眼（准备 12 个以上）', '8. 回主世界向空中扔末影之眼，它会飞向要塞方向', '9. 在眼睛掉落处往下挖，找到要塞里的末地传送门', '10. 把末影之眼放进 12 个框架，跳进传送门', '11. 用弓箭射掉黑曜石柱顶的末地水晶（会治疗末影龙）', '12. 末影龙停在中央传送门上时攻击它的头部', '13. 击败末影龙后跳进返回传送门 → 终末之诗 → 通关！']
}, {
  title: '下界与末地',
  lines: ['• 下界：没有昼夜和水，水会蒸发，床会爆炸', '  坐标与主世界 1:8 对应，传送门会自动建造或连接', '• 恶魂：远程发射火球，用剑或拳头可以把火球打回去', '• 烈焰人：三连发小火球，会点燃你；要塞里有刷怪笼', '• 僵尸猪灵：中立，攻击一只会让附近的同伴一起围攻', '• 岩浆怪：会分裂；末影人：直视会激怒，遇水瞬移', '• 末影珍珠：右键投掷后传送到落点，受到 5 点伤害', '• 末地：床同样会爆炸；掉进虚空会死亡', '• 末影龙 200 生命值：盘旋、俯冲、喷射龙息火球，', '  停在传送门上时喷吐龙息（站在紫雾里会持续掉血）', '• 头部受到全额伤害，身体和翅膀只受到约 1/4 伤害', '• 末地水晶爆炸威力很大，不要近战打它！']
}, {
  title: '村庄与结构',
  lines: ['• 原版地形的世界会生成原版结构：五种风格的村庄、', '  掠夺者前哨站、古城、试炼密室、古迹废墟、沙漠神殿、', '  丛林神庙、沼泽小屋、雪屋、沉船、海底废墟、', '  废弃传送门、废弃矿井、埋藏的宝藏；下界有堡垒遗迹、', '  下界要塞与下界化石', '• 结构里的箱子按原版战利品表生成物品', '• 无业村民会认领附近的工作站（堆肥桶→农民、', '  讲台→图书管理员、高炉→盔甲匠…）', '• 右键有职业的村民打开交易界面：点左侧的交易，', '  材料会自动放好，取走右侧物品即完成交易', '• 交易让村民升级（新手→大师）并解锁新交易', '• 铁傀儡守护村庄，会攻击附近的敌对生物', '• /locate village 查找最近的村庄（或其他结构名）']
}, {
  title: '命令 (按 T 或 /)',
  lines: ['/gamemode creative|survival|切换游戏模式', '/time set day|night|noon|<数值>|设置时间', '/weather clear|rain|设置天气', '/give <物品英文名> [数量]|给予物品，如 /give ender_eye 12', '/tp <x> <y> <z>|传送', '/summon <生物>|生成生物，如 blaze ghast ender_dragon', '/kill|自杀', '/kill @e[type=<生物>]|清除指定实体，如 ender_dragon', '/locate <结构>|查找结构，如 village stronghold fortress', '/tpdim overworld|nether|end|直接前往某个维度', '/spawnpoint|设置重生点为当前位置', '/seed|显示世界种子', '/clear|清空物品栏', '/xp <数量>|获得经验']
}];
class ChatScreen extends MenuScreen {
  constructor(game, prefill = '') {
    super(game, null);
    this.blurBg = false;
    this.bgDim = 0;
    this.isChat = true;
    this.prefill = prefill;
    this.hist = game.chatHistory || (game.chatHistory = []);
    this.hi = this.hist.length;
    game.ui.chatOff = 0;
  }
  // the wheel (or a finger dragged) goes back through the last 100 messages, 7 lines a notch, 1 with shift - like
  // vanilla's ChatScreen.mouseScrolled; there was no scrolling at all (players' feedback 2026-10-31)
  wheel(ui, dy) {
    ui.chatOff = clamp((ui.chatOff || 0) - Math.sign(dy) * (ui.wheelShift ? 1 : 7), 0, Math.max(0, ui.chatRowCount() - 20));
    ui.wheelShift = false;
  }
  layout() {
    const u = this.game.ui,
      send = v => {
        u.close();
        if (v.trim()) {
          this.hist.push(v);
          runCommand(this.game, v.trim());
        }
      };
    // (on a touch screen a 发送 button at the end of the line, and the keyboard's return key reads 发送: iOS players
    // found no way to send - feedback 2026-11-01 12:58)
    const tb = navigator.maxTouchPoints > 0 || typeof touchOn === 'function' && touchOn(this.game),
      bw = tb ? 34 : 0;
    this.widgets = tb ? [{
      x: u.w - 2 - bw,
      y: u.h - 15,
      w: bw,
      h: 14,
      label: '发送',
      onClick: () => send(u.input.value)
    }] : [];
    // (laid out again - the window resized, as Android's on-screen keyboard coming up does - the text typed so far
    // stays: it went back to the prefill, "安卓打字时聊天框文字被清空", feedback 2026-11-01 09:15)
    const v = this.shownOnce && u.input.style.display === 'block' ? u.input.value : this.prefill;
    this.shownOnce = true;
    u.showInput(2, u.h - 14, u.w - 4 - (bw ? bw + 2 : 0), 12, v, send, {
      onEsc: () => u.close(),
      max: 256,
      enter: 'send'
    });
    const el = u.input,
      prev = el.onkeydown;
    el.onkeydown = e => {
      if (e.key === 'ArrowUp' && this.hi > 0) {
        this.hi--;
        el.value = this.hist[this.hi];
        e.preventDefault();
      } else if (e.key === 'ArrowDown') {
        this.hi = Math.min(this.hist.length, this.hi + 1);
        el.value = this.hist[this.hi] || '';
        e.preventDefault();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.complete(el);
      }
      prev(e);
    };
  }
  complete(el) {
    const v = el.value,
      parts = v.split(' ');
    if (parts[0] === '/give' && parts.length === 2) {
      const m = Object.keys(ITEM_KEY).filter(k => k.startsWith(parts[1]));
      if (m.length) el.value = '/give ' + m[0];
    } else if (parts[0] === '/summon' && parts.length === 2) {
      const m = Object.keys(MOB_TYPES).filter(k => k.startsWith(parts[1]));
      if (m.length) el.value = '/summon ' + m[0];
    } else if (parts.length === 1) {
      const m = ['/gamemode', '/time', '/weather', '/give', '/tp', '/summon', '/kill', '/locate', '/tpdim', '/spawnpoint', '/seed', '/clear', '/xp', '/help'].filter(k => k.startsWith(v));
      if (m.length) el.value = m[0] + ' ';
    }
  }
  draw(ui) {
    const c = ui.ctx,
      b = this.widgets[0];
    c.fillStyle = 'rgba(0,0,0,0.5)';
    c.fillRect(2, ui.h - 14, ui.w - 4 - (b ? b.w + 2 : 0), 12);
    if (b) ui.button(b);
  }
}

// leaving a world for the title (single player, a room on the server, a local room) takes its chat along, like vanilla's
// disconnect (the lines typed stay for ↑): a room's messages were still there in the single-player world entered next
// (players' feedback 2026-11-01 10:09)
(() => {
  const st = Game.prototype.startTitle;
  Game.prototype.startTitle = function (...a) {
    if (this.ui) {
      this.ui.chat.length = 0;
      this.ui.chatOff = 0;
    }
    return st.apply(this, a);
  };
})();

// a command as typed, made what a server accepts: runs of spaces outside quotes one space, none at the ends (a taken
// suggestion leaves a space after it; the server's parser refuses "/gamemode creative " and double spaces - the
// command just failed: players' feedback 2026-11-01). Chat stays as typed
function cmdTidy(text) {
  if (!text.startsWith('/')) return text;
  let out = '',
    q = null;
  for (const ch of text.trim()) {
    if (q) {
      out += ch;
      if (ch === q) q = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      q = ch;
      out += ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (!out.endsWith(' ')) out += ' ';
      continue;
    }
    out += ch;
  }
  return out.trim();
}
function runCommand(g, text) {
  text = cmdTidy(text);
  if (g.net) {
    g.net.chat(text);
    return;
  } // on a server: chat and commands are the server's
  const p = g.player,
    ui = g.ui;
  if (!text.startsWith('/')) {
    ui.message('<' + nameOf(g) + '> ' + text);
    return;
  }
  // (vanilla's syntax and most commands: cmdrun.js; /locate and /tpdim still here)
  if (typeof cmdExec === 'function' && !/^\/(locate|tpdim|dimension)\b/.test(text)) {
    cmdExec(g, text);
    return;
  }
  const [cmd, ...a] = text.slice(1).split(/\s+/);
  const err = m => ui.message(m, '#FF5555');
  if (!g.cheats && !['help', 'seed', 'me', 'msg', 'tell', 'w', 'list', 'trigger'].includes(cmd)) return err('未知或不完整的命令，错误见下\n…/' + cmd + '<--[此处]');
  try {
    switch (cmd) {
      case 'help':
        ui.message('可用命令: /gamemode /time /weather /give /tp /summon /kill [@e[type=…]] /locate /tpdim /spawnpoint /seed /clear /xp', '#FFFF55');
        break;
      case 'gamemode':
      case 'gm':
        {
          const m = {
            creative: 'creative',
            c: 'creative',
            1: 'creative',
            survival: 'survival',
            s: 'survival',
            0: 'survival',
            spectator: 'spectator',
            sp: 'spectator',
            3: 'spectator'
          }[a[0]];
          if (!m) return err('用法: /gamemode creative|survival|spectator');
          g.setMode(m);
          break;
        }
      case 'time':
        {
          if (a[0] === 'set' || a[0] === 'add') {
            var _named$a$;
            const named = {
              day: 1000,
              noon: 6000,
              night: 13000,
              midnight: 18000,
              sunrise: 23000,
              sunset: 12000
            };
            let v = (_named$a$ = named[a[1]]) !== null && _named$a$ !== void 0 ? _named$a$ : parseInt(a[1]);
            if (isNaN(v)) return err('用法: /time set day|night|noon|midnight|<数值>');
            if (a[0] === 'set') g.worldTime = Math.floor(g.worldTime / 24000) * 24000 + v;else g.worldTime += v;
            ui.message('时间已设置为 ' + v, '#AAAAAA');
          } else ui.message('当前时间: ' + g.dayTime(), '#AAAAAA');
          break;
        }
      case 'weather':
        {
          if (a[0] === 'clear') {
            g.rainTarget = 0;
            g.weather = 0;
            g.weatherTimer = 24000;
          } else if (a[0] === 'rain' || a[0] === 'thunder') {
            g.rainTarget = 1;
            g.weather = 1;
            g.weatherTimer = 12000;
          } else return err('用法: /weather clear|rain');
          ui.message('天气已更改', '#AAAAAA');
          break;
        }
      case 'give':
        {
          const key = (a[0] || '').replace('minecraft:', '');
          const id = ITEM_KEY[key];
          if (id === undefined) return err('未知物品: ' + key);
          const n = Math.max(1, Math.min(64 * 36, parseInt(a[1]) || 1));
          let left = n;
          while (left > 0) {
            const k = Math.min(left, maxStack(id));
            const r = p.inv.add({
              id,
              count: k,
              dmg: 0
            });
            if (r) {
              g.dropFromPlayer({
                id,
                count: r,
                dmg: 0
              });
            }
            left -= k;
          }
          ui.message(`已将 ${n} 个 [${ITEMS[id].cn}] 给予玩家`, '#AAAAAA');
          break;
        }
      case 'tp':
        {
          const v = a.map((s, i) => s.startsWith('~') ? p.pos[i] + (parseFloat(s.slice(1)) || 0) : parseFloat(s) - (i === 1 ? g.world.minY || 0 : 0));
          if (v.length < 3 || v.some(isNaN)) return err('用法: /tp <x> <y> <z>');
          p.pos = [v[0], v[1], v[2]];
          p.prev = [...p.pos];
          p.vel = [0, 0, 0];
          p.fallDist = 0;
          ui.message(`已传送至 ${v.map((x, i) => (x + (i === 1 ? g.world.minY || 0 : 0)).toFixed(1)).join(', ')}`, '#AAAAAA');
          break;
        }
      case 'summon':
        {
          const t = (a[0] || '').replace('minecraft:', '');
          if (t === 'tnt') {
            g.addEntity(new PrimedTNT(g, Math.floor(p.pos[0]), p.pos[1], Math.floor(p.pos[2])));
            break;
          }
          if (!MOB_TYPES[t] && t !== 'ender_dragon') return err('未知生物: ' + t + '（可用: ' + Object.keys(MOB_TYPES).join(' ') + ' ender_dragon）');
          const d = g.lookDir();
          if (t === 'ender_dragon') {
            g.addEntity(new EnderDragon(g, p.pos[0] + d[0] * 20, p.pos[1] + 15, p.pos[2] + d[2] * 20));
            ui.message('已生成 末影龙', '#AAAAAA');
            break;
          }
          const m = createMob(g, t, p.pos[0] + d[0] * 3, p.pos[1] + 0.5, p.pos[2] + d[2] * 3);
          m.persistent = true;
          g.addEntity(m);
          ui.message('已生成 ' + MOB_TYPES[t].cn, '#AAAAAA');
          break;
        }
      case 'kill':
        {
          const sel = a.join('').replace(/\s/g, '');
          if (sel.startsWith('@e')) {
            const m = sel.match(/type=(?:minecraft:)?([a-z_]+)/);
            let n = 0;
            for (const e of g.entities) {
              if (e.dead || m && e.type !== m[1]) continue;
              if (!m && !(e instanceof Living) && !(e instanceof ItemEntity) && !e.hittable) continue;
              if (e instanceof EnderDragon) {
                if (e.deathTime === 0) {
                  e.health = 0;
                  e.deathTime = 1;
                  Sound.ev('entity.ender_dragon.death', e.pos, 10, 1);
                  n++;
                }
                continue;
              }
              if (e instanceof EndCrystal) {
                e.dead = true;
                n++;
                continue;
              }
              if (e instanceof Living) {
                if (e.deathTime === 0) {
                  e.health = 0;
                  e.die({
                    type: 'void'
                  });
                  n++;
                }
              } else {
                e.dead = true;
                n++;
              }
            }
            ui.message(n ? `已清除 ${n} 个实体` : '没有找到匹配的实体', n ? '#AAAAAA' : '#FF5555');
            break;
          }
          if (g.mode === 'creative') {
            p.health = 0;
            p.die({
              type: 'void'
            });
          } else p.hurt(1000, {
            type: 'void'
          });
          break;
        }
      case 'locate':
        {
          const what = (a[0] === 'structure' ? a[1] : a[0]) || '';
          if (what.includes('stronghold')) {
            const s = g.nearestStronghold();
            if (!s) return err('该维度没有要塞');
            ui.message(`最近的要塞位于 [${s.x}, ~, ${s.z}]（距离 ${Math.round(Math.hypot(s.x - p.pos[0], s.z - p.pos[2]))} 格）`, '#55FF55');
          } else if (what.includes('fortress') && !g.world.gen2) {
            if (g.dim !== 'nether') return err('下界要塞只存在于下界');
            const f = g.world.nearestFortress(p.pos[0], p.pos[2]);
            if (!f) return err('附近没有下界要塞');
            ui.message(`最近的下界要塞位于 [${f.x}, ${f.y}, ${f.z}]（距离 ${Math.round(Math.hypot(f.x - p.pos[0], f.z - p.pos[2]))} 格）`, '#55FF55');
          } else if (what && g.world.gen2 && g.genPool) {
            // vanilla structures (village, bastion_remnant, pillager_outpost, ancient_city, trail_ruins, trial_chambers, ...)
            const name = what.replace('minecraft:', '');
            ui.message('正在查找 ' + name + ' ...', '#AAAAAA');
            g.genPool.request({
              type: 'locate',
              name,
              cx: Math.floor(p.pos[0]) >> 4,
              cz: Math.floor(p.pos[2]) >> 4,
              dim: g.dim
            }, m => {
              if (!m.r) {
                ui.message('附近找不到 ' + name, '#FF5555');
                return;
              }
              g.lastLocate = m.r;
              ui.message(`最近的 ${m.r.name} 位于 [${m.r.x}, ~, ${m.r.z}]（距离 ${Math.round(m.r.d)} 格）`, '#55FF55');
            });
          } else return err('用法: /locate stronghold|fortress|village|bastion_remnant|...');
          break;
        }
      case 'tpdim':
      case 'dimension':
        {
          const d = {
            overworld: 'overworld',
            nether: 'nether',
            the_nether: 'nether',
            end: 'end',
            the_end: 'end'
          }[(a[0] || '').replace('minecraft:', '')];
          if (!d) return err('用法: /tpdim overworld|nether|end');
          if (d === g.dim) return err('你已经在这个维度了');
          if (d === 'end') {
            g.enterEndPortal();
            break;
          }
          if (d === 'nether' || g.dim === 'nether') {
            g.useNetherPortal();
            break;
          }
          g.leaveEnd();
          break;
        }
      case 'spawnpoint':
        p.spawn = [Math.floor(p.pos[0]), Math.floor(p.pos[1]), Math.floor(p.pos[2])];
        p.bedSpawn = false;
        ui.message('已设置重生点', '#AAAAAA');
        break;
      case 'seed':
        ui.message('种子: [' + (g.worldMeta ? g.worldMeta.seed : g.world.seed) + ']', '#FFFFFF');
        break;
      case 'clear':
        p.inv.slots.fill(null);
        ui.message('已清空物品栏', '#AAAAAA');
        break;
      case 'xp':
        g.addXp(parseInt(a[0]) || 0);
        break;
      default:
        err('未知命令。输入 /help 查看帮助');
    }
  } catch (e) {
    err('命令出错: ' + e.message);
  }
}
Game.prototype.setMode = function (m, quiet) {
  const p = this.player,
    prev = this.mode;
  if (m !== prev) this.prevMode = prev;
  this.mode = m;
  // (into spectator: the fall speed of standing on the ground, -0.08, is dropped - it carried the player, now passing
  // through blocks, about 0.07 into the ground, and back in survival or creative the ground they were in no longer
  // held them: they fell into it and choked - "旁观/创造切回生存卡进地里", feedback 11-01 to 11-11)
  if (m === 'spectator') {
    p.flying = true;
    p.noClip = true;
    if (prev !== 'spectator') p.vel[1] = 0;
  } else {
    // out of spectator a little way into the top of a block (less than half a block): stood on it
    if (prev === 'spectator' && p.noClip) {
      const bb = p.box(),
        bs = blockBoxes(this.world, bb[0], bb[1], bb[2], bb[3], bb[4], bb[5], [], p);
      let top = bb[1];
      for (const b of bs) if (bb[0] < b[3] && bb[3] > b[0] && bb[1] < b[4] && bb[4] > b[1] && bb[2] < b[5] && bb[5] > b[2]) top = Math.max(top, b[4]);
      if (top > bb[1] && top - bb[1] < 0.5) {
        const y0 = p.pos[1];
        p.pos[1] = top;
        if (p.collides(p.box())) p.pos[1] = y0;else {
          p.prev[1] = top;
          p.vel[1] = 0;
          p.fallDist = 0;
        }
      }
    }
    p.noClip = false;
    if (m === 'survival') p.flying = false;
    if (prev === 'spectator' && m === 'creative') p.flying = true;
  }
  if (!quiet) this.ui.message('已将自己的游戏模式设置为' + {
    survival: '生存模式',
    creative: '创造模式',
    spectator: '旁观模式'
  }[m], '#AAAAAA');
};

// 「退出游戏」: most places do not let a page close itself (a tab the player opened, the Bilibili app, the Toy page's
// frame) - window.close() did nothing there and the button seemed dead (Android feedback 2026-10-31). In Toy the
// container closes it (toy.closeBrowser); elsewhere the page tries, and if it is still here a moment later, says how
async function quitGame(g) {
  const sc = g.ui.screen;
  if (fsElement()) fsExit();
  try {
    if (typeof Toy !== 'undefined' && (await Promise.race([Toy.inToy(), new Promise(r => setTimeout(() => r(false), 1500))]))) await Promise.race([Toy.closeBrowser(), new Promise(r => setTimeout(r, 1500))]);
  } catch (e) {}
  try {
    window.close();
  } catch (e) {}
  setTimeout(() => {
    if (!document.hidden && g.ui.screen === sc && sc) sc.quitTip = performance.now();
  }, 600);
}

// the page full screen and back. iPhone WebKit has no element full screen at all (only a <video> can), iPads and older
// Safari only the webkit-prefixed one: requestFullscreen called where it is missing threw - telemetry 11-02/03: 878
// devices, the iOS Bilibili app and Safari. Where there is none (or the frame may not: fullscreenEnabled false) the
// 全屏 buttons say so and the key tells the player instead of doing nothing
const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
// Not on an iPad either (IOS_WEBGL, 11-07): the webkit-prefixed call there since 11-06, and iPad sessions that went full
// screen died 3x as often (33.7% vs 10.6% - the page killed and opened again); before, the call failed and none did
function fsSupported() {
  var _document$fullscreenE;
  const de = document.documentElement;
  if (typeof IOS_WEBGL !== 'undefined' && IOS_WEBGL) return false;
  return !!(de.requestFullscreen || de.webkitRequestFullscreen) && ((_document$fullscreenE = document.fullscreenEnabled) !== null && _document$fullscreenE !== void 0 ? _document$fullscreenE : document.webkitFullscreenEnabled) !== false;
}
function fsExit() {
  const ex = document.exitFullscreen || document.webkitExitFullscreen;
  try {
    const r = ex && ex.call(document);
    if (r && r.catch) r.catch(() => {});
  } catch (e) {}
}
function toggleFullscreen() {
  if (fsElement()) {
    fsExit();
    return;
  }
  const de = document.documentElement,
    req = de.requestFullscreen || de.webkitRequestFullscreen;
  const no = () => {
    if (typeof game !== 'undefined' && game.ui) game.ui.message('这个浏览器不支持网页全屏', '#FFFF55');
  };
  if (!req || !fsSupported()) {
    no();
    return;
  }
  const lock = () => {
    if (navigator.keyboard && navigator.keyboard.lock) navigator.keyboard.lock(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape']).catch(() => {});
  };
  try {
    const r = req.call(de);
    if (r && r.then) r.then(lock, () => {});
  } catch (e) {
    no();
  }
}


// ===========================================================================
// 26.4 需求 13-15：钠式视频设置（含光影标签页）与资源包界面
//   · VideoSettingsScreen：常规 / 质量 / 性能 / 高级 / 光影，一页一页的选项，悬停看说明；
//     能改的选项改完立刻生效（applySettings + saveSettings），做不到的明确标「暂不支持」。
//   · 光影：内置 4 档 + 导入的简易包（voxel-shader.json）+ Iris/OptiFine 包（兼容层）；
//     每个包都能「配置」调参数；内置光影的参数接进 shaders.js 的 FX_PARAMS。
//   · 资源包：原版式「可用 / 已选」两栏，导入 zip / 文件夹里的 block、item 贴图，启用后
//     直接改图集（renderer.setLayer）并重建图标；存 localStorage，下次启动自动应用。
// ===========================================================================

// ---- 共用的小画具（圆角面板、换行、按钮） -------------------------------------------------
function vuiRound(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function vuiBox(c, x, y, w, h, r, fill, stroke, lw) {
  vuiRound(c, x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw || 1;
    c.stroke();
  }
}
// 按像素宽度折行（中文逐字断，英文尽量在空格处断），最多 maxLines 行，超出的用 … 收尾
function vuiWrap(text, maxW, maxLines) {
  const all = [];
  for (const para of String(text == null ? '' : text).split('\n')) {
    let cur = '';
    for (const ch of para) {
      if (!cur || Font.width(cur + ch) <= maxW) {
        cur += ch;
        continue;
      }
      const sp = cur.lastIndexOf(' ');
      if (sp > cur.length * 0.55) {
        all.push(cur.slice(0, sp));
        cur = cur.slice(sp + 1) + ch;
      } else {
        all.push(cur);
        cur = ch;
      }
    }
    all.push(cur);
  }
  if (all.length <= maxLines) return all;
  const out = all.slice(0, maxLines);
  let last = out[maxLines - 1];
  while (last && Font.width(last + '…') > maxW) last = last.slice(0, -1);
  out[maxLines - 1] = last + '…';
  return out;
}
// 超宽的文字截断加 …
function vuiFit(text, maxW) {
  text = String(text == null ? '' : text);
  if (Font.width(text) <= maxW) return text;
  let s = text;
  while (s.length > 1 && Font.width(s + '…') > maxW) s = s.slice(0, -1);
  return s + '…';
}
// 文字画在整数像素上，和游戏里别的文字一样带阴影
function vuiText(c, text, x, y, color, shadow) {
  Font.draw(c, String(text == null ? '' : text), Math.round(x), Math.round(y), color || '#FFFFFF', shadow !== false);
}
// 通用按钮（标签按钮 / 页脚按钮 / 行内小按钮）。hover 由调用方算好
function vuiDrawBtn(c, b, hover) {
  const en = b.enabled !== false;
  let fill = '#333742',
    edge = '#565c68';
  if (b.style === 'primary') {
    fill = hover && en ? '#3f7fe6' : '#2f66c9';
    edge = hover && en ? '#9fc3ff' : '#6b9ae8';
  } else if (b.style === 'danger') {
    fill = hover && en ? '#a13a3a' : '#7a2c2c';
    edge = '#b05a5a';
  } else if (b.style === 'ghost') {
    fill = hover && en ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.04)';
    edge = hover && en ? '#9fb6e8' : '#4a505c';
  } else if (hover && en) {
    fill = '#484e5a';
    edge = '#8a93a3';
  }
  if (!en) {
    fill = '#25272c';
    edge = '#3a3d43';
  }
  vuiBox(c, b.x, b.y, b.w, b.h, 3, fill, edge, 1);
  if (b.label !== undefined) {
    const s = typeof b.label === 'function' ? b.label() : b.label;
    Font.center(c, vuiFit(s, b.w - 8), b.x + b.w / 2, b.y + (b.h - 8) / 2, en ? '#FFFFFF' : '#7c8087');
  }
  if (b.hot) {
    c.strokeStyle = '#FFFFFF';
    c.lineWidth = 2;
    vuiRound(c, b.x - 2, b.y - 2, b.w + 4, b.h + 4, 5);
    c.stroke();
  }
}
// 生成一个隐藏的 <input type=file>，选完就删掉；回调拿到 File 数组
function vuiPickFiles(accept, multiple, cb, directory) {
  const inp = document.createElement('input');
  inp.type = 'file';
  if (accept) inp.accept = accept;
  if (multiple) inp.multiple = true;
  if (directory) {
    inp.setAttribute('webkitdirectory', '');
    inp.setAttribute('directory', '');
  }
  inp.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;';
  inp.onchange = () => {
    const fs = Array.from(inp.files || []);
    inp.remove();
    cb(fs);
  };
  document.body.appendChild(inp);
  inp.click();
}

// ---- 光影包仓库 + Iris / OptiFine 的 shaders.properties 解析 ------------------------------
const V_SHADER_BUILTIN_DESC = {
  1: '无阴影，只保留调色、天空与雾；最流畅。',
  2: '1024 阴影 + TAA；画质与帧率均衡。',
  3: '2048 阴影、体积光、水面反射（参考画质）。',
  4: '更多采样：8 次阴影过滤、16 次体积光采样；最吃显卡。'
};
const V_SHADER_BUILTIN_SUB = {
  1: '内置 · 无阴影，最流畅',
  2: '内置 · 1024 阴影 + TAA',
  3: '内置 · 2048 阴影 + 体积光 + 水面反射',
  4: '内置 · 8 次阴影采样 + 16 次体积光'
};
function vuiTextDecode(u8) {
  try {
    return new TextDecoder('utf-8').decode(u8);
  } catch (e) {
    try {
      return fflate.strFromU8(u8);
    } catch (e2) {
      return '';
    }
  }
}
// shaders.properties：一行一个 key=value，# 或 ! 开头是注释
function vuiParseProps(text) {
  const out = {};
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#' || line[0] === '!') continue;
    const i = line.indexOf('=');
    if (i < 0) continue;
    const k = line.slice(0, i).trim(),
      v = line.slice(i + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}
// lang / *.lang：一行一个 key=value，处理 \n 转义
function vuiParseLang(text) {
  const out = {};
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const i = line.indexOf('=');
    if (i <= 0) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/\\n/g, '\n');
  }
  return out;
}
function vuiStripExt(name) {
  return String(name || '').replace(/^.*[\\/]/, '').replace(/\.(zip|json)$/i, '');
}
function vuiShaderId() {
  return 'imp:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
// 一些 Iris 包把阴影分辨率写成 1..4 的档位或像素数：归到 0 / 512 / 1024 / 2048
function irisShadowRes(v) {
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return 0;
  if (n <= 8) return n >= 4 ? 2048 : n >= 3 ? 1024 : n >= 2 ? 512 : 0;
  return n >= 1536 ? 2048 : n >= 768 ? 1024 : 512;
}
// 从选项名猜它对应内置管线的哪个参数；猜不出来的只保存，不改画面
function irisMapKind(id) {
  const k = String(id).toLowerCase();
  if (/^vl$|volumetric|light.?shaft|god.?ray/.test(k)) return 'vl';
  if (/shadow.*(distance|dist|range)/.test(k) || k === 'shadowdistance') return 'shadowDist';
  if (/shadow.*(resolution|size|map|quality)/.test(k) || k === 'shadowres') return 'shadow';
  if (/shadow.*(sample|filter|taps|soft)/.test(k)) return 'taps';
  if (/shadow.*(strength|intensity|darkness|opacity)/.test(k)) return 'shadowStrength';
  if (/^(taa|temporal.*(aa|antialias)?|antialias(ing)?|aa)$/.test(k) || /antialias/.test(k)) return 'antialias';
  if (/^(clouds?|cloudquality|cloudsquality)$/.test(k)) return 'clouds';
  if (/water.*(reflect|ssr)|^ssr$|reflections?/.test(k)) return 'ssr';
  if (/bloom/.test(k)) return 'bloom';
  if (/saturation/.test(k)) return 'saturation';
  if (/exposure|brightness/.test(k)) return 'exposure';
  if (/vignette/.test(k)) return 'vignette';
  if (/fog.*(density|amount|strength|mult|thick)|fogdensity/.test(k)) return 'fog';
  if (/specular|highlight/.test(k)) return 'specular';
  return null;
}
// Iris 选项的值 → 内置管线参数的近似值。识别不了的返回 null（只保存）
function irisToEngine(kind, v, o) {
  const d = Number(o.def),
    n = Number(v),
    str = String(v).toLowerCase(),
    base = isFinite(d) && d !== 0 ? d : 1,
    rel = (lo, hi, fallback) => isFinite(n) ? clamp(Math.round(n / base * 100 / 5) * 5, lo, hi) : fallback,
    on = v === 1 || v === true || n > 0 || /^(true|on|yes|fancy|high|ultra|enabled|1)$/.test(str);
  switch (kind) {
    case 'shadowDist':
      return ['shadowDist', rel(50, 150, 100)];
    case 'shadow':
      return ['shadow', irisShadowRes(v)];
    case 'taps':
      {
        if (/^(low|fast|off|0)$/.test(str)) return ['taps', 2];
        if (/^(medium|normal|1)$/.test(str)) return ['taps', 3];
        if (/^(high|fancy|2)$/.test(str)) return ['taps', 4];
        if (/^(ultra|extreme|3)$/.test(str)) return ['taps', 8];
        return isFinite(n) ? ['taps', clamp(Math.round(n), 1, 8)] : null;
      }
    case 'shadowStrength':
      return ['shadowStrength', clamp(Math.round((n > 0 && n <= 2 ? n * 100 : n) / 5) * 5, 0, 150)];
    case 'antialias':
      if (/fxaa/.test(str)) return ['antialias', 'fxaa'];
      if (v === 0 || v === false || /^(off|false|none|0)$/.test(str)) return ['antialias', 'off'];
      return ['antialias', 'taa'];
    case 'clouds':
      return ['clouds', on ? 1 : 0];
    case 'ssr':
      return ['ssr', on ? 1 : 0];
    case 'bloom':
      {
        const pct = isFinite(n) ? d > 0 && d <= 2 ? n / d * 100 : n <= 2 ? n * 100 : n : 100;
        return ['bloom', clamp(Math.round(pct / 5) * 5, 0, 200)];
      }
    case 'saturation':
      return ['saturation', clamp(rel(50, 150, 100), 50, 150)];
    case 'exposure':
      return ['exposure', clamp(rel(60, 140, 100), 60, 140)];
    case 'vignette':
      {
        const pct = isFinite(n) ? n <= 2 ? n * 100 : n : 30;
        return ['vignette', clamp(Math.round(pct / 5) * 5, 0, 100)];
      }
    case 'fog':
      {
        const pct = isFinite(n) ? d > 0 && d <= 2 ? n / d * 100 : n <= 2 ? n * 100 : n : 100;
        return ['fog', clamp(Math.round(pct / 5) * 5, 0, 200)];
      }
    case 'specular':
      return ['specular', clamp(rel(0, 200, 100), 0, 200)];
    case 'vl':
      {
        if (v === false || /^(off|false|none)$/.test(str)) return ['vl', 0];
        if (v === true) return ['vl', 8];
        return isFinite(n) ? ['vl', clamp(Math.round(n / 2) * 2, 0, 16)] : null;
      }
  }
  return null;
}
// 一组 Iris 选项值 → 写进 settings.fxConfig 的内置管线覆盖
function irisEngineOverrides(pack, values) {
  const out = {};
  for (const o of pack.options || []) {
    if (!o.map) continue;
    const v = values && values[o.id] !== undefined ? values[o.id] : o.def;
    const r = irisToEngine(o.map, v, o);
    if (r) out[r[0]] = r[1];
  }
  return out;
}
// 把 Iris 选项的默认值 / profile 里的字符串转成该选项的值
function irisCoerce(o, raw) {
  if (o.type === 'toggle') return /^(true|on|yes|1)$/i.test(String(raw)) ? 1 : 0;
  if (o.type === 'slider') {
    const n = Number(raw);
    return isFinite(n) ? clamp(n, o.min, o.max) : o.def;
  }
  if (o.type === 'choice' && o.map === 'antialias') {
    // profile 里常写成 taa=true / false
    const s = String(raw).toLowerCase();
    if (/^(true|on|yes|1)$/.test(s)) return 'taa';
    if (/^(false|off|no|0)$/.test(s)) return 'off';
    if (/fxaa/.test(s)) return 'fxaa';
    if (/taa|temporal/.test(s)) return 'taa';
  }
  if (o.type === 'choice' && o.values.some(v => typeof v === 'number')) {
    const n = Number(raw);
    let best = o.values[0];
    for (const x of o.values) if (Math.abs(x - n) < Math.abs(best - n)) best = x;
    return best;
  }
  if (o.type === 'choice' && o.values && o.values.length && !o.values.includes(String(raw))) {
    // 大小写 / 前缀不同：挑最像的
    const s = String(raw).toLowerCase();
    const hit = o.values.find(x => String(x).toLowerCase() === s) || o.values.find(x => s.includes(String(x).toLowerCase()) || String(x).toLowerCase().includes(s));
    if (hit !== undefined) return hit;
  }
  return String(raw);
}
const ShaderPacks = {
  KEY: 'mcjs-shader-packs',
  list: [],
  loaded: false,
  load() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const a = JSON.parse(localStorage.getItem(this.KEY) || '[]');
      if (Array.isArray(a)) this.list = a.filter(p => p && p.id && p.name && (p.kind === 'simple' || p.kind === 'iris'));
    } catch (e) {
      this.list = [];
    }
  },
  save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify(this.list));
      return true;
    } catch (e) {
      return false;
    }
  },
  get(id) {
    this.load();
    return this.list.find(p => p.id === id) || null;
  },
  remove(id) {
    this.list = this.list.filter(p => p.id !== id);
    this.save();
  },
  builtin(level) {
    return {
      id: 'builtin:' + level,
      kind: 'builtin',
      level,
      base: level,
      name: '内置光影 · ' + FX_NAMES[level],
      desc: V_SHADER_BUILTIN_DESC[level] || ''
    };
  },
  all() {
    this.load();
    const out = [];
    for (let i = 1; i < FX_NAMES.length; i++) out.push(this.builtin(i));
    return out.concat(this.list);
  },
  // 设置里指的当前包：关掉光影后仍记得上次选的包（列表里圈出它）
  current(s) {
    this.load();
    const id = s.shaderPack;
    if (id && id.startsWith('builtin:')) {
      const n = +id.slice(8);
      if (n >= 1 && n < FX_NAMES.length) return this.builtin(n);
    }
    if (id && id !== 'off') {
      const p = this.get(id);
      if (p) return p;
    }
    return this.builtin(clamp(Math.round(Number(s.shaders)) || 3, 1, FX_NAMES.length - 1));
  },
  baseLevel(pack) {
    return pack.kind === 'builtin' ? pack.level : clamp(Math.round(pack.base) || 3, 1, FX_NAMES.length - 1);
  },
  // 内置 / 简易包当前生效的参数（含包里预设、用户覆盖）
  params(g, pack) {
    const s = g.settings,
      base = this.baseLevel(pack);
    return fxSanitize(base, Object.assign({}, pack.kind === 'simple' ? pack.settings : null, s.fxConfig && s.fxConfig[pack.id] || {}));
  },
  // Iris 包的选项值（@profile: 当前配置文件，空 = 自定义）
  values(g, pack) {
    const s = g.settings,
      all = s.fxValues && s.fxValues[pack.id] || {},
      out = {};
    for (const o of pack.options || []) out[o.id] = all[o.id] !== undefined ? all[o.id] : o.def;
    out['@profile'] = all['@profile'] || '';
    return out;
  },
  // 让 settings.fxConfig[pack.id] 和这个包的设置保持一致（shaders.js 只读 fxConfig）
  ensure(g, pack) {
    const s = g.settings;
    s.fxConfig = s.fxConfig || {};
    if (pack.kind === 'simple') s.fxConfig[pack.id] = fxSanitize(this.baseLevel(pack), Object.assign({}, pack.settings || {}, s.fxConfig[pack.id] || {}));else if (pack.kind === 'iris') {
      s.fxValues = s.fxValues || {};
      s.fxConfig[pack.id] = irisEngineOverrides(pack, this.values(g, pack));
    }
  },
  enable(g, pack) {
    this.ensure(g, pack);
    g.settings.shaders = this.baseLevel(pack);
    g.settings.shaderPack = pack.id;
    g.applySettings();
    g.saveSettings();
  },
  disable(g) {
    g.settings.shaders = 0;
    g.applySettings();
    g.saveSettings();
  },
  resetPack(g, pack) {
    const s = g.settings;
    if (pack.kind === 'builtin') {
      if (s.fxConfig) delete s.fxConfig[pack.id];
    } else if (pack.kind === 'simple') {
      if (s.fxConfig) delete s.fxConfig[pack.id];
      this.ensure(g, pack);
    } else if (pack.kind === 'iris') {
      if (s.fxValues) delete s.fxValues[pack.id];
      if (s.fxConfig) delete s.fxConfig[pack.id];
      this.ensure(g, pack);
    }
    g.saveSettings();
  },
  // 删除一个导入的包：如果它正被选中/启用，光影回到关闭（内置光影还在）
  removePack(g, id) {
    this.remove(id);
    const s = g.settings;
    if (s.shaderPack === id) {
      s.shaders = 0;
      s.shaderPack = 'off';
    }
    if (s.fxConfig) delete s.fxConfig[id];
    if (s.fxValues) delete s.fxValues[id];
    g.applySettings();
    g.saveSettings();
  },
  // 解析一个 Iris / OptiFine 包（inside：相对 shaders/ 目录的 文件名 → Uint8Array）
  buildIris(inside, zipName) {
    const dec = u8 => vuiTextDecode(u8);
    const props = vuiParseProps(inside['shaders.properties'] ? dec(inside['shaders.properties']) : '');
    const langs = Object.keys(inside).filter(p => /^lang\/[^/]+\.lang$/i.test(p));
    const langFile = langs.find(p => /zh[_-]?cn/i.test(p)) || langs.find(p => /en[_-]?us/i.test(p)) || langs[0];
    const lang = langFile ? vuiParseLang(dec(inside[langFile])) : {};
    // 配置文件（profile）
    const profileNames = String(props.profile || '').split(/\s+/).filter(Boolean);
    const profileSets = {};
    for (const n of profileNames) profileSets[n] = {};
    for (const key of Object.keys(props)) {
      const m = /^profile\.([^.]+)$/.exec(key);
      if (!m) continue;
      const n = m[1];
      if (!profileSets[n]) {
        profileNames.push(n);
        profileSets[n] = {};
      }
      const re = /([A-Za-z_][\w.\-]*)=("[^"]*"|'[^']*'|[^\s]+)/g;
      let t;
      while (t = re.exec(props[key])) profileSets[n][t[1]] = t[2].replace(/^["']|["']$/g, '');
    }
    // 选项集合：所有 option./slider. 定义 + profile 里赋值过的
    const assigned = new Set();
    for (const n of profileNames) for (const id of Object.keys(profileSets[n])) assigned.add(id);
    const known = new Set();
    for (const key of Object.keys(props)) {
      const m = /^(?:option|slider)\.([A-Za-z_][\w]*)$/.exec(key);
      if (m) known.add(m[1]);
    }
    for (const id of assigned) known.add(id);
    // 屏幕（分页）与它们的顺序
    const screenNames = [];
    for (const n of String(props.screen || '').split(/\s+/)) if (n && props['screen.' + n] !== undefined && !screenNames.includes(n)) screenNames.push(n);
    for (const key of Object.keys(props)) {
      const m = /^screen\.([^.]+)$/.exec(key);
      if (m && !screenNames.includes(m[1]) && !/^(columns|rows|fullscreen|background|type|size|title)$/.test(m[1])) screenNames.push(m[1]);
    }
    const order = [];
    const add = id => {
      if (id && known.has(id) && !order.includes(id)) order.push(id);
    };
    for (const n of screenNames) {
      const toks = String(props['screen.' + n] || '').split(/\s+/);
      for (const t of toks) if (/^[A-Za-z_][A-Za-z0-9_.\-]*$/.test(t)) add(t);
    }
    for (const key of Object.keys(props)) {
      let m = /^slider\.([A-Za-z_][\w]*)$/.exec(key);
      if (m) add(m[1]);
      m = /^option\.([A-Za-z_][\w]*)$/.exec(key);
      if (m) add(m[1]);
    }
    for (const id of assigned) add(id);
    // 每个选项的 schema
    const options = [];
    const valsOf = id => {
      const out = [];
      for (const n of profileNames) {
        const set = profileSets[n];
        if (set[id] !== undefined && !out.includes(set[id])) out.push(set[id]);
      }
      return out;
    };
    for (const id of order) {
      const label0 = lang['option.' + id] || lang[id] || id;
      let label = label0;
      if (lang['prefix.' + id]) label = lang['prefix.' + id] + ' ' + label;
      if (lang['suffix.' + id]) label = label + ' ' + lang['suffix.' + id];
      const desc = lang['tooltip.' + id] || lang['option.' + id + '.tooltip'] || lang['description.' + id] || '';
      const map = irisMapKind(id);
      let sp = props['slider.' + id] !== undefined ? String(props['slider.' + id]).trim().split(/\s+/) : null;
      let min = null,
        max = null,
        step = null;
      if (sp && sp.length >= 2) {
        min = Number(sp[0]);
        max = Number(sp[1]);
        step = sp[2] !== undefined ? Number(sp[2]) : 1;
        if (![min, max, step].every(isFinite) || step <= 0 || max < min) {
          min = null;
          max = null;
          step = null;
        }
      }
      let def = props['option.' + id];
      if (def === undefined && props['slider.' + id + '.value'] !== undefined) def = props['slider.' + id + '.value'];
      if (def === undefined && sp && sp.length >= 4) def = sp[3];
      const dstr = def === undefined ? '' : String(def).trim(),
        low = dstr.toLowerCase(),
        isBool = /^(true|false|on|off|yes|no)$/.test(low),
        isNum = dstr !== '' && isFinite(Number(dstr));
      let type,
        values,
        vdef;
      if (min !== null) {
        type = 'slider';
        vdef = isNum ? clamp(Number(dstr), min, max) : min;
      } else if (map === 'antialias') {
        type = 'choice';
        values = ['off', 'fxaa', 'taa'];
        vdef = isBool ? (low === 'true' || low === 'on' ? 'taa' : 'off') : /fxaa/i.test(dstr) ? 'fxaa' : /^(off|none|false|0)$/i.test(dstr) ? 'off' : 'taa';
      } else if (map === 'shadow') {
        type = 'choice';
        values = [0, 512, 1024, 2048];
        vdef = irisShadowRes(isNum ? Number(dstr) : 1024);
      } else if (isBool) {
        type = 'toggle';
        vdef = low === 'true' || low === 'on' || low === 'yes' ? 1 : 0;
      } else if (isNum) {
        // 没写 slider 的数值：按常见量级给一个能拖的范围
        const n = Number(dstr);
        type = 'slider';
        if (map === 'shadowDist') {
          min = Math.max(16, Math.round(n / 2));
          max = Math.max(Math.round(n * 2), 256);
          step = 16;
        } else if (map === 'taps' || map === 'vl') {
          min = 0;
          max = Math.max(16, n * 2);
          step = 1;
        } else if (map === 'vignette' || map === 'fog' || map === 'bloom' || map === 'saturation' || map === 'exposure' || map === 'specular' || map === 'shadowStrength') {
          min = 0;
          max = Math.max(2, n * 2);
          step = 0.05;
        } else {
          min = Math.min(0, n);
          max = Math.max(n * 2, 1);
          step = Number.isInteger(n) ? 1 : 0.05;
        }
        vdef = clamp(n, min, max);
      } else if (map === 'taps' && valsOf(id).length) {
        type = 'choice';
        values = valsOf(id).slice();
        if (dstr && !values.includes(dstr)) values.unshift(dstr);
        vdef = dstr || values[0];
      } else if (valsOf(id).length > 1) {
        type = 'choice';
        values = valsOf(id).slice();
        if (dstr && !values.includes(dstr)) values.unshift(dstr);
        vdef = dstr || values[0];
      } else {
        type = 'toggle';
        vdef = /^(true|on|yes|1|high|fancy|ultra|enabled)$/i.test(dstr) ? 1 : 0;
      }
      if (type === 'choice' && !values) values = [];
      if (type === 'choice' && !values.includes(vdef)) vdef = values[0] !== undefined ? values[0] : dstr;
      // 枚举值的显示名：lang 里的 value.<选项>.<值>
      let vlabels = null;
      if (type === 'choice') {
        vlabels = {};
        for (const v of values || []) {
          const lb = lang['value.' + id + '.' + v] || lang['value.' + id + '.' + String(v).toLowerCase()] || lang['value.' + id + '.' + String(v).toUpperCase()];
          if (lb) vlabels[v] = lb;
        }
      }
      options.push({
        id,
        label: String(label).slice(0, 70),
        desc: String(desc || '').slice(0, 500),
        type,
        min,
        max,
        step,
        values,
        def: vdef,
        map,
        vlabels
      });
    }
    // GLSL 文件数（只用来在界面上说明「这个包有多少着色器」，不运行它们）
    let glsl = 0,
      programs = 0;
    for (const p of Object.keys(inside)) {
      if (/\.(vsh|fsh|gsh|csh|glsl|vert|frag|comp)$/i.test(p)) glsl++;
      if (/\.vsh$/i.test(p)) programs++;
    }
    const mapped = options.filter(o => o.map).length;
    return {
      id: vuiShaderId(),
      kind: 'iris',
      name: vuiStripExt(zipName).slice(0, 48) || 'Iris 光影包',
      src: zipName,
      base: 3,
      options,
      profiles: {
        names: profileNames,
        sets: profileSets
      },
      notes: {
        glsl,
        programs,
        screens: screenNames.length,
        options: options.length,
        mapped,
        lang: langFile || ''
      },
      at: Date.now()
    };
  }
};
// 从 zip 里挑出光影包所需的文件 → pack 对象；不认识就抛出中文原因
function vuiShaderFromZip(unz, fileName) {
  const entries = Object.keys(unz).map(n => ({
    n: n.replace(/\\/g, '/').replace(/^\.\//, ''),
    u8: unz[n]
  })).filter(e => e.u8 && !/\/$/.test(e.n) && !/(^|\/)(__MACOSX|\.DS_Store)/.test(e.n));
  if (!entries.length) throw new Error('zip 是空的');
  // 1) 简易包：voxel-shader.json
  const js = entries.find(e => /(^|\/)voxel-shader\.json$/i.test(e.n));
  if (js) {
    let obj;
    try {
      obj = JSON.parse(vuiTextDecode(js.u8));
    } catch (e) {
      throw new Error('voxel-shader.json 不是合法的 JSON：' + (e && e.message || e));
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('voxel-shader.json 的内容必须是一个 JSON 对象');
    const baseRaw = String(obj.base === undefined ? 'high' : obj.base).toLowerCase();
    const base = {
      low: 1,
      medium: 2,
      high: 3,
      ultra: 4
    }[baseRaw] || clamp(Math.round(Number(baseRaw)) || 3, 1, FX_NAMES.length - 1);
    return {
      id: vuiShaderId(),
      kind: 'simple',
      name: String(obj.name || vuiStripExt(fileName) || '简易光影包').slice(0, 48),
      desc: String(obj.description || obj.desc || '').slice(0, 400),
      base,
      settings: fxSanitize(base, obj.settings && typeof obj.settings === 'object' ? obj.settings : {}),
      src: fileName,
      at: Date.now()
    };
  }
  // 2) Iris / OptiFine：shaders/ 目录（zip 可以多套一层文件夹）
  const hit = entries.find(e => /(^|\/)shaders\/(shaders\.properties|lang\/[^/]+\.lang|[^/]+\.(vsh|fsh|gsh|csh))$/i.test(e.n));
  if (hit) {
    const m = /^(.*?)shaders\/(.+)$/i.exec(hit.n);
    const prefix = m ? m[1] : '';
    const inside = {};
    for (const e of entries) {
      if (prefix && !e.n.startsWith(prefix)) continue;
      const rel = e.n.slice(prefix.length);
      const mm = /^shaders\/(.+)$/i.exec(rel);
      if (mm) inside[mm[1]] = e.u8;
    }
    if (!Object.keys(inside).length) throw new Error('找到了 shaders/ 目录但是里面没有可读的文件');
    return ShaderPacks.buildIris(inside, fileName);
  }
  throw new Error('不是有效的光影包：里面既没有 shaders/ 目录（Iris / OptiFine 光影包），也没有 voxel-shader.json（简易包）');
}
// 导入单个文件（zip 或 json）；返回 pack 或抛出带原因的 Error
async function vuiShaderImportFile(file) {
  const name = file.name || 'shader.zip';
  if (/\.json$/i.test(name)) {
    let obj;
    try {
      obj = JSON.parse(await file.text());
    } catch (e) {
      throw new Error('JSON 解析失败：' + (e && e.message || e));
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('JSON 内容必须是一个对象（voxel-shader.json 的格式）');
    const baseRaw = String(obj.base === undefined ? 'high' : obj.base).toLowerCase();
    const base = {
      low: 1,
      medium: 2,
      high: 3,
      ultra: 4
    }[baseRaw] || clamp(Math.round(Number(baseRaw)) || 3, 1, FX_NAMES.length - 1);
    return {
      id: vuiShaderId(),
      kind: 'simple',
      name: String(obj.name || vuiStripExt(name) || '简易光影包').slice(0, 48),
      desc: String(obj.description || obj.desc || '').slice(0, 400),
      base,
      settings: fxSanitize(base, obj.settings && typeof obj.settings === 'object' ? obj.settings : {}),
      src: name,
      at: Date.now()
    };
  }
  if (typeof fflate === 'undefined' || !fflate.unzipSync) throw new Error('zip 解包器（fflate）没有加载，无法读取 zip');
  if (file.size > 128 * 1024 * 1024) throw new Error('文件太大（超过 128 MB）');
  let buf;
  try {
    buf = new Uint8Array(await file.arrayBuffer());
  } catch (e) {
    throw new Error('读不了这个文件：' + (e && e.message || e));
  }
  let unz;
  try {
    unz = fflate.unzipSync(buf, {
      filter: f => !/\/$/.test(f.name)
    });
  } catch (e) {
    throw new Error('无法解压：它可能不是 zip 文件，或者已经损坏');
  }
  return vuiShaderFromZip(unz, name);
}


// ---- 钠（Sodium）式视频设置：顶部分页 + 一页一页的选项 + 悬停说明 ----------------------------
// 常规：FOV、画质预设、渲染距离、最大帧率、垂直同步、全屏、界面尺寸、亮度、视角摇晃
// 质量：图形品质、树叶品质、云、粒子、实体距离、晕影、改进雾效、改进透明（+ 暂不支持的平滑光照/群系混合/天气）
// 性能：渲染分辨率、动态分辨率、自动画质（+ 暂不支持的线程/区块更新/预渲染限制）
// 高级：各向异性过滤、Mipmap 级别、抗锯齿/实体阴影（暂不支持）、复制性能报告
// 光影：内置 4 档 + 导入包，启用/切换/删除/开关，每个包都能「配置」；Iris 包解析 shaders.properties 生成配置
class VideoSettingsScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '视频设置');
    this.parent = parent;
    this.pauses = game.state === 'play';
    this.tab = 'general';
    this.tabsDef = [['general', '常规'], ['quality', '质量'], ['performance', '性能'], ['advanced', '高级'], ['shaders', '光影']];
    this.scroll = 0;
    this.scrollMax = 0;
    this.shaderView = 'list';
    this.configId = null;
    this.msg = null;
    this.busy = '';
    this.hits = [];
    this.widgets = [];
    this.tabs = [];
    this.rows = [];
    this.footBtns = [];
    ShaderPacks.load();
  }
  kbWidgets() {
    const out = [];
    for (const h of this.hits || []) if (h.kb && h.enabled !== false) out.push(h);
    for (const w of this.widgets || []) out.push(w);
    return out;
  }
  opsFor(tab) {
    if (tab === 'shaders') return this.shaderOps();
    if (tab === 'quality') return this.qualityOps();
    if (tab === 'performance') return this.performanceOps();
    if (tab === 'advanced') return this.advancedOps();
    return this.generalOps();
  }
  setTab(id) {
    if (this.tab === id && this.shaderView === 'list') return;
    this.tab = id;
    this.scroll = 0;
    this.shaderView = 'list';
    this.configId = null;
    this.msg = null;
    this._focusW = null;
    this.layout();
    if (id === 'shaders') this.revealCurrentPack();
  }
  // 切到光影页时把「当前选中的光影包」滚进可见区域（内置「高」默认在第 4 行，不滚会被说明栏挡住）
  revealCurrentPack() {
    if (this.tab !== 'shaders' || this.shaderView !== 'list') return;
    const cur = ShaderPacks.current(this.game.settings),
      r = this.rows.find(r => r.op.t === 'pack' && r.op.pack.id === cur.id);
    if (!r) return;
    const minY = this.CT + 2,
      maxY = this.CB;
    if (r.y < minY) {
      this.scroll = clamp(this.scroll - (minY - r.y) - 20, 0, this.scrollMax);
      this.layout();
    } else if (r.y + r.h > maxY) {
      this.scroll = clamp(this.scroll + (r.y + r.h - maxY) + 10, 0, this.scrollMax);
      this.layout();
    }
  }
  enterConfig(pack) {
    this.configId = pack.id;
    this.shaderView = 'config';
    this.scroll = 0;
    this.msg = null;
    this._focusW = null;
    this.layout();
  }
  afterChange(relayout) {
    const g = this.game;
    g.applySettings();
    g.saveSettings();
    if (relayout !== false) this.layout();
  }
  back() {
    if (this.shaderView === 'config') {
      this.shaderView = 'list';
      this.configId = null;
      this.scroll = 0;
      this._focusW = null;
      this.layout();
      return;
    }
    this.game.saveSettings();
    this.game.ui.open(this.parent);
  }
  onEsc() {
    this.back();
  }
  wheel(ui, dy) {
    if (!this.scrollMax) return;
    this.scroll = clamp(this.scroll + Math.sign(dy) * 30, 0, this.scrollMax);
    this.layout();
  }
  mouseDown(ui, mx, my, b) {
    if (b !== 0) return;
    for (const h of this.hits) if (h.enabled !== false && ui.hit(h, mx, my)) {
      Sound.init();
      Sound.click();
      h.onClick();
      return;
    }
    super.mouseDown(ui, mx, my, b);
  }
  mouseUp(ui, mx, my, b) {
    const was = !!this.dragging;
    super.mouseUp(ui, mx, my, b);
    if (was) this.layout();
  }

  // ---- 各页的选项表 ------------------------------------------------------------------------
  generalOps() {
    const g = this.game,
      s = g.settings,
      own = fn => v => {
        s.preset = 'custom';
        fn(v);
      };
    const order = ['auto', 'low', 'medium', 'high', 'ultra'];
    return [{
      t: 'section',
      name: '显示'
    }, {
      t: 'choice',
      name: '画质预设',
      values: order,
      get: () => s.preset || 'custom',
      fmt: v => v === 'custom' ? '自定义' : (PRESET_NAMES[v] || v) + (v === 'auto' && s.autoPreset ? '（' + PRESET_NAMES[s.autoPreset] + '）' : ''),
      set: v => {
        applyPreset(g, v);
        vsApplyLeaves(g, true);
      },
      tip: '自动：按设备性能选择（' + (typeof TouchDevice !== 'undefined' ? TouchDevice.name : '未知设备') + '）。\n低 / 中 / 高 / 极高：一次改好渲染距离、分辨率、云、图形品质、动态分辨率等；手工改过其中一项就会变成「自定义」。'
    }, {
      t: 'slider',
      name: '视场角',
      min: 30,
      max: 110,
      step: 1,
      get: () => s.fov,
      set: v => {
        s.fov = Math.round(v);
      },
      fmt: v => {
        const n = Math.round(v);
        return n === 70 ? '中 70°' : n === 110 ? '超广角' : n + '°';
      },
      tip: '视野的宽窄（原版 FOV）。70° 是默认的「中」，调高两侧能看到更多，但画面会有拉伸感。'
    }, {
      t: 'slider',
      name: '渲染距离',
      min: 2,
      max: 16,
      step: 1,
      get: () => s.renderDist,
      set: own(v => s.renderDist = Math.round(v)),
      fmt: v => Math.round(v) + ' 个区块',
      tip: '能看见多远的地形（单位：区块，16 格 = 1 区块）。越高越壮观，也越吃显卡和内存；低端设备 4–8 个区块就够了。'
    }, {
      t: 'slider',
      name: '最大帧率',
      min: 10,
      max: 260,
      step: 10,
      get: () => s.maxFps > 0 ? s.maxFps : 260,
      set: v => {
        const f = Math.round(v / 10) * 10;
        s.maxFps = f >= 260 ? s.maxFps === -1 ? -1 : 0 : f;
      },
      fmt: () => s.maxFps > 0 ? s.maxFps + ' fps' : s.maxFps === -1 ? '跟随屏幕' : g.pacer && g.pacer.auto60 ? '自动（60）' : '无限制',
      tip: '限制每秒最多绘制多少帧，省电、降温、减少风扇声。拉到最右是「无限制」（手机上默认自动 60）；开着垂直同步时，只有低于显示器刷新率的上限才会起作用。'
    }, {
      t: 'toggle',
      name: '垂直同步',
      get: () => s.vsync !== false,
      set: v => {
        s.vsync = !!v;
      },
      tip: '开：帧与显示器刷新同步，画面不撕裂、更平滑，但输入延迟略高。\n关：帧一画完就显示，延迟低，但可能撕裂（浏览器还要关闭 GPU 垂直同步才能超过刷新率）。'
    }, !fsSupported() ? {
      t: 'disabled',
      name: '全屏',
      why: '浏览器不支持',
      tip: '这个浏览器不支持网页全屏（Fullscreen API）。'
    } : {
      t: 'toggle',
      name: '全屏',
      get: () => !!fsElement(),
      set: () => {
        toggleFullscreen();
        setTimeout(() => {
          if (this.game.ui.screen === this) this.layout();
        }, 250);
      },
      tip: '打开 / 退出网页全屏。按 F11 也能全屏，但那是浏览器自己的全屏，和这个开关不同。'
    }, {
      t: 'choice',
      name: '界面尺寸',
      values: [0, 1, 2, 3, 4],
      get: () => s.guiScale || 0,
      set: v => {
        s.guiScale = v | 0;
        setTimeout(() => g.ui.resize(), 0);
      },
      fmt: v => v ? v + '×' : '自动',
      tip: '界面（按钮、文字、物品栏）的缩放倍率。自动：用这个窗口能放下的最大倍率。'
    }, {
      t: 'slider',
      name: '亮度',
      min: 0,
      max: 1,
      step: 0.05,
      get: () => s.gamma,
      set: v => {
        s.gamma = Math.round(v * 100) / 100;
      },
      fmt: v => v < 0.01 ? '昏暗' : v > 0.99 ? '明亮' : Math.round(v * 100) + '%',
      tip: '控制世界最暗能暗到什么程度：调高后洞穴、夜晚会更清楚（伽玛值）。它不会让已经明亮的地方过曝。'
    }, {
      t: 'toggle',
      name: '视角摇晃',
      get: () => !!s.bobbing,
      set: v => {
        s.bobbing = !!v;
      },
      tip: '走路、疾跑时画面跟着上下晃。容易晕 3D 的玩家可以关掉（不影响移动速度）。'
    }, {
      t: 'section',
      name: '世界与模拟'
    }, {
      t: 'disabled',
      name: '模拟距离',
      why: '暂不支持',
      tip: 'Sodium 用模拟距离控制多远的实体、刷怪和方块刻还在运行。本复刻版的实体、刷怪与随机刻都跟着渲染距离走，没有独立的模拟距离——调低渲染距离会同时减轻它们的负担。'
    }, {
      t: 'disabled',
      name: '自动保存指示器',
      why: '暂不支持',
      tip: 'Sodium 的自动保存提示。本复刻版存档很小、是瞬时保存的，没有这个提示。'
    }];
  }
  qualityOps() {
    const g = this.game,
      s = g.settings,
      own = fn => v => {
        s.preset = 'custom';
        fn(v);
      };
    return [{
      t: 'section',
      name: '画面质量'
    }, {
      t: 'choice',
      name: '图形品质',
      values: ['fast', 'fancy'],
      get: () => s.graphics === 'fast' ? 'fast' : 'fancy',
      set: own(v => {
        s.graphics = v;
        g.graphicsChanged();
        vsApplyLeaves(g, true);
      }),
      fmt: v => v === 'fast' ? '流畅' : '高品质',
      tip: '流畅：树叶不透明、相邻树叶之间的面不画，森林里更流畅。\n高品质：树叶镂空透光，画面更细致。'
    }, {
      t: 'choice',
      name: '树叶品质',
      values: ['default', 'fast', 'fancy'],
      get: () => s.leavesQuality || 'default',
      set: v => {
        if (v === 'default') delete s.leavesQuality;else s.leavesQuality = v;
        g.graphicsChanged();
        vsApplyLeaves(g, true);
      },
      fmt: v => v === 'fast' ? '流畅' : v === 'fancy' ? '高品质' : '默认',
      tip: 'Sodium 的「树叶」选项：流畅 = 树叶不透明（省性能），高品质 = 树叶镂空透光。\n默认跟随「图形品质」；单独改这里不会改图形品质。'
    }, {
      t: 'toggle',
      name: '云',
      get: () => !!s.clouds,
      set: own(v => s.clouds = !!v),
      tip: '天空中的云是否显示。关掉可以省一点显卡；开光影时还会受「光影 → 配置 → 云」影响。'
    }, {
      t: 'choice',
      name: '粒子效果',
      values: ['all', 'most', 'medium', 'few'],
      get: () => s.particleQuality || 'all',
      set: v => {
        s.particleQuality = v;
      },
      fmt: v => ({
        all: '全部',
        most: '较多',
        medium: '适中',
        few: '最少'
      })[v] || v,
      tip: '同时在画面上的粒子数量上限（爆炸、火焰、雨滴、药水…）。调低能让粒子很多的场景更流畅；已经存在的粒子不会消失。'
    }, {
      t: 'slider',
      name: '实体距离',
      min: 50,
      max: 200,
      step: 10,
      get: () => s.entityDistance || 100,
      set: v => {
        s.entityDistance = Math.round(v);
      },
      fmt: v => Math.round(v) + '%',
      tip: '生物、掉落物等实体的渲染距离倍率（Sodium 的 Entity Distance）。调低会让远处的实体更早消失、帧率更高；调高能看得更远。'
    }, {
      t: 'toggle',
      name: '晕影',
      get: () => s.vignette !== false,
      set: v => {
        s.vignette = !!v;
        vsApplyVignette(g);
      },
      tip: '画面四周的暗角（原版自带的暗角贴图）。关掉后四周不再变暗；光影自己的「镜头暗角」在光影配置里。'
    }, {
      t: 'section',
      name: '视觉增强'
    }, {
      t: 'toggle',
      name: '改进雾效',
      get: () => s.improvedFog !== false,
      set: own(v => s.improvedFog = !!v),
      tip: '雾色在地平线处与天空融合，远处的山不再顶着一层生硬的色带。流畅画质预设下默认关。'
    }, {
      t: 'toggle',
      name: '改进透明',
      get: () => s.improvedTransparency !== false,
      set: own(v => s.improvedTransparency = !!v),
      tip: '半透明方块、水与云跟着雾一起淡出；两个改进都开时云也会融进雾里。流畅画质预设下默认关。'
    }, {
      t: 'disabled',
      name: '平滑光照',
      why: '始终开启',
      tip: 'Sodium 里可以关掉方块的环境光遮蔽（平滑光照）。本复刻版的顶点 AO 一直在工作，没有可关的开关。'
    }, {
      t: 'disabled',
      name: '生物群系混合',
      why: '暂不支持',
      tip: 'Sodium 按 5×5 方块平滑混合群系颜色（草地、树叶的渐变）。本复刻版每个方块直接取所在群系的颜色，还没有混合；改了要重写网格生成里的染色。'
    }, {
      t: 'disabled',
      name: '天气质量',
      why: '暂不支持',
      tip: '本复刻版的雨雪只有一套效果（没有快 / 高品质之分）。'
    }];
  }
  performanceOps() {
    const g = this.game,
      s = g.settings,
      own = fn => v => {
        s.preset = 'custom';
        fn(v);
      };
    return [{
      t: 'section',
      name: '渲染'
    }, {
      t: 'slider',
      name: '渲染分辨率',
      min: 0.5,
      max: 1,
      step: 0.25,
      get: () => s.resScale,
      set: own(v => s.resScale = Math.round(v * 100) / 100),
      fmt: v => Math.round(v * 100) + '%',
      tip: '3D 画面按多少比例渲染再放大到窗口。50% / 75% 能明显省显卡，画面会糊一点；界面不受影响。'
    }, {
      t: 'toggle',
      name: '动态分辨率',
      get: () => !!s.dynRes,
      set: own(v => s.dynRes = !!v),
      tip: '显卡跟不上时自动降低渲染分辨率（最低 50%），帧率恢复后再慢慢调回。会与「渲染分辨率」相乘。'
    }, {
      t: 'toggle',
      name: '自动画质',
      get: () => s.autoQuality !== false,
      set: v => {
        const on = !!v;
        s.autoQuality = on;
        if (!on && s.autoDistBase) {
          s.renderDist = s.autoDistBase;
          delete s.autoDistBase;
        }
      },
      tip: '帧率长时间太低时自动降低渲染距离（每次 2 个区块，最低 4），流畅一分钟后调回来。\n关掉后渲染距离只由你手动决定。'
    }, {
      t: 'section',
      name: '区块与线程（Sodium 的「性能」项）'
    }, {
      t: 'disabled',
      name: '区块更新线程',
      why: '自动',
      tip: 'Sodium 用更多线程并行构建区块。本复刻版的地形生成线程（1–3 个）与区块工作线程由设备自动分配，暂不可在界面里调。'
    }, {
      t: 'disabled',
      name: '区块更新',
      why: '暂不支持',
      tip: 'Sodium 可选「立即 / 稍后 / 推迟」区块更新。本复刻版按每帧预算（约 6 ms）增量构建区块，没有延迟渲染的开关。'
    }, {
      t: 'disabled',
      name: 'CPU 预渲染限制',
      why: '暂不支持',
      tip: '浏览器通过 requestAnimationFrame 合成画面，没有可调的 GPU 排队帧数。'
    }];
  }
  advancedOps() {
    const g = this.game,
      s = g.settings;
    return [{
      t: 'section',
      name: '纹理'
    }, {
      t: 'choice',
      name: '各向异性过滤',
      values: [0, 2, 4, 8],
      get: () => s.aniso || 0,
      set: v => {
        s.aniso = v | 0;
        vsApplyAniso(g);
      },
      fmt: v => v ? v + '×' : '关',
      tip: 'Sodium 的 Anisotropic Filtering：斜着看远处地面时贴图更清晰。需要显卡支持；有些驱动下会把像素画糊掉，所以默认关，最高 8×。'
    }, {
      t: 'slider',
      name: 'Mipmap 级别',
      min: 0,
      max: 4,
      step: 1,
      get: () => s.mipmap === undefined ? 4 : s.mipmap,
      set: v => {
        s.mipmap = Math.round(v);
        vsApplyMip(g);
      },
      fmt: v => v <= 0 ? '关' : Math.round(v) + '×',
      tip: 'Sodium 的 Mipmap Levels：远处方块贴图使用几级缩小的 mipmap。越高远处越不闪烁、越干净；0 = 关闭，4 = 最高（默认）。'
    }, {
      t: 'disabled',
      name: '抗锯齿',
      why: '需光影',
      tip: '原版渲染没有 MSAA。开启光影后可在「光影 → 配置 → 抗锯齿」里选 FXAA、TAA 或关闭。'
    }, {
      t: 'disabled',
      name: '实体阴影',
      why: '仅光影',
      tip: '原版渲染没有生物的圆形投影；光影自带实体投影（在光影配置里调阴影相关参数）。'
    }, {
      t: 'section',
      name: '诊断'
    }, {
      t: 'action',
      name: '复制性能报告',
      btn: '复制',
      tip: '把最近 240 帧的帧时间、内存、设备信息复制到剪贴板（游戏中按 F3 + L 还能记录 10 秒的完整报告）。',
      act: () => copyText(PerfMon.report(g, null, 0)).then(ok => g.ui.message(ok ? '性能报告已复制到剪贴板' : '无法写入剪贴板，报告已输出到浏览器控制台', '#FFFF55'))
    }, {
      t: 'note',
      text: '带「暂不支持 / 需光影 / 始终开启 / 自动」的选项只是按 Sodium 的分类摆在这里：悬停能看到本复刻版的实际情况。',
      color: '#7f8a9c',
      maxLines: 2
    }];
  }

  // ---- 光影页的选项表 ----------------------------------------------------------------------
  packTip(pack) {
    if (pack.kind === 'builtin') return pack.desc + '\n点击这一行启用；点「配置」可以调阴影、体积光、泛光、饱和度、曝光等参数。';
    if (pack.kind === 'simple') {
      return (pack.desc ? pack.desc + '\n' : '') + '简易光影包：基于内置「' + FX_NAMES[pack.base] + '」档的管线，参数可以在「配置」里继续调。点击这一行启用。';
    }
    const n = pack.notes || {};
    return 'Iris / OptiFine 光影包：' + (n.glsl || 0) + ' 个 GLSL 文件（本复刻版没有 OpenGL 着色器管线，不运行它们；启用后用内置「高」档管线作兼容层）。\n' + '从 shaders.properties 识别到 ' + (n.options || 0) + ' 个配置项，其中 ' + (n.mapped || 0) + ' 个能近似映射到内置管线的参数，其余的只记住数值。\n' + '点击这一行启用；点「配置」调整选项。';
  }
  packSub(pack) {
    if (pack.kind === 'builtin') return V_SHADER_BUILTIN_SUB[pack.level] || pack.desc;
    if (pack.kind === 'simple') {
      const d = pack.desc || '';
      return '简易光影包 · 基础：' + FX_NAMES[pack.base] + (d ? ' · ' + d.slice(0, 30) : '');
    }
    const n = pack.notes || {};
    return 'Iris/OptiFine 兼容层 · 识别 ' + (n.options || 0) + ' 项 / 生效 ' + (n.mapped || 0) + ' 项' + (n.glsl ? ' · ' + n.glsl + ' 个 GLSL' : '');
  }
  packWarn(pack) {
    if (pack.kind !== 'iris') return '';
    const n = pack.notes || {};
    return 'Iris/OptiFine 光影包 · 兼容层：本复刻版没有 OpenGL 着色器管线，包里的 ' + (n.glsl || 0) + ' 个 GLSL 程序不会运行，启用后使用内置「高」档光影。\n' + 'shaders.properties 里识别到 ' + (n.options || 0) + ' 个选项（' + (n.mapped || 0) + ' 个会近似映射到内置管线：阴影、体积光、云、泛光、调色等；标「仅保存」的只记住数值）。';
  }
  shaderOps() {
    const g = this.game,
      s = g.settings,
      cur = ShaderPacks.current(s),
      fxOk = !!(g.renderer && g.renderer.fx && g.renderer.fx.ok);
    if (this.shaderView === 'config' && this.configId) {
      const pack = ShaderPacks.byId(this.configId) || cur;
      return this.shaderConfigOps(pack);
    }
    const ops = [];
    if (this.msg) ops.push({
      t: 'note',
      text: this.msg.text,
      color: this.msg.color || '#9fe08f',
      maxLines: 3
    });
    if (this.busy) ops.push({
      t: 'note',
      text: this.busy,
      color: '#ffd479',
      maxLines: 1
    });
    ops.push({
      t: 'section',
      name: '光影'
    });
    if (!fxOk) ops.push({
      t: 'note',
      text: '这台设备 / 浏览器编译不了内置光影（WebGL2 浮点渲染目标不可用），光影包可以导入、配置，但无法开启。',
      color: '#E8A65A',
      maxLines: 2
    });else ops.push({
      t: 'toggle',
      name: '启用光影',
      get: () => s.shaders > 0,
      set: v => {
        const pk = ShaderPacks.current(s);
        if (v) ShaderPacks.enable(g, pk);else ShaderPacks.disable(g);
      },
      tip: '光影总开关。关闭后不再运行任何光影包；再打开会回到上次选中的光影包和它的配置。'
    });
    ops.push({
      t: 'note',
      text: s.shaders > 0 ? '当前：' + cur.name + (cur.kind === 'iris' ? '（Iris 兼容层）' : cur.kind === 'simple' ? '（简易光影包）' : '') : '当前：已关闭（上次选的是 ' + cur.name + '）',
      color: s.shaders > 0 ? '#9fe08f' : '#9aa6b8',
      maxLines: 1
    });
    ops.push({
      t: 'section',
      name: '内置光影（每一档都能「配置」）'
    });
    for (let i = 1; i < FX_NAMES.length; i++) ops.push({
      t: 'pack',
      pack: ShaderPacks.builtin(i),
      currentId: cur.id,
      on: s.shaders > 0 && cur.id === 'builtin:' + i
    });
    if (ShaderPacks.list.length) {
      ops.push({
        t: 'section',
        name: '导入的光影包（' + ShaderPacks.list.length + '）'
      });
      for (const pk of ShaderPacks.list) ops.push({
        t: 'pack',
        pack: pk,
        currentId: cur.id,
        on: s.shaders > 0 && cur.id === pk.id
      });
    } else ops.push({
      t: 'note',
      text: '还没有导入过光影包。支持 Iris / OptiFine 的 zip（里面要有 shaders/ 文件夹）与简易 JSON 包。',
      color: '#8792a4',
      maxLines: 2
    });
    ops.push({
      t: 'gap'
    });
    ops.push({
      t: 'action',
      name: '导入光影包…',
      btn: '选择文件',
      tip: '① Iris / OptiFine 光影包：zip（里面有 shaders/ 目录，可含 shaders.properties 与 lang/）——解析出可配置项，使用内置管线作兼容层。\n② 简易光影包：zip 或 .json，含 voxel-shader.json：{"name":"…","base":"high","settings":{"bloom":140,"saturation":120,…}}（参数名同内置光影配置）。\n支持一次选多个文件。',
      act: () => this.importShaders()
    });
    ops.push({
      t: 'note',
      text: 'Iris/OptiFine 的 GLSL 着色器无法在浏览器里直接运行：导入后会解析 shaders.properties 的 screen / slider / option / profile 生成配置页面。',
      color: '#7f8a9c',
      maxLines: 2
    });
    return ops;
  }
  shaderConfigOps(pack) {
    const g = this.game,
      s = g.settings,
      active = s.shaders > 0 && ShaderPacks.current(s).id === pack.id;
    const ops = [];
    if (this.msg) ops.push({
      t: 'note',
      text: this.msg.text,
      color: this.msg.color || '#9fe08f',
      maxLines: 2
    });
    ops.push({
      t: 'section',
      name: pack.name + (active ? ' · 已启用' : '')
    });
    if (!active) ops.push({
      t: 'action',
      name: '启用这个光影包',
      btn: '启用',
      tip: '现在启用的不是它。点这里切过去；配置的改动会立刻生效。',
      act: () => {
        if (!(g.renderer && g.renderer.fx && g.renderer.fx.ok)) {
          this.msg = {
            text: '这台设备编译不了内置光影，无法启用。',
            color: '#ff8a80'
          };
          return;
        }
        ShaderPacks.enable(g, pack);
        this.msg = {
          text: '已启用：' + pack.name + (pack.kind === 'iris' ? '（Iris 兼容层）' : ''),
          color: '#9fe08f'
        };
      }
    });
    if (pack.kind === 'iris') {
      const n = pack.notes || {};
      ops.push({
        t: 'note',
        text: this.packWarn(pack),
        color: '#E8C77A',
        maxLines: 5
      });
      const profs = pack.profiles && pack.profiles.names || [];
      if (profs.length) {
        ops.push({
          t: 'choice',
          name: '配置文件',
          values: ['', ...profs],
          get: () => ShaderPacks.values(g, pack)['@profile'] || '',
          fmt: v => v || '自定义',
          set: name => {
            const all = ShaderPacks.values(g, pack);
            if (name) {
              const set = pack.profiles.sets[name] || {};
              for (const o of pack.options) if (set[o.id] !== undefined) all[o.id] = irisCoerce(o, set[o.id]);
              all['@profile'] = name;
            } else all['@profile'] = '';
            s.fxValues = s.fxValues || {};
            s.fxValues[pack.id] = all;
            ShaderPacks.ensure(g, pack);
          },
          tip: 'Iris 的 profile（光影包自带的几套预设）。选一个会一次套用它保存的选项值；再单独改任何一项，就变成「自定义」。'
        });
      }
      if (pack.options.length) ops.push({
        t: 'section',
        name: '光影包选项（' + pack.options.length + '）'
      });else ops.push({
        t: 'note',
        text: '这个包没有 shaders.properties，或其中没有可识别的 screen / slider / option 配置项；仍可启用（内置「高」档管线，参数默认），或在返回后调内置参数。',
        color: '#9aa6b8',
        maxLines: 3
      });
      for (const o of pack.options) {
        const curOf = () => {
          const vv = g.settings.fxValues && g.settings.fxValues[pack.id];
          return vv && vv[o.id] !== undefined ? vv[o.id] : o.def;
        };
        const setV = v => {
          s.fxValues = s.fxValues || {};
          s.fxValues[pack.id] = s.fxValues[pack.id] || {};
          s.fxValues[pack.id][o.id] = v;
          delete s.fxValues[pack.id]['@profile'];
          ShaderPacks.ensure(g, pack);
        };
        const pn = o.map ? (FX_PARAMS.find(p => p.k === o.map) || {}).name || o.map : '';
        const tip = (o.desc ? o.desc + '\n' : 'Iris/OptiFine 的选项（' + o.id + '）。\n') + (o.map ? '兼容层：近似映射到内置光影的「' + pn + '」。' : '兼容层：只保存你的选择，不会改变当前内置管线的画面。');
        const nm = o.label + (o.map ? '' : '（仅保存）');
        if (o.type === 'slider') ops.push({
          t: 'slider',
          name: nm,
          min: o.min,
          max: o.max,
          step: o.step || 1,
          get: curOf,
          set: setV,
          fmt: v => typeof v === 'number' && !Number.isInteger(v) ? String(Math.round(v * 100) / 100) : String(v),
          tip
        });else if (o.type === 'toggle') ops.push({
          t: 'toggle',
          name: nm,
          get: () => !!curOf(),
          set: v => setV(v ? 1 : 0),
          tip
        });else ops.push({
          t: 'choice',
          name: nm,
          values: o.values && o.values.length ? o.values : [o.def],
          get: curOf,
          fmt: v => o.map === 'shadow' && typeof v === 'number' ? v ? v + '×' + v : '关' : o.vlabels && o.vlabels[v] ? o.vlabels[v] : String(v),
          set: setV,
          tip
        });
      }
    } else {
      if (pack.kind === 'simple') ops.push({
        t: 'note',
        text: '简易光影包（voxel-shader.json）：基础是内置「' + FX_NAMES[pack.base] + '」档' + (pack.desc ? '；' + pack.desc : '') + '。下面是它的默认参数和你改过的值。',
        color: '#9aa6b8',
        maxLines: 3
      });else ops.push({
        t: 'note',
        text: '内置光影 · ' + FX_NAMES[pack.level] + '：下面每一项都在这一档的默认值上覆盖；改动保存后立刻生效。',
        color: '#9aa6b8',
        maxLines: 2
      });
      ops.push({
        t: 'section',
        name: '参数'
      });
      const base = ShaderPacks.baseLevel(pack);
      const write = (k, v) => {
        s.fxConfig = s.fxConfig || {};
        const cur = Object.assign({}, pack.kind === 'simple' ? pack.settings : null, s.fxConfig[pack.id] || {});
        cur[k] = v;
        s.fxConfig[pack.id] = pack.kind === 'simple' ? fxSanitize(base, cur) : cur;
      };
      for (const p of FX_PARAMS) {
        const curOf = () => ShaderPacks.params(g, pack)[p.k];
        const f = v => p.fmt ? p.fmt(v) : v + (p.unit || '');
        if (p.kind === 'range') ops.push({
          t: 'slider',
          name: p.name,
          min: p.min,
          max: p.max,
          step: p.step,
          get: curOf,
          set: v => write(p.k, v),
          fmt: f,
          tip: p.tip
        });else if (p.kind === 'toggle') ops.push({
          t: 'toggle',
          name: p.name,
          get: () => !!curOf(),
          set: v => write(p.k, v ? 1 : 0),
          tip: p.tip
        });else ops.push({
          t: 'choice',
          name: p.name,
          values: p.values,
          get: curOf,
          fmt: f,
          set: v => write(p.k, v),
          tip: p.tip
        });
      }
    }
    ops.push({
      t: 'gap'
    });
    ops.push({
      t: 'action',
      name: '重置这个光影包的参数',
      btn: '重置',
      tip: '把这一包的参数恢复成默认值（内置光影回到这一档的默认；简易包回到 voxel-shader.json 里的值；Iris 包回到它 option.* 的默认值与「自定义」配置文件）。',
      act: () => {
        ShaderPacks.resetPack(g, pack);
        this.msg = {
          text: '已重置「' + pack.name + '」的参数。',
          color: '#ffd479'
        };
      }
    });
    if (pack.kind !== 'builtin') ops.push({
      t: 'action',
      name: '删除这个光影包',
      btn: '删除',
      tip: '从列表里删除这个导入的光影包（它的配置也一起删掉）。',
      act: () => this.confirmDeletePack(pack)
    });
    return ops;
  }

  // ---- 导入 / 删除 -------------------------------------------------------------------------
  importShaders() {
    vuiPickFiles('.zip,.json,application/zip,application/json', true, files => {
      if (files && files.length) this.doImportShaders(files);
    });
  }
  async doImportShaders(files) {
    const g = this.game,
      s = g.settings;
    this.busy = '正在读取光影包…（' + files.length + ' 个文件）';
    this.msg = null;
    this.layout();
    let ok = 0,
      last = null,
      err = '';
    for (const f of files) {
      try {
        const p = await vuiShaderImportFile(f);
        const old = ShaderPacks.list.find(x => x.name === p.name);
        if (old) {
          p.id = old.id;
          ShaderPacks.list[ShaderPacks.list.indexOf(old)] = p;
          if (s.fxConfig) delete s.fxConfig[p.id];
          if (s.fxValues) delete s.fxValues[p.id];
        } else ShaderPacks.list.push(p);
        ok++;
        last = p;
      } catch (e) {
        err = e && e.message || String(e);
        console.warn('[光影] 导入失败', e);
      }
    }
    ShaderPacks.save();
    this.busy = '';
    if (ok) {
      this.msg = {
        text: ok === 1 ? '已导入「' + last.name + '」：点它这一行启用，点「配置」调参数。' : '已导入 ' + ok + ' 个光影包：点对应的行启用。',
        color: '#9fe08f'
      };
      if (err) this.msg.text += '（另有文件失败：' + err + '）';
      g.ui.message(ok === 1 ? '已导入光影包「' + last.name + '」' : '已导入 ' + ok + ' 个光影包', '#7FE08F');
    } else this.msg = {
      text: '导入失败：' + err,
      color: '#ff8a80'
    };
    if (this.game.ui.screen === this) this.layout();
  }
  confirmDeletePack(pack) {
    const g = this.game;
    g.ui.open(new ConfirmScreen(g, '删除光影包', '确定删除“' + pack.name + '”吗？它的配置也会一起删掉。', '删除', ok => {
      if (ok) {
        ShaderPacks.removePack(g, pack.id);
        this.msg = {
          text: '已删除光影包：' + pack.name,
          color: '#ffd479'
        };
        this.shaderView = 'list';
        this.configId = null;
        this.scroll = 0;
      }
      g.ui.open(this);
    }));
  }

  // ---- 布局 --------------------------------------------------------------------------------
  layout() {
    const ui = this.game.ui,
      g = this.game,
      W = ui.w,
      H = ui.h;
    this.W = W;
    this.H = H;
    this.mx = Math.max(8, Math.round((W - 460) / 2));
    this.PW = W - this.mx * 2;
    this.CT = 42;
    this.descTop = H - 47;
    this.descH = 22;
    this.FY = H - 22;
    const CB = this.descTop - 3;
    this.CB = CB;
    // 分页按钮
    const tabW = Math.min(82, Math.floor((this.PW - 12) / 5)),
      gap = 3,
      totalT = tabW * 5 + gap * 4,
      tx0 = Math.round((W - totalT) / 2);
    this.tabs = this.tabsDef.map(([id, label], i) => ({
      id,
      label,
      x: tx0 + i * (tabW + gap),
      y: 20,
      w: tabW,
      h: 18,
      kb: false,
      onClick: () => this.setTab(id)
    }));
    // 选项行
    const ops = this.opsFor(this.tab),
      rows = [];
    for (const op of ops) {
      let h = 26;
      if (op.t === 'section') h = 18;else if (op.t === 'note') {
        op._lines = vuiWrap(op.text, this.PW - 14, op.maxLines || 2);
        h = op._lines.length * 10 + 5;
      } else if (op.t === 'pack') h = 31;else if (op.t === 'gap') h = 6;
      rows.push({
        op,
        h
      });
    }
    let total = 0;
    for (const r of rows) total += r.h;
    this.scrollMax = Math.max(0, total - (CB - this.CT - 2));
    this.scroll = clamp(this.scroll || 0, 0, this.scrollMax);
    let y = this.CT + 2 - this.scroll;
    this.hits = [];
    this.widgets = [];
    this.footBtns = [];
    for (const t of this.tabs) this.hits.push(t);
    for (const r of rows) {
      const op = r.op,
        h = r.h,
        hh = h - 2;
      r.x = this.mx;
      r.y = y;
      r.w = this.PW;
      r.h = h;
      r.hh = hh;
      const inside = y >= this.CT && y + h <= CB + 3;
      if (inside) this.addRowHit(r);
      y += h;
    }
    this.rows = rows;
    // 页脚
    const cx = W / 2,
      fy = this.FY;
    if (this.shaderView === 'config') {
      this.footBtns.push({
        x: Math.round(cx - 86),
        y: fy,
        w: 80,
        h: 20,
        label: '返回列表',
        kb: true,
        onClick: () => this.back()
      }, {
        x: Math.round(cx + 6),
        y: fy,
        w: 80,
        h: 20,
        label: '完成',
        style: 'primary',
        kb: true,
        onClick: () => this.done()
      });
    } else this.footBtns.push({
      x: Math.round(cx - 44),
      y: fy,
      w: 88,
      h: 20,
      label: '完成',
      style: 'primary',
      kb: true,
      onClick: () => this.done()
    });
    for (const b of this.footBtns) this.hits.push(b);
    if (this._focusW && this.kbWidgets().indexOf(this._focusW) < 0) this._focusW = null;
  }
  done() {
    this.game.saveSettings();
    this.game.ui.open(this.parent);
  }
  addRowHit(r) {
    const op = r.op,
      x = r.x,
      y = r.y,
      w = r.w,
      hh = r.hh,
      ctrlW = Math.min(140, Math.max(84, Math.round(w * 0.43))),
      sx = x + w - ctrlW - 8;
    if (op.t === 'section' || op.t === 'note' || op.t === 'gap' || op.t === 'disabled') return;
    if (op.t === 'slider') {
      const sy = y + Math.round((hh - 14) / 2);
      const wg = {
        slider: true,
        x: sx,
        y: sy,
        w: ctrlW,
        h: 14,
        value: clamp((op.get() - op.min) / (op.max - op.min), 0, 1),
        opt: op,
        label: () => op.name + '：' + op.fmt(op.get()),
        onChange: nv => {
          const raw = op.min + nv * (op.max - op.min),
            step = op.step || 1,
            val = clamp(Math.round(raw / step) * step, op.min, op.max);
          op.set(val);
          wg.value = clamp((op.get() - op.min) / (op.max - op.min), 0, 1);
          this.afterChange(false);
        }
      };
      this.widgets.push(wg);
      r.ctrl = {
        x: sx,
        y: sy,
        w: ctrlW,
        h: 14
      };
      return;
    }
    const hit = {
      x,
      y,
      w,
      h: hh,
      opt: op,
      kb: true,
      label: () => op.name,
      onClick: () => this.activate(op)
    };
    if (op.t === 'pack') {
      // 行内的「配置 / 删除」小按钮：先放进 hits，点它们不会触发整行的启用
      const subs = [],
        pk = op.pack;
      let rx = x + w - 8;
      const sy = y + Math.round((hh - 16) / 2);
      if (pk.kind !== 'builtin') {
        const del = {
          x: rx - 34,
          y: sy,
          w: 34,
          h: 16,
          label: '删除',
          style: 'danger',
          kb: false,
          onClick: () => this.confirmDeletePack(pk)
        };
        rx -= 34 + 4;
        subs.unshift(del);
      }
      const cfg = {
        x: rx - 34,
        y: sy,
        w: 34,
        h: 16,
        label: '配置',
        style: 'ghost',
        kb: false,
        onClick: () => this.enterConfig(pk)
      };
      subs.unshift(cfg);
      r.subs = subs;
      for (const sb of subs) this.hits.push(sb);
      r.subRight = x + w - 8 - rx;
    }
    this.hits.push(hit);
  }
  activate(op) {
    const g = this.game;
    if (op.t === 'toggle') {
      op.set(!op.get());
      this.afterChange(true);
    } else if (op.t === 'choice') {
      const vs = op.values,
        cur = op.get();
      let i = vs.indexOf(cur);
      op.set(vs[(i + 1) % vs.length]);
      this.afterChange(true);
    } else if (op.t === 'action') {
      op.act();
      this.afterChange(true);
    } else if (op.t === 'pack') {
      const pk = op.pack,
        s = g.settings;
      const isOn = s.shaders > 0 && ShaderPacks.current(s).id === pk.id;
      if (isOn) return;
      if (!(g.renderer && g.renderer.fx && g.renderer.fx.ok)) {
        this.msg = {
          text: '这台设备 / 浏览器编译不了内置光影，无法启用。',
          color: '#ff8a80'
        };
        this.layout();
        return;
      }
      ShaderPacks.enable(g, pk);
      this.msg = {
        text: '已启用：' + pk.name + (pk.kind === 'iris' ? '（Iris 兼容层：内置「高」档管线，未运行包内 GLSL）' : pk.kind === 'simple' ? '（简易光影包）' : ''),
        color: '#9fe08f'
      };
      g.ui.message('光影已切换到 ' + pk.name, '#7FE08F');
      this.afterChange(true);
      // 启用后的提示行会把列表往下挤：把刚选中的这一行滚回可见范围里
      this.revealCurrentPack();
    }
  }

  // ---- 绘制 --------------------------------------------------------------------------------
  draw(ui) {
    const c = ui.ctx,
      g = this.game,
      W = this.W,
      H = this.H,
      mx = this.mx,
      PW = this.PW;
    ui.menuBackground();
    c.fillStyle = 'rgba(6,9,14,0.68)';
    c.fillRect(0, 0, W, H);
    Font.center(c, this.shaderView === 'config' ? '光影配置' : this.tab === 'shaders' ? '视频设置 · 光影' : '视频设置', W / 2, 5, '#FFFFFF');
    // 分页
    for (const t of this.tabs) {
      const hov = ui.hit(t),
        sel = this.tab === t.id;
      vuiBox(c, t.x, t.y, t.w, t.h, 4, sel ? '#3a6fd0' : hov ? '#3a4050' : 'rgba(35,40,50,0.92)', sel ? '#9fc3ff' : hov ? '#7b8598' : '#454b58', 1);
      Font.center(c, t.label, t.x + t.w / 2, t.y + (t.h - 8) / 2, sel ? '#FFFFFF' : hov ? '#EEF3FB' : '#AAB3C2');
    }
    // 选项列表（裁剪）
    const hovered = ui.mouse.x >= mx && ui.mouse.x < mx + PW + 4 && ui.mouse.y >= this.CT && ui.mouse.y < this.CB;
    let hoverRow = null;
    if (hovered) for (const r of this.rows) if (ui.mouse.y >= r.y && ui.mouse.y < r.y + r.h) {
      hoverRow = r;
      break;
    }
    c.save();
    c.beginPath();
    c.rect(mx - 2, this.CT, PW + 4, this.CB - this.CT);
    c.clip();
    for (const r of this.rows) {
      if (r.y + r.h < this.CT - 2 || r.y > this.CB + 2) continue;
      this.drawRow(c, ui, r, r === hoverRow);
    }
    c.restore();
    // 滚动条
    if (this.scrollMax > 0) {
      const sx = Math.min(W - 5, mx + PW + 2),
        sh = this.CB - this.CT,
        th = Math.max(18, Math.round(sh * sh / (sh + this.scrollMax)));
      c.fillStyle = 'rgba(255,255,255,0.08)';
      c.fillRect(sx, this.CT, 3, sh);
      c.fillStyle = 'rgba(160,185,230,0.55)';
      c.fillRect(sx, this.CT + Math.round((sh - th) * this.scroll / this.scrollMax), 3, th);
    }
    // 说明面板
    let hop = hoverRow ? hoverRow.op : null;
    if (!hop && this._focusW && this._focusW.opt) hop = this._focusW.opt;
    const tipStr = hop ? this.tipOf(hop, hoverRow) : '';
    vuiBox(c, mx, this.descTop, PW, this.descH, 3, 'rgba(10,13,19,0.9)', '#39404d', 1);
    if (tipStr) {
      const lines = vuiWrap(tipStr, PW - 12, 2);
      for (let i = 0; i < lines.length; i++) vuiText(c, lines[i], mx + 6, this.descTop + (lines.length === 1 ? 7 : 2 + i * 10), '#DCE3EE');
    } else vuiText(c, '将鼠标移到选项上查看说明 · 所有改动都会立即生效并保存', mx + 6, this.descTop + 7, '#8792a4');
    // 页脚
    for (const b of this.footBtns) vuiDrawBtn(c, b, ui.hit(b));
    // 键盘焦点框
    const fw = this._focusW;
    if (fw && fw.x !== undefined && fw.w) {
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 2;
      vuiRound(c, fw.x - 2, fw.y - 2, fw.w + 4, fw.h + 4, 5);
      c.stroke();
    }
  }
  tipOf(op, row) {
    if (op.t === 'pack') return this.packTip(op.pack);
    if (op.t === 'note') return '';
    return op.tip || '';
  }
  drawRow(c, ui, r, hovered) {
    const op = r.op,
      x = r.x,
      y = r.y,
      w = r.w,
      hh = r.hh,
      right = x + w - 8;
    if (op.t === 'gap') return;
    if (op.t === 'section') {
      vuiText(c, op.name, x + 2, y + 5, '#8fa7cc');
      c.fillStyle = 'rgba(120,140,170,0.2)';
      c.fillRect(x + 2, y + 15, w - 4, 1);
      return;
    }
    if (op.t === 'note') {
      const lines = op._lines || vuiWrap(op.text, w - 14, op.maxLines || 2);
      for (let i = 0; i < lines.length; i++) vuiText(c, lines[i], x + 4, y + 2 + i * 10, op.color || '#9aa6b8');
      return;
    }
    const focused = this._focusW && this._focusW.opt === op;
    if (hovered || focused) vuiBox(c, x, y, w, hh, 3, hovered ? 'rgba(255,255,255,0.075)' : 'rgba(110,150,240,0.14)', hovered ? 'rgba(255,255,255,0.08)' : null, 1);
    if (op.t === 'pack') {
      this.drawPackRow(c, ui, r, hovered);
      return;
    }
    const ctrlW = Math.min(140, Math.max(84, Math.round(w * 0.43))),
      sx = x + w - ctrlW - 8,
      maxNameW = sx - (x + 9) - 8;
    const ny = y + Math.round((hh - 8) / 2);
    const nameColor = op.t === 'disabled' ? '#8a909b' : hovered || focused ? '#FFFFFF' : '#E9EDF4';
    vuiText(c, vuiFit(op.name, maxNameW), x + 9, ny, nameColor);
    if (op.t === 'disabled') {
      Font.draw(c, vuiFit(op.why || '暂不支持', ctrlW), right - Font.width(vuiFit(op.why || '暂不支持', ctrlW)), ny, '#7d8490');
      return;
    }
    if (op.t === 'slider') {
      const sw = ctrlW,
        sh = 14,
        sy = y + Math.round((hh - sh) / 2),
        p = clamp((op.get() - op.min) / (op.max - op.min), 0, 1);
      vuiBox(c, sx, sy, sw, sh, 3, '#12161d', hovered ? '#6b7a94' : '#4a5262', 1);
      const fw = Math.max(0, Math.round(sw * p));
      if (fw > 0) {
        vuiBox(c, sx, sy, Math.max(3, fw), sh, 3, hovered ? '#3d74d2' : '#3265bf', hovered ? '#86b2ff' : '#5b8ce0', 1);
      }
      Font.center(c, vuiFit(op.fmt(op.get()), sw - 8), sx + sw / 2, sy + (sh - 8) / 2, '#FFFFFF');
      return;
    }
    if (op.t === 'toggle') {
      const on = !!op.get(),
        sw = 24,
        sh = 12,
        sy = y + Math.round((hh - sh) / 2),
        tx = right - sw;
      Font.draw(c, on ? '开' : '关', tx - 6 - Font.width(on ? '开' : '关'), ny, on ? '#BFEFCB' : '#9AA3B2');
      vuiBox(c, tx, sy, sw, sh, 6, on ? '#3e8f5a' : '#3a404b', on ? '#7fd49b' : '#5a6270', 1);
      c.fillStyle = on ? '#E9FFEF' : '#B9C1CF';
      c.beginPath();
      c.arc(tx + (on ? sw - 6 : 6), sy + sh / 2, 4.5, 0, Math.PI * 2);
      c.fill();
      return;
    }
    if (op.t === 'choice') {
      const bw = Math.min(ctrlW, 132),
        bx = right - bw,
        bh = 16,
        by = y + Math.round((hh - bh) / 2);
      vuiBox(c, bx, by, bw, bh, 3, hovered ? '#48505e' : '#333842', hovered ? '#9fb6e8' : '#565d6b', 1);
      Font.center(c, vuiFit(op.fmt(op.get()), bw - 8), bx + bw / 2, by + (bh - 8) / 2, '#FFFFFF');
      return;
    }
    if (op.t === 'action') {
      const label = op.btn || '›';
      Font.draw(c, label, right - Font.width(label), ny, hovered ? '#BFD8FF' : '#8FB5F0');
      return;
    }
  }
  drawPackRow(c, ui, r, hovered) {
    const op = r.op,
      pk = op.pack,
      x = r.x,
      y = r.y,
      w = r.w,
      hh = r.hh;
    const isCur = op.currentId === pk.id;
    if (isCur) {
      vuiBox(c, x, y, w, hh, 3, 'rgba(70,120,220,0.18)', 'rgba(120,170,255,0.38)', 1);
      c.fillStyle = '#6ea4ff';
      c.fillRect(x + 1, y + 3, 2, hh - 6);
    } else if (hovered) vuiBox(c, x, y, w, hh, 3, 'rgba(255,255,255,0.075)', 'rgba(255,255,255,0.09)', 1);
    // 单选圈
    const rx = x + 15,
      ry = y + Math.round((hh - 12) / 2) + 6;
    c.beginPath();
    c.arc(rx, ry, 5.5, 0, Math.PI * 2);
    c.strokeStyle = isCur ? '#9fc3ff' : '#6f798a';
    c.lineWidth = 1.5;
    c.stroke();
    if (op.on) {
      c.beginPath();
      c.arc(rx, ry, 3, 0, Math.PI * 2);
      c.fillStyle = '#6ea4ff';
      c.fill();
    }
    let subRight = w - 8;
    for (const sb of r.subs || []) subRight = Math.min(subRight, sb.x - 4);
    const nameW = subRight - (x + 26) - 6;
    vuiText(c, vuiFit(pk.name, nameW), x + 26, y + 5, isCur ? '#FFFFFF' : '#E9EDF4');
    vuiText(c, vuiFit(this.packSub(pk), nameW), x + 26, y + 17, isCur ? '#A9C4EE' : '#8B95A6');
    for (const sb of r.subs || []) vuiDrawBtn(c, sb, ui.hit(sb));
  }
}

// 光影页里按 id 取包（内置包不在导入列表里）：ShaderPacks.byId
ShaderPacks.byId = function (id) {
  if (!id) return null;
  if (id.startsWith('builtin:')) {
    const n = +id.slice(8);
    return n >= 1 && n < FX_NAMES.length ? this.builtin(n) : null;
  }
  return this.get(id);
};


// ---- 资源包（原版式「可用 / 已选」两栏；贴图替换包） ---------------------------------------
// 支持 Java 版资源包 zip / 文件夹里的 assets/minecraft/textures/block 与 item 下的 PNG：
// 方块贴图 → 图集对应层；物品贴图 → i_<名字> 层。启用时 renderer.setLayer 写进纹理数组
// （含 mipmap / 动画帧）并重建物品栏图标；停用 / 排序时从原版像素重新应用。存 localStorage。
function rpB64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]);
  return btoa(s);
}
function rpB64Dec(str) {
  const s = atob(str),
    u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}
function rpMcText(v) {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(rpMcText).join('');
  if (v && typeof v === 'object') return (v.text || '') + (v.extra ? rpMcText(v.extra) : '');
  return '';
}
function rpStripExt(name) {
  return String(name || '').replace(/^.*[\\/]/, '').replace(/\.(zip|json)$/i, '');
}
// 把一张图（或竖直动画条的一帧）用最近邻缩到 16×16，取出 RGBA 字节
function rpImgPixels(img, sx, sy, sw) {
  const cv = document.createElement('canvas');
  cv.width = 16;
  cv.height = 16;
  const cx = cv.getContext('2d', {willReadFrequently: true});
  cx.imageSmoothingEnabled = false;
  cx.clearRect(0, 0, 16, 16);
  if (sw) cx.drawImage(img, sx, sy, sw, sw, 0, 0, 16, 16);else cx.drawImage(img, 0, 0, img.width, img.height, 0, 0, 16, 16);
  return new Uint8Array(cx.getImageData(0, 0, 16, 16).data.buffer.slice(0));
}
function rpLoadImage(u8) {
  return new Promise((res, rej) => {
    const blob = new Blob([u8], {type: 'image/png'}),
      url = URL.createObjectURL(blob),
      img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      res(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('PNG 解码失败'));
    };
    img.src = url;
  });
}
// 一个 zip 里的方块 / 物品贴图 → {name, desc, src, imgs, skipped, filesN}
async function rpCollectFromZip(file) {
  if (typeof fflate === 'undefined' || !fflate.unzipSync) throw new Error('zip 解包器（fflate）没有加载，无法读取 zip');
  if (file.size > 64 * 1024 * 1024) throw new Error('zip 太大（超过 64 MB）');
  let unz;
  try {
    unz = fflate.unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: f => !/\/$/.test(f.name)
    });
  } catch (e) {
    throw new Error('无法解压：它可能不是 zip 文件，或者已经损坏');
  }
  let meta = null;
  const imgs = [];
  let skipped = 0,
    filesN = 0;
  for (const raw of Object.keys(unz)) {
    const path = raw.replace(/\\/g, '/').replace(/^\.\//, '');
    if (/(^|\/)(__MACOSX|\.DS_Store)/.test(path)) continue;
    if (/(^|\/)pack\.mcmeta$/i.test(path)) {
      try {
        meta = JSON.parse(vuiTextDecode(unz[raw]));
      } catch (e) {}
      continue;
    }
    if (!/\.png$/i.test(path)) continue;
    const m = /^assets\/([^/]+)\/textures\/(block|item)\/(.+)\.png$/i.exec(path) || /^textures\/(block|item)\/(.+)\.png$/i.exec(path);
    if (!m || m.length === 3 && /^assets\//i.test(path)) {
      if (/\/textures\//i.test(path)) skipped++;
      continue;
    }
    let ns = 'minecraft',
      dir,
      rest;
    if (m.length === 4) {
      ns = m[1];
      dir = m[2].toLowerCase();
      rest = m[3];
    } else {
      dir = m[1].toLowerCase();
      rest = m[2];
    }
    if (ns !== 'minecraft') {
      skipped++;
      continue;
    }
    const base = rest.split('/').pop();
    const u8 = unz[raw];
    if (!u8 || !u8.length || u8.length > 6 * 1024 * 1024) {
      skipped++;
      continue;
    }
    imgs.push({
      dir,
      base,
      u8,
      path
    });
    filesN++;
  }
  let desc = '';
  try {
    desc = rpMcText(meta && meta.pack && meta.pack.description).slice(0, 120);
  } catch (e) {}
  return {
    name: desc || rpStripExt(file.name) || '资源包',
    desc,
    src: file.name,
    imgs,
    skipped,
    filesN
  };
}
// 文件夹导入（<input webkitdirectory>）：整个文件夹算一个包
async function rpCollectFromFolder(files) {
  const root = ((files[0] && files[0].webkitRelativePath) || '资源包').split('/')[0] || '资源包';
  let meta = null;
  const imgs = [];
  let skipped = 0,
    filesN = 0;
  for (const f of files) {
    const full = f.webkitRelativePath || f.name;
    const rel = full.split('/').slice(1).join('/');
    if (!rel || /(^|\/)(__MACOSX|\.DS_Store)/.test(rel)) continue;
    if (/(^|\/)pack\.mcmeta$/i.test(rel)) {
      try {
        meta = JSON.parse(await f.text());
      } catch (e) {}
      continue;
    }
    if (!/\.png$/i.test(rel)) continue;
    const m = /^assets\/([^/]+)\/textures\/(block|item)\/(.+)\.png$/i.exec(rel) || /^textures\/(block|item)\/(.+)\.png$/i.exec(rel);
    if (!m) {
      if (/\/textures\//i.test(rel)) skipped++;
      continue;
    }
    let ns = 'minecraft',
      dir,
      rest;
    if (m.length === 4) {
      ns = m[1];
      dir = m[2].toLowerCase();
      rest = m[3];
    } else {
      dir = m[1].toLowerCase();
      rest = m[2];
    }
    if (ns !== 'minecraft') {
      skipped++;
      continue;
    }
    if (f.size > 6 * 1024 * 1024) {
      skipped++;
      continue;
    }
    try {
      imgs.push({
        dir,
        base: rest.split('/').pop(),
        u8: new Uint8Array(await f.arrayBuffer()),
        path: rel
      });
      filesN++;
    } catch (e) {
      skipped++;
    }
  }
  let desc = '';
  try {
    desc = rpMcText(meta && meta.pack && meta.pack.description).slice(0, 120);
  } catch (e) {}
  return {
    name: desc || root,
    desc,
    src: root + '/',
    imgs,
    skipped,
    filesN
  };
}
// 解出一包贴图的像素（16×16 RGBA，动画贴图拆成多帧）
async function rpBuildPack(col) {
  if (!col.imgs.length) {
    throw new Error(col.filesN || col.skipped ? '找到的贴图都对不上本复刻版的路径（需要 assets/minecraft/textures/block 或 item 下的 PNG）' : '没有找到 assets/minecraft/textures/block 或 item 下的 PNG 贴图（可能不是 Java 版资源包）');
  }
  if (col.imgs.length > 2500) throw new Error('这个包里的贴图太多了（' + col.imgs.length + ' 张，最多 2500 张）');
  const px = new Map();
  let matched = 0,
    unmatched = 0,
    skipped = col.skipped || 0,
    frames = 0;
  for (const it of col.imgs) {
    let layer = -1;
    if (it.dir === 'block') {
      if (ASSETS.tiles[it.base] !== undefined) layer = ASSETS.tiles[it.base];
    } else if (ASSETS.tiles['i_' + it.base] !== undefined) layer = ASSETS.tiles['i_' + it.base];else if (ASSETS.tiles[it.base] !== undefined) layer = ASSETS.tiles[it.base];
    if (layer < 0) {
      unmatched++;
      continue;
    }
    let img;
    try {
      img = await rpLoadImage(it.u8);
    } catch (e) {
      skipped++;
      continue;
    }
    try {
      const anim = it.dir === 'block' && ASSETS.anims ? ASSETS.anims[it.base] | 0 : 0;
      if (anim > 1) {
        if (img.height > img.width && img.height % img.width === 0) {
          const n = Math.min(anim, Math.floor(img.height / img.width));
          for (let i = 0; i < n; i++) {
            px.set(layer + i, rpImgPixels(img, 0, i * img.width, img.width));
            frames++;
          }
        } else {
          const p = rpImgPixels(img, 0, 0, 0);
          for (let i = 0; i < anim; i++) {
            px.set(layer + i, p.slice());
            frames++;
          }
        }
      } else px.set(layer, rpImgPixels(img, 0, 0, 0));
      matched++;
    } catch (e) {
      skipped++;
    }
  }
  if (!matched) throw new Error('找到了 ' + col.imgs.length + ' 张方块 / 物品贴图，但都对不上本复刻版的贴图名（可能是模组包或基岩版资源包）');
  return {
    id: 'rp:' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    name: String(col.name || '资源包').slice(0, 48),
    desc: col.desc || '',
    src: col.src || '',
    at: Date.now(),
    px,
    stats: {
      tiles: px.size,
      files: matched,
      unmatched,
      skipped,
      frames
    }
  };
}
const ResourcePacks = {
  KEY: 'mcjs-resource-packs',
  packs: [],
  order: [],
  loaded: false,
  saveFailed: false,
  _base: null,
  _touched: [],
  load() {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = JSON.parse(localStorage.getItem(this.KEY) || 'null');
      if (!raw || !Array.isArray(raw.packs)) return;
      const packs = [];
      for (const p of raw.packs) {
        if (!p || !p.id || !p.name || !Array.isArray(p.px)) continue;
        try {
          packs.push({
            id: p.id,
            name: p.name,
            desc: p.desc || '',
            src: p.src || '',
            at: p.at || 0,
            stats: p.stats || {},
            px: new Map(p.px.map(([k, v]) => [+k, rpB64Dec(v)]))
          });
        } catch (e) {/* 坏掉的一个包不拖累别的 */}
      }
      this.packs = packs;
      this.order = (Array.isArray(raw.order) ? raw.order : []).filter(id => packs.some(p => p.id === id));
    } catch (e) {
      console.warn('[资源包] 读取本机存档失败', e);
    }
  },
  save() {
    try {
      localStorage.setItem(this.KEY, JSON.stringify({
        v: 1,
        packs: this.packs.map(p => ({
          id: p.id,
          name: p.name,
          desc: p.desc,
          src: p.src,
          at: p.at,
          stats: p.stats,
          px: [...p.px].map(([k, v]) => [k, rpB64(v)])
        })),
        order: this.order
      }));
      this.saveFailed = false;
      return true;
    } catch (e) {
      this.saveFailed = true;
      console.warn('[资源包] 保存失败（可能太大）', e);
      return false;
    }
  },
  get(id) {
    return this.packs.find(p => p.id === id) || null;
  },
  addPack(pack) {
    const old = this.packs.find(p => p.name === pack.name);
    if (old) {
      pack.id = old.id;
      this.packs[this.packs.indexOf(old)] = pack;
    } else this.packs.push(pack);
    return pack;
  },
  remove(id) {
    this.packs = this.packs.filter(p => p.id !== id);
    this.order = this.order.filter(x => x !== id);
    this.save();
  },
  // 把「已选」按顺序应用到图集；返回 {ok, tiles, packs}
  apply(g) {
    const r = g && g.renderer;
    if (!r || !r.tileData || typeof r.setLayer !== 'function') return {
      ok: false,
      reason: '渲染器还没准备好'
    };
    if (!this._base) this._base = new Uint8ClampedArray(r.tileData);
    const base = this._base;
    // 先把上次改过的层还原成原版贴图
    for (const k of this._touched || []) {
      if ((k + 1) * 1024 <= base.length) r.setLayer(k, base.subarray(k * 1024, k * 1024 + 1024));
    }
    const touched = new Set();
    let n = 0;
    // order 从上到下 = 优先级从高到低 → 从后往前应用，最上面（最后应用）的覆盖赢
    for (let i = this.order.length - 1; i >= 0; i--) {
      const p = this.get(this.order[i]);
      if (!p) continue;
      for (const [k, px] of p.px) {
        r.setLayer(k, px);
        touched.add(k);
      }
      n++;
    }
    this._touched = [...touched];
    // 物品栏 / 合成 / 方块图标是从贴图预先画好的：重建一次才会变
    try {
      if (typeof r.buildIcons === 'function') r.buildIcons();
    } catch (e) {
      console.warn('[资源包] 重建图标失败', e);
    }
    try {
      if (g.ui) g.ui.dirtTile = null;
    } catch (e) {}
    return {
      ok: true,
      tiles: touched.size,
      packs: n
    };
  }
};
// 拖放：只要 ResourcePacksScreen 开着就接收拖进来的文件
let RP_DROP_BOUND = false;
function rpSetupDrop() {
  if (RP_DROP_BOUND) return;
  RP_DROP_BOUND = true;
  const active = () => {
    const g = typeof game !== 'undefined' ? game : window.game,
      s = g && g.ui && g.ui.screen;
    return s && s instanceof ResourcePacksScreen ? s : null;
  };
  document.addEventListener('dragover', e => {
    if (!active()) return;
    e.preventDefault();
    try {
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    } catch (err) {}
  }, false);
  document.addEventListener('drop', e => {
    const s = active();
    if (!s) return;
    e.preventDefault();
    let fs = [];
    try {
      fs = e.dataTransfer && e.dataTransfer.files ? Array.from(e.dataTransfer.files) : [];
    } catch (err) {}
    s.onDropFiles(fs);
  }, false);
}
class ResourcePacksScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '资源包');
    this.parent = parent;
    this.pauses = game.state === 'play';
    this.availScroll = 0;
    this.selScroll = 0;
    this.selSide = 'avail';
    this.selId = null;
    this.msg = null;
    this.busy = '';
    this.hits = [];
    this.widgets = [];
    this.avail = [];
    this.selected = [];
    ResourcePacks.load();
    rpSetupDrop();
  }
  kbWidgets() {
    return (this.hits || []).filter(h => h.kb && h.enabled !== false);
  }
  rowsOf() {
    ResourcePacks.load();
    const order = ResourcePacks.order.filter(id => ResourcePacks.get(id));
    this.avail = ResourcePacks.packs.filter(p => !order.includes(p.id));
    this.selected = order.map(id => ResourcePacks.get(id)).filter(Boolean);
    this.selected.push({
      id: '__default__',
      name: '原版材质（内置）',
      desc: '游戏自带的默认贴图。永远在已选列表最下面。',
      kind: 'default',
      px: new Map()
    });
  }
  back() {
    this.game.saveSettings();
    this.game.ui.open(this.parent);
  }
  onEsc() {
    this.back();
  }
  mouseDown(ui, mx, my, b) {
    if (b !== 0) return;
    for (const h of this.hits) if (h.enabled !== false && ui.hit(h, mx, my)) {
      Sound.init();
      Sound.click();
      h.onClick();
      return;
    }
  }
  wheel(ui, dy) {
    const inLeft = ui.mouse.x < this.xL + this.panelW;
    const d = Math.sign(dy) * 30;
    if (inLeft) this.availScroll = clamp(this.availScroll + d, 0, this.maxAvail || 0);else this.selScroll = clamp(this.selScroll + d, 0, this.maxSel || 0);
    this.layout();
  }
  layout() {
    const ui = this.game.ui,
      W = ui.w,
      H = ui.h;
    this.W = W;
    this.H = H;
    this.rowsOf();
    const gap = 38;
    this.panelW = clamp(Math.round((W - 16 - gap) / 2), 104, 190);
    const total = this.panelW * 2 + gap;
    this.xL = Math.round((W - total) / 2);
    this.xR = this.xL + this.panelW + gap;
    this.top = 28;
    this.bottom = H - 46;
    this.NOTE_Y = H - 42;
    this.FY = H - 22;
    const viewH = this.bottom - this.top - 3;
    this.maxAvail = Math.max(0, this.avail.length * 24 - viewH);
    this.maxSel = Math.max(0, this.selected.length * 24 - viewH);
    this.availScroll = clamp(this.availScroll, 0, this.maxAvail);
    this.selScroll = clamp(this.selScroll, 0, this.maxSel);
    // 选中项如果不在已选（或反过来）就修一下
    if (this.selSide === 'avail' && !this.avail.some(p => p.id === this.selId)) this.selId = this.avail.length ? this.avail[0].id : null;
    if (this.selSide === 'sel' && !this.selected.some(p => p.id === this.selId)) this.selId = this.selected.length ? this.selected[0].id : null;
    this.hits = [];
    this.widgets = [];
    this.availRows = [];
    this.selRows = [];
    this.midBtns = [];
    this.footBtns = [];
    const mkRows = (list, side, x, scroll, out) => {
      for (let i = 0; i < list.length; i++) {
        const p = list[i],
          y = this.top + 2 + i * 24 - scroll,
          h = 22;
        const rr = {
          pack: p,
          x,
          y,
          w: this.panelW,
          h
        };
        out.push(rr);
        if (y < this.top || y + h > this.bottom) continue;
        const isDefault = p.id === '__default__';
        if (!isDefault) {
          // × 删除（导入的包）：放在行内最右；先入 hits，点 × 不会选中整行
          const del = {
            x: x + this.panelW - 18,
            y: y + 3,
            w: 15,
            h: 16,
            kb: false,
            onClick: () => this.confirmDeletePack(p)
          };
          rr.del = del;
          this.hits.push(del);
        }
        const hit = {
          x,
          y,
          w: this.panelW - (isDefault ? 0 : 16),
          h,
          kb: false,
          opt: p,
          label: p.name,
          onClick: () => {
            this.selSide = side;
            this.selId = p.id;
            this.layout();
          }
        };
        rr.hit = hit;
        this.hits.push(hit);
      }
    };
    mkRows(this.avail, 'avail', this.xL, this.availScroll, this.availRows);
    mkRows(this.selected, 'sel', this.xR, this.selScroll, this.selRows);
    // 中间四个按钮
    const selIdx = ResourcePacks.order.indexOf(this.selId);
    const fromAvail = this.selSide === 'avail' && !!this.selId,
      fromSel = this.selSide === 'sel' && !!this.selId && this.selId !== '__default__';
    const mid = [{
      label: '启用',
      enabled: fromAvail,
      onClick: () => this.enableSelected()
    }, {
      label: '停用',
      enabled: fromSel,
      onClick: () => this.disableSelected()
    }, {
      label: '上移',
      enabled: fromSel && selIdx > 0,
      onClick: () => this.moveSelected(-1)
    }, {
      label: '下移',
      enabled: fromSel && selIdx >= 0 && selIdx < ResourcePacks.order.length - 1,
      onClick: () => this.moveSelected(1)
    }];
    const bx = this.xL + this.panelW + Math.round((gap - 34) / 2);
    mid.forEach((b, i) => {
      b.x = bx;
      b.w = 34;
      b.h = 16;
      b.y = this.top + 22 + i * 24 + Math.floor(i / 2) * 8;
      b.style = i === 0 ? 'primary' : 'ghost';
      b.kb = false;
      this.midBtns.push(b);
      if (b.enabled) this.hits.push(b);
    });
    // 页脚
    const f = [{
      x: this.xL,
      y: this.FY,
      w: 86,
      h: 20,
      label: '导入资源包…',
      kb: true,
      onClick: () => vuiPickFiles('.zip,application/zip', true, fs => {
        if (fs && fs.length) this.doImport(fs, false);
      })
    }, {
      x: this.xL + 90,
      y: this.FY,
      w: 86,
      h: 20,
      label: '导入文件夹…',
      kb: true,
      onClick: () => vuiPickFiles('', false, fs => {
        if (fs && fs.length) this.doImport(fs, true);
      }, true)
    }, {
      x: this.xR + this.panelW - 58,
      y: this.FY,
      w: 58,
      h: 20,
      label: '完成',
      style: 'primary',
      kb: true,
      onClick: () => this.back()
    }];
    this.footBtns = f;
    for (const b of f) this.hits.push(b);
    if (this._focusW && this.kbWidgets().indexOf(this._focusW) < 0) this._focusW = null;
  }
  enableSelected() {
    const pk = this.avail.find(p => p.id === this.selId);
    if (!pk) return;
    if (!ResourcePacks.order.includes(pk.id)) ResourcePacks.order.unshift(pk.id);
    this.selSide = 'sel';
    this.selId = pk.id;
    this.selScroll = 0;
    ResourcePacks.save();
    this.applyNow();
    this.layout();
  }
  disableSelected() {
    if (!this.selId || this.selId === '__default__') return;
    ResourcePacks.order = ResourcePacks.order.filter(x => x !== this.selId);
    this.selSide = 'avail';
    ResourcePacks.save();
    this.applyNow();
    this.layout();
  }
  moveSelected(dir) {
    const o = ResourcePacks.order,
      i = o.indexOf(this.selId);
    if (i < 0) return;
    const j = i + dir;
    if (j < 0 || j >= o.length) return;
    const t = o[i];
    o[i] = o[j];
    o[j] = t;
    ResourcePacks.save();
    this.applyNow();
    this.layout();
  }
  applyNow() {
    const g = this.game;
    try {
      const r = ResourcePacks.apply(g);
      if (r.ok) this.msg = {
        text: '已应用：' + r.packs + ' 个资源包 · ' + r.tiles + ' 张贴图' + (ResourcePacks.saveFailed ? '（太大，本次会话有效，重启后需重新导入）' : '（已保存，下次启动自动生效）'),
        color: '#9fe08f'
      };else this.msg = {
        text: '暂时不能应用：' + r.reason,
        color: '#ff8a80'
      };
    } catch (e) {
      console.warn('[资源包] 应用失败', e);
      this.msg = {
        text: '应用资源包时出错：' + (e && e.message || e),
        color: '#ff8a80'
      };
    }
  }
  confirmDeletePack(pack) {
    const g = this.game;
    g.ui.open(new ConfirmScreen(g, '删除资源包', '确定删除“' + pack.name + '”吗？它的贴图和数据会从本机删除。', '删除', ok => {
      if (ok) {
        ResourcePacks.remove(pack.id);
        if (this.selId === pack.id) this.selId = null;
        this.applyNow();
      }
      g.ui.open(this);
    }));
  }
  onDropFiles(files) {
    if (!files || !files.length) {
      this.msg = {
        text: '没有识别到文件：请把资源包的 zip 拖进来，或用下方按钮导入 zip / 文件夹。',
        color: '#ffd479'
      };
      this.layout();
      return;
    }
    this.doImport(files, false);
  }
  async doImport(files, isDir) {
    if (!files || !files.length) return;
    this.busy = isDir ? '正在读取文件夹里的贴图…' : '正在导入 ' + files.length + ' 个文件…';
    this.msg = null;
    this.layout();
    let ok = 0,
      last = null;
    const errs = [];
    try {
      if (isDir) {
        try {
          const col = await rpCollectFromFolder(files);
          const pk = await rpBuildPack(col);
          ResourcePacks.addPack(pk);
          ok = 1;
          last = pk;
        } catch (e) {
          errs.push(e && e.message || String(e));
          console.warn('[资源包] 导入失败', e);
        }
      } else {
        for (const f of files) {
          try {
            let col;
            if (/\.zip$/i.test(f.name)) col = await rpCollectFromZip(f);else throw new Error('“' + f.name + '”不是 zip 文件（文件夹请用「导入文件夹…」）');
            const pk = await rpBuildPack(col);
            ResourcePacks.addPack(pk);
            ok++;
            last = pk;
          } catch (e) {
            errs.push(e && e.message || String(e));
            console.warn('[资源包] 导入失败', e);
          }
        }
      }
    } finally {
      this.busy = '';
    }
    if (ok) {
      ResourcePacks.save();
      this.selSide = 'avail';
      this.selId = last.id;
      this.availScroll = 0;
      const st = last.stats || {};
      this.msg = {
        text: '已导入「' + last.name + '」：' + (st.tiles || 0) + ' 张贴图' + (st.skipped ? '，略过 ' + st.skipped + ' 张' : '') + (st.unmatched ? '，' + st.unmatched + ' 张对不上' : '') + '。点「启用」应用。',
        color: '#9fe08f'
      };
      if (errs.length) this.msg.text += '（另有失败：' + errs[0] + '）';
      this.game.ui.message(ok === 1 ? '已导入资源包「' + last.name + '」' : '已导入 ' + ok + ' 个资源包', '#7FE08F');
    } else this.msg = {
      text: '导入失败：' + (errs[0] || '没有可用文件'),
      color: '#ff8a80'
    };
    if (errs.length) console.warn('[资源包] 导入错误', errs);
    if (this.game.ui.screen === this) this.layout();
  }
  draw(ui) {
    const c = ui.ctx,
      W = this.W,
      H = this.H,
      xL = this.xL,
      xR = this.xR,
      pw = this.panelW;
    ui.menuBackground();
    c.fillStyle = 'rgba(6,9,14,0.68)';
    c.fillRect(0, 0, W, H);
    Font.center(c, '资源包', W / 2, 5, '#FFFFFF');
    vuiText(c, '可用', xL + 2, 18, '#9fb2d0');
    vuiText(c, '已选（上面的优先）', xR + 2, 18, '#9fb2d0');
    // 面板
    vuiBox(c, xL, this.top, pw, this.bottom - this.top, 3, 'rgba(8,11,16,0.58)', '#3a414e', 1);
    vuiBox(c, xR, this.top, pw, this.bottom - this.top, 3, 'rgba(8,11,16,0.58)', '#3a414e', 1);
    c.save();
    c.beginPath();
    c.rect(xL, this.top, pw, this.bottom - this.top);
    c.rect(xR, this.top, pw, this.bottom - this.top);
    c.clip();
    for (const r of this.availRows) this.drawRpRow(c, ui, r, 'avail');
    for (const r of this.selRows) this.drawRpRow(c, ui, r, 'sel');
    c.restore();
    // 空状态
    if (!this.avail.length) {
      Font.center(c, '没有可用的资源包', xL + pw / 2, this.top + 42, '#9aa6b8');
      const t = vuiWrap('把 zip 拖到这里，或点下方「导入资源包…」/「导入文件夹…」', pw - 20, 3);
      for (let i = 0; i < t.length; i++) Font.center(c, t[i], xL + pw / 2, this.top + 58 + i * 11, '#7f8a9c');
    }
    // 滚动条
    const bar = (x, scroll, max) => {
      if (max <= 0) return;
      const y0 = this.top + 1,
        sh = this.bottom - this.top - 2,
        th = Math.max(16, Math.round(sh * sh / (sh + max)));
      c.fillStyle = 'rgba(255,255,255,0.06)';
      c.fillRect(x, y0, 2, sh);
      c.fillStyle = 'rgba(160,185,230,0.55)';
      c.fillRect(x, y0 + Math.round((sh - th) * scroll / max), 2, th);
    };
    bar(xL + pw - 4, this.availScroll, this.maxAvail);
    bar(xR + pw - 4, this.selScroll, this.maxSel);
    // 中间按钮
    for (const b of this.midBtns) vuiDrawBtn(c, b, ui.hit(b));
    // 提示 / 消息
    let note = this.msg;
    if (this.busy) note = {
      text: this.busy,
      color: '#ffd479'
    };
    if (note) {
      const lines = vuiWrap(note.text, W - 12, 2);
      for (let i = 0; i < lines.length; i++) Font.center(c, lines[i], W / 2, this.NOTE_Y + i * 10, note.color || '#9aa6b8');
    } else {
      Font.center(c, '导入 zip / 文件夹 → 选中 → 启用；启用、停用、上下移动都会立即应用并保存。', W / 2, this.NOTE_Y + 4, '#7f8a9c');
    }
    for (const b of this.footBtns) vuiDrawBtn(c, b, ui.hit(b));
    const fw = this._focusW;
    if (fw && fw.x !== undefined && fw.w) {
      c.strokeStyle = '#FFFFFF';
      c.lineWidth = 2;
      vuiRound(c, fw.x - 2, fw.y - 2, fw.w + 4, fw.h + 4, 5);
      c.stroke();
    }
  }
  drawRpRow(c, ui, r, side) {
    const p = r.pack,
      x = r.x,
      y = r.y,
      w = r.w,
      h = r.h;
    const sel = this.selSide === side && this.selId === p.id,
      hov = r.hit && ui.hit(r.hit);
    if (sel) vuiBox(c, x + 1, y, w - 2, h, 3, 'rgba(70,120,220,0.32)', 'rgba(120,170,255,0.6)', 1);else if (hov) vuiBox(c, x + 1, y, w - 2, h, 3, 'rgba(255,255,255,0.075)', 'rgba(255,255,255,0.1)', 1);
    const delHover = r.del && ui.hit(r.del);
    const maxW = w - 12 - (r.del ? 15 : 0);
    const isDefault = p.id === '__default__';
    vuiText(c, vuiFit(p.name, maxW), x + 7, y + 7, isDefault ? '#B9C2D0' : sel ? '#FFFFFF' : '#E3E8F0');
    if (r.del) {
      Font.center(c, '×', r.del.x + r.del.w / 2, r.del.y + 4, delHover ? '#FF9B9B' : '#7D8797');
    }
  }
}


// ---- 新视频选项的落地点（叶子 / 各向异性 / mipmap / 晕影 / 粒子 / 实体距离） ----------------
// 树叶品质：图形品质 流畅 或 单独选了 树叶品质 流畅 都算流畅
function vsApplyLeaves(g, dirty) {
  const s = g.settings;
  if (typeof setFastLeaves !== 'function') return;
  const fast = s.graphics === 'fast' || s.leavesQuality === 'fast';
  let cur = null;
  try {
    cur = FAST_LEAVES;
  } catch (e) {}
  if (dirty && cur === fast) return;
  setFastLeaves(fast);
  if (dirty) {
    try {
      if (g.chunkWorker && g.chunkWorker.ready) g.chunkWorker.opts();
    } catch (e) {}
    try {
      if (g.world) for (const ch of g.world.chunks.values()) ch.dirty = typeof ALL_SECTIONS !== 'undefined' ? ALL_SECTIONS : 0xffff;
    } catch (e) {}
  }
}
// 各向异性过滤：改纹素数组的 TEXTURE_MAX_ANISOTROPY（默认 1 = 关；render.js 本来故意不启用，这里做成可选）
function vsApplyAniso(g) {
  const r = g.renderer,
    gl = r && r.gl;
  if (!r || !r.texArray || !gl) return;
  const ext = r.aniso || gl.getExtension('EXT_texture_filter_anisotropic');
  if (!ext) return;
  let max = 1;
  try {
    max = gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1;
  } catch (e) {}
  const want = clamp(Math.round(Number(g.settings.aniso) || 0), 0, 16),
    v = want <= 0 ? 1 : Math.min(want, max);
  const prev = gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, r.texArray);
  gl.texParameterf(gl.TEXTURE_2D_ARRAY, ext.TEXTURE_MAX_ANISOTROPY_EXT, v);
  gl.activeTexture(prev);
  // 让下一帧重新绑定纹理 / 缓存失效
  r.ufEpoch = (r.ufEpoch || 0) + 1;
  r.texEp = -1;
}
// Mipmap 级别：0..4（TEXTURE_MAX_LEVEL）。0 = 只用原始 16×16 的层，4 = 全部 5 级
function vsApplyMip(g) {
  const r = g.renderer,
    gl = r && r.gl;
  if (!r || !r.texArray || !gl) return;
  const lvl = clamp(Math.round(g.settings.mipmap === undefined ? 4 : Number(g.settings.mipmap) || 0), 0, 4);
  const prev = gl.getParameter(gl.ACTIVE_TEXTURE);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, r.texArray);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAX_LEVEL, lvl);
  gl.activeTexture(prev);
  r.ufEpoch = (r.ufEpoch || 0) + 1;
  r.texEp = -1;
}
// 晕影：UI 的暗角贴图在 ui.drawOverlays 里每帧用 renderer.images.vignette 画；关掉时给它换一张 1×1 透明图
let VS_VIG_CLEAR = null;
function vsApplyVignette(g) {
  const r = g.renderer,
    ui = g.ui;
  if (!r || !r.images || !ui) return;
  if (!VS_VIG_CLEAR) {
    VS_VIG_CLEAR = document.createElement('canvas');
    VS_VIG_CLEAR.width = 1;
    VS_VIG_CLEAR.height = 1;
  }
  if (g.settings.vignette === false) {
    if (!r._vigOrig && r.images.vignette) r._vigOrig = r.images.vignette;
    r.images.vignette = VS_VIG_CLEAR;
  } else if (r._vigOrig) r.images.vignette = r._vigOrig;
  ui.vigCanvas = null;
  ui.vigFull = null;
}
// 粒子数量：Sodium 的「粒子效果」。Particles.spawn 原本在 3000 个时才封顶；这里按设置再收紧
const VS_PARTICLE_CAP = {
  all: 3000,
  most: 1600,
  medium: 800,
  few: 300
};
(() => {
  if (typeof Particles === 'undefined' || !Particles.prototype || !Particles.prototype.spawn) return;
  const spawn0 = Particles.prototype.spawn;
  Particles.prototype.spawn = function (...a) {
    const p = spawn0.apply(this, a),
      g = this.game,
      s = g && g.settings,
      cap = VS_PARTICLE_CAP[s && s.particleQuality || 'all'] || 3000,
      L = this.list;
    if (L.length > cap && L[L.length - 1] === p) L.pop();
    return p;
  };
})();
// 实体距离：Game.entityViewDist 决定一个实体在多少格内才画（移动版 11-03 的原版规则）；乘上设置倍率
(() => {
  if (typeof Game === 'undefined' || !Game.prototype.entityViewDist) return;
  const view0 = Game.prototype.entityViewDist;
  Game.prototype.entityViewDist = function (e, vs) {
    const d = view0.call(this, e, vs),
      s = this.settings,
      k = s && s.entityDistance ? clamp(s.entityDistance / 100, 0.25, 4) : 1;
    return d * k;
  };
})();
// 启动时把新设置（不是默认值的）应用到已初始化的渲染器上；并把上次启用的资源包重新贴上
(() => {
  let tries = 0;
  const boot = () => {
    const g = window.game;
    if (!(g && g.renderer && g.renderer.tileData && g.ui && g.state !== 'boot')) {
      if (++tries < 900) setTimeout(boot, 200);
      return;
    }
    try {
      vsApplyLeaves(g, true);
    } catch (e) {
      console.warn('[视频设置] 应用树叶品质失败', e);
    }
    try {
      vsApplyMip(g);
    } catch (e) {}
    try {
      vsApplyAniso(g);
    } catch (e) {}
    try {
      vsApplyVignette(g);
    } catch (e) {}
    // 资源包要重建图标（较慢）：等标题画面稳定了再做
    setTimeout(() => {
      try {
        ResourcePacks.load();
        if (ResourcePacks.order.length && g.renderer && g.renderer.tileData && g.ui) {
          const r = ResourcePacks.apply(g);
          if (r && r.ok) console.info('[资源包] 已应用 ' + r.packs + ' 个包，' + r.tiles + ' 张贴图');
        }
      } catch (e) {
        console.warn('[资源包] 启动时应用失败', e);
      }
    }, 700);
  };
  setTimeout(boot, 300);
})();


// ---------------------------------------------------------------------------
// 选项 → 关于：作者（I_Ice冰冰冰 · deepseek）、可点击的 B站 主页、这个网页版的介绍
// ---------------------------------------------------------------------------
class AboutScreen extends MenuScreen {
  constructor(game, parent) {
    super(game, '关于');
    this.parent = parent || null;
    this.pauses = game.state === 'play';
    this.titleY = 16;
    this.link = 'https://space.bilibili.com/3546695082183111';
  }
  layout() {
    const u = this.game.ui,
      cx = u.w / 2,
      W = Math.min(380, u.w - 24);
    this.widgets = [{
      x: cx - W / 2,
      y: u.h - 84,
      w: W,
      h: 20,
      gold: true,
      label: '↗ 打开作者 B 站主页（点击跳转）',
      tip: [this.link, '会在新标签页打开'],
      onClick: () => {
        try {
          window.open(this.link, '_blank', 'noopener,noreferrer');
        } catch (e) {}
      }
    }, {
      x: cx - 80,
      y: u.h - 56,
      w: 160,
      h: 20,
      label: '完成',
      onClick: () => this.game.ui.open(this.parent || new OptionsScreen(this.game, null))
    }];
  }
  drawExtra(ui) {
    const c = ui.ctx,
      cx = ui.w / 2,
      W = Math.min(440, ui.w - 24);
    let y = 36;
    Font.center(c, 'Voxel · 网页里的 Minecraft', cx, y, '#FFFFFF');
    y += 16;
    Font.center(c, '作者：I_Ice冰冰冰 · deepseek', cx, y, '#FFFF55');
    y += 14;
    Font.center(c, 'B 站：https://space.bilibili.com/3546695082183111', cx, y, '#6FB8FF');
    y += 18;
    const intro = [
      '这个网页版是用浏览器直接玩的 Minecraft 粉丝二创作品，非官方、永久免费。',
      '内容同步到 Minecraft 26.4（冰封洞穴、斑驳森林、废弃营地、探险地图等），',
      '使用 26.4 官方全景图与加载界面；支持多人联机（联机大厅 / 房间码 / 密码），',
      'LittleSkin 与正版登录、皮肤与披风、资源包、光影与钠式视频设置、',
      '完整命令、中文 F3 调试界面和原版式统计信息。',
      '存档、设置和账号凭证都保存在本机。喜欢的话请支持正版 Minecraft。',
      '问题和建议：游戏里的「反馈问题」，或 B站 私信作者。'
    ];
    for (const t of intro) {
      Font.center(c, fitText(t, W), cx, y, '#C8C8C8');
      y += 13;
    }
  }
  onEsc() {
    this.game.ui.open(this.parent || new OptionsScreen(this.game, null));
  }
}
