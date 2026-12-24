# 声匣 · SONORA（原 NOIR LUXE）

> 高定液态玻璃风格的在线无损音乐空间 · 纯静态 · 手机 / 桌面 / PWA / Android 自适应

正式访问地址：**https://noirluxe.dpdns.org/**（`https://DoDoXo.github.io/NOIR-LUXE/` 会 301 跳转至此）
安卓安装包：`https://api.noirluxe.dpdns.org/apk/latest.apk`

## 功能
- **Apple Music 风格界面与动效**：贴边纯黑侧栏 + 大标题头部；全屏播放页为 **居中方形封面 + 随进度逐字高亮的大字歌词 + 精简底部进度/控制 + 右侧喜欢按钮**（首页点封面、歌单点歌、搜索点歌都进入同一播放页）；「更多」底部操作面板含 全屏歌词 / 加歌单 / 列表循环 / 倍速 / 下载 / 分享 / 音质；封套呼吸与暂停缩放、播放键弹跳、分段控件滑动透镜、列表播放中均衡器跳动
- **随听推荐（汽水音乐同款）**：全屏上下滑沉浸式推荐流，**默认 / 熟悉 / 新鲜** 三档 tab —— 默认接汽水实时推荐流（`/radio/tracks` 两桶轮换 + 热词搜索补歌，滑到底自动拉新、跨批去重不重复），并每 4 首穿插 1 首带动态画面的 **MV 视频卡片**（内置 `mv/` 静音循环动态封面视频库）；熟悉按你的喜爱/歌单/最近播放轮播；新鲜只推没听过的新歌（排除曲库与已推）。卡片右侧 喜欢 / 不想听 / ⋯更多；汽水接口不可用时自动退回 `feed_catalog.json` 快照（GitHub Actions 定时刷新）
- **多平台聚合搜索**：QQ 音乐、JOOX、汽水音乐、网易云、Apple 试听；同名去重合并为 1 条，播放时自动优选完整版并无缝换源
- **音质档位**：Hi-Res 母带 · 无损 FLAC · 极高 320k · 标准 128k，以及原声均衡 / 暖黑胶 / 空间爵士 / 深夜低音 4 档 EQ
- **同步歌词**：汽水 → 网易云（Meting / Worker）→ QQ → JOOX → LRCLIB 瀑布流匹配，点击任意歌词行跳转
- **我的音乐**：喜爱、歌单（点击卡片进入**全屏展开详情页**：马赛克封面、播放全部/随机播放/切模式，**歌单名点击或 ✎ 即可改名**；支持导入网易云 / QQ / 汽水歌单）、最近播放、本地无损音频导入（IndexedDB）
- **PWA + 安卓端**：`sw.js` 离线壳、`manifest.webmanifest` 安装、`android/` 纯 Kotlin 原生 WebView 壳（无 Capacitor；启动闪屏、离线兜底页、系统返回手势、应用内 APK 自更新、版本检查）；iOS 支持添加到主屏引导与 10 张深色启动图、打断后自动续播、触控细节优化、播放进度持久化；设置内「跨端同步」可生成/导入同步码，零后端同步喜爱、歌单、最近播放与播放进度
- **其他**：全局快捷键、深浅色与主题色、Media Session 锁屏控制、音频播放 6.5s 卡顿看门狗 + 自动换源

## 目录结构
```
├── index.html              页面结构
├── style.css               液态玻璃视觉主题
├── script.js               播放引擎、音源适配、歌词、搜索、收藏、歌单与本地音乐
├── sw.js                   Service Worker（HTML/CSS/JS 网络优先，静态资源缓存优先；含 Web Push 接收处理器）
├── manifest.webmanifest    PWA 清单
├── offline.html            离线提示页
├── version.json            版本检查（version / build / nativeBuild / apkUrl / notes）
├── feed_catalog.json       随听推荐预解析快照（由 Actions 定时刷新，接口不可用时兜底）
├── mv_catalog.json         默认流「MV 视频」卡片清单（标题/歌手/视频路径）
├── mv/                     内置动态封面视频（静音循环 mp4，8 首）
├── icons/                  PWA 图标
├── assets/                 内置原创纯音乐与封面
├── scripts/
│   ├── refresh-feed.mjs    生成 feed_catalog.json
│   └── sync-www.mjs        旧版 Capacitor 时代的资源同步脚本（已不再被原生壳使用）
├── worker/                 Cloudflare Worker（api.noirluxe.dpdns.org）：HTTPS 音频代理、汽水/网易云/酷狗/苹果接口、APK 下载
├── android/                原生 Kotlin WebView 安卓壳（Gradle 工程，无第三方壳框架）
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