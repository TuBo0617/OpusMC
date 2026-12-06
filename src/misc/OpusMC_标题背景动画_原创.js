(function () {
  if (window.__OpusMC_BG__) return;
  window.__OpusMC_BG__ = true;
  // （#stage 是游戏启动后建的；启动前只有 body——以前这里拿到 null，进世界时就在 resize 里崩）
  var stage = document.getElementById('stage') || document.body || document.documentElement;
  var cv = document.getElementById('OpusMC-bg');
  if (!cv) {
    cv = document.createElement('canvas');
    cv.id = 'OpusMC-bg';
    stage.insertBefore(cv, stage.firstChild);
  }
  cv.style.zIndex = '0';
  cv.style.pointerEvents = 'none';
  var ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1;
  function resize() {
    var r = stage.getBoundingClientRect ? stage.getBoundingClientRect() : { width: document.documentElement.clientWidth || innerWidth || 1, height: document.documentElement.clientHeight || innerHeight || 1 };
    DPR = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  window.addEventListener('resize', function () { resize(); if (window.__OpusMC_DRAW) window.__OpusMC_DRAW(performance.now()); });

  var t = 0, last = 0, hidden = false;
  var stars = [];
  for (var i = 0; i < 90; i++) stars.push({ x: Math.random(), y: Math.random() * 0.55, r: Math.random() * 1.3 + 0.3, p: Math.random() * 6.28 });

  function ridge(seed, base, amp, speed, color, alpha) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    var step = 24;
    for (var x = 0; x <= W + step; x += step) {
      var u = (x + t * speed) * 0.0016 + seed;
      var y = base - (Math.sin(u * 2.1) * 0.5 + Math.sin(u * 5.3 + 1.7) * 0.3 + Math.sin(u * 11.7 + 0.6) * 0.2) * amp;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H); ctx.closePath();
    ctx.globalAlpha = alpha; ctx.fillStyle = color; ctx.fill(); ctx.globalAlpha = 1;
  }

  function cloud(x, y, s, a) {
    ctx.globalAlpha = a; ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.34, 0, 0, 6.2832);
    ctx.ellipse(x + s * 0.7, y + s * 0.08, s * 0.62, s * 0.26, 0, 0, 6.2832);
    ctx.ellipse(x - s * 0.65, y + s * 0.1, s * 0.5, s * 0.22, 0, 0, 6.2832);
    ctx.fill(); ctx.globalAlpha = 1;
  }

  function draw(now) {
    if (hidden || !W) return;
    t += 1;

    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#0b1a33');
    sky.addColorStop(0.35, '#274b74');
    sky.addColorStop(0.62, '#e07a4a');
    sky.addColorStop(0.78, '#f2b06a');
    sky.addColorStop(1, '#2a1c22');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

    // 星星
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      var a = 0.25 + 0.55 * Math.abs(Math.sin(t * 0.02 + st.p));
      ctx.globalAlpha = a * (1 - st.y);
      ctx.fillStyle = '#eaf3ff';
      ctx.fillRect(st.x * W, st.y * H, st.r, st.r);
    }
    ctx.globalAlpha = 1;

    // 太阳与光晕
    var sx = W * 0.72, sy = H * 0.52;
    var glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, Math.max(W, H) * 0.42);
    glow.addColorStop(0, 'rgba(255,225,160,0.95)');
    glow.addColorStop(0.12, 'rgba(255,170,90,0.55)');
    glow.addColorStop(0.4, 'rgba(255,120,70,0.18)');
    glow.addColorStop(1, 'rgba(255,90,60,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(sx, sy, Math.min(W, H) * 0.055, 0, 6.2832);
    ctx.fillStyle = 'rgba(255,245,215,0.95)'; ctx.fill();

    // 云层（不同速度）
    var cy = H * 0.42;
    cloud(((t * 0.35) % (W + 400)) - 200, cy, 70, 0.16);
    cloud(((t * 0.22 + 600) % (W + 500)) - 250, cy + 40, 110, 0.13);
    cloud(((t * 0.5 + 300) % (W + 300)) - 150, cy - 60, 52, 0.1);

    // 远近山峦
    ridge(0.0, H * 0.72, H * 0.10, 0.25, '#1b2b3d', 0.85);
    ridge(2.7, H * 0.78, H * 0.08, 0.5, '#16222f', 0.95);
    ridge(5.1, H * 0.84, H * 0.06, 0.9, '#101a24', 1);

    // 水面
    var water = ctx.createLinearGradient(0, H * 0.84, 0, H);
    water.addColorStop(0, 'rgba(255,170,110,0.35)');
    water.addColorStop(0.5, 'rgba(40,70,110,0.85)');
    water.addColorStop(1, 'rgba(10,20,35,1)');
    ctx.fillStyle = water; ctx.fillRect(0, H * 0.84, W, H * 0.16);
    // 水面反光条
    for (var k = 0; k < 26; k++) {
      var yy = H * 0.845 + (k / 26) * H * 0.15;
      var ww = 20 + Math.abs(Math.sin(t * 0.03 + k)) * 90;
      var xx = sx - ww / 2 + Math.sin(t * 0.02 + k * 1.7) * 16;
      ctx.globalAlpha = 0.10 * (1 - k / 30);
      ctx.fillStyle = '#ffd9a0';
      ctx.fillRect(xx, yy, ww, 1.5);
    }
    ctx.globalAlpha = 1;

    // 萤火
    for (var f = 0; f < 18; f++) {
      var fx = ((f * 137.5 + t * 0.4) % W);
      var fy = H * 0.62 + Math.sin(t * 0.03 + f) * H * 0.08;
      ctx.globalAlpha = 0.25 + 0.35 * Math.abs(Math.sin(t * 0.05 + f * 2));
      ctx.beginPath(); ctx.arc(fx, fy, 1.6, 0, 6.2832);
      ctx.fillStyle = '#ffe9a8'; ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 暗角
    var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.55)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
  }

  function setHidden(v) {
    hidden = v;
    cv.style.display = v ? 'none' : 'block';
  }
  window.__OpusMC_SETBG = setHidden;

  // #stage 建好后把画布挪进去（原来它直接放在 body 下，手机上会盖住游戏）
  function adoptStage() {
    var st = document.getElementById('stage');
    if (!st) return;
    if (cv.parentElement !== st) st.insertBefore(cv, st.firstChild);
    if (stage !== st) { stage = st; resize(); }
  }
  window.addEventListener('load', adoptStage);
  setTimeout(adoptStage, 1200);
  setTimeout(adoptStage, 4000);

  // 进世界隐藏，回标题显示
  try {
    var G = window.Game;
    if (G && G.prototype) {
      var sp = G.prototype.startPlay;
      if (sp) G.prototype.startPlay = function () { setHidden(true); return sp.apply(this, arguments); };
      var st = G.prototype.startTitle;
      if (st) G.prototype.startTitle = function () { setHidden(false); if (window.__OpusMC_DRAW) window.__OpusMC_DRAW(performance.now()); return st.apply(this, arguments); };
      var cw = G.prototype.createWorld;
      if (cw) G.prototype.createWorld = function () { setHidden(true); return cw.apply(this, arguments); };
      var lw = G.prototype.loadWorld;
      if (lw) G.prototype.loadWorld = function () { setHidden(true); return lw.apply(this, arguments); };
    }
  } catch (e) {}

  draw(performance.now());
  window.__OpusMC_DRAW = draw;
})();