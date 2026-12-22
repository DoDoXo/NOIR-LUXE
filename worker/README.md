# NOIR LUXE Cloudflare Worker 免费云端转发部署指南

部署这个 Worker 后，纯网页版与 iOS PWA 可以同时获得两项能力：
1. **酷我 HTTP 2000k FLAC 转 HTTPS 代理**（彻底解决 GitHub Pages HTTPS 下酷我直链被浏览器拦截的问题）。
2. **汽水音乐官方发现推荐、直链解析与同步歌词**（填入你自己的 `QISHUI_COOKIE` 环境变量后还可解锁完整搜歌）。

## 3 分钟免费部署步骤
1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/) -> 左侧菜单 **Workers & Pages** -> **Create** -> **Create Worker**。
2. 名字随便填（例如 `noir-luxe-api`），点击 **Deploy**。
3. 点击 **Edit code**，全选清空默认代码，将同目录下的 [cloudflare-worker.js](./cloudflare-worker.js) 全部粘贴进去，点击右上角 **Deploy**。
4. 复制生成好的地址（例如 `https://noir-luxe-api.你的用户名.workers.dev`）。
5. 打开你的播放器 -> 进入 **「音源与汽水」** 页面：
   - 把地址填入 **「汽水音乐」** 的接口地址框（或填入页面顶部的 **「HTTPS 音频代理 / Worker 地址」**）。
   - 即可在 iOS PWA 与网页端无缝使用！

> **可选**：如需解锁汽水音乐全库关键词搜索，可在 Cloudflare Worker 的 **Settings -> Variables and Secrets** 添加 `QISHUI_COOKIE`（填写你在网页版汽水登录后的 Cookie）。
