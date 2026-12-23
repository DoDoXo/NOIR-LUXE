# 声匣 · SONORA（原 NOIR LUXE）

> 高定液态玻璃风格的在线无损音乐空间 · 纯静态 · 手机 / 桌面 / PWA / Android 自适应

正式访问地址：**https://noirluxe.dpdns.org/**（`https://DoDoXo.github.io/NOIR-LUXE/` 会 301 跳转至此）
安卓安装包：`https://api.noirluxe.dpdns.org/apk/latest.apk`

## 功能
- **Apple Music 风格界面与动效**：贴边纯黑侧栏 + 大标题头部；全屏播放器为居中唱片 Platter（封面光晕、双层缓慢漂移的专辑封面模糊环境光）；歌词卡拉OK 渐变大字、封套呼吸与暂停缩放、播放键弹跳、分段控件滑动透镜、列表播放中均衡器跳动
- **随听推荐**：全屏上下滑沉浸式推荐流，默认 / 华语经典 / 新鲜热歌三档；由 `feed_catalog.json` 预解析快照提供 0ms 秒切（GitHub Actions 定时刷新）
- **多平台聚合搜索**：QQ 音乐、JOOX、汽水音乐、网易云、Apple 试听；同名去重合并为 1 条，播放时自动优选完整版并无缝换源
- **音质档位**：Hi-Res 母带 · 无损 FLAC · 极高 320k · 标准 128k，以及原声均衡 / 暖黑胶 / 空间爵士 / 深夜低音 4 档 EQ
- **同步歌词**：汽水 → 网易云（Meting / Worker）→ QQ → JOOX → LRCLIB 瀑布流匹配，点击任意歌词行跳转
- **我的音乐**：喜爱、歌单（支持导入网易云 / QQ / 汽水歌单）、最近播放、本地无损音频导入（IndexedDB）
- **PWA + 安卓端**：`sw.js` 离线壳、`manifest.webmanifest` 安装、`android/` Capacitor 壳（应用内 APK 更新、版本检查）
- **其他**：全局快捷键、深浅色与主题色、Media Session 锁屏控制、音频播放 6.5s 卡顿看门狗 + 自动换源

## 目录结构
```
├── index.html              页面结构
├── style.css               液态玻璃视觉主题
├── script.js               播放引擎、音源适配、歌词、搜索、收藏、歌单与本地音乐
├── sw.js                   Service Worker（HTML/CSS/JS 网络优先，静态资源缓存优先）
├── manifest.webmanifest    PWA 清单
├── offline.html            离线提示页
├── version.json            版本检查（version / build / nativeBuild / apkUrl / notes）
├── feed_catalog.json       随听推荐预解析快照（由 Actions 定时刷新）
├── icons/                  PWA 图标
├── assets/                 内置原创纯音乐与封面
├── scripts/
│   ├── refresh-feed.mjs    生成 feed_catalog.json
│   └── sync-www.mjs        同步静态资源到 android 的 www/
├── worker/                 Cloudflare Worker（api.noirluxe.dpdns.org）：HTTPS 音频代理、汽水/网易云/酷狗/苹果接口、APK 下载
├── android/                Capacitor 安卓工程
└── .github/workflows/      refresh-feed.yml（每 4 小时刷新快照）、android-apk.yml（构建 APK 并发布 latest）
```

## 部署
纯静态站点，`index.html` 位于仓库根目录即可被 GitHub Pages 托管：

1. 上传全部文件到 `main` 分支（保持目录结构）
2. Settings → Pages → Source: Deploy from a branch → Branch: `main` → Folder: `/(root)`
3. 自定义域由根目录 `CNAME`（`noirluxe.dpdns.org`）指定

## 发版 / 更新约定
每次发布请同步修改：
- `script.js`：`CLIENT_VERSION`、`CLIENT_BUILD`
- `version.json`：`version`、`build`、`notes`
- `index.html`：`style.css?v=` 与 `script.js?v=` 的版本后缀
- `sw.js`：`CACHE` 版本号（如 `sonora-shell-v17`）

## 说明
搜索与歌词等在线能力依赖第三方公开接口，可用性取决于接口状态与网络环境；内置资源与已缓存的随听推荐不受影响。
第三方音源内容版权归其权利人所有，试听与许可信息以来源页面为准。