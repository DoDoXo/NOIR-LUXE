/* 声匣 · SONORA PWA Service Worker：HTML/CSS/JS 网络优先自动热更，图标/曲库静态资源缓存优先 */
const CACHE = 'sonora-shell-v38';
const SHELL = [
  './',
  './index.html',
  './offline.html',
  './style.css',
  './script.js',
  './manifest.webmanifest',
  './mv_catalog.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(c => c.addAll(SHELL).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && !k.startsWith('sonora-img-')).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 跨域封面/头像：运行时图片缓存（最多 160 张，命中直接秒开；opaque 响应同样可缓存）
  if (req.destination === 'image') {
    event.respondWith((async () => {
      const cache = await caches.open('sonora-img-v1');
      const hit = await cache.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      try {
        if (res && (res.ok || res.type === 'opaque')) {
          cache.put(req, res.clone()).catch(() => {});
          cache.keys().then(keys => { if (keys.length > 160) keys.slice(0, keys.length - 160).forEach(k => cache.delete(k)); }).catch(() => {});
        }
      } catch (_) {}
      return res;
    })().catch(() => fetch(req)));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // 动态封面视频直接走网络（带 Range 的 206 分段响应不写入缓存，避免缓存到截断文件）
  if (/\/mv\//.test(url.pathname)) return;

  if (/\/(?:version|feed_catalog)\.json$/i.test(url.pathname)) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  const isCodeOrDoc = req.mode === 'navigate' || /\.(html|css|js|webmanifest)$/i.test(url.pathname) || url.pathname.endsWith('/');

  if (isCodeOrDoc) {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(res => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then(hit => {
      if (hit) return hit;
      return fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});

// Web Push：接收通知与点击聚焦（当前推送服务端未部署，先把客户端接收链路就位）
self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { title: '声匣 · SONORA', body: event.data ? event.data.text() : '' }; }
  const title = data.title || '声匣 · SONORA';
  const options = {
    body: data.body || '有新内容更新了',
    icon: './icons/icon-192.png',
    badge: './icons/icon-192.png',
    data: { url: data.url || './' },
    tag: data.tag || 'sonora-update',
    renotify: true
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) {
      if ('focus' in c) { try { await c.focus(); return; } catch (_) {} }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
