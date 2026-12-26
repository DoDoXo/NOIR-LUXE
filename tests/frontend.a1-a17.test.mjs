import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const SCRIPT_SRC = fs.readFileSync(path.join(ROOT, 'script.js'), 'utf8');
const HTML_SRC = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const KOTLIN_SRC = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/com/dodoxo/noirluxe/MainActivity.kt'), 'utf8');
const GRADLE_SRC = fs.readFileSync(path.join(ROOT, 'android/app/build.gradle'), 'utf8');

function createDeferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function createFakeStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    _map: map
  };
}

function createFakeElement(id = '', tagName = 'DIV') {
  const classes = new Set();
  const listeners = new Map();
  const attrs = new Map();
  const el = {
    id,
    tagName,
    value: '',
    placeholder: '',
    textContent: '',
    innerHTML: '',
    href: '',
    disabled: false,
    dataset: {},
    style: {
      setProperty() {},
      removeProperty() {}
    },
    classList: {
      add(...cs) { cs.forEach(c => classes.add(c)); },
      remove(...cs) { cs.forEach(c => classes.delete(c)); },
      toggle(c, force) {
        if (force === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (force) classes.add(c); else classes.delete(c);
        return !!force;
      },
      contains(c) { return classes.has(c); }
    },
    setAttribute(k, v) { attrs.set(k, String(v)); },
    getAttribute(k) { return attrs.get(k) || null; },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    dispatchEvent(ev) {
      const list = listeners.get(ev.type || ev) || [];
      list.slice().forEach(fn => fn(typeof ev === 'string' ? { type: ev } : ev));
    },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    closest() { return null; },
    scrollTo() {},
    focus() {},
    blur() {},
    getContext() {
      return {
        clearRect() {},
        createLinearGradient() { return { addColorStop() {} }; },
        beginPath() {},
        roundRect() {},
        fill() {}
      };
    }
  };
  return el;
}

class FakeAudio {
  constructor() {
    this._listeners = new Map();
    this._src = '';
    this.paused = true;
    this.ended = false;
    this.muted = false;
    this.volume = 1;
    this.loop = false;
    this.playbackRate = 1;
    this.currentTime = 0;
    this.duration = NaN;
    this.readyState = 4;
    this.seeking = false;
    this.playCalls = [];
    this.pauseCalls = 0;
    this.loadCalls = 0;
    this.nextPlayFactory = null;
  }
  get src() { return this._src; }
  set src(v) { this._src = String(v || ''); }
  get currentSrc() { return this._src; }
  addEventListener(type, fn, opts) {
    if (!this._listeners.has(type)) this._listeners.set(type, []);
    this._listeners.get(type).push({ fn, once: !!(opts && opts.once) });
  }
  emit(type) {
    const list = this._listeners.get(type) || [];
    const remaining = [];
    for (const item of list.slice()) {
      if (!item.once) remaining.push(item);
      item.fn({ type, target: this });
    }
    this._listeners.set(type, remaining);
  }
  load() {
    this.loadCalls++;
  }
  pause() {
    this.pauseCalls++;
    this.paused = true;
    this.emit('pause');
  }
  play() {
    this.playCalls.push({ src: this._src, at: Date.now() });
    this.paused = false;
    if (typeof this.nextPlayFactory === 'function') {
      const factory = this.nextPlayFactory;
      this.nextPlayFactory = null;
      return factory(this);
    }
    return Promise.resolve();
  }
  removeAttribute(name) {
    if (name === 'src') this._src = '';
  }
}

function bootFrontendHarness(opts = {}) {
  const localStorage = createFakeStorage();
  const sessionStorage = createFakeStorage();
  if (opts.initialStore !== undefined) localStorage.setItem('noir-luxe-ios27-v5', opts.initialStore);

  const elements = new Map();
  const ensureEl = (id) => {
    if (!elements.has(id)) elements.set(id, createFakeElement(id));
    return elements.get(id);
  };
  // Pre-seed key DOM nodes interacted with by tests
  [
    'toast', 'lyrics-scroll-box', 'lyrics-type-badge', 'clear-search-btn',
    'qishui-cookie-input', 'save-qishui-cookie-btn', 'worker-proxy-input',
    'save-worker-btn', 'test-worker-btn', 'sources-config-grid', 'sources-auto-banner',
    'settings-version-label', 'update-current-ver', 'update-latest-ver',
    'update-worker-ver', 'update-notes', 'update-modal', 'search-form', 'search-input',
    'create-playlist-form', 'clear-history-btn', 'local-file-input', 'test-all-sources-btn',
    'reset-sources-btn', 'brand-home-btn', 'mobile-brand-btn', 'dock-open', 'close-player',
    'dock-play', 'main-play', 'dock-prev', 'prev-track', 'dock-next', 'next-track',
    'mode-button', 'player-seek', 'dock-progress-wrap', 'open-queue-top',
    'close-queue-drawer', 'queue-drawer-backdrop', 'close-playlist-modal', 'playlist-modal',
    'modal-playlist-options', 'modal-quick-create', 'open-shortcuts-btn',
    'close-shortcuts-modal', 'shortcuts-modal'
  ].forEach(ensureEl);

  const headAppends = [];
  const docElement = createFakeElement('html', 'HTML');
  if (opts.ios) docElement.classList.add('platform-ios');

  const mediaSession = {
    playbackState: 'none',
    metadata: null,
    handlers: {},
    positionState: null,
    setActionHandler(k, fn) { this.handlers[k] = fn; },
    setPositionState(st) { this.positionState = st; }
  };

  const fetchCalls = [];
  const customFetch = opts.fetch || (async (url, init) => {
    fetchCalls.push({ url: String(url), init });
    return new Response(JSON.stringify({}), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });

  const createdAudios = [];
  class TrackedFakeAudio extends FakeAudio {
    constructor() {
      super();
      createdAudios.push(this);
    }
  }

  const documentObj = {
    documentElement: docElement,
    visibilityState: 'visible',
    head: {
      appendChild(node) { headAppends.push(node); return node; }
    },
    createElement(tag) { return createFakeElement('', String(tag).toUpperCase()); },
    getElementById(id) { return ensureEl(id); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };

  const timers = new Set();
  const wrappedSetTimeout = (fn, ms, ...args) => {
    const id = setTimeout(() => { timers.delete(id); fn(...args); }, ms);
    timers.add(id);
    return id;
  };
  const wrappedClearTimeout = (id) => {
    timers.delete(id);
    clearTimeout(id);
  };

  const windowObj = {
    __SONORA_TEST_MODE__: true,
    innerWidth: 390,
    innerHeight: 844,
    location: new URL('https://noirluxe.dpdns.org/'),
    localStorage,
    sessionStorage,
    document: documentObj,
    navigator: {
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)',
      mediaSession,
      serviceWorker: opts.serviceWorker
    },
    caches: opts.caches,
    Audio: TrackedFakeAudio,
    Image: class { set src(_) {} },
    MediaMetadata: class { constructor(init) { Object.assign(this, init); } },
    URL,
    URLSearchParams,
    Blob,
    Headers,
    Request,
    Response,
    AbortController,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
    performance: { now: () => Date.now() },
    fetch: (url, init) => {
      fetchCalls.push({ url: String(url), init });
      return customFetch(url, init);
    },
    setTimeout: wrappedSetTimeout,
    clearTimeout: wrappedClearTimeout,
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    addEventListener() {},
    matchMedia: () => ({ matches: false })
  };
  windowObj.window = windowObj;
  windowObj.self = windowObj;
  windowObj.globalThis = windowObj;

  const ctx = vm.createContext(windowObj);
  vm.runInContext(SCRIPT_SRC, ctx, { filename: 'script.js' });

  return {
    api: windowObj.__SONORA_TEST_API__,
    window: windowObj,
    document: documentObj,
    elements,
    localStorage,
    sessionStorage,
    mediaSession,
    createdAudios,
    headAppends,
    fetchCalls,
    cleanup() {
      for (const id of timers) clearTimeout(id);
      timers.clear();
    }
  };
}

test('A1: _resolvePromise never persists and legacy {_resolvePromise:{}} does not crash', async () => {
  const h = bootFrontendHarness();
  try {
    const { api, localStorage } = h;
    const track = {
      id: 't-a1',
      title: '晴天',
      artist: '周杰伦',
      isRemote: true,
      candidates: [{ source: 'netease', sourceId: '1', title: '晴天', artist: '周杰伦', audioUrl: '' }],
      _resolvePromise: new Promise(() => {}),
      _failoverCount: 2,
      _customTransient: true
    };
    api.registerRemote(track);
    api.persistState();

    const persisted = JSON.parse(localStorage.getItem(api.STORE_KEY));
    assert.equal('_resolvePromise' in persisted.remote['t-a1'], false);
    assert.equal('_failoverCount' in persisted.remote['t-a1'], false);
    assert.equal('_customTransient' in persisted.remote['t-a1'], false);
    assert.equal(persisted.configSchema, api.CONFIG_SCHEMA);

    // Simulate legacy corrupted localStorage from v48 with _resolvePromise: {}
    localStorage.setItem(api.STORE_KEY, JSON.stringify({
      cacheSchema: 11,
      remote: {
        't-legacy': {
          id: 't-legacy',
          title: '夜曲',
          artist: '周杰伦',
          isRemote: true,
          _resolvePromise: {},
          candidates: [{ source: 'netease', sourceId: '2', title: '夜曲', artist: '周杰伦', audioUrl: '' }]
        }
      }
    }));
    api.loadPersisted();
    assert.equal(api.state.remote['t-legacy']._resolvePromise, undefined);

    // Also test defensive guard in resolveTrackMedia if _resolvePromise is manually corrupted to {}
    api.state.remote['t-legacy']._resolvePromise = {};
    api.setResolverOverride('netease', async (cand) => {
      cand.audioUrl = 'https://m801.music.126.net/full.mp3';
      cand.qualityTag = '320k MP3';
      return cand.audioUrl;
    });
    const url = await api.resolveTrackMedia(api.state.remote['t-legacy']);
    assert.equal(url, 'https://m801.music.126.net/full.mp3');
  } finally {
    h.cleanup();
  }
});

test('A2: Corrupt localStorage is backed up and custom HTTPS endpoints survive loadPersisted', () => {
  // Part 1: Corrupt JSON backup
  const h1 = bootFrontendHarness({ initialStore: '{broken-json:::' });
  try {
    h1.api.loadPersisted();
    assert.equal(h1.localStorage.getItem(h1.api.CORRUPT_BACKUP_KEY), '{broken-json:::');
    assert.equal(h1.api.state.quality, '320');
  } finally {
    h1.cleanup();
  }

  // Part 2: Custom valid HTTPS endpoint preserved; legacy apicx.asia migrated; non-HTTPS rejected
  const h2 = bootFrontendHarness({
    initialStore: JSON.stringify({
      cacheSchema: 11,
      configSchema: 11,
      workerUrl: 'https://custom-worker.example.com/',
      sources: {
        qq: { endpoint: 'https://custom-qq.example.com/v2', enabled: true },
        joox: { endpoint: 'https://apicx.asia/api/joox_music', token: 'old-token', enabled: true },
        netease: { endpoint: 'http://insecure.example.com/api', enabled: true },
        apple: { endpoint: 'javascript:alert(1)', enabled: false }
      }
    })
  });
  try {
    h2.api.loadPersisted();
    assert.equal(h2.api.state.workerUrl, 'https://custom-worker.example.com');
    assert.equal(h2.api.state.sources.qq.endpoint, 'https://custom-qq.example.com/v2');
    assert.equal(h2.api.state.sources.joox.endpoint, h2.api.DEFAULT_SOURCES.joox.endpoint);
    assert.equal('token' in h2.api.state.sources.joox, false);
    assert.equal(h2.api.state.sources.netease.endpoint, h2.api.DEFAULT_SOURCES.netease.endpoint);
    assert.equal(h2.api.state.sources.apple.endpoint, h2.api.DEFAULT_SOURCES.apple.endpoint);
    assert.equal(h2.api.state.sources.apple.enabled, false);
  } finally {
    h2.cleanup();
  }
});

test('A3: Prewarm writes only to prewarmCache without mutating live track or interrupting playback', async () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    const playingTrack = {
      id: 't-now', title: '晴天', artist: '周杰伦', isRemote: true,
      audioUrl: 'https://m801.music.126.net/now.mp3', source: 'netease',
      candidates: [{ source: 'netease', sourceId: '10', title: '晴天', artist: '周杰伦', audioUrl: 'https://m801.music.126.net/now.mp3' }]
    };
    const nextTrack = {
      id: 't-next', title: '夜曲', artist: '周杰伦', isRemote: true,
      audioUrl: '', source: 'netease',
      candidates: [{ source: 'netease', sourceId: '20', title: '夜曲', artist: '周杰伦', audioUrl: '' }]
    };
    api.registerRemote(playingTrack);
    api.registerRemote(nextTrack);
    api.state.currentTrackId = 't-now';
    api.state.isPlaying = true;
    api.state.dailyTracks = [playingTrack, nextTrack];

    api.setResolverOverride('netease', async (cand) => {
      cand.audioUrl = `https://m801.music.126.net/${cand.sourceId}.mp3`;
      cand.qualityTag = '320k MP3';
      return cand.audioUrl;
    });

    api.prewarmTracks([playingTrack, nextTrack], 2);
    await new Promise(r => setTimeout(r, 80));

    // Live objects must remain untouched by prewarm
    assert.equal(playingTrack.audioUrl, 'https://m801.music.126.net/now.mp3');
    assert.equal(nextTrack.audioUrl, '', 'Prewarm must not directly mutate nextTrack.audioUrl');
    const cached = api.getPrewarmEntry('t-next');
    assert.ok(cached, 'Next track must be stored in isolated prewarmCache');
    assert.equal(cached.audioUrl, 'https://m801.music.126.net/20.mp3');

    // Active playback flow consumes prewarmCache cleanly
    const consumed = api.consumePrewarmCache(nextTrack);
    assert.equal(consumed, true);
    assert.equal(nextTrack.audioUrl, 'https://m801.music.126.net/20.mp3');
    assert.equal(api.getPrewarmEntry('t-next'), null);
  } finally {
    h.cleanup();
  }
});

test('A4: forceResolve preserves checkToken cancellation and single-flight lock', async () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    let active = true;
    const d = createDeferred();
    let resolverCalls = 0;
    const track = {
      id: 't-force', title: '晴天', artist: '周杰伦', isRemote: true, audioUrl: '',
      candidates: [{ source: 'netease', sourceId: 'f1', title: '晴天', artist: '周杰伦', audioUrl: '' }]
    };
    api.setResolverOverride('netease', async () => {
      resolverCalls++;
      return d.promise;
    });
    const p1 = api.resolveTrackMedia(track, () => active, true);
    assert.ok(track._resolvePromise && typeof track._resolvePromise.then === 'function', 'forceResolve must set single-flight _resolvePromise');
    // Abort before resolving
    active = false;
    d.resolve('https://m801.music.126.net/stale.mp3');
    const res = await p1;
    assert.equal(res, '');
    assert.equal(track.audioUrl, '', 'Aborted forceResolve must not mutate track.audioUrl');
    assert.equal(track._resolvePromise, null, 'Lock must clear after settle');
    assert.equal(resolverCalls, 1);
  } finally {
    h.cleanup();
  }
});

test('A5 & A6: Late resolution from A after rapid switching A -> B -> C never hijacks audio.src or state', async () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    const dA = createDeferred();
    const dB = createDeferred();
    const dC = createDeferred();
    const mk = (id, sid) => ({
      id, title: `Song ${id}`, artist: '周杰伦', isRemote: true, audioUrl: '',
      candidates: [{ source: 'netease', sourceId: sid, title: `Song ${id}`, artist: '周杰伦', audioUrl: '' }]
    });
    const tA = api.registerRemote(mk('tA', 'A'));
    const tB = api.registerRemote(mk('tB', 'B'));
    const tC = api.registerRemote(mk('tC', 'C'));

    api.setResolverOverride('netease', async (cand) => {
      if (cand.sourceId === 'A') return dA.promise;
      if (cand.sourceId === 'B') return dB.promise;
      return dC.promise;
    });

    api.playTrack('tA');
    api.playTrack('tB');
    api.playTrack('tC');

    // C resolves first, then B and A resolve late out-of-order
    dC.resolve('https://m801.music.126.net/C.mp3');
    await new Promise(r => setTimeout(r, 20));
    dB.resolve('https://m801.music.126.net/B.mp3');
    dA.resolve('https://m801.music.126.net/A.mp3');
    await new Promise(r => setTimeout(r, 30));

    assert.equal(api.state.currentTrackId, 'tC');
    assert.equal(api.state._audioTrackId, 'tC');
    assert.equal(api.getActiveSrc(), 'https://m801.music.126.net/C.mp3');
    assert.equal(api.getActiveAudio().src, 'https://m801.music.126.net/C.mp3');
    assert.equal(h.mediaSession.metadata.title, 'Song tC');
  } finally {
    h.cleanup();
  }
});

test('A7: Stale failover from previous track/epoch cannot hijack newly switched track', () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    const tA = api.registerRemote({
      id: 'tA', title: 'A', artist: '周杰伦', isRemote: true,
      audioUrl: 'https://m801.music.126.net/A.mp3',
      candidates: [
        { source: 'netease', sourceId: 'A1', audioUrl: 'https://m801.music.126.net/A.mp3' },
        { source: 'qishui', sourceId: 'A2', audioUrl: 'https://v5.douyinvod.com/A2.m4a' }
      ]
    });
    const tB = api.registerRemote({
      id: 'tB', title: 'B', artist: '林俊杰', isRemote: true,
      audioUrl: 'https://m801.music.126.net/B.mp3',
      candidates: [{ source: 'netease', sourceId: 'B1', audioUrl: 'https://m801.music.126.net/B.mp3' }]
    });

    api.playTrack('tA');
    const epochA = api.state.playToken;
    api.playTrack('tB');

    const triggered = api.triggerSourceFailover(tA, '延迟错误', epochA);
    assert.equal(triggered, false);
    assert.equal(api.state.currentTrackId, 'tB');
    assert.equal(api.getActiveSrc(), 'https://m801.music.126.net/B.mp3');
  } finally {
    h.cleanup();
  }
});

test('A8: Short 30s preview loadedmetadata triggers upgrade, and switching away cancels late upgrade', async () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    const upgradeDef = createDeferred();
    const t1 = api.registerRemote({
      id: 't-prev', title: '晴天', artist: '周杰伦', isRemote: true, duration: 269, _expectedDuration: 269,
      source: 'netease',
      audioUrl: 'https://m801.music.126.net/preview30.mp3',
      candidates: [
        { source: 'netease', sourceId: 'p1', title: '晴天', artist: '周杰伦', audioUrl: 'https://m801.music.126.net/preview30.mp3' },
        { source: 'qishui', sourceId: 'q1', title: '晴天', artist: '周杰伦', audioUrl: '' }
      ]
    });
    const t2 = api.registerRemote({
      id: 't-other', title: '夜曲', artist: '周杰伦', isRemote: true, duration: 226,
      source: 'netease', audioUrl: 'https://m801.music.126.net/t2.mp3',
      candidates: [{ source: 'netease', sourceId: 'p2', title: '夜曲', artist: '周杰伦', audioUrl: 'https://m801.music.126.net/t2.mp3' }]
    });
    api.setResolverOverride('qishui', async () => upgradeDef.promise);
    api.setSearcherOverride('netease', async () => []);
    api.setSearcherOverride('qishui', async () => []);

    api.playTrack('t-prev');
    const el = api.getActiveAudio();
    el.duration = 30;
    el.emit('loadedmetadata');
    assert.equal(t1._upgradingShortPreview, true);

    // Switch to t2 before upgrade finishes
    api.playTrack('t-other');
    upgradeDef.resolve('https://v5.douyinvod.com/full-t1.m4a');
    await new Promise(r => setTimeout(r, 30));

    assert.equal(api.state.currentTrackId, 't-other');
    assert.equal(api.getActiveSrc(), 'https://m801.music.126.net/t2.mp3');
  } finally {
    h.cleanup();
  }
});

test('A9: Out-of-order async lyrics for old track never overwrite new track lyrics DOM', async () => {
  const dA = createDeferred();
  const h = bootFrontendHarness({
    fetch: async (url) => {
      if (String(url).includes('id=lyA')) {
        const txt = await dA.promise;
        return new Response(txt, { status: 200 });
      }
      if (String(url).includes('id=lyB')) {
        return new Response('[00:01.00]Track B Lyric Line', { status: 200 });
      }
      return new Response('', { status: 404 });
    }
  });
  try {
    const { api, elements } = h;
    const tA = api.registerRemote({
      id: 'lyA', title: 'Song A', artist: '周杰伦', isRemote: true,
      audioUrl: 'https://m801.music.126.net/A.mp3',
      candidates: [{ source: 'netease', sourceId: 'lyA', meta: { lyricId: 'lyA' } }]
    });
    const tB = api.registerRemote({
      id: 'lyB', title: 'Song B', artist: '林俊杰', isRemote: true,
      audioUrl: 'https://m801.music.126.net/B.mp3',
      candidates: [{ source: 'netease', sourceId: 'lyB', meta: { lyricId: 'lyB' } }]
    });

    api.state.currentTrackId = 'lyA';
    const epochA = ++api.state.playToken;
    const pA = api.fetchLyricsForTrack(tA, true, epochA);

    api.state.currentTrackId = 'lyB';
    const epochB = ++api.state.playToken;
    await api.fetchLyricsForTrack(tB, true, epochB);
    assert.ok(elements.get('lyrics-scroll-box').innerHTML.includes('Track B Lyric Line'));

    // Now track A's slow lyric resolves
    dA.resolve('[00:01.00]Track A Stale Lyric');
    await pA;
    assert.ok(elements.get('lyrics-scroll-box').innerHTML.includes('Track B Lyric Line'));
    assert.equal(elements.get('lyrics-scroll-box').innerHTML.includes('Track A Stale Lyric'), false);
  } finally {
    h.cleanup();
  }
});

test('A10 & A11: repairFrozenPlayback and tryResumeAfterInterrupt respect playEpoch ownership', async () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    const tA = api.registerRemote({
      id: 'tA', title: 'A', artist: '周杰伦', isRemote: true,
      audioUrl: 'https://m801.music.126.net/A.mp3',
      candidates: [{ source: 'netease', sourceId: 'A', audioUrl: 'https://m801.music.126.net/A.mp3' }]
    });
    const tB = api.registerRemote({
      id: 'tB', title: 'B', artist: '林俊杰', isRemote: true,
      audioUrl: 'https://m801.music.126.net/B.mp3',
      candidates: [{ source: 'netease', sourceId: 'B', audioUrl: 'https://m801.music.126.net/B.mp3' }]
    });

    // A10: repairFrozenPlayback starts on epochA, then switches to tB before 80ms fires
    api.playTrack('tA');
    const el = api.getActiveAudio();
    const epochA = api.state.playToken;
    api.repairFrozenPlayback(el, epochA);
    api.playTrack('tB');
    const playsBefore = el.playCalls.length;
    await new Promise(r => setTimeout(r, 120));
    assert.equal(api.state.currentTrackId, 'tB');
    assert.equal(el.playCalls.length, playsBefore, 'Stale frozen-repair timer must not invoke play() after track switch');

    // A11: tryResumeAfterInterrupt starts play() on tB which rejects AFTER switching to tA
    const rejectDef = createDeferred();
    el.nextPlayFactory = () => rejectDef.promise;
    api.state._shouldResumeAfterInterrupt = true;
    api.tryResumeAfterInterrupt('audio-session');
    api.playTrack('tA');
    rejectDef.reject(new Error('stale-interrupt-fail'));
    await new Promise(r => setTimeout(r, 20));
    assert.equal(api.state.currentTrackId, 'tA');
    assert.equal(api.state.isPlaying, true, 'Stale interrupt reject must not flip newly playing track to paused');
  } finally {
    h.cleanup();
  }
});

test('A12: MediaSession playbackState and audio.src stay synchronized across resolving -> playing', async () => {
  const h = bootFrontendHarness();
  try {
    const { api, mediaSession } = h;
    const d = createDeferred();
    api.registerRemote({
      id: 'tMS', title: '稻香', artist: '周杰伦', isRemote: true, audioUrl: '',
      candidates: [{ source: 'netease', sourceId: 'ms1', title: '稻香', artist: '周杰伦', audioUrl: '' }]
    });
    api.setResolverOverride('netease', async () => d.promise);

    api.playTrack('tMS');
    assert.equal(mediaSession.playbackState, 'paused', 'While resolving, MediaSession must be paused');
    assert.equal(mediaSession.metadata.title, '稻香');

    d.resolve('https://m801.music.126.net/ms1.mp3');
    await new Promise(r => setTimeout(r, 30));
    assert.equal(mediaSession.playbackState, 'playing');
    assert.equal(api.getActiveAudio().src, 'https://m801.music.126.net/ms1.mp3');
  } finally {
    h.cleanup();
  }
});

test('A13 & A14: Apple search uses Worker /apple-search without JSONP and searchSeq blocks stale results', async () => {
  const slowDef = createDeferred();
  const h = bootFrontendHarness({
    fetch: async (url) => {
      const u = String(url);
      if (u.includes('/apple-search')) {
        return new Response(JSON.stringify({
          results: [{ trackId: 101, trackName: '晴天', artistName: '周杰伦', previewUrl: 'https://audio-ssl.itunes.apple.com/p.m4a', trackTimeMillis: 30000 }]
        }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }
  });
  try {
    const { api, headAppends, fetchCalls } = h;
    assert.equal(SCRIPT_SRC.includes('itunesJsonp'), false, 'itunesJsonp must be completely removed');
    const rows = await api.searchApple('周杰伦', 5);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].preview, true);
    assert.equal(headAppends.length, 0, 'Must never inject <script> tags into document.head');
    assert.ok(fetchCalls.some(c => c.url.includes('/apple-search')), 'Must query Worker /apple-search');

    // A14: searchSeq prevents slow first search from overwriting faster second search
    for (const s of api.SOURCE_ORDER) {
      api.setSearcherOverride(s, async (q) => {
        if (s !== 'netease') return [];
        if (q === '旧搜索') return slowDef.promise;
        return [{ source: 'netease', sourceId: 'new1', title: '新歌曲', artist: '林俊杰', audioUrl: '' }];
      });
    }
    api.state.searchQuery = '旧搜索';
    const pOld = api.runSearch();
    api.state.searchQuery = '新搜索';
    await api.runSearch();
    assert.equal(api.state.searchResults[0].title, '新歌曲');

    slowDef.resolve([{ source: 'netease', sourceId: 'old1', title: '旧歌曲', artist: '周杰伦', audioUrl: '' }]);
    await pOld;
    assert.equal(api.state.searchResults[0].title, '新歌曲', 'Stale search must not overwrite newer searchResults');
  } finally {
    h.cleanup();
  }
});

test('A15: Unified preview criteria between isCandidatePreview and loadedmetadata', () => {
  const h = bootFrontendHarness();
  try {
    const { api } = h;
    assert.equal(api.isShortPreviewDuration(30, 240), true);
    assert.equal(api.isShortPreviewDuration(240, 240), false);
    assert.equal(api.isCandidatePreview({ source: 'netease', duration: 30, qualityTag: '320k' }, 'https://m801.music.126.net/a.mp3', { duration: 240 }), true);
    assert.equal(api.isCandidatePreview({ source: 'qq', duration: 240, qualityTag: '320k' }, 'https://ws.stream.qqmusic.qq.com/RS02xxx.m4a', { duration: 240 }), true);
    assert.equal(api.isCandidatePreview({ source: 'netease', duration: 240, qualityTag: '320k MP3' }, 'https://m801.music.126.net/full.mp3', { duration: 240 }), false);
    assert.deepEqual(Array.from(api.SOURCE_ORDER), ['qq', 'joox', 'qishui', 'netease', 'apple']);
  } finally {
    h.cleanup();
  }
});

test('A16: Qishui Cookie input is masked password field, never echoed, and excluded from sync export', () => {
  assert.match(HTML_SRC, /id="qishui-cookie-input"[^>]*type="password"[^>]*autocomplete="off"/);
  assert.equal(/headers\.Cookie\s*=/.test(SCRIPT_SRC), false, 'Browser-invalid headers.Cookie must not exist');

  const h = bootFrontendHarness();
  try {
    const { api, elements } = h;
    api.state.qishuiCookie = 'sessionid=SUPER_SECRET_COOKIE_VALUE';
    api.bindEvents();
    const inp = elements.get('qishui-cookie-input');
    assert.equal(inp.value, '', 'Saved Cookie must never be echoed back into the input value');
    assert.match(inp.placeholder, /已私密保存/);

    const payload = api.buildSyncPayload();
    const serialized = JSON.stringify(payload);
    assert.equal('qishuiCookie' in payload, false);
    assert.equal('workerUrl' in payload, false);
    assert.equal('sources' in payload, false);
    assert.equal(serialized.includes('SUPER_SECRET_COOKIE_VALUE'), false);
  } finally {
    h.cleanup();
  }
});

test('A17: Android MainActivity.kt and build.gradle security invariants hold', () => {
  assert.ok(KOTLIN_SRC.includes('MIXED_CONTENT_NEVER_ALLOW'), 'Must disallow mixed content');
  assert.ok(KOTLIN_SRC.includes('setAcceptThirdPartyCookies(wv, false)'), 'Must disable third-party cookies');
  assert.ok(KOTLIN_SRC.includes('isAllowedReloadUrl(targetUrl)'), 'clearWebViewCacheAndReload must validate allowlisted HTTPS hosts');
  assert.ok(KOTLIN_SRC.includes('isAllowedApkDownloadUrl(currentUrl)'), 'downloadFromUrl must validate every redirect hop');
  assert.ok(KOTLIN_SRC.includes('MessageDigest.getInstance("SHA-256")'), 'APK updater must support SHA-256 verification');
  assert.ok(KOTLIN_SRC.includes('Build.VERSION.SDK_INT >= Build.VERSION_CODES.M'), 'Legacy 4-arg onReceivedError must not run on API 23+');

  const buildTypesSection = GRADLE_SRC.slice(GRADLE_SRC.indexOf('buildTypes'));
  const releaseBlock = buildTypesSection.match(/release\s*\{[\s\S]*?\n\s{8}\}/)?.[0] || '';
  assert.ok(releaseBlock.includes('debuggable false'), 'Release buildType must explicitly set debuggable false');
  assert.equal(releaseBlock.includes('signingConfigs.debug'), false, 'Release buildType must NEVER use debug signingConfig');
  assert.ok(GRADLE_SRC.includes('enableV1Signing true') && GRADLE_SRC.includes('enableV2Signing true'));
});
