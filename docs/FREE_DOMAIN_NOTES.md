# NOIR LUXE 免费域名与防封备用方案笔记

## 1. 当前在用主域名（DigitalPlat + Cloudflare）
- **主域名（播放器前端）**：`https://noirluxe.dpdns.org`（注册于 2026-12-23，GitHub Pages 自定义域 + Cloudflare DNS）
- **API 绑定地址**：`https://api.noirluxe.dpdns.org` → Cloudflare Worker `noir-luxe-api`（同时提供 `/apk/latest.apk` 安卓应用内更新下载）
- **Cloudflare NS**：
  - `amber.ns.cloudflare.com`
  - `cody.ns.cloudflare.com`
- **续期提醒**：`dpdns.org` 需在到期前 180 天内登录 DigitalPlat 后台免费点击 `Renew` 续期（大约 2027-06-21 起可点续期，2027-12-23 到期）。

---

## 2. 备用免费域名教程存档（JavaPub 视频：2027 永久免费域名申请教程）
- **来源参考**：抖音 @JavaPub《2027 永久免费域名申请教程》（`https://v.douyin.com/ng8sKYsc7I8/`）
- **备用平台**：**DNSHE**（`https://www.dnshe.com/`）
- **额度与规则**：
  - 新用户基础 **3 个**免费域名额度（好友助力额外 +2 个，共 5 个）；
  - 可用免费后缀如 `*.cc.cd` 等（无绑定信用卡费用、无广告、支持修改 NS）；
  - 默认有效期 1 年，满 180 天后可免费无限次手动续期（亦支持好友助力解锁永久续期升级）。
- **遭遇 `dpdns.org` 被墙或失效时的应急切换步骤**：
  1. 前往 `https://www.dnshe.com/` 用邮箱注册并申请一个简短前缀的 `*.cc.cd` 免费域名；
  2. 在 Cloudflare 添加该新域名（Free 免费套餐），获取分配的两个 `*.ns.cloudflare.com` 地址；
  3. 回到 DNSHE 后台把 DNS/NS 服务器替换为 Cloudflare 分配的两个 NS，等待 Cloudflare 变为 Active；
  4. 在 Cloudflare Worker `noir-luxe-api` 添加新自定义域（例如 `api.<新域名>`），并更新项目 `script.js` 的 `DEFAULT_WORKER_URL` 推送部署即可（iOS 与 Android 端热更新秒级切换）。
