// 联机与房间服务地址。
//
// 本项目已经去掉 B站 账号 / 签到 / 公告 / 直播这些依赖上游服务器的功能，所以 rooms 留空：
// 所有 "if (!RoomService.base()) return" 的地方都会自动跳过，也不再有任何登录门槛。
//
// p2p 是「本地房间」的信令地址（WebRTC 只跟它换信令，世界数据在房主与客人之间点对点直连）：
//   ''                   → 用页面自己的地址（start.bat 启动时本机自带信令，见 start.py）
//   'ws://1.2.3.4:8780'   → 指向局域网/公网上的自建信令（server.js 或 start.py --signal-only）
//   'wss://你的域名'      → HTTPS 站点必须用 wss
// 也可以不改文件，在页面地址后面加 ?p2p=wss://... 临时指定（见 p2p.js）。
window.NET_CONFIG = {
  rooms: '',
  p2p: '',
  share: ''
};
