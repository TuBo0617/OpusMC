'use strict';

// ---------------------------------------------------------------------------
// Title background: vanilla's panorama - a cube map turning slowly behind the title screen (and the loading
// screens). It ships in panorama_data.js as one 3x2 JPEG atlas, faces in PANO_FACES order.
// 26.4: the atlas is the official 26.4 "Deep Freeze" panorama (ice cave / frozen sea at sunset); its turn speed,
// starting yaw, pitch and field of view are vanilla's (see the "26.4 panorama" section at the bottom).
// capturePanorama() (a developer tool) can still render another atlas from a title world (no longer shipped).
// ---------------------------------------------------------------------------
const PANO_FACES = [{
  yaw: 0,
  pitch: 0
}, {
  yaw: Math.PI / 2,
  pitch: 0
}, {
  yaw: Math.PI,
  pitch: 0
}, {
  yaw: -Math.PI / 2,
  pitch: 0
}, {
  yaw: 0,
  pitch: Math.PI / 2
}, {
  yaw: 0,
  pitch: -Math.PI / 2
}];
// camera basis (right, up, forward) in world space for render()'s yaw / pitch
function panoBasis(yaw, pitch) {
  return [[Math.cos(yaw), 0, -Math.sin(yaw)], [Math.sin(yaw) * Math.sin(pitch), Math.cos(pitch), Math.cos(yaw) * Math.sin(pitch)], [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]];
}
const Panorama = {
  img: null,
  load() {
    const P = window.PANORAMA;
    if (!P || this.img) return;
    this.img = new Image();
    this.img.src = P.img;
  },
  ready() {
    return !!(this.img && this.img.complete && this.img.naturalWidth);
  }
};
Panorama.load();
Renderer.prototype.drawPanorama = function (yaw, pitch, fovDeg, alpha) {
  const gl = this.gl;
  if (!this.pano) {
    const vs = `#version 300 es
      out vec2 v;
      void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0; v = p; gl_Position = vec4(p, 0.0, 1.0); }`;
    const fs = `#version 300 es
      precision highp float;
      in vec2 v; out vec4 o;
      uniform mat3 u_rot; uniform vec2 u_tan; uniform vec3 u_R[6], u_U[6], u_F[6];
      uniform sampler2D u_tex; uniform vec2 u_texel; uniform float u_alpha;
      void main() {
        vec3 d = normalize(u_rot * vec3(v * u_tan, 1.0));
        int f = 0; float best = -2.0;
        for (int i = 0; i < 6; i++) { float t = dot(d, u_F[i]); if (t > best) { best = t; f = i; } }
        vec2 c = vec2(dot(d, u_R[f]), dot(d, u_U[f])) / best;
        vec2 uv = clamp(vec2(c.x * 0.5 + 0.5, 0.5 - c.y * 0.5), u_texel, 1.0 - u_texel);
        uv = (uv + vec2(float(f % 3), float(f / 3))) / vec2(3.0, 2.0);
        o = vec4(texture(u_tex, uv).rgb, u_alpha);
      }`;
    const sh = (t, s) => {
      const o = gl.createShader(t);
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o));
      return o;
    };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    const u = {};
    for (const n of ['u_rot', 'u_tan', 'u_R', 'u_U', 'u_F', 'u_tex', 'u_texel', 'u_alpha']) u[n] = gl.getUniformLocation(p, n);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Panorama.img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const B = PANO_FACES.map(f => panoBasis(f.yaw, f.pitch));
    this.pano = {
      p,
      u,
      tex,
      vao: gl.createVertexArray(),
      R: new Float32Array(B.flatMap(b => b[0])),
      U: new Float32Array(B.flatMap(b => b[1])),
      F: new Float32Array(B.flatMap(b => b[2])),
      texel: [0.5 / (Panorama.img.naturalWidth / 3), 0.5 / (Panorama.img.naturalHeight / 2)]
    };
  }
  const P = this.pano,
    b = panoBasis(yaw, pitch),
    t = Math.tan(fovDeg * Math.PI / 360);
  gl.useProgram(P.p);
  gl.uniformMatrix3fv(P.u.u_rot, false, new Float32Array([...b[0], ...b[1], ...b[2]]));
  gl.uniform2f(P.u.u_tan, t * this.canvas.width / this.canvas.height, t);
  gl.uniform3fv(P.u.u_R, P.R);
  gl.uniform3fv(P.u.u_U, P.U);
  gl.uniform3fv(P.u.u_F, P.F);
  gl.uniform2f(P.u.u_texel, P.texel[0], P.texel[1]);
  gl.uniform1f(P.u.u_alpha, alpha);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, P.tex);
  gl.uniform1i(P.u.u_tex, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.depthMask(false);
  if (alpha < 1) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  } else gl.disable(gl.BLEND);
  gl.bindVertexArray(P.vao);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
  gl.disable(gl.BLEND);
  gl.depthMask(true);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
};

// the live title world is ready once every chunk within its view distance is generated and meshed
Game.prototype.titleWorldReady = function () {
  const w = this.world,
    R = 6,
    cx = Math.floor(this.titleCam[0]) >> 4,
    cz = Math.floor(this.titleCam[2]) >> 4;
  for (let dx = -R; dx <= R; dx++) for (let dz = -R; dz <= R; dz++) {
    if (dx * dx + dz * dz > R * R) continue;
    const ch = w.chunks.get(ckey(cx + dx, cz + dz));
    if (!ch || ch.dirty) return false;
  }
  return true;
};
// developer tool: render the six faces from the title camera and return the data for panorama_data.js
Game.prototype.capturePanorama = function (size = 512) {
  const r = this.renderer,
    out = document.createElement('canvas');
  out.width = size * 3;
  out.height = size * 2;
  const x = out.getContext('2d'),
    alpha = this.panoAlpha;
  this.panoAlpha = 0;
  r.forceSize = [size, size];
  PANO_FACES.forEach((f, i) => {
    this.panoCam = f;
    this.render(0, performance.now());
    x.drawImage(r.canvas, i % 3 * size, Math.floor(i / 3) * size, size, size);
  });
  this.panoCam = null;
  r.forceSize = null;
  this.panoAlpha = alpha;
  return {
    seed: this.world.seedStr,
    pos: this.titleCam.map(v => +v.toFixed(2)),
    img: out.toDataURL('image/jpeg', 0.86)
  };
};

// ---------------------------------------------------------------------------
// 26.4: vanilla's own panorama viewpoint and turn.
//   Panorama.extractRenderState: spin = wrapDegrees(spin + deltaTicks * panoramaSpeed * 0.1F)   (degrees)
//     deltaTicks is real time (20 ticks a second); panoramaSpeed = Options.panoramaSpeed, 1.0 by default
//     -> 2 degrees a second (the old dt * 0.00004 rad/ms here was 2.29)
//   GuiRenderer.render -> CubeMap.render(10.0F, panoramaRenderState.spin()):
//     model view = rotateX(PI) * rotateX(10 deg) * rotateY(-spin), projection fov 85 deg.
//     The view starts facing the +Z face (panorama_0.png), looks 10 degrees up and turns towards +X.
//   drawPanorama(yaw, pitch, fov): the view looks at (-sin yaw, 0, -cos yaw); our face 0 is -Z and the +Z face
//     is at yaw = PI. So: yaw = PI + spin, pitch = +10 deg, fov = 85.
// ---------------------------------------------------------------------------
const PANO_SPIN_RATE = 0.1 * (Math.PI / 180) * 20 / 1000; // radians per ms: 2 degrees a second
// 官方 CubeMap.render(10, -spin) 的模型：M = Rx(π)·Rx(10°)·Ry(-spin)，屏幕一点的眼内射线 r_eye 对应
// 的立方体方向是 d = Mᵀ·r_eye（s 坐标同向）。panoBasis(yaw,pitch) 这一族里，能等价表达它的参数是
//   yaw = spin、pitch = π − 10°（170°）
// 而不是「yaw = π + spin、pitch = 10°」：那会得到 d' = 把画面绕屏幕中心转 180° 的结果（整张图上下颠倒，
// 之前就是这么错的）。数值模拟（官方 GL cubemap 采样 vs 本 shader 采样）：新参数 spin 0° / 40° 误差都只有 JPEG 级。
const PANO_START_YAW = 0;
const PANO_PITCH = Math.PI - 10 * Math.PI / 180;
const PANO_FOV = 85;
const panoOfficial = () => !!(window.PANORAMA && window.PANORAMA.official);
// 设备性能 / FPS 检测界面：要测的是真实的渲染（原来的标题实景世界），不能只画一张全景静图。
// 这段时间里标题切回「原来的实景」（旧的渐显逻辑），离开检测界面后恢复官方全景图。
const panoDetecting = g => {
  const sc = g && g.ui && g.ui.screen;
  if (!sc) return false;
  if (typeof FpsTestScreen !== 'undefined' && sc instanceof FpsTestScreen) return true;
  if (typeof QualityScreen !== 'undefined' && sc instanceof QualityScreen && sc.phase === 'detect') return true;
  return false;
};

// (the title frame in game.js bumps titleYaw by dt * 0.00004 just before calling this: for the official panorama
//  the exact vanilla turn below replaces it, so that line of game.js does not need to change)
Game.prototype.updatePanorama = function (dt) {
  if (panoOfficial()) {
    if (panoDetecting(this)) {
      // 检测设备性能 / FPS：原来的实景标题世界（标题世界由 updateChunks 建起来，建好后全景渐隐到实景）
      this._panoSuspend = true;
      this.panoT = (this.panoT || 0) + dt;
      if (!this.panoFading && (this.titleWorldReady() || this.panoT > 20000)) this.panoFading = true;
      if (this.panoFading && this.panoAlpha > 0) this.panoAlpha = Math.max(0, this.panoAlpha - dt / 1000);
      return;
    }
    if (this._panoSuspend) {
      // 离开检测界面：恢复官方全景图（接着刚才的自转角度）
      this._panoSuspend = false;
      this.panoAlpha = 1;
      this.panoFading = false;
      this.titleYaw = PANO_START_YAW + (this.panoSpin || 0);
      this._panoLastYaw = this.titleYaw;
      return;
    }
    if (this.panoAlpha > 0) {
      if (!(this.panoT > 0)) {
        this.panoSpin = 0;
        this.panoFading = false;
      }
      this.panoT = (this.panoT || 0) + dt;
      this.panoSpin = (this.panoSpin || 0) + dt * PANO_SPIN_RATE;
      this.titleYaw = PANO_START_YAW + this.panoSpin;
      this._panoLastYaw = this.titleYaw;
      return; // vanilla's panorama just keeps turning: no fade into a world of the old title seed (it is not this scene)
    }
  }
  if (!(this.panoAlpha > 0)) return;
  this.panoT = (this.panoT || 0) + dt;
  if (!this.panoFading && (this.titleWorldReady() || this.panoT > 20000)) this.panoFading = true;
  if (this.panoFading) this.panoAlpha = Math.max(0, this.panoAlpha - dt / 1000);
};

// The 26.4 panorama is not a world we have the seed of: it stays on screen as the title background while the old
// title world is built behind it (as before the official panorama, the title world is the titleCam / seed from
// PANORAMA's old values). 设备性能 / FPS 检测要测的就是这个实景，所以标题期间照样建（不再跳过 updateChunks）；
// 检测界面开着时 _panoSuspend 让全景淡出到已经建好的实景，离开检测界面后全景再回来。
// The title frame hands its live-world pitch (-0.15) to drawPanorama: for the official panorama use vanilla's view
// instead (we start facing +Z, 10 degrees up, 85 degree fov - CubeMap.PROJECTION_FOV; the basis is yaw=spin,
// pitch=170° as derived above).
const panoDraw = Renderer.prototype.drawPanorama;
Renderer.prototype.drawPanorama = function (yaw, pitch, fov, alpha) {
  const g = window.game;
  if (panoOfficial() && g && g.renderer === this && g.state === 'title' && !g.panoCam && g.panoAlpha > 0) {
    yaw = g.titleYaw || PANO_START_YAW;
    pitch = PANO_PITCH;
    fov = PANO_FOV;
  }
  return panoDraw.call(this, yaw, pitch, fov, alpha);
};

// ---------------------------------------------------------------------------
// 26.4 loading screens. LevelLoadingScreen (Reason.OTHER: loading a world / a server / a dimension) draws over
// the title panorama, blurred, under the menu's 25% black tile:
//   - the chunk colormap in the middle of the screen: 2 x 2 px per chunk, radius 15 (spawnChunkRadius 2 + 13),
//     #545454 for a chunk not there yet, colours for a chunk on its way, #ffffff for a finished one
//     (LevelLoadingScreen.COLORS: EMPTY, TERRAIN, FEATURES, LIGHT, FULL)
//   - 「加载地形中…」 (multiplayer.downloadingTerrain), centred 27 px above the map
//   - under it a 200 x 2 progress bar: black, green up to the smoothed progress
//     (smoothedProgress eases 20% of the way each tick, 20 ticks a second)
//     (the old 「区块: N」 line is not vanilla and is gone)
// ConnectScreen (still connecting to a room / server: no terrain loading yet) shows its status at
// width / 2, height / 2 - 50 over the same backdrop.
// The app has one LoadingScreen for both jobs, so we patch it here (this file is the last script section); no
// edit to screens.js is needed. The panorama itself is drawn in WebGL by the UI.draw hook below: the frame code
// clears the canvas in the loading state, so it has to go in before the 2D interface is drawn.
// ---------------------------------------------------------------------------
const PANO_LOAD_RADIUS = 15, PANO_LOAD_CELL = 2;
const PANO_LOAD_COLORS = {
  empty: '#545454',
  light: '#ffe0a0',
  features: '#21c600',
  full: '#ffffff'
};

// the square chunk-status map: 2 px a chunk, the player's chunk in the middle (as LevelLoadingScreen.COLORS)
function panoChunkMap(c, g, midX, midY) {
  const w = g.world, chunks = w && w.chunks;
  const R = PANO_LOAD_RADIUS, side = R * 2 + 1, cell = PANO_LOAD_CELL;
  const x0 = Math.round(midX - side * cell / 2), y0 = Math.round(midY - side * cell / 2);
  c.fillStyle = PANO_LOAD_COLORS.empty;
  c.fillRect(x0, y0, side * cell, side * cell);
  if (!chunks || !chunks.size) return;
  const p = g.player, pcx = p ? Math.floor(p.pos[0]) >> 4 : 0, pcz = p ? Math.floor(p.pos[2]) >> 4 : 0;
  const layers = [[], [], []]; // 0 full (meshed), 1 dirty, 2 dirty and waiting for the main thread
  for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) {
    const ch = chunks.get(ckey(pcx + i - R, pcz + j - R));
    if (!ch) continue;
    layers[ch.dirty ? ch.syncMesh ? 2 : 1 : 0].push(x0 + i * cell, y0 + j * cell);
  }
  const cols = [PANO_LOAD_COLORS.full, PANO_LOAD_COLORS.light, PANO_LOAD_COLORS.features];
  for (let l = 0; l < 3; l++) {
    const a = layers[l];
    if (!a.length) continue;
    c.fillStyle = cols[l];
    for (let k = 0; k < a.length; k += 2) c.fillRect(a[k], a[k + 1], cell, cell);
  }
}

// the backdrop is the panorama + the dark tile, not the dirt
LoadingScreen.prototype.drawDirt = function () {};

LoadingScreen.prototype.drawExtra = function (ui) {
  const c = ui.ctx, g = this.game, W = ui.w, H = ui.h;
  // Screen.extractBackground: panorama, blurred by the menu blur (5 px), then textures/gui/menu_background.png
  // (16 x 16, rgba(0, 0, 0, 0.25)) tiled over the whole screen
  ui.wantBlur = true; // UI.draw turns this into the CSS blur(5 px) on the WebGL canvas holding the panorama
  if (!ui.panoUnder) {
    c.fillStyle = '#101010';
    c.fillRect(0, 0, W, H);
  }
  c.fillStyle = 'rgba(0,0,0,0.25)';
  c.fillRect(0, 0, W, H);
  const midX = Math.floor(W / 2), midY = Math.floor(H / 2);
  const q = this.queue;
  if (q) {
    Font.center(c, '服务器上的房间已经满了，正在排队', midX, midY - 30, '#FFFFFF');
    Font.center(c, `你的房间排在第 ${q.pos} 位（一共 ${q.of} 个在等），有位置时会自动启动`, midX, midY - 14, '#A0A0A0');
    const secs = Math.floor((performance.now() - q.since) / 1000);
    Font.center(c, `已经等了 ${Math.floor(secs / 60)} 分 ${secs % 60} 秒`, midX, midY + 2, '#A0A0A0');
    if (secs >= 120) Font.center(c, '等太久的话，可以先加入正在玩的公开房间，或者在「联机」里开本地房间', midX, midY + 30, '#FFFF55');
    return;
  }
  if (g.state !== 'loading' && g.state !== 'switching') {
    // ConnectScreen: the status line, centred at height / 2 - 50 over the same backdrop
    Font.center(c, this.text || '正在连接…', midX, midY - 50, '#FFFFFF');
    return;
  }
  // LevelLoadingScreen (Reason.OTHER)
  panoChunkMap(c, g, midX, midY);
  const textY = midY - PANO_LOAD_RADIUS * 2 - 27; // vanilla: centerY - radius * 2 - 27
  Font.center(c, '加载地形中…', midX, textY, '#FFFFFF');
  const target = g.state === 'loading' ? Math.max(0, Math.min(1, g.loadProgress || 0)) : 0;
  const now = performance.now();
  if (this._panoSmoothT == null) {
    this._panoSmoothT = now;
    this._panoSmooth = 0;
  }
  const dt = Math.min(250, Math.max(0, now - this._panoSmoothT));
  this._panoSmoothT = now;
  this._panoSmooth = (this._panoSmooth || 0) + (target - (this._panoSmooth || 0)) * (1 - Math.exp(-dt / 250));
  const p = Math.max(0, Math.min(1, this._panoSmooth));
  const bx = midX - 100, by = textY + 12, bw = 200, bh = 2; // vanilla: x = midX - 100, y = textY + 9 + 3, 200 x 2
  c.fillStyle = '#000000';
  c.fillRect(bx, by, bw, bh);
  c.fillStyle = '#00FF00';
  c.fillRect(bx, by, Math.round(bw * p), bh);
};

// In the loading state (and while switching dimensions) the 3D frame code clears the canvas and draws only the
// interface: draw the panorama here first - the same cube map, the same view and the same turn as the title.
const panoUIDraw = UI.prototype.draw;
UI.prototype.draw = function () {
  const g = this.game, sc = this.screen;
  this.panoUnder = false;
  if (sc instanceof LoadingScreen && panoOfficial() && g && g.renderer && g.world && Panorama.ready()) {
    const r = g.renderer, now = performance.now();
    if (sc._panoT0 == null) {
      sc._panoT0 = now;
      sc._panoYaw0 = g.state === 'title' ? g.titleYaw || PANO_START_YAW : g._panoLastYaw != null ? g._panoLastYaw : PANO_START_YAW;
      sc._panoSmoothT = null;
      sc._panoSmooth = 0;
    }
    if (g.state === 'title' && g.panoAlpha >= 1 && !g.panoCam) {
      this.panoUnder = true; // the title frame drew the same view a moment ago (the blur will go on it)
    } else {
      const yaw = sc._panoYaw0 + (now - sc._panoT0) * PANO_SPIN_RATE;
      g._panoLastYaw = yaw;
      r.gl.viewport(0, 0, r.canvas.width, r.canvas.height);
      panoDraw.call(r, yaw, PANO_PITCH, PANO_FOV, 1);
      this.panoUnder = true;
    }
  }
  return panoUIDraw.call(this);
};
