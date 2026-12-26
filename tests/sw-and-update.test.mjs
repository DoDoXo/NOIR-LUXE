import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const SW_SRC = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const SCRIPT_SRC = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');

function createMockCacheStorage() {
  const stores = new Map();
  const makeCache = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    const keyStr = (req) => (typeof req === 'string' ? req : req.url);
    return {
      async match(req, opts = {}) {
        const k = keyStr(req);
        if (map.has(k)) return map.get(k).clone ? map.get(k).clone() : map.get(k);
        if (opts.ignoreSearch) {
          const clean = k.split('?')[0];
          for (const [ek, ev] of map.entries()) {
            if (ek.split('?')[0] === clean) return ev.clone ? ev.clone() : ev;
          }
        }
        return undefined;
      },
      async put(req, res) {
        const k = keyStr(req);
        if (map.has(k)) map.delete(k);
        map.set(k, res);
      },
      async delete(req) {
        return map.delete(keyStr(req));
      },
      async keys() {
        return Array.from(map.keys()).map(u => ({ url: u }));
      }
    };
  };
  return {
    stores,
    async open(name) { return makeCache(name); },
    async keys() { return Array.from(stores.keys()); },
    async delete(name) { return stores.delete(name); },
    async match(req, opts = {}) {
      for (const name of stores.keys()) {
        const hit = await makeCache(name).match(req, opts);
        if (hit) return hit;
      }
      return undefined;
    }
  };
}

function makeFakeResponse({ status = 200, type = 'basic', body = 'ok', headers = {} } = {}) {
  const ok = status >= 200 && status < 300;
  const h = new Headers(headers);
  const obj = {
    status,
    ok,
    type,
    headers: h,
    body: { async cancel() {} },
    async text() { return body; },
    async json() { return JSON.parse(body); },
    clone() { return makeFakeResponse({ status, type, body, headers }); }
  };
  return obj;
}

function loadServiceWorker(fetchImpl) {
  const caches = createMockCacheStorage();
  const listeners = new Map();
  let skipWaitingCalled = false;
  let clientsClaimed = false;

  const swGlobal = {
    location: new URL('https://noirluxe.dpdns.org/sw.js'),
    caches,
    URL,
    Headers,
    Request: class FakeReq {
      constructor(input, init = {}) {
        const u = typeof input === 'string' ? new URL(input, 'https://noirluxe.dpdns.org/').toString() : input.url;
        this.url = u;
        this.method = init.method || 'GET';
        this.destination = init.destination || '';
        this.mode = init.mode || 'cors';
        this.cache = init.cache || 'default';
      }
    },
    Response,
    fetch: fetchImpl,
    skipWaiting() { skipWaitingCalled = true; return Promise.resolve(); },
    clients: {
      claim() { clientsClaimed = true; return Promise.resolve(); },
      async matchAll() { return []; }
    },
    registration: { showNotification: async () => {} },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    }
  };
  swGlobal.self = swGlobal;

  vm.runInNewContext(SW_SRC, swGlobal, { filename: 'sw.js' });

  const dispatch = async (type, event = {}) => {
    const waiters = [];
    event.waitUntil = (p) => waiters.push(Promise.resolve(p));
    let responsePromise = null;
    event.respondWith = (p) => { responsePromise = Promise.resolve(p); };
    for (const fn of (listeners.get(type) || [])) fn(event);
    await Promise.all(waiters);
    return responsePromise ? await responsePromise : undefined;
  };

  return {
    caches,
    swGlobal,
    dispatch,
    wasSkipWaitingCalled: () => skipWaitingCalled,
    wasClientsClaimed: () => clientsClaimed
  };
}

test('SW install caches normalized shell & activate prunes legacy caches including sonora-img-v1', async () => {
  const sw = loadServiceWorker(async (req) => {
    const u = typeof req === 'string' ? req : req.url;
    return makeFakeResponse({ status: 200, body: `asset:${u}` });
  });

  // Seed legacy caches before activate
  sw.caches.stores.set('sonora-shell-v51', new Map([['https://noirluxe.dpdns.org/old.js', makeFakeResponse()]]));
  sw.caches.stores.set('sonora-img-v1', new Map([['https://cdn.example/opaque.jpg', makeFakeResponse({ type: 'opaque', status: 0 })]]));

  await sw.dispatch('install');
  assert.equal(sw.wasSkipWaitingCalled(), true);
  assert.ok(sw.caches.stores.get('sonora-shell-v52').has('https://noirluxe.dpdns.org/offline.html'));

  await sw.dispatch('activate');
  assert.equal(sw.wasClientsClaimed(), true);
  assert.equal(sw.caches.stores.has('sonora-shell-v51'), false);
  assert.equal(sw.caches.stores.has('sonora-img-v1'), false, 'Legacy opaque image cache must be deleted on activate');
  assert.equal(sw.caches.stores.has('sonora-shell-v52'), true);
});

test('SW never caches opaque images and caps CORS image cache at 60 LRU entries', async () => {
  const sw = loadServiceWorker(async (req) => {
    const u = typeof req === 'string' ? req : req.url;
    if (u.includes('opaque')) {
      return makeFakeResponse({ status: 0, type: 'opaque', body: '' });
    }
    return makeFakeResponse({ status: 200, type: 'cors', body: `img:${u}` });
  });

  // Opaque image must pass through without entering sonora-img-v2
  const opRes = await sw.dispatch('fetch', {
    request: new sw.swGlobal.Request('https://img.example.com/opaque-1.jpg', { destination: 'image' })
  });
  assert.equal(opRes.type, 'opaque');
  assert.equal(sw.caches.stores.get('sonora-img-v2').size, 0, 'Opaque response must NEVER be cached');

  // Insert 75 valid CORS images -> LRU cap keeps at most 60
  for (let i = 1; i <= 75; i++) {
    const res = await sw.dispatch('fetch', {
      request: new sw.swGlobal.Request(`https://img.example.com/cover-${i}.jpg`, { destination: 'image' })
    });
    assert.equal(res.status, 200);
  }
  const imgStore = sw.caches.stores.get('sonora-img-v2');
  assert.equal(imgStore.size, 60, 'Image cache must enforce 60-entry LRU limit');
  assert.equal(imgStore.has('https://img.example.com/cover-1.jpg'), false, 'Oldest image should be evicted');
  assert.equal(imgStore.has('https://img.example.com/cover-75.jpg'), true, 'Newest image should be retained');
});

test('SW normalizes ?v= query strings for static shell and serves offline.html fallback when offline', async () => {
  let offline = false;
  const sw = loadServiceWorker(async (req) => {
    if (offline) throw new Error('Network offline');
    const u = typeof req === 'string' ? req : req.url;
    return makeFakeResponse({ status: 200, body: `body:${u}` });
  });

  await sw.dispatch('install');

  // Request script.js with two different ?v= query parameters
  await sw.dispatch('fetch', { request: new sw.swGlobal.Request('https://noirluxe.dpdns.org/script.js?v=1') });
  await sw.dispatch('fetch', { request: new sw.swGlobal.Request('https://noirluxe.dpdns.org/script.js?v=2') });
  const shellKeys = Array.from(sw.caches.stores.get('sonora-shell-v52').keys()).filter(k => k.includes('script.js'));
  assert.deepEqual(shellKeys, ['https://noirluxe.dpdns.org/script.js'], 'Must normalize ?v= to single cache key');

  // Remove index.html & root to verify offline.html fallback on navigate
  sw.caches.stores.get('sonora-shell-v52').delete('https://noirluxe.dpdns.org/');
  sw.caches.stores.get('sonora-shell-v52').delete('https://noirluxe.dpdns.org/index.html');
  offline = true;
  const navRes = await sw.dispatch('fetch', {
    request: new sw.swGlobal.Request('https://noirluxe.dpdns.org/some-deep-path', { mode: 'navigate' })
  });
  assert.equal(navRes.status, 200);
  assert.ok((await navRes.text()).includes('offline.html'));
});

test('checkAppUpdate does not falsely report updates when offline and applyAppUpdate preserves offline.html', async () => {
  const caches = createMockCacheStorage();
  const shellCache = await caches.open('sonora-shell-v52');
  await shellCache.put('https://noirluxe.dpdns.org/offline.html', makeFakeResponse({ status: 200, body: 'OFFLINE_PAGE' }));

  let mode = 'offline';
  let replacedUrl = '';
  const elements = new Map();
  ['toast', 'settings-version-label', 'update-current-ver', 'update-latest-ver', 'update-worker-ver', 'update-notes', 'update-modal'].forEach(id => {
    elements.set(id, {
      id, textContent: '', innerHTML: '',
      classList: { add() {}, remove() {}, toggle() {}, contains() { return true; } }
    });
  });

  const win = {
    __SONORA_TEST_MODE__: true,
    innerWidth: 390,
    location: {
      href: 'https://noirluxe.dpdns.org/',
      protocol: 'https:',
      replace(u) { replacedUrl = u; }
    },
    localStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    sessionStorage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    document: {
      documentElement: { classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } },
      getElementById(id) { return elements.get(id) || null; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      addEventListener() {}
    },
    navigator: {
      userAgent: 'Mozilla/5.0',
      serviceWorker: {
        async getRegistration() {
          return { waiting: { postMessage() {} }, async update() {} };
        }
      }
    },
    caches,
    URL,
    URLSearchParams,
    Headers,
    AbortController,
    performance: { now: () => Date.now() },
    fetch: async (url) => {
      if (mode === 'offline') throw new Error('ECONNREFUSED');
      const u = String(url);
      if (u.includes('version.json')) {
        return makeFakeResponse({ status: 200, body: JSON.stringify({ version: '2026.12.26.99', build: 2026122699, nativeBuild: 9 }) });
      }
      if (u.includes('/health')) {
        return makeFakeResponse({ status: 200, body: JSON.stringify({ ok: true, workerVersion: '2026.12.26.9' }) });
      }
      return makeFakeResponse({ status: 200, body: `ok:${u}` });
    },
    setTimeout,
    clearTimeout,
    addEventListener() {}
  };
  win.window = win;
  win.self = win;

  vm.runInNewContext(SCRIPT_SRC, win, { filename: 'script.js' });
  const api = win.__SONORA_TEST_API__;

  // 1. Offline update check must NOT falsely report hasUpdate=true even though SW has a waiting worker
  await api.checkAppUpdate(true);
  assert.equal(api.state.updateInfo.hasUpdate, false);
  assert.equal(api.state.updateInfo.checkFailed, true);
  assert.match(elements.get('update-latest-ver').textContent, /检测失败/);

  // 2. applyAppUpdate while offline must abort without wiping caches
  const appliedOffline = await api.applyAppUpdate();
  assert.equal(appliedOffline, false);
  assert.ok(caches.stores.get('sonora-shell-v52').has('https://noirluxe.dpdns.org/offline.html'));
  assert.equal(replacedUrl, '');

  // 3. Online checkAppUpdate detects web update + workerVersion, and applyAppUpdate preserves offline.html
  mode = 'online';
  await api.checkAppUpdate(false);
  assert.equal(api.state.updateInfo.hasUpdate, true);
  assert.equal(api.state.updateInfo.checkFailed, false);
  assert.equal(api.state.updateInfo.workerVersion, '2026.12.26.9');

  const appliedOnline = await api.applyAppUpdate();
  assert.equal(appliedOnline, true);
  assert.ok(replacedUrl.includes('v=2026122699'));
  assert.ok(caches.stores.get('sonora-shell-v52').has('https://noirluxe.dpdns.org/offline.html'), 'offline.html must remain cached after update');
});
