#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""零依赖的 WebRTC 信令服务（本地房间用）。

游戏里的「本地房间」只把信令交给服务器：房主开房拿到邀请码，客人用邀请码进来换
SDP / ICE，之后世界数据在两边之间点对点直连。这里把 server.js（node + ws）的那套
逻辑用标准库重写，直接挂在 start.py 的 HTTP 服务上，同一个端口：

    GET  /api/p2p/has?code=XXXX   -> {"has": true/false}
    WS   /p2p                      -> 信令长连接

协议（与 js/p2p.js 对应）：
    房主 -> {"t":"host","code":"ABC123","name":"小明"}
         <- {"t":"hosted","ice":{...}}            （房间开好）
         <- {"t":"peer","id":"g1","name":"小李"}   （有人进来）
         <- {"t":"signal","from":"g1","data":{...}}
         <- {"t":"gone","id":"g1"}
    客人 -> {"t":"join","code":"ABC123","name":"小李"}
         <- {"t":"joined","host":"小明","ice":{...}}
         <- {"t":"signal","data":{...}}
         <- {"t":"error","reason":"..."} / {"t":"closed"}
    两边 -> {"t":"signal","data":{...}}   （房主要带 "to"）

用法：HTTP handler 看到 Upgrade: websocket 且路径是 /p2p 时调用 serve(handler)，
它接管这个连接，直到对端断开才返回。
"""
import base64
import hashlib
import json
import socket
import struct
import threading
import time

GUID = b"258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
MAX_ROOMS = 64
ROOM_MAX = 4

# 打洞用的 STUN：默认用公共服务器；自己搭 TURN 的话在这里换
ICE = {
    "iceServers": [{"urls": "stun:stun.l.google.com:19302"},
                   {"urls": "stun:stun1.l.google.com:19302"}],
    "relayOnly": False,
}

_rooms = {}
_lock = threading.Lock()
_seq = 0


def _next_id():
    global _seq
    _seq += 1
    return "g%d" % _seq


def _log(conn, why):
    who = getattr(conn, "role", None) or "-"
    print("[信令] %s %s 断开：%s" % (who, getattr(conn, "room", "-") or "-", why), flush=True)


def _clean_code(s):
    return "".join(c for c in str(s or "").upper() if c.isalnum())[:12]


def room_has(code):
    with _lock:
        room = _rooms.get(_clean_code(code))
        return bool(room and room["host"] is not None)


def stats():
    with _lock:
        live = sum(1 for r in _rooms.values() if r["host"])
        people = sum(len(r["guests"]) for r in _rooms.values())
    return live, people


# ---------------------------------------------------------------- 帧读写


class _SockReader:
    """直接从 socket 读 WebSocket 帧。

    不能用 handler.rfile（socket.makefile 的 BufferedReader）：它只要碰到一次读超时
    （socket.timeout）就再也读不出来了，下一次读直接抛 OSError —— 房主挂机 45 秒后
    连接就被当成断了，客人那边收到「房主关闭了房间」并掉回标题画面。这里自己缓冲，
    超时只影响本次 recv，帧的半截数据也留在 buffer 里，ping 完可以接着读。
    """

    def __init__(self, sock):
        self.sock = sock
        self.buf = b""

    def read(self, n):
        while len(self.buf) < n:
            chunk = self.sock.recv(65536)
            if not chunk:
                raise EOFError
            self.buf += chunk
        out = self.buf[:n]
        self.buf = self.buf[n:]
        return out


def _read_exact(read, n):
    buf = b""
    while len(buf) < n:
        chunk = read(n - len(buf))
        if not chunk:
            raise EOFError
        buf += chunk
    return buf


def _read_frame(read):
    """读一帧，返回 (opcode, payload)。对端断开抛 EOFError / OSError。"""
    head = _read_exact(read, 2)
    fin = head[0] & 0x80
    opcode = head[0] & 0x0F
    masked = head[1] & 0x80
    length = head[1] & 0x7F
    if length == 126:
        length = struct.unpack(">H", _read_exact(read, 2))[0]
    elif length == 127:
        length = struct.unpack(">Q", _read_exact(read, 8))[0]
    if length > 8 * 1024 * 1024:
        raise ValueError("帧太大")
    mask = _read_exact(read, 4) if masked else None
    data = _read_exact(read, length) if length else b""
    if mask:
        data = bytes(b ^ mask[i % 4] for i, b in enumerate(data))
    if not fin and opcode != 0:
        parts = [data]
        while True:
            op2, more = _read_frame(read)
            parts.append(more)
            if op2 != 0:
                break
        data = b"".join(parts)
    return opcode, data


def _frame(opcode, payload):
    out = bytearray([0x80 | opcode])
    n = len(payload)
    if n < 126:
        out.append(n)
    elif n < 65536:
        out.append(126)
        out += struct.pack(">H", n)
    else:
        out.append(127)
        out += struct.pack(">Q", n)
    return bytes(out) + payload


class Conn:
    """一条信令连接（一个浏览器页面）。"""

    def __init__(self, sock, read, flush):
        self.sock = sock
        self._read = read
        self._flush = flush
        self._wlock = threading.Lock()
        self.name = "玩家"
        self.role = None
        self.room = None
        self.id = None
        self.alive = True

    def send(self, obj):
        data = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        if not self.alive:
            return
        try:
            with self._wlock:
                self.sock.sendall(_frame(0x1, data))
                self._flush()
        except OSError:
            self.alive = False

    def ping(self):
        try:
            with self._wlock:
                self.sock.sendall(_frame(0x9, b""))
                self._flush()
        except OSError:
            self.alive = False

    def close(self):
        self.alive = False
        try:
            self.sock.close()
        except OSError:
            pass


# ---------------------------------------------------------------- 房间逻辑


def _drop_room(code):
    room = _rooms.pop(code, None)
    if not room:
        return
    for g in list(room["guests"].values()):
        g.send({"t": "closed"})
        g.room = None
        g.role = None
    if room["host"]:
        room["host"].room = None
        room["host"].role = None


def _on_host(conn, msg):
    code = _clean_code(msg.get("code")) or ("R%d" % (int(time.time() * 1000) % 100000))
    with _lock:
        room = _rooms.get(code)
        if room and room["host"] is not None and room["host"] is not conn:
            conn.send({"t": "error", "reason": "这个邀请码已经有房间在用了，换一个再试"})
            return
        if room is None:
            if len(_rooms) >= MAX_ROOMS:
                conn.send({"t": "error", "reason": "本机的房间开满了，等一会儿再试"})
                return
            room = {"code": code, "host": None, "guests": {}, "since": time.time()}
            _rooms[code] = room
        room["host"] = conn
        conn.role = "host"
        conn.room = code
        conn.name = str(msg.get("name") or "房主")[:24]
    conn.send({"t": "hosted", "ice": ICE})


def _on_join(conn, msg):
    code = _clean_code(msg.get("code"))
    with _lock:
        room = _rooms.get(code)
        if not room or room["host"] is None:
            conn.send({"t": "error", "reason": "没有这个房间：确认邀请码，或者让房主重新开一次"})
            return
        if len(room["guests"]) >= ROOM_MAX - 1:
            conn.send({"t": "error", "reason": "房间满了（最多 %d 人）" % ROOM_MAX})
            return
        gid = _next_id()
        conn.id = gid
        conn.role = "guest"
        conn.room = code
        conn.name = str(msg.get("name") or "玩家")[:24]
        room["guests"][gid] = conn
        host = room["host"]
    conn.send({"t": "joined", "host": host.name, "ice": ICE})
    host.send({"t": "peer", "id": gid, "name": conn.name})


def _on_signal(conn, msg):
    data = msg.get("data")
    if not isinstance(data, dict):
        return
    with _lock:
        room = _rooms.get(conn.room) if conn.room else None
        if not room:
            return
        if conn.role == "host":
            target = room["guests"].get(str(msg.get("to") or ""))
            from_id = "host"
        elif conn.role == "guest":
            target = room["host"]
            from_id = conn.id
        else:
            return
    if target is None or target is conn:
        return
    target.send({"t": "signal", "from": from_id, "data": data})


def _on_close(conn):
    host = None
    with _lock:
        if not conn.room:
            return
        room = _rooms.get(conn.room)
        if not room:
            return
        if conn.role == "host":
            _drop_room(conn.room)
            return
        room["guests"].pop(conn.id, None)
        host = room["host"]
        if host is None and not room["guests"]:
            _rooms.pop(conn.room, None)
    if host is not None:
        host.send({"t": "gone", "id": conn.id})


# ---------------------------------------------------------------- 握手与主循环


def serve(handler):
    """接管一个 HTTP 连接，跑成 WebSocket。返回时连接已关。"""
    key = handler.headers.get("Sec-WebSocket-Key")
    if not key:
        handler.send_response(400)
        handler.end_headers()
        return
    accept = base64.b64encode(hashlib.sha1(key.encode("ascii") + GUID).digest()).decode("ascii")
    handler.send_response(101, "Switching Protocols")
    handler.send_header("Upgrade", "websocket")
    handler.send_header("Connection", "Upgrade")
    handler.send_header("Sec-WebSocket-Accept", accept)
    handler.end_headers()
    try:
        handler.wfile.flush()
    except OSError:
        return

    sock = handler.connection
    sock.settimeout(45.0)
    reader = _SockReader(sock)
    read = reader.read
    conn = Conn(sock, read, handler.wfile.flush)
    idle_pings = 0

    try:
        while conn.alive:
            try:
                opcode, payload = _read_frame(read)
            except socket.timeout:
                idle_pings += 1
                if idle_pings > 3:  # 连 pong 都不回：这条连接死了
                    _log(conn, "空闲超时，断开")
                    break
                conn.ping()
                continue
            except (EOFError, ValueError, OSError) as exc:
                _log(conn, "读帧失败：" + type(exc).__name__)
                break
            idle_pings = 0
            if opcode == 0x8:
                _log(conn, "对端关闭（close 帧）")
                break
            if opcode == 0x9:
                try:
                    with conn._wlock:
                        sock.sendall(_frame(0xA, payload))
                        handler.wfile.flush()
                except OSError:
                    break
                continue
            if opcode != 0x1:
                continue
            try:
                msg = json.loads(payload.decode("utf-8"))
            except (UnicodeDecodeError, ValueError):
                continue
            if not isinstance(msg, dict):
                continue
            t = msg.get("t")
            try:
                if t == "host":
                    _on_host(conn, msg)
                elif t == "join":
                    _on_join(conn, msg)
                elif t == "signal":
                    _on_signal(conn, msg)
                elif t == "leave":
                    _log(conn, "主动 leave")
                    break
                elif t == "ping":
                    conn.send({"t": "pong"})
            except Exception:
                pass
    finally:
        conn.alive = False
        _on_close(conn)
        try:
            handler.close_connection = True
        except Exception:
            pass
