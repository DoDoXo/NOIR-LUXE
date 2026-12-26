/* 声匣 · SONORA PWA Service Worker：防 opaque 配额爆炸、去 query 规范化静态壳缓存、离线兜底与版本联动 */
const CACHE = 'sonora-shell-v52';
const IMG_CACHE = 'sonora-img-v2';
const IMG_MAX_ENTRIES = 60;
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

function normalizeCacheKey(rawUrl) {
  try {
    const u = new URL(rawUrl, self.location.href);
    u.search = '';
    u.hash = '';
    return u.toString();
  } catch (_) {
    return String(rawUrl || '');
  }
}

function isCacheableResponse(res) {
  return !!(res && res.ok && res.type !== 'opaque' && res.status >= 200 && res.status < 300);
}

async function trimLruCache(cache, maxEntries) {
  try {
    const keys = await cache.keys();
    if (keys.length > maxEntries) {
      const excess = keys.slice(0, keys.length - maxEntries);
      await Promise.all(excess.map(k => cache.delete(k)));
    }
  } catch (_) {}
}

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(async cache => {
        await Promise.allSettled(SHELL.map(async asset => {
          try {
            const req = new Request(asset, { cache: 'no-store' });
            const res = await fetch(req);
            if (isCacheableResponse(res)) {
              await cache.put(normalizeCacheKey(req.url), res.clone());
            }
          } catch (_) {}
        }));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k))))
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

  // 图片缓存：严禁缓存 opaque 响应（防止跨域 opaque 虚占存储配额爆炸），仅缓存 CORS/同源 2xx 响应，LRU 上限 60 条
  if (req.destination === 'image') {
    event.respondWith((async () => {
      const cache = await caches.open(IMG_CACHE);
      const hit = await cache.match(req);
      if (hit) {
        // LRU touch: 移至队尾
        cache.delete(req).then(() => cache.put(req, hit.clone())).catch(() => {});
        return hit;
      }
      const res = await fetch(req);
      if (isCacheableResponse(res)) {
        try {
          await cache.put(req, res.clone());
          await trimLruCache(cache, IMG_MAX_ENTRIES);
        } catch (_) {}
      }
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

  const normalizedKey = normalizeCacheKey(req.url);
  const isCodeOrDoc = req.mode === 'navigate' || /\.(html|css|js|webmanifest)$/i.test(url.pathname) || url.pathname.endsWith('/');

  if (isCodeOrDoc) {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (isCacheableResponse(res)) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(normalizedKey, copy)).catch(() => {});
        }
        return res;
      } catch (_) {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(normalizedKey) || await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') {
          const idx = await cache.match(normalizeCacheKey('./index.html'));
          if (idx) return idx;
          const off = await cache.match(normalizeCacheKey('./offline.html'));
          if (off) return off;
        }
        throw new Error('OFFLINE_MISS');
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(normalizedKey) || await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    const res = await fetch(req);
    if (isCacheableResponse(res)) {
      const copy = res.clone();
      cache.put(normalizedKey, copy).catch(() => {});
    }
    return res;
  })());
});

// Web Push：接收通知与点击聚焦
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
