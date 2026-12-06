(function () {
  if (window.__OpusMC_IMPORT__) return;
  window.__OpusMC_IMPORT__ = true;

  function guessId(name) {
    var s = String(name || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
    s = s.replace(/^[^a-z]+/, '');
    return s || 'mymod';
  }

  function parsePack(zip, fallbackId) {
    var dec = new TextDecoder('utf-8');
    var out = { id: fallbackId, name: fallbackId, dataJs: '', codeJs: '', textures: {} };
    for (var path in zip) {
      var u8 = zip[path];
      if (/(^|\/)mod\.json$/i.test(path)) {
        try {
          var j = JSON.parse(dec.decode(u8));
          if (j.id) out.id = guessId(j.id);
          if (j.name) out.name = j.name;
        } catch (e) {}
      } else if (/(^|\/)data\.js$/i.test(path)) {
        out.dataJs = dec.decode(u8);
      } else if (/(^|\/)code\.js$/i.test(path)) {
        out.codeJs = dec.decode(u8);
      } else if (/\.png$/i.test(path)) {
        var bin = '', i;
        for (i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
        out.textures[path.split('/').pop()] = 'data:image/png;base64,' + btoa(bin);
      }
    }
    return out;
  }

  // 存储键：opusmc-usermods（全小写）。改名前（.OpusMC，以及更早的 .yymc）导入的模组包还在旧的键里，
  // 存的时候并到新键下，旧的照常能用
  var MOD_KEY = 'opusmc-usermods';
  var OLD_KEYS = ['yymc-usermods', 'OpusMC-usermods', MOD_KEY];
  function legacyMods() {
    var all = [];
    for (var i = 0; i < OLD_KEYS.length; i++) {
      try { all = all.concat(JSON.parse(localStorage.getItem(OLD_KEYS[i]) || '[]') || []); } catch (e) {}
    }
    return all;
  }

  function save(mod) {
    var list = legacyMods();
    list = list.filter(function (m) { return m.id !== mod.id; });
    list.push(mod);
    try {
      localStorage.setItem(MOD_KEY, JSON.stringify(list));
    } catch (e) {
      alert('保存失败：模组太大（贴图超过约 4MB）。减少贴图后再试。');
      return;
    }
    alert('已导入「' + mod.name + '」。页面会重新加载，加载完成后模组生效。');
    location.reload();
  }

  window.__OpusMC_IMPORT = function () {
    var inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = '.opusmc,.zip,.js';
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      var rd = new FileReader();
      if (/\.js$/i.test(f.name)) {
        rd.onload = function () {
          var nm = f.name.replace(/\.js$/i, '');
          save({ id: guessId(nm), name: nm, dataJs: '', codeJs: String(rd.result), textures: {} });
        };
        rd.readAsText(f);
      } else {
        rd.onload = function () {
          try {
            var zip = fflate.unzipSync(new Uint8Array(rd.result));
            var mod = parsePack(zip, guessId(f.name.replace(/\.[^.]+$/, '')));
            if (!mod.dataJs && !mod.codeJs) throw new Error('包里没有 data.js 或 code.js');
            save(mod);
          } catch (e) {
            alert('导入失败：' + (e && e.message || e));
          }
        };
        rd.readAsArrayBuffer(f);
      }
    };
    inp.click();
  };

  function hook() {
    if (typeof ModsScreen === 'undefined' || !ModsScreen.prototype || !ModsScreen.prototype.layout) {
      return setTimeout(hook, 300);
    }
    var lay = ModsScreen.prototype.layout;
    ModsScreen.prototype.layout = function () {
      var r = lay.call(this);
      try {
        var u = this.game.ui, cx = u.w / 2;
        var has = false;
        for (var i = 0; i < this.widgets.length; i++) if (this.widgets[i].__OpusMC) has = true;
        if (!has) {
          this.widgets.push({
            x: cx - 110, y: u.h - 46, w: 220, h: 20, glowBlue: true, __OpusMC: true,
            label: '导入模组包（.opusmc / .js）',
            onClick: function () { window.__OpusMC_IMPORT(); }
          });
        }
      } catch (e) {}
      return r;
    };
  }
  hook();
})();