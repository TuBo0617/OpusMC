#!/usr/bin/env node
'use strict';
/**
 * OpusMC 联机服务器（只做“本地房间”的匹配和信令，世界由房主的手机经 WebRTC 直连发给朋友）
 *
 * 客户端实际会打的两个地址（见游戏内 js/p2p.js）：
 *   wss://<你的域名>/p2p            房主/客人的信令长连接
 *   GET  https://<你的域名>/api/p2p/has?code=XXXX   客人输入邀请码时先问有没有这个房间
 *
 * 服务器只做：
 *   - 房间号分配（房主请求时生成，客人用它加入）
 *   - 把房主的 WebRTC 信令（SDP / ICE candidate）转给对应的客人，反之亦然
 *   - 房间人数上限、房主断开时通知客人、心跳与超时清理
 * 世界数据（区块、方块、生物、聊天）全部走 WebRTC 点对点，不经过本服务器。
 *
 * 依赖：node >= 18，只有一个 npm 包 ws
 * 运行：node server.js
 */

const http = require('node:http');
const os = require('node:os');
const crypto = require('node:crypto');
const { WebSocketServer } = require('ws');

// ============================ 配置 ============================
const CONFIG = {
  // 监听端口（1Panel 里用「反向代理」把这个端口映射到 https 域名）
  port: Number(process.env.PORT || 8780),
  // 只监听本机时用 127.0.0.1（推荐：前面挂 Nginx/Caddy）；直接暴露时改成 0.0.0.0
  host: process.env.HOST || '127.0.0.1',

  // 每个房间最多几个人（游戏内本地房间是 4）
  roomMax: Number(process.env.ROOM_MAX || 4),
  // 同时最多开几个房间（2 核 2G 够用：只有信令，没有流量）
  roomLimit: Number(process.env.ROOM_LIMIT || 50),
  // 房主断开后，房间保留多久让客人重新连（毫秒）
  roomGrace: Number(process.env.ROOM_GRACE || 30000),
  // 心跳：多久 ping 一次、多久没回应就断
  pingMs: 15000,
  pongTimeoutMs: 45000,

  // 允许的页面来源（CORS）。* 表示都允许；如果只让自己的 Toy 页面用，改成具体域名更安全
  allowOrigin: process.env.ALLOW_ORIGIN || '*',

  // ★ 重要：WebRTC 的 ICE 配置。房主和客人靠它 NAT 打洞。
  //   只留空数组：同一个局域网（连同一个 WiFi）通常能连上；
  //   跨网络（手机 4G ↔ 家宽）必须至少有一个 STUN，对称 NAT 下必须有自己的 TURN。
  //   示例（把 turn 换成你自己搭的 coturn）：
  //   iceServers: [
  //     { urls: 'stun:stun.l.google.com:19302' },
  //     { urls: 'turn:turn.example.com:3478', username: 'user', credential: 'pass' }
  //   ]
  iceServers: (process.env.ICE_SERVERS ? JSON.parse(process.env.ICE_SERVERS) : [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]),
  // true：强制所有连接走 TURN（双方都打不洞时用，流量全走你的服务器，注意带宽）
  relayOnly: process.env.RELAY_ONLY === '1'
};
// ==============================================================

// ---- 房间表：code -> { code, host, guests: Map(id -> ws), ice, createdAt, graceTimer } ----
const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 去掉了容易看错的 I O 0 1

function log(...a) {
  console.log(new Date().toISOString(), ...a);
}

function newCode(len = 6) {
  for (let tries = 0; tries < 50; tries++) {
    let s = '';
    for (let i = 0; i < len; i++) s += CODE_CHARS[crypto.randomInt(CODE_CHARS.length)];
    if (!rooms.has(s)) return s;
  }
  return crypto.randomBytes(8).toString('hex').slice(0, 8).toUpperCase();
}

function send(ws, obj) {
  if (!ws || ws.readyState !== 1) return false;
  try {
    ws.send(JSON.stringify(obj));
    return true;
  } catch (e) {
    return false;
  }
}

function cleanCode(v) {
  return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function roomStats() {
  let guests = 0;
  for (const r of rooms.values()) guests += r.guests.size;
  return { rooms: rooms.size, guests };
}

function dropRoom(room, why) {
  if (!rooms.has(room.code)) return;
  clearTimeout(room.graceTimer);
  rooms.delete(room.code);
  log(`房间 ${room.code} 关闭（${why}），当前 ${roomStats().rooms} 间`);
}

function armGrace(room) {
  clearTimeout(room.graceTimer);
  room.graceTimer = setTimeout(() => {
    // 房主断开且这段时间没人重新成为房主：通知所有客人，房间关闭
    for (const g of room.guests.values()) send(g.ws, { t: 'closed' });
    for (const g of room.guests.values()) {
      try {
        g.ws.close();
      } catch (e) {}
    }
    dropRoom(room, '房主离开超时');
  }, CONFIG.roomGrace);
  room.graceTimer.unref?.();
}

// ---- WebRTC 信令：房主 <-> 客人 ----
function onHost(ws, msg) {
  const code = cleanCode(msg.code) || newCode();
  if (ws.role === 'host' && ws.room) {
    // 房主重连同一房间号：沿用原房间，取消宽限计时
    const cur = rooms.get(ws.room);
    if (cur && (cur.host === null || cur.host === ws)) {
      cur.host = ws;
      clearTimeout(cur.graceTimer);
      ws.role = 'host';
      send(ws, { t: 'hosted', ice: cur.ice });
      log(`房间 ${cur.code} 房主重新连上`);
      return;
    }
  }
  if (rooms.has(code)) {
    const cur = rooms.get(code);
    if (cur.host && cur.host !== ws) {
      send(ws, { t: 'error', reason: '这个邀请码已经被别的房间占用了，请重新开一个房间' });
      return;
    }
  } else {
    if (rooms.size >= CONFIG.roomLimit) {
      send(ws, { t: 'error', reason: '服务器上的房间已满，请稍后再试' });
      return;
    }
    rooms.set(code, {
      code,
      host: null,
      guests: new Map(),
      ice: { iceServers: CONFIG.iceServers, relayOnly: CONFIG.relayOnly },
      createdAt: Date.now(),
      graceTimer: null
    });
  }
  const room = rooms.get(code);
  room.host = ws;
  clearTimeout(room.graceTimer);
  ws.role = 'host';
  ws.room = code;
  ws.peerName = String(msg.name || 'Host').slice(0, 24);
  // 同一时间只保留一个房主连接
  for (const [id, g] of room.guests) {
    if (g.ws === ws) room.guests.delete(id);
  }
  send(ws, { t: 'hosted', ice: room.ice });
  log(`房间 ${room.code} 开好（房主 ${ws.peerName}），当前 ${roomStats().rooms} 间`);
}

function onJoin(ws, msg) {
  const code = cleanCode(msg.code);
  const room = rooms.get(code);
  if (!room) {
    send(ws, { t: 'error', reason: '没有这个房间：邀请码不对，或者房主已经关掉了' });
    return;
  }
  if (!room.host || room.host.readyState !== 1) {
    send(ws, { t: 'error', reason: '房主暂时不在线，等房主重新开房间再进' });
    return;
  }
  if (room.guests.size + 1 >= CONFIG.roomMax) {
    send(ws, { t: 'error', reason: `房间满了（最多 ${CONFIG.roomMax} 人）` });
    return;
  }
  const id = 'p' + crypto.randomBytes(6).toString('hex');
  const name = String(msg.name || 'Player').slice(0, 24);
  room.guests.set(id, { id, ws, name });
  ws.role = 'guest';
  ws.room = code;
  ws.peerId = id;
  send(ws, { t: 'joined', host: room.host.peerName || 'Host', ice: room.ice });
  // 告诉房主：来客人了（房主据此发起 offer）
  send(room.host, { t: 'peer', id, name });
  log(`房间 ${code} 来客人 ${name}（${room.guests.size}/${CONFIG.roomMax - 1}）`);
}

// 房主 -> 某个客人：{t:'signal', to:id, data}
// 客人 -> 房主：{t:'signal', data}
function onSignal(ws, msg) {
  const room = rooms.get(ws.room);
  if (!room) return;
  if (ws.role === 'host') {
    const g = room.guests.get(String(msg.to));
    if (g) send(g.ws, { t: 'signal', data: msg.data });
  } else if (ws.role === 'guest') {
    send(room.host, { t: 'signal', from: ws.peerId, data: msg.data });
  }
}

// 房主说某个客人走了，或者客人自己说 leave
function onLeave(ws, msg) {
  const room = rooms.get(ws.room);
  if (!room) return;
  if (ws.role === 'host') {
    const id = String(msg.id);
    const g = room.guests.get(id);
    room.guests.delete(id);
    if (g) {
      send(g.ws, { t: 'gone' });
      try {
        g.ws.close();
      } catch (e) {}
      // 房主已经知道，不需要再通知
    }
  } else if (ws.role === 'guest') {
    room.guests.delete(ws.peerId);
    send(room.host, { t: 'gone', id: ws.peerId });
  }
}

// ---- 一个信令连接断开 ----
function onClose(ws) {
  if (!ws.room) return;
  const room = rooms.get(ws.room);
  if (!room) return;
  if (ws.role === 'host' && room.host === ws) {
    room.host = null;
    log(`房间 ${room.code} 房主断开，宽限 ${Math.round(CONFIG.roomGrace / 1000)} 秒`);
    // 房里还有人：等房主重连；没人了：直接关
    if (!room.guests.size) dropRoom(room, '房里没人了');
    else armGrace(room);
  } else if (ws.role === 'guest') {
    const g = room.guests.get(ws.peerId);
    if (g && g.ws === ws) {
      room.guests.delete(ws.peerId);
      send(room.host, { t: 'gone', id: ws.peerId });
    }
  }
}

// ============================ HTTP（/api/p2p/has 等） ============================
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', CONFIG.allowOrigin);
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function json(res, code, obj) {
  cors(res);
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body)
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let url;
  try {
    url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  } catch (e) {
    res.writeHead(400);
    res.end();
    return;
  }
  if (req.method === 'OPTIONS') {
    cors(res);
    res.writeHead(204);
    res.end();
    return;
  }
  const p = url.pathname.replace(/\/+$/, '');

  if (p === '/api/p2p/has') {
    const code = cleanCode(url.searchParams.get('code'));
    const room = rooms.get(code);
    return json(res, 200, {
      has: !!room && !!room.host && room.host.readyState === 1,
      players: room ? room.guests.size + 1 : 0,
      max: CONFIG.roomMax
    });
  }
  if (p === '/api/health' || p === '/health') {
    return json(res, 200, { ok: true, ...roomStats(), uptime: Math.round(process.uptime()), memMB: Math.round(process.memoryUsage().rss / 1048576) });
  }
  if (p === '/') {
    return json(res, 200, {
      name: 'OpusMC 联机（本地房间信令）',
      endpoints: ['ws /p2p', 'GET /api/p2p/has?code=XXXX', 'GET /api/health'],
      ...roomStats()
    });
  }
  return json(res, 404, { error: 'not found' });
});

// ============================ WebSocket（/p2p） ============================
const wss = new WebSocketServer({ server, path: '/p2p', maxPayload: 1 << 20 });

wss.on('connection', (ws, req) => {
  ws.isAlive = true;
  ws.role = null;
  ws.room = null;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (buf, isBinary) => {
    if (isBinary) return; // 本地房间只用 JSON 信令，数据走 WebRTC
    let msg;
    try {
      msg = JSON.parse(buf.toString('utf8'));
    } catch (e) {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    try {
      switch (msg.t) {
        case 'host':
          onHost(ws, msg);
          break;
        case 'join':
          onJoin(ws, msg);
          break;
        case 'signal':
          onSignal(ws, msg);
          break;
        case 'leave':
          onLeave(ws, msg);
          break;
        case 'ping':
          send(ws, { t: 'pong' });
          break;
        default:
          // 未知消息：忽略，不影响房间
          break;
      }
    } catch (e) {
      log('处理消息出错：', e && e.message);
    }
  });
  ws.on('close', () => onClose(ws));
  ws.on('error', () => onClose(ws));
});

// 心跳：没回 pong 的连接断掉（手机切后台常见）
const hb = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      try {
        ws.terminate();
      } catch (e) {}
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch (e) {}
  }
}, CONFIG.pingMs);
hb.unref?.();

// 定期清理：房主早就没了、房里也没人的空壳房间
const gc = setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (!room.host && !room.guests.size && now - room.createdAt > CONFIG.roomGrace) {
      dropRoom(room, '空房间清理');
    }
  }
}, 60000);
gc.unref?.();

// ============================ 启动 ============================
server.listen(CONFIG.port, CONFIG.host, () => {
  const addrs = [];
  if (CONFIG.host === '0.0.0.0') {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const it of list || []) if (it.family === 'IPv4' && !it.internal) addrs.push(it.address);
    }
  }
  log(`OpusMC 联机服务器已启动：http://${CONFIG.host}:${CONFIG.port}`);
  if (addrs.length) log('本机地址：', addrs.map(a => `http://${a}:${CONFIG.port}`).join('  '));
  log(`房间上限 ${CONFIG.roomLimit}，每间最多 ${CONFIG.roomMax} 人，ICE ${CONFIG.iceServers.length} 个${CONFIG.relayOnly ? '（强制 TURN）' : ''}`);
  log('WebSocket 路径 /p2p，接口 /api/p2p/has?code= …');
});

function shutdown(sig) {
  log(`${sig}：正在关闭…`);
  for (const room of rooms.values()) {
    for (const g of room.guests.values()) send(g.ws, { t: 'closed' });
    send(room.host, { t: 'closed' });
  }
  clearInterval(hb);
  clearInterval(gc);
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', e => log('未捕获异常：', e && e.stack || e));
process.on('unhandledRejection', e => log('未处理的 Promise 拒绝：', e && e.message || e));
