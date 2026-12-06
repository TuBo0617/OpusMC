'use strict';

// ---------------------------------------------------------------------------
// 单机化后的账户模块。
//
// 上游这里是一整套 B站 账号体系（登录、识别码、关注 / 三连解锁、云存档、管理面板）。
// 本项目已经去掉登录，所以这里只保留同名接口，行为固定为：
//   - 永远“未登录”：所有网络接口都不可用（api() 直接拒绝）
//   - 一切解锁项都视为已拥有（has() / allUnlocked() 恒为 true），皮肤、披风、模组、联机都不再需要关注或三连
//   - 玩家名字来自设置里的 netName（见 net.js / p2p.js 的 `Account.loggedIn && Account.name || netName`）
// 那些账号相关的界面类保留成空壳：万一还有入口指向它们，也只会看到一个“已移除”的提示，不会报错。
// ---------------------------------------------------------------------------

const Account = {
  token: '',
  data: null,
  offline: true,
  gate: null,
  checking: false,
  lastCheck: 0,
  codeShown: null,
  bili: undefined,
  // 解锁状态：全部开放（capes.js / companion.js 会读它）
  unlocks: {
    follow: true,
    jing: true,
    video: true,
    online: true
  },
  load() {},
  save() {},
  device() {
    const u = navigator.userAgent;
    return (/Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Windows/.test(u) ? 'Windows' : /Mac/.test(u) ? 'Mac' : '其他') + ' · ' + (/Edg\//.test(u) ? 'Edge' : /Chrome/.test(u) ? 'Chrome' : /Safari/.test(u) ? 'Safari' : /Firefox/.test(u) ? 'Firefox' : '浏览器');
  },
  get loggedIn() {
    return false;
  },
  get name() {
    return '';
  },
  // 没有账号服务了：任何账号请求都直接失败，调用方本来就在 loggedIn 为假时跳过
  async api() {
    throw new Error('账号功能已移除');
  },
  took() {},
  async loginBili() {},
  async loginCode() {},
  async refresh() {},
  async update() {},
  async logout() {},
  async resetCode() {},
  async remove() {},
  chooseOffline() {},
  async loadGate() {
    return {
      requireAccount: false,
      follow: false,
      triple: false,
      videos: []
    };
  },
  pickVideo() {},
  tripleOk() {
    return true;
  },
  tripleParts() {
    return [];
  },
  has() {
    return true;
  },
  allUnlocked() {
    return true;
  },
  async checkUnlocks() {
    return true;
  },
  async ownBili() {
    return false;
  },
  applySettings() {},
  settingsChanged() {},
  start() {},
  draw() {}
};

// ---- 界面绘制用的公共函数（原来和账号界面一起在这个文件里，删账号时被一起删了，
//      但 onboard / p2p / skins / social 还在用 drawCard，缺了它整块 UI 都画不出来）----
// a rounded dark card with a gold or grey edge
function drawCard(c, x, y, w, h, gold) {
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fillRect(x, y, w, h);
  c.strokeStyle = gold ? '#E8B830' : '#555555';
  c.lineWidth = 1;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  if (gold) {
    c.fillStyle = 'rgba(232,184,48,0.10)';
    c.fillRect(x + 1, y + 1, w - 2, h - 2);
  }
}

// ---- 进世界的门槛：不再有登录，直接放行 ----
function singleGate(g, then) {
  then();
}

// ---- 联机门槛：不再有登录，直接放行 ----
async function onlineGate(g, then) {
  then();
}

// ---- 账号相关的界面：已移除，只留一个说明页 ----
class RemovedAccountScreen extends MenuScreen {
  constructor(game, title, next) {
    super(game, title || '账号');
    this.next = next || null;
    this.note = '这个版本已经去掉账号、关注和三连解锁，所有内容都可以直接用。';
  }
  layout() {
    const u = this.game.ui;
    this.widgets = [{
      x: u.w / 2 - 60,
      y: u.h / 2 + 30,
      w: 120,
      h: 20,
      label: '返回',
      onClick: () => {
        const n = this.next;
        this.next = null;
        if (n) n();else this.game.ui.open(new TitleScreen(this.game));
      }
    }];
  }
  drawExtra(ui) {
    Font.center(ui.ctx, this.note, ui.w / 2, ui.h / 2, '#E0E0E0');
  }
}
class LoginScreen extends RemovedAccountScreen {
  constructor(game, next, back) {
    super(game, '登录', next || back);
  }
}
class CodeLoginScreen extends RemovedAccountScreen {
  constructor(game, parent) {
    super(game, '识别码登录', () => parent && game.ui.open(parent));
  }
}
class CodeShowScreen extends RemovedAccountScreen {
  constructor(game, code, next) {
    super(game, '识别码', next);
  }
}
class AccountScreen extends RemovedAccountScreen {
  constructor(game, parent) {
    super(game, '账号', () => parent && game.ui.open(parent));
  }
}
class FrozenScreen extends RemovedAccountScreen {
  constructor(game, parent) {
    super(game, '封禁', () => parent && game.ui.open(parent));
  }
}
class BanNameScreen extends RemovedAccountScreen {
  constructor(game, parent) {
    super(game, '改名', () => parent && game.ui.open(parent));
  }
}
class AdminScreen extends RemovedAccountScreen {
  constructor(game, parent) {
    super(game, '管理', () => parent && game.ui.open(parent));
  }
}
class UnlockScreen extends RemovedAccountScreen {
  constructor(game, parent, msg, next) {
    super(game, '解锁', next);
    this.note = '不需要解锁了：皮肤、披风、模组和联机都已经直接开放。';
  }
}
class FollowGateScreen extends RemovedAccountScreen {
  constructor(game, parent, next) {
    super(game, '关注', next);
  }
}
class ToyDiagScreen extends RemovedAccountScreen {
  constructor(game, parent) {
    super(game, '诊断', () => parent && game.ui.open(parent));
  }
}
