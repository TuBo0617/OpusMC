# OpusMC

网页上的 Minecraft 风格沙盒游戏：单页加载、完整音效、支持本地房间联机（房主设备提供世界，服务器只做信令）。

- 在线试玩：<https://tubo0617.github.io/OpusMC/>（首次加载约 13 MB，音效按需从镜像下载）
- B站 Toy 上传包：见仓库 Release 的 `payload_pkg.zip`

## 怎么玩

**在线直接玩**：打开上面的网址即可，手机建议横屏。

**本地运行**（改了源码想看效果、或不想走线上）：

```bash
# 一键：取整页外壳 → 重建 payload.bin → 打包 → 起本地服务 → 开浏览器
python3 start.py          # Windows 也可以直接双击 start.bat
```

只想重新构建、自己起服务：

```bash
python3 tools/rebuild_from_release.py   # 重建 payload.bin（约 15 秒）
python3 pack_for_toy.py                 # 打包成 payload_pkg/
cd payload_pkg && python3 -m http.server 8000
```

> 说明：官方 `build_payload.py` 需要上游已删除的 `payload.original.bin`（原始外壳）才能跑，
> 干净 clone 里没有它。`tools/rebuild_from_release.py` 改为把 Release 里构建好的整页当作外壳，
> 只替换 `src/` 对应的 104 个源码段，产出等价。
>
> **音效不再内联**：原包把 4299 个音效以 base64 塞进整页（约 46 MB）。构建器只保留音效事件表，
> 运行时每个音效首次播放才按需下载（`window.SOUND_BASES`）。官方 `resources.download.minecraft.net`
> 不返回 `Access-Control-Allow-Origin`，`fetch` 会被浏览器拦掉，所以默认走 jsDelivr 上的同字节镜像：
> 整页因此从 46.7 MB 降到 13.9 MB，构建也快了。想强制回到内联包体（离线可用）：加 `--sounds inline`。

**上传到 B站 Toy 平台**：把 `pack_for_toy.py` 产出的 `payload_pkg.zip` 直接上传发布即可。
包内是 `index.html`（加载器）、`payload.bin`（整页）和几个占位 JS，不含图片文件。

**本地房间联机**：开房前需要在 `src/js/netconfig.js` 里填好信令服务器地址：

```js
window.NET_CONFIG = {
  rooms: 'https://xz.honghemc.cn:8443', // 账号/关注/三连等，保持默认
  p2p:   'wss://你的域名',               // 联机信令（只放这一个）
  share: ''
};
```

命令行修改：

```bash
python3 set_p2p.py wss://你的域名
python3 build_payload.py && python3 pack_for_toy.py
```

联机用的是 WebRTC 直连（房主手机负责世界与区块，朋友之间点对点同步），信令服务器只需要很轻的转发：

```bash
# 在任意一台能公网访问的机器上
npm i ws
node server.js          # 默认监听 127.0.0.1:8780
```

`server.js` 提供：

- `ws(s)://<域名>/p2p` — 房主与客人的信令通道
- `GET https://<域名>/api/p2p/has?code=XXXX` — 邀请码是否存在
- `GET https://<域名>/api/health` — 运行状态

生产部署建议用 systemd 托管、前面挂 Nginx/Caddy 做 HTTPS（页面是 HTTPS 时联机地址也必须是 `wss://`）。
跨网络联机若打洞失败，需要在 `server.js` 顶部的 `iceServers` 里配置自己的 TURN 服务。

## 构建说明

| 命令 | 产物 | 用途 |
| --- | --- | --- |
| `python3 tools/rebuild_from_release.py` | `payload.bin` | 用 Release 整页当外壳重建整页，`src/` 改动后跑这个 |
| `python3 build_payload.py` | `payload.bin`、`toy_pkg/`、`toy_pkg.zip` | 上游原始构建入口，需要 `payload.original.bin` 外壳 |
| `python3 pack_for_toy.py` | `payload_pkg.zip`、`payload.src.js` | 上传 B站 Toy、部署 GitHub Pages |
| `python3 tools/publish_dist.py` | `dist` 分支 | 把包体推到 jsDelivr 能读的分支（CI 自动做） |
| `python3 pages/prepare.py` | `pages-dist/` | 组装 Pages 站点（自动先构建） |

构建流程：

1. `tools/rebuild_from_release.py` 以 Release 的整页为外壳，把 `src/js/*.js`、`src/misc/*.js`
   按页面里的分段标记塞回去，统一品牌名为 OpusMC，再生成 `payload.bin`；
2. 同时把音效内联块换成「事件表 + 镜像地址」，运行时按需下载（见上文），整页约 48 MB、`payload.bin` 约 13 MB；
3. `pack_for_toy.py` 把 `index.html` 加载器与 `payload.bin` 打成一个 zip，并生成 `payload.src.js`
   （包体在 CDN 上的带哈希地址 + 同源兜底）；
4. `tools/publish_dist.py` 把 `payload.bin` 以 `payload.<哈希>.bin` 推到 `dist` 分支；
5. `pages/prepare.py` 把同一份 zip 解到 `pages-dist/`，供 GitHub Actions 发布。

**为什么加载器要读 `dist` 分支**：GitHub Pages 在国内实测只有 30–60 KB/s，而且单连接常被限速；
jsDelivr 上的同一个文件快的时候能到 3–7 MB/s（慢的时候也会掉到几十 KB/s），多一个源总比少一个好。
加载器按 `payload.src.js` 里的地址依次尝试，全部失败才退回同源 `payload.bin`。
文件按内容哈希命名、地址里带提交 SHA（分支名会被 jsDelivr 缓存成旧提交，新文件一律 404），
所以 CDN 和浏览器都能长期缓存，构建出新包地址自动变化，不会读到旧包。

另外加载器会先探 1 字节拿总长度，服务端支持 `Range` 就 **8 段并行下载**
（实测 github.io 单连接 46 KB/s、8 段并行合计 309 KB/s，约 6.7 倍），不支持才退回单流。

GitHub Actions（`.github/workflows/pages.yml`）在每次推送到 `main` 时自动构建、推 `dist`、发布 Pages。

## 目录

```
src/js/            游戏主体脚本（97 个）：世界、渲染、方块物品数据、UI、联机、账号、AI 同伴等
src/misc/          内联模组与辅助脚本（7 个）
soundpack/sfx/     音效文件（m4a）
soundpack/sounds.json  音效事件表
index.html         加载器：取 payload.bin → 解压 → 写入整页
build_payload.py   主构建脚本
pack_for_toy.py    打上传包
set_p2p.py         设置联机服务器地址
pages/prepare.py   Pages 站点组装
server.js          联机信令服务器（Node，依赖 ws）
payload.original.bin  构建用的页面外壳模板
```

## 环境要求

- Python 3.9+（构建脚本只用标准库）
- Node.js 18+（仅联机服务器需要，`npm i ws`）
- 现代浏览器：需要 WebGL2 与 `DecompressionStream`（Chrome/Edge 80+、Firefox 113+、Safari 16.4+）

## 说明

- 游戏内的登录、关注、三连走 B站 Toy 官方 SDK；未在 Toy 容器里打开时会走本地模拟，用于测试。
- 旧版存档与模组包兼容：模组包扩展名为 `.opusmc`，存储键为 `opusmc-usermods`，旧键里的模组会自动并入。
- 音效、贴图等美术资源版权归各自权利方所有，本项目仅作学习与交流使用。
