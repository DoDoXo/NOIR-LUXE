# NOIR LUXE — 黑金质感音乐播放器

> 黑色高级感（Black Luxury）在线音乐播放器 · 纯静态 · 手机与电脑自适应
>
> 正式访问地址：**https://DoDoXo.github.io/NOIR-LUXE/**

## 项目结构
```
├── index.html        页面结构与播放器界面
├── style.css         NOIR LUXE 黑色高级感视觉主题
├── script.js         播放引擎、搜索、歌词、收藏、歌单与本地音乐逻辑
├── assets/
│   ├── covers/       内置精选曲目封面（1024×1024 JPEG）
│   └── audio/        内置精选原创纯音乐（AAC / M4A）
└── README.md
```

## 功能
- **内置 NOIR 精选曲库**：4 首随项目部署的原创纯音乐 + 专属封面，打开即播、不依赖任何第三方接口
- 播放 / 暂停 / 上一首 / 下一首，进度条拖动定位，音量调节与静音
- 播放模式切换：列表循环 · 单曲循环 · 随机播放
- 多音源搜索（Apple 官方试听、Audius、Wikimedia Commons、Internet Archive、ccMixter 可选），逐首标注许可
- 歌词同步（LRCLIB），点封面切换歌词
- 收藏、自建歌单、最近播放（保存在本机浏览器 localStorage）
- 本地音频导入完整播放（保存在本机浏览器 IndexedDB，不上传）
- Media Session：锁屏 / 媒体控制中心可控制播放与切歌
- 键盘快捷键：空格 播放暂停 · ←/→ 快退快进 · ↑/↓ 音量 · N/P 切歌 · F 收藏 · L 歌词
- 桌面端侧边栏 + 移动端底部导航与悬浮迷你播放器，全面适配安全区域

## 部署
纯静态站点，`index.html` 位于仓库根目录即可被 GitHub Pages 直接托管：

1. 上传全部文件到仓库 `main` 分支（保持目录结构）
2. Settings → Pages → Source: Deploy from a branch → Branch: `main` → Folder: `/(root)` → Save
3. 访问 `https://DoDoXo.github.io/NOIR-LUXE/`

> 搜索、歌词等功能通过浏览器直连第三方公开接口，可用性取决于接口状态与网络环境；内置精选曲库不受影响。

## 许可
代码与内置原创音乐、封面随本仓库发布，供该项目使用。
第三方音源内容版权归其权利人所有，试听与许可信息以来源页面为准。
