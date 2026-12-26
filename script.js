(function () {
  'use strict';

  const STORE_KEY = 'noir-luxe-ios27-v5';
  const CORRUPT_BACKUP_KEY = 'noir-luxe-corrupt-backup';
  const CACHE_SCHEMA = 11;
  const CONFIG_SCHEMA = 12;
  const CLIENT_VERSION = '2026.12.26.49';
  const CLIENT_BUILD = 2026122649;
  const PROMPTED_UPDATE_KEY = 'noir-last-prompted-update';
  const PLAYBACK_KEY = 'sonora_playback_v1';
  const IOS_INSTALL_KEY = 'sonora_ios_install_tip_v1';
  const SYNC_PREFIX_PLAIN = 'SONORA1:';
  const SYNC_PREFIX_GZIP = 'SONORA2:';
  const VERSION_CHECK_URL = 'https://noirluxe.dpdns.org/version.json';
  const FEED_CATALOG_URL = './feed_catalog.json';
  const DEFAULT_APK_URL = 'https://api.noirluxe.dpdns.org/apk/latest.apk';
  // Streamlined 5 reliable sources (removed dead Kuwo 410 & dead Kugou empty URL)
  // Order optimized for Mainland China iOS + Android instant playback without VPN:
  const SOURCE_ORDER = ['qq', 'joox', 'qishui', 'netease', 'apple'];
  const SOURCE_LABELS = {
    qq: 'QQ 音乐',
    joox: 'JOOX',
    qishui: '汽水音乐',
    netease: '网易云',
    apple: 'Apple 试听',
    noir: '声匣原声',
    local: '本地无损'
  };
  const BAD_SOURCE_TEXT = /登录状态|重新登录|登录已过期|登录已失效|请先登录|请登录|扫码登录|授权登录|未授权|授权已过期|授权失败|账号异常|账号已过期|账号已失效/;
  const isBadSourceText = s => !!s && BAD_SOURCE_TEXT.test(String(s));

  // iOS 17+：声明为 playback 音频会话 → 静音拨片不再掐断音乐、走媒体音量、锁屏/蓝牙路由正确
  function setPlaybackAudioSessionType(type) {
    try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (_) {}
  }
  setPlaybackAudioSessionType('playback');

  // =========================================================================
  // 1. SIX INTEGRATED SOURCES (Including GitHub guowenye/qishui-api)
  // =========================================================================
  const DEFAULT_WORKER_URL = 'https://api.noirluxe.dpdns.org';
  const DEFAULT_SOURCES = {
    qq: {
      id: 'qq',
      name: 'QQ 音乐',
      badge: 'Q',
      badgeClass: 'src-qq',
      desc: '国内直连 HTTPS 320k/128k 完整版 + 800px 封面 + 同步歌词',
      endpoint: 'https://api.vkeys.cn/v2/music/tencent',
      enabled: true
    },
    joox: {
      id: 'joox',
      name: 'JOOX',
      badge: 'J',
      badgeClass: 'src-joox',
      desc: '320k MP3 完整版（经云端 Worker 安全代理，国内免梯直播）',
      endpoint: DEFAULT_WORKER_URL,
      enabled: true
    },
    qishui: {
      id: 'qishui',
      name: '汽水音乐',
      badge: '汽',
      badgeClass: 'src-qishui',
      desc: '免 Cookie 开放平台搜歌 + 汽水歌单直导 + 同步歌词',
      endpoint: DEFAULT_WORKER_URL,
      enabled: true
    },
    netease: {
      id: 'netease',
      name: '网易云音乐',
      badge: '云',
      badgeClass: 'src-netease',
      desc: 'vkeys / 官方直连 / 同步歌词（自动过滤 30s VIP 试听）',
      endpoint: 'https://api.vkeys.cn/v2/music/netease',
      enabled: true
    },
    apple: {
      id: 'apple',
      name: 'Apple Music',
      badge: '',
      badgeClass: 'src-apple',
      desc: 'iTunes 官方试听（仅作最终兜底）',
      endpoint: 'https://itunes.apple.com/search',
      enabled: true
    }
  };

  const QUALITY_LABELS = {
    hires: 'Hi-Res 母带',
    flac: '无损 FLAC',
    '320': '极高 320k',
    '128': '标准 128k'
  };
  // Prioritize universally playable MP3 320 / AAC on mobile & iOS (raw .flac fails in iOS Safari <audio>!)
  const JOOX_PRIORITY_BY_QUALITY = {
    hires: ['MP3 320', '无损FLAC', 'AAC 192', 'MP3 128', 'AAC 96'],
    flac: ['MP3 320', 'AAC 192', 'MP3 128', '无损FLAC', 'AAC 96'],
    '320': ['MP3 320', 'AAC 192', 'MP3 128', 'AAC 96'],
    '128': ['MP3 128', 'AAC 192', 'AAC 96', 'AAC 48']
  };
  const JOOX_IOS_PRIORITY = ['MP3 320', 'AAC 192', 'MP3 128', 'AAC 96', 'AAC 48'];

  // =========================================================================
  // 2. DAILY RECOMMENDATIONS POOL (Date-seeded + Refreshable)
  // =========================================================================
  const DAILY_POOL = [
    { title: '晴天', artist: '周杰伦', tag: '华语经典' },
    { title: '富士山下', artist: '陈奕迅', tag: '粤语深情' },
    { title: '修炼爱情', artist: '林俊杰', tag: '流行金曲' },
    { title: '光年之外', artist: '邓紫棋', tag: '燃情现场' },
    { title: '爱我还是他', artist: '陶喆', tag: 'R&B 灵魂' },
    { title: '特别的人', artist: '方大同', tag: '温暖治愈' },
    { title: '披星戴月的想你', artist: '告五人', tag: '独立乐队' },
    { title: '消愁', artist: '毛不易', tag: '深夜民谣' },
    { title: '红豆', artist: '王菲', tag: '清冷绝唱' },
    { title: '遇见', artist: '孙燕姿', tag: '青春记忆' },
    { title: '突然好想你', artist: '五月天', tag: '乐团经典' },
    { title: '演员', artist: '薛之谦', tag: '都市情歌' },
    { title: '年少有为', artist: '李荣浩', tag: '质感男声' },
    { title: '红色高跟鞋', artist: '蔡健雅', tag: '微醺爵士' },
    { title: '春秋', artist: '张敬轩', tag: '粤语质感' },
    { title: '大鱼', artist: '周深', tag: '空灵天籁' },
    { title: '七里香', artist: '周杰伦', tag: '夏日限定' },
    { title: '孤勇者', artist: '陈奕迅', tag: '热歌必听' },
    { title: '江南', artist: '林俊杰', tag: '复古国风' },
    { title: '泡沫', artist: '邓紫棋', tag: '高音震撼' },
    { title: 'Cruel Summer', artist: 'Taylor Swift', tag: '欧美流行' },
    { title: 'Blinding Lights', artist: 'The Weeknd', tag: '合成器浪潮' },
    { title: '夜曲', artist: '周杰伦', tag: '深夜氛围' },
    { title: '唯一', artist: '告五人', tag: '浪漫巡航' }
  ];

  // =========================================================================
  // 3. STATE & PERSISTENCE
  // =========================================================================
  const REMOVED_ORIGINAL_IDS = new Set(['noir-1', 'noir-2', 'noir-3', 'noir-4']);
  const state = {
    view: 'home',
    feedMode: 'default',
    feedIndex: 0,
    feedSeen: [],
    freshSeen: [],
    dislikedKeys: [],
    feedLoading: false,
    feedMoreLoading: false,
    playbackRate: 1,
    libTab: 'playlists',
    theme: 'apple',
    appearance: 'dark',
    quality: '320',
    eqPreset: 'flat',
    playMode: 'list',
    playContext: 'daily', // 'daily' 随听上下文 | 'playlist' 歌单 | 'queue' 其它队列
    volume: 0.8,
    muted: false,
    workerUrl: DEFAULT_WORKER_URL,
    qishuiCookie: '',
    currentTrackId: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    useWebAudio: false,
    playerOverlayOpen: false,
    playerSubView: 'cover',
    queueDrawerOpen: false,
    modalTrackId: null,
    activePlaylistId: null,
    queue: [],
    favorites: [],
    playlists: [],
    history: [],
    remote: {},
    localTracks: [],
    dailyOffset: 0,
    dailyTracks: [],
    searchQuery: '',
    searchResults: [],
    searchLoading: false,
    apiCache: {},
    sources: JSON.parse(JSON.stringify(DEFAULT_SOURCES)),
    sourceHealth: {},
    playToken: 0,
    playEpoch: 0,
    db: null,
    updateInfo: {
      hasUpdate: false,
      checkFailed: false,
      latestVersion: CLIENT_VERSION,
      latestBuild: CLIENT_BUILD,
      latestNativeBuild: 0,
      installedNativeBuild: 0,
      workerVersion: '',
      needApk: false,
      apkUrl: DEFAULT_APK_URL,
      apkFallbackUrls: [],
      apkSha256: '',
      notes: '当前已是最新版本',
      apkRequired: false,
      checked: false
    }
  };

  function isSafeHttpsEndpoint(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const s = rawUrl.trim();
    if (!s || /[\s\u0000-\u001f]/.test(s)) return false;
    try {
      const u = new URL(s);
      return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password;
    } catch (_) {
      return false;
    }
  }

  function stripTransientProps(obj) {
    if (!obj || typeof obj !== 'object') return;
    Object.keys(obj).forEach(k => {
      if (k.startsWith('_')) delete obj[k];
    });
  }

  function loadPersisted() {
    let rawStr = '';
    try {
      rawStr = localStorage.getItem(STORE_KEY) || '';
    } catch (_) {
      return;
    }
    if (!rawStr) return;
    let raw = null;
    try {
      raw = JSON.parse(rawStr);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid persisted root');
    } catch (_) {
      try { localStorage.setItem(CORRUPT_BACKUP_KEY, rawStr); } catch (_) {}
      return;
    }
    try {
      const savedConfigSchema = Number(raw.configSchema || 0);
      if (raw.theme) state.theme = raw.theme;
      if (raw.appearance === 'light' || raw.appearance === 'dark') state.appearance = raw.appearance;
      if (QUALITY_LABELS[raw.quality]) state.quality = raw.quality;
      if (raw.eqPreset) state.eqPreset = raw.eqPreset;
      if (raw.playMode) state.playMode = raw.playMode;
      if (raw.feedMode === 'familiar' || raw.feedMode === 'fresh') state.feedMode = raw.feedMode;
      else if (raw.feedMode === 'default' || raw.feedMode === 'classic') state.feedMode = 'default';
      document.querySelectorAll('.feed-pill[data-feed-mode]').forEach(x => x.classList.toggle('active', x.dataset.feedMode === state.feedMode));
      if (Array.isArray(raw.feedSeen)) state.feedSeen = raw.feedSeen.filter(k => typeof k === 'string').slice(-600);
      if (Array.isArray(raw.freshSeen)) state.freshSeen = raw.freshSeen.filter(k => typeof k === 'string').slice(-600);
      if (Array.isArray(raw.dislikedKeys)) state.dislikedKeys = raw.dislikedKeys.filter(k => typeof k === 'string').slice(-300);
      if (typeof raw.playbackRate === 'number' && raw.playbackRate >= 0.5 && raw.playbackRate <= 2.5) state.playbackRate = raw.playbackRate;
      if (typeof raw.volume === 'number') state.volume = Math.max(0, Math.min(1, raw.volume));
      if (typeof raw.workerUrl === 'string' && raw.workerUrl.trim()) {
        const w = raw.workerUrl.trim().replace(/\/+$/, '');
        if (/noir-luxe-api\.lidodoxoxo\.workers\.dev/i.test(w)) state.workerUrl = DEFAULT_WORKER_URL;
        else if (isSafeHttpsEndpoint(w)) state.workerUrl = w;
      }
      if (typeof raw.qishuiCookie === 'string') state.qishuiCookie = raw.qishuiCookie.trim();
      if (Array.isArray(raw.favorites)) state.favorites = raw.favorites.filter(id => !REMOVED_ORIGINAL_IDS.has(id));
      if (Array.isArray(raw.playlists)) {
        state.playlists = raw.playlists.map(p => ({
          id: p.id,
          name: p.name,
          tracks: Array.isArray(p.tracks) ? p.tracks.filter(id => !REMOVED_ORIGINAL_IDS.has(id)) : []
        }));
      }
      if (Array.isArray(raw.history)) state.history = raw.history.filter(h => h && !REMOVED_ORIGINAL_IDS.has(h.id));
      if (raw.remote && typeof raw.remote === 'object') {
        REMOVED_ORIGINAL_IDS.forEach(id => delete raw.remote[id]);
        const needAudioReset = Number(raw.cacheSchema || 0) < CACHE_SCHEMA;
        const iosNow = document.documentElement.classList.contains('platform-ios');
        Object.values(raw.remote).forEach(t => {
          if (!t || !t.isRemote) return;
          // 清理所有瞬态下划线属性（包括历史版本意外落盘的 _resolvePromise: {}，根治冷启动 TypeError 崩溃）
          delete t._resolvePromise;
          stripTransientProps(t);
          const badIosFlac = iosNow && (/\.flac(\?|$)/i.test(String(t.audioUrl || '')) || /\bflac\b/i.test(String(t.qualityTag || '')));
          if (needAudioReset || badIosFlac) {
            t.audioUrl = '';
            delete t.qualityTag;
            delete t.feedExpireAt;
            t.activeCandidateIndex = 0;
          }
          if (Array.isArray(t.candidates)) {
            t.candidates = t.candidates
              .filter(c => c && SOURCE_ORDER.includes(c.source))
              .map(c => {
                const cc = Object.assign({}, c);
                stripTransientProps(cc);
                if (needAudioReset || (iosNow && (/\.flac(\?|$)/i.test(String(cc.audioUrl || '')) || /\bflac\b/i.test(String(cc.qualityTag || ''))))) {
                  if (cc.source !== 'apple') cc.audioUrl = '';
                  delete cc.qualityTag;
                }
                return cc;
              });
            t.candidates.sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source));
          }
        });
        state.remote = raw.remote;
      }
      if (raw.sources && typeof raw.sources === 'object') {
        Object.keys(DEFAULT_SOURCES).forEach(k => {
          const saved = raw.sources[k];
          if (!saved || typeof saved !== 'object') return;
          const merged = Object.assign({}, DEFAULT_SOURCES[k], { enabled: saved.enabled !== false });
          delete merged.token;
          const savedEp = typeof saved.endpoint === 'string' ? saved.endpoint.trim().replace(/\/+$/, '') : '';
          const legacyJoox = k === 'joox' && savedConfigSchema < CONFIG_SCHEMA && /apicx\.asia/i.test(savedEp);
          const legacyWorker = /noir-luxe-api\.lidodoxoxo\.workers\.dev/i.test(savedEp);
          if (savedEp && !legacyJoox && !legacyWorker && isSafeHttpsEndpoint(savedEp)) {
            merged.endpoint = savedEp;
          }
          state.sources[k] = merged;
        });
      }
    } catch (_) {}
  }

  function persistState() {
    try {
      const keep = new Set([...state.favorites, ...state.queue, ...state.history.map(h => h.id)]);
      state.playlists.forEach(p => (p.tracks || []).forEach(id => keep.add(id)));
      const compact = {};
      const stripHeavy = t => {
        if (!t) return t;
        const copy = Object.assign({}, t);
        delete copy.lyrics;
        delete copy._resolvePromise;
        stripTransientProps(copy);
        if (copy.lyricsState === 'loading') copy.lyricsState = '';
        if (Array.isArray(copy.candidates)) {
          copy.candidates = copy.candidates.map(c => {
            const cc = Object.assign({}, c);
            delete cc.rawLrc;
            stripTransientProps(cc);
            return cc;
          });
        }
        return copy;
      };
      Object.keys(state.remote).slice(-80).forEach(k => { compact[k] = stripHeavy(state.remote[k]); });
      keep.forEach(id => { if (state.remote[id]) compact[id] = stripHeavy(state.remote[id]); });

      const safeSources = {};
      Object.keys(DEFAULT_SOURCES).forEach(k => {
        const s = state.sources[k] || DEFAULT_SOURCES[k];
        const copy = Object.assign({}, s);
        delete copy.token;
        safeSources[k] = copy;
      });

      localStorage.setItem(STORE_KEY, JSON.stringify({
        cacheSchema: CACHE_SCHEMA,
        configSchema: CONFIG_SCHEMA,
        theme: state.theme,
        appearance: state.appearance,
        quality: state.quality,
        eqPreset: state.eqPreset,
        playMode: state.playMode,
        feedMode: state.feedMode,
        feedSeen: state.feedSeen.slice(-600),
        freshSeen: state.freshSeen.slice(-600),
        dislikedKeys: state.dislikedKeys.slice(-300),
        playbackRate: state.playbackRate,
        volume: state.volume,
        workerUrl: state.workerUrl,
        qishuiCookie: state.qishuiCookie,
        favorites: state.favorites,
        playlists: state.playlists,
        history: state.history.slice(0, 40),
        remote: compact,
        sources: safeSources
      }));
    } catch (_) {}
  }

  // =========================================================================
  // 3b. 播放会话持久化（iOS 后台回收恢复）+ 跨端同步码（零后端）
  // =========================================================================
  let _playbackPersistAt = 0;

  function currentPlaybackSnapshot() {
    if (!state.currentTrackId) return null;
    const cur = getTrackById(state.currentTrackId);
    if (!cur) return null;
    let t = state.currentTime || 0;
    // 只有音频元素确实装着“当前曲”的 src 时才信它的 currentTime；
    // 切歌瞬间 activeAudio 可能还是上一首，不能把上一首的进度写进新曲快照。
    const elBelongs = !!(typeof activeAudio !== 'undefined' && activeAudio && state._audioTrackId === state.currentTrackId && cur.audioUrl && activeSrc === cur.audioUrl);
    if (elBelongs && !activeAudio._silentPaused && Number.isFinite(activeAudio.currentTime)) t = activeAudio.currentTime;
    else if (elBelongs && activeAudio._silentPaused && typeof state._silentPauseAt === 'number') t = state._silentPauseAt;
    return {
      trackId: state.currentTrackId,
      time: Math.max(0, Math.round(t * 10) / 10),
      duration: Math.round(Number(state.duration) || Number(cur.duration) || 0),
      queue: state.queue.slice(0, 120),
      context: state.playContext || 'daily',
      savedAt: Date.now()
    };
  }

  function writePlaybackSnapshotStorage(jsonStr) {
    // sessionStorage 同步、容量小、刷新/WebView 重载后仍在，是锁屏期间最可靠的一份；
    // localStorage 作为彻底重启后的兜底。iOS 后台被杀时 localStorage 可能因配额写失败，
    // 之前只写 localStorage 会导致重新打开退回很久以前的旧歌旧进度。
    try { sessionStorage.setItem(PLAYBACK_KEY, jsonStr); } catch (_) {}
    try {
      localStorage.setItem(PLAYBACK_KEY, jsonStr);
    } catch (_) {
      // 配额不足：压缩历史远程缓存后再写一次，优先保住播放会话快照
      try {
        const raw = localStorage.getItem(STORE_KEY);
        if (raw) {
          const obj = JSON.parse(raw);
          const keep = new Set([...(obj.favorites || []), ...(obj.history || []).map(h => h.id)]);
          const rem = obj.remote || {};
          const compact = {};
          Object.keys(rem).forEach(k => { if (keep.has(k)) compact[k] = Object.assign({}, rem[k], { candidates: undefined }); });
          obj.remote = compact;
          localStorage.setItem(STORE_KEY, JSON.stringify(obj));
        }
        localStorage.setItem(PLAYBACK_KEY, jsonStr);
      } catch (_) {}
    }
  }

  function persistPlaybackSnapshot(force = false) {
    if (!state.currentTrackId) return;
    const now = Date.now();
    if (!force && now - _playbackPersistAt < 4000) return;
    const snap = currentPlaybackSnapshot();
    if (!snap) return;
    _playbackPersistAt = now;
    writePlaybackSnapshotStorage(JSON.stringify(Object.assign({ v: 1 }, snap)));
  }

  // 音频元素是播放状态的最终事实来源：返回它实际装载/正在播的曲目，供锁屏操作和回前台校准使用
  function getAudioTrack() {
    if (state._audioTrackId) {
      const t = getTrackById(state._audioTrackId);
      if (t) return t;
    }
    if (typeof activeAudio !== 'undefined' && activeAudio) {
      const src = activeSrc || activeAudio.currentSrc || activeAudio.src || '';
      if (src && src !== SILENT_WAV) {
        const all = [...state.localTracks, ...state.dailyTracks, ...Object.values(state.remote)];
        const hit = all.find(t => t && t.audioUrl === src);
        if (hit) return hit;
      }
    }
    return null;
  }

  // 当前曲必须存在于随听列表里，否则上一首/下一首会退回旧队列乱跳（或恢复到旧歌）
  function ensureCurrentInDailyContext() {
    if (state.playContext !== 'daily') return false;
    if (!state.currentTrackId || !state.dailyTracks.length) return false;
    const idx = state.dailyTracks.findIndex(t => t.id === state.currentTrackId);
    if (idx >= 0) {
      state.feedIndex = idx;
      return true;
    }
    const cur = getTrackById(state.currentTrackId);
    if (!cur) return false;
    state.dailyTracks.unshift(cur);
    state.feedIndex = 0;
    state.queue = state.dailyTracks.map(t => t.id);
    return true;
  }

  // 把主状态/随听下标/队列/时长对齐到音频元素实际装载的曲目，避免“锁屏是一首、App 还是旧一首”
  function syncTrackIdentityFromAudio() {
    const at = getAudioTrack();
    if (!at) return false;
    state._audioTrackId = at.id;
    const changed = state.currentTrackId !== at.id;
    if (changed) {
      state.currentTrackId = at.id;
      if (state.dailyTracks.length && state.playContext === 'daily') ensureCurrentInDailyContext();
      if (at.duration) state.duration = Number(at.duration) || state.duration || 0;
      if (at.isRemote) registerRemote(at);
    }
    return changed;
  }

  // 恢复上次播放（不自动出声：等用户轻点播放/锁屏播放，从上次进度续播）
  function applyRestoredPlayback(saved) {
    if (!saved || typeof saved !== 'object' || !saved.trackId) return false;
    const track = getTrackById(saved.trackId);
    if (!track) return false;
    const q = Array.isArray(saved.queue) ? saved.queue.filter(id => typeof id === 'string' && id && getTrackById(id)) : [];
    const uniq = [];
    const seen = new Set();
    [track.id, ...q].forEach(id => {
      if (!seen.has(id) && (id === track.id || getTrackById(id))) { seen.add(id); uniq.push(id); }
    });
    state.queue = uniq.slice(0, 120);
    state.playContext = (saved.context === 'playlist' || saved.context === 'queue' || saved.context === 'daily') ? saved.context : 'daily';
    const dur = Number(saved.duration) || Number(track.duration) || 0;
    let t = Math.max(0, Number(saved.time) || 0);
    if (dur > 0) t = Math.min(t, Math.max(0, dur - 1.5));
    state.currentTrackId = track.id;
    state._restoredTrackId = track.id;
    state._audioTrackId = null;
    state.isPlaying = false;
    state._resolving = false;
    state._shouldResumeAfterInterrupt = false;
    state._startInFlight = false;
    state._silentPauseAt = null;
    state._silentDuration = null;
    clearTimeout(state._interruptGuardTimer);
    state.currentTime = t;
    state.duration = dur;
    state._resumePosition = t > 1 ? t : 0;
    const idx = state.dailyTracks.findIndex(x => x.id === track.id);
    if (idx >= 0) state.feedIndex = idx;
    // 只有随听上下文才把队列对齐到每日列表；歌单/其它队列必须保留快照里的队列，
    // 否则从歌单恢复播放时下一首会跑到随听列表去。
    if (state.dailyTracks.length && state.playContext === 'daily') {
      ensureCurrentInDailyContext();
      state.queue = state.dailyTracks.map(x => x.id);
    }
    renderTransportUI();
    renderQueueLists();
    updateProgressUI();
    updateMediaSession(track);
    syncMediaSessionState(true);
    if (track.isRemote) fetchLyricsForTrack(track);
    return true;
  }

  function restorePlaybackSession() {
    if (state.currentTrackId) return false;
    let saved = null;
    const readSnap = (store) => {
      try {
        const v = JSON.parse(store.getItem(PLAYBACK_KEY) || 'null');
        return v && v.trackId && getTrackById(v.trackId) ? v : null;
      } catch (_) { return null; }
    };
    // 取 sessionStorage / localStorage 中 savedAt 更新的一份（防止后台 localStorage 未落盘导致退回旧快照）
    const a = readSnap(sessionStorage), b = readSnap(localStorage);
    saved = (a && b) ? ((Number(a.savedAt) || 0) >= (Number(b.savedAt) || 0) ? a : b) : (a || b);
    if (!saved || !saved.trackId) return false;
    if (saved.savedAt && Date.now() - saved.savedAt > 30 * 24 * 3600 * 1000) return false;
    const ok = applyRestoredPlayback(saved);
    if (ok) {
      setTimeout(() => {
        if (state.currentTrackId === saved.trackId && !state.isPlaying) {
          showToast(`已恢复上次播放进度 ${fmtTime(state.currentTime)}，轻点播放继续`);
        }
      }, 1400);
    }
    return ok;
  }

  // ---- 同步码：base64url + 可选 gzip（CompressionStream） ----
  function bytesToB64Url(bytes) {
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
  }

  function b64UrlToBytes(str) {
    const clean = String(str).replace(/-/g, '+').replace(/_/g, '/');
    const pad = clean + '='.repeat((4 - (clean.length % 4)) % 4);
    const bin = atob(pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function compactTrackForSync(t) {
    if (!t || !t.id) return null;
    const out = {
      id: t.id,
      title: t.title || '未知曲目',
      artist: t.artist || '未知歌手',
      album: t.album || '',
      coverUrl: t.coverUrl || '',
      duration: Number(t.duration) || 0,
      tag: t.tag || t.subtitle || '',
      subtitle: t.subtitle || '',
      isRemote: true,
      source: t.source || '',
      sourceName: t.sourceName || '',
      mvUrl: t.mvUrl || ''
    };
    const cands = [];
    if (Array.isArray(t.candidates)) {
      t.candidates.forEach(c => {
        if (!c || !c.source) return;
        const cc = {
          source: c.source,
          sourceId: String(c.sourceId || ''),
          title: c.title || t.title || '',
          artist: c.artist || t.artist || '',
          album: c.album || '',
          coverUrl: c.coverUrl || '',
          duration: Number(c.duration) || 0,
          audioUrl: ''
        };
        if (c.meta && typeof c.meta === 'object') {
          const meta = {};
          Object.keys(c.meta).forEach(k => {
            if (k === 'feedExpireAt' || /cookie|token|secret|auth/i.test(k)) return;
            const v = c.meta[k];
            if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') meta[k] = v;
          });
          if (Object.keys(meta).length) cc.meta = meta;
        }
        if (c.qualityTag) cc.qualityTag = c.qualityTag;
        cands.push(cc);
      });
    }
    if (!cands.length && t.source && t.source !== 'auto') {
      cands.push({
        source: t.source,
        sourceId: String(t.sourceId || ''),
        title: t.title || '', artist: t.artist || '', album: t.album || '',
        coverUrl: t.coverUrl || '', duration: Number(t.duration) || 0, audioUrl: ''
      });
    }
    if (cands.length) out.candidates = cands;
    return out;
  }

  function buildSyncPlaybackLease(track) {
    if (!track || track.isLocal) return null;
    try {
      const liveSrc = (typeof activeAudio !== 'undefined' && activeAudio && /^https?:\/\//i.test(activeAudio.src || '')) ? activeAudio.src : '';
      const trackSrc = /^https?:\/\//i.test(track.audioUrl || '') ? track.audioUrl : '';
      const url = liveSrc || trackSrc;
      if (!url) return null;
      const cand = Array.isArray(track.candidates) ? track.candidates[track.activeCandidateIndex || 0] : null;
      const exp = Number((cand && cand.meta && cand.meta.feedExpireAt) || track.feedExpireAt || track.expireAt || 0);
      if (exp && exp <= Math.floor(Date.now() / 1000) + 90) return null;
      return {
        audioUrl: url,
        expireAt: exp,
        source: track.source || '',
        sourceName: track.sourceName || '',
        qualityTag: (cand && cand.qualityTag) || track.qualityTag || ''
      };
    } catch (_) { return null; }
  }

  function buildSyncPayload() {
    const ids = new Set();
    (state.favorites || []).forEach(id => id && ids.add(id));
    (state.history || []).forEach(h => h && h.id && ids.add(h.id));
    (state.playlists || []).forEach(p => (p.tracks || []).forEach(id => id && ids.add(id)));
    const pb = currentPlaybackSnapshot();
    if (pb) {
      ids.add(pb.trackId);
      (pb.queue || []).forEach(id => id && ids.add(id));
    }
    const tracks = {};
    ids.forEach(id => {
      if (REMOVED_ORIGINAL_IDS.has(id)) return;
      const t = getTrackById(id);
      if (!t || t.isLocal) return;
      const c = compactTrackForSync(t);
      if (c) tracks[id] = c;
    });
    if (pb && pb.trackId) {
      const lease = buildSyncPlaybackLease(getTrackById(pb.trackId));
      if (lease) pb.audio = lease;
    }
    // 跨端同步码严禁导出 qishuiCookie、workerUrl、自定义代理或任何凭据
    const payload = {
      app: 'sonora',
      v: 1,
      exportedAt: Date.now(),
      favorites: (state.favorites || []).filter(id => !!tracks[id] || !!getTrackById(id)),
      playlists: (state.playlists || []).map(p => ({
        id: p.id,
        name: p.name,
        tracks: (p.tracks || []).filter(id => !!tracks[id] || getTrackById(id)?.isLocal)
      })),
      history: (state.history || []).slice(0, 40),
      tracks,
      playback: pb
    };
    delete payload.qishuiCookie;
    delete payload.workerUrl;
    delete payload.sources;
    return payload;
  }

  async function encodeSyncCode(payload) {
    const json = JSON.stringify(payload);
    try {
      if (typeof CompressionStream !== 'undefined' && typeof Response !== 'undefined' && typeof Blob !== 'undefined') {
        const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'));
        const buf = await new Response(stream).arrayBuffer();
        return SYNC_PREFIX_GZIP + bytesToB64Url(new Uint8Array(buf));
      }
    } catch (_) {}
    return SYNC_PREFIX_PLAIN + bytesToB64Url(new TextEncoder().encode(json));
  }

  async function decodeSyncCode(raw) {
    const code = String(raw || '').replace(/\s+/g, '');
    if (!code) throw new Error('请先粘贴同步码');
    if (code.startsWith(SYNC_PREFIX_GZIP)) {
      if (typeof DecompressionStream === 'undefined') throw new Error('当前系统版本不支持压缩同步码，请升级系统后再试');
      let buf;
      try { buf = b64UrlToBytes(code.slice(SYNC_PREFIX_GZIP.length)); } catch (_) { throw new Error('同步码内容损坏（base64 解码失败）'); }
      const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
      const json = await new Response(stream).text();
      return JSON.parse(json);
    }
    if (code.startsWith(SYNC_PREFIX_PLAIN)) {
      let buf;
      try { buf = b64UrlToBytes(code.slice(SYNC_PREFIX_PLAIN.length)); } catch (_) { throw new Error('同步码内容损坏（base64 解码失败）'); }
      return JSON.parse(new TextDecoder().decode(buf));
    }
    throw new Error('同步码格式不对，应以 SONORA1: 或 SONORA2: 开头');
  }

  function mergeSyncPayload(payload) {
    if (!payload || typeof payload !== 'object' || !payload.tracks || typeof payload.tracks !== 'object') {
      throw new Error('同步码内容无效或已损坏');
    }
    const stats = { tracks: 0, favorites: 0, playlists: 0, history: 0, playback: false };
    Object.keys(payload.tracks).forEach(id => {
      const t = payload.tracks[id];
      if (!t || typeof t !== 'object' || REMOVED_ORIGINAL_IDS.has(id)) return;
      if (state.remote[id] || state.localTracks.some(x => x.id === id)) return;
      const copy = Object.assign({}, t, { id, isRemote: true });
      delete copy.lyrics; delete copy.audioUrl; delete copy._resolvePromise;
      copy.lyricsState = '';
      if (Array.isArray(copy.candidates)) {
        copy.candidates = copy.candidates.map(c => Object.assign({}, c, { audioUrl: '', _bad: false }));
      }
      copy.activeCandidateIndex = 0;
      copy._expanded = false;
      state.remote[id] = copy;
      stats.tracks++;
    });
    const hasTrack = id => !!getTrackById(id);
    (Array.isArray(payload.favorites) ? payload.favorites : []).forEach(id => {
      if (typeof id !== 'string' || !id || REMOVED_ORIGINAL_IDS.has(id) || !hasTrack(id)) return;
      if (!state.favorites.includes(id)) { state.favorites.push(id); stats.favorites++; }
    });
    (Array.isArray(payload.playlists) ? payload.playlists : []).forEach(incoming => {
      if (!incoming || typeof incoming.name !== 'string' || !incoming.name.trim()) return;
      const name = incoming.name.trim().slice(0, 40);
      const ids = (Array.isArray(incoming.tracks) ? incoming.tracks : []).filter(id => typeof id === 'string' && hasTrack(id));
      if (!ids.length) return;
      let target = state.playlists.find(p => p.name === name) || (incoming.id && state.playlists.find(p => p.id === incoming.id));
      if (target) {
        target.tracks = target.tracks || [];
        ids.forEach(id => { if (!target.tracks.includes(id)) target.tracks.push(id); });
      } else {
        let newId = (typeof incoming.id === 'string' && incoming.id) ? incoming.id : ('pl-' + Date.now() + '-' + Math.floor(Math.random() * 10000));
        if (state.playlists.some(p => p.id === newId)) newId = 'pl-' + Date.now() + '-' + Math.floor(Math.random() * 10000);
        state.playlists.push({ id: newId, name, tracks: Array.from(new Set(ids)) });
      }
      stats.playlists++;
    });
    (Array.isArray(payload.history) ? payload.history : []).forEach(h => {
      if (!h || typeof h.id !== 'string' || !hasTrack(h.id)) return;
      if (!state.history.some(x => x.id === h.id)) {
        state.history.push({ id: h.id, playedAt: h.playedAt || '' });
        stats.history++;
      }
    });
    state.history = state.history.slice(0, 40);
    const pbIn = payload.playback;
    if (pbIn && typeof pbIn === 'object' && pbIn.trackId && pbIn.audio && typeof pbIn.audio.audioUrl === 'string' && /^https?:\/\//i.test(pbIn.audio.audioUrl)) {
      const target = getTrackById(pbIn.trackId);
      const exp = Number(pbIn.audio.expireAt || 0);
      const leaseFresh = !exp || exp > Math.floor(Date.now() / 1000) + 60;
      if (target && target.isRemote && leaseFresh && !target.audioUrl) {
        target.audioUrl = pbIn.audio.audioUrl;
        target.expireAt = exp;
        target.feedExpireAt = exp;
        target._resolvedAt = Date.now();
        if (!target.source && pbIn.audio.source) target.source = pbIn.audio.source;
        if (!target.sourceName && pbIn.audio.sourceName) target.sourceName = pbIn.audio.sourceName;
        if (Array.isArray(target.candidates)) {
          const c0 = target.candidates[Math.max(0, target.activeCandidateIndex || 0)];
          if (c0) {
            c0.audioUrl = pbIn.audio.audioUrl;
            if (pbIn.audio.qualityTag) c0.qualityTag = pbIn.audio.qualityTag;
            if (exp && c0.meta && typeof c0.meta === 'object') c0.meta.feedExpireAt = exp;
          }
        }
      }
    }
    if (pbIn && typeof pbIn === 'object' && pbIn.trackId && hasTrack(pbIn.trackId) && !state.isPlaying) {
      stats.playback = applyRestoredPlayback(pbIn);
    }
    persistState();
    renderAll();
    return stats;
  }

  function registerRemote(track) {
    if (!track || !track.id) return track;
    const prev = state.remote[track.id];
    if (!prev) { state.remote[track.id] = track; return track; }
    if (prev === track) return prev;
    // 关键：同一个 id 永远复用 state.remote 里已有的对象引用。
    // 旧实现每次 registerRemote 都 Object.assign({}, ...) 生成新对象：补源/解析逻辑改的是播放中的旧对象，
    // 而 getTrackById 拿到的是新建副本（audioUrl 为空），会出现「后台已有音源但界面以为没有」→ 反复搜源、
    // 暂停/播放读到空 URL、进度不走等假死问题。这里改为在原对象上合并字段。
    ['title','artist','subtitle','album','tag','duration','_expectedDuration','isDaily','isRemote','note'].forEach(k => {
      if ((prev[k] === undefined || prev[k] === null || prev[k] === '') && track[k] !== undefined && track[k] !== null && track[k] !== '') prev[k] = track[k];
    });
    if ((!prev.coverUrl || /picsum|placehold|default/i.test(prev.coverUrl)) && track.coverUrl) prev.coverUrl = track.coverUrl;
    if (track.feedExpireAt && (!prev.feedExpireAt || Number(track.feedExpireAt) > Number(prev.feedExpireAt))) prev.feedExpireAt = track.feedExpireAt;
    if (Array.isArray(track.candidates) && track.candidates.length) {
      if (!Array.isArray(prev.candidates)) prev.candidates = [];
      track.candidates.forEach(c => {
        if (!c) return;
        const old = prev.candidates.find(o => o && o.source === c.source && String(o.sourceId || '') === String(c.sourceId || ''));
        if (old) {
          Object.keys(c).forEach(k => {
            if ((old[k] === undefined || old[k] === null || old[k] === '') && c[k] !== undefined && c[k] !== null && c[k] !== '') old[k] = c[k];
          });
          return;
        }
        if (!prev.candidates.some(o => o && o.audioUrl && c.audioUrl && o.audioUrl === c.audioUrl)) prev.candidates.push(c);
      });
    }
    const curHasUrl = prev.id === state.currentTrackId && !!prev.audioUrl && !isDeadUrl(prev.audioUrl);
    if (!curHasUrl && (!prev.audioUrl || isDeadUrl(prev.audioUrl)) && track.audioUrl && !isDeadUrl(track.audioUrl)) {
      prev.audioUrl = track.audioUrl;
      if (track.qualityTag) prev.qualityTag = track.qualityTag;
      if (track.source) prev.source = track.source;
      if (track.sourceName) prev.sourceName = track.sourceName;
      if (track._resolvedAt) prev._resolvedAt = track._resolvedAt;
    }
    ['qualityTag','source','sourceName','_resolvedAt','_resolvedBy','_resolvedServer','lyrics','lyricsState','activeCandidateIndex'].forEach(k => {
      if ((prev[k] === undefined || prev[k] === null || prev[k] === '') && track[k] !== undefined && track[k] !== null && track[k] !== '') prev[k] = track[k];
    });
    if (track._expanded) prev._expanded = true;
    if (track._titleExpanded) prev._titleExpanded = true;
    if (track._upgradingShortPreview) prev._upgradingShortPreview = true;
    if (track._fullUpgradeExhausted) prev._fullUpgradeExhausted = true;
    if (track._titleFallbackNotified) prev._titleFallbackNotified = true;
    if (track.lyrics && (!prev.lyrics || !prev.lyrics.length)) prev.lyrics = track.lyrics;
    return prev;
  }

  function getTrackById(id) {
    if (!id || REMOVED_ORIGINAL_IDS.has(id)) return null;
    return state.localTracks.find(t => t.id === id)
      || state.dailyTracks.find(t => t.id === id)
      || state.remote[id]
      || null;
  }

  // =========================================================================
  // 4. HELPERS & DEDUPLICATION NORMALIZER
  // =========================================================================
  const $ = id => document.getElementById(id);

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  function parseDuration(v) {
    if (typeof v === 'number') return v > 10000 ? Math.round(v / 1000) : Math.round(v);
    if (!v) return 0;
    const str = String(v).trim();
    if (/^\d+(\.\d+)?$/.test(str)) {
      const n = Number(str);
      return n > 10000 ? Math.round(n / 1000) : Math.round(n);
    }
    const cn = str.match(/(\d+)\s*分\s*(\d+)\s*秒/);
    if (cn) return Number(cn[1]) * 60 + Number(cn[2]);
    if (str.includes(':')) return str.split(':').reduce((a, x) => a * 60 + (Number(x) || 0), 0);
    return 0;
  }

  function toHttps(u) {
    return u ? String(u).replace(/^http:\/\//i, 'https://') : '';
  }

  function isNativeApp() {
    try {
      return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
    } catch (_) { return false; }
  }

  function getQishuiBase() {
    const ep = (state.sources.qishui?.endpoint || '').trim().replace(/\/+$/, '');
    if (ep && ep !== 'http://127.0.0.1:3300') return ep;
    if (state.workerUrl) return state.workerUrl.replace(/\/+$/, '');
    return ep || 'http://127.0.0.1:3300';
  }

  function toPageProto(u) {
    if (!u) return '';
    const str = String(u);
    if (isNativeApp()) return toHttps(str);
    if (typeof location !== 'undefined' && location.protocol === 'https:' && /^http:\/\//i.test(str)) {
      return toHttps(str);
    }
    return str;
  }

  function isIOSClient() {
    return document.documentElement.classList.contains('platform-ios');
  }

  function isFlacUrl(u) {
    return /\.flac(\?|$)/i.test(String(u || ''));
  }

  function isUnsupportedAudioUrl(u, qualityTag = '') {
    if (!isIOSClient()) return false;
    return isFlacUrl(u) || /\bflac\b/i.test(String(qualityTag || ''));
  }

  async function probeMediaUrl(url, timeout = 2600) {
    if (!url || !/^https?:/i.test(String(url))) return false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(url, { method: 'HEAD', headers: { Range: 'bytes=0-1' }, signal: ctrl.signal, redirect: 'follow', referrerPolicy: 'no-referrer' });
      clearTimeout(timer);
      if (!r || (r.status !== 200 && r.status !== 206)) return false;
      const ct = String(r.headers.get('content-type') || '').toLowerCase();
      if (ct && /text\/html|application\/json/.test(ct)) return false;
      return true;
    } catch (_) {
      clearTimeout(timer);
      return false;
    }
  }

  // Normalize Traditional/Simplified & strip brackets so identical songs ALWAYS merge across QQ/JOOX/Qishui/NetEase
  const TRAD_MAP = {
    '週': '周', '傑': '杰', '倫': '伦', '説': '说', '說': '说', '祕': '秘', '愛': '爱',
    '夢': '梦', '聽': '听', '風': '风', '雲': '云', '電': '电', '華': '华', '語': '语',
    '樂': '乐', '國': '国', '時': '时', '間': '间', '開': '开', '關': '关', '飛': '飞',
    '點': '点', '線': '线', '紅': '红', '藍': '蓝', '萬': '万', '與': '与', '無': '无',
    '來': '来', '還': '还', '這': '这', '為': '为', '對': '对', '過': '过', '會': '会',
    '裡': '里', '裏': '里', '樣': '样', '氣': '气', '實': '实', '現': '现',
    '陳': '陈', '鄧': '邓', '張': '张', '劉': '刘', '黃': '黄', '許': '许', '楊': '杨',
    '孫': '孙', '韋': '韦', '蘇': '苏', '盧': '卢', '蕭': '萧', '謝': '谢', '齊': '齐',
    '葉': '叶', '溫': '温', '嵐': '岚', '吳': '吴', '憲': '宪', '榮': '荣', '銘': '铭',
    '軒': '轩', '潔': '洁', '儀': '仪', '靜': '静',
    '龍': '龙', '學': '学', '譚': '谭', '詠': '咏', '鋒': '锋', '鄭': '郑', '羅': '罗',
    '趙': '赵', '傳': '传', '強': '强', '艷': '艳', '廣': '广', '興': '兴', '禮': '礼',
    '駒': '驹', '樹': '树', '韓': '韩', '偉': '伟', '兒': '儿', '衛': '卫', '蘭': '兰',
    '麥': '麦', '鐘': '钟', '鎮': '镇', '濤': '涛', '騰': '腾', '爾': '尔', '鳳': '凤',
    '瑋': '玮', '側': '侧', '舊': '旧', '淚': '泪', '獨': '独', '傷': '伤', '歲': '岁',
    '戀': '恋', '歡': '欢', '寶': '宝', '藝': '艺', '凱': '凯', '駿': '骏', '鴻': '鸿',
    '鳴': '鸣', '麗': '丽', '澤': '泽', '賢': '贤', '輝': '辉', '達': '达', '聲': '声',
    '寫': '写', '總': '总', '終': '终', '誰': '谁', '問': '问', '遠': '远', '親': '亲',
    '錯': '错', '難': '难', '離': '离', '給': '给', '願': '愿', '擁': '拥', '讓': '让',
    '帶': '带', '動': '动', '經': '经', '歷': '历', '記': '记', '憶': '忆', '體': '体',
    '裝': '装', '邊': '边', '單': '单', '雙': '双', '頭': '头', '臉': '脸', '腳': '脚',
    '鳥': '鸟', '魚': '鱼', '馬': '马', '車': '车', '門': '门', '陽': '阳', '陰': '阴',
    '際': '际', '發': '发', '顏': '颜', '類': '类', '餘': '余', '長': '长', '麼': '么',
    '嗎': '吗', '個': '个', '們': '们', '當': '当', '從': '从', '後': '后', '見': '见',
    '進': '进', '講': '讲', '讀': '读', '話': '话', '詩': '诗', '詞': '词', '畫': '画',
    '書': '书', '紙': '纸', '筆': '笔', '燈': '灯', '橋': '桥', '樓': '楼', '鄉': '乡',
    '島': '岛', '灣': '湾', '峽': '峡', '嶺': '岭', '霧': '雾', '閃': '闪', '綠': '绿',
    '銀': '银', '鐵': '铁', '銅': '铜', '鑽': '钻', '環': '环', '鏈': '链', '鏡': '镜',
    '劍': '剑', '槍': '枪', '戰': '战', '勝': '胜', '敗': '败', '軍': '军', '將': '将',
    '帥': '帅', '東': '东', '億': '亿', '號': '号', '節': '节', '慶': '庆', '劇': '剧',
    '戲': '戏', '場': '场', '館': '馆', '園': '园', '廳': '厅', '層': '层', '網': '网',
    '絡': '络', '機': '机', '盤': '盘', '錄': '录', '轉': '转', '換': '换', '選': '选',
    '擇': '择', '決': '决', '義': '义', '懷': '怀', '驚': '惊', '飄': '飘', '閉': '闭',
    '鎖': '锁', '鑰': '钥', '無': '无', '盡': '尽', '歸': '归', '塵': '尘',
    '遊': '游', '運': '运', '連': '连', '遙': '遥', '遲': '迟', '遺': '遗', '邁': '迈',
    '癡': '痴', '瘋': '疯', '療': '疗', '殘': '残', '滅': '灭', '燒': '烧', '熱': '热',
    '濕': '湿', '灑': '洒', '濱': '滨', '淺': '浅', '滿': '满', '滾': '滚', '漸': '渐',
    '煙': '烟', '燭': '烛', '燦': '灿', '爛': '烂', '燒': '烧', '爐': '炉', '牆': '墙',
    '牽': '牵', '猶': '犹', '獄': '狱', '獅': '狮', '獵': '猎', '獸': '兽', '獻': '献',
    '環': '环', '瓊': '琼', '產': '产', '異': '异', '監': '监', '眾': '众', '矚': '嘱',
    '碼': '码', '確': '确', '礙': '碍', '禱': '祷', '種': '种', '稱': '称', '穩': '稳',
    '窮': '穷', '競': '竞', '築': '筑', '箏': '筝', '簡': '简', '範': '范', '籠': '笼',
    '簽': '签', '籟': '籁', '糧': '粮', '聯': '联', '聰': '聪', '職': '职', '膩': '腻',
    '臨': '临', '臺': '台', '舉': '举', '艱': '艰', '蒼': '苍', '蘋': '苹', '處': '处',
    '虛': '虚', '虧': '亏', '螢': '萤', '蟲': '虫', '蠻': '蛮', '衝': '冲', '補': '补',
    '製': '制', '複': '复', '襲': '袭', '規': '规', '視': '视', '覺': '觉', '覽': '览',
    '觀': '观', '觸': '触', '計': '计', '訊': '讯', '討': '讨', '託': '托', '設': '设',
    '訪': '访', '證': '证', '評': '评', '訴': '诉', '試': '试', '該': '该', '詳': '详',
    '誇': '夸', '誌': '志', '認': '认', '誕': '诞', '誘': '诱', '誠': '诚', '誤': '误',
    '調': '调', '談': '谈', '請': '请', '論': '论', '諾': '诺', '謀': '谋', '謂': '谓',
    '謎': '谜', '謹': '谨', '識': '识', '譜': '谱', '譯': '译', '議': '议', '護': '护',
    '譽': '誉', '變': '变', '讚': '赞', '豐': '丰', '貓': '猫', '賓': '宾', '贈': '赠',
    '趕': '赶', '跡': '迹', '踐': '践', '躍': '跃', '蹤': '踪', '軌': '轨', '軟': '软',
    '較': '较', '載': '载', '輔': '辅', '輕': '轻', '輛': '辆', '輩': '辈', '輪': '轮',
    '輯': '辑', '輸': '输', '轟': '轰', '辭': '辞', '辦': '办', '辯': '辩', '農': '农',
    '鄰': '邻', '醜': '丑', '醫': '医', '釋': '释', '針': '针', '釣': '钓', '鈴': '铃',
    '錦': '锦', '錫': '锡', '鋼': '钢', '錢': '钱', '鍵': '键', '鑑': '鉴', '問': '问',
    '閒': '闲', '悶': '闷', '聞': '闻', '閣': '阁', '閱': '阅', '闊': '阔', '陣': '阵',
    '陪': '陪', '陸': '陆', '隊': '队', '階': '阶', '隨': '随', '險': '险', '隱': '隐',
    '隻': '只', '雜': '杂', '雞': '鸡', '靈': '灵', '韻': '韵', '響': '响', '頁': '页',
    '頂': '顶', '項': '项', '順': '顺', '須': '须', '頌': '颂', '預': '预', '頓': '顿',
    '領': '领', '頻': '频', '顆': '颗', '題': '题', '額': '额', '顧': '顾', '顫': '颤',
    '顯': '显', '飲': '饮', '飯': '饭', '飾': '饰', '飽': '饱', '養': '养', '馳': '驰',
    '驅': '驱', '駕': '驾', '駛': '驶', '騎': '骑', '騙': '骗', '騷': '骚', '驗': '验',
    '驕': '骄', '髮': '发', '鬆': '松', '鬥': '斗', '鬧': '闹', '鬱': '郁', '鮮': '鲜',
    '鯨': '鲸', '鴉': '鸦', '鴨': '鸭', '鵝': '鹅', '鵬': '鹏', '鶴': '鹤', '鷹': '鹰',
    '鹹': '咸', '麵': '面', '黨': '党', '齒': '齿', '齡': '龄', '龜': '龟', '捨': '舍',
    '緣': '缘', '絕': '绝', '結': '结', '絲': '丝', '緊': '紧', '緒': '绪', '練': '练',
    '編': '编', '緩': '缓', '縮': '缩', '縱': '纵', '績': '绩', '織': '织', '繞': '绕',
    '繪': '绘', '繼': '继', '續': '续', '纖': '纤', '纜': '缆', '負': '负', '財': '财',
    '貧': '贫', '貨': '货', '貪': '贪', '責': '责', '貴': '贵', '買': '买', '費': '费',
    '賀': '贺', '資': '资', '賞': '赏', '賣': '卖', '質': '质', '賭': '赌', '賴': '赖',
    '賺': '赚', '賽': '赛', '贏': '赢', '贖': '赎', '寵': '宠', '審': '审', '寬': '宽',
    '寧': '宁', '專': '专', '尋': '寻', '導': '导', '屬': '属', '崗': '岗', '嶽': '岳',
    '嶼': '屿', '巔': '巅', '師': '师', '帳': '帐', '幫': '帮', '彈': '弹', '彎': '弯',
    '徹': '彻', '徵': '征', '徑': '径', '復': '复', '懺': '忏', '懸': '悬', '懼': '惧',
    '擔': '担', '據': '据', '擠': '挤', '擱': '搁', '擲': '掷', '擴': '扩', '擺': '摆',
    '擾': '扰', '攜': '携', '攝': '摄', '攤': '摊', '攪': '搅', '攬': '揽', '敘': '叙',
    '敵': '敌', '數': '数', '斂': '敛', '斷': '断', '晝': '昼', '暈': '晕', '暉': '晖',
    '暢': '畅', '暫': '暂', '曉': '晓', '曖': '暧', '曠': '旷', '朧': '胧', '極': '极',
    '構': '构', '楓': '枫', '業': '业', '標': '标', '橫': '横', '檔': '档', '檢': '检',
    '櫻': '樱', '欄': '栏', '權': '权', '殞': '陨', '殤': '伤', '漢': '汉', '決': '决',
    '沒': '没', '沖': '冲', '減': '减', '渦': '涡', '測': '测', '渾': '浑', '湧': '涌',
    '湯': '汤', '準': '准', '溝': '沟', '滄': '沧', '滯': '滞', '濾': '滤', '濫': '滥',
    '灘': '滩', '燙': '烫', '爺': '爷', '獎': '奖', '卻': '却', '壓': '压', '壞': '坏',
    '堅': '坚', '執': '执', '塵': '尘', '境': '境', '墮': '堕', '增': '增', '壯': '壮',
    '夠': '够', '奪': '夺', '奮': '奋', '妝': '妆', '媽': '妈', '婦': '妇', '嬰': '婴',
    '孫': '孙', '學': '学', '實': '实', '對': '对', '將': '将', '層': '层', '歲': '岁'
  };
  function foldText(str) {
    let s = String(str || '').toLowerCase();
    s = s.replace(/[\(（\[【].*?[\)）\]】]/g, ''); // strip (Live), (feat. ...), (伴奏)
    s = s.replace(/[-–—_·•.,!?'":;~`!@#$%^&*+=/\\|\s]/g, '');
    return s.replace(/./g, ch => TRAD_MAP[ch] || ch);
  }
  function primaryArtistKey(artist) {
    const first = String(artist || '').split(/[\/,&、，xX×]|feat\.?/i)[0] || artist;
    return foldText(first);
  }

  // 拆分多歌手并逐个归一化（如「张雨生/王杰/姚可杰」→ ['张雨生','王杰','姚可杰']）
  function splitArtistKeys(artist) {
    return String(artist || '').split(/[\/,&、，]|feat\.?/i).map(x => foldText(x)).filter(x => x && x !== '未知歌手' && x !== '自动匹配歌手');
  }

  function coverDataUri(label) {
    const ch = escapeHtml((label || '♫').slice(0, 2).toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff3b6b" stop-opacity="0.45"/><stop offset="100%" stop-color="#2c3e80" stop-opacity="0.9"/></linearGradient></defs>
      <rect width="240" height="240" fill="url(#g)"/>
      <text x="50%" y="55%" text-anchor="middle" fill="#fff" font-family="-apple-system,sans-serif" font-size="48" font-weight="800" opacity="0.88">${ch}</text>
    </svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  const coverPreloadCache = new Map();
  function preloadCoverUrl(url) {
    const clean = toHttps(url || '');
    if (!clean || !/^https?:/i.test(clean) || coverPreloadCache.has(clean)) return;
    if (coverPreloadCache.size > 48) {
      const oldest = coverPreloadCache.keys().next().value;
      coverPreloadCache.delete(oldest);
    }
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = clean;
    coverPreloadCache.set(clean, img);
  }

  function preloadAdjacentCovers() {
    const list = (state.queue.length > 1 && state.currentTrackId)
      ? state.queue.map(getTrackById).filter(Boolean)
      : state.dailyTracks;
    if (!list.length) return;
    const curId = state.currentTrackId || state.dailyTracks[state.feedIndex]?.id;
    const curIdx = Math.max(0, list.findIndex(t => t.id === curId));
    [0, 1, 2, 3, 4, -1, -2].forEach(offset => {
      const t = list[(curIdx + offset + list.length) % list.length];
      if (t && t.coverUrl) { preloadCoverUrl(t.coverUrl); if (Math.abs(offset) <= 2) warmRootTone(t.coverUrl); }
    });
  }

  function coverImgHtml(track, eager = false) {
    const fb = coverDataUri(track.title);
    const src = track.coverUrl ? escapeHtml(track.coverUrl) : fb;
    const loadAttr = eager ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
    return `<img src="${src}" alt="" ${loadAttr} decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${fb}'" />`;
  }

  let toastTimer = null;
  let toastSeq = 0;
  function hideToast() {
    toastSeq++;
    clearTimeout(toastTimer);
    toastTimer = null;
    const el = $('toast');
    if (el) el.classList.remove('show');
  }
  function showToast(msg, duration = 2200) {
    const el = $('toast');
    if (!el) return;
    const seq = ++toastSeq;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (seq !== toastSeq) return;
      el.classList.remove('show');
    }, duration);
  }

  async function fetchJSON(url, timeout = 8000, headers = null) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const opts = { signal: ctrl.signal, mode: 'cors', cache: 'no-store' };
      if (headers && Object.keys(headers).length) opts.headers = headers;
      const res = await fetch(url, opts);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function qishuiHeaders() {
    return state.qishuiCookie ? { 'X-Qishui-Cookie': state.qishuiCookie } : null;
  }

  function decodeLrcEntities(s) {
    return String(s || '')
      .replace(/\\r\\n|\\n/g, '\n')
      .replace(/&apos;|&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  function parseLrc(raw) {
    const cleaned = decodeLrcEntities(raw);
    const lines = [];
    const plainLines = [];
    cleaned.split(/\r?\n/).forEach(line => {
      const tags = [...line.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
      const text = line.replace(/\[[^\]]+\]/g, '').trim();
      if (!text) return;
      plainLines.push(text);
      if (tags.length) {
        tags.forEach(m => {
          const frac = m[3] ? Number('0.' + m[3].padEnd(3, '0')) : 0;
          lines.push({ t: Number(m[1]) * 60 + Number(m[2]) + frac, text });
        });
      }
    });
    if (lines.length) return { lines: lines.sort((a, b) => a.t - b.t), synced: true };
    if (plainLines.length >= 2) {
      return { lines: plainLines.map((text, idx) => ({ t: idx * 4, text })), synced: false };
    }
    return { lines: [], synced: false };
  }

  // =========================================================================
  // 5. SOURCE ADAPTERS (Qishui + Netease + QQ + Kuwo + JOOX + Apple)
  // =========================================================================
  let qishuiRadioCache = { ts: 0, tracks: [] };

  function mapQishuiRawList(list) {
    if (!Array.isArray(list)) return [];
    return list.map(x => {
      const tid = x.track_id || x.id || x.item_id || '';
      const artists = Array.isArray(x.artists) ? x.artists.map(a => a.name || a).join(' / ') : (x.artist || x.author || '未知歌手');
      return {
        source: 'qishui',
        sourceId: String(tid),
        title: x.name || x.title || '未知曲目',
        artist: artists,
        album: x.album?.name || x.album || '',
        coverUrl: toHttps(x.cover || x.album?.url_cover?.urls?.[0] || ''),
        duration: parseDuration(x.duration),
        audioUrl: toHttps(x.url || x.audio_url || ''),
        meta: { trackId: String(tid) }
      };
    }).filter(x => x.sourceId);
  }

  async function searchQishui(q, limit = 10) {
    const base = getQishuiBase();
    const isLocalDefault = /127\.0\.0\.1|localhost/.test(base);
    if (isNativeApp()) {
      try {
        const headers = { 'User-Agent': 'Luna/19.1.0 Android', 'Content-Type': 'application/json' };
        const res = await fetch('https://beta-luna.douyin.com/luna/search/block', {
          method: 'POST',
          headers,
          body: JSON.stringify({ q, search_method: 'input', count: Math.min(limit, 15), cursor: '0' })
        });
        const j = await res.json();
        const out = [];
        for (const g of (j?.result_groups || [])) {
          for (const item of (g?.data || [])) {
            const tr = item?.entity?.track;
            if (!tr?.id) continue;
            out.push({
              source: 'qishui',
              sourceId: String(tr.id),
              title: tr.name || '未知曲目',
              artist: (tr.artists || []).map(a => a?.name).filter(Boolean).join(' / ') || '未知歌手',
              album: tr.album?.name || '',
              coverUrl: toHttps(tr.album?.url_cover?.urls?.[0] || ''),
              duration: parseDuration(tr.duration),
              audioUrl: '',
              meta: { trackId: String(tr.id) }
            });
          }
        }
        if (out.length) return out.slice(0, limit);
      } catch (_) {}
    }

    try {
      const timeout = isLocalDefault ? 1600 : 7500;
      const payload = await fetchJSON(`${base}/search?${new URLSearchParams({ keywords: q })}`, timeout, qishuiHeaders());
      const mapped = mapQishuiRawList(payload?.data?.tracks || payload?.data?.items || payload?.tracks || (Array.isArray(payload?.data) ? payload.data : []));
      if (mapped.length) return mapped.slice(0, limit);
    } catch (_) {}

    // Fallback: match against Qishui live curated discover pool
    try {
      if (!qishuiRadioCache.tracks.length || Date.now() - qishuiRadioCache.ts > 120000) {
        const d = await fetchJSON(`${base}/radio/tracks?count=30`, 7500, qishuiHeaders());
        qishuiRadioCache = { ts: Date.now(), tracks: mapQishuiRawList(d?.data?.tracks || d?.tracks || []) };
      }
      const key = foldText(q);
      if (key && qishuiRadioCache.tracks.length) {
        return qishuiRadioCache.tracks.filter(t => foldText(t.title).includes(key) || foldText(t.artist).includes(key)).slice(0, limit);
      }
    } catch (_) {}
    return [];
  }

  async function resolveQishui(cand) {
    const base = getQishuiBase();
    const tid = cand.meta?.trackId || cand.sourceId;
    const reqQuality = isIOSClient() ? '320' : state.quality;
    try {
      const d = await fetchJSON(`${base}/download/url?${new URLSearchParams({ track_id: tid, quality: reqQuality })}`, 5000, qishuiHeaders());
      const info = d?.data || d || {};
      const url = info.url || info.play_url || '';
      if (url && !isUnsupportedAudioUrl(url, info.quality || info.format || '')) {
        cand.audioUrl = toHttps(url);
        cand.preview = !!info.preview || /试听/.test(info.quality || '');
        cand.qualityTag = info.quality || info.format || (cand.preview ? '试听 60s' : (/\bflac\b/i.test(url) ? '无损 FLAC' : '高音质'));
        if (info.duration) cand.duration = parseDuration(info.duration);
        if (info.cover && !cand.coverUrl) cand.coverUrl = toHttps(info.cover);
        if (info.lyric && !cand.rawLrc) cand.rawLrc = info.lyric;
        return cand.audioUrl;
      }
    } catch (_) {}
    if (isNativeApp()) {
      try {
        const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36' };
        const res = await fetch(`https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(tid)}&device_platform=web`, { headers });
        const j = await res.json();
        if (j?.lyric?.content) cand.rawLrc = j.lyric.content;
        const vm = j?.track_player?.video_model ? JSON.parse(j.track_player.video_model) : null;
        const list = (vm?.video_list || []).filter(v => (v.main_url || v.backup_url) && !isUnsupportedAudioUrl(v.main_url || v.backup_url, v?.video_meta?.vtype || ''));
        const chosen = list[list.length - 1];
        if (chosen) {
          cand.audioUrl = toHttps(chosen.main_url || chosen.backup_url);
          cand.qualityTag = chosen?.video_meta?.vtype ? `${String(chosen.video_meta.vtype).toUpperCase()}` : '高音质';
          return cand.audioUrl;
        }
      } catch (_) {}
    }
    try {
      const d2 = await fetchJSON(`${base}/song/detail?${new URLSearchParams({ track_id: tid })}`, 4500, qishuiHeaders());
      const info = d2?.data || d2 || {};
      const url = info.url || info.audio_url || info.play_url || '';
      if (url && !isUnsupportedAudioUrl(url, info.quality || info.format || '')) {
        cand.audioUrl = toHttps(url);
        cand.preview = !!info.preview || /试听/.test(info.quality || '');
        cand.qualityTag = info.quality || info.format || '高音质';
        if (info.lyric && !cand.rawLrc) cand.rawLrc = info.lyric;
        return cand.audioUrl;
      }
    } catch (_) {}
    return '';
  }

  async function searchNetease(q, limit = 10) {
    // Primary: vkeys NetEase API (CORS-enabled & fast in Mainland China)
    try {
      const payload = await fetchJSON(`https://api.vkeys.cn/v2/music/netease?${new URLSearchParams({ word: q, num: String(limit) })}`, 5500);
      const rows = Array.isArray(payload?.data) ? payload.data : [];
      if (rows.length) {
        return rows.slice(0, limit).map(x => ({
          source: 'netease',
          sourceId: String(x.id),
          title: x.song || x.name || '未知曲目',
          artist: x.singer || '未知歌手',
          album: x.album || '',
          coverUrl: toHttps(x.cover || ''),
          duration: 0,
          audioUrl: '',
          meta: { urlId: x.id, lyricId: x.id, provider: 'vkeys' }
        }));
      }
    } catch (_) {}

    // Fallback 2: Native NetEase Web API (on APK) or Cloudflare Worker /netease-search
    if (isNativeApp()) {
      try {
        const qs = new URLSearchParams({ csrf_token: '', s: q, type: '1', offset: '0', total: 'true', limit: String(limit) });
        const r = await fetch(`https://music.163.com/api/search/get/web?${qs}`, {
          headers: { Referer: 'https://music.163.com/', 'User-Agent': 'Mozilla/5.0' }
        });
        const j = await r.json();
        const songs = Array.isArray(j?.result?.songs) ? j.result.songs : [];
        if (songs.length) {
          return songs.slice(0, limit).map(s => ({
            source: 'netease',
            sourceId: String(s.id),
            title: s.name || '未知曲目',
            artist: Array.isArray(s.artists) ? s.artists.map(a => a?.name).filter(Boolean).join(' / ') : '未知歌手',
            album: s.album?.name || '',
            coverUrl: toHttps(s.album?.picUrl || ''),
            duration: Math.round(Number(s.duration || 0) / 1000),
            audioUrl: '',
            meta: { urlId: s.id, lyricId: s.id, provider: 'web' }
          }));
        }
      } catch (_) {}
    }

    if (state.workerUrl) {
      try {
        const d = await fetchJSON(`${state.workerUrl}/netease-search?${new URLSearchParams({ keywords: q, limit: String(limit) })}`, 5500);
        const songs = Array.isArray(d?.data?.songs) ? d.data.songs : [];
        if (songs.length) {
          return songs.slice(0, limit).map(s => ({
            source: 'netease',
            sourceId: String(s.id),
            title: s.name || '未知曲目',
            artist: s.artist || '未知歌手',
            album: s.album || '',
            coverUrl: toHttps(s.cover || ''),
            duration: Number(s.duration || 0),
            audioUrl: '',
            meta: { urlId: s.id, lyricId: s.id, provider: 'worker' }
          }));
        }
      } catch (_) {}
    }
    return [];
  }

  const NETEASE_METING_ENDPOINTS = ['https://api.qijieya.cn/meting/', 'https://api.injahow.cn/meting/'];
  const metingCache = new Map();
  const metingInFlight = new Map();

  function probeMetingEndpoint(endpoint, id, timeout = 2800) {
    const metingUrl = `${endpoint}?${new URLSearchParams({ server: 'netease', type: 'url', id: String(id) })}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    return fetch(metingUrl, { method: 'HEAD', signal: ctrl.signal, redirect: 'follow', referrerPolicy: 'no-referrer' })
      .then(r => {
        clearTimeout(timer);
        if (!r || !r.ok || !r.url || r.url === metingUrl) return null;
        const finalUrl = toHttps(r.url);
        if (/\.m4a\?0$/i.test(finalUrl)) return null;
        const ct = String(r.headers.get('content-type') || '').toLowerCase();
        if (ct && !/audio\/|application\/octet-stream|video\/mp4/.test(ct)) return null;
        if (isUnsupportedAudioUrl(finalUrl, '')) return null;
        const cl = Number(r.headers.get('content-length') || 0);
        // 小于 ~1MB 通常只是 30 秒试听；完整版 320k MP3 一般 6~13MB
        const isFull = cl <= 0 ? true : cl >= 1050000;
        return { url: finalUrl, size: cl, full: isFull, tag: isFull ? '320k MP3' : '试听 30s' };
      })
      .catch(() => { clearTimeout(timer); return null; });
  }

  function resolveNeteaseMeting(id, timeout = 2800) {
    const key = String(id || '');
    if (!key) return Promise.resolve(null);
    const cached = metingCache.get(key);
    if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return Promise.resolve(cached);
    if (metingInFlight.has(key)) return metingInFlight.get(key);
    const p = new Promise(resolve => {
      let left = NETEASE_METING_ENDPOINTS.length;
      let settled = false;
      let preview = null;
      const finish = out => {
        if (settled) return;
        settled = true;
        const val = out || { full: null, preview: preview || null, ts: Date.now() };
        if (val.full || preview) {
          metingCache.set(key, { ts: Date.now(), full: val.full || null, preview: preview || val.preview || null });
        }
        resolve(val);
      };
      NETEASE_METING_ENDPOINTS.forEach(ep => {
        probeMetingEndpoint(ep, key, timeout).then(res => {
          if (settled) return;
          if (res && res.full) { finish({ full: { url: res.url, tag: res.tag, size: res.size }, preview }); return; }
          if (res && !res.full && !preview) preview = { url: res.url, tag: '试听 30s' };
          if (--left === 0) finish(null);
        }).catch(() => { if (--left === 0) finish(null); });
      });
    }).finally(() => { if (metingInFlight.get(key) === p) metingInFlight.delete(key); });
    metingInFlight.set(key, p);
    return p;
  }

  async function resolveNetease(cand) {
    const id = String(cand.meta?.urlId || cand.sourceId);
    if (!id) return '';
    if (cand.audioUrl && !isDeadUrl(cand.audioUrl) && !isUnsupportedAudioUrl(cand.audioUrl, cand.qualityTag)) return cand.audioUrl;
    const isIOS = isIOSClient();
    let previewBackup = null;

    // 0) 最快链路：Meting 双节点并发 HEAD，通常 0.7~1.4s 直接拿到 320k 完整 MP3。
    //    旧实现放在 vkeys→Worker 串行之后，单首白白多等 5~8 秒，外层还可能提前判空返回。
    const meting = await resolveNeteaseMeting(id, 2800);
    if (meting?.full?.url && !isUnsupportedAudioUrl(meting.full.url, '')) {
      cand.audioUrl = toHttps(meting.full.url);
      cand.preview = false;
      cand.qualityTag = meting.full.tag || '320k MP3';
      return cand.audioUrl;
    }
    if (meting?.preview?.url) {
      previewBackup = { url: toHttps(meting.preview.url), tag: meting.preview.tag || '试听 30s', preview: true };
    }

    // 1) vkeys NetEase URL resolver（保留作为少数 Meting 不覆盖曲目的备用）
    if (!cand.audioUrl) {
      const vkQuality = isIOS
        ? ['4', '3']
        : ((state.quality === 'hires' || state.quality === 'flac') ? ['5', '4', '3'] : (state.quality === '320' ? ['4', '3'] : ['3']));
      for (const q of vkQuality) {
        try {
          const d = await fetchJSON(`https://api.vkeys.cn/v2/music/netease?${new URLSearchParams({ id, quality: q })}`, 2200);
          const u = d?.data?.url;
          if (u) {
            if (isIOS && isFlacUrl(u)) continue;
            const tag = d?.data?.quality || (/\.flac/i.test(u) ? '无损 FLAC' : '高音质');
            const isPrev = /试听/.test(tag) || (Number(d?.data?.size || 0) > 0 && Number(d?.data?.size || 0) < 700000);
            if (!cand.coverUrl && d?.data?.cover) cand.coverUrl = toHttps(d.data.cover);
            if (isPrev) {
              if (!previewBackup) previewBackup = { url: toHttps(u), tag: '试听 30s', preview: true };
            } else {
              cand.audioUrl = toHttps(u);
              cand.preview = false;
              cand.qualityTag = tag;
              break;
            }
          }
        } catch (_) {}
      }
    }

    // 2) Worker /netease-url（保留作为兜底）
    if (!cand.audioUrl && state.workerUrl && id) {
      try {
        const r = await fetchJSON(`${state.workerUrl}/netease-url?${new URLSearchParams({ id, quality: isIOS ? '320' : state.quality })}`, 2200);
        const info = r?.data;
        if (info?.url && !(isIOS && isFlacUrl(info.url))) {
          if (info.preview) {
            if (!previewBackup) previewBackup = { url: toHttps(info.url), tag: info.quality || '试听 30s', preview: true };
          } else {
            cand.audioUrl = toHttps(info.url);
            cand.preview = false;
            cand.qualityTag = info.quality || '高音质';
            if (info.duration) cand.duration = info.duration;
          }
        }
      } catch (_) {}
    }

    if (!cand.audioUrl && previewBackup) {
      cand.audioUrl = previewBackup.url;
      cand.qualityTag = previewBackup.tag;
      cand.preview = true;
    }
    return cand.audioUrl;
  }

  async function searchQQ(q, limit = 10) {
    const base = state.sources.qq.endpoint;
    const payload = await fetchJSON(`${base}?${new URLSearchParams({ word: q, num: String(Math.min(18, limit + 6)) })}`, 7500);
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    const grouped = [];
    const seenKey = new Map();
    for (const x of rows) {
      const mid = String(x.mid || x.id || '');
      if (!mid) continue;
      const title = x.song || x.title || '未知曲目';
      const artist = x.singer || '未知歌手';
      const k = `${foldText(title)}|${primaryArtistKey(artist)}`;
      if (seenKey.has(k)) {
        const prev = seenKey.get(k);
        if (prev.meta.altMids.length < 2 && prev.meta.mid !== mid && !prev.meta.altMids.includes(mid)) {
          prev.meta.altMids.push(mid);
        }
        continue;
      }
      const item = {
        source: 'qq',
        sourceId: mid,
        title,
        artist,
        album: x.album || '',
        coverUrl: toHttps(x.cover || ''),
        duration: parseDuration(x.interval),
        audioUrl: '',
        meta: { mid, altMids: [] }
      };
      seenKey.set(k, item);
      grouped.push(item);
      if (grouped.length >= limit) break;
    }
    return grouped;
  }

  let qqResolverBlockedUntil = 0;
  async function resolveQQ(cand) {
    if (Date.now() < qqResolverBlockedUntil) return '';
    const base = state.sources.qq.endpoint;
    const primaryMid = cand.meta?.mid || cand.sourceId;
    const midsToTry = [primaryMid, ...(Array.isArray(cand.meta?.altMids) ? cand.meta.altMids : [])].filter(Boolean);
    const isIOS = document.documentElement.classList.contains('platform-ios');
    let qqBlocked = false;
    const qChain = isIOS
      ? (state.quality === '128' ? ['4', '6', '8'] : ['8', '6', '4'])
      : (state.quality === 'hires' ? ['10', '8', '6', '4'] : (state.quality === 'flac' ? ['8', '6', '4'] : (state.quality === '320' ? ['8', '6', '4'] : ['4', '6', '8'])));

    const trySongLink = async (mid) => {
      let prevBackup = null;
      for (const qv of qChain.slice(0, 2)) {
        try {
          const d = await fetchJSON(`https://api.vkeys.cn/music/tencent/song/link?${new URLSearchParams({ mid, quality: qv })}`, 2200);
          // QQ API 110001/110000 表示接口号池被风控（全局不可用），本次请求立即终止，并暂时熔断 QQ 解析，避免每首歌白等数秒
          if (d && (d.code === 110001 || d.code === 110000)) { qqBlocked = true; break; }
          const info = (d && (d.code === 0 || d.code === 200)) ? d.data : null;
          if (info && info.url) {
            const url = toHttps(info.url);
            if (isIOS && /\.flac(\?|$)/i.test(url)) continue;
            const tag = String(info.kbps || (/\.flac/i.test(url) ? '无损 FLAC' : '320k MP3')).replace(/kbps/i, 'k').trim();
            const isPrev = /试听/.test(String(info.message || tag)) || /\/RS02/i.test(url);
            const item = { url, qualityTag: isPrev ? '试听 30s' : tag, preview: isPrev, coverUrl: '', duration: 0 };
            if (!isPrev) return item;
            if (!prevBackup) prevBackup = item;
          }
        } catch (_) {}
      }
      return prevBackup;
    };

    const tryV2 = async (mid) => {
      if (qqBlocked) return null;
      try {
        const d = await fetchJSON(`${base}?${new URLSearchParams({ mid, quality: qChain[0] || '8' })}`, 2200);
        let info = d?.data;
        if (Array.isArray(info)) info = info[0];
        if (info && info.url) {
          const url = toHttps(info.url);
          if (isIOS && /\.flac(\?|$)/i.test(url)) return null;
          const tag = info.quality || (/\.flac/i.test(url) ? '无损 FLAC' : '高音质');
          const isPrev = /试听/.test(String(tag)) || /\/RS02/i.test(url);
          return {
            url,
            qualityTag: isPrev ? '试听 30s' : tag,
            preview: isPrev,
            coverUrl: info.cover ? toHttps(info.cover) : '',
            duration: info.interval ? parseDuration(info.interval) : 0
          };
        }
      } catch (_) {}
      return null;
    };

    let picked = null;
    for (let mi = 0; mi < midsToTry.length; mi++) {
      const mid = midsToTry[mi];
      const r1 = await trySongLink(mid);
      if (r1 && !r1.preview) { picked = r1; break; }
      if (r1 && !picked) picked = r1;
      if (qqBlocked) break;
      if (mi === 0) {
        const r2 = await tryV2(mid);
        if (r2 && !r2.preview) { picked = r2; break; }
        if (r2 && !picked) picked = r2;
      }
    }
    if (qqBlocked) qqResolverBlockedUntil = Date.now() + 5 * 60 * 1000;

    if (picked) {
      cand.audioUrl = picked.url;
      cand.qualityTag = picked.qualityTag;
      cand.preview = !!picked.preview;
      if (picked.coverUrl && !cand.coverUrl) cand.coverUrl = picked.coverUrl;
      if (picked.duration && !cand.duration) cand.duration = picked.duration;
    }
    return cand.audioUrl;
  }

  // Native Android residential-IP fallback: Bilibili 192k AAC M4A (100% full-length, never 30s VIP)
  async function resolveBiliNativeFallback(track) {
    if (!isNativeApp() || !track || !track.title) return null;
    try {
      const mainArtist = String(track.artist || '').split(/[\/,&、，]|feat\.?/i)[0].trim();
      const q = (mainArtist && mainArtist !== '未知歌手' && mainArtist !== '自动匹配歌手') ? `${track.title} ${mainArtist}` : track.title;
      const sr = await fetch(`https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(q)}&page=1&page_size=5`, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', Referer: 'https://www.bilibili.com/' }
      });
      const sj = await sr.json();
      const hit = (sj?.data?.result || []).find(v => {
        const parts = String(v.duration || '').split(':').map(Number);
        const sec = parts.length === 2 ? parts[0] * 60 + parts[1] : 0;
        return v.bvid && sec >= 95 && sec <= 540;
      });
      if (!hit?.bvid) return null;
      const vj = await (await fetch(`https://api.bilibili.com/x/web-interface/view?bvid=${hit.bvid}`, { headers: { 'User-Agent': 'Mozilla/5.0' } })).json();
      const cid = vj?.data?.cid;
      if (!cid) return null;
      const pj = await (await fetch(`https://api.bilibili.com/x/player/playurl?bvid=${hit.bvid}&cid=${cid}&fnval=16`, {
        headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://www.bilibili.com/' }
      })).json();
      const auds = pj?.data?.dash?.audio || [];
      const chosen = [30280, 30232, 30216].map(id => auds.find(a => Number(a.id) === id)).find(Boolean) || auds[0];
      const allUrls = chosen ? [chosen.baseUrl, ...(chosen.backupUrl || [])].filter(Boolean) : [];
      const raw = allUrls.find(u => /bilivideo\.(?:com|cn)/i.test(u)) || allUrls[0] || '';
      if (!raw || !state.workerUrl) return null;
      return {
        source: 'qishui',
        sourceId: `bili:${hit.bvid}`,
        title: track.title,
        artist: track.artist,
        audioUrl: `${state.workerUrl.replace(/\/+$/, '')}/proxy?url=${encodeURIComponent(toHttps(raw))}`,
        qualityTag: 'B站 192k 完整版',
        preview: false,
        duration: Number(vj?.data?.duration || 0),
        meta: { bvid: hit.bvid }
      };
    } catch (_) {
      return null;
    }
  }

  function getJooxWorkerBase() {
    const ep = (state.sources.joox?.endpoint || '').trim().replace(/\/+$/, '');
    if (ep && !/apicx\.asia/i.test(ep) && isSafeHttpsEndpoint(ep)) return ep;
    if (state.workerUrl && isSafeHttpsEndpoint(state.workerUrl)) return state.workerUrl.replace(/\/+$/, '');
    return DEFAULT_WORKER_URL;
  }

  async function searchJoox(q, limit = 10) {
    const base = getJooxWorkerBase();
    try {
      const p = new URLSearchParams({ keywords: q, limit: String(limit) });
      const payload = await fetchJSON(`${base}/joox-search?${p}`, 4500);
      const rows = (payload?.code === 200 && Array.isArray(payload?.data?.songs)) ? payload.data.songs : [];
      if (rows.length) {
        return rows.slice(0, limit).map((x, idx) => ({
          source: 'joox',
          sourceId: String(x.songmid || x.id || idx + 1),
          title: x.name || x.title || '未知曲目',
          artist: x.artist || x.singer || '未知歌手',
          album: x.album || '',
          coverUrl: toHttps(x.cover || ''),
          duration: parseDuration(x.duration),
          audioUrl: '',
          meta: { provider: 'worker', query: q, rank: Number(x.rank || idx + 1) }
        }));
      }
    } catch (_) {}
    return [];
  }

  async function resolveJoox(cand) {
    const base = getJooxWorkerBase();
    const isIOS = document.documentElement.classList.contains('platform-ios');
    const wrapJooxProxy = rawUrl => {
      const u = toHttps(rawUrl);
      if (!u) return '';
      // Route HK JOOX streams through our Cloudflare Worker /proxy so Mainland China phones play without VPN
      const workerBase = (state.workerUrl || DEFAULT_WORKER_URL).replace(/\/+$/, '');
      if (workerBase && /joox\.com/i.test(u) && !u.includes('/proxy?')) {
        return `${workerBase}/proxy?url=${encodeURIComponent(u)}`;
      }
      return u;
    };
    const p = new URLSearchParams({
      q: cand.meta?.query || cand.title || '',
      n: String(cand.meta?.rank || 1),
      quality: isIOS ? '320' : state.quality,
      ios: isIOS ? '1' : '0'
    });
    const d0 = await fetchJSON(`${base}/joox-url?${p}`, 5000);
    const d = d0?.data || {};
    const url = toHttps(d.url || '');
    if (url && !(isIOS && /\.flac(\?|$)/i.test(url))) {
      const wrapped = wrapJooxProxy(url);
      if (await probeMediaUrl(wrapped, 2600)) {
        cand.audioUrl = wrapped;
        cand.preview = !!d.preview;
        cand.qualityTag = d.quality || (/\.flac/i.test(url) ? '无损 FLAC' : '320k MP3');
        if (d.lyric) cand.rawLrc = d.lyric;
        if (d.cover && !cand.coverUrl) cand.coverUrl = toHttps(d.cover);
        if (d.duration && !cand.duration) cand.duration = parseDuration(d.duration);
      }
    }
    return cand.audioUrl;
  }

  function mapAppleRows(payload) {
    const rows = Array.isArray(payload?.results) ? payload.results : [];
    return rows.filter(x => x.previewUrl).map(x => ({
      source: 'apple',
      sourceId: String(x.trackId),
      title: x.trackName || '未知曲目',
      artist: x.artistName || '未知歌手',
      album: x.collectionName || '',
      coverUrl: toHttps((x.artworkUrl100 || '').replace('100x100', '600x600')),
      duration: Math.round((x.trackTimeMillis || 30000) / 1000),
      audioUrl: toHttps(x.previewUrl),
      qualityTag: 'AAC 试听',
      preview: true,
      meta: {}
    }));
  }

  async function searchApple(q, limit = 10) {
    const workerBase = (state.workerUrl && isSafeHttpsEndpoint(state.workerUrl) ? state.workerUrl : DEFAULT_WORKER_URL).replace(/\/+$/, '');
    if (workerBase) {
      try {
        const payload = await fetchJSON(`${workerBase}/apple-search?${new URLSearchParams({ term: q, limit: String(limit), country: 'hk' })}`, 4500);
        const mapped = mapAppleRows(payload);
        if (mapped.length) return mapped;
      } catch (_) {}
    }
    const base = (state.sources.apple?.endpoint || '').trim();
    if (base && isSafeHttpsEndpoint(base) && !base.startsWith(workerBase)) {
      for (const c of ['hk', 'us']) {
        try {
          const payload = await fetchJSON(`${base}?${new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: String(limit), country: c })}`, 4500);
          const mapped = mapAppleRows(payload);
          if (mapped.length) return mapped;
        } catch (_) {}
      }
    }
    return [];
  }

  const SEARCHERS = { qq: searchQQ, joox: searchJoox, qishui: searchQishui, netease: searchNetease, apple: searchApple };
  const RESOLVERS = { qq: resolveQQ, joox: resolveJoox, qishui: resolveQishui, netease: resolveNetease };

  // =========================================================================
  // 6. SMART DEDUPLICATION ENGINE (1 Song = 1 Row, Multi-Source Failover Bag)
  // =========================================================================
  function dedupeAndMerge(rawCandidates) {
    const mergedList = [];
    const keyMap = new Map();

    // Sort raw candidates by preferred source priority first
    const ordered = rawCandidates.slice().sort((a, b) => SOURCE_ORDER.indexOf(a.source) - SOURCE_ORDER.indexOf(b.source));

    for (const c of ordered) {
      const tKey = foldText(c.title);
      const aKey = primaryArtistKey(c.artist);
      if (!tKey) continue;

      // Match either exact (title|artist) or same normalized title with overlapping artist
      let group = keyMap.get(`${tKey}|${aKey}`);
      if (!group) {
        group = mergedList.find(g => {
          if (g._tKey !== tKey) return false;
          if (!aKey || !g._aKey) return true;
          if (g._aKey.includes(aKey) || aKey.includes(g._aKey)) return true;
          // Catch residual Traditional/Simplified single-char surname overlap (e.g. 成龙 vs 成龍)
          if (aKey.length >= 2 && g._aKey.length >= 2 && aKey[0] === g._aKey[0]) return true;
          return false;
        });
      }

      if (!group) {
        group = {
          id: `merged:${tKey}:${aKey || 'any'}`,
          _tKey: tKey,
          _aKey: aKey,
          title: c.title,
          artist: c.artist,
          subtitle: c.album || '',
          coverUrl: c.coverUrl || '',
          duration: c.duration || 0,
          source: c.source,
          sourceName: SOURCE_LABELS[c.source] || c.source,
          isRemote: true,
          candidates: [c],
          activeCandidateIndex: 0,
          audioUrl: c.audioUrl || '',
          note: c.album ? `专辑：${c.album}` : '多音源自动容灾护航'
        };
        mergedList.push(group);
        keyMap.set(`${tKey}|${aKey}`, group);
      } else {
        // Avoid duplicate from same source inside one merged track
        if (!group.candidates.some(x => x.source === c.source)) {
          group.candidates.push(c);
        }
        if (!group.coverUrl && c.coverUrl) group.coverUrl = c.coverUrl;
        if (!group.duration && c.duration) group.duration = c.duration;
        if (!group.subtitle && c.album) group.subtitle = c.album;
      }
    }

    // Rank songs that appear across more sources higher (more authentic hits)
    return mergedList.sort((a, b) => b.candidates.length - a.candidates.length);
  }

  async function searchAllMerged(q, perSourceLimit = 8, onPartial = null, onlySources = null) {
    const enabled = (Array.isArray(onlySources) && onlySources.length ? onlySources : SOURCE_ORDER).filter(id => state.sources[id]?.enabled);
    const collected = [];
    // 用户没主动搜「伴奏/纯音乐/铃声/DJ版…」时，过滤掉这类非原曲版本：
    // 否则 QQ/酷狗常把《XX（电影插曲）[伴奏]》排在第一行，点进去就变成伴奏，像“点了变成别的歌”。
    const askedSpecial = /伴奏|纯音乐|instrumental|karaoke|卡拉ok|消音|铃声|片段|串烧|dj版/i.test(String(q || ''));
    const filterVariants = list => askedSpecial ? list : (Array.isArray(list) ? list.filter(t => t && !isLikelyInstrumentalTitle(t.title || '')) : []);
    await Promise.all(enabled.map(async src => {
      try {
        const rows = await SEARCHERS[src](q, perSourceLimit);
        if (Array.isArray(rows) && rows.length) {
          collected.push(...rows);
          if (typeof onPartial === 'function') {
            try { const part = filterVariants(dedupeAndMerge(collected.slice())); if (part.length) onPartial(part, src); } catch (_) {}
          }
        }
      } catch (_) {}
    }));
    return filterVariants(dedupeAndMerge(collected));
  }

  // =========================================================================
  // 7. DAILY RECOMMENDATIONS (Pre-resolved Static Snapshot + Date-Seeded Pool)
  // =========================================================================
  let feedCatalogCache = { at: 0, tracks: [] };

  async function loadFeedCatalog(force = false) {
    if (!force && feedCatalogCache.tracks.length && Date.now() - feedCatalogCache.at < 180000) {
      return feedCatalogCache.tracks;
    }
    const v = Math.floor(Date.now() / 300000);
    const urls = [];
    if (state.workerUrl && isSafeHttpsEndpoint(state.workerUrl)) {
      urls.push(`${state.workerUrl.replace(/\/+$/, '')}/feed-catalog`);
    }
    urls.push(`${FEED_CATALOG_URL}?v=${v}`);
    for (const targetUrl of urls) {
      try {
        const data = await fetchJSON(targetUrl, 4500);
        const now = Math.floor(Date.now() / 1000);
        const raw = Array.isArray(data?.tracks) ? data.tracks : [];
        const valid = raw.filter(t => t && t.title && (!t.duration || Number(t.duration) >= 75)).map(t => {
          const expired = t.expireAt && Number(t.expireAt) <= now + 30;
          return expired ? Object.assign({}, t, { audioUrl: '', expireAt: 0 }) : t;
        });
        if (valid.length >= 4) {
          feedCatalogCache = { at: Date.now(), tracks: valid };
          return valid;
        }
      } catch (_) {}
    }
    return [];
  }

  function getTodaySeed() {
    const d = new Date();
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function applyFeedSnapshotToDaily(snapTracks) {
    if (!Array.isArray(snapTracks) || snapTracks.length < 4) return false;
    const seed = getTodaySeed() + state.dailyOffset * 7;
    let pool = snapTracks.slice();
    let s = seed;
    const startShuffle = 0;
    for (let i = pool.length - 1; i > startShuffle; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = startShuffle + (s % (i - startShuffle + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.dailyTracks = pool.map(item => {
      const id = `daily:${foldText(item.title)}:${foldText(item.artist)}`;
      const src = item.source || 'qq';
      const cand = {
        source: src,
        sourceId: String(item.sourceId || item.id || id),
        title: item.title,
        artist: item.artist,
        album: item.album || '',
        coverUrl: toHttps(item.coverUrl || ''),
        duration: Number(item.duration || 0),
        audioUrl: toPageProto(item.audioUrl || ''),
        qualityTag: item.qualityTag || '320k',
        preview: false,
        meta: Object.assign({}, item.meta || {}, { feedExpireAt: Number(item.expireAt || 0) })
      };
      const track = {
        id,
        title: item.title,
        artist: item.artist,
        subtitle: item.tag || item.album || '每日精选',
        tag: item.tag || '完整版',
        isDaily: true,
        isRemote: true,
        source: src,
        sourceName: SOURCE_LABELS[src] || src,
        coverUrl: cand.coverUrl,
        duration: cand.duration,
        _expectedDuration: cand.duration,
        audioUrl: cand.audioUrl,
        qualityTag: cand.qualityTag,
        feedExpireAt: Number(item.expireAt || 0),
        candidates: [cand],
        activeCandidateIndex: 0,
        note: `声匣随听 · ${item.tag || '完整版'} · 0ms 秒切`
      };
      return registerRemote(track) || track;
    });
    if (state.feedIndex >= state.dailyTracks.length) state.feedIndex = 0;
    if (state.playContext === 'daily' && (!state.queue.length || state.queue.every(id => id.startsWith('daily:')))) {
      state.queue = state.dailyTracks.map(t => t.id);
    }
    renderFeedCard();
    // 注意：不再用第二个 <audio>（standbyAudio）预加载音频。iOS 锁屏 Now Playing 会绑定到
    // 实际发声的媒体元素，页面里同时存在多个加载了歌曲的 <audio> 时，切槽位后系统小组件
    // 可能仍绑定在旧元素上（显示暂停但音乐在播，点小组件直接把声音按没）。全站远程播放
    // 统一只用一个常驻 <audio> 元素，预加载只做 URL 解析，不创建第二个媒体元素。
    return true;
  }

  // -------------------------------------------------------------------------
  // 7b. 随听 3.0 — 默认（汽水实时流）/ 熟悉（自有歌单）/ 新鲜（没听过的新歌）
  // -------------------------------------------------------------------------
  const FRESH_KEYWORDS = ['热门新歌', '新歌推荐', '抖音热歌', '华语新歌', '情歌 新歌', 'R&B 新歌', '民谣 新歌', '说唱 新歌', '粤语 新歌', '治愈 新歌', '现场版', '翻唱'];
  const FEED_MODE_LABELS = { default: '默认', familiar: '熟悉', fresh: '新鲜' };

  function feedTrackKey(t) {
    return `${foldText(t?.title || '')}|${foldText(t?.artist || '')}`;
  }

  function isDislikedTrack(t) {
    if (!t) return false;
    const k = feedTrackKey(t);
    return state.dislikedKeys.includes(k) || state.dislikedKeys.includes(t.id);
  }

  function libraryFeedKeys() {
    const set = new Set();
    const addId = id => { const t = getTrackById(id); if (t) set.add(feedTrackKey(t)); };
    state.favorites.forEach(addId);
    state.playlists.forEach(p => (p.tracks || []).forEach(addId));
    state.history.forEach(h => addId(h.id));
    return set;
  }

  function feedTrackFromCandidate(cand, tag = '汽水推荐') {
    const id = `daily:${foldText(cand.title)}:${foldText(cand.artist)}`;
    const existing = state.remote[id];
    const reuse = existing && existing.source === 'qishui' && existing.audioUrl && existing.qualityTag;
    const track = {
      id,
      title: cand.title,
      artist: cand.artist,
      subtitle: cand.album || tag,
      tag,
      isDaily: true,
      isRemote: true,
      source: 'qishui',
      sourceName: '汽水音乐',
      coverUrl: cand.coverUrl || (existing && existing.coverUrl) || '',
      duration: cand.duration || (existing && existing.duration) || 0,
      _expectedDuration: cand.duration || (existing && existing.duration) || 0,
      audioUrl: reuse ? existing.audioUrl : '',
      qualityTag: reuse ? existing.qualityTag : '',
      feedExpireAt: reuse ? (existing.feedExpireAt || 0) : 0,
      candidates: [cand],
      activeCandidateIndex: 0,
      note: `声匣随听 · ${tag}`
    };
    return registerRemote(track) || track;
  }

  // 预解析快照里的经典曲目 → 「MV 视频」动态画面卡片
  function feedTrackFromCatalog(item, mvUrl) {
    const id = `daily:${foldText(item.title)}:${foldText(item.artist)}`;
    const src = item.source || 'qq';
    const nowSec = Math.floor(Date.now() / 1000);
    const expired = item.expireAt && Number(item.expireAt) <= nowSec + 30;
    const cand = {
      source: src,
      sourceId: String(item.sourceId || item.id || id),
      title: item.title,
      artist: item.artist,
      album: item.album || '',
      coverUrl: toHttps(item.coverUrl || ''),
      duration: Number(item.duration || 0),
      audioUrl: expired ? '' : toPageProto(item.audioUrl || ''),
      qualityTag: expired ? '' : (item.qualityTag || '320k'),
      preview: false,
      meta: Object.assign({}, item.meta || {}, { feedExpireAt: Number(item.expireAt || 0) })
    };
    const track = {
      id,
      title: item.title,
      artist: item.artist,
      subtitle: 'MV 视频',
      tag: 'MV 视频',
      isDaily: true,
      isRemote: true,
      source: src,
      sourceName: SOURCE_LABELS[src] || src,
      coverUrl: cand.coverUrl,
      duration: cand.duration,
      _expectedDuration: cand.duration,
      audioUrl: cand.audioUrl,
      qualityTag: cand.qualityTag,
      feedExpireAt: Number(item.expireAt || 0),
      candidates: [cand],
      activeCandidateIndex: 0,
      mvUrl,
      note: '声匣随听 · MV 动态画面'
    };
    return registerRemote(track) || track;
  }

  let qishuiFeedBucketCursor = 0;
  let freshKeywordCursor = 0;

  async function fetchQishuiRadioBucket(count) {
    const base = getQishuiBase();
    const d = await fetchJSON(`${base}/radio/tracks?count=${count}`, 8500, qishuiHeaders());
    return mapQishuiRawList(d?.data?.tracks || d?.tracks || []);
  }

  // 汽水实时推荐流：轮换两个独立缓存桶（约 20 首 / 10 首），每批返回都不同
  async function fetchQishuiRadioBatches() {
    const counts = [40, 10];
    const out = [];
    for (let i = 0; i < 2; i++) {
      const c = counts[(qishuiFeedBucketCursor + i) % 2];
      try {
        const rows = await fetchQishuiRadioBucket(c);
        out.push(...rows);
      } catch (_) {}
      if (out.length >= 6) break;
    }
    qishuiFeedBucketCursor++;
    return out;
  }

  async function buildQishuiFeed(mode, want = 16) {
    const isFresh = mode === 'fresh';
    const seenList = isFresh ? state.freshSeen : state.feedSeen;
    const seenSet = new Set(seenList);
    const libKeys = isFresh ? libraryFeedKeys() : new Set();
    const picked = [];
    const pickedKeys = new Set();
    const accept = cand => {
      if (!cand || !cand.title || !cand.sourceId) return false;
      const k = feedTrackKey(cand);
      if (!k || pickedKeys.has(k) || seenSet.has(k) || libKeys.has(k) || isDislikedTrack(cand)) return false;
      pickedKeys.add(k);
      picked.push(cand);
      return true;
    };

    // 1) 汽水实时推荐（/radio/tracks → 汽水开放平台推荐流，实时、两桶轮换）
    try {
      const radio = await fetchQishuiRadioBatches();
      for (const c of radio) { if (picked.length >= want) break; accept(c); }
    } catch (_) {}

    // 2) 本批不够时，用汽水搜索热词继续补新歌（同名不重复，跨天自动轮换）
    if (picked.length < want) {
      const attempts = Math.min(4, FRESH_KEYWORDS.length);
      for (let i = 0; i < attempts && picked.length < want; i++) {
        const kw = FRESH_KEYWORDS[(freshKeywordCursor + i) % FRESH_KEYWORDS.length];
        try {
          const rows = await searchQishui(kw, 15);
          rows.forEach(accept);
        } catch (_) {}
      }
      freshKeywordCursor = (freshKeywordCursor + attempts) % FRESH_KEYWORDS.length;
    }

    const keys = picked.map(c => feedTrackKey(c));
    if (keys.length) {
      if (isFresh) state.freshSeen = [...new Set([...state.freshSeen, ...keys])].slice(-600);
      else state.feedSeen = [...new Set([...state.feedSeen, ...keys])].slice(-600);
      persistState();
    }
    return picked.map(c => feedTrackFromCandidate(c, isFresh ? '新鲜发现' : '汽水推荐'));
  }

  function buildFamiliarFeed() {
    const entries = [];
    const usedIds = new Set();
    const add = (id, tag) => {
      if (!id || usedIds.has(id)) return;
      const t = getTrackById(id);
      if (!t || isDislikedTrack(t)) return;
      usedIds.add(id);
      entries.push(Object.assign({}, t, {
        id: t.id,
        tag: tag || '我的歌单',
        subtitle: t.album || tag || '熟悉的歌',
        note: `声匣随听 · 熟悉 · ${tag || '我的歌单'}`
      }));
    };
    state.favorites.forEach(id => add(id, '我的喜爱'));
    const pls = state.playlists.filter(p => (p.tracks || []).length);
    for (let i = 0, more = pls.length > 0; more; i++) {
      more = false;
      pls.forEach(p => {
        const id = p.tracks[i];
        if (id) { more = true; add(id, p.name); }
      });
    }
    state.history.forEach(h => add(h.id, '最近播放'));
    return entries;
  }

  // 兼容兜底：汽水接口不可用时退回预解析快照 / 本地精选池
  function buildFallbackFeed() {
    if (feedCatalogCache.tracks.length >= 4 && applyFeedSnapshotToDaily(feedCatalogCache.tracks)) return;
    const seed = getTodaySeed() + state.dailyOffset * 7;
    const pool = DAILY_POOL.slice();
    let s = seed;
    for (let i = pool.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = s % (i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.dailyTracks = pool.map(item => {
      const id = `daily:${foldText(item.title)}:${foldText(item.artist)}`;
      const cached = state.remote[id];
      return Object.assign({
        id, title: item.title, artist: item.artist, subtitle: item.tag, tag: item.tag,
        isDaily: true, isRemote: true, source: 'auto', sourceName: '自动换源',
        coverUrl: cached?.coverUrl || '', duration: cached?.duration || 0,
        candidates: cached?.candidates || [], activeCandidateIndex: 0,
        note: `随听推荐 · ${item.tag}`
      }, cached || {});
    });
    state.feedIndex = 0;
    renderFeedCard();
  }

  // ---------- 默认流里的「MV 视频」动态画面卡片（内置动态封面视频库 mv/mv_catalog.json，静音循环播放） ----------
  let mvPoolCache = null;

  async function buildMvPool() {
    if (mvPoolCache) return mvPoolCache;
    try {
      const raw = JSON.parse(localStorage.getItem('sonora_mv_pool_v1') || 'null');
      if (raw && Date.now() - raw.at < 12 * 3600 * 1000 && Array.isArray(raw.items) && raw.items.length) {
        mvPoolCache = raw.items;
        return mvPoolCache;
      }
      if (raw && raw.items && raw.items.length && raw.from === 'itunes') localStorage.removeItem('sonora_mv_pool_v1');
    } catch (_) {}
    try {
      const d = await fetchJSON('./mv_catalog.json', 4500);
      const base = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');
      const items = (d?.items || [])
        .filter(x => x && x.title && x.video)
        .map(x => ({
          title: x.title,
          artist: x.artist || '',
          mvUrl: /^https?:/i.test(x.video) ? x.video : base + String(x.video).replace(/^\.?\//, '')
        }));
      if (items.length) {
        mvPoolCache = items;
        try { localStorage.setItem('sonora_mv_pool_v1', JSON.stringify({ at: Date.now(), from: 'catalog', items })); } catch (_) {}
      }
    } catch (_) {}
    return mvPoolCache || [];
  }

  // 往默认流里每 4 首穿插 1 首「MV 视频」卡片（同步使用已就绪的 MV 池；池未就绪不会阻塞首页渲染）
  function injectMvCardsFromPool(tracks) {
    const pool = mvPoolCache || [];
    if (!pool.length || !tracks.length) return tracks;
    const used = new Set(tracks.map(t => feedTrackKey(t)));
    const out = [];
    let cursor = (Number(state.mvCursor) || 0) % pool.length;
    let injected = 0;
    tracks.forEach((t, i) => {
      out.push(t);
      if ((i + 1) % 4 !== 0) return;
      for (let k = 0; k < pool.length; k++) {
        const cand = pool[(cursor + k) % pool.length];
        const key = feedTrackKey(cand);
        if (used.has(key) || isDislikedTrack(cand)) continue;
        const catalogItem = feedCatalogCache.tracks.find(x => feedTrackKey(x) === key);
        if (!catalogItem) continue;
        used.add(key);
        cursor = (cursor + k + 1) % pool.length;
        out.push(feedTrackFromCatalog(catalogItem, cand.mvUrl));
        injected++;
        break;
      }
    });
    if (injected) state.mvCursor = cursor;
    return injected ? out : tracks;
  }

  function applyMvInjectionAfterBuild(seq) {
    const finish = () => {
      if (seq !== feedBuildSeq || state.feedMode !== 'default' || !state.dailyTracks.length) return;
      const out = injectMvCardsFromPool(state.dailyTracks);
      if (out === state.dailyTracks) return;
      state.dailyTracks = out;
      if (state.playContext === 'daily' && state.queue.every(id => id.startsWith('daily:'))) state.queue = state.dailyTracks.map(t => t.id);
      renderFeedCard();
    };
    const ready = () => {
      if (feedCatalogCache.tracks.length < 4) {
        loadFeedCatalog(true).then(finish).catch(() => {});
      } else finish();
    };
    if (mvPoolCache) { ready(); return; }
    buildMvPool().then(ready).catch(() => {});
  }

  let feedBuildSeq = 0;

  async function buildDailyList(opts = {}) {
    const seq = ++feedBuildSeq;
    const mode = state.feedMode || 'default';
    state.feedLoading = true;
    state.feedMoreLoading = false;
    state.feedIndex = 0;
    if (mode !== 'familiar' && !opts.keepList) state.dailyTracks = [];
    renderFeedCard();
    let list = [];
    try {
      if (mode === 'familiar') list = buildFamiliarFeed();
      else list = await buildQishuiFeed(mode, opts.want || 16);
    } catch (_) {}
    if (seq !== feedBuildSeq) return;
    state.feedLoading = false;
    if (list.length) {
      state.dailyTracks = list;
      // 当前曲（恢复出来的/切歌中的/用户刚点的）必须留在随听上下文里；
      // 不论恢复会话和随听接口谁先返回，都把队列对齐到新每日列表，避免上一首/下一首乱跳回旧歌。
      if (state.currentTrackId) {
        const curIdx = state.dailyTracks.findIndex(t => t.id === state.currentTrackId);
        const fromOldDaily = state.playContext === 'daily' && (state._restoredTrackId === state.currentTrackId
          || state.queue.every(id => id === state.currentTrackId || state.dailyTracks.some(t => t.id === id)));
        if (curIdx < 0 && fromOldDaily) ensureCurrentInDailyContext();
        else if (curIdx >= 0) state.feedIndex = curIdx;
        if (fromOldDaily) state.queue = state.dailyTracks.map(t => t.id);
        state._restoredTrackId = null;
      }
    } else if (mode === 'familiar') {
      state.dailyTracks = [];
    } else {
      // 汽水接口异常：退回预解析快照，避免空白
      try { if (feedCatalogCache.tracks.length < 4) await loadFeedCatalog(true); } catch (_) {}
      if (seq !== feedBuildSeq) return;
      buildFallbackFeed();
      return;
    }
    if (!state.currentTrackId) state.feedIndex = 0;
    if (state.playContext === 'daily' && (state.queue.length === 0 || (state.queue.every(id => id.startsWith('daily:')) && !state.currentTrackId))) {
      state.queue = state.dailyTracks.map(t => t.id);
    } else if (state.currentTrackId && !state.queue.includes(state.currentTrackId)) {
      state.queue.unshift(state.currentTrackId);
    }
    renderFeedCard();
    if (mode === 'default' && state.dailyTracks.length) applyMvInjectionAfterBuild(seq);
    // 后台只预热后面 3 首的音源地址（不创建第二个音频元素）
    prewarmFeedAhead();
  }

  // 滑到本批底部前自动拉新（默认 / 新鲜）
  let feedMorePromise = null;
  async function ensureFeedMore(force = false) {
    // 预取还在路上时，直接等它完成（滑到底自动等待新歌，不会绕回开头）
    if (feedMorePromise) { try { await feedMorePromise; } catch (_) {} return; }
    if (state.feedLoading) return;
    const mode = state.feedMode;
    if (mode === 'familiar') return;
    if (!force) {
      if (!state.dailyTracks.length) return;
      if (state.feedIndex < state.dailyTracks.length - 4) return;
    }
    state.feedMoreLoading = true;
    updateFeedSwipeHint();
    feedMorePromise = (async () => {
      try {
        const more = await buildQishuiFeed(mode, mode === 'fresh' ? 12 : 16);
        if (mode !== state.feedMode || !more.length) return;
        const have = new Set(state.dailyTracks.map(t => t.id));
        const fresh = more.filter(t => !have.has(t.id));
        if (!fresh.length) return;
        state.dailyTracks.push(...fresh);
        if (state.playContext === 'daily' && state.queue.every(id => id.startsWith('daily:'))) state.queue = state.dailyTracks.map(t => t.id);
        renderFeedCard();
      } catch (_) {}
    })();
    try { await feedMorePromise; } finally {
      feedMorePromise = null;
      state.feedMoreLoading = false;
      updateFeedSwipeHint();
    }
  }

  function updateFeedSwipeHint() {
    const el = $('feed-swipe-hint');
    if (!el) return;
    if (state.feedMoreLoading) el.textContent = '正在加载更多新歌…';
    else if (state.feedMode === 'familiar') el.textContent = '来自你的歌单';
    else if (state.feedMode === 'fresh') el.textContent = '上滑发现新歌';
    else el.textContent = '上滑下一首';
  }

  // =========================================================================
  // 8. DUAL-CHANNEL AUDIO ENGINE + AUTOMATIC SOURCE FAILOVER
  // =========================================================================
  let audioCtx = null, masterGain = null, analyser = null, bassFilter = null, trebleFilter = null;
  let waAudio = null, waSource = null, plainAudio = null, activeAudio = null, activeSrc = '';
  let vizRaf = null;
  let switchingSrc = false;
  const deadUrls = new Map();
  const DEAD_URL_TTL = 30 * 60 * 1000;
  function markDeadUrl(u) { if (u) deadUrls.set(u, Date.now()); }
  function isDeadUrl(u) {
    if (!u) return false;
    const at = deadUrls.get(u);
    if (!at) return false;
    if (Date.now() - at > DEAD_URL_TTL) { deadUrls.delete(u); return false; }
    return true;
  }

  function isShortPreviewDuration(actualSec, expectedSec = 0) {
    const dur = Number(actualSec || 0);
    const exp = Number(expectedSec || 0);
    if (!(dur >= 18) || dur > 62) return false;
    return !exp || exp >= 75 || (dur >= 25 && dur <= 48);
  }

  function isCandidatePreview(cand, url, track) {
    if (!cand || !url) return false;
    if (cand.source === 'apple' || cand.preview === true || cand._isShortPreview === true) return true;
    if (/试听|preview|30s|60s/i.test(String(cand.qualityTag || ''))) return true;
    if (/\/RS02/i.test(String(url))) return true;
    const expected = Number(track?._expectedDuration || track?.duration || 0);
    const candDur = Number(cand.duration || 0);
    if (isShortPreviewDuration(candDur, expected)) return true;
    return false;
  }

  function ensureAudioCtx() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
      bassFilter = audioCtx.createBiquadFilter();
      bassFilter.type = 'lowshelf';
      bassFilter.frequency.value = 180;

      trebleFilter = audioCtx.createBiquadFilter();
      trebleFilter.type = 'highshelf';
      trebleFilter.frequency.value = 3200;

      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;

      masterGain = audioCtx.createGain();
      masterGain.gain.value = state.muted ? 0 : state.volume;

      bassFilter.connect(trebleFilter);
      trebleFilter.connect(analyser);
      analyser.connect(masterGain);
      masterGain.connect(audioCtx.destination);
      applyEqPreset(state.eqPreset);
    }
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  }

  function applyEqPreset(preset) {
    state.eqPreset = preset;
    if ($('eq-select')) $('eq-select').value = preset;
    if ($('modal-eq-select')) $('modal-eq-select').value = preset;
    if (bassFilter && trebleFilter && audioCtx) {
      const map = { flat: [0, 0], vinyl: [3.5, -2.5], jazz: [2.0, 2.5], midnight: [6.0, -1.5] };
      const [b, t] = map[preset] || [0, 0];
      bassFilter.gain.setTargetAtTime(b, audioCtx.currentTime, 0.08);
      trebleFilter.gain.setTargetAtTime(t, audioCtx.currentTime, 0.08);
    }
    persistState();
  }

  const SILENT_WAV = 'data:audio/wav;base64,UklGRmQfAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YUAfAACAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgA==';

  // ---- 等长无声 WAV：暂停保活时让 <audio> 自己的时长/进度就是真实歌曲的时长/暂停点 ----
  // v42 用 1 秒 WAV 虽然占住了音频会话（不再被 QQ 音乐抢锁屏），但 iOS Now Playing 会直接读
  // 正在播放元素的 duration/currentTime，于是暂停后进度在正确值（0:04/-0:56）与 WAV 的
  // 0:00/-1:00 之间来回跳，最后停在 0:00/-1:00。这里按实际音频时长生成 8kHz/8bit/mono 全零 WAV，
  // 并把元素 currentTime 设到暂停点；这样无论系统读 MediaSession 还是读元素本身，进度都一致。
  const silentWavUrlCache = new Map();
  function getSilentWavBlobUrl(durationSec) {
    const dur = Math.max(2, Math.min(1800, Math.round(Number(durationSec) || 60)));
    if (silentWavUrlCache.has(dur)) return silentWavUrlCache.get(dur);
    const sr = 8000, dataLen = dur * sr, buf = new ArrayBuffer(44 + dataLen), dv = new DataView(buf);
    const wr = (o, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(o + i, str.charCodeAt(i)); };
    wr(0, 'RIFF'); dv.setUint32(4, 36 + dataLen, true); wr(8, 'WAVE'); wr(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr, true); dv.setUint16(32, 1, true); dv.setUint16(34, 8, true);
    wr(36, 'data'); dv.setUint32(40, dataLen, true);
    new Uint8Array(buf, 44).fill(0x80); // 8-bit PCM 的静音样本是 0x80，体积 1 字节/秒*8000
    let url = '';
    try { url = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' })); } catch (_) { url = SILENT_WAV; }
    if (silentWavUrlCache.size >= 3) {
      const oldestKey = silentWavUrlCache.keys().next().value;
      const oldUrl = silentWavUrlCache.get(oldestKey);
      silentWavUrlCache.delete(oldestKey);
      try { if (oldUrl && oldUrl !== url && oldUrl !== SILENT_WAV) URL.revokeObjectURL(oldUrl); } catch (_) {}
    }
    silentWavUrlCache.set(dur, url);
    return url;
  }
  let audioUnlocked = false;
  let playStallTimer = null;

  function clearPlayStallTimer() {
    if (playStallTimer) { clearTimeout(playStallTimer); playStallTimer = null; }
  }

  function unlockMobileAudio(willPlaySync = false) {
    try {
      // 不再播放静音 WAV 去“解锁”：静音片段自然播完会触发 ended，反而让 WebKit 关闭音频会话；
      // 远程流只走同一个常驻 <audio> 元素，由用户点播/锁屏播放动作直接 play()。
      if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    } catch (_) {}
  }

  function triggerSourceFailover(cur, reason = '', expectedEpoch = null) {
    if (expectedEpoch !== null && expectedEpoch !== state.playToken) return false;
    if (cur && state.currentTrackId && cur.id !== state.currentTrackId) return false;
    clearPlayStallTimer();
    const failStop = msg => {
      if (expectedEpoch !== null && expectedEpoch !== state.playToken) return false;
      state.isPlaying = false;
      state._startInFlight = false;
      state._resolving = false;
      clearPlayStallTimer();
      setAudioLoadingUI(false);
      try { if (activeAudio && !activeAudio._silentPaused) { activeAudio._expectedPause = true; activeAudio.pause(); } } catch (_) {}
      syncMediaSessionState(true);
      renderTransportUI();
      persistPlaybackSnapshot(true);
      showToast(msg || '当前歌曲暂无可播音源，请换一首或手动换源');
      return false;
    };
    try { if (activeAudio && !activeAudio._silentPaused) activeAudio.muted = true; } catch (_) {}
    const brokenUrl = activeSrc || cur?.audioUrl || '';
    if (brokenUrl && brokenUrl !== SILENT_WAV) markDeadUrl(brokenUrl);
    if (cur && cur.isRemote && Array.isArray(cur.candidates)) {
      const failedCand = cur.candidates[cur.activeCandidateIndex || 0];
      if (failedCand) {
        failedCand.audioUrl = '';
        failedCand._bad = true;
        failedCand._isShortPreview = false;
      }
      cur.audioUrl = '';
      delete cur.feedExpireAt;
      prewarmCache.delete(cur.id);
      const tryCount = cur._failoverCount || 0;
      if (tryCount >= 3) return failStop('当前歌曲暂无可播音源，请换一首或手动换源');
      cur._failoverCount = tryCount + 1;
      // 找下一个还没失败过的候选（不只看相邻，避免在死源之间来回跳）
      const nextIdx = cur.candidates.findIndex((c, i) => i !== (cur.activeCandidateIndex || 0) && c && !c._bad && !c._isShortPreview);
      if (nextIdx >= 0) {
        cur.activeCandidateIndex = nextIdx;
        const nextSrc = SOURCE_LABELS[cur.candidates[nextIdx].source] || '备用音源';
        showToast(`${reason || '当前音源不可用'}，已自动切换至 ${nextSrc}…`);
        state.isPlaying = true;
        startAudioForTrack(cur, true, null, true);
        return true;
      }
      // 全部候选都失败：只允许清空 _bad 重新跨平台匹配一次，且受 3 次上限保护，绝不再无限搜源
      if (!cur._reexpandedMissing) {
        cur._reexpandedMissing = true;
        cur._expanded = false;
        cur._titleExpanded = false;
        cur.candidates.forEach(c => { if (c) { c._bad = false; c._isShortPreview = false; } });
        cur.activeCandidateIndex = 0;
        showToast(`${reason || '当前音源不可用'}，正在重新匹配可用音源…`);
        state.isPlaying = true;
        startAudioForTrack(cur, true, null, true);
        return true;
      }
    }
    return failStop('当前歌曲暂无可播音源，请换一首或手动换源');
  }

  // 自然播完回绕检测：loop=true 防止 iOS 关掉音频会话，但部分 WebKit 版本回绕时不派发 seeking，
  // 或 timeupdate(0s) 先于 seeking 到达把 _lastGoodTime 覆盖成 0。三个采样点（seeking/timeupdate/rAF）
  // 都必须在覆盖 _lastGoodTime 之前调用本函数，才能在任何模式切换下可靠触发“播完→下一首/单曲重播”。
  function isNaturalLoopWrap(from, to) {
    return from > 3 && to < 2.5 && from - to > 2;
  }

  function tryHandleNaturalLoop(el, from, to) {
    if (!el || el !== activeAudio || activeSrc === SILENT_WAV || el._silentPaused) return false;
    if (state.playMode === 'single') return false;
    if (!isNaturalLoopWrap(from, to)) return false;
    if (el._naturalLoopHandled) return true;
    el._naturalLoopHandled = true;
    el._manualSeek = false;
    el._manualSeekTarget = null;
    // 先 pause 保住音频会话，再切歌（后台定时器会被延迟，直接在当前事件栈里处理）
    if (!el.paused) el._expectedPause = true;
    try { el.pause(); } catch (_) {}
    state.currentTime = 0;
    handleTrackEnd();
    return true;
  }

  function bindAudioEvents(el) {
    const isActiveReal = () => !switchingSrc && el === activeAudio && activeSrc && activeSrc !== SILENT_WAV
      && (!el._playEpoch || el._playEpoch === state.playToken);
    el._manualSeek = false;
    el._manualSeekTarget = null;
    el._lastGoodTime = 0;
    el._naturalLoopHandled = false;
    el.addEventListener('ended', () => {
      if (!isActiveReal()) return;
      if (el._silentPaused) {
        // 静音暂停期间元素即使走到结尾也保持暂停态，不自动切歌；恢复播放时按保存位置重新 play
        try { el.muted = true; el.volume = 0; } catch (_) {}
        syncMediaSessionState(true);
        renderTransportUI();
        return;
      }
      handleTrackEnd();
    });
    // iOS 独立模式：loop=true 让音频永不自然 ended；自然回绕到 0 时在同一事件里立即切下一首
    el.addEventListener('seeking', () => {
      if (!isActiveReal()) return;
      const to = Number(el.currentTime) || 0;
      // 静音暂停期间元素仍在后台走时间/循环，不触发自动切歌，也不更新界面进度
      if (el._silentPaused) { el._manualSeek = false; el._lastGoodTime = to; return; }
      if (el._manualSeek) {
        const dur = Number(el.duration) || 0;
        const tgt = Number(el._manualSeekTarget);
        el._manualSeek = false;
        el._manualSeekTarget = null;
        // 用户把进度条拖到最末尾：浏览器可能直接回绕到 0，这仍然算“播完了”，
        // 必须按当前播放模式切下一首/单曲重播，不能当成普通手动 seek 把回绕吞掉。
        if (dur > 3 && Number.isFinite(tgt) && tgt >= dur - 2 && to < 2.5) {
          el._lastGoodTime = dur;
          tryHandleNaturalLoop(el, dur, to);
          return;
        }
        el._lastGoodTime = (dur > 3 && to >= dur - 2) ? dur : to;
        return;
      }
      const from = Number(el._lastGoodTime) || 0;
      el._lastGoodTime = to;
      tryHandleNaturalLoop(el, from, to);
    });
    el.addEventListener('pause', () => {
      if (!isActiveReal()) return;
      // 换源/load() 触发的旧暂停事件不是用户暂停，忽略
      if (el._loadingNewSrc) { el._expectedPause = false; return; }
      // 音频已经重新 play() 时才到达的旧 pause 事件不是真实暂停（顺手清掉遗留标记）
      if (!el.paused) { el._expectedPause = false; return; }
      // 本页主动 pause（锁屏点暂停、切歌回绕）已经更新过 UI，不重复处理
      if (el._expectedPause) { el._expectedPause = false; return; }
      if (el.ended) return;
      if (!state.isPlaying) {
        // 系统侧已暂停但页面状态不是暂停态：以真实音频为准对齐，避免 UI 假播放
        stopPlaybackFrameLoop();
        syncMediaSessionState(true);
        renderTransportUI();
        return;
      }
      // 系统/锁屏/耳机或来电打断导致音频真的停了：立即以 paused 对齐 UI 与锁屏小组件，
      // 绝不能忽略（旧逻辑用 1.5s 时间窗跳过 pause 事件，正是“界面还在播放、进度不动没声音”的来源）
      state.isPlaying = false;
      stopPlaybackFrameLoop();
      persistPlaybackSnapshot(true);
      syncMediaSessionState(true);
      renderTransportUI();
      // 只有音频会话明确处于 interrupted（来电/闹钟/Siri）才准备自动续播；
      // 锁屏手动暂停、拔耳机等保持暂停，不莫名其妙自己响起来
      state._shouldResumeAfterInterrupt = !!state._audioSessionInterrupted;
      clearTimeout(state._interruptGuardTimer);
      if (state._shouldResumeAfterInterrupt) {
        state._interruptGuardTimer = setTimeout(() => {
          if (state._audioSessionInterrupted) return;
          state._shouldResumeAfterInterrupt = false;
        }, 1200);
      }
    });
    el.addEventListener('playing', () => {
      if (!isActiveReal()) return;
      if (el._silentPaused) {
        try { el.muted = true; el.volume = 0; } catch (_) {}
        return;
      }
      audioUnlocked = true;
      el._loadingNewSrc = false;
      el._expectedPause = false;
      el._bgPlayRetries = 0;
      // 只要音频真的开始/恢复出声，state 必须以实际播放为准（防止 state=false 而音乐在播、小组件卡在暂停）
      if (!state.isPlaying) {
        state.isPlaying = true;
        renderTransportUI();
      }
      state._resumePosition = 0;
      state._shouldResumeAfterInterrupt = false;
      clearTimeout(state._interruptGuardTimer);
      $('ios-install-tip')?.classList.add('hidden');
      clearPlayStallTimer();
      try { if (el.playbackRate !== (state.playbackRate || 1)) el.playbackRate = state.playbackRate || 1; } catch (_) {}
      const cur = getTrackById(state.currentTrackId);
      if (cur) cur._failoverCount = 0;
      applyVolume();
      startPlaybackFrameLoop();
      bindMediaSessionHandlers();
      if (cur) {
        // 不比较 title 是否已相同：锁屏卡片可能已被别的 App（如 QQ 音乐）顶替，
        // 只有真正重新写一次 metadata 才能把系统 Now Playing 拉回声匣。
        updateMediaSession(cur);
        scheduleNowPlayingPin(cur, true);
      } else {
        syncMediaSessionState(true);
      }
      // 系统锁屏/小组件状态偶尔滞后：开始出声后 260ms 再强制对齐一次
      const playEpoch = state.playToken;
      clearTimeout(window.__msReassertTimer);
      window.__msReassertTimer = setTimeout(() => {
        if (playEpoch !== state.playToken || !state.isPlaying || activeAudio !== el) return;
        bindMediaSessionHandlers();
        syncMediaSessionState(true);
      }, 260);
      schedulePlaybackHealthProbe(900, playEpoch);
      scheduleNextPreload();
      persistPlaybackSnapshot(true);
    });
    el.addEventListener('canplay', () => {
      if (!isActiveReal()) return;
      clearPlayStallTimer();
    });
    el.addEventListener('timeupdate', () => {
      if (el._silentPaused && el === activeAudio) {
        // 静音暂停：元素正在播放等长无声 WAV，iOS 会拿元素的 currentTime/duration 刷新锁屏进度。
        // 把元素时间钉在暂停点（允许 0.12s 内的墙钟漂移），避免锁屏进度自己往前走或循环回 0:00。
        const target = typeof state._silentPauseAt === 'number' ? state._silentPauseAt : (Number(state.currentTime) || 0);
        const cur = Number(el.currentTime) || 0;
        if (Math.abs(cur - target) > 0.12) {
          try { el._manualSeek = true; el.currentTime = target; } catch (_) {}
        }
        el._lastGoodTime = target;
        return;
      }
      if (!isActiveReal()) return;
      const curT = Number(el.currentTime) || 0;
      if (el._manualSeek) {
        const dur = Number(el.duration) || 0;
        const tgt = Number(el._manualSeekTarget);
        if (dur > 3 && Number.isFinite(tgt) && tgt >= dur - 2 && curT < 2.5) {
          // 拖到末尾后浏览器静默回绕（无 seeking 事件）：在这里补做自然播完处理
          el._manualSeek = false;
          el._manualSeekTarget = null;
          el._lastGoodTime = dur;
        } else if (!Number.isFinite(tgt) || Math.abs(curT - tgt) > 2.5) {
          el._manualSeek = false;
          el._manualSeekTarget = null;
          el._lastGoodTime = curT;
        } else {
          el._lastGoodTime = curT;
        }
      }
      if (!el._manualSeek && tryHandleNaturalLoop(el, Number(el._lastGoodTime) || 0, curT)) return;
      if (curT > 3) el._naturalLoopHandled = false;
      if (curT > 0.2) clearPlayStallTimer();
      el._lastGoodTime = curT;
      state.currentTime = curT;
      if (el.duration && isFinite(el.duration)) {
        state.duration = el.duration;
        const cur = getTrackById(state.currentTrackId);
        if (cur && cur.id === state._audioTrackId && el.duration > 62) cur.duration = Math.floor(el.duration);
      }
      updateProgressUI();
      persistPlaybackSnapshot();
    });
    el.addEventListener('loadedmetadata', () => {
      if (!isActiveReal()) return;
      const epoch = state.playToken;
      if (el.duration && isFinite(el.duration)) {
        const cur = getTrackById(state.currentTrackId);
        if (!cur || (state._audioTrackId && cur.id !== state._audioTrackId)) return;
        state.duration = el.duration;
        // LAYER 2 RUNTIME 30s-PREVIEW GUARD (aligned with isCandidatePreview):
        // If a remote non-Apple track actually loaded a 18~62s VIP preview clip, transparently upgrade to a full-length source!
        if (cur.isRemote && cur.source !== 'apple' && !cur._fullUpgradeExhausted && !cur._upgradingShortPreview) {
          const activeCand = Array.isArray(cur.candidates) ? cur.candidates[cur.activeCandidateIndex || 0] : null;
          const syntheticCand = activeCand
            ? Object.assign({}, activeCand, { duration: el.duration })
            : { source: cur.source, duration: el.duration, qualityTag: cur.qualityTag };
          const expected = Number(cur._expectedDuration || cur.duration || 0);
          const isShortClip = isShortPreviewDuration(el.duration, expected)
            || (el.duration >= 18 && el.duration <= 62 && isCandidatePreview(syntheticCand, activeSrc || cur.audioUrl, cur));
          if (isShortClip) {
            const keepPos = state.currentTime > 1 && state.currentTime < el.duration - 0.8 ? state.currentTime : 0;
            upgradeShortPreviewTrack(cur, Math.round(el.duration), keepPos, epoch);
            return;
          }
        }
        if (el.duration > 62) cur.duration = Math.floor(el.duration);
        updateProgressUI();
      }
    });
    el.addEventListener('error', () => {
      if (!isActiveReal()) return;
      const epoch = state.playToken;
      const cur = getTrackById(state.currentTrackId);
      if (!cur || (state._audioTrackId && cur.id !== state._audioTrackId)) return;
      const brokenUrl = activeSrc;
      // Only proxy hosts confirmed working through Worker /proxy (joox, qqmusic, 126.net) — NOT douyinvod (returns 530)!
      if (cur.isRemote && state.workerUrl && brokenUrl && !brokenUrl.includes('/proxy?') && /^https?:/i.test(brokenUrl)) {
        try {
          const host = new URL(brokenUrl).hostname.toLowerCase();
          if (/joox\.com|126\.net|qqmusic\.qq\.com/.test(host)) {
            const proxied = `${state.workerUrl.replace(/\/+$/, '')}/proxy?url=${encodeURIComponent(brokenUrl)}`;
            if (!isDeadUrl(proxied)) {
              cur.audioUrl = proxied;
              activeSrc = proxied;
              el._playEpoch = epoch;
              el._loadingNewSrc = true;
              if (!el.paused) el._expectedPause = true;
              el.src = proxied;
              el.load();
              el.play().then(() => {
                if (epoch !== state.playToken || activeAudio !== el) return;
                el._loadingNewSrc = false;
                el._expectedPause = false;
              }).catch(() => {
                if (epoch !== state.playToken || activeAudio !== el) return;
                el._loadingNewSrc = false;
                triggerSourceFailover(cur, '代理线路加载失败', epoch);
              });
              return;
            }
          }
        } catch (_) {}
      }
      triggerSourceFailover(cur, '音源加载失败', epoch);
    });
  }

  async function upgradeShortPreviewTrack(track, actualSec, resumePos = 0, expectedEpoch = null) {
    if (!track || track._upgradingShortPreview || track._fullUpgradeExhausted) return;
    const token = expectedEpoch !== null ? expectedEpoch : state.playToken;
    if (token !== state.playToken || state.currentTrackId !== track.id) return;
    track._upgradingShortPreview = true;
    const curIdx = track.activeCandidateIndex || 0;
    const curCand = Array.isArray(track.candidates) ? track.candidates[curIdx] : null;
    const savedPreview = {
      idx: curIdx,
      url: track.audioUrl,
      source: track.source,
      sourceName: track.sourceName,
      qualityTag: `试听 ${actualSec}s`
    };
    if (curCand) {
      curCand._isShortPreview = true;
      curCand.preview = true;
      curCand.qualityTag = `试听 ${actualSec}s`;
    }
    try {
      // Advance index past this short preview and ask resolveTrackMedia for a non-preview full-length track
      track.activeCandidateIndex = curIdx + 1;
      track.audioUrl = '';
      prewarmCache.delete(track.id);
      const fullUrl = await resolveTrackMedia(track, () => token === state.playToken, true, true);
      if (token !== state.playToken || state.currentTrackId !== track.id) return;
      if (fullUrl && fullUrl !== savedPreview.url) {
        const nextLabel = SOURCE_LABELS[track.source] || track.sourceName || '备用源';
        showToast(`原源为 ${actualSec}s 试听，已自动切至 ${nextLabel} 完整版`);
        const keepPos = resumePos > 1 ? resumePos : null;
        startAudioForTrack(track, true, keepPos, false);
        return;
      }
      // All platforms only have preview: restore smoothly without infinite retry
      track._fullUpgradeExhausted = true;
      track.activeCandidateIndex = savedPreview.idx;
      track.audioUrl = savedPreview.url;
      track.source = savedPreview.source;
      track.sourceName = savedPreview.sourceName;
      track.qualityTag = savedPreview.qualityTag;
      renderTransportUI();
      showToast(`当前曲目各平台暂仅提供 ${actualSec}s 试听`);
    } finally {
      track._upgradingShortPreview = false;
    }
  }

  function ensureWaAudio() {
    if (!waAudio) {
      waAudio = new Audio();
      waAudio.crossOrigin = 'anonymous';
      waAudio.referrerPolicy = 'no-referrer';
      waAudio.preload = 'auto';
      bindAudioEvents(waAudio);
      try { waSource = audioCtx.createMediaElementSource(waAudio); waSource.connect(bassFilter); } catch (_) {}
    }
    return waAudio;
  }

  function ensurePlainAudio() {
    if (!plainAudio) {
      plainAudio = new Audio();
      plainAudio.referrerPolicy = 'no-referrer';
      plainAudio.preload = 'auto';
      bindAudioEvents(plainAudio);
    }
    return plainAudio;
  }

  function stopAllAudio() {
    new Set([waAudio, plainAudio, activeAudio, bridgingAudio]).forEach(el => {
      if (el) {
        try { if (!el.paused) el._expectedPause = true; el.pause(); } catch (_) {}
      }
    });
    bridgingAudio = null;
    activeAudio = null;
    activeSrc = '';
  }

  function applyVolume() {
    const v = state.muted ? 0 : state.volume;
    if (state.useWebAudio) {
      if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.04);
      if (activeAudio) { activeAudio.volume = 1; activeAudio.muted = !!state.muted; }
    } else if (activeAudio) {
      // 静音暂停期间元素装的是全零样本 WAV：必须保持 unmuted 播放占住 iOS 音频会话，
      // 不能按 state.muted/_silentPaused 把它 muted（否则锁屏会被 QQ 音乐接管）。
      if (activeAudio._silentPaused) {
        activeAudio.muted = false;
        activeAudio.volume = 1;
        return;
      }
      // iOS 上 HTMLAudioElement.volume 不可写（读回始终 1），静音必须靠 muted 属性；
      // volume 仅作为非 iOS 端的双保险。
      activeAudio.muted = !!state.muted;
      activeAudio.volume = v;
    }
  }

  let preloadTimer = null;
  let loadingUiTimer = null;

  function setAudioLoadingUI(on) {
    clearTimeout(loadingUiTimer);
    if (!on) {
      $('dock-play')?.classList.remove('is-loading');
      $('main-play')?.classList.remove('is-loading');
      $('feed-play-btn')?.classList.remove('is-loading');
      return;
    }
    loadingUiTimer = setTimeout(() => {
      if (state.isPlaying) {
        $('dock-play')?.classList.add('is-loading');
        $('main-play')?.classList.add('is-loading');
        $('feed-play-btn')?.classList.add('is-loading');
      }
    }, 160);
  }

  function syncAudioLoopFlag() {
    // iOS 独立模式 PWA：曲目自然播完会关闭整个 Web 音频会话，后台无法重新 open，
    // 导致锁屏下一首点不动。所有模式都保持 loop=true，用 seeking 回绕检测来切歌，保住音频会话。
    [waAudio, plainAudio].forEach(el => {
      if (el) { try { el.loop = true; } catch (_) {} }
    });
  }

  // 独立预热缓存：预热结果只写此处，绝不直接修改正在播放的曲目对象/音源/进度/Toast
  const prewarmCache = new Map();
  const PREWARM_MAX = 64;
  const PREWARM_TTL_MS = 20 * 60 * 1000;

  function setPrewarmEntry(trackId, entry) {
    if (!trackId || !entry) return;
    if (prewarmCache.has(trackId)) prewarmCache.delete(trackId);
    while (prewarmCache.size >= PREWARM_MAX) {
      const oldest = prewarmCache.keys().next().value;
      prewarmCache.delete(oldest);
    }
    prewarmCache.set(trackId, Object.assign({ cachedAt: Date.now() }, entry));
  }

  function getPrewarmEntry(trackId) {
    if (!trackId || !prewarmCache.has(trackId)) return null;
    const entry = prewarmCache.get(trackId);
    if (!entry) return null;
    const now = Date.now();
    const nowSec = Math.floor(now / 1000);
    if (now - (entry.cachedAt || 0) > PREWARM_TTL_MS) {
      prewarmCache.delete(trackId);
      return null;
    }
    if (entry.expireAt && Number(entry.expireAt) <= nowSec + 20) {
      prewarmCache.delete(trackId);
      return null;
    }
    if (entry.audioUrl && (isDeadUrl(entry.audioUrl) || isUnsupportedAudioUrl(entry.audioUrl, entry.qualityTag))) {
      prewarmCache.delete(trackId);
      return null;
    }
    return entry;
  }

  function consumePrewarmCache(track) {
    if (!track || !track.id || !track.isRemote) return false;
    const entry = getPrewarmEntry(track.id);
    if (!entry) return false;
    if (entry.lyrics && entry.lyrics.length && (!track.lyrics || !track.lyrics.length)) {
      track.lyrics = entry.lyrics;
      track.lyricsState = entry.lyricsState || 'synced';
    }
    if (!entry.audioUrl) return false;
    if (!Array.isArray(track.candidates)) track.candidates = [];
    if (entry.candidate && !track.candidates.some(c => c && c.source === entry.candidate.source && String(c.sourceId || '') === String(entry.candidate.sourceId || ''))) {
      track.candidates.push(Object.assign({}, entry.candidate));
    }
    const idx = track.candidates.findIndex(c => c && c.source === entry.source && (!entry.candidateSourceId || String(c.sourceId || '') === String(entry.candidateSourceId)));
    if (idx >= 0) {
      track.activeCandidateIndex = idx;
      track.candidates[idx].audioUrl = entry.audioUrl;
      if (entry.qualityTag) track.candidates[idx].qualityTag = entry.qualityTag;
    }
    track.audioUrl = entry.audioUrl;
    if (entry.source) {
      track.source = entry.source;
      track.sourceName = entry.sourceName || SOURCE_LABELS[entry.source] || entry.source;
    }
    if (entry.qualityTag) track.qualityTag = entry.qualityTag;
    if (entry.expireAt) track.feedExpireAt = entry.expireAt;
    if (entry.coverUrl && !track.coverUrl) track.coverUrl = entry.coverUrl;
    if (entry.duration && entry.duration > 62 && !track.duration) track.duration = entry.duration;
    track._resolvedAt = entry.cachedAt || Date.now();
    prewarmCache.delete(track.id);
    return true;
  }

  // 单飞去重：同一首歌正在解析时共用 Promise；forceResolve 也保留 checkToken 取消检查与单飞锁
  function resolveTrackMedia(track, checkToken = null, forceResolve = false, rejectPreviewsOnly = false, allowArtistFallback = true) {
    if (!track || !track.isRemote) return Promise.resolve(track?.audioUrl || '');
    if (track._resolvePromise && typeof track._resolvePromise.then !== 'function') {
      track._resolvePromise = null;
    }
    if (forceResolve) {
      const p = _resolveTrackMediaCore(track, checkToken, true, rejectPreviewsOnly, allowArtistFallback).finally(() => {
        if (track._resolvePromise === p) track._resolvePromise = null;
      });
      track._resolvePromise = p;
      return p;
    }
    if (track._resolvePromise && typeof track._resolvePromise.then === 'function') {
      return track._resolvePromise.then(url => {
        if (checkToken && checkToken() === false) return '';
        if (url) return url;
        const retryP = _resolveTrackMediaCore(track, checkToken, false, rejectPreviewsOnly, allowArtistFallback).finally(() => {
          if (track._resolvePromise === retryP) track._resolvePromise = null;
        });
        track._resolvePromise = retryP;
        return retryP.catch(() => '');
      });
    }
    const p = _resolveTrackMediaCore(track, checkToken, false, rejectPreviewsOnly, allowArtistFallback).finally(() => {
      if (track._resolvePromise === p) track._resolvePromise = null;
    });
    track._resolvePromise = p;
    return p;
  }

  function isLikelyInstrumentalTitle(title) {
    return /伴奏|纯音乐|instrumental|karaoke|卡拉ok|消音|铃声|片段|串烧|dj版/i.test(String(title || ''));
  }

  async function _resolveTrackMediaCore(track, checkToken = null, forceResolve = false, rejectPreviewsOnly = false, allowArtistFallback = true, opts = {}) {
    if (!track || !track.isRemote) return track?.audioUrl || '';
    const silent = !!opts.silent;
    const nowSec = Math.floor(Date.now() / 1000);
    if (!forceResolve && !silent && !track.audioUrl) {
      consumePrewarmCache(track);
    }
    const freshResolved = track._resolvedAt && (Date.now() - track._resolvedAt < 20 * 60 * 1000);
    if (!forceResolve && track.audioUrl && !isDeadUrl(track.audioUrl) && !isUnsupportedAudioUrl(track.audioUrl, track.qualityTag)) {
      const exp = Number(track.feedExpireAt || 0);
      const notExpired = exp ? (exp > nowSec + 20) : (freshResolved || !track._resolvedAt);
      const activeCand = Array.isArray(track.candidates) ? track.candidates[track.activeCandidateIndex || 0] : null;
      const isPrev = activeCand ? isCandidatePreview(activeCand, track.audioUrl, track) : /试听|30s|60s/i.test(track.qualityTag || '');
      if (notExpired && (!isPrev || track._fullUpgradeExhausted)) return track.audioUrl;
    }
    if (forceResolve) track.audioUrl = '';
    if (!Array.isArray(track.candidates)) track.candidates = [];

    // 给已有候选也标好歌手层级（完整原唱=0，仅原曲其他成员=1，同曲其他歌手/翻唱=2）。
    // 搜索合并时偶尔会把同姓歌手的同曲版本放进同一组候选；不标层级的话翻唱可能抢先出声。
    const trackArtistKeys = splitArtistKeys(track.artist);
    const trackPrimaryKey = primaryArtistKey(track.artist);
    if (trackArtistKeys.length) {
      const eqArtistKey = (x, y) => x === y || (y.length >= 2 && x.includes(y)) || (x.length >= 2 && y.includes(x));
      track.candidates.forEach(c => {
        if (!c) return;
        const cks = splitArtistKeys(c.artist);
        if (!cks.length) return;
        if (trackPrimaryKey && cks.some(ck => eqArtistKey(ck, trackPrimaryKey))) {
          c._artistTier = 0; c._artistFallback = false; delete c._titleFallback;
        } else if (cks.some(ck => trackArtistKeys.some(ak => eqArtistKey(ck, ak)))) {
          c._artistTier = 1; c._artistFallback = true;
          if (!c._titleFallback) c._titleFallback = { origArtist: track.artist || '', candArtist: c.artist || '' };
        } else {
          c._artistTier = 2; c._artistFallback = true;
          if (!c._titleFallback) c._titleFallback = { origArtist: track.artist || '', candArtist: c.artist || '' };
        }
      });
    }

    const mainArtist = String(track.artist || '').split(/[\/,&、，]|feat\.?/i)[0].trim();
    // 搜索时用去掉括号后缀的主歌名（如「等归人 (年轮中又见草木深)」→「等归人」），
    // 否则带 Live/版本说明的长标题经常在汽水/网易云搜不到任何候选。
    const baseTitle = String(track.title || '').replace(/[\(（\[【].*?[\)）\]】]/g, '').trim() || String(track.title || '');
    const searchQuery = (mainArtist && mainArtist !== '未知歌手' && mainArtist !== '自动匹配歌手')
      ? `${baseTitle} ${mainArtist}`
      : baseTitle;
    const checkAborted = () => !!(checkToken && checkToken() === false);

    const applyCandidate = (cand, url) => {
      if (checkAborted()) return;
      let idx = track.candidates.indexOf(cand);
      if (idx < 0) { track.candidates.push(cand); idx = track.candidates.length - 1; }
      track.activeCandidateIndex = idx;
      track.source = cand.source;
      track.sourceName = SOURCE_LABELS[cand.source] || cand.source;
      track.audioUrl = url;
      track._resolvedAt = Date.now();
      const candIsPreview = isCandidatePreview(cand, url, track);
      track.qualityTag = candIsPreview
        ? (/试听|preview/i.test(String(cand.qualityTag || '')) ? cand.qualityTag : '试听')
        : (cand.qualityTag || '');
      if (cand.coverUrl && !track.coverUrl) track.coverUrl = cand.coverUrl;
      if (cand.duration && cand.duration > 62 && !track.duration) track.duration = cand.duration;
      if (cand.rawLrc && (!track.lyrics || !track.lyrics.length)) {
        const parsedObj = parseLrc(cand.rawLrc);
        if (parsedObj.lines.length) {
          track.lyrics = parsedObj.lines;
          track.lyricsState = parsedObj.synced ? 'synced' : 'plain';
        }
      }
      if (!silent && cand._titleFallback && !track._titleFallbackNotified && track.id === state.currentTrackId && state.isPlaying) {
        track._titleFallbackNotified = true;
        const who = cand._titleFallback.candArtist ? `${cand._titleFallback.candArtist}版本` : '同曲其他版本';
        const notifyEpoch = state.playToken;
        setTimeout(() => {
          if (notifyEpoch !== state.playToken || track.id !== state.currentTrackId) return;
          try { showToast(`原唱音源暂不可用，已为你播放同曲的${who}`); } catch (_) {}
        }, 0);
      }
    };

    const resolveOne = async (cand) => {
      if (!cand || cand._isShortPreview || cand._bad) return null;
      let url = '';
      const feedExp = Number(cand.meta?.feedExpireAt || 0);
      const cachedOk = cand.audioUrl && !isDeadUrl(cand.audioUrl) && !isUnsupportedAudioUrl(cand.audioUrl, cand.qualityTag);
      if (cachedOk && (!RESOLVERS[cand.source] || (feedExp && feedExp > nowSec + 20))) {
        url = cand.audioUrl;
      } else if (RESOLVERS[cand.source]) {
        try { url = await RESOLVERS[cand.source](cand); } catch (_) { url = ''; }
      }
      if (!url || isDeadUrl(url) || isUnsupportedAudioUrl(url, cand.qualityTag)) return null;
      if (checkAborted()) return null;
      return { cand, url, isPrev: isCandidatePreview(cand, url, track) };
    };

    let previewFallback = null;
    // 并发竞速：网易云(Meting 320k MP3) / 汽水(M4A) 先发车，QQ 延迟 1.2 秒再参与；
    // JOOX 必须经 Worker 代理、慢且偶发挂起，默认不参与常规竞速，只在最后兜底时 includeJoox=true。
    const raceCandidates = (cands, timeoutMs = 6000, includeApple = false, graceMs = 1200, includeJoox = false) => new Promise(resolve => {
      const all = (cands || []).filter(c => c && !c._bad && !c._isShortPreview && (includeApple || c.source !== 'apple') && (includeJoox || c.source !== 'joox'));
      if (!all.length) { resolve(null); return; }
      const FAST_SRCS = new Set(['netease', 'qishui']);
      const primary = all.filter(c => FAST_SRCS.has(c.source));
      const secondary = all.filter(c => !FAST_SRCS.has(c.source));
      let settled = false;
      let primaryLeft = primary.length;
      let secondaryLeft = secondary.length;
      let secondaryStarted = false;
      let graceTimer = null;
      const timer = setTimeout(() => { if (!settled) { settled = true; clearTimeout(graceTimer); resolve(null); } }, timeoutMs);
      const done = val => { if (settled) return; settled = true; clearTimeout(timer); clearTimeout(graceTimer); resolve(val); };
      const launchSecondary = () => {
        if (settled || secondaryStarted) return;
        secondaryStarted = true;
        clearTimeout(graceTimer);
        if (!secondaryLeft && primaryLeft === 0) { done(null); return; }
        launch(secondary, false);
      };
      const launch = (list, isPrimary) => {
        list.forEach(c => {
          resolveOne(c).then(res => {
            if (settled) return;
            if (res) {
              if (!res.isPrev) { done(res); return; }
              if (!previewFallback) previewFallback = res;
            }
            if (isPrimary) primaryLeft--; else secondaryLeft--;
            if (isPrimary && primaryLeft === 0 && !secondaryStarted) launchSecondary();
            if (!isPrimary && secondaryStarted && primaryLeft === 0 && secondaryLeft === 0) done(null);
            if (isPrimary && secondaryStarted && primaryLeft === 0 && secondaryLeft === 0) done(null);
          }).catch(() => {
            if (isPrimary) primaryLeft--; else secondaryLeft--;
            if (isPrimary && primaryLeft === 0 && !secondaryStarted) launchSecondary();
            if (secondaryStarted && primaryLeft === 0 && secondaryLeft === 0) done(null);
          });
        });
      };
      if (!secondary.length) secondaryStarted = true;
      if (primary.length) {
        launch(primary, true);
        if (secondary.length) graceTimer = setTimeout(launchSecondary, Math.max(0, graceMs));
      } else {
        secondaryStarted = true;
        launch(secondary, false);
      }
    });

    const tryApplyFull = async (cands, timeout = 6000) => {
      const res = await raceCandidates(cands, timeout);
      if (checkAborted()) return false;
      if (res && res.url) { applyCandidate(res.cand, res.url); return true; }
      return false;
    };
    // 原唱候选严格分阶段：先只竞速含主唱的完整原唱（tier 0），在所有补源/同歌名兜底都试完之前
    // 绝不提前播放其他成员独唱或翻唱。之前把 t0/t1/t2 串在一个函数里，导致已有候选中只要混进
    // 一条翻唱（如《永远不回头》的知予版），原唱 QQ 一失败就立刻播翻唱，根本没等网易云原唱补源完成。
    const candTier = c => (c._artistTier === 1) ? 1 : (c._artistFallback ? 2 : 0);
    const playableCands = pool => (pool || []).filter(c => c && !c._bad && !c._isShortPreview && c.source !== 'apple' && c.source !== 'joox');
    const tryApplyOriginal = async (pool, timeout = 6000) => {
      const t0 = playableCands(pool).filter(c => candTier(c) === 0);
      if (t0.length && await tryApplyFull(t0, timeout)) return true;
      return false;
    };
    const tryApplyFallback = async (pool, timeout = 5000) => {
      // 预热阶段（allowArtistFallback=false）绝不把其他成员独唱/翻唱写进曲目并当成原唱；
      // 只有用户真正点了播放 / 自动切到这首歌，且所有补源都找不到完整原唱时才逐级降级并提示。
      if (!allowArtistFallback) return false;
      const arr = playableCands(pool);
      const t1 = arr.filter(c => candTier(c) === 1); // 仅含原曲其他成员（如单人独唱版）
      const t2 = arr.filter(c => candTier(c) === 2); // 同曲其他歌手翻唱
      if (t1.length && await tryApplyFull(t1, Math.min(timeout, 4500))) return true;
      if (checkAborted()) return false;
      if (t2.length && await tryApplyFull(t2, Math.min(timeout, 4000))) return true;
      return false;
    };

    const expandCandidates = async (titleOnly = false) => {
      if (titleOnly) {
        if (track._titleExpanded) return false;
        track._titleExpanded = true;
      } else {
        if (track._expanded) return false;
        track._expanded = true;
      }
      const existingSrcs = new Set(track.candidates.map(c => c.source));
      // 补源只查真正可用的快搜索源（网易云、汽水）。QQ 链接风控、JOOX 搜索/代理慢且易挂，
      // 若把它们放进 Promise.all，整轮补源会被拖到 4~8 秒，正是用户看到的“一直在搜源加载很久”。
      const FAST_SEARCH_SRCS = ['netease', 'qishui'];
      const fastEnabled = FAST_SEARCH_SRCS.filter(s => state.sources[s]?.enabled);
      const enabledSrcs = fastEnabled.length ? fastEnabled : SOURCE_ORDER.filter(s => s !== 'apple' && s !== 'joox' && s !== 'qq' && state.sources[s]?.enabled);
      const searchSrcs = titleOnly ? enabledSrcs : enabledSrcs.filter(s => !existingSrcs.has(s));
      if (!searchSrcs.length) return false;
      let merged = [];
      try { merged = await searchAllMerged(titleOnly ? baseTitle : searchQuery, titleOnly ? 6 : 4, null, searchSrcs); } catch (_) { merged = []; }
      if (checkAborted()) return false;
      const tKey = foldText(track.title);
      const aKey = primaryArtistKey(track.artist);
      const origArtists = splitArtistKeys(track.artist);
      // 多歌手合唱曲（如「张雨生/王杰/姚可杰/邰正宵」）只要候选里任意一位与曲目任意一位歌手匹配，
      // 就算同一版本；不能只看第一位，否则「王杰/张雨生/…」会被误判成翻唱。
      const isArtistMatch = m => {
        if (!origArtists.length) return true;
        const cks = splitArtistKeys(m.artist || '');
        if (!cks.length) return true;
        return cks.some(ck => origArtists.some(ak => ck === ak || (ak.length >= 2 && ck.includes(ak)) || (ck.length >= 2 && ak.includes(ck))));
      };
      const isFuzzyTitleMatch = m => {
        if (m._tKey === tKey) return true;
        if (!tKey || !m._tKey || !isArtistMatch(m)) return false;
        if (m._tKey.length === tKey.length && tKey.length >= 3) {
          let shared = 0;
          for (let i = 0; i < tKey.length; i++) if (m._tKey[i] === tKey[i]) shared++;
          if (shared >= Math.max(1, Math.floor(tKey.length / 3))) return true;
        }
        return false;
      };
      const titleMatches = merged.filter(m => isFuzzyTitleMatch(m) && !isLikelyInstrumentalTitle(m.title));
      let pickedGroups = [];
      if (!titleOnly) {
        const exactArtistMatches = aKey ? titleMatches.filter(isArtistMatch) : titleMatches;
        // 绝不因为「没搜到同曲」就拿 merged 第一条凑数——那会把完全无关的歌塞进候选，
        // 用户点《A》结果播成《B》。没有同曲命中就返回空，交给后面的同歌名兜底。
        pickedGroups = exactArtistMatches.length ? exactArtistMatches : titleMatches;
      } else {
        // 同歌名兜底：优先原唱歌手/成员版本，其次其它完整翻唱/重录版；已排除伴奏、纯音乐等。
        const artistFirst = titleMatches.filter(isArtistMatch);
        const others = titleMatches.filter(m => !isArtistMatch(m));
        pickedGroups = [...artistFirst, ...others].slice(0, 6);
      }
      const existingKeys = new Set(track.candidates.map(c => `${c.source}:${c.sourceId}`));
      const newCands = [];
      pickedGroups.forEach(g => {
        (g.candidates || []).forEach(c => {
          const k = `${c.source}:${c.sourceId}`;
          if (existingKeys.has(k) || c.source === 'apple' || isLikelyInstrumentalTitle(c.title || track.title)) return;
          if (origArtists.length) {
            const cks = splitArtistKeys(c.artist || g.artist || '');
            if (cks.length) {
              const eq = (x, y) => x === y || (y.length >= 2 && x.includes(y)) || (x.length >= 2 && y.includes(x));
              const hasPrimary = aKey && cks.some(ck => eq(ck, aKey));
              const hasAnyMember = cks.some(ck => origArtists.some(ak => eq(ck, ak)));
              if (hasPrimary || aKey === '') {
                c._artistTier = 0;
                c._artistFallback = false;
              } else if (hasAnyMember) {
                // 原曲是多歌手合唱，但候选只有其中另一位成员（如点「张雨生/王杰/…」却只有姚可杰独唱）：
                // 排在完整原唱之后、纯翻唱之前，播放时也提示版本。
                c._artistTier = 1;
                c._artistFallback = true;
                c._titleFallback = { origArtist: track.artist || '', candArtist: c.artist || g.artist || '' };
              } else {
                c._artistTier = 2;
                c._artistFallback = true;
                c._titleFallback = { origArtist: track.artist || '', candArtist: c.artist || g.artist || '' };
              }
            }
          }
          existingKeys.add(k);
          newCands.push(c);
        });
      });
      const lead = pickedGroups[0];
      if (lead) {
        if (!track.coverUrl && lead.coverUrl) track.coverUrl = lead.coverUrl;
        if (!track.duration && lead.duration) track.duration = lead.duration;
        if (!track._expectedDuration && lead.duration >= 75) track._expectedDuration = lead.duration;
      }
      if (newCands.length) {
        track.candidates.push(...newCands);
        if (!silent) registerRemote(track);
        return newCands;
      }
      return false;
    };

    const liveCands = () => track.candidates.filter(c => c && !c._bad && !c._isShortPreview && c.source !== 'apple');

    // 1) 已有快源（网易云/汽水）立刻竞速；若只有 QQ/JOOX 这类慢源/死源，先等后台补齐快源候选，
    // 再把快源与原候选一起竞速，避免 JOOX 代理慢链接抢先返回、拖到 4 秒以上甚至卡死无声。
    let existing = liveCands();
    let expandP = null;
    if (!existing.length) {
      let added0 = null;
      try { added0 = await expandCandidates(false); } catch (_) {}
      if (checkAborted()) return '';
      existing = liveCands();
      if (!existing.length && !added0) {
        // 连初始候选都没有时，继续走下面的歌名兜底
      }
    } else if (!track._expanded) {
      expandP = expandCandidates(false).catch(() => false);
    }
    const isFastCand = c => c && (c.source === 'netease' || c.source === 'qishui');
    if (existing.length && existing.some(isFastCand)) {
      if (!track._expanded) expandP = expandCandidates(false).catch(() => false);
      if (await tryApplyOriginal(existing, 6000)) return track.audioUrl;
      if (checkAborted()) return '';
    } else if (existing.length) {
      // 只有 QQ/JOOX 等慢源或风控源：不再先等「歌名+歌手」精确补源（多数搜不到同歌手版本，白等 3~4 秒），
      // 直接用主歌名做全源补源（优先原唱、其次同曲完整版），拿到网易云/汽水快源立刻起播。
      let added0 = null;
      if (!track._titleExpanded) {
        try { added0 = await expandCandidates(true); } catch (_) { added0 = null; }
      } else if (!track._expanded) {
        try { added0 = await expandCandidates(false); } catch (_) { added0 = null; }
      }
      if (checkAborted()) return '';
      const pool = [...(added0 || []), ...existing];
      if (pool.length && await tryApplyOriginal(pool, 6000)) return track.audioUrl;
      if (checkAborted()) return '';
    }

    // 2) 等待后台补源完成（快源分支）、再解析新增候选
    const added = expandP ? await expandP : false;
    if (checkAborted()) return '';
    if (added && added.length && await tryApplyOriginal(added, 6000)) return track.audioUrl;
    if (checkAborted()) return '';

    // 3) 同歌名兜底搜索：第一轮全是不可播/伴奏/缺源时，再按歌名找同曲完整版
    if (!track._titleExpanded) {
      let added2 = null;
      try { added2 = await expandCandidates(true); } catch (_) {}
      if (checkAborted()) return '';
      if (added2 && added2.length && await tryApplyOriginal(added2, 6000)) return track.audioUrl;
      if (checkAborted()) return '';
    }

    // 3.5) 所有原唱补源路径（已有候选 + 歌名歌手补源 + 同歌名兜底）都失败后，才允许降级到
    // 原曲其他成员独唱/同曲其它歌手翻唱，并走 applyCandidate 的提示。
    if (allowArtistFallback && !resolvedSafe(track)) {
      if (await tryApplyFallback(liveCands(), 5000)) return track.audioUrl;
      if (checkAborted()) return '';
    }

    // 4) 原生安卓 B 站 192k M4A 兜底（在降级为试听之前）
    if (isNativeApp() && allowArtistFallback) {
      const biliCand = await resolveBiliNativeFallback(track);
      if (checkAborted()) return '';
      if (biliCand && biliCand.audioUrl) {
        track.candidates.push(biliCand);
        applyCandidate(biliCand, biliCand.audioUrl);
        if (!silent) registerRemote(track);
        return track.audioUrl;
      }
    }

    // 4.5) JOOX 最后兜底：不稳定的代理源不作为常规首选，只有其它完整版源都失败才试一次
    const jooxCands = track.candidates.filter(c => c && c.source === 'joox' && !c._bad && !c._isShortPreview);
    if (allowArtistFallback && jooxCands.length && !resolvedSafe(track)) {
      const jooxRes = await raceCandidates(jooxCands, 3500, false, 0, true);
      if (checkAborted()) return '';
      if (jooxRes && !jooxRes.isPrev) { applyCandidate(jooxRes.cand, jooxRes.url); if (!silent) registerRemote(track); return track.audioUrl; }
      if (jooxRes && !previewFallback) previewFallback = jooxRes;
    }

    // 5) Apple 试听兜底
    const appleCands = track.candidates.filter(c => c && c.source === 'apple' && !c._bad && !c._isShortPreview);
    if (allowArtistFallback && !previewFallback && appleCands.length) {
      const appleRes = await raceCandidates(appleCands, 3000, true);
      if (checkAborted()) return '';
      if (appleRes) previewFallback = appleRes;
    }

    if (checkAborted()) return '';
    if (!resolvedSafe(track) && previewFallback && !rejectPreviewsOnly && allowArtistFallback) {
      track._fullUpgradeExhausted = true;
      applyCandidate(previewFallback.cand, previewFallback.url);
    }
    if (!silent) registerRemote(track);
    return track.audioUrl || '';
  }

  function resolvedSafe(track) {
    return !!(track && track.audioUrl && !isDeadUrl(track.audioUrl) && !isUnsupportedAudioUrl(track.audioUrl, track.qualityTag));
  }

  const prewarmInFlight = new Map();

  function cloneTrackForPrewarm(track) {
    const copy = Object.assign({}, track);
    delete copy._resolvePromise;
    copy.candidates = Array.isArray(track.candidates) ? track.candidates.map(c => Object.assign({}, c)) : [];
    return copy;
  }

  function prewarmSingleTrack(track) {
    if (!track || !track.id || !track.isRemote) return Promise.resolve('');
    // 绝不预热覆盖正在播放的当前曲目
    if (track.id === state.currentTrackId && state.isPlaying) return Promise.resolve('');
    const cached = getPrewarmEntry(track.id);
    if (cached && cached.audioUrl) return Promise.resolve(cached.audioUrl);
    if (prewarmInFlight.has(track.id)) return prewarmInFlight.get(track.id);
    const detached = cloneTrackForPrewarm(track);
    const p = _resolveTrackMediaCore(detached, null, false, false, false, { silent: true })
      .then(url => {
        if (!url) return '';
        const cand = Array.isArray(detached.candidates) ? detached.candidates[detached.activeCandidateIndex || 0] : null;
        setPrewarmEntry(track.id, {
          audioUrl: url,
          source: detached.source || cand?.source || '',
          sourceName: detached.sourceName || SOURCE_LABELS[detached.source] || '',
          qualityTag: detached.qualityTag || cand?.qualityTag || '',
          expireAt: Number(detached.feedExpireAt || cand?.meta?.feedExpireAt || 0),
          lyrics: Array.isArray(detached.lyrics) && detached.lyrics.length ? detached.lyrics : null,
          lyricsState: detached.lyricsState || '',
          coverUrl: detached.coverUrl || '',
          duration: detached.duration || 0,
          candidate: cand ? Object.assign({}, cand) : null,
          candidateSourceId: cand ? String(cand.sourceId || '') : ''
        });
        return url;
      })
      .catch(() => '')
      .finally(() => {
        if (prewarmInFlight.get(track.id) === p) prewarmInFlight.delete(track.id);
      });
    prewarmInFlight.set(track.id, p);
    return p;
  }

  function prewarmTracks(trackList, count = 2) {
    if (!Array.isArray(trackList) || !trackList.length) return;
    const nowSec = Math.floor(Date.now() / 1000);
    trackList.slice(0, count).forEach((t, idx) => {
      if (!t || !t.isRemote) return;
      if (t.id === state.currentTrackId && state.isPlaying) return;
      const cached = getPrewarmEntry(t.id);
      if (cached && cached.audioUrl) return;
      const exp = Number(t.feedExpireAt || 0);
      const expiring = exp > 0 && exp <= nowSec + 90;
      const ready = t.audioUrl && !isDeadUrl(t.audioUrl) && !isUnsupportedAudioUrl(t.audioUrl, t.qualityTag);
      if (ready && !expiring) return;
      setTimeout(() => {
        prewarmSingleTrack(t).catch(() => {});
      }, idx * 35);
    });
  }

  // 随听流：后台提前解析当前卡片之后 3 首的音源地址至独立 prewarmCache —— 切歌 0 等待且绝不干扰当前播放
  function prewarmFeedAhead() {
    if (!state.dailyTracks.length || state.feedMode === 'familiar') return;
    const curIdx = state.dailyTracks.findIndex(t => t.id === state.currentTrackId);
    const from = curIdx >= 0 ? curIdx : Math.max(0, state.feedIndex || 0);
    const list = [];
    // 未在播放时可预热当前卡片到 prewarmCache；已播放时只预热后续卡片
    const startOffset = state.isPlaying ? 1 : 0;
    for (let k = startOffset; k <= 3; k++) {
      const t = state.dailyTracks[from + k];
      if (t && t.isRemote) list.push(t);
    }
    const prevIdx = (from - 1 + state.dailyTracks.length) % state.dailyTracks.length;
    const prevT = state.dailyTracks[prevIdx];
    if (prevT && prevT.id !== state.currentTrackId && !list.some(x => x.id === prevT.id)) list.push(prevT);
    if (list.length) prewarmTracks(list, list.length);
  }

  const audioWarmUrls = new Map();
  // 仅预取下一首开头约 768KB 到浏览器 HTTP 缓存（Range 请求，不创建任何第二个 <audio> 元素，
  // 不抢 iOS Now Playing）。上一首还没播完时，下一首 URL 已进入 prewarmCache、首包已热好，
  // 曲终由主播放流程消费 prewarmCache 直接起播，绝不修改正在播放曲目的状态。
  function prefetchAudioWarm(url) {
    const u = String(url || '');
    if (!/^https?:\/\//i.test(u) || audioWarmUrls.has(u)) return;
    if (audioWarmUrls.size >= 16) audioWarmUrls.delete(audioWarmUrls.keys().next().value);
    audioWarmUrls.set(u, Date.now());
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 12000);
      fetch(u, { headers: { Range: 'bytes=0-786431' }, signal: ctrl.signal, referrerPolicy: 'no-referrer' })
        .then(r => {
          clearTimeout(timer);
          if (r && r.body) return r.arrayBuffer();
          return null;
        })
        .catch(() => { clearTimeout(timer); });
    } catch (_) {}
  }

  function scheduleNextPreload() {
    clearTimeout(preloadTimer);
    if (state.playMode === 'single') return;
    const curId = state.currentTrackId;
    const epoch = state.playToken;
    if (!curId) return;
    const dailyContext = isCurrentInDaily() && state.dailyTracks.length > 1;
    if (!dailyContext && state.queue.length < 2) return;
    preloadTimer = setTimeout(() => {
      if (epoch !== state.playToken || state.currentTrackId !== curId || !state.isPlaying) return;
      // 预解析“真正会切到的那几首”到独立 prewarmCache，不直接改动 live track 对象
      const nextTracks = [];
      if (dailyContext) {
        const idx = state.dailyTracks.findIndex(t => t.id === curId);
        if (idx >= 0) {
          for (const offset of [1, 2, 3, -1]) {
            const t = state.dailyTracks[(idx + offset + state.dailyTracks.length) % state.dailyTracks.length];
            if (t && t.id !== curId && !nextTracks.some(x => x.id === t.id)) nextTracks.push(t);
          }
        }
      } else {
        const idx = state.queue.indexOf(curId);
        if (idx >= 0) {
          for (const offset of [1, 2, 3, -1]) {
            if (Math.abs(offset) >= state.queue.length) break;
            const t = getTrackById(state.queue[(idx + offset + state.queue.length) % state.queue.length]);
            if (t && t.id !== curId && !nextTracks.some(x => x.id === t.id)) nextTracks.push(t);
          }
        }
      }
      const primary = nextTracks[0] || null;
      const nowSec = Math.floor(Date.now() / 1000);
      nextTracks.forEach(nextTrack => {
        if (!nextTrack || !nextTrack.isRemote) return;
        const cached = getPrewarmEntry(nextTrack.id);
        const exp = Number(nextTrack.feedExpireAt || 0);
        const expiring = exp > 0 && exp <= nowSec + 90;
        const readyUrl = (cached && cached.audioUrl)
          || ((nextTrack.audioUrl && !isDeadUrl(nextTrack.audioUrl) && !isUnsupportedAudioUrl(nextTrack.audioUrl, nextTrack.qualityTag) && !expiring) ? nextTrack.audioUrl : '');
        const runner = readyUrl ? Promise.resolve(readyUrl) : prewarmSingleTrack(nextTrack);
        if (readyUrl && nextTrack === primary) prefetchAudioWarm(readyUrl);
        runner.then(url => {
          if (!url) return;
          if (epoch !== state.playToken || state.currentTrackId !== curId || !state.isPlaying) return;
          if (nextTrack === primary) prefetchAudioWarm(url);
        }).catch(() => {});
      });
    }, 35);
  }

  let bridgingAudio = null; // 切歌解析期间仍在出声的上一首：让音乐不断流，解析完成后再微淡出切换

  function fadeOutAndPause(el, dur = 150) {
    if (!el) return;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (el === activeAudio) return;
      try { el.volume = state.muted ? 0 : state.volume; } catch (_) {}
      try { if (!el.paused) el._expectedPause = true; el.pause(); } catch (_) {}
    };
    try {
      if (el === waAudio || el.paused || el.ended) { finish(); return; }
      const startVol = Number.isFinite(el.volume) ? el.volume : (state.muted ? 0 : state.volume);
      if (startVol <= 0.02) { finish(); return; }
      const t0 = performance.now();
      const step = now => {
        if (done) return;
        const k = Math.min(1, (now - t0) / dur);
        try { el.volume = Math.max(0, startVol * (1 - k)); } catch (_) {}
        if (k < 1 && !el.paused && el !== activeAudio) requestAnimationFrame(step);
        else finish();
      };
      requestAnimationFrame(step);
      // 锁屏/后台时 rAF 会被冻结：用定时器兜底强制暂停旧音频，避免旧歌永不停止
      setTimeout(finish, dur + 120);
    } catch (_) { finish(); }
  }

  // 起播后“真在播”校验：iOS 锁屏后台的 play() Promise 可能永远不 resolve/reject，
  // 也会出现 paused=false 但 currentTime 不走的冻结态。这里用两段定时采样：
  // 元素 paused/ended/muted/未就绪，或 0.5s 内进度几乎没动 → 硬重载一次并重试；
  // 同一首连续失败两次就如实翻回 paused，绝不保留假播放。
  function armLivePlaybackVerify(track, el, token, fallbackPos = 0) {
    clearTimeout(window.__liveVerifyTimer);
    if (!track || !el) return;
    const fail = () => {
      if (token !== state.playToken || activeAudio !== el || !state.isPlaying || el._silentPaused) return;
      if (state._liveFailTrackId !== track.id) { state._liveFailTrackId = track.id; state._liveFailCount = 0; }
      state._liveFailCount = (state._liveFailCount || 0) + 1;
      const pos = Math.max(0.2, Number(fallbackPos) || Number(state.currentTime) || Number(el.currentTime) || 0);
      if (state._liveFailCount <= 1 && track.audioUrl) {
        startAudioForTrack(track, false, pos > 0.3 ? pos : null, false, { hardRestart: true });
        return;
      }
      state.isPlaying = false;
      state._startInFlight = false;
      clearPlayStallTimer();
      setAudioLoadingUI(false);
      stopPlaybackFrameLoop();
      try { if (!el.paused) { el._expectedPause = true; el.pause(); } } catch (_) {}
      persistPlaybackSnapshot(true);
      syncMediaSessionState(true);
      renderTransportUI();
    };
    // 网络慢时 readyState<2 只是缓冲中，不能 700ms 就判失败反复硬重载（反而永远起不来）；
    // 给足 7s 缓冲期，但一旦已就绪而 0.55s 内进度完全不动/被暂停/被静音，就立刻判假播放并硬重载一次。
    const deadline = Date.now() + 7000;
    let sampleT = null, sampleAt = 0;
    const tick = () => {
      window.__liveVerifyTimer = setTimeout(() => {
        if (token !== state.playToken || activeAudio !== el || !state.isPlaying || el._silentPaused) return;
        if (el.paused || el.ended || el.muted) { fail(); return; }
        if (el.readyState < 2 || el.seeking) {
          if (Date.now() < deadline) { tick(); return; }
          fail(); return;
        }
        const t = Number(el.currentTime) || 0;
        if (sampleT === null) {
          sampleT = t; sampleAt = Date.now();
          tick(); return;
        }
        if (Date.now() - sampleAt < 550) { tick(); return; }
        const moved = t - sampleT;
        if (moved < 0.08) { fail(); return; }
        if (state._liveFailTrackId === track.id) state._liveFailCount = 0;
      }, 250);
    };
    tick();
  }

  async function startAudioForTrack(track, resetTime = true, seekTarget = null, forceResolve = false, opts = {}) {
    const token = ++state.playToken;
    state.playEpoch = token;
    const hardRestart = !!opts.hardRestart;
    state._startInFlight = true;
    state._startAt = Date.now();
    state._audioTrackId = track.id;
    setPlaybackAudioSessionType('playback');
    clearPlayStallTimer();

    // 若非强制重解析且主曲目尚无 URL，优先消费独立 prewarmCache 里的预热结果
    if (track.isRemote && !forceResolve && (!track.audioUrl || isDeadUrl(track.audioUrl) || isUnsupportedAudioUrl(track.audioUrl, track.qualityTag))) {
      consumePrewarmCache(track);
    }

    const unsupportedOnIOS = isUnsupportedAudioUrl(track.audioUrl, track.qualityTag);
    const hasPlayableUrl = !!track.audioUrl && !isDeadUrl(track.audioUrl) && !unsupportedOnIOS;
    // 锁屏点下一首/上一首必须在同一个事件里同步切源并 play()：只要有可用 URL 就直接切，
    // 若 URL 真的失效，播放出错会走 triggerSourceFailover 自动刷新换源。
    const needsResolve = track.isRemote && (forceResolve || !hasPlayableUrl);
    // 必须在任何 updateProgressUI/syncMediaSessionState 之前写好：解析期间媒体会话保持 paused
    state._resolving = needsResolve;

    if (resetTime && typeof seekTarget !== 'number') {
      state.currentTime = 0;
      state.duration = track.duration || 0;
      updateProgressUI();
    } else if (typeof seekTarget === 'number') {
      state.currentTime = seekTarget;
      if (!state.duration) state.duration = track.duration || 0;
      updateProgressUI();
    }

    // 切歌/重新加载前清理旧的静音暂停状态（旧元素可能还在静音播放）
    clearSilentPauseTimer();
    state._silentPauseAt = null;
    state._silentDuration = null;
    // 记录旧音频元素：需要异步解析时立即停掉旧曲（防止新歌名+旧声音错位）；已有可用 URL 时同步切源
    const prevAudio = activeAudio || bridgingAudio;
    const prevWasSilent = !!(prevAudio && prevAudio._silentPaused);
    bridgingAudio = null;
    if (waAudio && waAudio !== prevAudio) { try { waAudio.pause(); } catch (_) {} }

    if (needsResolve) {
      setAudioLoadingUI(true);
      const prevWasSilentWav = !!(prevAudio && prevAudio._silentPaused && activeSrc === SILENT_WAV);
      if (prevAudio) {
        switchingSrc = true;
        activeAudio = null;
        activeSrc = '';
        switchingSrc = false;
        if (prevWasSilentWav) {
          // 原本就处于静音暂停：解析新歌期间继续用同一个元素播无声 WAV 占住音频会话，
          // 并把无声 WAV 的时长换成新曲时长、位置归零，避免锁屏出现“新标题 + 旧进度/旧时长”的混合进度。
          activeAudio = prevAudio;
          activeSrc = SILENT_WAV;
          startSilentKeepAlive(prevAudio, 0, { duration: Number(track.duration) || Number(state.duration) || 0 });
        } else {
          prevAudio._silentPaused = false;
          try {
            prevAudio.muted = true;
            if (!prevAudio.paused) { prevAudio._expectedPause = true; prevAudio.pause(); }
          } catch (_) {}
        }
      }
      syncMediaSessionState(true);
      renderTransportUI();
      const toastTimer = setTimeout(() => {
        if (token === state.playToken) showToast(`正在为「${track.title}」优选完整版音源…`);
      }, 700);
      await resolveTrackMedia(track, () => token === state.playToken, forceResolve);
      clearTimeout(toastTimer);
      if (token !== state.playToken) return;
      state._resolving = false;
      // 解析音源期间用户点了暂停/锁屏暂停：不要再把它自动播出来
      if (!state.isPlaying) {
        setAudioLoadingUI(false);
        state._startInFlight = false;
        if (prevWasSilentWav && prevAudio) {
          // 解析途中又被暂停：保持/恢复无声 WAV 保活态（保持锁屏卡片不被 QQ 音乐接管）
          activeAudio = prevAudio;
          activeSrc = SILENT_WAV;
          state.currentTime = 0;
          state._silentPauseAt = 0;
          if (!prevAudio._silentPaused) startSilentKeepAlive(prevAudio, 0, { duration: state._silentDuration || track.duration || 60 });
        }
        updateMediaSession(track);
        syncMediaSessionState(true);
        scheduleNowPlayingPin(track, false);
        renderTransportUI();
        return;
      }
    }

    if (token !== state.playToken) return;
    if (!track.audioUrl) {
      setAudioLoadingUI(false);
      state._resolving = false;
      if (prevAudio) { try { prevAudio._silentPaused = false; prevAudio.muted = true; prevAudio.pause(); } catch (_) {} }
      state.isPlaying = false;
      state._startInFlight = false;
      syncMediaSessionState(true);
      renderTransportUI();
      showToast('未获取到可播放音源，请换一首或手动换源');
      return;
    }

    const sameOrigin = track.isLocal || !/^https?:/i.test(track.audioUrl);
    state.useWebAudio = sameOrigin;
    if (sameOrigin) ensureAudioCtx();
    else if (audioCtx && audioCtx.state === 'running') { try { audioCtx.suspend().catch(() => {}); } catch (_) {} }

    // 单一常驻媒体元素：远程流永远只用 plainAudio，本地同源 WebAudio 用 waAudio，
    // 不再在多个 <audio> 槽位之间来回 swap。iOS 的锁屏 Now Playing 绑定到实际发声的
    // 媒体元素，换槽位会让系统小组件继续盯着旧元素（显示暂停/点按没反应/声音被按停）。
    const el = sameOrigin ? ensureWaAudio() : ensurePlainAudio();
    el._silentPaused = false;
    el._playEpoch = token;
    el._trackId = track.id;
    // 从静音暂停切到新歌：先把静音状态解掉，稍后 applyVolume 会按 state 恢复音量；
    // 不要等 play() resolve 再解静音，否则 iOS 后台可能一直保持 muted 播放。
    try { el.muted = !!state.muted; } catch (_) {}

    // 若上一个音源是静音暂停态且要换到另一个元素，先静音再暂停；同一个元素则保持“未暂停”状态直接换源，
    // 避免锁屏下先 pause 再 play 触发 WebKit 冻结。
    if (prevAudio && prevAudio !== el && prevWasSilent) {
      prevAudio._silentPaused = false;
      try { prevAudio.muted = true; if (!prevAudio.paused) { prevAudio._expectedPause = true; prevAudio.pause(); } } catch (_) {}
    }
    // 另一个元素（仅本地/远程切换时可能出现）暂停并做微淡出
    const bridgeOut = prevAudio && prevAudio !== el ? prevAudio : null;
    [waAudio, plainAudio].forEach(slot => {
      if (slot && slot !== el && slot !== bridgeOut) {
        try { if (!slot.paused) slot._expectedPause = true; slot.pause(); } catch (_) {}
      }
    });

    switchingSrc = true;
    activeAudio = el;
    activeSrc = track.audioUrl;
    syncAudioLoopFlag();
    try { el.playbackRate = state.playbackRate || 1; } catch (_) {}

    const srcChanged = el.src !== track.audioUrl;
    if (srcChanged || hardRestart) {
      el._manualSeek = false;
      el._manualSeekTarget = null;
      el._lastGoodTime = 0;
      el._naturalLoopHandled = false;
      // 同一元素换源时可能派发旧播放的 pause 事件；标记为换源加载中，
      // 避免被 pause 监听误判成“用户/系统暂停”而把刚切的新歌 UI 打回暂停。
      el._loadingNewSrc = true;
      el._expectedPause = false;
      if (hardRestart || el._forceReloadOnce) {
        // 兜底硬重载：同一 URL 也强制走 load()，从保存位置续播
        el._forceReloadOnce = false;
        el.src = track.audioUrl;
        try { el.load(); } catch (_) {}
      } else {
        // 关键：锁屏后台换歌不要显式 pause()/load()。直接赋新 src 并立刻 play()，
        // 否则 iOS 会把元素按成暂停或进入“图标在播、声音和进度都冻住”的假播放。
        el.src = track.audioUrl;
      }
      setAudioLoadingUI(true);
    } else if (el.readyState >= 3) {
      el._loadingNewSrc = false;
      setAudioLoadingUI(false);
    }
    switchingSrc = false;
    if (typeof seekTarget === 'number' && seekTarget > 0) {
      const wantPos = seekTarget;
      const restorePos = () => {
        if (token !== state.playToken || activeAudio !== el) return;
        try {
          if (Math.abs((el.currentTime || 0) - wantPos) > 1) { el._manualSeek = true; el.currentTime = wantPos; }
        } catch (_) {}
      };
      if (el.readyState >= 1) restorePos();
      else el.addEventListener('loadedmetadata', restorePos, { once: true });
    }
    applyVolume();
    if (bridgeOut) fadeOutAndPause(bridgeOut, 150);

    // 4.6-second playback stall watchdog: if a CDN hangs silently without firing error, auto-failover!
    if (track.isRemote) {
      playStallTimer = setTimeout(() => {
        if (token !== state.playToken || !state.isPlaying || activeAudio !== el) return;
        if (el.readyState < 3 && (el.currentTime || 0) < 0.2) {
          triggerSourceFailover(track, '当前线路连接超时', token);
        }
      }, 4600);
    }

    schedulePlaybackHealthProbe(1000, token);
    let playPromise;
    try { playPromise = el.play(); } catch (err) { playPromise = Promise.reject(err); }
    // 立刻挂起“真在播”校验：iOS 后台的 play() Promise 可能既不 resolve 也不 reject，
    // 不能只等 then/catch；若 1 秒内元素仍 paused/muted 或进度不动，就硬重载一次并重试。
    armLivePlaybackVerify(track, el, token, typeof seekTarget === 'number' ? seekTarget : 0);
    Promise.resolve(playPromise).then(() => {
      if (token !== state.playToken || activeAudio !== el) return;
      state._startInFlight = false;
      el._loadingNewSrc = false;
      el._expectedPause = false;
      el._bgPlayRetries = 0;
      audioUnlocked = true;
      setAudioLoadingUI(false);
      if (!state.isPlaying) {
        // 起播过程中用户已经点了暂停：立刻进入静音暂停（不 pause 元素）或真正暂停
        if (isIOSStandaloneMode() && !state.useWebAudio && !el.paused && !el.ended) {
          startSilentKeepAlive(el, Number(el.currentTime) || Number(state.currentTime) || 0);
        } else {
          try { el._expectedPause = true; el.pause(); } catch (_) {}
        }
        syncMediaSessionState(true);
        renderTransportUI();
        return;
      }
      applyVolume();
      updateMediaSession(track);
      syncMediaSessionState(true);
      scheduleNowPlayingPin(track, true);
      scheduleNextPreload();
      armLivePlaybackVerify(track, el, token, typeof seekTarget === 'number' ? seekTarget : 0);
    }).catch(err => {
      if (token !== state.playToken || activeAudio !== el) return;
      state._startInFlight = false;
      el._loadingNewSrc = false;
      clearPlayStallTimer();
      setAudioLoadingUI(false);
      const errName = err?.name || '';
      if (errName === 'AbortError') {
        // 换源打断旧 play() 属正常；但若仍在播态且 300ms 后元素是暂停的，补一次硬重载
        setTimeout(() => {
          if (token !== state.playToken || !state.isPlaying || activeAudio !== el) return;
          if (el.paused || el.ended) {
            if ((el._bgPlayRetries || 0) < 1) {
              el._bgPlayRetries = (el._bgPlayRetries || 0) + 1;
              startAudioForTrack(track, false, Math.max(0.2, Number(state.currentTime) || 0), false, { hardRestart: true });
            } else {
              state.isPlaying = false;
              syncMediaSessionState(true);
              renderTransportUI();
              persistPlaybackSnapshot(true);
            }
          }
        }, 300);
        return;
      }
      if (errName === 'NotAllowedError') {
        // 锁屏/后台首次起播被拒时，立刻在同一个事件回合里硬重载重试一次（从原位置续播）；
        // 仍失败才如实翻成暂停，绝不保留“图标在播、没有声音”的假状态。
        if (state.isPlaying && (el._bgPlayRetries || 0) < 1 && track.audioUrl) {
          el._bgPlayRetries = (el._bgPlayRetries || 0) + 1;
          const pos = Math.max(0.2, Number(state.currentTime) || Number(el.currentTime) || 0);
          startAudioForTrack(track, false, pos, false, { hardRestart: true });
          return;
        }
        el._bgPlayRetries = 0;
        state.isPlaying = false;
        syncMediaSessionState(true);
        renderTransportUI();
        persistPlaybackSnapshot(true);
        // 滑切触发的自动播放被拦截时不再弹出提示浮层，避免快速滑歌时顶部残留一条黑条；
        // 只有用户主动点播放被拦截才给一次轻提示。
        const fromSwipe = Date.now() < (window.__swipeAutoplayUntil || 0);
        if (!fromSwipe) showToast('轻点播放按钮开始出声', 1800);
        return;
      }
      triggerSourceFailover(track, '当前格式不支持', token);
    });

    fetchLyricsForTrack(track, false, token);
    renderTransportUI();
    startSpectrumLoop();
    if (token === state.playToken) persistPlaybackSnapshot(true);
  }

  function setAudioQuality(q) {
    if (!QUALITY_LABELS[q] || state.quality === q) return;
    state.quality = q;
    if ($('quality-select')) $('quality-select').value = q;
    if ($('modal-quality-select')) $('modal-quality-select').value = q;
    if ($('player-quality-select')) $('player-quality-select').value = q;

    const clearCandCache = t => {
      if (!t || !t.isRemote) return;
      if (Array.isArray(t.candidates)) {
        t.candidates.forEach(c => {
          if (c.source !== 'apple') c.audioUrl = '';
          delete c.qualityTag;
        });
      }
      if (t.source !== 'apple') {
        t.audioUrl = '';
        delete t.qualityTag;
        delete t.feedExpireAt;
        delete t._fullUpgradeExhausted;
      }
    };
    Object.values(state.remote).forEach(clearCandCache);
    state.dailyTracks.forEach(clearCandCache);
    state.searchResults.forEach(clearCandCache);
    prewarmCache.clear();
    persistState();

    const cur = getTrackById(state.currentTrackId);
    if (cur && cur.isRemote && state.isPlaying) {
      const pos = state.currentTime || 0;
      showToast(`已切换音质为「${QUALITY_LABELS[q]}」，正在重新加载…`);
      startAudioForTrack(cur, false, pos);
    } else {
      showToast(`优先音质已设为：${QUALITY_LABELS[q]}`);
    }
  }

  // =========================================================================
  // 12b. SEGMENTED CONTROL LENS (Apple-style sliding pill indicator)
  // =========================================================================
  function syncSegLenses() {
    document.querySelectorAll('.seg-tabs, .feed-mode-pills').forEach(box => {
      const active = box.querySelector('.active');
      if (!active || !active.offsetWidth) return;
      box.style.setProperty('--lens-x', active.offsetLeft + 'px');
      box.style.setProperty('--lens-y', active.offsetTop + 'px');
      box.style.setProperty('--lens-w', active.offsetWidth + 'px');
      box.style.setProperty('--lens-h', active.offsetHeight + 'px');
    });
  }
  window.addEventListener('resize', () => requestAnimationFrame(syncSegLenses), { passive: true });

  function closeGlassPicker() {
    $('picker-modal')?.classList.add('hidden');
  }

  function openGlassPicker({ title, subtitle = '', options = [], onSelect }) {
    const modal = $('picker-modal');
    const titleEl = $('picker-modal-title');
    const subEl = $('picker-modal-sub');
    const box = $('picker-modal-options');
    if (!modal || !box) return;
    if (titleEl) titleEl.textContent = title || '选择选项';
    if (subEl) {
      subEl.textContent = subtitle;
      subEl.classList.toggle('hidden', !subtitle);
    }
    box.innerHTML = options.map((opt, idx) => `
      <button type="button" class="picker-option${opt.active ? ' active' : ''}" data-picker-idx="${idx}">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;flex:1">
          ${opt.badge ? `<span class="src-icon ${opt.badgeClass || ''}" style="width:28px;height:28px;font-size:12px">${escapeHtml(opt.badge)}</span>` : ''}
          <div style="min-width:0;flex:1">
            <div style="font-size:14px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(opt.label)}</div>
            ${opt.desc ? `<div class="picker-option__sub">${escapeHtml(opt.desc)}</div>` : ''}
          </div>
        </div>
        <div class="picker-check">${opt.active ? '✓' : ''}</div>
      </button>
    `).join('');
    box.onclick = e => {
      const btn = e.target.closest('[data-picker-idx]');
      if (!btn) return;
      const idx = Number(btn.dataset.pickerIdx);
      closeGlassPicker();
      if (typeof onSelect === 'function' && options[idx]) onSelect(options[idx]);
    };
    modal.classList.remove('hidden');
  }

  function openQualityPicker() {
    const descs = {
      hires: '最高母带品质（支持源优先无损母带）',
      flac: '无损 FLAC 音质（推荐，均衡稳定）',
      '320': '高音质 320kbps MP3 / AAC',
      '128': '流畅省流模式（弱网快速起播）'
    };
    openGlassPicker({
      title: '选择优先音质',
      subtitle: '切换后会为你重新加载当前播放曲目的对应音质',
      options: Object.keys(QUALITY_LABELS).map(k => ({
        value: k,
        label: QUALITY_LABELS[k],
        desc: descs[k] || '',
        active: state.quality === k
      })),
      onSelect: opt => setAudioQuality(opt.value)
    });
  }

  function openEqPicker() {
    const sel = $('modal-eq-select') || $('eq-select');
    const items = sel
      ? Array.from(sel.options).map(o => ({ value: o.value, label: o.text }))
      : [
          { value: 'flat', label: '原声均衡' },
          { value: 'bass', label: '深沉重低音' },
          { value: 'vocal', label: '通透人声' },
          { value: 'spatial', label: '空间环绕' }
        ];
    openGlassPicker({
      title: '选择音效预设',
      options: items.map(it => ({
        value: it.value,
        label: it.label,
        active: state.eqPreset === it.value
      })),
      onSelect: opt => {
        applyEqPreset(opt.value);
        showToast(`音效：${opt.label}`);
      }
    });
  }

  function switchToNextSource() {
    const track = getTrackById(state.currentTrackId);
    if (!track || !track.isRemote) {
      showToast('当前本地曲目无需切换音源');
      return;
    }
    const cands = Array.isArray(track.candidates) ? track.candidates : [];
    if (!cands.length) {
      showToast('正在为当前歌曲全网搜索可用音源…');
      expandCandidatesAndOpenPicker(track);
      return;
    }
    const curIdx = track.activeCandidateIndex || 0;
    const opts = cands.map((c, idx) => {
      const srcCfg = state.sources[c.source] || {};
      const h = state.sourceHealth[c.source];
      const healthDesc = h ? (h.ok ? `自检在线 ${h.ms}ms` : '自检异常') : '可用源';
      const qDesc = c.qualityTag ? `${c.qualityTag} · ` : '';
      return {
        idx,
        badge: srcCfg.badge || '♪',
        badgeClass: srcCfg.badgeClass || '',
        label: `${SOURCE_LABELS[c.source] || srcCfg.name || c.source} · ${c.title || track.title}`,
        desc: `${qDesc}${c.artist || track.artist || ''} · ${healthDesc}`,
        active: idx === curIdx
      };
    });
    opts.push({
      action: 'expand',
      badge: '↻',
      badgeClass: 'src-apple',
      label: '全网重新搜索更多备用音源',
      desc: '从 5 大精选平台中重新匹配完整版链路',
      active: false
    });
    openGlassPicker({
      title: '切换播放音源',
      subtitle: `${track.title}（共 ${cands.length} 个已匹配音源，点击即刻切换）`,
      options: opts,
      onSelect: async opt => {
        if (opt.action === 'expand') {
          await expandCandidatesAndOpenPicker(track);
          return;
        }
        if (typeof opt.idx === 'number') {
          track.activeCandidateIndex = opt.idx;
          if (cands[opt.idx]) delete cands[opt.idx]._isShortPreview;
          delete track.feedExpireAt;
          track._fullUpgradeExhausted = true;
          const nextLabel = SOURCE_LABELS[cands[opt.idx]?.source] || '备用源';
          showToast(`正在切换至 ${nextLabel}…`);
          state.isPlaying = true;
          startAudioForTrack(track, true, null, true);
        }
      }
    });
  }

  async function expandCandidatesAndOpenPicker(track) {
    showToast(`正在全网搜寻「${track.title}」的更多音源…`);
    const merged = await searchAllMerged(`${track.title} ${track.artist || ''}`, 4);
    const hit = merged.find(m => Array.isArray(m.candidates) && m.candidates.length) || merged[0];
    if (hit && Array.isArray(hit.candidates) && hit.candidates.length) {
      const existing = Array.isArray(track.candidates) ? track.candidates : [];
      const seen = new Set(existing.map(c => `${c.source}:${c.sourceId}`));
      hit.candidates.forEach(c => {
        const k = `${c.source}:${c.sourceId}`;
        if (!seen.has(k)) { seen.add(k); existing.push(c); }
      });
      track.candidates = existing;
      track._expanded = true;
      registerRemote(track);
      renderTransportUI();
      switchToNextSource();
    } else {
      showToast('暂未搜到更多可切换音源');
    }
  }

  let lastMediaPosSyncAt = 0;
  // 锁屏 / 通知栏 / 控制中心的播放状态与进度（支持拖动进度条）
  function syncMediaSessionState(force = false) {
    if (!('mediaSession' in navigator)) return;
    try {
      // 每次都强制写入：iOS 的 JS 属性值可能已是 playing，但锁屏小组件仍停在 paused；
      // 跳过同值赋值会让小组件一直显示暂停。
      navigator.mediaSession.playbackState = !state.currentTrackId ? 'none' : ((state.isPlaying && !state._resolving) ? 'playing' : 'paused');
    } catch (_) {}
    try {
      if (typeof navigator.mediaSession.setPositionState !== 'function') return;
      const dur = Number((activeAudio && activeAudio._silentPaused && state._silentDuration) || state.duration || 0);
      if (!(dur > 0) || !isFinite(dur) || !state.currentTrackId) return;
      const now = Date.now();
      if (!force && now - lastMediaPosSyncAt < 900) return;
      lastMediaPosSyncAt = now;
      let rawPos = Number(state.currentTime) || 0;
      if (activeAudio && activeSrc) {
        if (activeAudio._silentPaused && typeof state._silentPauseAt === 'number') rawPos = state._silentPauseAt;
        else if (Number.isFinite(activeAudio.currentTime)) rawPos = activeAudio.currentTime;
      }
      const pos = Math.max(0, Math.min(dur, rawPos));
      navigator.mediaSession.setPositionState({ duration: dur, playbackRate: state.playbackRate || 1, position: pos });
    } catch (_) {}
  }

  // ---- 锁屏 Now Playing 会话归属保持 ----
  // 真机问题：只要在声匣点暂停，iOS 会把锁屏卡片切到 QQ 音乐（另一条 Now Playing 会话），
  // 再点就会打开/播放 QQ 音乐。暂停后多次重写我们的 metadata + playbackState + positionState，
  // 让系统把声匣的卡片留在锁屏上；同时暂停期用无声 WAV 占住真实音频会话（不能只 muted）。
  let nowPlayingPinTimers = [];
  function clearNowPlayingPinTimers() {
    nowPlayingPinTimers.forEach(t => clearTimeout(t));
    nowPlayingPinTimers = [];
  }
  function scheduleNowPlayingPin(track, wantPlaying) {
    clearNowPlayingPinTimers();
    const trackId = track && track.id;
    if (!trackId || !('mediaSession' in navigator)) return;
    const want = !!wantPlaying;
    [120, 450, 1100, 2400].forEach(ms => {
      const timer = setTimeout(() => {
        if (state.currentTrackId !== trackId) return;
        if (!!state.isPlaying !== want) return;
        if (state._resolving) return;
        const cur = getTrackById(trackId);
        if (cur) updateMediaSession(cur);
      }, ms);
      nowPlayingPinTimers.push(timer);
    });
  }

  // ---- 播放冻结探针（iOS 26 WebKit 锁屏暂停→播放后的“假播放”卡死） ----
  // 现象：元素 paused=false、readyState=4，play() 正常 resolve，不报错也不触发事件，
  // 但 currentTime 永远不前进、完全没声音；系统小组件进度条只是按 PositionState 外推在走。
  // WebKit 社区确认唯一可靠恢复：pause() 后立刻 play()。这里用“墙钟时间 vs currentTime”
  // 检测冻结，自动做 pause→play；多次失败且在前台时整曲重载兜底。
  let playbackHealthTimer = null;
  function clearPlaybackHealthProbe() {
    if (playbackHealthTimer) { clearTimeout(playbackHealthTimer); playbackHealthTimer = null; }
  }
  function schedulePlaybackHealthProbe(delay = 900, expectedEpoch = null) {
    clearTimeout(playbackHealthTimer);
    const el = activeAudio;
    const epoch = expectedEpoch !== null ? expectedEpoch : state.playToken;
    if (!el || !state.isPlaying || epoch !== state.playToken || el.paused || el.ended || el.seeking) { playbackHealthTimer = null; return; }
    if (el.readyState < 2 || el._loadingNewSrc || el._repairingFrozen) { playbackHealthTimer = null; return; }
    const startT = Number(el.currentTime) || 0;
    const startedAt = performance.now();
    playbackHealthTimer = setTimeout(() => {
      playbackHealthTimer = null;
      if (epoch !== state.playToken || !state.isPlaying || activeAudio !== el || el.paused || el.ended || el.seeking) return;
      if (el._loadingNewSrc || el._repairingFrozen) return;
      if (el.readyState < 3) { schedulePlaybackHealthProbe(700, epoch); return; }
      const elapsed = (performance.now() - startedAt) / 1000;
      const rate = Number(el.playbackRate) || state.playbackRate || 1;
      const expected = elapsed * rate;
      if (expected < 0.3) { schedulePlaybackHealthProbe(650, epoch); return; }
      const nowT = Number(el.currentTime) || 0;
      const moved = nowT - startT;
      const wrappedBack = moved < -2; // loop 正常回绕或用户往回拖
      if (wrappedBack || moved >= Math.min(0.18, expected * 0.25)) {
        el._frozenRepairAttempts = 0; // 时间正常前进
        return;
      }
      repairFrozenPlayback(el, epoch);
    }, Math.max(200, delay));
  }
  function repairFrozenPlayback(el, expectedEpoch = null) {
    const epoch = expectedEpoch !== null ? expectedEpoch : state.playToken;
    if (!el || epoch !== state.playToken || activeAudio !== el || !state.isPlaying || el._repairingFrozen) return;
    const attempts = el._frozenRepairAttempts || 0;
    if (attempts >= 3) {
      if (document.visibilityState === 'visible') {
        // 前台最后兜底：整曲重载当前音源并从原位置续播
        el._frozenRepairAttempts = 0;
        const tr = getTrackById(state.currentTrackId);
        if (tr && epoch === state.playToken) {
          const pos = Number(state.currentTime) || Number(el.currentTime) || 0;
          startAudioForTrack(tr, false, pos > 0.5 ? pos : null);
        }
      } else {
        schedulePlaybackHealthProbe(1200, epoch);
      }
      return;
    }
    el._frozenRepairAttempts = attempts + 1;
    el._repairingFrozen = true;
    clearPlaybackHealthProbe();
    if (!el.paused && !el.ended) {
      el._expectedPause = true;
      try { el.pause(); } catch (_) {}
    }
    setTimeout(() => {
      if (epoch !== state.playToken || !state.isPlaying || activeAudio !== el) { el._repairingFrozen = false; return; }
      if (state.useWebAudio) ensureAudioCtx();
      applyVolume();
      el._loadingNewSrc = false;
      let p;
      try { p = el.play(); } catch (_) { p = null; }
      if (p && p.then) {
        p.then(() => {
          el._repairingFrozen = false;
          if (epoch !== state.playToken || !state.isPlaying || activeAudio !== el) return;
          applyVolume();
          bindMediaSessionHandlers();
          syncMediaSessionState(true);
          startPlaybackFrameLoop();
          schedulePlaybackHealthProbe(900, epoch);
        }).catch(() => {
          el._repairingFrozen = false;
          if (epoch !== state.playToken || !state.isPlaying || activeAudio !== el) return;
          if (document.visibilityState === 'visible') {
            schedulePlaybackHealthProbe(700, epoch);
          } else {
            // 后台实在恢复不了就如实显示暂停，不再假播放
            state.isPlaying = false;
            stopPlaybackFrameLoop();
            syncMediaSessionState(true);
            renderTransportUI();
          }
        });
      } else {
        el._repairingFrozen = false;
        schedulePlaybackHealthProbe(900, epoch);
      }
    }, 80);
  }

  // iOS 只在音频真正成为 Now Playing 之后才认 Media Session 按钮：
  // 每次 playing 事件都重新注册，并显式清掉 ±10s 快进/快退，锁屏才会稳定显示上一首 / 下一首。
  function bindMediaSessionHandlers() {
    if (!('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const set = (name, fn) => { try { ms.setActionHandler(name, fn); } catch (_) {} };
    set('play', () => mediaSetPlaying(true));
    set('pause', () => mediaSetPlaying(false));
    set('stop', () => mediaSetPlaying(false));
    set('previoustrack', () => mediaPrevTrack());
    set('nexttrack', () => mediaNextTrack());
    set('seekto', e => {
      if (e && typeof e.seekTime === 'number') { seekTo(e.seekTime); syncMediaSessionState(true); }
    });
    set('seekbackward', null);
    set('seekforward', null);
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      const artwork = [];
      if (track.coverUrl) artwork.push({ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' });
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title || '声匣 · SONORA',
        artist: track.artist || '声匣 · SONORA',
        album: track.subtitle || '声匣 · SONORA',
        artwork
      });
    } catch (_) {}
    bindMediaSessionHandlers();
    syncMediaSessionState(true);
  }

  let cachedAccentRgb = '250, 45, 85';

  function startSpectrumLoop() {
    if (vizRaf) cancelAnimationFrame(vizRaf);
    const canvas = $('spectrum-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const buffer = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(32);

    function draw(ts) {
      if (!state.playerOverlayOpen) {
        vizRaf = 0;
        return;
      }
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const bars = 26, gap = 4;
      const w = (canvas.width - 24 - gap * (bars - 1)) / bars;

      if (analyser && state.isPlaying && state.useWebAudio) analyser.getByteFrequencyData(buffer);

      const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(0.6, `rgba(${cachedAccentRgb},0.84)`);
      grad.addColorStop(1, `rgba(${cachedAccentRgb},0.16)`);
      ctx.fillStyle = grad;

      for (let i = 0; i < bars; i++) {
        let val = 0.08;
        if (state.isPlaying) {
          if (state.useWebAudio && analyser) val = (buffer[i] || 0) / 255;
          else {
            const phase = (ts || 0) * 0.0046 + i * 0.44;
            val = 0.22 + 0.36 * Math.abs(Math.sin(phase)) + 0.16 * Math.abs(Math.cos(phase * 1.65));
          }
        }
        const h = Math.max(3, val * (canvas.height - 8));
        const x = 12 + i * (w + gap);
        const y = canvas.height - h;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 3);
        ctx.fill();
      }
      if (state.isPlaying && state.playerOverlayOpen) vizRaf = requestAnimationFrame(draw);
      else vizRaf = 0;
    }
    vizRaf = requestAnimationFrame(draw);
  }

  // =========================================================================
  // 9. LYRICS WATERFALL (Qishui -> Netease -> QQ -> Dynamic Search -> JOOX -> Meting -> LRCLIB)
  // =========================================================================
  async function fetchTextTimed(url, timeout = 4000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const r = await fetch(url, { signal: ctrl.signal, cache: 'no-store' });
      if (!r.ok) return '';
      const text = await r.text();
      // Meting mirrors occasionally answer with an HTML error/challenge page — reject it.
      if (/^\s*<(?:!doctype|html|head|body)/i.test(text)) return '';
      return text;
    } catch (_) {
      return '';
    } finally {
      clearTimeout(timer);
    }
  }

  async function fetchLyricsForTrack(track, forceRetry = false, expectedEpoch = null) {
    if (!track) return;
    const canRenderNow = () => state.currentTrackId === track.id && (expectedEpoch === null || expectedEpoch === state.playToken);
    if (!forceRetry && track.lyrics && track.lyrics.length) {
      if (canRenderNow()) { renderLyricsBox(track, true); updateInlineLyrics(track, true); }
      return;
    }
    if (track.isLocal) {
      track.lyricsState = 'none';
      if (canRenderNow()) { renderLyricsBox(track, true); updateInlineLyrics(track, true); }
      return;
    }

    // Per-track request id + epoch ownership: stale lyric response never overwrites a newly switched track's UI.
    const reqId = (track._lyricsReqId || 0) + 1;
    track._lyricsReqId = reqId;
    track.lyricsState = 'loading';
    if (canRenderNow()) { renderLyricsBox(track, true); updateInlineLyrics(track, true); }

    const deadline = Date.now() + 14000;
    const timeLeft = () => Date.now() < deadline;
    let rawLrc = '';
    const cands = Array.isArray(track.candidates) ? track.candidates : [];
    const mainArtist = String(track.artist || '').split(/[\/,&、，]|feat\.?/i)[0].trim();
    const lyrQuery = mainArtist && mainArtist !== '未知歌手' && mainArtist !== '自动匹配歌手' ? `${track.title} ${mainArtist}` : track.title;

    try {
      // 1. Qishui lyrics (/lyric?track_id=)
      const qs = cands.find(c => c.source === 'qishui');
      if (!rawLrc && timeLeft() && qs && state.sources.qishui?.enabled) {
        try {
          const base = getQishuiBase();
          const d = await fetchJSON(`${base}/lyric?${new URLSearchParams({ track_id: qs.meta?.trackId || qs.sourceId })}`, 4500);
          rawLrc = d?.data?.lrc || d?.data?.lyric || d?.lrc || d?.lyric || '';
        } catch (_) {}
      }
      // 2. Cached Netease candidate lyrics (Meting -> Worker)
      const ne = cands.find(c => c.source === 'netease');
      if (!rawLrc && timeLeft() && ne) {
        const lid = String(ne.meta?.lyricId || ne.sourceId);
        rawLrc = await fetchTextTimed(`https://api.injahow.cn/meting/?${new URLSearchParams({ server: 'netease', type: 'lrc', id: lid })}`, 4000);
        if (!rawLrc && state.workerUrl && timeLeft()) {
          try {
            const d = await fetchJSON(`${state.workerUrl}/netease-lyric?${new URLSearchParams({ id: lid })}`, 4000);
            rawLrc = d?.lrc || '';
          } catch (_) {}
        }
      }
      // 3. Cached QQ candidate lyrics
      const qq = cands.find(c => c.source === 'qq');
      if (!rawLrc && timeLeft() && qq) {
        try {
          const d = await fetchJSON(`${state.sources.qq.endpoint}/lyric?${new URLSearchParams({ mid: qq.meta?.mid || qq.sourceId })}`, 5500);
          rawLrc = d?.data?.lrc || '';
        } catch (_) {}
      }
      // 4. Dynamic QQ lyric lookup (fixes tracks matched only on Apple/Daily Mix/Imported)
      if (!rawLrc && timeLeft()) {
        try {
          const hits = await searchQQ(lyrQuery, 3);
          const tKey = foldText(track.title);
          const match = hits.find(h => foldText(h.title) === tKey) || hits[0];
          if (match?.meta?.mid || match?.sourceId) {
            const d = await fetchJSON(`${state.sources.qq.endpoint}/lyric?${new URLSearchParams({ mid: match.meta?.mid || match.sourceId })}`, 5500);
            rawLrc = d?.data?.lrc || '';
          }
        } catch (_) {}
      }
      // 5. Dynamic NetEase lyric lookup + Meting / Worker fallback
      if (!rawLrc && timeLeft()) {
        try {
          const hits = await searchNetease(lyrQuery, 3);
          const tKey = foldText(track.title);
          const match = hits.find(h => foldText(h.title) === tKey) || hits[0];
          if (match) {
            const lid = String(match.meta?.lyricId || match.sourceId);
            rawLrc = await fetchTextTimed(`https://api.injahow.cn/meting/?${new URLSearchParams({ server: 'netease', type: 'lrc', id: lid })}`, 4000);
            if (!rawLrc && state.workerUrl && timeLeft()) {
              try {
                const d = await fetchJSON(`${state.workerUrl}/netease-lyric?${new URLSearchParams({ id: lid })}`, 4000);
                rawLrc = d?.lrc || '';
              } catch (_) {}
            }
          }
        } catch (_) {}
      }
      // 6. JOOX lyric candidate fallback
      const jx = cands.find(c => c.source === 'joox');
      if (!rawLrc && timeLeft() && jx) {
        if (jx.rawLrc) rawLrc = jx.rawLrc;
        else {
          try {
            await resolveJoox(jx);
            if (jx.rawLrc) rawLrc = jx.rawLrc;
          } catch (_) {}
        }
      }
      // 7. LRCLIB fallback
      if (!rawLrc && timeLeft()) {
        try {
          const list = await fetchJSON(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: track.title, artist_name: mainArtist || track.artist || '' })}`, 6000);
          const hit = Array.isArray(list) ? (list.find(x => x?.syncedLyrics) || list[0]) : null;
          rawLrc = hit?.syncedLyrics || hit?.plainLyrics || '';
        } catch (_) {}
      }
    } catch (_) {}

    if (track._lyricsReqId !== reqId) return; // superseded by a newer request for this same track
    const parsedObj = parseLrc(rawLrc);
    if (parsedObj.lines.length) {
      track.lyrics = parsedObj.lines;
      track.lyricsState = parsedObj.synced ? 'synced' : 'plain';
    } else {
      track.lyrics = [];
      track.lyricsState = 'none';
    }
    if (track.isRemote) registerRemote(track);
    if (canRenderNow()) { renderLyricsBox(track, true); updateInlineLyrics(track, true); }
  }

  function renderLyricsBox(track, force) {
    const box = $('lyrics-scroll-box');
    const badge = $('lyrics-type-badge');
    if (!box || !track) return;

    if (track.lyricsState === 'loading') {
      badge.textContent = '歌词匹配中…';
      box.dataset.key = '';
      box.innerHTML = '<div style="color:rgba(255,255,255,0.55);font-size:15px">正在跨平台匹配同步歌词…</div>';
      return;
    }

    const hasLyrics = !!(track.lyrics && track.lyrics.length);
    const lines = hasLyrics ? track.lyrics : [
      { t: 0, text: `「${track.title}」` },
      { t: 10, text: '暂未匹配到歌词，可点击下方按钮重试。' }
    ];
    badge.textContent = hasLyrics
      ? (track.lyricsState === 'plain' ? '纯文本歌词' : '同步 LRC · 点击跳转')
      : '暂无歌词';

    const key = `${track.id}|${lines.length}|${track.lyricsState || ''}`;
    if (force || box.dataset.key !== key) {
      box.dataset.key = key;
      box.dataset.active = '-1';
      box.innerHTML = lines.map((l, i) => `<div class="lyric-line" data-lyric-idx="${i}" data-lyric-t="${l.t}">${escapeHtml(l.text)}</div>`).join('')
        + (!hasLyrics && !track.isLocal ? '<div style="margin-top:10px"><button type="button" id="retry-lyrics-btn" class="lg-btn lg-btn--sm" style="color:#fff">↻ 重新匹配歌词</button></div>' : '');
    }

    if (!hasLyrics || track.lyricsState === 'plain') {
      box.querySelectorAll('.lyric-line').forEach((el, i) => el.classList.toggle('active', i === 0));
      return;
    }

    let activeIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      if (state.currentTime >= lines[i].t) activeIdx = i;
    }
    if (box.dataset.active === String(activeIdx)) return;
    box.dataset.active = String(activeIdx);
    box.querySelectorAll('.lyric-line').forEach((el, i) => {
      el.classList.toggle('active', i === activeIdx);
      if (i !== activeIdx) el.style.removeProperty('--lyric-p');
    });
    const activeEl = box.querySelector(`[data-lyric-idx="${activeIdx}"]`);
    if (activeEl) {
      updateLyricKaraoke(track);
      box.scrollTo({ top: Math.max(0, activeEl.offsetTop - box.clientHeight / 2 + activeEl.clientHeight / 2), behavior: 'smooth' });
    }
  }

  // =========================================================================
  // 10. PLAYBACK ACTIONS
  // =========================================================================
  function syncPlayingRowClasses() {
    document.querySelectorAll('.track-row[data-play-track]').forEach(row => {
      const on = row.dataset.playTrack === state.currentTrackId;
      row.classList.toggle('playing', on);
      const cover = row.querySelector('.track-cover');
      if (!cover) return;
      let eq = cover.querySelector('.eq-bars');
      if (on && !eq) {
        eq = document.createElement('span');
        eq.className = 'eq-bars';
        eq.setAttribute('aria-hidden', 'true');
        eq.innerHTML = '<i></i><i></i><i></i>';
        cover.appendChild(eq);
      } else if (!on && eq) {
        eq.remove();
      }
    });
  }

  function playTrack(trackId, opts = {}) {
    hideToast();
    const track = getTrackById(trackId);
    if (!track) return;
    const nowSec = Math.floor(Date.now() / 1000);
    const hasReadyUrl = !opts.forceResolve && !!track.audioUrl && !isDeadUrl(track.audioUrl) && !isUnsupportedAudioUrl(track.audioUrl, track.qualityTag) && (!track.feedExpireAt || Number(track.feedExpireAt) > nowSec + 20);
    unlockMobileAudio(hasReadyUrl);
    track._failoverCount = 0;
    // 手动点歌/切歌时重新给所有候选一次机会（之前自动容灾失败的 _bad 不带到新一轮）
    if (track.isRemote && Array.isArray(track.candidates)) track.candidates.forEach(c => { if (c) c._bad = false; });
    if (track.isRemote && !opts.keepCandidate && opts.forceResolve) track.activeCandidateIndex = 0;
    const queueAdded = !state.queue.includes(trackId);
    if (queueAdded) state.queue.push(trackId);
    state.currentTrackId = trackId;
    state._restoredTrackId = null;
    state._audioTrackId = trackId;
    state._liveFailTrackId = trackId;
    state._liveFailCount = 0;
    if (activeAudio) activeAudio._bgPlayRetries = 0;
    state.isPlaying = true;
    clearSilentPauseTimer();
    state._silentPauseAt = null;
    state._silentDuration = null;
    state._resumePosition = 0;
    state._shouldResumeAfterInterrupt = false;
    state._audioSessionInterrupted = false;
    clearTimeout(state._interruptGuardTimer);
    const dailyIdx = state.dailyTracks.findIndex(t => t.id === trackId);
    if (dailyIdx >= 0) state.feedIndex = dailyIdx;
    state.currentTime = 0;
    state.duration = track.duration || 0;
    updateProgressUI();
    // 若新曲还没解析出可用 URL，先标记解析中：期间锁屏显示新曲但播放态为 paused，
    // 等音源就绪、真的开始出声后再切 playing；不要在旧歌还响着时显示成新歌正在播。
    const willResolveNow = !!(track.isRemote && (opts.forceResolve || !track.audioUrl || isDeadUrl(track.audioUrl) || isUnsupportedAudioUrl(track.audioUrl, track.qualityTag)));
    state._resolving = willResolveNow;
    // 暂停态切歌：先把无声保活 WAV 换成“新曲时长 + 位置 0”再更新锁屏标题，
    // 否则锁屏会出现一瞬间“新歌标题 + 上一首 0:06 进度 + 混合剩余时长”。
    const prevSilentEl = (activeAudio && activeAudio._silentPaused) ? activeAudio : ((bridgingAudio && bridgingAudio._silentPaused) ? bridgingAudio : null);
    if (prevSilentEl && !willResolveNow) {
      activeAudio = prevSilentEl;
      activeSrc = SILENT_WAV;
      startSilentKeepAlive(prevSilentEl, 0, { duration: Number(track.duration) || Number(state.duration) || 0 });
    }
    // 立即更新锁屏/控制中心元数据与播放态，不等音频 play() resolve：
    // 这样点下一首/上一首时小组件标题、封面、时长和图标会同步切换，而不是停在上一首。
    clearNowPlayingPinTimers();
    updateMediaSession(track);
    scheduleNowPlayingPin(track, true);
    // 切歌瞬间立刻写快照（sessionStorage + localStorage），即使 WebView 在锁屏期间被回收，
    // 重新打开恢复的也是这首新歌而不是上一首的旧进度。
    persistPlaybackSnapshot(true);
    const now = new Date();
    const tStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    state.history = [{ id: trackId, playedAt: tStr }, ...state.history.filter(h => h.id !== trackId)].slice(0, 40);
    if (track.isRemote) registerRemote(track);
    persistState();

    startAudioForTrack(track, true, null, !!opts.forceResolve);
    const playEpochAtStart = state.playToken;
    // 不等 playing 事件：起播后 300ms 就预解析并预热下一首，避免短歌/网络慢时下一首还没就绪
    setTimeout(() => { if (playEpochAtStart === state.playToken && state.currentTrackId === trackId && state.isPlaying) scheduleNextPreload(); }, 300);
    if (opts.openPlayer) openPlayerOverlay('cover');
    syncPlayingRowClasses();
    if ($('badge-history')) $('badge-history').textContent = state.history.length;
    if (queueAdded || opts.refreshQueue) renderQueueLists();
    renderHomeHistory();
    renderTransportUI();
  }

  // iOS 主屏 PWA 的锁屏暂停：不真正暂停 <audio>，只把音量静音并记下暂停点。
  // 原因：iOS 26 WebKit 在锁屏上 pause 后再次 play 经常把媒体元素卡进“paused=false 但时间不走、
  // 没声音”的冻结态（手动 pause→play 才能恢复）。保持元素一直在播，恢复时只需 seek 回暂停点
  // 并恢复音量，完全绕开 pause→play。超过 10 分钟仍未恢复才真正 pause 释放资源。
  let silentPauseTimer = null;
  function clearSilentPauseTimer() {
    if (silentPauseTimer) { clearTimeout(silentPauseTimer); silentPauseTimer = null; }
  }
  function startSilentKeepAlive(el, pos, opts = {}) {
    if (!el) return;
    setPlaybackAudioSessionType('playback');
    const track = getTrackById(state.currentTrackId);
    let dur = Number(opts.duration);
    if (!(dur > 1) && Number.isFinite(Number(el.duration)) && Number(el.duration) > 1) dur = Number(el.duration);
    if (!(dur > 1)) dur = Number(state.duration) || Number(track && track.duration) || 60;
    dur = Math.max(2, Math.min(1800, Math.round(dur)));
    const rawPos = Number.isFinite(Number(pos)) ? Number(pos) : (Number(state.currentTime) || Number(el.currentTime) || 0);
    const pausePos = Math.max(0, Math.min(dur - 0.2, rawPos));
    el._silentPaused = true;
    state._silentPauseAt = pausePos;
    state._silentDuration = dur;
    state.currentTime = pausePos;
    try {
      el._expectedPause = false;
      el.muted = false;
      el.volume = 1;
      el.loop = true;
      activeSrc = SILENT_WAV;
      const url = getSilentWavBlobUrl(dur);
      if (el.src !== url) {
        el.src = url;
        try { el.load(); } catch (_) {}
      }
      el._loadingNewSrc = true;
      const seekToPause = () => {
        if (!el._silentPaused) return;
        try {
          if (Math.abs((Number(el.currentTime) || 0) - pausePos) > 0.12) {
            el._manualSeek = true;
            el.currentTime = pausePos;
          }
        } catch (_) {}
      };
      try { el.currentTime = pausePos; } catch (_) {}
      if (el.readyState >= 1) seekToPause();
      else el.addEventListener('loadedmetadata', seekToPause, { once: true });
      const p = el.play();
      if (p && p.catch) p.catch(() => {});
    } catch (_) {}
    clearSilentPauseTimer();
    silentPauseTimer = setTimeout(finalizeSilentPause, 10 * 60 * 1000);
  }

  function finalizeSilentPause() {
    silentPauseTimer = null;
    const el = activeAudio;
    if (!el || !el._silentPaused || state.isPlaying) return;
    const pos = typeof state._silentPauseAt === 'number' ? state._silentPauseAt : (Number(state.currentTime) || 0);
    el._silentPaused = false;
    state._silentPauseAt = null;
    state._silentDuration = null;
    state.currentTime = pos;
    clearTimeout(window.__liveVerifyTimer);
    stopPlaybackFrameLoop();
    try { el._expectedPause = true; if (!el.paused) el.pause(); } catch (_) {}
    try { el.removeAttribute('src'); } catch (_) {}
    activeSrc = '';
    applyVolume();
    const track = getTrackById(state.currentTrackId);
    if (track) updateMediaSession(track);
  }

  // 锁屏/控制中心 action 是幂等的「设为播放 / 设为暂停」，不能像 UI 开关那样 toggle。
  // 关键原则：任何“设为播放”都必须确保音频元素真的在出声、进度真的在走；
  // 若元素没加载/已暂停/静音卡住，就在同一个 action 事件栈里硬重载并从保存位置续播，
  // 绝不停留在“小组件显示播放中、实际没声音”的假播放。
  function mediaSetPlaying(want) {
    want = !!want;
    clearTimeout(state._interruptGuardTimer);
    state._shouldResumeAfterInterrupt = false;
    syncTrackIdentityFromAudio();
    if (want) {
      setPlaybackAudioSessionType('playback');
      unlockMobileAudio();
      if (!state.currentTrackId) {
        const firstId = state.queue[0] || state.dailyTracks[0]?.id;
        if (firstId) playTrack(firstId);
        else showToast('请先选择一首歌曲或搜索曲目');
        return;
      }
      const track = getTrackById(state.currentTrackId);
      if (!track) return;
      state._liveFailTrackId = track.id;
      state._liveFailCount = 0;
      // 新曲目正在同步起播（非异步解析）时不重复重启；异步解析超过 4s 仍卡着则允许强恢复
      if (state.isPlaying && state._startInFlight && Date.now() - (state._startAt || 0) < 4000) {
        syncMediaSessionState(true);
        renderTransportUI();
        return;
      }
      const hadSilent = !!(activeAudio && activeAudio._silentPaused);
      const sp = hadSilent ? (typeof state._silentPauseAt === 'number' ? state._silentPauseAt : (Number(state.currentTime) || 0)) : (Number(state.currentTime) || 0);
      state.isPlaying = true;
      state._resumePosition = 0;
      clearSilentPauseTimer();
      state._silentPauseAt = null;
      if (hadSilent) {
        // 从静音暂停恢复：不再依赖“把同一元素的 muted 关掉”——iOS 静音播放期间音频会话可能已挂起/元素冻结，
        // 解锁 muted 后看似在播实际没声。改为在同一次锁屏点击事件里硬重载当前曲并 seek 回暂停点起播。
        if (activeAudio) activeAudio._silentPaused = false;
        state.currentTime = sp;
        const dur0 = state.duration || track.duration || 0;
        const startAt = (dur0 > 0 && sp >= dur0 - 2) ? 0 : sp;
        startAudioForTrack(track, false, startAt > 0.3 ? startAt : null, false, { hardRestart: true });
        syncMediaSessionState(true);
        renderTransportUI();
        return;
      }
      const sameSrc = !!(activeAudio && activeSrc === track.audioUrl && track.audioUrl);
      const live = !!(sameSrc && !activeAudio.paused && !activeAudio.ended && activeAudio.readyState >= 2 && !activeAudio.muted && !activeAudio._loadingNewSrc);
      if (live) {
        if (state.useWebAudio) ensureAudioCtx();
        applyVolume();
        try { const p = activeAudio.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
        schedulePlaybackHealthProbe(900);
        bindMediaSessionHandlers();
        syncMediaSessionState(true);
        renderTransportUI();
        armLivePlaybackVerify(track, activeAudio, state.playToken, Number(activeAudio.currentTime) || 0);
        return;
      }
      // 元素没加载、已暂停、被静音或起播卡死：直接硬重载并从保存位置续播（同一次锁屏点击事件内）
      let resumeAt = Number(state.currentTime) || 0;
      if (sameSrc && !activeAudio.paused && !activeAudio.ended && !activeAudio.muted) resumeAt = Number(activeAudio.currentTime) || resumeAt;
      const dur = state.duration || track.duration || 0;
      if (dur > 0 && resumeAt >= dur - 2) resumeAt = 0;
      startAudioForTrack(track, false, resumeAt > 0.3 ? resumeAt : null, false, { hardRestart: true });
      syncMediaSessionState(true);
      renderTransportUI();
      return;
    }
    const audible = !!(state.isPlaying || (activeAudio && !activeAudio.paused) || bridgingAudio);
    if (!audible) {
      syncMediaSessionState(true);
      renderTransportUI();
      return;
    }
    state.isPlaying = false;
    clearPlayStallTimer();
    clearPlaybackHealthProbe();
    setAudioLoadingUI(false);
    stopPlaybackFrameLoop();
    clearTimeout(window.__msReassertTimer);
    clearTimeout(window.__liveVerifyTimer);
    // iOS 主屏 PWA：锁屏暂停走“静音继续播放”，不真正 pause 元素（绕开 pause→play 冻结 bug）
    const canSilentPause = isIOSStandaloneMode() && !state.useWebAudio && activeAudio && activeSrc && !activeAudio.paused && !activeAudio.ended;
    let silentPausedNow = false;
    if (canSilentPause) {
      if (!activeAudio._silentPaused) {
        const realPos = Number(activeAudio.currentTime) || Number(state.currentTime) || 0;
        // 暂停不能只把原曲 muted 留着：iOS 会把 muted 媒体元素当成不活跃会话，
        // 一点暂停就把锁屏卡片切到 QQ 音乐，随后 QQ 音乐自动播放。
        // 同一元素换成 1 秒全零样本 WAV 并 loop 播放，真实占住音频会话、绝对无声。
        startSilentKeepAlive(activeAudio, realPos);
      }
      state.currentTime = typeof state._silentPauseAt === 'number' ? state._silentPauseAt : state.currentTime;
      clearSilentPauseTimer();
      silentPauseTimer = setTimeout(finalizeSilentPause, 10 * 60 * 1000);
      silentPausedNow = true;
    }
    const audibleSlots = new Set();
    if (!silentPausedNow && activeAudio) audibleSlots.add(activeAudio);
    if (bridgingAudio && !(silentPausedNow && bridgingAudio === activeAudio)) audibleSlots.add(bridgingAudio);
    if (waAudio && !waAudio.paused && !(silentPausedNow && waAudio === activeAudio)) audibleSlots.add(waAudio);
    if (plainAudio && !plainAudio.paused && !(silentPausedNow && plainAudio === activeAudio)) audibleSlots.add(plainAudio);
    // 切歌解析音源期间，原元素可能仍在播放无声保活 WAV（此时 activeAudio 已置空）：
    // 用户这时点暂停必须保留它继续循环，不能把音频会话掐断让 QQ 音乐接管。
    const keepAliveEl = [...audibleSlots].find(el => el && el._silentPaused);
    if (keepAliveEl) {
      audibleSlots.delete(keepAliveEl);
      try {
        keepAliveEl._expectedPause = false;
        keepAliveEl.muted = false;
        keepAliveEl.volume = 1;
        keepAliveEl.loop = true;
        if (keepAliveEl.paused) { const kp = keepAliveEl.play(); if (kp && kp.catch) kp.catch(() => {}); }
      } catch (_) {}
      if (typeof state._silentPauseAt !== 'number') state._silentPauseAt = Number(state.currentTime) || 0;
    }
    audibleSlots.forEach(el => {
      if (!el) return;
      try {
        if (!el.paused) el._expectedPause = true;
        el.pause();
      } catch (_) {}
    });
    bridgingAudio = null;
    if (state.useWebAudio && audioCtx && audioCtx.state === 'running') { try { audioCtx.suspend().catch(() => {}); } catch (_) {} }
    persistPlaybackSnapshot(true);
    syncMediaSessionState(true);
    renderTransportUI();
    // 暂停后立刻重新声明声匣的 Now Playing 卡片，并在随后几秒重复拉回，防止 iOS 切到 QQ 音乐
    const pausedTrack = getTrackById(state.currentTrackId);
    if (pausedTrack) {
      updateMediaSession(pausedTrack);
      scheduleNowPlayingPin(pausedTrack, false);
    }
    if (window.__pendingVersionReload && document.visibilityState === 'visible') {
      window.__pendingVersionReload = false;
      setTimeout(() => location.reload(), 450);
    }
  }

  function togglePlayPause() {
    mediaSetPlaying(!state.isPlaying);
  }

  function isCurrentInDaily() {
    if (state.playContext !== 'daily') return false;
    if (!state.currentTrackId || !state.dailyTracks.length) return false;
    return state.dailyTracks.some(t => t.id === state.currentTrackId);
  }

  function mediaNextTrack() { playNext(); }
  function mediaPrevTrack() { playPrev(true); }

  function handleTrackEnd() {
    if (state.playMode === 'single') {
      if (activeAudio && activeSrc) {
        state.currentTime = 0;
        activeAudio._lastGoodTime = 0;
        try { activeAudio._manualSeek = true; activeAudio.currentTime = 0; } catch (_) {}
        activeAudio.play().catch(() => playTrack(state.currentTrackId));
        return;
      }
      playTrack(state.currentTrackId);
      return;
    }
    playNext();
  }

  function playQueueNext() {
    if (!state.queue.length) return;
    if (state.playMode === 'shuffle' && state.queue.length > 1) {
      const others = state.queue.filter(id => id !== state.currentTrackId);
      if (others.length) { playTrack(others[Math.floor(Math.random() * others.length)]); return; }
    }
    const idx = state.queue.indexOf(state.currentTrackId);
    const nextIdx = idx < 0 ? 0 : (idx + 1) % state.queue.length;
    playTrack(state.queue[nextIdx]);
  }

  function playQueuePrev(force = false) {
    if (!state.queue.length) return;
    if (!force && state.currentTime > 4) { seekTo(0); return; }
    const idx = state.queue.indexOf(state.currentTrackId);
    const prevIdx = idx < 0 ? state.queue.length - 1 : (idx - 1 + state.queue.length) % state.queue.length;
    playTrack(state.queue[prevIdx]);
  }

  function playRandomDailyNext() {
    const pool = state.dailyTracks.filter(t => t.id !== state.currentTrackId);
    if (!pool.length) {
      const only = state.dailyTracks[0];
      if (only) { state.playContext = 'daily'; state.queue = state.dailyTracks.map(t => t.id); playTrack(only.id, { refreshQueue: true }); }
      return;
    }
    const next = pool[Math.floor(Math.random() * pool.length)];
    state.playContext = 'daily';
    state.queue = state.dailyTracks.map(t => t.id);
    const idx = state.dailyTracks.findIndex(t => t.id === next.id);
    if (idx >= 0) state.feedIndex = idx;
    playTrack(next.id, { refreshQueue: true });
  }

  // 上一首 / 下一首统一入口：仅当播放上下文确实来自随听流时才按 dailyTracks 走；
  // 歌单/其它队列按自己的 queue 走（即使歌单里的歌碰巧也出现在随听列表里，也不能跳去随听）。
  function playNext() {
    syncTrackIdentityFromAudio();
    const dailyCtx = isCurrentInDaily() && state.dailyTracks.length > 1;
    if (state.playMode === 'shuffle') {
      if (dailyCtx) { playRandomDailyNext(); return; }
      if (state.queue.length > 1) { playQueueNext(); return; }
      if (state.currentTrackId) { playTrack(state.currentTrackId); return; }
    }
    if (dailyCtx) { stepFeed(1, true); return; }
    if (state.queue.length > 1) { playQueueNext(); return; }
    if (state.playContext === 'daily' && state.dailyTracks.length > 1) { stepFeed(1, true); return; }
    if (state.queue.length === 1 && state.currentTrackId) playTrack(state.queue[0]);
    else if (state.currentTrackId) playTrack(state.currentTrackId);
  }

  function playPrev(force = false) {
    syncTrackIdentityFromAudio();
    const dailyCtx = isCurrentInDaily() && state.dailyTracks.length > 1;
    if (dailyCtx) { stepFeed(-1, true); return; }
    if (!force && state.currentTime > 4) { seekTo(0); return; }
    if (state.queue.length > 1) { playQueuePrev(true); return; }
    if (state.playContext === 'daily' && state.dailyTracks.length > 1) { stepFeed(-1, true); return; }
    if (state.queue.length === 1 && state.currentTrackId) playTrack(state.queue[0]);
    else if (state.currentTrackId) playTrack(state.currentTrackId);
  }

  function seekTo(sec) {
    const track = getTrackById(state.currentTrackId);
    if (!track) return;
    const clamped = Math.max(0, Math.min(state.duration || track.duration || 0, sec));
    state.currentTime = clamped;
    if (activeAudio) {
      activeAudio._lastGoodTime = clamped;
      activeAudio._manualSeekTarget = clamped;
      try { activeAudio._manualSeek = true; activeAudio.currentTime = clamped; } catch (_) {}
      if (activeAudio._silentPaused) state._silentPauseAt = clamped;
    }
    updateProgressUI();
    syncMediaSessionState(true);
  }

  function setVolume(v) {
    state.volume = Math.max(0, Math.min(1, v));
    if (state.volume > 0 && state.muted) state.muted = false;
    applyVolume();
    updateVolumeUI();
    persistState();
  }

  function toggleMute() {
    state.muted = !state.muted;
    applyVolume();
    updateVolumeUI();
  }

  function cyclePlayMode() {
    const modes = ['list', 'single', 'shuffle'];
    const labels = { list: '列表循环', single: '单曲循环', shuffle: '随机播放' };
    state.playMode = modes[(modes.indexOf(state.playMode) + 1) % modes.length];
    syncAudioLoopFlag();
    scheduleNextPreload();
    persistState();
    renderTransportUI();
    showToast(`播放模式：${labels[state.playMode]}`);
  }

  function toggleFavorite(trackId) {
    if (!trackId) return;
    const i = state.favorites.indexOf(trackId);
    if (i >= 0) { state.favorites.splice(i, 1); showToast('已取消喜爱'); }
    else { state.favorites.unshift(trackId); showToast('已加入喜爱歌曲'); }
    persistState();
    renderAll();
  }

  // ---------- 不想听 / 倍速 / 下载 / 分享 / 「更多」底部操作面板 ----------
  function dislikeTrack(trackId) {
    const t = getTrackById(trackId);
    if (!t) return;
    const key = feedTrackKey(t);
    if (!state.dislikedKeys.includes(key)) state.dislikedKeys.unshift(key);
    state.dislikedKeys = state.dislikedKeys.slice(-300);
    const wasCurrent = state.currentTrackId === trackId;
    const idx = state.dailyTracks.findIndex(x => x.id === trackId);
    state.dailyTracks = state.dailyTracks.filter(x => x.id !== trackId);
    state.queue = state.queue.filter(id => id !== trackId);
    if (idx >= 0 && idx <= state.feedIndex) state.feedIndex = Math.max(0, Math.min(state.feedIndex, state.dailyTracks.length - 1));
    persistState();
    if (wasCurrent || state.isPlaying) {
      const next = state.dailyTracks[state.feedIndex] || state.dailyTracks[0];
      if (next) {
        state.playContext = 'daily';
        state.queue = state.dailyTracks.map(t => t.id);
        showToast('已标记「不想听」，换一首');
        playTrack(next.id, { refreshQueue: true });
        maybePrefetchFeedMore();
        return;
      }
      state.isPlaying = false;
      if (activeAudio) try { activeAudio.pause(); } catch (_) {}
      renderTransportUI();
      showToast('已标记「不想听」');
    } else {
      showToast('已标记「不想听」，以后少推这类歌');
    }
    renderFeedCard();
    maybePrefetchFeedMore();
  }

  function setPlaybackRate(rate) {
    const r = Number(rate) || 1;
    state.playbackRate = Math.max(0.5, Math.min(2.5, Math.round(r * 100) / 100));
    [waAudio, plainAudio, activeAudio].forEach(el => {
      if (el) { try { el.playbackRate = state.playbackRate; } catch (_) {} }
    });
    persistState();
    updateActionSheetLabels();
    syncMediaSessionState(true);
    showToast(`播放速度：${state.playbackRate}x`);
  }

  function openSpeedPicker() {
    const rates = [0.75, 1, 1.25, 1.5, 2];
    openGlassPicker({
      title: '倍速播放',
      subtitle: '倍速只影响本机播放速度，不会改变音质',
      options: rates.map(r => ({
        value: r,
        label: `${r}x`,
        desc: r === 1 ? '标准速度' : (r < 1 ? '放慢一点' : '加快播放'),
        active: Math.abs(state.playbackRate - r) < 0.01
      })),
      onSelect: opt => setPlaybackRate(opt.value)
    });
  }

  async function downloadTrack(trackId) {
    const t = getTrackById(trackId || state.currentTrackId);
    if (!t) { showToast('先选择一首歌曲'); return; }
    showToast('正在准备下载…');
    let url = t.audioUrl || '';
    if (!url && t.isRemote) {
      try { url = await resolveTrackMedia(t, null, false); } catch (_) {}
    } else if (!url && t.isLocal) {
      try { url = await localTrackUrl(t); } catch (_) {}
    }
    if (!url) { showToast('暂未解析到可下载的音源，请稍后再试'); return; }
    const base = `${t.title || '歌曲'} - ${t.artist || '未知歌手'}`.replace(/[\\/:*?"<>|]+/g, ' ').trim();
    const ext = /\.flac(\?|$)/i.test(url) ? 'flac' : (/\.m4a(\?|$)/i.test(url) ? 'm4a' : (/\.(m4v|mp4)(\?|$)/i.test(url) ? 'm4v' : 'mp3'));
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const blob = await res.blob();
      const a = document.createElement('a');
      const obj = URL.createObjectURL(blob);
      a.href = obj;
      a.download = `${base}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(obj), 30000);
      showToast(`已下载：${base}.${ext}`);
    } catch (_) {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}.${ext}`;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('已打开下载链接，若未自动保存请长按另存');
    }
  }

  async function shareTrack(trackId) {
    const t = getTrackById(trackId || state.currentTrackId);
    if (!t) { showToast('先选择一首歌曲'); return; }
    const url = 'https://noirluxe.dpdns.org/';
    const text = `我正在「声匣 SONORA」听《${t.title}》— ${t.artist}，一起来听：${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${t.title} - ${t.artist}`, text, url });
        return;
      }
    } catch (_) {}
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast('分享文案已复制，去粘贴给好友吧');
        return;
      }
    } catch (_) {}
    showToast(text);
  }

  let sheetTrackId = null;

  function openActionSheet(trackId) {
    const t = getTrackById(trackId || state.currentTrackId);
    if (!t) { showToast('先选择一首歌曲'); return; }
    sheetTrackId = t.id;
    if ($('action-sheet-cover')) $('action-sheet-cover').innerHTML = coverImgHtml(t, true);
    if ($('action-sheet-title')) $('action-sheet-title').textContent = t.title || '';
    if ($('action-sheet-artist')) $('action-sheet-artist').textContent = t.artist || '';
    updateActionSheetLabels();
    $('action-sheet-backdrop')?.classList.remove('hidden');
    requestAnimationFrame(() => $('action-sheet')?.classList.add('open'));
  }

  function closeActionSheet() {
    $('action-sheet')?.classList.remove('open');
    $('action-sheet-backdrop')?.classList.add('hidden');
  }

  function updateActionSheetLabels() {
    const modeLabels = { list: '列表循环', single: '单曲循环', shuffle: '随机播放' };
    const m = $('sheet-mode-label'); if (m) m.textContent = modeLabels[state.playMode] || '列表循环';
    const sp = $('sheet-speed-label'); if (sp) sp.textContent = `倍速 ${state.playbackRate}x`;
    const q = $('sheet-quality-label'); if (q) q.textContent = QUALITY_LABELS[state.quality] || '320k';
  }

  function handleSheetAction(action) {
    const tid = sheetTrackId || state.currentTrackId;
    const t = getTrackById(tid);
    if (action === 'mode') { cyclePlayMode(); updateActionSheetLabels(); return; }
    if (action === 'speed') { closeActionSheet(); openSpeedPicker(); return; }
    if (action === 'quality') { closeActionSheet(); openQualityPicker(); return; }
    closeActionSheet();
    if (!t) return;
    if (action === 'lyrics') {
      if (state.currentTrackId !== t.id) playTrack(t.id, { refreshQueue: true });
      openPlayerOverlay('lyrics');
    } else if (action === 'playlist') {
      openPlaylistModal(t.id);
    } else if (action === 'download') {
      downloadTrack(t.id);
    } else if (action === 'share') {
      shareTrack(t.id);
    }
  }

  // ---------- 播放页大字歌词（随进度逐字高亮） ----------
  function getActiveLyricIndex(track) {
    const lines = track && track.lyrics;
    if (!lines || !lines.length) return -1;
    let idx = 0;
    for (let i = 0; i < lines.length; i++) {
      if (state.currentTime >= lines[i].t) idx = i;
      else break;
    }
    return idx;
  }

  function updateInlineLyrics(track, force = false) {
    const nowEl = $('player-lyric-now');
    const nextEl = $('player-lyric-next');
    if (!nowEl || !nextEl) return;
    const key = track ? `${track.id}|${track.lyricsState || ''}|${(track.lyrics || []).length}` : '';
    if (force || nowEl.dataset.key !== key) {
      nowEl.dataset.key = key;
      nowEl.dataset.idx = '';
      nowEl.textContent = '';
      nextEl.textContent = '';
    }
    if (!track) return;
    if (track.lyricsState === 'loading') {
      nowEl.textContent = '歌词加载中…';
      nextEl.textContent = '';
      nowEl.style.setProperty('--lyric-p', '0%');
      return;
    }
    const lines = track.lyrics || [];
    if (!lines.length) {
      nowEl.textContent = track.isLocal ? '本地音乐 · 暂无歌词' : '暂无同步歌词';
      nextEl.textContent = '';
      nowEl.style.setProperty('--lyric-p', '100%');
      return;
    }
    const idx = getActiveLyricIndex(track);
    const cur = lines[idx];
    const next = lines[idx + 1];
    if (nowEl.dataset.idx !== String(idx)) {
      nowEl.dataset.idx = String(idx);
      nowEl.textContent = cur ? cur.text : '';
      nextEl.textContent = next ? next.text : '';
      nowEl.classList.remove('swap');
      void nowEl.offsetWidth;
      nowEl.classList.add('swap');
    }
    if (track.lyricsState === 'plain') {
      nowEl.style.setProperty('--lyric-p', '100%');
      return;
    }
    const t0 = Number(cur?.t || 0);
    const t1 = next ? Number(next.t) : Math.max(t0 + 6, state.duration || t0 + 8);
    const p = Math.max(0, Math.min(1, (state.currentTime - t0) / Math.max(0.4, t1 - t0)));
    nowEl.style.setProperty('--lyric-p', (p * 100).toFixed(1) + '%');
  }

  // =========================================================================
  // 11. SEARCH (Single Deduplicated Song Per Match)
  // =========================================================================
  let searchSeq = 0;

  async function runSearch() {
    const seq = ++searchSeq;
    state.searchSeq = seq;
    const q = state.searchQuery.trim();
    $('clear-search-btn')?.classList.toggle('hidden', !q);
    if (!q) {
      state.searchResults = [];
      state.searchLoading = false;
      renderSearch();
      return;
    }

    if (state.apiCache[q]) {
      state.apiCache[q] = state.apiCache[q].map(t => registerRemote(t) || t);
      state.searchResults = state.apiCache[q];
      state.searchLoading = false;
      renderSearch();
      return;
    }

    state.searchLoading = true;
    state.searchResults = [];
    renderSearch();

    // Progressive search: render immediately as the fastest source responds (~200ms), guarded by monotonic searchSeq!
    const merged = await searchAllMerged(q, 8, (partial) => {
      if (seq !== searchSeq || state.searchQuery.trim() !== q || !partial.length) return;
      const canon = partial.map(t => registerRemote(t) || t);
      state.searchResults = canon;
      state.searchLoading = false;
      renderSearch();
    });
    if (seq !== searchSeq || state.searchQuery.trim() !== q) return;

    const canonMerged = merged.map(t => registerRemote(t) || t);
    state.apiCache[q] = canonMerged;
    state.searchResults = canonMerged;
    state.searchLoading = false;
    persistState();
    renderSearch();
    // Silently pre-resolve top 2 search results into isolated prewarmCache so tapping them plays in 0ms!
    prewarmTracks(canonMerged, 2);
  }

  // =========================================================================
  // 12. LOCAL AUDIO INDEXEDDB
  // =========================================================================
  function initLocalDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('noir-luxe-audio-v4', 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains('files')) req.result.createObjectStore('files', { keyPath: 'id' }); };
      req.onsuccess = () => { state.db = req.result; resolve(); };
      req.onerror = () => reject(req.error);
    });
  }

  async function loadLocalTracks() {
    try {
      if (!state.db) await initLocalDB();
      const rows = await new Promise((resolve, reject) => {
        const r = state.db.transaction('files').objectStore('files').getAll();
        r.onsuccess = () => resolve(r.result || []);
        r.onerror = () => reject(r.error);
      });
      state.localTracks = rows.map(r => ({
        id: 'local:' + r.id,
        title: r.title,
        artist: '本地无损',
        subtitle: r.fileName || '',
        source: 'local',
        sourceName: '本地无损',
        isLocal: true,
        audioUrl: URL.createObjectURL(r.blob),
        coverUrl: '',
        duration: r.duration || 0,
        note: `本地文件：${r.fileName || r.title}`
      }));
      renderAll();
    } catch (_) {}
  }

  // =========================================================================
  // 13. RENDERING
  // =========================================================================
  function trackRowHTML(track, opts = {}) {
    const isCurrent = state.currentTrackId === track.id;
    const isFav = state.favorites.includes(track.id);
    const backupCnt = Array.isArray(track.candidates) ? track.candidates.length : 0;
    const pillText = backupCnt > 1 ? `${backupCnt} 源自动切换` : (track.sourceName || '自动音源');
    return `
      <div class="track-row${isCurrent ? ' playing' : ''}" data-play-track="${escapeHtml(track.id)}">
        <div class="track-cover">${coverImgHtml(track)}${isCurrent ? '<span class="eq-bars" aria-hidden="true"><i></i><i></i><i></i></span>' : ''}</div>
        <div class="track-meta">
          <b>${escapeHtml(track.title)}</b>
          <small>${escapeHtml(track.artist)}${track.subtitle ? ' · ' + escapeHtml(track.subtitle) : ''}</small>
        </div>
        <span class="track-pill">${escapeHtml(pillText)}</span>
        <span class="track-dur">${track.duration ? fmtTime(track.duration) : '--:--'}</span>
        <div class="track-actions">
          <button type="button" class="lg-orb${isFav ? ' active-heart' : ''}" data-fav-track="${escapeHtml(track.id)}" title="喜爱">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M12 20.5s-7.5-4.8-9.5-9.2C.9 7.8 3.2 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 2.8 1.5-1.7 3.1-2.8 5.2-2.8 3.6 0 5.9 3.3 4.3 6.8-2 4.4-9.5 9.2-9.5 9.2Z"/></svg>
          </button>
          <button type="button" class="lg-orb" data-add-pl="${escapeHtml(track.id)}" title="加入歌单">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M5 12h14"/></svg>
          </button>
          ${opts.removableQueue ? `<button type="button" class="lg-orb" data-remove-queue="${escapeHtml(track.id)}" title="移出队列"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>` : ''}
        </div>
      </div>`;
  }

  function getActiveFeedTrack() {
    // 当前曲目优先：即使每日随听还没加载完（例如锁屏期间 WebView 被回收后重载恢复），
    // 随听页也必须立刻显示恢复出来的这首，而不是空占位或旧歌。
    const cur = getTrackById(state.currentTrackId);
    if (cur) return cur;
    if (!state.dailyTracks.length) return null;
    return state.dailyTracks[state.feedIndex] || state.dailyTracks[0] || null;
  }

  function getAdjacentFeedTrack(delta) {
    if (!state.dailyTracks.length) return null;
    if (!state.currentTrackId || isCurrentInDaily() || state.queue.length <= 1) {
      const curIdx = state.dailyTracks.findIndex(t => t.id === state.currentTrackId);
      const base = curIdx >= 0 ? curIdx : state.feedIndex;
      const nextIdx = (base + delta + state.dailyTracks.length) % state.dailyTracks.length;
      return state.dailyTracks[nextIdx] || null;
    }
    if (state.queue.length > 1 && state.currentTrackId) {
      const qIdx = state.queue.indexOf(state.currentTrackId);
      if (qIdx >= 0) {
        const nextId = state.queue[(qIdx + delta + state.queue.length) % state.queue.length];
        const t = getTrackById(nextId);
        if (t) return t;
      }
    }
    const nextIdx = (state.feedIndex + delta + state.dailyTracks.length) % state.dailyTracks.length;
    return state.dailyTracks[nextIdx] || null;
  }

  let feedStepLock = false;
  // 随听流上下切歌（首页滑动、随听上下首按钮、锁屏/控制中心上一首/下一首在随听上下文都走这里）
  async function stepFeed(delta, autoplay = true) {
    if (feedStepLock) return;
    hideToast();
    if (!state.dailyTracks.length) {
      if (state.queue.length > 1) {
        if (delta > 0) playQueueNext(); else playQueuePrev(true);
      }
      return;
    }
    // 当前播放的是随听列表里的歌时，以当前歌曲在 dailyTracks 的位置为准；
    // 否则按当前展示的 feedIndex 走（点随听上下首按钮也能正常切到下一首）
    const curIdx = state.dailyTracks.findIndex(t => t.id === state.currentTrackId);
    let baseIdx = curIdx >= 0 ? curIdx : state.feedIndex;
    // 滑到本批底部：先自动拉新，再切歌（不会反复绕回这几首）
    if (delta > 0 && state.dailyTracks.length && baseIdx >= state.dailyTracks.length - 1 && state.feedMode !== 'familiar') {
      feedStepLock = true;
      try { await ensureFeedMore(true); } catch (_) {}
      feedStepLock = false;
    }
    baseIdx = Math.max(0, Math.min(state.dailyTracks.length - 1, baseIdx));
    const nextIdx = (baseIdx + delta + state.dailyTracks.length) % state.dailyTracks.length;
    state.feedIndex = nextIdx;
    const nextTrack = state.dailyTracks[nextIdx];
    if (!nextTrack) return;
    // 随听上下文队列与完整随听列表保持一致，队列视图和后续上一首/下一首都对得上
    state.playContext = 'daily';
    state.queue = state.dailyTracks.map(t => t.id);
    if (autoplay) {
      playTrack(nextTrack.id, { refreshQueue: true });
    } else {
      renderFeedCard();
    }
    maybePrefetchFeedMore();
    prewarmFeedAhead();
  }

  function maybePrefetchFeedMore() {
    if (state.feedMode === 'familiar' || state.feedMoreLoading || state.feedLoading) return;
    const idx = state.dailyTracks.findIndex(t => t.id === state.currentTrackId);
    const at = idx >= 0 ? idx : state.feedIndex;
    if (state.dailyTracks.length && at >= state.dailyTracks.length - 6) ensureFeedMore(false);
  }

  function renderFeedStatus() {
    const status = $('feed-status');
    const card = $('feed-active-card');
    if (!status) return;
    const hasCurrentTrack = !!(state.currentTrackId && getTrackById(state.currentTrackId));
    if (!state.dailyTracks.length && !hasCurrentTrack) {
      if (card) card.classList.add('is-empty');
      status.classList.remove('hidden');
      const spinner = $('feed-status-spinner');
      const title = $('feed-status-title');
      const sub = $('feed-status-sub');
      const actions = $('feed-status-actions');
      if (state.feedLoading) {
        if (spinner) spinner.classList.remove('hidden');
        if (title) title.textContent = state.feedMode === 'familiar' ? '正在整理你的歌单…' : (state.feedMode === 'fresh' ? '正在寻找你没听过的新歌…' : '正在连接汽水音乐实时推荐…');
        if (sub) sub.textContent = '马上就好';
        if (actions) actions.innerHTML = '';
      } else if (state.feedMode === 'familiar') {
        if (spinner) spinner.classList.add('hidden');
        if (title) title.textContent = '还没有「熟悉」的歌';
        if (sub) sub.textContent = '把喜欢的歌加入喜爱或歌单，这里会按你的歌单轮播';
        if (actions) actions.innerHTML = '<button type="button" class="lg-btn lg-btn--primary lg-btn--sm" data-feed-status-act="search">去搜索歌曲</button><button type="button" class="lg-btn lg-btn--sm" data-feed-status-act="library">管理歌单</button>';
      } else {
        if (spinner) spinner.classList.add('hidden');
        if (title) title.textContent = '暂时没有拉到新歌';
        if (sub) sub.textContent = '网络可能不稳，或这批已经刷完了，点下面再试一次';
        if (actions) actions.innerHTML = '<button type="button" class="lg-btn lg-btn--primary lg-btn--sm" data-feed-status-act="reload">重新加载</button>';
      }
      updateFeedSwipeHint();
      return;
    }
    if (card) card.classList.remove('is-empty');
    status.classList.add('hidden');
  }

  // ---- iOS 独立模式：封面取色（底部条带兜底 + 顶部主题色跟随封面氛围）----
  const ROOT_TONE_KEY = 'sonora_root_tone_v4';
  const LAST_ROOT_TONE_KEY = 'sonora_last_tone_v1';
  let _rootToneCache = null;
  let _rootToneSeq = 0;
  let _lastRootTones = null;
  function readRootToneCache() {
    if (_rootToneCache) return _rootToneCache;
    try { _rootToneCache = JSON.parse(localStorage.getItem(ROOT_TONE_KEY) || '{}') || {}; }
    catch (_) { _rootToneCache = {}; }
    return _rootToneCache;
  }
  // 整屏背景 wash 双层交叉淡入淡出（换歌/切页时全屏颜色平滑过渡，不再跳变）
  let _artWashActive = null;
  function setAmbientArt(coverUrl) {
    const root = document.documentElement;
    const url = coverUrl || '';
    root.style.setProperty('--art-bg', url ? `url("${url}")` : 'none');
    const layers = document.querySelectorAll('.spatial-art-wash');
    if (!layers.length) return;
    const bg = url ? `url("${url}")` : 'none';
    const cur = _artWashActive || layers[0];
    if (cur.style.backgroundImage && cur.style.backgroundImage.replace(/"/g, '') === bg.replace(/"/g, '')) {
      if (!cur.classList.contains('is-on')) cur.classList.add('is-on');
      _artWashActive = cur;
      return;
    }
    const next = Array.from(layers).find(l => l !== cur) || layers[0];
    if (next.style.backgroundImage && next.style.backgroundImage.replace(/"/g, '') === bg.replace(/"/g, '')) {
      next.classList.add('is-on');
      cur.classList.remove('is-on');
      _artWashActive = next;
      return;
    }
    next.style.backgroundImage = bg;
    // 强制一帧让新图层先以 0 透明度挂上，再交叉淡入
    void next.offsetWidth;
    next.classList.add('is-on');
    cur.classList.remove('is-on');
    _artWashActive = next;
  }

  let _lastAndroidBarPair = '';
  function androidNativeBarColor() {
    try {
      return document.documentElement.classList.contains('platform-android') &&
        window.NoirAndroid && typeof window.NoirAndroid.setSystemBarsColor === 'function';
    } catch (_) { return false; }
  }
  function updateTopBridge(toneCss) {
    try {
      const bridge = document.querySelector('.spatial-top-bridge');
      if (!bridge) return;
      const m = String(toneCss || '').match(/\d+/g);
      if (!m || m.length < 3) return;
      const r = +m[0], g = +m[1], b = +m[2];
      const a = v => `rgba(${r},${g},${b},${v})`;
      bridge.style.backgroundImage =
        `linear-gradient(180deg, ${a(1)} 0, ${a(1)} 24px, ${a(.93)} 44px, ${a(.80)} 72px, ` +
        `${a(.62)} 104px, ${a(.42)} 138px, ${a(.24)} 170px, ${a(.10)} 198px, ${a(0)} 224px)`;
    } catch (_) {}
  }
  function needsDynamicRootTone() {
    const root = document.documentElement;
    return androidNativeBarColor() || root.classList.contains('ios-legacy-gap');
  }
  function applyRootToneState() {
    try {
      const root = document.documentElement;
      const isLight = root.getAttribute('data-appearance') === 'light';
      const meta = document.querySelector('meta[name="theme-color"]');
      const bridge = document.querySelector('.spatial-top-bridge');
      // iOS 26 新安装（视口贴底，无 legacy 缺口）：状态栏/页面顶部使用固定中性底色 + 纯 CSS 静态渐变。
      // 不再在切歌/滑切时改写根背景、theme-color 或桥接层，彻底消除顶部状态栏闪色与横线。
      if (!needsDynamicRootTone()) {
        root.style.removeProperty('--root-top-tone');
        if (root.classList.contains('ios-standalone')) {
          root.style.backgroundColor = '';
          root.style.backgroundImage = '';
        }
        if (meta) meta.setAttribute('content', isLight ? '#f2f2f4' : '#08080a');
        if (bridge) bridge.style.backgroundImage = '';
        return;
      }
      if (!_lastRootTones) {
        try {
          const lt = JSON.parse(localStorage.getItem(LAST_ROOT_TONE_KEY) || 'null');
          if (lt && lt.top) _lastRootTones = lt;
        } catch (_) {}
      }
      const tone = _lastRootTones;
      if (!tone) return;
      const onFeed = document.body.classList.contains('on-home-feed');
      let topTone;
      if (isLight) topTone = onFeed ? tone.topLight : (tone.calmLight || tone.topLight);
      else topTone = onFeed ? tone.top : (tone.calm || tone.top);
      const bottomTone = isLight ? (tone.bottomCalmLight || tone.calmLight || tone.bottomLight || topTone)
                                 : (tone.bottomCalm || tone.calm || tone.bottom || topTone);
      if (androidNativeBarColor()) {
        updateTopBridge(topTone);
        // 安卓原生壳：状态栏跟随当前页顶部氛围色、导航栏跟随页面底部沉色，整屏无系统栏色块
        const pair = topTone + '|' + bottomTone;
        if (pair !== _lastAndroidBarPair) {
          _lastAndroidBarPair = pair;
          try { window.NoirAndroid.setSystemBarsColor(topTone, bottomTone); } catch (_) {}
        }
      } else {
        // 旧安装（仍带 black-translucent，存在底部缺口）：沿用封面氛围色填充底部缺口
        const gap = parseFloat(root.style.getPropertyValue('--ios-vp-gap')) || 0;
        root.style.setProperty('--root-top-tone', topTone);
        updateTopBridge(topTone);
        root.style.backgroundColor = gap > 0 ? (isLight ? (tone.bottomLight || tone.bottom) : tone.bottom) : topTone;
        if (meta) meta.setAttribute('content', topTone);
      }
      try { localStorage.setItem(LAST_ROOT_TONE_KEY, JSON.stringify(tone)); } catch (_) {}
    } catch (_) {}
  }
  const _rootTonePending = {};
  function storeRootTone(coverUrl, tone) {
    const cache = readRootToneCache();
    cache[coverUrl] = tone;
    const keys = Object.keys(cache);
    if (keys.length > 64) keys.slice(0, keys.length - 64).forEach(k => { delete cache[k]; });
    try { localStorage.setItem(ROOT_TONE_KEY, JSON.stringify(cache)); } catch (_) {}
  }
  function ensureRootTone(coverUrl) {
    if (!coverUrl) return Promise.resolve(null);
    const cache = readRootToneCache();
    if (cache[coverUrl] && typeof cache[coverUrl] === 'object') return Promise.resolve(cache[coverUrl]);
    if (_rootTonePending[coverUrl]) return _rootTonePending[coverUrl];
    const p = new Promise(resolve => {
      let done = false;
      const finish = tone => { if (done) return; done = true; if (tone) storeRootTone(coverUrl, tone); resolve(tone || null); };
      try {
        const probe = `https://wsrv.nl/?url=${encodeURIComponent(coverUrl)}&w=8&h=8&fit=cover&output=jpg&q=50`;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.referrerPolicy = 'no-referrer';
        img.onload = () => {
          try {
            const cv = document.createElement('canvas'); cv.width = 8; cv.height = 8;
            const ctx = cv.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(img, 0, 0, 8, 8);
            const data = ctx.getImageData(0, 0, 8, 8).data;
            const avgRows = (y0, y1) => {
              let r = 0, g = 0, b = 0, n = 0;
              for (let y = y0; y < y1; y++) for (let x = 0; x < 8; x++) {
                const i = (y * 8 + x) * 4;
                if (data[i + 3] < 8) continue;
                r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
              }
              return n ? [r / n, g / n, b / n] : [120, 110, 100];
            };
            const all = avgRows(0, 8);
            const mk = (arr, k, base) => {
              const v = arr.map(c => Math.max(8, Math.min(240, Math.round(c * k + base * (1 - k)))));
              return `rgb(${v[0]}, ${v[1]}, ${v[2]})`;
            };
            // 按整张封面的平均色合成环境光（与 CSS wash: brightness .9 × opacity .46 叠加底色近似），
            // 不再只看封面顶部几行——避免深色上沿封面把状态栏压成黑色而页面却是彩色渐变。
            finish({
              top: mk(all, 0.42, 25),
              bottom: mk(all, 0.36, 24),
              topLight: mk(all, 0.42, 242),
              bottomLight: mk(all, 0.34, 242),
              calm: mk(all, 0.20, 24),
              calmLight: mk(all, 0.32, 242),
              bottomCalm: mk(all, 0.30, 22),
              bottomCalmLight: mk(all, 0.28, 242)
            });
          } catch (_) { finish(null); }
        };
        img.onerror = () => finish(null);
        img.src = probe;
      } catch (_) { finish(null); }
    }).finally(() => { delete _rootTonePending[coverUrl]; });
    _rootTonePending[coverUrl] = p;
    return p;
  }
  function warmRootTone(coverUrl) {
    try {
      if (!needsDynamicRootTone() || !coverUrl) return;
      ensureRootTone(coverUrl);
    } catch (_) {}
  }
  function updateRootAmbientTone(coverUrl) {
    try {
      // iOS 顶部固定底色后不再为每首歌拉取封面取色；只有安卓原生动态系统栏或旧安装底部缺口还需要
      if (!needsDynamicRootTone() || !coverUrl) return;
      const cache = readRootToneCache();
      if (cache[coverUrl] && typeof cache[coverUrl] === 'object') {
        _lastRootTones = cache[coverUrl];
        applyRootToneState();
        return;
      }
      const seq = ++_rootToneSeq;
      ensureRootTone(coverUrl).then(tone => {
        if (seq !== _rootToneSeq) return;
        if (tone) {
          _lastRootTones = tone;
          applyRootToneState();
        } else if (!_lastRootTones) {
          _lastRootTones = { top: 'rgb(22, 21, 19)', bottom: 'rgb(22, 21, 19)', calm: 'rgb(18, 18, 17)', bottomCalm: 'rgb(18, 18, 17)', topLight: '#eef2fc', bottomLight: '#eef2fc', calmLight: '#f2f4f7', bottomCalmLight: '#f2f4f7' };
          applyRootToneState();
        }
      });
    } catch (_) {}
  }

  function renderFeedCard() {
    renderFeedStatus();
    const track = getActiveFeedTrack();
    if (!track) return;
    const feedIdx = state.dailyTracks.findIndex(t => t.id === track.id);
    if (feedIdx >= 0) state.feedIndex = feedIdx;

    const srcName = SOURCE_LABELS[track.source] || track.sourceName || '自动音源';
    const qTag = track.qualityTag || QUALITY_LABELS[state.quality] || '320k';
    const isCurrentPlaying = state.isPlaying && state.currentTrackId === track.id;
    const isFav = state.favorites.includes(track.id);

    if ($('feed-cover')) {
      const key = `${track.id}|${track.coverUrl || ''}`;
      if ($('feed-cover').dataset.key !== key) {
        $('feed-cover').dataset.key = key;
        $('feed-cover').innerHTML = coverImgHtml(track, true);
      }
    }
    if ($('feed-cover-btn')) $('feed-cover-btn').classList.toggle('paused', !isCurrentPlaying);
    if ($('feed-title')) $('feed-title').textContent = track.title || '声匣 · SONORA';
    if ($('feed-artist')) $('feed-artist').textContent = track.artist || '未知歌手';
    if ($('feed-source-pill')) $('feed-source-pill').textContent = srcName;
    if ($('feed-quality-pill')) $('feed-quality-pill').textContent = qTag;
    if ($('feed-tag-pill')) $('feed-tag-pill').textContent = track.tag || track.subtitle || '每日精选';
    if ($('feed-mv-badge')) $('feed-mv-badge').classList.toggle('hidden', !track.mvUrl);

    if ($('feed-fav-btn')) {
      $('feed-fav-btn').classList.toggle('active-heart', isFav);
      const svg = $('feed-fav-btn').querySelector('svg');
      if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
      const lbl = $('feed-fav-btn').querySelector('span');
      if (lbl) lbl.textContent = isFav ? '已喜欢' : '喜欢';
    }
    if ($('feed-dislike-btn')) {
      const disliked = isDislikedTrack(track);
      $('feed-dislike-btn').classList.toggle('active-dislike', disliked);
    }
    if (state.view === 'home' && track.coverUrl) setAmbientArt(track.coverUrl);
    updateRootAmbientTone(track.coverUrl);
    const isCur = state.currentTrackId === track.id;
    const displayDur = isCur ? (state.duration || track.duration || 0) : (track.duration || 0);
    const displayCur = isCur ? (state.currentTime || 0) : 0;
    if ($('feed-time-cur')) $('feed-time-cur').textContent = fmtTime(displayCur);
    if ($('feed-time-tot')) $('feed-time-tot').textContent = fmtTime(displayDur);
    updateFeedSwipeHint();
    syncFeedVideo(track);
    preloadAdjacentCovers();
  }

  // 视频卡片：当前卡带 MV 预览时，静音循环播放动态画面；切歌/暂停自动收起
  function syncFeedVideo(track) {
    const v = $('feed-video');
    if (!v) return;
    const url = track && track.mvUrl ? track.mvUrl : '';
    const frame = $('feed-cover-btn');
    if (!url) {
      if (v.dataset.src) {
        v.pause();
        v.removeAttribute('src');
        try { v.load(); } catch (_) {}
        v.dataset.src = '';
      }
      v.classList.remove('show');
      if (frame) frame.classList.remove('has-video');
      return;
    }
    if (v.dataset.src !== url) {
      v.dataset.src = url;
      v.src = url;
      try { v.load(); } catch (_) {}
    }
    if (frame) frame.classList.add('has-video');
    v.classList.add('show');
    const shouldPlay = state.view === 'home' && state.isPlaying && state.currentTrackId === track.id && !state.playerOverlayOpen;
    if (shouldPlay) { try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {} }
    else v.pause();
  }

  function renderDailyGrid() { renderFeedCard(); }
  function renderHomeHistory() {}

  function renderSearch() {
    const status = $('search-status');
    const box = $('search-results');
    if (state.searchLoading) {
      status.textContent = '正在跨平台检索并自动去重合并…';
      box.innerHTML = '<div class="empty-box"><div class="spinner"></div><div>正在并行聚合音源并去除重复歌曲…</div></div>';
      return;
    }
    if (!state.searchQuery.trim()) {
      status.textContent = '输入关键词开始搜索，同名歌曲会自动去重只显示一条';
      box.innerHTML = '<div class="empty-box">搜索结果已开启智能去重：每首歌只显示 1 条，播放时自动优选并无缝换源。</div>';
      return;
    }
    status.textContent = `已为你去重合并为 ${state.searchResults.length} 首独立歌曲（点击即自动优选并支持无缝换源）`;
    box.innerHTML = state.searchResults.length
      ? state.searchResults.map(t => trackRowHTML(t)).join('')
      : '<div class="empty-box">未找到相关曲目，请尝试更换关键词。<button type="button" class="lg-btn lg-btn--sm" data-empty-action="retry-search">重试</button></div>';
  }

  function renderLibrary() {
    if ($('badge-favorites')) $('badge-favorites').textContent = state.favorites.length;
    if ($('badge-playlists')) $('badge-playlists').textContent = state.playlists.length;
    if ($('badge-history')) $('badge-history').textContent = state.history.length;
    if ($('badge-local')) $('badge-local').textContent = state.localTracks.length;

    document.querySelectorAll('.seg-tab[data-lib-tab]').forEach(b => b.classList.toggle('active', b.dataset.libTab === state.libTab));
    ['playlists', 'favorites', 'history', 'local'].forEach(k => $(`lib-panel-${k}`)?.classList.toggle('hidden', state.libTab !== k));

    const favs = state.favorites.map(getTrackById).filter(Boolean);
    $('lib-panel-favorites').innerHTML = favs.length ? favs.map(t => trackRowHTML(t)).join('') : '<div class="empty-box">暂无喜爱歌曲。</div>';

    const hist = state.history.map(h => getTrackById(h.id)).filter(Boolean);
    $('history-container').innerHTML = hist.length ? hist.map(t => trackRowHTML(t)).join('') : '<div class="empty-box">暂无播放记录。</div>';

    $('local-tracks-list').innerHTML = state.localTracks.length ? state.localTracks.map(t => trackRowHTML(t)).join('') : '<div class="empty-box">暂无本地音频文件。</div>';

    $('playlists-container').innerHTML = state.playlists.length
      ? state.playlists.map(pl => {
          const covers = pl.tracks.map(getTrackById).filter(t => t && t.coverUrl).slice(0, 4);
          const mosaic = [0, 1, 2, 3].map(i => covers[i]
            ? `<span style="background-image:url('${String(covers[i].coverUrl).replace(/'/g, '%27')}')"></span>`
            : '<span></span>').join('');
          return `
          <div class="lg-card pl-tile" data-open-pl="${escapeHtml(pl.id)}" role="button" tabindex="0" aria-label="打开歌单 ${escapeHtml(pl.name)}">
            <div class="pl-tile__art">
              <div class="pl-tile__mosaic ${covers.length ? '' : 'is-empty'}">${mosaic}</div>
              <button type="button" class="pl-tile__play" data-play-pl="${escapeHtml(pl.id)}" ${pl.tracks.length ? '' : 'disabled'} title="播放歌单" aria-label="播放歌单">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.14v14l11-7-11-7Z"/></svg>
              </button>
              <button type="button" class="pl-tile__del lg-orb" data-del-pl="${escapeHtml(pl.id)}" title="删除歌单" aria-label="删除歌单">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div class="pl-tile__name">${escapeHtml(pl.name)}</div>
            <div class="pl-tile__count">${pl.tracks.length} 首曲目</div>
          </div>`;
        }).join('')
      : '<div class="empty-box" style="grid-column:1/-1">还没有歌单，可新建或点击上方「＋ 导入歌单」。</div>';

    if ($('playlist-detail-box')) $('playlist-detail-box').classList.add('hidden');
    renderPlaylistDetail();
  }

  // ---------- 歌单详情：全屏展开页 + 歌单名可直接修改 ----------
  function renderPlaylistDetail() {
    const screen = $('pl-detail-screen');
    if (!screen) return;
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!pl) return;
    const tracks = pl.tracks.map(getTrackById).filter(Boolean);
    if ($('pl-detail-name')) $('pl-detail-name').textContent = pl.name;
    if ($('pl-detail-sub')) $('pl-detail-sub').textContent = `${tracks.length} 首曲目 · 点歌名可修改`;
    const covers = tracks.filter(t => t.coverUrl).slice(0, 4);
    if ($('pl-detail-covers')) {
      $('pl-detail-covers').innerHTML = [0, 1, 2, 3].map(i => covers[i]
        ? `<span style="background-image:url('${String(covers[i].coverUrl).replace(/'/g, '%27')}')"></span>`
        : '<span></span>').join('');
      $('pl-detail-covers').classList.toggle('is-empty', !covers.length);
    }
    if ($('pl-detail-bg')) {
      const bg = tracks[0]?.coverUrl || '';
      $('pl-detail-bg').style.backgroundImage = bg ? `url("${bg}")` : 'none';
    }
    if ($('pl-detail-play-all')) $('pl-detail-play-all').disabled = !tracks.length;
    if ($('pl-detail-tracks')) {
      $('pl-detail-tracks').innerHTML = tracks.length
        ? tracks.map(t => trackRowHTML(t)).join('')
        : '<div class="empty-box">该歌单暂无曲目。去搜索喜欢的歌，点「⋯ → 加歌单」放进来吧。</div>';
    }
  }

  function openPlaylistDetail(plId) {
    const pl = state.playlists.find(p => p.id === plId);
    if (!pl) return;
    state.activePlaylistId = plId;
    exitRenameMode();
    renderPlaylistDetail();
    const screen = $('pl-detail-screen');
    if (screen) {
      screen.classList.add('open');
      screen.setAttribute('aria-hidden', 'false');
      const body = $('pl-detail-tracks')?.parentElement;
      if (body) body.scrollTop = 0;
    }
    if (pl.tracks.length) prewarmTracks(pl.tracks.map(getTrackById).filter(Boolean), 2);
  }

  function closePlaylistDetail() {
    state.activePlaylistId = null;
    exitRenameMode();
    const screen = $('pl-detail-screen');
    if (screen) {
      screen.classList.remove('open');
      screen.setAttribute('aria-hidden', 'true');
    }
    renderLibrary();
  }

  function enterRenameMode() {
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!pl) return;
    $('pl-detail-name')?.classList.add('hidden');
    $('pl-detail-rename-btn')?.classList.add('hidden');
    const input = $('pl-detail-name-input');
    if (!input) return;
    input.classList.remove('hidden');
    input.value = pl.name;
    input.focus();
    try { input.select(); } catch (_) {}
  }

  function input_blur_safe() {
    const input = $('pl-detail-name-input');
    if (input) try { input.blur(); } catch (_) {}
  }

  function exitRenameMode() {
    $('pl-detail-name')?.classList.remove('hidden');
    $('pl-detail-rename-btn')?.classList.remove('hidden');
    $('pl-detail-name-input')?.classList.add('hidden');
  }

  function commitPlaylistRename() {
    const input = $('pl-detail-name-input');
    const pl = state.playlists.find(p => p.id === state.activePlaylistId);
    if (!input || !pl) return;
    if (input.classList.contains('hidden')) return;
    const val = input.value.trim();
    if (val && val !== pl.name) {
      pl.name = val.slice(0, 40);
      persistState();
      showToast(`歌单已改名为「${pl.name}」`);
    }
    exitRenameMode();
    renderPlaylistDetail();
    renderLibrary();
  }

  // =========================================================================
  // 13b. EXTERNAL PLAYLIST IMPORT (NetEase / QQ / Qishui / Multiline Text)
  // =========================================================================
  function detectShareTarget(rawInput) {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return { mode: 'empty' };

    const lines = trimmed.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const urlMatch = trimmed.match(/https?:\/\/[^\s<>"']+/i);
    if (urlMatch) {
      const url = urlMatch[0].replace(/[),.;!?，。；！？】》」]+$/, '');
      if (/163\.com/i.test(url)) {
        const m = url.match(/[?&#/]id=(\d+)/i) || url.match(/\/playlist\/(\d+)/i);
        if (m) return { mode: 'netease', id: m[1] };
      }
      if (/qq\.com/i.test(url)) {
        const m = url.match(/[?&#](?:id|disstid)=(\d+)/i) || url.match(/\/playlist\/(\d+)/i);
        if (m) return { mode: 'qq', id: m[1] };
      }
      if (/douyin\.com|qishui\.com/i.test(url)) {
        const m = url.match(/[?&#](?:playlist_id|id)=(\d+)/i) || url.match(/\/playlist\/(\d+)/i);
        if (m) return { mode: 'qishui', id: m[1] };
      }
      if (/163cn\.tv|c6\.y\.qq\.com|qishui\.douyin\.com|v\.douyin\.com/i.test(url)) {
        return { mode: 'short_url', url };
      }
      return { mode: 'unknown_url', url };
    }
    const inlinePid = trimmed.match(/playlist_id[=:](\d{6,})/i);
    if (inlinePid) return { mode: 'qishui', id: inlinePid[1] };

    if (lines.length === 1 && /^(?:netease|wy|qq|tx|qishui|qs)[:：](\d{4,})$/i.test(lines[0])) {
      const m = lines[0].match(/^(netease|wy|qq|tx|qishui|qs)[:：](\d{4,})$/i);
      const p = m[1].toLowerCase();
      return { mode: (p === 'wy' || p === 'netease') ? 'netease' : ((p === 'tx' || p === 'qq') ? 'qq' : 'qishui'), id: m[2] };
    }
    if (lines.length === 1 && /^\d{5,}$/.test(lines[0])) {
      return { mode: 'netease', id: lines[0] };
    }
    return { mode: 'text', lines };
  }

  async function fetchNeteasePlaylist(id) {
    const list = await fetchJSON(`https://api.injahow.cn/meting/?${new URLSearchParams({ type: 'playlist', id: String(id), server: 'netease' })}`, 10000);
    if (!Array.isArray(list) || !list.length) throw new Error('未能解析该网易云歌单（可能为私密歌单）');
    return {
      name: `网易云歌单 ${id}`,
      tracks: list.map(x => {
        const tid = (String(x.url || '').match(/[?&]id=([^&]+)/) || [])[1] || '';
        return {
          title: x.name || x.title || '未知曲目',
          artist: x.artist || x.author || '未知歌手',
          album: '',
          coverUrl: toHttps(x.pic || ''),
          duration: 0,
          cand: tid ? {
            source: 'netease',
            sourceId: tid,
            title: x.name || '未知曲目',
            artist: x.artist || '未知歌手',
            album: '',
            coverUrl: toHttps(x.pic || ''),
            duration: 0,
            audioUrl: '',
            meta: { urlId: tid, picId: '', lyricId: tid }
          } : null
        };
      })
    };
  }

  async function fetchQQPlaylist(id) {
    try {
      const list = await fetchJSON(`https://api.injahow.cn/meting/?${new URLSearchParams({ type: 'playlist', id: String(id), server: 'tencent' })}`, 10000);
      if (Array.isArray(list) && list.length) {
        return {
          name: `QQ 音乐歌单 ${id}`,
          tracks: list.map(x => {
            const mid = (String(x.url || '').match(/[?&]id=([^&]+)/) || [])[1] || '';
            return {
              title: x.name || '未知曲目',
              artist: x.artist || '未知歌手',
              album: '',
              coverUrl: toHttps(x.pic || ''),
              duration: 0,
              cand: mid ? {
                source: 'qq',
                sourceId: mid,
                title: x.name || '未知曲目',
                artist: x.artist || '未知歌手',
                album: '',
                coverUrl: toHttps(x.pic || ''),
                duration: 0,
                audioUrl: '',
                meta: { mid }
              } : null
            };
          })
        };
      }
    } catch (_) {}

    if (state.workerUrl) {
      const d = await fetchJSON(`${state.workerUrl}/qq-playlist?${new URLSearchParams({ id: String(id) })}`, 10000);
      const pl = d?.data;
      if (pl?.tracks?.length) {
        return {
          name: pl.name || `QQ 音乐歌单 ${id}`,
          tracks: pl.tracks.map(x => ({
            title: x.name,
            artist: x.artist || '未知歌手',
            album: x.album || '',
            coverUrl: toHttps(x.cover || ''),
            duration: Number(x.duration || 0),
            cand: x.mid ? { source: 'qq', sourceId: x.mid, title: x.name, artist: x.artist || '未知歌手', album: x.album || '', coverUrl: toHttps(x.cover || ''), duration: Number(x.duration || 0), audioUrl: '', meta: { mid: x.mid } } : null
          }))
        };
      }
    }
    throw new Error('未能解析该 QQ 音乐歌单（请检查是否公开）');
  }

  function extractQishuiPlaylistFromHtml(html) {
    if (!html) return null;
    const marker = '_ROUTER_DATA = {';
    const start = html.indexOf(marker);
    if (start >= 0) {
      const jsonStart = start + '_ROUTER_DATA = '.length;
      let end = html.indexOf('function runWindowFn', jsonStart);
      if (end < 0) end = html.indexOf('</script>', jsonStart);
      if (end > jsonStart) {
        try {
          const rd = JSON.parse(html.slice(jsonStart, end).trim().replace(/;+$/, ''));
          const pp = rd?.loaderData?.playlist_page;
          const medias = Array.isArray(pp?.medias) ? pp.medias : [];
          const tracks = medias.map(m => m?.entity?.track || m?.entity?.track_wrapper?.track).filter(Boolean).map(tr => ({
            title: tr.name || '未知曲目',
            artist: (tr.artists || []).map(a => a?.name).filter(Boolean).join(' / ') || '未知歌手',
            album: tr.album?.name || '',
            coverUrl: toHttps(tr.album?.url_cover?.urls?.[0] || ''),
            duration: parseDuration(tr.duration || 0),
            cand: { source: 'qishui', sourceId: String(tr.id), title: tr.name || '未知曲目', artist: (tr.artists || []).map(a => a?.name).filter(Boolean).join(' / ') || '未知歌手', album: tr.album?.name || '', coverUrl: toHttps(tr.album?.url_cover?.urls?.[0] || ''), duration: parseDuration(tr.duration || 0), audioUrl: '', meta: { trackId: String(tr.id) } }
          }));
          if (tracks.length) return { name: pp?.playlistInfo?.title || pp?.metaData?.title || '汽水音乐歌单', tracks };
        } catch (_) {}
      }
    }
    return null;
  }

  async function fetchQishuiPlaylist(id) {
    const base = getQishuiBase();
    if (isNativeApp()) {
      try {
        const sr = await fetch(`https://music.douyin.com/qishui/share/playlist?playlist_id=${encodeURIComponent(id)}`, {
          headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15' }
        });
        if (sr.ok) {
          const parsed = extractQishuiPlaylistFromHtml(await sr.text());
          if (parsed?.tracks?.length) return parsed;
        }
      } catch (_) {}
      try {
        const headers = { 'User-Agent': 'Luna/19.1.0 Android', 'Content-Type': 'application/json' };
        const r = await fetch('https://beta-luna.douyin.com/luna/playlist/detail', {
          method: 'POST',
          headers,
          body: JSON.stringify({ playlist_id: String(id), count: 80 })
        });
        const pj = await r.json();
        const tracks = (pj.media_resources || []).map(it => it?.entity?.track_wrapper?.track || it?.entity?.track).filter(Boolean).map(tr => ({
          title: tr.name || '未知曲目',
          artist: (tr.artists || []).map(a => a?.name).filter(Boolean).join(' / ') || '未知歌手',
          album: tr.album?.name || '',
          coverUrl: toHttps(tr.album?.url_cover?.urls?.[0] || ''),
          duration: parseDuration(tr.duration || 0),
          cand: { source: 'qishui', sourceId: String(tr.id), title: tr.name || '未知曲目', artist: (tr.artists || []).map(a => a?.name).filter(Boolean).join(' / ') || '未知歌手', album: tr.album?.name || '', coverUrl: toHttps(tr.album?.url_cover?.urls?.[0] || ''), duration: parseDuration(tr.duration || 0), audioUrl: '', meta: { trackId: String(tr.id) } }
        }));
        if (tracks.length) return { name: pj?.playlist?.title || `汽水歌单 ${id}`, tracks };
      } catch (_) {}
    }
    const d = await fetchJSON(`${base}/playlist/detail?${new URLSearchParams({ playlist_id: String(id), id: String(id) })}`, 8500, qishuiHeaders());
    const list = d?.data?.tracks || d?.tracks || [];
    if (!list.length) throw new Error('未能解析该汽水歌单（请确认链接公开或更新 Worker 服务）');
    return {
      name: d?.data?.name || `汽水歌单 ${id}`,
      tracks: list.map(x => ({
        title: x.name || x.title || '未知曲目',
        artist: x.artist || '未知歌手',
        album: x.album || '',
        coverUrl: toHttps(x.cover || ''),
        duration: parseDuration(x.duration || 0),
        cand: (x.track_id || x.id) ? { source: 'qishui', sourceId: String(x.track_id || x.id), title: x.name || x.title || '未知曲目', artist: x.artist || '未知歌手', album: x.album || '', coverUrl: toHttps(x.cover || ''), duration: parseDuration(x.duration || 0), audioUrl: '', meta: { trackId: String(x.track_id || x.id) } } : null
      }))
    };
  }

  function parseTextPlaylist(lines) {
    const items = [];
    for (const raw of lines) {
      const clean = raw.replace(/^\d+\s*[.、)\]]\s*/, '').trim();
      if (!clean) continue;
      const parts = clean.split(/\s*[-—–|\/]\s*/);
      const title = parts[0].trim();
      const artist = parts.length > 1 ? parts.slice(1).join(' / ').trim() : '';
      if (title) items.push({ title, artist: artist || '待自动匹配', album: '', coverUrl: '', duration: 0, cand: null });
    }
    return { name: '导入文本歌单', tracks: items };
  }

  async function importExternalPlaylist(rawInput, customName) {
    const statusEl = $('import-playlist-status');
    const setStatus = msg => { if (statusEl) statusEl.textContent = msg; };

    let target = detectShareTarget(rawInput);
    if (target.mode === 'empty') throw new Error('请先粘贴歌单分享链接、歌单 ID 或曲目列表');

    if (target.mode === 'short_url') {
      setStatus('正在解析短链接跳转…');
      if (isNativeApp()) {
        try {
          const r = await fetch(target.url, {
            headers: { 'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15' },
            redirect: 'follow'
          });
          if (r?.url) target = detectShareTarget(r.url);
          if (target.mode === 'short_url' || target.mode === 'unknown_url') {
            const html = await r.text();
            const urlHit = html.match(/https?:\/\/(?:music\.douyin\.com\/qishui\/share\/playlist|music\.163\.com\/[#\w/]*playlist|y\.qq\.com\/n\/ryqq\/playlist)[^"'\s<>\\]+/i);
            if (urlHit) target = detectShareTarget(urlHit[0].replace(/\\u002F/gi, '/'));
            else {
              const pidHit = html.match(/(?:playlist_id|disstid)["':=\s\\u0026]+(\d{6,})/i);
              if (pidHit && /douyin|qishui/i.test((r.url || '') + html)) {
                target = { mode: 'qishui', id: pidHit[1] };
              }
            }
          }
        } catch (_) {}
      }
      if ((target.mode === 'short_url' || target.mode === 'unknown_url') && state.workerUrl) {
        const res = await fetchJSON(`${state.workerUrl}/resolve-share?${new URLSearchParams({ url: target.url })}`, 8000, qishuiHeaders());
        if (res?.finalUrl) target = detectShareTarget(res.finalUrl);
      } else if (target.mode === 'short_url' && !state.workerUrl) {
        throw new Error('纯网页暂无法直接展开短链，请复制带 id= 的完整歌单链接，或先在右上角「设置 → 高级」配置 Cloudflare Worker');
      }
    }

    setStatus('正在获取歌单曲目列表…');
    let parsed;
    if (target.mode === 'netease') parsed = await fetchNeteasePlaylist(target.id);
    else if (target.mode === 'qq') parsed = await fetchQQPlaylist(target.id);
    else if (target.mode === 'qishui') parsed = await fetchQishuiPlaylist(target.id);
    else if (target.mode === 'text') parsed = parseTextPlaylist(target.lines);
    else throw new Error('未能识别该链接格式，请使用网易云 / QQ / 汽水歌单链接，或直接粘贴「歌名 - 歌手」文本');

    if (!parsed?.tracks?.length) throw new Error('歌单内未解析到有效曲目');

    const ids = [];
    const seen = new Set();
    for (const item of parsed.tracks.slice(0, 200)) {
      const tk = foldText(item.title);
      const ak = primaryArtistKey(item.artist === '待自动匹配' ? '' : item.artist);
      if (!tk) continue;
      const tid = `imported:${tk}:${ak || 'any'}`;
      if (seen.has(tid)) continue;
      seen.add(tid);

      const existing = state.remote[tid];
      const cands = Array.isArray(existing?.candidates) ? existing.candidates.slice() : [];
      if (item.cand && !cands.some(c => c.source === item.cand.source)) {
        cands.push(item.cand);
      }
      const trackObj = Object.assign({}, existing || {}, {
        id: tid,
        title: item.title,
        artist: item.artist === '待自动匹配' ? '自动匹配歌手' : item.artist,
        subtitle: item.album || '外部导入歌单',
        coverUrl: existing?.coverUrl || item.coverUrl || '',
        duration: existing?.duration || item.duration || 0,
        _expectedDuration: existing?._expectedDuration || item.duration || 0,
        source: item.cand?.source || existing?.source || 'auto',
        sourceName: item.cand ? (SOURCE_LABELS[item.cand.source] || item.cand.source) : '自动换源',
        isRemote: true,
        candidates: cands,
        activeCandidateIndex: 0,
        note: `来自导入歌单：${(customName || parsed.name).trim()}`
      });
      registerRemote(trackObj);
      ids.push(tid);
    }

    const finalName = (customName || parsed.name || '导入歌单').trim().slice(0, 32);
    const plId = 'pl-' + Date.now();
    state.playlists.unshift({ id: plId, name: finalName, tracks: ids });
    state.activePlaylistId = plId;
    persistState();
    switchView('playlists');
    return { name: finalName, count: ids.length };
  }

  let lastAutoSourceCheckAt = 0;
  let autoCheckRunning = false;

  function renderSourceAutoBanner() {
    const banner = $('sources-auto-banner');
    if (!banner) return;
    const enabled = SOURCE_ORDER.filter(id => state.sources[id]?.enabled !== false);
    const checked = enabled.filter(id => state.sourceHealth[id]);
    if (!checked.length) {
      banner.innerHTML = '<span>正在准备自动巡检各音乐源…</span>';
      return;
    }
    const okCount = checked.filter(id => state.sourceHealth[id].ok).length;
    const failNames = checked.filter(id => !state.sourceHealth[id].ok).map(id => SOURCE_LABELS[id] || id);
    const tStr = lastAutoSourceCheckAt ? new Date(lastAutoSourceCheckAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    if (okCount === checked.length) {
      banner.innerHTML = `<span style="color:#34d399;font-weight:700">● 自动自检正常：${okCount}/${checked.length} 个音源在线</span><span>${tStr}</span>`;
    } else {
      banner.innerHTML = `<span style="color:#fbbf24;font-weight:650">● ${okCount}/${checked.length} 在线 · 异常：${escapeHtml(failNames.join(' / '))}（播放自动跳过）</span><span>${tStr}</span>`;
    }
  }

  function renderSourcesConfig() {
    renderSourceAutoBanner();
    const grid = $('sources-config-grid');
    if (!grid) return;
    grid.innerHTML = SOURCE_ORDER.map(id => {
      const src = state.sources[id];
      const h = state.sourceHealth[id];
      const pillClass = h ? (h.ok ? 'status-pill ok' : 'status-pill err') : 'status-pill';
      const pillText = h ? (h.ok ? `${h.ms}ms` : '异常') : '就绪';
      return `
        <div class="source-mini-row">
          <div style="display:flex;align-items:center;gap:9px;min-width:0;flex:1">
            <div class="src-icon ${src.badgeClass}">${src.badge}</div>
            <div style="min-width:0;flex:1">
              <div style="display:flex;align-items:center;gap:6px">
                <b style="font-size:13px">${escapeHtml(src.name)}</b>
                <span class="${pillClass}">${pillText}</span>
              </div>
              <small style="color:var(--muted);font-size:11px;display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(src.desc)}</small>
            </div>
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-shrink:0">
            <button type="button" class="lg-btn lg-btn--sm" data-test-source="${id}">测速</button>
            <button type="button" class="switch${src.enabled ? ' on' : ''}" data-toggle-source="${id}" aria-label="开关 ${src.name}"></button>
          </div>
        </div>`;
    }).join('');
  }

  async function testSource(id) {
    const t0 = performance.now();
    try {
      if (id === 'qishui') {
        const base = getQishuiBase();
        let ok = false;
        if (isNativeApp()) {
          try {
            const r = await fetch('https://beta-luna.douyin.com/luna/discover/mix', {
              method: 'POST',
              headers: { 'User-Agent': 'Luna/19.1.0 Android', 'Content-Type': 'application/json' },
              body: JSON.stringify({ count: 3 })
            });
            const j = await r.json();
            ok = Array.isArray(j?.inner_block) && j.inner_block.length > 0;
          } catch (_) {}
        }
        if (!ok) {
          try {
            const r = await fetchJSON(`${base}/radio/tracks?count=4`, 8500, qishuiHeaders());
            const list = r?.data?.tracks || r?.tracks || [];
            ok = Array.isArray(list) && list.length > 0;
          } catch (_) {}
        }
        if (!ok) {
          try {
            const h = await fetchJSON(`${base}/health`, 5000);
            ok = !!h?.ok;
          } catch (_) {}
        }
        state.sourceHealth[id] = { ok, ms: Math.round(performance.now() - t0) };
      } else if (id === 'apple') {
        let list = await searchApple('周杰伦', 2);
        if (!list.length) list = await searchApple('Taylor Swift', 2);
        state.sourceHealth[id] = { ok: list.length > 0, ms: Math.round(performance.now() - t0) };
      } else {
        const list = await SEARCHERS[id]('周杰伦', 2);
        state.sourceHealth[id] = { ok: list.length > 0, ms: Math.round(performance.now() - t0) };
      }
    } catch (_) {
      state.sourceHealth[id] = { ok: false, ms: Math.round(performance.now() - t0) };
    }
    renderSourcesConfig();
  }

  async function autoCheckAllSources(manual = false) {
    if (autoCheckRunning) return;
    if (!manual && Date.now() - lastAutoSourceCheckAt < 300000) return;
    autoCheckRunning = true;
    try {
      const enabled = SOURCE_ORDER.filter(id => state.sources[id]?.enabled !== false);
      await Promise.allSettled(enabled.map(id => testSource(id)));
      lastAutoSourceCheckAt = Date.now();
      renderSourcesConfig();
      const failed = enabled.filter(id => state.sourceHealth[id] && !state.sourceHealth[id].ok);
      if (manual) {
        showToast(failed.length
          ? `自检完成：${enabled.length - failed.length}/${enabled.length} 在线，异常源播放时将自动跳过`
          : `全部 ${enabled.length} 个音源检测正常`);
      } else if (failed.length && failed.length < enabled.length) {
        const names = failed.map(id => SOURCE_LABELS[id] || id).join('、');
        showToast(`音源自检：${names} 暂不可用，已自动切至其余健康音源`);
      }
    } finally {
      autoCheckRunning = false;
    }
  }

  function renderQueueLists() {
    const tracks = state.queue.map(getTrackById).filter(Boolean);
    if ($('queue-count-dot')) $('queue-count-dot').textContent = tracks.length;
    const html = tracks.length ? tracks.map(t => trackRowHTML(t, { removableQueue: true })).join('') : '<div class="empty-box">播放队列为空</div>';
    if ($('drawer-queue-list')) $('drawer-queue-list').innerHTML = html;
  }

  let perfLiteOn = false;
  // 移动端播放中 / 系统低动效偏好：给 <html> 挂 perf-lite，降低大面积 blur 与无限动画的 GPU 开销
  function syncPerfLite() {
    const root = document.documentElement;
    const mobile = window.innerWidth <= 1024 || root.classList.contains('platform-ios') || root.classList.contains('platform-android');
    const reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const on = reduce || (mobile && state.isPlaying);
    if (on === perfLiteOn) return;
    perfLiteOn = on;
    root.classList.toggle('perf-lite', on);
  }

  function renderTransportUI() {
    syncPerfLite();
    const track = getTrackById(state.currentTrackId);
    const playSvg = state.isPlaying
      ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
      : '<path d="M8 5.14v14l11-7-11-7Z"/>';

    $('dock-play-icon').innerHTML = playSvg;
    $('main-play-icon').innerHTML = playSvg;
    if ($('feed-play-icon')) {
      $('feed-play-icon').innerHTML = playSvg;
      $('feed-play-icon').style.marginLeft = state.isPlaying ? '0' : '3px';
    }
    $('dock-play-icon').style.marginLeft = state.isPlaying ? '0' : '2px';
    $('main-play-icon').style.marginLeft = state.isPlaying ? '0' : '3px';
    if ($('player-art-frame')) $('player-art-frame').classList.toggle('paused', !state.isPlaying);

    const modeIcons = {
      list: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
      single: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><text x="12" y="15" text-anchor="middle" font-size="8" fill="currentColor" stroke="none" font-weight="800">1</text>',
      shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'
    };
    $('mode-icon').innerHTML = modeIcons[state.playMode] || modeIcons.list;
    if ($('feed-mode-icon')) $('feed-mode-icon').innerHTML = modeIcons[state.playMode] || modeIcons.list;
    const modeLabels = { list: '列表循环', single: '单曲循环', shuffle: '随机播放' };
    const modeLabel = modeLabels[state.playMode] || '列表循环';
    if ($('mode-button')) { $('mode-button').title = modeLabel; $('mode-button').setAttribute('aria-label', `播放模式：${modeLabel}`); }
    if ($('feed-mode-btn')) $('feed-mode-btn').title = modeLabel;
    if ($('drawer-mode-btn')) $('drawer-mode-btn').textContent = modeLabel;
    if ($('pl-detail-mode-btn')) $('pl-detail-mode-btn').textContent = modeLabel;

    renderFeedCard();
    if (!track) return;

    const srcName = SOURCE_LABELS[track.source] || track.sourceName || '自动音源';
    const qSuffix = track.qualityTag ? ` · ${track.qualityTag}` : '';
    const candCount = Array.isArray(track.candidates) ? track.candidates.length : 0;
    $('dock-title').textContent = track.title;
    $('dock-artist').textContent = `${track.artist} · ${srcName}${qSuffix}`;
    $('dock-cover').innerHTML = coverImgHtml(track, true);

    if ($('player-title')) $('player-title').textContent = track.title;
    if ($('player-artist')) $('player-artist').textContent = track.artist;
    if ($('player-source-badge')) {
      $('player-source-badge').textContent = candCount > 1
        ? `${srcName}${qSuffix} · 共 ${candCount} 源`
        : `${srcName}${qSuffix}`;
    }
    if ($('player-cover')) $('player-cover').innerHTML = coverImgHtml(track, true);
    updateInlineLyrics(track, false);
    setAmbientArt(track.coverUrl);
    updateRootAmbientTone(track.coverUrl);
    // Retrigger the platter cross-fade only when the track actually changes
    const artKey = `${track.id}|${track.coverUrl || ''}`;
    const playerEl = $('player-screen');
    if (playerEl && playerEl.dataset.artKey !== artKey) {
      playerEl.dataset.artKey = artKey;
      const artBg = playerEl.querySelector('.player-art-bg');
      if (artBg) {
        artBg.classList.remove('art-swap');
        void artBg.offsetWidth;
        artBg.classList.add('art-swap');
      }
    }

    const isFav = state.favorites.includes(track.id);
    const favBtn = $('player-favorite');
    if (favBtn) {
      favBtn.classList.toggle('active-heart', isFav);
      const svg = favBtn.querySelector('svg');
      if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
    }
    syncFeedVideo(getActiveFeedTrack());
  }

  let _lastCurStr = '', _lastTotStr = '', _playFrameRaf = 0;

  function updateProgressUI() {
    const dur = state.duration || 1;
    const pct = Math.min(100, Math.max(0, (state.currentTime / dur) * 100));
    $('dock-progress-bar').style.width = `${pct}%`;
    const seekVal = Math.round(pct * 10);
    if ($('player-seek') && document.activeElement !== $('player-seek')) $('player-seek').value = seekVal;
    if ($('player-seek')) $('player-seek').style.setProperty('--p', pct.toFixed(2) + '%');
    if ($('feed-seek') && document.activeElement !== $('feed-seek')) $('feed-seek').value = seekVal;
    if ($('feed-seek')) $('feed-seek').style.setProperty('--p', pct.toFixed(2) + '%');
    const curStr = fmtTime(state.currentTime);
    const totStr = fmtTime(state.duration);
    if (curStr !== _lastCurStr) {
      _lastCurStr = curStr;
      $('time-current').textContent = curStr;
      if ($('feed-time-cur')) $('feed-time-cur').textContent = curStr;
    }
    if (totStr !== _lastTotStr) {
      _lastTotStr = totStr;
      $('time-total').textContent = totStr;
      if ($('feed-time-tot')) $('feed-time-tot').textContent = totStr;
    }
    const t = getTrackById(state.currentTrackId);
    if (t && state.playerOverlayOpen) {
      if (state.playerSubView === 'lyrics') {
        renderLyricsBox(t, false);
        updateLyricKaraoke(t);
      } else {
        updateInlineLyrics(t);
      }
    }
    syncMediaSessionState();
  }

  // timeupdate 只有 ~4Hz，这里播放期间按屏幕刷新率（60/120fps）插值刷新进度条与逐字歌词
  function startPlaybackFrameLoop() {
    if (_playFrameRaf) return;
    const step = () => {
      _playFrameRaf = 0;
      if (!state.isPlaying || !activeAudio || activeAudio.paused || activeAudio.ended) return;
      const ct = activeAudio.currentTime;
      if (Number.isFinite(ct)) {
        if (!activeAudio._manualSeek && !activeAudio._silentPaused && tryHandleNaturalLoop(activeAudio, Number(activeAudio._lastGoodTime) || 0, ct)) return;
        state.currentTime = ct;
        const d = activeAudio.duration;
        if (d && isFinite(d) && d > 0) state.duration = d;
        updateProgressUI();
        if (Date.now() - _playbackPersistAt > 4000) persistPlaybackSnapshot(true);
      }
      _playFrameRaf = requestAnimationFrame(step);
    };
    _playFrameRaf = requestAnimationFrame(step);
  }

  function stopPlaybackFrameLoop() {
    if (_playFrameRaf) { cancelAnimationFrame(_playFrameRaf); _playFrameRaf = 0; }
  }

  function updateLyricKaraoke(track) {
    if (!track || !track.lyrics || !track.lyrics.length) return;
    const box = $('lyrics-scroll-box');
    if (!box) return;
    const el = box.querySelector('.lyric-line.active');
    if (!el) return;
    const idx = Number(el.dataset.lyricIdx);
    const t0 = Number(el.dataset.lyricT) || 0;
    const next = track.lyrics[idx + 1];
    const t1 = next ? Number(next.t) : Math.max(t0 + 6, state.duration || t0 + 8);
    const span = Math.max(0.4, t1 - t0);
    const p = Math.max(0, Math.min(1, (state.currentTime - t0) / span));
    el.style.setProperty('--lyric-p', (p * 100).toFixed(1) + '%');
  }

  function updateVolumeUI() {
    const v = state.muted ? 0 : Math.round(state.volume * 100);
    if (!$('volume-slider')) return;
    $('volume-slider').value = v;
    $('volume-slider').style.setProperty('--p', v + '%');
    $('volume-value').textContent = `${v}%`;
    $('volume-icon').innerHTML = v === 0
      ? '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>'
      : '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/>';
  }

  function applyTheme(theme) {
    state.theme = theme || 'apple';
    cachedAccentRgb = { apple: '250, 45, 72', aurora: '10, 132, 255', champagne: '229, 190, 120' }[state.theme] || '250, 45, 72';
    document.documentElement.setAttribute('data-theme', state.theme);
    document.querySelectorAll('.swatch').forEach(b => b.classList.toggle('active', b.dataset.setTheme === state.theme));
    persistState();
  }

  function applyAppearance(mode) {
    state.appearance = mode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-appearance', state.appearance);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute('content', state.appearance === 'light' ? '#f2f2f4' : '#08080a');
    if (typeof applyRootToneState === 'function') applyRootToneState();
    if ($('appearance-icon')) {
      $('appearance-icon').innerHTML = state.appearance === 'light'
        ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>'
        : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
    }
    if ($('modal-appearance-btn')) {
      $('modal-appearance-btn').textContent = state.appearance === 'light' ? '切至深色' : '切至浅色';
    }
    persistState();
  }

  const VIEW_ORDER = ['home', 'search', 'library'];

  function switchView(view, libTab) {
    if (view === 'playlists') {
      view = 'library';
      libTab = 'playlists';
    }
    if (!VIEW_ORDER.includes(view)) view = 'home';
    state.view = view;
    if (libTab && ['playlists', 'favorites', 'history', 'local'].includes(libTab)) state.libTab = libTab;

    document.body.classList.toggle('on-home-feed', view === 'home');
    applyRootToneState();

    const targetIdx = VIEW_ORDER.indexOf(view);
    VIEW_ORDER.forEach((v, idx) => {
      const el = $(`view-${v}`);
      if (!el) return;
      el.classList.toggle('from-left', idx < targetIdx);
      el.classList.toggle('active', v === view);
    });

    const titles = {
      home: ['随听推荐', '上下滑切歌 · 点按即播'],
      search: ['智能搜索', '同名自动去重 · 完整版优选'],
      library: ['我的音乐', { playlists: '我的歌单与导入', favorites: '喜爱歌曲', history: '最近播放', local: '本地无损' }[state.libTab] || '我的歌单']
    };
    const [h, s] = titles[view] || titles.home;
    $('topbar-heading').innerHTML = `${h}<span class="topbar-sub">${s}</span>`;

    document.querySelectorAll('.sidebar .nav-item').forEach(b => {
      const m = view === 'library'
        ? (b.dataset.nav === 'library' && b.dataset.sub === state.libTab)
        : (b.dataset.nav === view && !b.dataset.sub);
      b.classList.toggle('active', !!m);
    });

    const lens = $('dock-lens');
    if (lens) lens.style.transform = `translate3d(${targetIdx * 100}%, 0, 0)`;
    document.querySelectorAll('.dock-item').forEach(b => b.classList.toggle('active', b.dataset.dockNav === view));

    requestAnimationFrame(syncSegLenses);
    renderAll();
  }

  const PLAYER_SUB_ORDER = ['cover', 'lyrics'];

  function openPlayerOverlay(sub = 'cover') {
    if (!state.currentTrackId) { showToast('先选择一首歌曲开始聆听'); return; }
    state.playerOverlayOpen = true;
    setPlayerSubView(sub);
    $('player-screen').classList.remove('hidden-overlay');
    $('player-screen').setAttribute('aria-hidden', 'false');
    renderTransportUI();
    syncFeedVideo(getActiveFeedTrack());
    startSpectrumLoop();
  }

  function closePlayerOverlay() {
    if (!state.playerOverlayOpen) return;
    state.playerOverlayOpen = false;
    $('player-screen').classList.add('hidden-overlay');
    $('player-screen').setAttribute('aria-hidden', 'true');
    syncFeedVideo(getActiveFeedTrack());
  }

  function setPlayerSubView(sub) {
    if (!PLAYER_SUB_ORDER.includes(sub)) sub = 'cover';
    state.playerSubView = sub;
    const screen = $('player-screen');
    if (screen) screen.dataset.sub = sub;
    if (sub === 'lyrics') {
      const t = getTrackById(state.currentTrackId);
      if (t) renderLyricsBox(t, true);
    } else {
      const t = getTrackById(state.currentTrackId);
      if (t) updateInlineLyrics(t, true);
    }
  }

  function toggleQueueDrawer(force) {
    state.queueDrawerOpen = typeof force === 'boolean' ? force : !state.queueDrawerOpen;
    $('queue-drawer').classList.toggle('closed', !state.queueDrawerOpen);
    $('queue-drawer-backdrop').classList.toggle('hidden', !state.queueDrawerOpen);
  }

  function openPlaylistModal(trackId) {
    const t = getTrackById(trackId);
    if (!t) return;
    state.modalTrackId = trackId;
    $('modal-track-label').textContent = `当前曲目：${t.title} — ${t.artist}`;
    $('modal-playlist-options').innerHTML = state.playlists.length
      ? state.playlists.map(pl => `<button type="button" class="track-row" style="justify-content:space-between" data-pick-pl="${escapeHtml(pl.id)}"><b>${escapeHtml(pl.name)}</b><span class="track-pill">${pl.tracks.length} 首</span></button>`).join('')
      : '<div style="font-size:12.5px;color:var(--muted);text-align:center;padding:10px">暂无歌单，在下方新建</div>';
    $('playlist-modal').classList.remove('hidden');
  }

  function renderAll() {
    renderDailyGrid();
    renderHomeHistory();
    renderSearch();
    renderLibrary();
    renderPlaylistDetail();
    renderQueueLists();
    renderTransportUI();
    updateVolumeUI();
    requestAnimationFrame(syncSegLenses);
    if (typeof window.__updateViewportMetrics === 'function') {
      requestAnimationFrame(window.__updateViewportMetrics);
    }
  }

  // =========================================================================
  // 14. INTERACTIVE SPECULAR GLINT (iOS 27 Glass Feel)
  // =========================================================================
  function initGlassGlint() {
    // Removed pointermove CSS variable mutation for 120fps touch scrolling performance
  }

  // =========================================================================
  // 14b. 120HZ INTERACTIVE TOUCH SWIPE & PLATFORM RUNTIME (iOS / Android)
  // =========================================================================
  let dockSuppressClickUntil = 0;

  function attachStageSwipe({ stage, order, prefix, getIndex, getWidth, onProgress, onSelect, shouldIgnore }) {
    if (!stage) return;
    let active = false, axis = null, x0 = 0, y0 = 0, t0 = 0, dx = 0, width = 360, rafId = 0;

    const getPane = idx => (idx >= 0 && idx < order.length) ? $(`${prefix}${order[idx]}`) : null;
    const clearDragStyles = () => {
      order.forEach(k => {
        const el = $(`${prefix}${k}`);
        if (!el) return;
        el.classList.remove('dragging');
        el.style.transform = '';
        el.style.opacity = '';
        el.style.visibility = '';
      });
    };

    const paintFrame = () => {
      rafId = 0;
      const curIdx = getIndex();
      const curEl = getPane(curIdx);
      if (!curEl) return;

      const atLeftEdge = curIdx === 0 && dx > 0;
      const atRightEdge = curIdx === order.length - 1 && dx < 0;
      const effDx = (atLeftEdge || atRightEdge) ? dx * 0.28 : dx;
      const rawProg = Math.max(-1, Math.min(1, effDx / Math.max(1, width)));
      const neighborIdx = effDx < 0 ? curIdx + 1 : (effDx > 0 ? curIdx - 1 : -1);
      const nextEl = getPane(neighborIdx);

      order.forEach((k, i) => {
        const el = $(`${prefix}${k}`);
        if (!el || i === curIdx || i === neighborIdx) return;
        el.classList.remove('dragging');
        el.style.transform = '';
        el.style.opacity = '';
        el.style.visibility = '';
      });

      curEl.classList.add('dragging');
      curEl.style.transform = `translate3d(${effDx}px, 0, 0)`;
      curEl.style.opacity = String(Math.max(0.35, 1 - Math.abs(rawProg) * 0.65));

      if (nextEl) {
        const enterFrom = effDx < 0 ? width : -width;
        nextEl.classList.add('dragging');
        nextEl.style.visibility = 'visible';
        nextEl.style.transform = `translate3d(${enterFrom + effDx}px, 0, 0)`;
        nextEl.style.opacity = String(Math.min(1, 0.25 + Math.abs(rawProg) * 0.75));
      }

      if (onProgress) onProgress(curIdx - rawProg);
    };

    const startDrag = (clientX, clientY, target) => {
      if (shouldIgnore && shouldIgnore(target)) return false;
      active = true;
      axis = null;
      dx = 0;
      width = (getWidth ? getWidth() : stage.clientWidth) || window.innerWidth || 360;
      x0 = clientX;
      y0 = clientY;
      t0 = Date.now();
      stage.classList.add('is-swiping');
      return true;
    };

    const moveDrag = (clientX, clientY) => {
      if (!active) return;
      const mx = clientX - x0;
      const my = clientY - y0;

      if (!axis) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        if (Math.abs(mx) > Math.abs(my) * 1.15) axis = 'x';
        else { axis = 'y'; active = false; return; }
      }
      if (axis === 'x') {
        dx = mx;
        if (!rafId) rafId = requestAnimationFrame(paintFrame);
      }
    };

    const finish = () => {
      if (!active) return;
      active = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (axis !== 'x') return;

      dockSuppressClickUntil = Date.now() + 260;
      const curIdx = getIndex();
      const dt = Math.max(1, Date.now() - t0);
      const velocity = Math.abs(dx) / dt;
      const commit = Math.abs(dx) > width * 0.2 || (Math.abs(dx) > 28 && velocity > 0.3);
      let targetIdx = curIdx;
      if (commit) {
        if (dx < 0 && curIdx < order.length - 1) targetIdx = curIdx + 1;
        else if (dx > 0 && curIdx > 0) targetIdx = curIdx - 1;
      }

      clearDragStyles();
      onSelect(targetIdx, true);
    };

    stage.addEventListener('touchstart', e => {
      if (e.touches.length === 1) startDrag(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (e.touches.length === 1) moveDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchend', finish, { passive: true });
    stage.addEventListener('touchcancel', finish, { passive: true });

    stage.addEventListener('dragstart', e => e.preventDefault());
    let mouseDown = false;
    stage.addEventListener('mousedown', e => {
      if (e.button !== 0 || window.innerWidth > 1024) return;
      if (startDrag(e.clientX, e.clientY, e.target)) mouseDown = true;
    });
    window.addEventListener('mousemove', e => {
      if (mouseDown) moveDrag(e.clientX, e.clientY);
    });
    window.addEventListener('mouseup', () => {
      if (!mouseDown) return;
      mouseDown = false;
      finish();
    });
  }

  function initSwipeGestures() {
    const lens = $('dock-lens');
    const dockButtons = Array.from(document.querySelectorAll('.dock-item[data-dock-nav]'));

    const syncDockLive = liveIdx => {
      const clamped = Math.max(0, Math.min(VIEW_ORDER.length - 1, liveIdx));
      if (lens) {
        lens.classList.add('dragging');
        lens.style.transform = `translate3d(${clamped * 100}%, 0, 0)`;
      }
      const nearest = Math.round(clamped);
      dockButtons.forEach((b, i) => b.classList.toggle('active', i === nearest));
    };

    // 1. Horizontal swipe across main app stage (推荐 ↔ 搜索 ↔ 歌单 ↔ 我的)
    attachStageSwipe({
      stage: document.querySelector('.main-container'),
      order: VIEW_ORDER,
      prefix: 'view-',
      getIndex: () => Math.max(0, VIEW_ORDER.indexOf(state.view)),
      shouldIgnore: t => !!t.closest('input, textarea, select, .chips-row, .switch, .track-actions, button.seg-tab'),
      onProgress: syncDockLive,
      onSelect: idx => {
        if (lens) lens.classList.remove('dragging');
        const nextView = VIEW_ORDER[idx];
        if (nextView && nextView !== state.view) {
          switchView(nextView);
        } else {
          if (lens) lens.style.transform = `translate3d(${idx * 100}%, 0, 0)`;
          dockButtons.forEach((b, i) => b.classList.toggle('active', i === idx));
        }
      }
    });

    // 2. Direct finger-slide across the bottom menu dock bar itself
    const dockInner = document.querySelector('.dock__inner');
    if (dockInner && lens) {
      let draggingDock = false, startX = 0, lastPos = 0, dockRaf = 0, moved = false;
      const updateDockFromX = clientX => {
        const r = dockInner.getBoundingClientRect();
        const innerW = Math.max(1, r.width - 12);
        const rel = Math.max(0, Math.min(1, (clientX - r.left - 6) / innerW));
        lastPos = Math.max(0, Math.min(VIEW_ORDER.length - 1, rel * VIEW_ORDER.length - 0.5));
        if (!dockRaf) {
          dockRaf = requestAnimationFrame(() => {
            dockRaf = 0;
            syncDockLive(lastPos);
          });
        }
      };
      const startDock = cx => {
        draggingDock = true;
        moved = false;
        startX = cx;
        lastPos = Math.max(0, VIEW_ORDER.indexOf(state.view));
      };
      const moveDock = cx => {
        if (!draggingDock) return;
        if (!moved && Math.abs(cx - startX) < 8) return;
        moved = true;
        updateDockFromX(cx);
      };
      const endDock = () => {
        if (!draggingDock) return;
        draggingDock = false;
        if (dockRaf) { cancelAnimationFrame(dockRaf); dockRaf = 0; }
        lens.classList.remove('dragging');
        if (moved) {
          dockSuppressClickUntil = Date.now() + 260;
          const targetIdx = Math.max(0, Math.min(VIEW_ORDER.length - 1, Math.round(lastPos)));
          switchView(VIEW_ORDER[targetIdx]);
        }
      };
      dockInner.addEventListener('touchstart', e => {
        if (e.touches.length === 1) startDock(e.touches[0].clientX);
      }, { passive: true });
      dockInner.addEventListener('touchmove', e => {
        if (e.touches.length === 1) moveDock(e.touches[0].clientX);
      }, { passive: true });
      dockInner.addEventListener('touchend', endDock, { passive: true });
      dockInner.addEventListener('touchcancel', endDock, { passive: true });

      let dockMouse = false;
      dockInner.addEventListener('mousedown', e => {
        if (e.button !== 0 || window.innerWidth > 1024) return;
        dockMouse = true;
        startDock(e.clientX);
      });
      window.addEventListener('mousemove', e => {
        if (dockMouse) moveDock(e.clientX);
      });
      window.addEventListener('mouseup', () => {
        if (!dockMouse) return;
        dockMouse = false;
        endDock();
      });
    }

    // 3. Fullscreen player horizontal swipe (唱片 ↔ 歌词 ↔ 队列)
    attachStageSwipe({
      stage: document.querySelector('#player-screen .np-main'),
      order: PLAYER_SUB_ORDER,
      prefix: 'pv-',
      getIndex: () => Math.max(0, PLAYER_SUB_ORDER.indexOf(state.playerSubView)),
      getWidth: () => $('player-substage')?.clientWidth || 340,
      shouldIgnore: t => !!t.closest('input, select, button, .track-actions'),
      onSelect: idx => {
        const sub = PLAYER_SUB_ORDER[idx];
        if (sub && sub !== state.playerSubView) setPlayerSubView(sub);
      }
    });

    // 4. Vertical 120fps swipe on Home Immersive Feed (Swipe UP = Next Song, Swipe DOWN = Prev Song)
    initFeedVerticalSwipe();
  }

  // 回到前台时检查网页版本，有热更新自动刷新一次（避免主屏长期挂着旧界面）
  let _webVerCheckAt = 0;
  async function checkWebVersionOnReturn() {
    try {
      if (location.protocol === 'file:' || !navigator.onLine) return;
      if (Date.now() - _webVerCheckAt < 15000) return;
      _webVerCheckAt = Date.now();
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      const data = await res.json();
      if (data && data.version && data.version !== CLIENT_VERSION) {
        // 正在播放/锁屏时不要直接 reload，避免音乐被热更新打断；回到前台/暂停后再更新
        if (state.isPlaying) { window.__pendingVersionReload = true; return; }
        location.reload();
      }
    } catch (_) {}
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkWebVersionOnReturn(); });
  window.addEventListener('pageshow', () => { setTimeout(checkWebVersionOnReturn, 600); });

  function initFeedVerticalSwipe() {
    const stage = $('feed-stage');
    const card = $('feed-active-card');
    const ghost = $('feed-ghost-card');
    if (!stage || !card || !ghost) return;

    let active = false, axis = null, x0 = 0, y0 = 0, t0 = 0, dy = 0, stageH = 560, rafId = 0, ghostDir = 0;
    let commitTimer = null, pendingDir = 0, ghostAmbientDir = 0;
    const restoreCurrentAmbient = () => {
      ghostAmbientDir = 0;
      const t = getActiveFeedTrack();
      if (t && t.coverUrl) {
        setAmbientArt(t.coverUrl);
        updateRootAmbientTone(t.coverUrl);
      }
    };

    const hardResetCards = () => {
      stage.classList.remove('is-swiping');
      card.classList.add('dragging');
      ghost.classList.add('dragging');
      card.style.transform = '';
      card.style.opacity = '';
      ghost.style.visibility = '';
      ghost.style.opacity = '';
      ghost.style.transform = '';
      ghostDir = 0;
      ghostAmbientDir = 0;
      void card.offsetHeight;
      card.classList.remove('dragging');
      ghost.classList.remove('dragging');
    };

    const flushPendingCommit = () => {
      if (!commitTimer) return;
      clearTimeout(commitTimer);
      commitTimer = null;
      const d = pendingDir;
      pendingDir = 0;
      if (d) stepFeed(d, true);
      hardResetCards();
    };

    const populateGhost = (dir) => {
      if (ghostDir === dir) return;
      ghostDir = dir;
      const nextT = getAdjacentFeedTrack(dir);
      if (!nextT) return;
      if (nextT.coverUrl) warmRootTone(nextT.coverUrl);
      if ($('feed-ghost-cover')) $('feed-ghost-cover').innerHTML = coverImgHtml(nextT, true);
      if ($('feed-ghost-title')) $('feed-ghost-title').textContent = nextT.title || '';
      if ($('feed-ghost-artist')) $('feed-ghost-artist').textContent = nextT.artist || '';
    };

    const paint = () => {
      rafId = 0;
      const dir = dy < 0 ? 1 : -1;
      populateGhost(dir);
      const prog = Math.min(1, Math.abs(dy) / Math.max(1, stageH));
      const scale = 1 - prog * 0.04;
      card.classList.add('dragging');
      // 视差阻尼：当前卡片只走 55% 位移，下一张完整跟随手指滑入，
      // 既保留「下一张慢慢滑出来」的层次感，也让封面不会过早撞到顶栏下沿被裁切。
      const cardDy = dy * 0.55;
      card.style.transform = `translate3d(0, ${cardDy}px, 0) scale(${scale.toFixed(4)})`;
      card.style.opacity = String(Math.max(0, 1 - prog * 1.05));

      // 拖动期间只做卡片位移/淡入淡出，不切换整屏大模糊背景与状态栏色：
      // 避免半途重合成两层 48px 模糊层导致掉帧或顶部出现色带；提交切歌后再用 0.95s 交叉淡入。

      const ghostStart = dir > 0 ? stageH : -stageH;
      ghost.classList.add('dragging');
      ghost.style.visibility = 'visible';
      // Depth parallax: incoming card starts slightly shrunken and settles to 1:1
      ghost.style.transform = `translate3d(0, ${ghostStart + dy}px, 0) scale(${(0.92 + prog * 0.08).toFixed(3)})`;
      ghost.style.opacity = String(Math.min(1, Math.pow(prog, 1.0) * 1.02));
    };

    const start = (cx, cy, target) => {
      if (target && target.closest('input, button.feed-badge, .feed-controls-row, .feed-rail')) return false;
      flushPendingCommit();
      active = true;
      axis = null;
      dy = 0;
      stageH = stage.clientHeight || window.innerHeight * 0.68 || 520;
      x0 = cx;
      y0 = cy;
      t0 = Date.now();
      stage.classList.add('is-swiping');
      return true;
    };

    const move = (cx, cy) => {
      if (!active) return;
      const mx = cx - x0;
      const my = cy - y0;
      if (!axis) {
        if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
        if (Math.abs(my) > Math.abs(mx) * 1.1) axis = 'y';
        else { axis = 'x'; active = false; return; }
      }
      if (axis === 'y') {
        hideToast();
        dy = my;
        if (!rafId) rafId = requestAnimationFrame(paint);
      }
    };

    const end = () => {
      if (!active) return;
      active = false;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (axis !== 'y') { stage.classList.remove('is-swiping'); return; }

      dockSuppressClickUntil = Date.now() + 220;
      const dt = Math.max(1, Date.now() - t0);
      const velocity = Math.abs(dy) / dt;
      const commit = Math.abs(dy) > stageH * 0.14 || (Math.abs(dy) > 24 && velocity > 0.26);

      if (!commit) {
        card.classList.remove('dragging');
        ghost.classList.remove('dragging');
        card.style.transform = '';
        card.style.opacity = '';
        ghost.style.opacity = '0';
        ghost.style.transform = `translate3d(0, ${dy < 0 ? stageH : -stageH}px, 0)`;
        setTimeout(hardResetCards, 220);
        return;
      }

      const dir = dy < 0 ? 1 : -1;
      const exitY = dir > 0 ? -stageH : stageH;
      card.classList.remove('dragging');
      ghost.classList.remove('dragging');
      card.style.transform = `translate3d(0, ${exitY}px, 0) scale(0.95)`;
      card.style.opacity = '0';
      ghost.style.visibility = 'visible';
      ghost.style.transform = 'translate3d(0, 0, 0) scale(1)';
      ghost.style.opacity = '1';

      pendingDir = dir;
      window.__swipeAutoplayUntil = Date.now() + 2000;
      commitTimer = setTimeout(() => {
        commitTimer = null;
        const d = pendingDir;
        pendingDir = 0;
        if (d) stepFeed(d, true);
        hardResetCards();
      }, 110);
    };

    stage.addEventListener('touchstart', e => {
      if (e.touches.length === 1) start(e.touches[0].clientX, e.touches[0].clientY, e.target);
    }, { passive: true });
    stage.addEventListener('touchmove', e => {
      if (e.touches.length === 1) move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    stage.addEventListener('touchend', end, { passive: true });
    stage.addEventListener('touchcancel', end, { passive: true });

    let wheelLock = 0;
    stage.addEventListener('wheel', e => {
      if (state.view !== 'home' || state.playerOverlayOpen) return;
      if (Math.abs(e.deltaY) < 24 || Date.now() < wheelLock) return;
      e.preventDefault();
      hideToast();
      wheelLock = Date.now() + 420;
      window.__swipeAutoplayUntil = Date.now() + 2000;
      stepFeed(e.deltaY > 0 ? 1 : -1, true);
    }, { passive: false });
  }

  // ---- iOS 打断恢复：来电/闹钟/Siri 打断结束后自动续播；拔耳机/外放路由变化不自动外放 ----
  function tryResumeAfterInterrupt(reason) {
    if (!state._shouldResumeAfterInterrupt) return;
    if (document.visibilityState === 'hidden') return;
    const track = getTrackById(state.currentTrackId);
    if (!track) { state._shouldResumeAfterInterrupt = false; return; }
    const epoch = state.playToken;
    state._shouldResumeAfterInterrupt = false;
    clearTimeout(state._interruptGuardTimer);
    state.isPlaying = true;
    renderTransportUI();
    syncMediaSessionState(true);
    if (activeAudio && activeSrc === track.audioUrl && activeAudio.readyState >= 2) {
      const elAt = activeAudio;
      startPlaybackFrameLoop();
      applyVolume();
      const p = elAt.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (epoch !== state.playToken || !state.isPlaying || activeAudio !== elAt) return;
          bindMediaSessionHandlers();
          syncMediaSessionState(true);
        }).catch(() => {
          if (epoch !== state.playToken || activeAudio !== elAt) return;
          state.isPlaying = false;
          stopPlaybackFrameLoop();
          renderTransportUI();
          syncMediaSessionState(true);
        });
      }
    } else {
      const pos = state.currentTime || 0;
      startAudioForTrack(track, false, pos > 0.5 ? pos : null);
    }
  }

  // 亮屏/回到前台时以“音频元素实际装的曲目 + 实际播放状态”为准，统一校准：
  // ① App 曲目/标题/下标必须和锁屏媒体会话是同一首；② 锁屏说在播就真要出声，冻结/暂停就前台硬恢复；
  // ③ 静音暂停保持 paused+muted。避免出现“锁屏是 A、App 是 B”“解锁后回到旧歌旧进度”。
  function reconcilePlaybackStateOnWake() {
    syncTrackIdentityFromAudio();
    if (!state.currentTrackId) { bindMediaSessionHandlers(); syncMediaSessionState(true); return; }
    const track = getTrackById(state.currentTrackId);
    if (!track) return;
    const silentPaused = !!(activeAudio && activeAudio._silentPaused);
    const sameActive = !!(activeAudio && (activeSrc === track.audioUrl || silentPaused));
    const live = !!(sameActive && !silentPaused && !activeAudio.paused && !activeAudio.ended);
    if (silentPaused) {
      // 静音暂停态：元素里装的是无声保活 WAV（不能静音它，否则 iOS 音频会话会掉、锁屏切到 QQ 音乐）
      if (state.isPlaying) {
        state.isPlaying = false;
        stopPlaybackFrameLoop();
      }
      try {
        const targetPos = typeof state._silentPauseAt === 'number' ? state._silentPauseAt : (Number(state.currentTime) || 0);
        const wantDur = Number(state._silentDuration) || Number(state.duration) || 60;
        activeAudio.muted = false;
        activeAudio.volume = 1;
        activeAudio.loop = true;
        const silentEl = activeSrc === SILENT_WAV && activeAudio && activeAudio !== null;
        const durBad = !(Number.isFinite(Number(activeAudio.duration)) && Math.abs(Number(activeAudio.duration) - Math.round(wantDur)) <= 1.2);
        if (!silentEl || !activeAudio.src || activeAudio.paused || activeAudio.ended || durBad) {
          startSilentKeepAlive(activeAudio, targetPos, { duration: wantDur });
        } else {
          if (Math.abs((Number(activeAudio.currentTime) || 0) - targetPos) > 0.15) {
            try { activeAudio._manualSeek = true; activeAudio.currentTime = targetPos; } catch (_) {}
          }
          if (activeAudio.paused) {
            const kp = activeAudio.play();
            if (kp && kp.catch) kp.catch(() => {});
          }
        }
      } catch (_) {}
    }
    if (live && !state.isPlaying) {
      state.isPlaying = true;
      state._shouldResumeAfterInterrupt = false;
      clearTimeout(state._interruptGuardTimer);
      applyVolume();
      startPlaybackFrameLoop();
    }
    const inFlightFresh = !!(state._startInFlight && Date.now() - (state._startAt || 0) < 4000);
    let restart = false;
    let restartPos = 0;
    if (!silentPaused && !live && state.isPlaying) {
      // 状态说在播，但元素没加载/被暂停/已结束：说明锁屏上那次播放没真正落地。
      // 回前台（用户刚解锁）直接按保存位置硬重载续播，保证“锁屏显示播放中 → App 真的在唱”。
      if (!inFlightFresh) {
        restart = true;
        restartPos = sameActive ? (Number(activeAudio.currentTime) || Number(state.currentTime) || 0) : (Number(state.currentTime) || 0);
        const dur = state.duration || track.duration || 0;
        if (dur > 0 && restartPos >= dur - 2) restartPos = 0;
      }
    }
    if (restart) {
      state._liveFailTrackId = track.id;
      state._liveFailCount = 0;
      if (activeAudio) activeAudio._bgPlayRetries = 0;
      state.isPlaying = true;
      startAudioForTrack(track, false, restartPos > 0.3 ? restartPos : null, false, { hardRestart: true });
    }
    bindMediaSessionHandlers();
    // 无条件重写 metadata：锁屏卡片被 QQ 音乐抢走后，mediaSession.metadata 里仍是声匣旧值，
    // 只比较 title 会误以为无需更新，永远拉不回卡片。
    updateMediaSession(track);
    scheduleNowPlayingPin(track, !!state.isPlaying);
    renderTransportUI();
    // 亮屏后 0.6s 再验一次真实进度：paused=false 但时间不走（iOS 26 冻结态）→ 直接硬重载恢复，
    // 不再用 pause→play 那套在锁屏后台会卡住的修复；若健康播放则什么都不做。
    clearTimeout(window.__wakeStallTimer);
    if (state.isPlaying && activeAudio && !silentPaused && !restart) {
      const elAt = activeAudio;
      const tokenAt = state.playToken;
      const tAt = Number(elAt.currentTime) || 0;
      window.__wakeStallTimer = setTimeout(() => {
        if (!state.isPlaying || activeAudio !== elAt || tokenAt !== state.playToken || elAt._silentPaused) return;
        const moved = (Number(elAt.currentTime) || 0) - tAt;
        if ((elAt.paused || elAt.ended || (!elAt.seeking && moved < 0.08)) && Date.now() - (state._startAt || 0) > 600) {
          const tr = getTrackById(state.currentTrackId);
          if (!tr || !tr.audioUrl) return;
          state._liveFailTrackId = tr.id;
          state._liveFailCount = 0;
          const pos = Math.max(0, Number(state.currentTime) || Number(elAt.currentTime) || 0);
          startAudioForTrack(tr, false, pos > 0.3 ? pos : null, false, { hardRestart: true });
        }
      }, 600);
    }
  }

  let _iosAudioRecoveryBound = false;
  let _pageExited = false;
  function shutdownOnPageExit() {
    if (_pageExited) return;
    _pageExited = true;
    // 退出前先对齐实际音频曲目再落盘，避免保存错歌/旧进度
    try { syncTrackIdentityFromAudio(); } catch (_) {}
    try { persistPlaybackSnapshot(true); } catch (_) {}
    clearTimeout(window.__wakeStallTimer);
    clearTimeout(window.__liveVerifyTimer);
    clearNowPlayingPinTimers();
    state.isPlaying = false;
    state._shouldResumeAfterInterrupt = false;
    clearTimeout(state._interruptGuardTimer);
    clearPlayStallTimer();
    clearPlaybackHealthProbe();
    clearSilentPauseTimer();
    state._silentPauseAt = null;
    clearTimeout(preloadTimer);
    stopPlaybackFrameLoop();
    if (vizRaf) { cancelAnimationFrame(vizRaf); vizRaf = 0; }
    try {
      const slots = new Set([activeAudio, bridgingAudio, waAudio, plainAudio]);
      slots.forEach(el => {
        if (!el) return;
        try { el.pause(); } catch (_) {}
        try { el.removeAttribute('src'); el.load(); } catch (_) {}
      });
    } catch (_) {}
    activeAudio = null; activeSrc = ''; bridgingAudio = null; waAudio = null; plainAudio = null; waSource = null;
    state._audioTrackId = null; state._startInFlight = false;
    if (audioCtx) { try { if (audioCtx.state !== 'closed') audioCtx.close(); } catch (_) {} }
    audioCtx = null; masterGain = null; analyser = null; bassFilter = null; trebleFilter = null; audioUnlocked = false;
    // 通知系统释放播放型音频会话，避免页面已退出但媒体进程仍占着会话继续出声
    setPlaybackAudioSessionType('auto');
    try {
      if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
        navigator.mediaSession.metadata = null;
        ['play','pause','stop','previoustrack','nexttrack','seekto','seekbackward','seekforward'].forEach(a => {
          try { navigator.mediaSession.setActionHandler(a, null); } catch (_) {}
        });
      }
    } catch (_) {}
  }

  function setupPlaybackLifecycle() {
    window.addEventListener('pagehide', shutdownOnPageExit);
    window.addEventListener('beforeunload', shutdownOnPageExit);
    window.addEventListener('pageshow', () => {
      if (_pageExited) {
        _pageExited = false;
        setPlaybackAudioSessionType('playback');
        reconcilePlaybackStateOnWake();
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        // 回到前台先按真实音频状态对齐，再补注册 handlers（锁定期间系统可能清掉）；
        // 260ms 后再校准一次，等 WebKit 音频会话从锁屏恢复稳定，防止状态反转。
        reconcilePlaybackStateOnWake();
        setTimeout(reconcilePlaybackStateOnWake, 260);
      }
    });
  }

  function setupIOSAudioRecovery() {
    if (_iosAudioRecoveryBound) return;
    _iosAudioRecoveryBound = true;
    try {
      const sess = navigator.audioSession;
      if (sess && typeof sess.addEventListener === 'function') {
        sess.addEventListener('statechange', () => {
          let st = '';
          try { st = sess.state || ''; } catch (_) {}
          if (st === 'interrupted') {
            state._audioSessionInterrupted = true;
            if (state.isPlaying || state._shouldResumeAfterInterrupt) state._shouldResumeAfterInterrupt = true;
          } else if (st === 'active') {
            state._audioSessionInterrupted = false;
            setTimeout(() => {
              reconcilePlaybackStateOnWake();
              tryResumeAfterInterrupt('audio-session');
            }, 140);
          }
        });
      }
    } catch (_) {}
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        state._hiddenAt = Date.now();
        persistPlaybackSnapshot(true);
      } else if (state._shouldResumeAfterInterrupt && state._hiddenAt) {
        setTimeout(() => tryResumeAfterInterrupt('visible'), 380);
      }
    });
    window.addEventListener('pageshow', () => {
      if (state._shouldResumeAfterInterrupt) setTimeout(() => tryResumeAfterInterrupt('pageshow'), 260);
    });
  }

  // ---- iOS 添加到主屏幕引导 ----
  function isIOSStandaloneMode() {
    const root = document.documentElement;
    if (root.classList.contains('ios-standalone')) return true;
    try { if (window.navigator.standalone === true) return true; } catch (_) {}
    try {
      if (window.matchMedia && (window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: fullscreen)').matches)) return true;
    } catch (_) {}
    return false;
  }

  function isIOSSafariBrowser() {
    const ua = navigator.userAgent || '';
    const isIOS = document.documentElement.classList.contains('platform-ios') || /iP(hone|ad|od)/.test(ua);
    if (!isIOS) return false;
    if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo|MicroMessenger|QQ\/|MQQBrowser|Weibo|DingTalk|Alipay|Douyin|Bytedance|Lark|Feishu|Baidu|UCBrowser|Quark/i.test(ua)) return false;
    return /Safari\//.test(ua);
  }

  function iosInstallTipState() {
    try { return JSON.parse(localStorage.getItem(IOS_INSTALL_KEY) || '{}') || {}; } catch (_) { return {}; }
  }
  function saveIOSInstallTipState(st) {
    try { localStorage.setItem(IOS_INSTALL_KEY, JSON.stringify(st || {})); } catch (_) {}
  }
  function updateIOSInstallUI() {
    const isIOS = document.documentElement.classList.contains('platform-ios');
    const row = $('settings-ios-home-row');
    if (row) row.classList.toggle('hidden', !(isIOS && !isIOSStandaloneMode()));
  }
  function openIOSInstallModal() {
    $('ios-install-modal')?.classList.remove('hidden');
  }
  function closeIOSInstallModal() {
    $('ios-install-modal')?.classList.add('hidden');
  }
  function dismissIOSInstallTip(mode) {
    const tip = $('ios-install-tip');
    if (tip) tip.classList.add('hidden');
    const st = iosInstallTipState();
    if (mode === 'never') st.never = true;
    else if (mode === 'later') {
      st.lastDismissedAt = Date.now();
      st.laterCount = (st.laterCount || 0) + 1;
      if (st.laterCount >= 3) st.never = true;
    }
    saveIOSInstallTipState(st);
  }
  function maybeShowIOSInstallTip() {
    if (!isIOSSafariBrowser() || isIOSStandaloneMode() || state.isPlaying) return;
    const st = iosInstallTipState();
    if (st.never) return;
    const laterCount = st.laterCount || 0;
    if (st.lastDismissedAt) {
      const cooldown = laterCount >= 2 ? 72 * 3600 * 1000 : 24 * 3600 * 1000;
      if (Date.now() - st.lastDismissedAt < cooldown) return;
    }
    $('ios-install-tip')?.classList.remove('hidden');
  }

  // ---- 跨端同步码弹窗 ----
  function openSyncModal() {
    const status = $('sync-status');
    if (status && !$('sync-code-box')?.value) status.textContent = '「生成 → 复制/分享 → 另一台设备粘贴 → 导入合并」，数据不上传服务器';
    $('sync-modal')?.classList.remove('hidden');
  }
  function closeSyncModal() {
    $('sync-modal')?.classList.add('hidden');
  }
  async function runSyncExport() {
    const status = $('sync-status'), box = $('sync-code-box');
    if (status) status.textContent = '正在打包歌单与播放进度…';
    try {
      const payload = buildSyncPayload();
      const code = await encodeSyncCode(payload);
      if (box) box.value = code;
      const count = Object.keys(payload.tracks || {}).length;
      if (status) status.textContent = `已生成：${count} 首歌曲 · ${(payload.favorites || []).length} 首喜爱 · ${(payload.playlists || []).length} 个歌单 · ${code.length} 字符`;
      return code;
    } catch (e) {
      if (status) status.textContent = '生成失败：' + ((e && e.message) || '未知错误');
      return '';
    }
  }
  async function runSyncImport() {
    const box = $('sync-code-box'), status = $('sync-status');
    const raw = box ? box.value.trim() : '';
    if (!raw) { if (status) status.textContent = '请先粘贴另一台设备的同步码'; return; }
    if (status) status.textContent = '正在解析并合并…';
    try {
      const payload = await decodeSyncCode(raw);
      const stats = mergeSyncPayload(payload);
      const parts = [];
      if (stats.tracks) parts.push(`新增 ${stats.tracks} 首歌曲`);
      if (stats.favorites) parts.push(`新增 ${stats.favorites} 首喜爱`);
      if (stats.playlists) parts.push(`合并 ${stats.playlists} 个歌单`);
      if (stats.history) parts.push(`新增 ${stats.history} 条最近播放`);
      if (stats.playback) parts.push('已同步播放进度');
      const msg = parts.length ? '已合并：' + parts.join('、') : '已是最新，没有需要合并的新内容';
      if (status) status.textContent = msg;
      showToast(msg);
    } catch (e) {
      if (status) status.textContent = '导入失败：' + ((e && e.message) || '同步码无法解析');
    }
  }

  function initPlatformRuntime() {
    if (document.documentElement.classList.contains('platform-ios')) {
      setupIOSAudioRecovery();
      const resetScroll = () => {
        const tag = (document.activeElement && document.activeElement.tagName) || '';
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && (window.scrollY || window.scrollX)) {
          try { window.scrollTo(0, 0); } catch (_) {}
        }
      };
      document.addEventListener('focusout', () => setTimeout(resetScroll, 60), { passive: true });
      document.addEventListener('touchend', () => setTimeout(resetScroll, 80), { passive: true });
    }
    if (document.documentElement.classList.contains('platform-android')) {
      const handleAndroidBack = () => {
        if (!$('sync-modal')?.classList.contains('hidden')) { $('sync-modal').classList.add('hidden'); return true; }
        if (!$('ios-install-modal')?.classList.contains('hidden')) { $('ios-install-modal').classList.add('hidden'); return true; }
        if (!$('picker-modal')?.classList.contains('hidden')) { $('picker-modal').classList.add('hidden'); return true; }
        if (!$('update-modal')?.classList.contains('hidden')) { $('update-modal').classList.add('hidden'); return true; }
        if (!$('settings-modal')?.classList.contains('hidden')) { $('settings-modal').classList.add('hidden'); return true; }
        if (!$('import-playlist-modal')?.classList.contains('hidden')) { $('import-playlist-modal').classList.add('hidden'); return true; }
        if (!$('playlist-modal')?.classList.contains('hidden')) { $('playlist-modal').classList.add('hidden'); return true; }
        if (!$('shortcuts-modal')?.classList.contains('hidden')) { $('shortcuts-modal').classList.add('hidden'); return true; }
        if (state.queueDrawerOpen) { toggleQueueDrawer(false); return true; }
        if (state.playerOverlayOpen) { closePlayerOverlay(); return true; }
        if (state.view !== 'home') { switchView('home'); return true; }
        return false;
      };
      window.Capacitor?.Plugins?.App?.addListener?.('backButton', ({ canGoBack }) => {
        if (!handleAndroidBack() && !canGoBack) {
          window.Capacitor?.Plugins?.App?.minimizeApp?.() || window.Capacitor?.Plugins?.App?.exitApp?.();
        }
      });
    }
  }

  function isAndroidClient() {
    return document.documentElement.classList.contains('platform-android') || isNativeApp();
  }

  function getAndroidBridge() {
    return (window.NoirAndroid && typeof window.NoirAndroid.getNativeVersionCode === 'function')
      ? window.NoirAndroid
      : null;
  }

  function getInstalledNativeBuild() {
    const br = getAndroidBridge();
    if (br) {
      try { return Number(br.getNativeVersionCode() || 0); } catch (_) {}
    }
    return isAndroidClient() ? 1 : 0;
  }

  function renderUpdateUI() {
    const info = state.updateInfo;
    const hasUpd = !!info.hasUpdate;
    const br = getAndroidBridge();
    const isAndroid = isAndroidClient();
    [$('update-dot'), $('settings-update-dot'), $('update-modal-dot')].forEach(el => {
      if (!el) return;
      el.classList.toggle('has-update', hasUpd);
      el.classList.toggle('ok', !hasUpd);
    });
    if ($('settings-version-label')) $('settings-version-label').textContent = `v${CLIENT_VERSION}`;
    if ($('update-current-ver')) $('update-current-ver').textContent = `v${CLIENT_VERSION}`;
    if ($('update-worker-ver')) {
      $('update-worker-ver').textContent = info.workerVersion
        ? `v${info.workerVersion}`
        : (info.checked ? (info.checkFailed ? '未连接' : '未知') : '检测中…');
    }
    if ($('update-android-apk-row')) {
      $('update-android-apk-row').classList.toggle('hidden', !isAndroid);
      if (isAndroid && $('update-apk-current-ver')) {
        if (br) {
          let vName = '';
          try { vName = br.getNativeVersionName(); } catch (_) {}
          const latestHint = info.latestNativeBuild ? ` / 最新 Build ${info.latestNativeBuild}` : '';
          $('update-apk-current-ver').textContent = `${vName ? 'v' + vName + ' ' : ''}(Build ${info.installedNativeBuild || getInstalledNativeBuild()}${latestHint})`;
        } else {
          $('update-apk-current-ver').textContent = '旧版原生壳 (Build 1 · 建议覆盖更新)';
        }
      }
    }
    if ($('update-latest-ver')) {
      $('update-latest-ver').textContent = info.checked
        ? (info.checkFailed ? '检测失败（网络异常）' : (hasUpd ? `v${info.latestVersion}（有新版本）` : `v${info.latestVersion}（已是最新）`))
        : '检测中…';
    }
    if ($('update-notes')) {
      $('update-notes').textContent = info.notes || (hasUpd ? '检测到新版本，点击下方立即更新。' : '当前界面与内核已为最新状态。');
    }
    if ($('install-apk-now-btn')) {
      $('install-apk-now-btn').classList.toggle('hidden', !(isAndroid && br && (info.needApk || hasUpd)));
      $('install-apk-now-btn').textContent = info.needApk ? '应用内直接下载并更新' : '重装最新 APK';
    }
    if ($('download-apk-browser-btn')) {
      $('download-apk-browser-btn').href = info.apkUrl || DEFAULT_APK_URL;
      $('download-apk-browser-btn').classList.toggle('hidden', !(isAndroid && !br && (info.needApk || hasUpd)));
      $('download-apk-browser-btn').classList.toggle('lg-btn--primary', isAndroid && !br && !!info.needApk);
    }
    if ($('apply-update-now-btn')) {
      $('apply-update-now-btn').textContent = hasUpd ? '立即热更新界面' : '强制刷新缓存';
      $('apply-update-now-btn').classList.toggle('lg-btn--primary', !info.needApk);
    }
    if (br && !info.needApk && typeof br.cleanupOldApks === 'function') {
      try { br.cleanupOldApks(); } catch (_) {}
    }
  }

  let apkInstallWaitingPermission = false;
  function startNativeApkUpdate() {
    const br = getAndroidBridge();
    if (!br) {
      window.open(state.updateInfo.apkUrl || DEFAULT_APK_URL, '_blank');
      return;
    }
    const urls = [state.updateInfo.apkUrl || DEFAULT_APK_URL, ...(state.updateInfo.apkFallbackUrls || [])].filter(Boolean);
    const wrap = $('update-apk-progress-wrap');
    const bar = $('update-apk-progress-fill');
    const txt = $('update-apk-progress-text');
    const pctEl = $('update-apk-progress-pct');
    if (wrap) wrap.classList.remove('hidden');
    if (bar) bar.style.width = '5%';
    if (pctEl) pctEl.textContent = '0%';
    if (txt) txt.textContent = '正在连接下载最新安装包…';
    if ($('install-apk-now-btn')) $('install-apk-now-btn').disabled = true;
    try {
      if (typeof br.downloadAndInstallApkVerified === 'function') {
        br.downloadAndInstallApkVerified(JSON.stringify(urls), state.updateInfo.apkSha256 || '');
      } else {
        br.downloadAndInstallApk(JSON.stringify(urls));
      }
    } catch (_) {
      if ($('install-apk-now-btn')) $('install-apk-now-btn').disabled = false;
      showToast('调用原生下载失败，请点“浏览器下载”安装');
    }
  }

  window.__onNativeApkProgress = (pct, msg) => {
    const wrap = $('update-apk-progress-wrap');
    const bar = $('update-apk-progress-fill');
    const txt = $('update-apk-progress-text');
    const pctEl = $('update-apk-progress-pct');
    if (wrap) wrap.classList.remove('hidden');
    if (typeof pct === 'number' && pct >= 0) {
      const clamped = Math.max(0, Math.min(100, Math.round(pct)));
      if (bar) bar.style.width = `${clamped}%`;
      if (pctEl) pctEl.textContent = `${clamped}%`;
    }
    if (msg && txt) txt.textContent = String(msg);
    if (msg === 'NEED_PERMISSION') {
      apkInstallWaitingPermission = true;
      if (txt) txt.textContent = '请在系统设置中允许“安装未知应用”，返回后将自动继续安装';
      if ($('install-apk-now-btn')) $('install-apk-now-btn').disabled = false;
    } else if (msg === 'DONE_PROMPT' || msg === 'ERROR') {
      if ($('install-apk-now-btn')) $('install-apk-now-btn').disabled = false;
      if (msg === 'ERROR') {
        $('download-apk-browser-btn')?.classList.remove('hidden');
        showToast('应用内下载失败，已显示备用“浏览器下载”按钮');
      }
    }
  };

  window.__onNativeApkResume = () => {
    if (!apkInstallWaitingPermission) return;
    const br = getAndroidBridge();
    if (!br) return;
    try {
      if (br.canInstallPackages && br.canInstallPackages()) {
        apkInstallWaitingPermission = false;
        br.installPendingApk();
      }
    } catch (_) {}
  };

  function anyOtherModalOpen() {
    return !$('settings-modal')?.classList.contains('hidden')
      || !$('import-playlist-modal')?.classList.contains('hidden')
      || !$('playlist-modal')?.classList.contains('hidden')
      || !$('shortcuts-modal')?.classList.contains('hidden');
  }

  async function checkAppUpdate(manual = false) {
    try {
      let swWaiting = false;
      if (!isNativeApp() && 'serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            await reg.update().catch(() => {});
            swWaiting = !!reg.waiting;
          }
        } catch (_) {}
      }
      let remote = null;
      let versionErr = null;
      try {
        remote = await fetchJSON(`${VERSION_CHECK_URL}?t=${Date.now()}`, 6500);
      } catch (e1) {
        try {
          remote = await fetchJSON(`./version.json?t=${Date.now()}`, 5000);
        } catch (e2) {
          versionErr = e2 || e1;
        }
      }
      if (!remote || typeof remote !== 'object' || (!remote.version && !remote.build)) {
        throw versionErr || new Error('VERSION_FETCH_FAILED');
      }

      let workerVersion = state.updateInfo.workerVersion || '';
      if (state.workerUrl && isSafeHttpsEndpoint(state.workerUrl)) {
        try {
          const h = await fetchJSON(`${state.workerUrl.replace(/\/+$/, '')}/health`, 4000);
          if (h && typeof h.workerVersion === 'string' && h.workerVersion.trim()) {
            workerVersion = h.workerVersion.trim();
          }
        } catch (_) {}
      }

      const remoteBuild = Number(remote.build || 0);
      const remoteNativeBuild = Number(remote.nativeBuild || 0);
      const installedNativeBuild = getInstalledNativeBuild();
      const needApk = isAndroidClient() && remoteNativeBuild > 0 && installedNativeBuild < remoteNativeBuild;
      const hasWebNew = swWaiting || (remoteBuild > CLIENT_BUILD);
      const hasNew = hasWebNew || needApk;

      state.updateInfo = {
        hasUpdate: hasNew,
        checkFailed: false,
        latestVersion: remote.version || CLIENT_VERSION,
        latestBuild: remoteBuild || CLIENT_BUILD,
        latestNativeBuild: remoteNativeBuild,
        installedNativeBuild,
        workerVersion,
        needApk,
        apkUrl: remote.apkUrl || DEFAULT_APK_URL,
        apkFallbackUrls: Array.isArray(remote.apkFallbackUrls) ? remote.apkFallbackUrls : [],
        apkSha256: typeof remote.apkSha256 === 'string' ? remote.apkSha256.trim() : '',
        notes: hasNew
          ? `${remote.notes || '已发布最新优化版本'}${needApk ? '（检测到新安卓安装包，可直接下载覆盖安装）' : ''}`
          : `当前已运行最新版本 v${CLIENT_VERSION}（${remote.notes || '功能与界面均已最新'}）`,
        apkRequired: !!remote.apkRequired,
        checked: true
      };
      renderUpdateUI();

      if (hasNew && !manual) {
        const promptToken = `${state.updateInfo.latestBuild}:${remoteNativeBuild}:${installedNativeBuild}`;
        let prevPrompt = '';
        try { prevPrompt = localStorage.getItem(PROMPTED_UPDATE_KEY) || ''; } catch (_) {}
        if (prevPrompt !== promptToken && $('update-modal')?.classList.contains('hidden') && !anyOtherModalOpen()) {
          try { localStorage.setItem(PROMPTED_UPDATE_KEY, promptToken); } catch (_) {}
          $('update-modal')?.classList.remove('hidden');
        }
      } else if (!hasNew) {
        try { localStorage.removeItem(PROMPTED_UPDATE_KEY); } catch (_) {}
        if (manual) showToast('当前已是最新版本');
      } else if (manual) {
        showToast(`发现新版本 v${state.updateInfo.latestVersion}`);
      }
    } catch (_) {
      // 网络异常时绝不误判为有更新，如实提示检测失败
      state.updateInfo.hasUpdate = false;
      state.updateInfo.needApk = false;
      state.updateInfo.checkFailed = true;
      state.updateInfo.checked = true;
      state.updateInfo.notes = '检测更新失败：暂时无法连接更新服务器，请检查网络连接后重试。';
      renderUpdateUI();
      if (manual) showToast('检查更新失败，请检查网络连接');
    }
  }

  async function applyAppUpdate() {
    showToast('正在校验新版本资源可达性…');
    const verTag = String(state.updateInfo.latestBuild || Date.now());
    // 先验证新首页与新脚本确实可达，再切换/清理旧缓存，避免断网时把本地可用缓存清空
    let offlineResp = null;
    try {
      const checkRes = async (url) => {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 6000);
        try {
          const r = await fetch(url, { cache: 'no-store', signal: ctrl.signal });
          if (!r || !r.ok) throw new Error('HTTP_' + (r ? r.status : 'ERR'));
          return r;
        } finally {
          clearTimeout(t);
        }
      };
      const [idxRes, jsRes] = await Promise.all([
        checkRes(`./index.html?v=${encodeURIComponent(verTag)}`),
        checkRes(`./script.js?v=${encodeURIComponent(verTag)}`)
      ]);
      try { await idxRes.body?.cancel?.(); } catch (_) {}
      try { await jsRes.body?.cancel?.(); } catch (_) {}
      try {
        const off = await checkRes('./offline.html');
        if (off && off.ok) offlineResp = off;
      } catch (_) {}
    } catch (_) {
      showToast('当前网络不可达，已保留离线缓存，请联网后重试');
      return false;
    }

    try { localStorage.removeItem(PROMPTED_UPDATE_KEY); } catch (_) {}
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      if ('caches' in window) {
        if (!offlineResp) {
          try { offlineResp = await caches.match('./offline.html', { ignoreSearch: true }); } catch (_) {}
        }
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
        // 始终保留 offline.html 离线兜底页
        if (offlineResp) {
          const fallbackCache = await caches.open('sonora-shell-v52');
          await fallbackCache.put(new URL('./offline.html', location.href).toString(), offlineResp.clone());
        }
      }
    } catch (_) {}

    const nextUrl = new URL(location.href);
    nextUrl.searchParams.set('v', verTag);
    const br = getAndroidBridge();
    if (br && typeof br.clearWebViewCacheAndReload === 'function') {
      try {
        br.clearWebViewCacheAndReload(nextUrl.toString());
        return true;
      } catch (_) {}
    }
    location.replace(nextUrl.toString());
    return true;
  }

  // =========================================================================
  // 15. EVENT BINDINGS
  // =========================================================================
  function bindEvents() {
    $('brand-home-btn').addEventListener('click', () => switchView('home'));
    $('mobile-brand-btn').addEventListener('click', () => switchView('home'));

    document.querySelectorAll('.sidebar .nav-item[data-nav]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.nav, b.dataset.tab)));
    document.querySelectorAll('.dock-item[data-dock-nav]').forEach(b => b.addEventListener('click', () => {
      if (Date.now() < dockSuppressClickUntil) return;
      switchView(b.dataset.dockNav);
    }));
    document.querySelectorAll('.seg-tab[data-lib-tab]').forEach(b => b.addEventListener('click', () => switchView('library', b.dataset.libTab)));

    document.querySelectorAll('.swatch').forEach(b => b.addEventListener('click', () => applyTheme(b.dataset.setTheme)));
    const toggleAppearance = () => {
      applyAppearance(state.appearance === 'dark' ? 'light' : 'dark');
      showToast(state.appearance === 'light' ? '已切换：浅色珍珠液态玻璃' : '已切换：深色极光液态玻璃');
    };
    $('appearance-toggle-btn')?.addEventListener('click', toggleAppearance);
    $('modal-appearance-btn')?.addEventListener('click', toggleAppearance);

    // Immersive Home Feed controls
    document.querySelectorAll('.feed-pill[data-feed-mode]').forEach(b => b.addEventListener('click', () => {
      const nextMode = b.dataset.feedMode || 'default';
      if (state.feedMode === nextMode && !state.feedLoading) return;
      state.feedMode = nextMode;
      document.querySelectorAll('.feed-pill[data-feed-mode]').forEach(x => x.classList.toggle('active', x.dataset.feedMode === state.feedMode));
      requestAnimationFrame(syncSegLenses);
      persistState();
      state.feedIndex = 0;
      state.playContext = 'daily';
      state.queue = [];
      buildDailyList().then(() => {
        if (state.feedMode !== nextMode) return;
        const first = state.dailyTracks[0];
        if (first) {
          state.playContext = 'daily';
          state.queue = state.dailyTracks.map(t => t.id);
          playTrack(first.id, { refreshQueue: true });
        } else if (state.isPlaying) {
          state.isPlaying = false;
          if (activeAudio) { try { activeAudio.pause(); } catch (_) {} }
          renderTransportUI();
        }
      });
    }));
    const refreshDaily = () => {
      state.dailyOffset++;
      state.feedIndex = 0;
      const mode = state.feedMode;
      showToast(mode === 'familiar' ? '正在重新打乱你的歌单…' : '正在为你换一批新歌…');
      buildDailyList().then(() => {
        if (state.feedMode !== mode) return;
        const first = state.dailyTracks[0];
        if (first) {
          if (state.isPlaying) {
            state.playContext = 'daily';
            state.queue = state.dailyTracks.map(t => t.id);
            playTrack(first.id, { refreshQueue: true });
          }
          else renderFeedCard();
          showToast(mode === 'familiar' ? '已重新打乱你的歌单' : '已换一批新歌');
        }
      });
    };
    $('refresh-daily-btn')?.addEventListener('click', refreshDaily);
    $('drawer-mode-btn')?.addEventListener('click', cyclePlayMode);

    $('feed-cover-btn')?.addEventListener('click', () => {
      if (Date.now() < dockSuppressClickUntil) return;
      const t = getActiveFeedTrack();
      if (!t) return;
      if (state.currentTrackId === t.id) {
        openPlayerOverlay('cover');
      } else {
        state.playContext = 'daily';
        state.queue = state.dailyTracks.map(x => x.id);
        playTrack(t.id, { refreshQueue: true });
        openPlayerOverlay('cover');
      }
    });
    $('feed-dislike-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (t) dislikeTrack(t.id);
    });
    $('feed-more-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (t) openActionSheet(t.id);
    });
    $('action-sheet-backdrop')?.addEventListener('click', closeActionSheet);
    $('close-action-sheet')?.addEventListener('click', closeActionSheet);
    $('action-sheet')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-sheet-action]');
      if (btn) handleSheetAction(btn.dataset.sheetAction);
    });
    $('player-more-btn')?.addEventListener('click', () => openActionSheet(state.currentTrackId || undefined));
    $('player-queue-btn')?.addEventListener('click', () => toggleQueueDrawer(true));
    $('player-lyrics-close')?.addEventListener('click', () => setPlayerSubView('cover'));
    $('feed-status-actions')?.addEventListener('click', e => {
      const btn = e.target.closest('[data-feed-status-act]');
      if (!btn) return;
      const act = btn.dataset.feedStatusAct;
      if (act === 'reload') buildDailyList();
      else if (act === 'search') switchView('search');
      else if (act === 'library') switchView('playlists');
    });
    $('feed-play-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (!t) { togglePlayPause(); return; }
      if (state.currentTrackId === t.id) togglePlayPause();
      else {
        state.playContext = 'daily';
        state.queue = state.dailyTracks.map(x => x.id);
        playTrack(t.id, { refreshQueue: true });
      }
    });
    $('feed-prev-btn')?.addEventListener('click', () => stepFeed(-1, true));
    $('feed-next-btn')?.addEventListener('click', () => stepFeed(1, true));
    $('feed-mode-btn')?.addEventListener('click', cyclePlayMode);
    $('feed-expand-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (!state.currentTrackId && t) {
        state.playContext = 'daily';
        state.queue = state.dailyTracks.map(x => x.id);
        playTrack(t.id, { openPlayer: true });
      } else openPlayerOverlay('cover');
    });
    $('feed-fav-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (t) toggleFavorite(t.id);
    });
    $('feed-add-pl-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (t) openPlaylistModal(t.id);
    });
    $('feed-lyrics-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (!state.currentTrackId && t) {
        state.playContext = 'daily';
        state.queue = state.dailyTracks.map(x => x.id);
        playTrack(t.id, { openPlayer: true });
      }
      openPlayerOverlay('lyrics');
    });
    $('dock-lyrics')?.addEventListener('click', () => {
      if (!state.currentTrackId) { showToast('先选择一首歌曲开始聆听'); return; }
      openPlayerOverlay('lyrics');
    });
    $('feed-switch-src-btn')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (!state.currentTrackId && t) { state.currentTrackId = t.id; }
      switchToNextSource();
    });
    $('feed-source-pill')?.addEventListener('click', () => {
      const t = getActiveFeedTrack();
      if (!state.currentTrackId && t) { state.currentTrackId = t.id; }
      switchToNextSource();
    });
    $('feed-quality-pill')?.addEventListener('click', openQualityPicker);
    $('feed-seek')?.addEventListener('input', e => seekTo((Number(e.target.value) / 1000) * (state.duration || 0)));

    if (typeof window.__updateViewportMetrics === 'function') {
      window.addEventListener('resize', window.__updateViewportMetrics, { passive: true });
      window.addEventListener('orientationchange', () => setTimeout(window.__updateViewportMetrics, 120), { passive: true });
      window.visualViewport?.addEventListener('resize', window.__updateViewportMetrics, { passive: true });
      document.addEventListener('focusin', () => setTimeout(window.__updateViewportMetrics, 80));
      document.addEventListener('focusout', () => setTimeout(window.__updateViewportMetrics, 80));
    }

    // Search
    $('search-form').addEventListener('submit', e => {
      e.preventDefault();
      state.searchQuery = $('search-input').value.trim();
      runSearch();
    });
    $('clear-search-btn').addEventListener('click', () => {
      state.searchQuery = '';
      $('search-input').value = '';
      runSearch();
    });
    document.querySelectorAll('[data-hot]').forEach(b => b.addEventListener('click', () => {
      state.searchQuery = b.dataset.hot;
      $('search-input').value = b.dataset.hot;
      runSearch();
    }));

    // Library
    $('create-playlist-form').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('new-playlist-name').value.trim();
      if (!name) return;
      state.playlists.unshift({ id: 'pl-' + Date.now(), name, tracks: [] });
      $('new-playlist-name').value = '';
      persistState();
      renderLibrary();
      showToast(`已创建歌单「${name}」`);
    });
    const closeImportModal = () => $('import-playlist-modal')?.classList.add('hidden');
    if ($('open-import-playlist-btn')) {
      $('open-import-playlist-btn').addEventListener('click', () => {
        $('import-playlist-status').textContent = '';
        $('import-playlist-modal').classList.remove('hidden');
      });
    }
    $('close-import-modal')?.addEventListener('click', closeImportModal);
    $('cancel-import-btn')?.addEventListener('click', closeImportModal);
    $('import-playlist-modal')?.addEventListener('click', e => { if (e.target.id === 'import-playlist-modal') closeImportModal(); });
    $('paste-import-btn')?.addEventListener('click', async () => {
      const inp = $('import-playlist-input');
      if (!inp) return;
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt && txt.trim()) {
            inp.value = txt.trim();
            inp.focus();
            showToast('已从剪贴板读取歌单链接/内容');
            return;
          }
        }
      } catch (_) {}
      inp.focus();
      try { document.execCommand('paste'); } catch (_) {}
      showToast('请长按输入框并点击「粘贴」');
    });
    $('import-playlist-form')?.addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('submit-import-playlist-btn');
      const raw = $('import-playlist-input').value;
      const customName = $('import-playlist-name').value.trim();
      btn.disabled = true;
      try {
        const res = await importExternalPlaylist(raw, customName);
        $('import-playlist-input').value = '';
        $('import-playlist-name').value = '';
        closeImportModal();
        showToast(`成功导入歌单「${res.name}」（共 ${res.count} 首）`);
      } catch (err) {
        $('import-playlist-status').textContent = err?.message || '导入失败，请检查链接或文本格式';
      } finally {
        btn.disabled = false;
      }
    });
    $('clear-history-btn').addEventListener('click', () => {
      state.history = [];
      persistState();
      renderAll();
      showToast('已清空最近播放');
    });
    $('local-file-input').addEventListener('change', async e => {
      const files = Array.from(e.target.files || []);
      if (!files.length) return;
      try {
        if (!state.db) await initLocalDB();
        for (const f of files) {
          const id = Date.now().toString(36) + Math.random().toString(36).slice(2);
          await new Promise((res, rej) => {
            const tx = state.db.transaction('files', 'readwrite');
            tx.objectStore('files').put({ id, title: f.name.replace(/\.[^.]+$/, ''), fileName: f.name, blob: f, duration: 0 });
            tx.oncomplete = res;
            tx.onerror = () => rej(tx.error);
          });
        }
        await loadLocalTracks();
        showToast(`已导入 ${files.length} 首本地音乐`);
      } catch (_) { showToast('本地导入失败'); }
      e.target.value = '';
    });

    // Sources
    const syncQishuiCookieInputUI = () => {
      const inp = $('qishui-cookie-input');
      if (!inp) return;
      // 绝不在输入框回显明文 Cookie，仅用占位文案提示当前配置状态
      inp.value = '';
      inp.placeholder = state.qishuiCookie
        ? '已私密保存汽水 Cookie（不回显；留空点保存可清除）'
        : '可选：汽水网页 Cookie（仅私密保存，不回显）';
    };
    if ($('qishui-cookie-input')) {
      syncQishuiCookieInputUI();
      $('save-qishui-cookie-btn')?.addEventListener('click', () => {
        const nextVal = $('qishui-cookie-input').value.trim();
        state.qishuiCookie = nextVal;
        state.apiCache = {};
        persistState();
        syncQishuiCookieInputUI();
        showToast(state.qishuiCookie ? '汽水 Cookie 已私密保存' : '已清除汽水 Cookie');
      });
    }
    if ($('worker-proxy-input')) {
      $('worker-proxy-input').value = state.workerUrl || '';
      $('save-worker-btn').addEventListener('click', () => {
        const rawW = $('worker-proxy-input').value.trim().replace(/\/+$/, '');
        if (rawW && !isSafeHttpsEndpoint(rawW)) {
          showToast('仅支持合法的 https:// Worker 地址');
          return;
        }
        state.workerUrl = rawW;
        state.apiCache = {};
        persistState();
        showToast(state.workerUrl ? 'Cloudflare Worker 代理已保存' : '已清除代理地址');
      });
      $('test-worker-btn').addEventListener('click', async () => {
        const u = ($('worker-proxy-input').value.trim() || state.workerUrl || '').replace(/\/+$/, '');
        if (!u) { showToast('请先填入 Worker 地址'); return; }
        try {
          const r = await fetchJSON(`${u}/health`, 5000);
          if (r && r.ok) {
            state.workerUrl = u;
            persistState();
            showToast('Worker 连接成功 · 汽水与酷我 HTTPS 代理已就绪');
          } else {
            showToast('Worker 响应异常');
          }
        } catch (_) {
          showToast('Worker 连接失败，请检查地址与部署状态');
        }
      });
    }
    $('test-all-sources-btn').addEventListener('click', async () => {
      showToast('正在并发自检 5 个精选音乐源…');
      await autoCheckAllSources(true);
    });
    $('reset-sources-btn').addEventListener('click', () => {
      state.sources = JSON.parse(JSON.stringify(DEFAULT_SOURCES));
      state.apiCache = {};
      state.sourceHealth = {};
      persistState();
      renderSourcesConfig();
      renderLibrary();
      showToast('已恢复默认音源配置');
    });
    $('sources-config-grid').addEventListener('click', e => {
      const sw = e.target.closest('[data-toggle-source]');
      if (sw) {
        const id = sw.dataset.toggleSource;
        state.sources[id].enabled = !state.sources[id].enabled;
        state.apiCache = {};
        persistState();
        renderSourcesConfig();
        renderLibrary();
        return;
      }
      const btn = e.target.closest('[data-test-source]');
      if (btn) testSource(btn.dataset.testSource);
    });
    $('sources-config-grid').addEventListener('change', e => {
      const inp = e.target.closest('[data-source-endpoint]');
      if (!inp) return;
      const id = inp.dataset.sourceEndpoint;
      const rawEp = inp.value.trim().replace(/\/+$/, '');
      if (rawEp && !isSafeHttpsEndpoint(rawEp)) {
        inp.value = state.sources[id].endpoint || DEFAULT_SOURCES[id].endpoint;
        showToast('自定义音源地址仅支持合法的 https:// 链接');
        return;
      }
      state.sources[id].endpoint = rawEp || DEFAULT_SOURCES[id].endpoint;
      state.apiCache = {};
      persistState();
      showToast(`${state.sources[id].name} 地址已保存`);
    });

    // Update Modal (iOS & Android Live Update Button)
    const openUpdateModal = () => {
      renderUpdateUI();
      $('update-modal')?.classList.remove('hidden');
      checkAppUpdate(false);
    };
    const closeUpdateModal = () => $('update-modal')?.classList.add('hidden');
    $('open-update-btn')?.addEventListener('click', openUpdateModal);
    $('settings-update-btn')?.addEventListener('click', () => {
      $('settings-modal')?.classList.add('hidden');
      openUpdateModal();
    });
    $('close-update-modal')?.addEventListener('click', closeUpdateModal);
    $('update-modal')?.addEventListener('click', e => { if (e.target.id === 'update-modal') closeUpdateModal(); });
    $('check-update-now-btn')?.addEventListener('click', () => checkAppUpdate(true));
    $('install-apk-now-btn')?.addEventListener('click', startNativeApkUpdate);
    $('apply-update-now-btn')?.addEventListener('click', applyAppUpdate);

    // Settings modal & Audio quality / EQ sync
    const openSettingsModal = () => {
      renderSourcesConfig();
      updateIOSInstallUI();
      $('settings-modal')?.classList.remove('hidden');
    };
    const closeSettingsModal = () => $('settings-modal')?.classList.add('hidden');
    $('open-settings-btn')?.addEventListener('click', openSettingsModal);
    $('close-settings-modal')?.addEventListener('click', closeSettingsModal);
    $('settings-modal')?.addEventListener('click', e => { if (e.target.id === 'settings-modal') closeSettingsModal(); });

    // iOS 添加到主屏引导 & 跨端同步码
    $('ios-install-tip-open')?.addEventListener('click', openIOSInstallModal);
    $('ios-install-tip-later')?.addEventListener('click', () => dismissIOSInstallTip('later'));
    $('ios-install-tip-close')?.addEventListener('click', () => dismissIOSInstallTip('never'));
    $('settings-add-home-btn')?.addEventListener('click', openIOSInstallModal);
    $('close-ios-install-modal')?.addEventListener('click', closeIOSInstallModal);
    $('ios-install-modal-ok')?.addEventListener('click', closeIOSInstallModal);
    $('ios-install-modal')?.addEventListener('click', e => { if (e.target.id === 'ios-install-modal') closeIOSInstallModal(); });
    $('open-sync-modal-btn')?.addEventListener('click', () => { $('settings-modal')?.classList.add('hidden'); openSyncModal(); });
    $('close-sync-modal')?.addEventListener('click', closeSyncModal);
    $('sync-modal')?.addEventListener('click', e => { if (e.target.id === 'sync-modal') closeSyncModal(); });
    $('sync-export-btn')?.addEventListener('click', runSyncExport);
    $('sync-copy-btn')?.addEventListener('click', async () => {
      const box = $('sync-code-box'), status = $('sync-status');
      let code = box ? box.value.trim() : '';
      if (!code) code = await runSyncExport();
      if (!code) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) await navigator.clipboard.writeText(code);
        else { box.focus(); box.select(); document.execCommand('copy'); }
        showToast('同步码已复制，发到另一台设备粘贴即可');
        if (status) status.textContent = '已复制到剪贴板';
      } catch (_) {
        if (box) { box.focus(); box.select(); }
        showToast('已选中同步码，请长按复制');
      }
    });
    $('sync-share-btn')?.addEventListener('click', async () => {
      const box = $('sync-code-box');
      let code = box ? box.value.trim() : '';
      if (!code) code = await runSyncExport();
      if (!code) return;
      try {
        if (navigator.share) await navigator.share({ title: '声匣 · SONORA 同步码', text: code });
        else if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(code); showToast('已复制同步码'); }
        else showToast('请先点「复制同步码」');
      } catch (_) {}
    });
    $('sync-paste-btn')?.addEventListener('click', async () => {
      const box = $('sync-code-box');
      if (!box) return;
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = await navigator.clipboard.readText();
          if (txt && txt.trim()) { box.value = txt.trim(); showToast('已粘贴同步码，点「导入合并」即可'); return; }
        }
      } catch (_) {}
      box.focus();
      try { document.execCommand('paste'); } catch (_) {}
      showToast('请长按输入框粘贴同步码');
    });
    $('sync-import-btn')?.addEventListener('click', runSyncImport);

    const useGlassPicker = () => window.innerWidth <= 1024 || isAndroidClient() || document.documentElement.classList.contains('platform-ios');
    const interceptGlassSelect = (el, openFn) => {
      if (!el) return;
      const fire = e => {
        if (!useGlassPicker()) return;
        e.preventDefault();
        e.stopPropagation();
        el.blur();
        openFn();
      };
      el.addEventListener('touchstart', fire, { passive: false });
      el.addEventListener('mousedown', fire);
      el.addEventListener('keydown', e => {
        if (!useGlassPicker()) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openFn();
        }
      });
    };

    if ($('quality-select')) {
      $('quality-select').value = state.quality;
      $('quality-select').addEventListener('change', e => setAudioQuality(e.target.value));
    }
    if ($('modal-quality-select')) {
      $('modal-quality-select').value = state.quality;
      $('modal-quality-select').addEventListener('change', e => setAudioQuality(e.target.value));
      interceptGlassSelect($('modal-quality-select'), openQualityPicker);
    }
    if ($('player-quality-select')) {
      $('player-quality-select').value = state.quality;
      $('player-quality-select').addEventListener('change', e => setAudioQuality(e.target.value));
      interceptGlassSelect($('player-quality-select'), openQualityPicker);
    }
    if ($('eq-select')) {
      $('eq-select').value = state.eqPreset;
      $('eq-select').addEventListener('change', e => {
        applyEqPreset(e.target.value);
        showToast(`音效：${e.target.options[e.target.selectedIndex].text}`);
      });
    }
    if ($('modal-eq-select')) {
      $('modal-eq-select').value = state.eqPreset;
      $('modal-eq-select').addEventListener('change', e => {
        applyEqPreset(e.target.value);
        showToast(`音效：${e.target.options[e.target.selectedIndex].text}`);
      });
      interceptGlassSelect($('modal-eq-select'), openEqPicker);
    }
    $('close-picker-modal')?.addEventListener('click', closeGlassPicker);
    $('picker-modal')?.addEventListener('click', e => { if (e.target.id === 'picker-modal') closeGlassPicker(); });
    $('dock-open').addEventListener('click', () => openPlayerOverlay('cover'));
    $('close-player').addEventListener('click', closePlayerOverlay);
    $('dock-play').addEventListener('click', togglePlayPause);
    $('main-play').addEventListener('click', togglePlayPause);
    $('dock-prev').addEventListener('click', () => playPrev(true));
    $('prev-track').addEventListener('click', () => playPrev(true));
    $('dock-next').addEventListener('click', () => playNext());
    $('next-track').addEventListener('click', () => playNext());
    $('mode-button').addEventListener('click', cyclePlayMode);
    $('player-favorite')?.addEventListener('click', () => toggleFavorite(state.currentTrackId));

    $('player-seek').addEventListener('input', e => seekTo((Number(e.target.value) / 1000) * (state.duration || 0)));
    $('dock-progress-wrap').addEventListener('click', e => {
      if (!state.currentTrackId) return;
      const r = e.currentTarget.getBoundingClientRect();
      seekTo(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (state.duration || 0));
    });
    $('volume-slider')?.addEventListener('input', e => setVolume(Number(e.target.value) / 100));
    $('volume-button')?.addEventListener('click', toggleMute);

    document.querySelectorAll('.player-mode-tab').forEach(b => b.addEventListener('click', () => setPlayerSubView(b.dataset.playerView)));
    $('lyrics-scroll-box').addEventListener('click', e => {
      const line = e.target.closest('[data-lyric-t]');
      if (line && state.currentTrackId) seekTo(Number(line.dataset.lyricT));
    });

    $('open-queue-top').addEventListener('click', () => toggleQueueDrawer(true));
    $('close-queue-drawer').addEventListener('click', () => toggleQueueDrawer(false));
    $('queue-drawer-backdrop').addEventListener('click', () => toggleQueueDrawer(false));

    $('close-playlist-modal').addEventListener('click', () => $('playlist-modal').classList.add('hidden'));
    $('playlist-modal').addEventListener('click', e => { if (e.target.id === 'playlist-modal') $('playlist-modal').classList.add('hidden'); });
    $('modal-playlist-options').addEventListener('click', e => {
      const btn = e.target.closest('[data-pick-pl]');
      if (!btn) return;
      const pl = state.playlists.find(p => p.id === btn.dataset.pickPl);
      if (pl && !pl.tracks.includes(state.modalTrackId)) {
        pl.tracks.push(state.modalTrackId);
        persistState();
        renderLibrary();
        showToast(`已加入「${pl.name}」`);
      }
      $('playlist-modal').classList.add('hidden');
    });
    $('modal-quick-create').addEventListener('submit', e => {
      e.preventDefault();
      const name = $('modal-new-pl-input').value.trim();
      if (!name) return;
      state.playlists.unshift({ id: 'pl-' + Date.now(), name, tracks: [state.modalTrackId] });
      $('modal-new-pl-input').value = '';
      persistState();
      renderLibrary();
      $('playlist-modal').classList.add('hidden');
      showToast(`已新建歌单「${name}」`);
    });
    $('pl-detail-name-input')?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); commitPlaylistRename(); input_blur_safe(); }
      else if (e.key === 'Escape') { e.preventDefault(); exitRenameMode(); }
      e.stopPropagation();
    });
    $('pl-detail-name-input')?.addEventListener('blur', () => setTimeout(commitPlaylistRename, 60));

    $('open-shortcuts-btn').addEventListener('click', () => $('shortcuts-modal').classList.remove('hidden'));
    $('close-shortcuts-modal').addEventListener('click', () => $('shortcuts-modal').classList.add('hidden'));
    $('shortcuts-modal').addEventListener('click', e => { if (e.target.id === 'shortcuts-modal') $('shortcuts-modal').classList.add('hidden'); });

    document.addEventListener('click', e => {
      if (Date.now() < dockSuppressClickUntil) { e.preventDefault(); e.stopPropagation(); return; }
      const fav = e.target.closest('[data-fav-track]');
      if (fav) { e.stopPropagation(); toggleFavorite(fav.dataset.favTrack); return; }
      const add = e.target.closest('[data-add-pl]');
      if (add) { e.stopPropagation(); openPlaylistModal(add.dataset.addPl); return; }
      const rm = e.target.closest('[data-remove-queue]');
      if (rm) {
        e.stopPropagation();
        state.queue = state.queue.filter(id => id !== rm.dataset.removeQueue);
        renderQueueLists();
        return;
      }
      const playPl = e.target.closest('[data-play-pl]');
      if (playPl) {
        const pid = playPl.dataset.playPl || state.activePlaylistId;
        const pl = state.playlists.find(p => p.id === pid);
        if (pl && pl.tracks.length) {
          state.playContext = 'playlist';
          state.queue = [...pl.tracks];
          playTrack(pl.tracks[0], { refreshQueue: true, openPlayer: !!playPl.closest('#pl-detail-screen') });
        }
        return;
      }
      if (e.target.closest('#pl-detail-mode-btn')) {
        cyclePlayMode();
        return;
      }
      const delPl = e.target.closest('[data-del-pl]');
      if (delPl) {
        e.stopPropagation();
        state.playlists = state.playlists.filter(p => p.id !== delPl.dataset.delPl);
        if (state.activePlaylistId === delPl.dataset.delPl) { state.activePlaylistId = null; closePlaylistDetail(); }
        persistState();
        renderLibrary();
        showToast('已删除歌单');
        return;
      }
      const openPl = e.target.closest('[data-open-pl]');
      if (openPl) {
        openPlaylistDetail(openPl.dataset.openPl);
        return;
      }
      if (e.target.closest('#close-pl-detail-btn')) {
        closePlaylistDetail();
        return;
      }
      if (e.target.closest('#pl-detail-rename-btn') || e.target.closest('#pl-detail-more-btn') || e.target.closest('#pl-detail-name')) {
        enterRenameMode();
        return;
      }
      if (e.target.closest('#retry-lyrics-btn')) {
        const cur = getTrackById(state.currentTrackId);
        if (cur) fetchLyricsForTrack(cur, true);
        return;
      }
      const retry = e.target.closest('[data-empty-action="retry-search"]');
      if (retry) { delete state.apiCache[state.searchQuery.trim()]; runSearch(); return; }
      const daily = e.target.closest('[data-play-daily]');
      if (daily) {
        state.playContext = 'daily';
        state.queue = state.dailyTracks.map(t => t.id);
        playTrack(daily.dataset.playDaily, { openPlayer: true, refreshQueue: true });
        return;
      }
      const plRow = e.target.closest('#pl-detail-screen [data-play-track]');
      if (plRow) {
        const activePl = state.playlists.find(p => p.id === state.activePlaylistId);
        state.playContext = 'playlist';
        if (activePl && activePl.tracks.length) state.queue = [...activePl.tracks];
        playTrack(plRow.dataset.playTrack, { refreshQueue: true, openPlayer: true });
        return;
      }
      const row = e.target.closest('[data-play-track]');
      if (row) {
        if (row.closest('#drawer-queue-list')) {
          if (state.queueDrawerOpen) toggleQueueDrawer(false);
        } else {
          state.playContext = 'queue';
        }
        playTrack(row.dataset.playTrack);
      }
    });

    document.addEventListener('keydown', e => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); playNext(); }
      else if (e.key === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); playPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seekTo(state.currentTime + 5); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo(state.currentTime - 5); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (state.view === 'home' && !state.playerOverlayOpen) stepFeed(-1, true); else setVolume(state.volume + 0.05); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (state.view === 'home' && !state.playerOverlayOpen) stepFeed(1, true); else setVolume(state.volume - 0.05); }
      else if (e.key.toLowerCase() === 'm') toggleMute();
      else if (e.key.toLowerCase() === 'q') toggleQueueDrawer();
      else if (e.key.toLowerCase() === 'l' && state.currentTrackId) openPlayerOverlay('lyrics');
      else if (e.key === '?') $('shortcuts-modal').classList.remove('hidden');
      else if (e.key === 'Escape') {
        if ($('action-sheet')?.classList.contains('open')) { closeActionSheet(); return; }
        if (!$('picker-modal')?.classList.contains('hidden')) { closeGlassPicker(); return; }
        if (state.queueDrawerOpen) { toggleQueueDrawer(false); return; }
        if ($('pl-detail-screen')?.classList.contains('open')) { closePlaylistDetail(); return; }
        closePlayerOverlay();
        toggleQueueDrawer(false);
        closeGlassPicker();
        $('update-modal')?.classList.add('hidden');
        $('settings-modal')?.classList.add('hidden');
        $('playlist-modal').classList.add('hidden');
        $('import-playlist-modal')?.classList.add('hidden');
        $('shortcuts-modal').classList.add('hidden');
        $('sync-modal')?.classList.add('hidden');
        $('ios-install-modal')?.classList.add('hidden');
      }
    });
  }

  // =========================================================================
  // 16. BOOT
  // =========================================================================
  if (typeof window !== 'undefined' && window.__SONORA_TEST_MODE__) {
    window.__SONORA_TEST_API__ = {
      STORE_KEY,
      CORRUPT_BACKUP_KEY,
      CONFIG_SCHEMA,
      SOURCE_ORDER,
      DEFAULT_SOURCES,
      CLIENT_VERSION,
      CLIENT_BUILD,
      state,
      prewarmCache,
      deadUrls,
      loadPersisted,
      persistState,
      resolveTrackMedia,
      startAudioForTrack,
      playTrack,
      triggerSourceFailover,
      upgradeShortPreviewTrack,
      prewarmTracks,
      prewarmFeedAhead,
      scheduleNextPreload,
      consumePrewarmCache,
      getPrewarmEntry,
      repairFrozenPlayback,
      schedulePlaybackHealthProbe,
      tryResumeAfterInterrupt,
      reconcilePlaybackStateOnWake,
      fetchLyricsForTrack,
      runSearch,
      searchApple,
      buildSyncPayload,
      mergeSyncPayload,
      checkAppUpdate,
      applyAppUpdate,
      isCandidatePreview,
      isShortPreviewDuration,
      registerRemote,
      getTrackById,
      syncMediaSessionState,
      updateMediaSession,
      bindAudioEvents,
      bindEvents,
      getActiveAudio: () => activeAudio,
      getActiveSrc: () => activeSrc,
      getPlainAudio: () => plainAudio,
      setPlainAudio: el => { plainAudio = el; },
      setActiveAudio: (el, src) => { activeAudio = el; activeSrc = src || ''; },
      setResolverOverride: (src, fn) => { RESOLVERS[src] = fn; },
      setSearcherOverride: (src, fn) => { SEARCHERS[src] = fn; }
    };
    return;
  }

  loadPersisted();
  applyTheme(state.theme);
  applyAppearance(state.appearance);
  initGlassGlint();
  bindEvents();
  initSwipeGestures();
  initPlatformRuntime();
  setupPlaybackLifecycle();
  bindMediaSessionHandlers();
  buildDailyList();
  renderAll();
  renderUpdateUI();
  loadLocalTracks();
  restorePlaybackSession();
  updateIOSInstallUI();
  setTimeout(maybeShowIOSInstallTip, 5200);

  if (!isNativeApp() && 'serviceWorker' in navigator && /^https?:$/i.test(location.protocol)) {
    navigator.serviceWorker.register('./sw.js').then(reg => {
      const watchWorker = worker => {
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          // 新版本 SW 装好并处于等待接管 → 立即触发更新检测，弹「发现新版本，立即更新」
          if (worker.state === 'installed' && navigator.serviceWorker.controller) checkAppUpdate(false);
        });
      };
      if (reg.installing) watchWorker(reg.installing);
      if (reg.waiting && navigator.serviceWorker.controller) checkAppUpdate(false);
      reg.addEventListener('updatefound', () => watchWorker(reg.installing));
    }).catch(() => {});
  }
  setTimeout(() => checkAppUpdate(false), 1800);
  setTimeout(() => autoCheckAllSources(false), 2600);
  window.addEventListener('online', () => autoCheckAllSources(false));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      checkAppUpdate(false);
      autoCheckAllSources(false);
    }
  });

})();
