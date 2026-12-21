(function () {
  'use strict';

  const STORE_KEY = 'noir-luxe-liquid-glass-v4';
  const THEMES = ['aurora', 'noir', 'ember', 'forest', 'void'];
  const THEME_NAMES = {
    aurora: '极光蓝（影匣）',
    noir: '黑金奢雅',
    ember: '炽焰晚霞',
    forest: '翡翠森光',
    void: '纯黑深空'
  };

  // =========================================================================
  // 1. DEFAULT VERIFIED MUSIC SOURCES (All tested live with CORS)
  // =========================================================================
  const DEFAULT_SOURCES = {
    netease: {
      id: 'netease',
      name: '网易云音乐',
      badge: '云',
      badgeClass: 'src-netease',
      desc: 'GD Studio 全曲直链 + 同步歌词',
      endpoint: 'https://music-api.gdstudio.xyz/api.php',
      enabled: true
    },
    qq: {
      id: 'qq',
      name: 'QQ 音乐',
      badge: 'Q',
      badgeClass: 'src-qq',
      desc: 'vkeys 实时检索 + 封面 + 同步歌词',
      endpoint: 'https://api.vkeys.cn/v2/music/tencent',
      enabled: true
    },
    kuwo: {
      id: 'kuwo',
      name: '酷我音乐',
      badge: '酷',
      badgeClass: 'src-kuwo',
      desc: 'oiapi 完整曲库解析',
      endpoint: 'https://oiapi.net/api/Kuwo',
      enabled: true
    },
    joox: {
      id: 'joox',
      name: 'JOOX',
      badge: 'J',
      badgeClass: 'src-joox',
      desc: 'apicx 高码率 + GD Studio 自动容灾',
      endpoint: 'https://apicx.asia/api/joox_music',
      token: 'f84ao9lMF_q7husBWRfgUw',
      fallbackEndpoint: 'https://music-api.gdstudio.xyz/api.php',
      enabled: true
    },
    apple: {
      id: 'apple',
      name: 'Apple Music',
      badge: '',
      badgeClass: 'src-apple',
      desc: 'iTunes 官方全球曲库试听（高稳定兜底）',
      endpoint: 'https://itunes.apple.com/search',
      enabled: true
    }
  };

  const JOOX_QUALITY_PRIORITY = [
    '无损FLAC', 'Hi-Res无损', 'MP3 320', 'OGG 320',
    'AAC 192', 'MP3 128', '母带无损', 'Atmos全景声', 'AAC 96', 'AAC 48'
  ];

  // =========================================================================
  // 2. BUILT-IN NOIR ORIGINALS (Always offline-ready)
  // =========================================================================
  const ORIGINALS = [
    {
      id: 'noir-1',
      title: '午夜丝绒',
      subtitle: 'Midnight Velvet',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 精选',
      isOriginal: true,
      audioUrl: 'assets/audio/midnight-velvet.m4a',
      coverUrl: 'assets/covers/midnight-velvet.jpg',
      quality: 'NOIR ORIGINAL · HI-RES',
      duration: 238,
      note: '温暖电钢琴铺陈丝绒般的和声，融合细腻黑胶质感与低音大提琴，适合深夜独处与沉浸聆听。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 午夜丝绒」' },
        { t: 10, text: '液态微光落在黑胶唱针上，时间开始放慢。' },
        { t: 28, text: '温暖电钢琴在低频空气中缓缓散开。' },
        { t: 54, text: '城市退回窗外，只剩呼吸与和弦共振。' },
        { t: 92, text: '闭上眼，让这段丝绒夜色陪你走过零点。' }
      ]
    },
    {
      id: 'noir-2',
      title: '黑曜华尔兹',
      subtitle: 'Obsidian Waltz',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 精选',
      isOriginal: true,
      audioUrl: 'assets/audio/obsidian-waltz.m4a',
      coverUrl: 'assets/covers/obsidian-waltz.jpg',
      quality: 'NOIR ORIGINAL · HI-RES',
      duration: 151,
      note: '三拍子优雅律动勾勒克制而深邃的空间轮廓，弦乐光泽与钢琴琶音交织出建筑感层次。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 黑曜华尔兹」' },
        { t: 12, text: '三拍子起落之间，光影在大理石地面旋转。' },
        { t: 38, text: '克制的低音线条托起轻盈的钢琴琶音。' },
        { t: 74, text: '沉静而不冷冽，一场只属于夜晚的独舞。' }
      ]
    },
    {
      id: 'noir-3',
      title: '月光房间',
      subtitle: 'Moonlight Suite',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 精选',
      isOriginal: true,
      audioUrl: 'assets/audio/moonlit-room.m4a',
      coverUrl: 'assets/covers/silk-and-smoke.jpg',
      quality: 'NOIR ORIGINAL · HI-RES',
      duration: 38,
      note: '极简空间混响与通透泛音，描绘月光穿过百叶窗投射在木地板上的静谧画面。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 月光房间」' },
        { t: 8, text: '月光穿过窗棂，落在静止的琴键上。' },
        { t: 22, text: '极简泛音在空气里留下一道清澈回声。' }
      ]
    },
    {
      id: 'noir-4',
      title: '雨夜小号',
      subtitle: 'Rainy Trumpet',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 精选',
      isOriginal: true,
      audioUrl: 'assets/audio/rainy-trumpet.m4a',
      coverUrl: 'assets/covers/neon-rain.jpg',
      quality: 'NOIR ORIGINAL · HI-RES',
      duration: 245,
      note: '细雨敲打玻璃的夜色里，一支略带沙哑的小号缓慢升起，霓虹倒影在湿润街面泛光。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 雨夜小号」' },
        { t: 14, text: '雨点轻敲玻璃，远处霓虹被拉成柔和色带。' },
        { t: 45, text: '小号在夜雾里低声诉说，节奏松弛而笃定。' },
        { t: 95, text: '适合雨夜独行、写字或静静发呆。' }
      ]
    }
  ];

  // =========================================================================
  // 3. STATE & PERSISTENCE
  // =========================================================================
  const state = {
    view: 'home',
    libTab: 'favorites',
    theme: 'aurora',
    eqPreset: 'flat',
    playMode: 'list',
    volume: 0.8,
    muted: false,
    currentTrackId: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    useWebAudio: false,
    playerOverlayOpen: false,
    playerSubView: 'cover',
    queueDrawerOpen: false,
    modalTrackId: null,
    queue: ORIGINALS.map(t => t.id),
    favorites: [],
    playlists: [],
    history: [],
    remote: {},
    localTracks: [],
    searchQuery: '',
    searchPlatform: 'all',
    searchResults: [],
    searchMeta: [],
    searchLoading: false,
    apiCache: {},
    sources: JSON.parse(JSON.stringify(DEFAULT_SOURCES)),
    sourceHealth: {},
    lyricsToken: 0,
    playToken: 0,
    db: null
  };

  function loadPersisted() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      if (raw.theme && THEMES.includes(raw.theme)) state.theme = raw.theme;
      if (raw.eqPreset) state.eqPreset = raw.eqPreset;
      if (raw.playMode) state.playMode = raw.playMode;
      if (typeof raw.volume === 'number') state.volume = Math.max(0, Math.min(1, raw.volume));
      if (Array.isArray(raw.favorites)) state.favorites = raw.favorites;
      if (Array.isArray(raw.playlists)) state.playlists = raw.playlists;
      if (Array.isArray(raw.history)) state.history = raw.history;
      if (raw.remote && typeof raw.remote === 'object') state.remote = raw.remote;
      if (raw.sources && typeof raw.sources === 'object') {
        Object.keys(DEFAULT_SOURCES).forEach(k => {
          if (raw.sources[k]) {
            state.sources[k] = Object.assign({}, DEFAULT_SOURCES[k], raw.sources[k]);
          }
        });
      }
    } catch (_) {}
  }

  function persistState() {
    try {
      // Keep remote cache bounded to referenced tracks + latest 80
      const keepIds = new Set([...state.favorites, ...state.queue, ...state.history.map(h => h.id)]);
      state.playlists.forEach(p => (p.tracks || []).forEach(id => keepIds.add(id)));
      const compactRemote = {};
      Object.keys(state.remote).slice(-80).forEach(k => { compactRemote[k] = state.remote[k]; });
      keepIds.forEach(id => { if (state.remote[id]) compactRemote[id] = state.remote[id]; });

      localStorage.setItem(STORE_KEY, JSON.stringify({
        theme: state.theme,
        eqPreset: state.eqPreset,
        playMode: state.playMode,
        volume: state.volume,
        favorites: state.favorites,
        playlists: state.playlists,
        history: state.history.slice(0, 40),
        remote: compactRemote,
        sources: state.sources
      }));
    } catch (_) {}
  }

  function registerRemote(track) {
    if (!track || !track.id) return;
    state.remote[track.id] = Object.assign({}, state.remote[track.id] || {}, track);
  }

  function getTrackById(id) {
    if (!id) return null;
    return ORIGINALS.find(t => t.id === id)
      || state.localTracks.find(t => t.id === id)
      || state.remote[id]
      || null;
  }

  // =========================================================================
  // 4. HELPERS & SVG FALLBACK ART
  // =========================================================================
  const $ = id => document.getElementById(id);

  function escapeHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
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
    if (str.includes(':')) {
      return str.split(':').reduce((acc, part) => acc * 60 + (Number(part) || 0), 0);
    }
    return 0;
  }

  function toHttps(url) {
    if (!url) return '';
    return String(url).replace(/^http:\/\//i, 'https://');
  }

  function coverDataUri(label) {
    const ch = escapeHtml((label || 'N').slice(0, 2).toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1f2c4d"/><stop offset="100%" stop-color="#0a0e1a"/></linearGradient></defs>
      <rect width="240" height="240" fill="url(#g)"/>
      <circle cx="120" cy="120" r="76" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
      <text x="50%" y="54%" text-anchor="middle" fill="rgba(255,255,255,0.82)" font-family="-apple-system,sans-serif" font-size="44" font-weight="700">${ch}</text>
    </svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  function coverImgHtml(track) {
    const fallback = coverDataUri(track.sourceName || track.title);
    const src = track.coverUrl ? escapeHtml(track.coverUrl) : fallback;
    return `<img src="${src}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${fallback}'" />`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function fetchJSON(url, timeout = 10000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, { signal: ctrl.signal, mode: 'cors', cache: 'no-store' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  function parseLrc(raw) {
    const lines = [];
    String(raw || '').split(/\r?\n/).forEach(line => {
      const tags = [...line.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
      const text = line.replace(/\[[^\]]+\]/g, '').trim();
      if (!text) return;
      if (tags.length) {
        tags.forEach(m => {
          const frac = m[3] ? Number('0.' + m[3]) : 0;
          lines.push({ t: Number(m[1]) * 60 + Number(m[2]) + frac, text });
        });
      }
    });
    return lines.sort((a, b) => a.t - b.t);
  }

  // =========================================================================
  // 5. MULTI-SOURCE MUSIC ENGINE (Search + On-Demand Fresh URL Resolution)
  // =========================================================================
  async function searchNetease(q, limit = 10) {
    const base = state.sources.netease.endpoint;
    const p = new URLSearchParams({ types: 'search', source: 'netease', name: q, count: String(limit), pages: '1' });
    const rows = await fetchJSON(`${base}?${p}`, 10000);
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, limit).map(x => {
      const artist = Array.isArray(x.artist) ? x.artist.join(' / ') : (x.artist || '未知歌手');
      return {
        id: `netease:${x.id}`,
        title: x.name || '未知曲目',
        artist,
        subtitle: x.album || '',
        source: 'netease',
        sourceName: '网易云',
        isRemote: true,
        audioUrl: '',
        coverUrl: '',
        quality: '320K · 网易云',
        duration: 0,
        note: [x.album ? `专辑：${x.album}` : '', '来源：网易云音乐 (GD Studio)'].filter(Boolean).join(' · '),
        meta: { urlId: x.url_id || x.id, picId: x.pic_id || '', lyricId: x.lyric_id || x.id }
      };
    });
  }

  async function resolveNetease(track) {
    const base = state.sources.netease.endpoint;
    const id = track.meta?.urlId || track.id.split(':')[1];
    for (const br of ['320', '192', '128']) {
      try {
        const p = new URLSearchParams({ types: 'url', source: 'netease', id: String(id), br });
        const d = await fetchJSON(`${base}?${p}`, 9000);
        if (d && d.url) {
          track.audioUrl = toHttps(d.url);
          track.quality = (d.br ? `${d.br}K` : `${br}K`) + ' · 网易云';
          break;
        }
      } catch (_) {}
    }
    if (!track.coverUrl && track.meta?.picId) {
      try {
        const p = new URLSearchParams({ types: 'pic', source: 'netease', id: String(track.meta.picId), size: '500' });
        const pic = await fetchJSON(`${base}?${p}`, 6000);
        if (pic && pic.url) track.coverUrl = toHttps(pic.url);
      } catch (_) {}
    }
    registerRemote(track);
    return track.audioUrl;
  }

  async function searchQQ(q, limit = 10) {
    const base = state.sources.qq.endpoint;
    const payload = await fetchJSON(`${base}?${new URLSearchParams({ word: q, num: String(limit) })}`, 10000);
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    return rows.slice(0, limit).map(x => ({
      id: `qq:${x.mid || x.id}`,
      title: x.song || x.title || '未知曲目',
      artist: x.singer || '未知歌手',
      subtitle: x.album || '',
      source: 'qq',
      sourceName: 'QQ 音乐',
      isRemote: true,
      audioUrl: '',
      coverUrl: toHttps(x.cover || ''),
      quality: x.quality || 'QQ 音乐',
      duration: parseDuration(x.interval),
      note: [x.album ? `专辑：${x.album}` : '', '来源：QQ 音乐 (vkeys)'].filter(Boolean).join(' · '),
      meta: { mid: x.mid || '', songId: x.id || '' }
    }));
  }

  async function resolveQQ(track) {
    const base = state.sources.qq.endpoint;
    const mid = track.meta?.mid || track.id.split(':')[1];
    const d = await fetchJSON(`${base}?${new URLSearchParams({ mid })}`, 10000);
    const info = d?.data;
    if (info && info.url) {
      track.audioUrl = toHttps(info.url);
      if (info.cover) track.coverUrl = toHttps(info.cover);
      if (info.quality) track.quality = info.quality;
      if (info.interval) track.duration = parseDuration(info.interval);
    }
    registerRemote(track);
    return track.audioUrl;
  }

  async function searchKuwo(q, limit = 10) {
    const base = state.sources.kuwo.endpoint;
    const payload = await fetchJSON(`${base}?${new URLSearchParams({ msg: q, page: '1', limit: String(limit) })}`, 10000);
    const bag = payload?.data;
    const rows = Array.isArray(bag) ? bag : (Array.isArray(bag?.items) ? bag.items : []);
    return rows.slice(0, limit).map((x, idx) => ({
      id: `kuwo:${x.rid || idx + 1}`,
      title: x.song || x.name || '未知曲目',
      artist: x.singer || '未知歌手',
      subtitle: x.album || '',
      source: 'kuwo',
      sourceName: '酷我',
      isRemote: true,
      audioUrl: '',
      coverUrl: toHttps(x.picture || x.pic || ''),
      quality: '酷我完整曲库',
      duration: parseDuration(x.time || x.duration),
      note: [x.album ? `专辑：${x.album}` : '', '来源：酷我音乐 (oiapi)'].filter(Boolean).join(' · '),
      meta: { query: q, rank: idx + 1, rid: x.rid || '' }
    }));
  }

  async function resolveKuwo(track) {
    const base = state.sources.kuwo.endpoint;
    const q = track.meta?.query || track.title;
    const n = track.meta?.rank || 1;
    const d0 = await fetchJSON(`${base}?${new URLSearchParams({ msg: q, n: String(n), br: '1' })}`, 10000);
    const d = (d0 && d0.data && !Array.isArray(d0.data)) ? d0.data : d0;
    const rawUrl = d?.url || d?.play_url || '';
    if (rawUrl) {
      track.audioUrl = toHttps(rawUrl);
      if (d?.picture || d?.pic) track.coverUrl = toHttps(d.picture || d.pic);
      if (d?.format) track.quality = `${String(d.format).toUpperCase()} · 酷我`;
    }
    registerRemote(track);
    return track.audioUrl;
  }

  async function searchJoox(q, limit = 10) {
    const cfg = state.sources.joox;
    try {
      const p = new URLSearchParams({ msg: q, token: cfg.token || DEFAULT_SOURCES.joox.token, br: '4' });
      const payload = await fetchJSON(`${cfg.endpoint}?${p}`, 9000);
      const rows = (payload?.code === 200 && Array.isArray(payload?.data?.songs)) ? payload.data.songs : [];
      if (rows.length) {
        return rows.slice(0, limit).map((x, idx) => ({
          id: `joox:${x.songmid || x['歌曲ID'] || idx + 1}`,
          title: x['歌曲名称'] || x.title || '未知曲目',
          artist: x['歌手'] || x.singer || '未知歌手',
          subtitle: x['专辑'] || '',
          source: 'joox',
          sourceName: 'JOOX',
          isRemote: true,
          audioUrl: '',
          coverUrl: toHttps(x['专辑图片'] || x['封面'] || ''),
          quality: 'HI-RES · JOOX',
          duration: parseDuration(x['时长'] || x.duration),
          note: [x['专辑'] ? `专辑：${x['专辑']}` : '', '来源：JOOX (apicx)'].filter(Boolean).join(' · '),
          meta: { provider: 'apicx', query: q, rank: idx + 1 }
        }));
      }
    } catch (_) {}

    // Fallback to GD Studio JOOX
    const fb = cfg.fallbackEndpoint || DEFAULT_SOURCES.joox.fallbackEndpoint;
    const p = new URLSearchParams({ types: 'search', source: 'joox', name: q, count: String(limit), pages: '1' });
    const rows = await fetchJSON(`${fb}?${p}`, 9000);
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, limit).map(x => ({
      id: `joox:gd:${x.id}`,
      title: x.name || '未知曲目',
      artist: Array.isArray(x.artist) ? x.artist.join(' / ') : (x.artist || '未知歌手'),
      subtitle: x.album || '',
      source: 'joox',
      sourceName: 'JOOX',
      isRemote: true,
      audioUrl: '',
      coverUrl: '',
      quality: '320K · JOOX',
      duration: 0,
      note: [x.album ? `专辑：${x.album}` : '', '来源：JOOX (GD Studio)'].filter(Boolean).join(' · '),
      meta: { provider: 'gdstudio', urlId: x.url_id || x.id, picId: x.pic_id || '', lyricId: x.lyric_id || x.id }
    }));
  }

  async function resolveJoox(track) {
    const cfg = state.sources.joox;
    if (track.meta?.provider === 'apicx') {
      const p = new URLSearchParams({
        msg: track.meta.query || track.title,
        n: String(track.meta.rank || 1),
        token: cfg.token || DEFAULT_SOURCES.joox.token,
        br: '4'
      });
      const d0 = await fetchJSON(`${cfg.endpoint}?${p}`, 10000);
      const d = d0?.data || {};
      const links = d['播放链接'] || {};
      const picked = JOOX_QUALITY_PRIORITY.find(k => links[k]);
      const url = picked ? links[picked] : (d.url || d.play_url || '');
      if (url) {
        track.audioUrl = toHttps(url);
        if (picked) track.quality = `${picked} · JOOX`;
        if (d['专辑图片'] || d['封面']) track.coverUrl = toHttps(d['专辑图片'] || d['封面']);
        if (d['歌词内容']) {
          track.lyrics = parseLrc(d['歌词内容']);
          track.lyricsState = track.lyrics.length ? 'synced' : '';
        }
      }
    } else {
      const fb = cfg.fallbackEndpoint || DEFAULT_SOURCES.joox.fallbackEndpoint;
      const p = new URLSearchParams({ types: 'url', source: 'joox', id: String(track.meta?.urlId || ''), br: '320' });
      const d = await fetchJSON(`${fb}?${p}`, 9000);
      if (d && d.url) track.audioUrl = toHttps(d.url);
    }
    registerRemote(track);
    return track.audioUrl;
  }

  async function searchApple(q, limit = 10) {
    const base = state.sources.apple.endpoint;
    const p = new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: String(limit), country: 'hk' });
    const payload = await fetchJSON(`${base}?${p}`, 9000);
    const rows = Array.isArray(payload?.results) ? payload.results : [];
    return rows.filter(x => x.previewUrl).map(x => ({
      id: `apple:${x.trackId}`,
      title: x.trackName || '未知曲目',
      artist: x.artistName || '未知歌手',
      subtitle: x.collectionName || '',
      source: 'apple',
      sourceName: 'Apple 试听',
      isRemote: true,
      audioUrl: toHttps(x.previewUrl),
      coverUrl: toHttps((x.artworkUrl100 || '').replace('100x100', '600x600')),
      quality: 'AAC 256K · 官方试听',
      duration: Math.round((x.trackTimeMillis || 30000) / 1000),
      note: [x.collectionName ? `专辑：${x.collectionName}` : '', '来源：Apple Music / iTunes 官方试听'].filter(Boolean).join(' · '),
      meta: {}
    }));
  }

  const SEARCHERS = {
    netease: searchNetease,
    qq: searchQQ,
    kuwo: searchKuwo,
    joox: searchJoox,
    apple: searchApple
  };

  const RESOLVERS = {
    netease: resolveNetease,
    qq: resolveQQ,
    kuwo: resolveKuwo,
    joox: resolveJoox
  };

  // Background cover hydration for GD Studio Netease/Joox results
  function hydrateCoversAsync(tracks) {
    const needPic = tracks.filter(t => !t.coverUrl && t.meta?.picId && (t.source === 'netease' || t.meta?.provider === 'gdstudio')).slice(0, 8);
    needPic.forEach(async t => {
      try {
        const base = state.sources.netease.endpoint;
        const p = new URLSearchParams({ types: 'pic', source: t.source, id: String(t.meta.picId), size: '300' });
        const d = await fetchJSON(`${base}?${p}`, 6000);
        if (d && d.url) {
          t.coverUrl = toHttps(d.url);
          registerRemote(t);
          const rowImg = document.querySelector(`[data-play-track="${CSS.escape(t.id)}"] .track-cover img`);
          if (rowImg) rowImg.src = t.coverUrl;
        }
      } catch (_) {}
    });
  }

  // =========================================================================
  // 6. DUAL-CHANNEL AUDIO ENGINE (WebAudio EQ + Spectrum + Plain Fallback)
  // =========================================================================
  let audioCtx = null, masterGain = null, analyser = null, bassFilter = null, trebleFilter = null;
  let waAudio = null, waSource = null, plainAudio = null, activeAudio = null, activeSrc = '';
  let vizRaf = null;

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
    if (bassFilter && trebleFilter && audioCtx) {
      const map = { flat: [0, 0], vinyl: [3.5, -2.5], jazz: [2.0, 2.5], midnight: [6.0, -1.5] };
      const [b, t] = map[preset] || [0, 0];
      bassFilter.gain.setTargetAtTime(b, audioCtx.currentTime, 0.08);
      trebleFilter.gain.setTargetAtTime(t, audioCtx.currentTime, 0.08);
    }
    persistState();
  }

  function bindAudioEvents(el) {
    el.addEventListener('ended', () => { if (el === activeAudio) handleTrackEnd(); });
    el.addEventListener('timeupdate', () => {
      if (el !== activeAudio) return;
      state.currentTime = el.currentTime || 0;
      if (el.duration && isFinite(el.duration)) {
        state.duration = el.duration;
        const cur = getTrackById(state.currentTrackId);
        if (cur) cur.duration = Math.floor(el.duration);
      }
      updateProgressUI();
    });
    el.addEventListener('loadedmetadata', () => {
      if (el !== activeAudio) return;
      if (el.duration && isFinite(el.duration)) {
        state.duration = el.duration;
        const cur = getTrackById(state.currentTrackId);
        if (cur) cur.duration = Math.floor(el.duration);
        updateProgressUI();
      }
    });
    el.addEventListener('error', () => {
      if (el !== activeAudio) return;
      state.isPlaying = false;
      renderTransportUI();
      showToast('当前音源流加载受限，可尝试切换其他平台音源');
    });
  }

  function ensureWaAudio() {
    if (!waAudio) {
      waAudio = new Audio();
      waAudio.crossOrigin = 'anonymous';
      waAudio.preload = 'auto';
      bindAudioEvents(waAudio);
      try {
        waSource = audioCtx.createMediaElementSource(waAudio);
        waSource.connect(bassFilter);
      } catch (_) {}
    }
    return waAudio;
  }

  function ensurePlainAudio() {
    if (!plainAudio) {
      plainAudio = new Audio();
      plainAudio.preload = 'auto';
      bindAudioEvents(plainAudio);
    }
    return plainAudio;
  }

  function stopAllAudio() {
    [waAudio, plainAudio].forEach(el => {
      if (!el) return;
      try { el.pause(); } catch (_) {}
    });
    activeAudio = null;
    activeSrc = '';
  }

  function applyVolume() {
    const v = state.muted ? 0 : state.volume;
    if (state.useWebAudio) {
      if (masterGain && audioCtx) masterGain.gain.setTargetAtTime(v, audioCtx.currentTime, 0.04);
      if (activeAudio) activeAudio.volume = 1;
    } else if (activeAudio) {
      activeAudio.volume = v;
    }
  }

  async function startAudioForTrack(track, resetTime = true) {
    const token = ++state.playToken;
    ensureAudioCtx();
    stopAllAudio();

    if (resetTime) {
      state.currentTime = 0;
      state.duration = track.duration || 0;
    }

    // Resolve fresh stream URL if remote & resolver exists
    if (track.isRemote && RESOLVERS[track.source] && (!track.audioUrl || resetTime)) {
      showToast(`正在解析 ${track.sourceName} 音频流…`);
      try {
        await RESOLVERS[track.source](track);
      } catch (_) {}
      if (token !== state.playToken) return;
    }

    if (!track.audioUrl) {
      state.isPlaying = false;
      renderTransportUI();
      showToast(`${track.sourceName || '该曲目'} 暂未获取到播放直链，请试试其他音源`);
      return;
    }

    const sameOrigin = track.isLocal || track.isOriginal || !/^https?:/i.test(track.audioUrl);
    state.useWebAudio = sameOrigin;
    const el = sameOrigin ? ensureWaAudio() : ensurePlainAudio();
    activeAudio = el;
    activeSrc = track.audioUrl;

    if (el.src !== track.audioUrl) {
      el.src = track.audioUrl;
      try { el.load(); } catch (_) {}
    }
    if (resetTime) {
      try { el.currentTime = 0; } catch (_) {}
    }
    applyVolume();
    el.play().then(() => {
      updateMediaSession(track);
    }).catch(() => {
      showToast('浏览器拦截了自动播放，请再点一次播放按钮');
    });

    renderTransportUI();
    startSpectrumLoop();
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist || 'NOIR LUXE',
        album: track.subtitle || track.sourceName || 'NOIR LUXE',
        artwork: track.coverUrl ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }] : []
      });
      navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext());
    } catch (_) {}
  }

  function startSpectrumLoop() {
    if (vizRaf) cancelAnimationFrame(vizRaf);
    const canvas = $('spectrum-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const buffer = analyser ? new Uint8Array(analyser.frequencyBinCount) : new Uint8Array(32);

    function draw(ts) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const bars = 26;
      const gap = 4;
      const w = (canvas.width - 24 - gap * (bars - 1)) / bars;
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '79, 140, 255';

      if (analyser && state.isPlaying && state.useWebAudio) {
        analyser.getByteFrequencyData(buffer);
      }

      for (let i = 0; i < bars; i++) {
        let val = 0.08;
        if (state.isPlaying) {
          if (state.useWebAudio && analyser) {
            val = (buffer[i] || 0) / 255;
          } else {
            // Smooth ambient wave for non-CORS external audio streams
            const phase = (ts || 0) * 0.0045 + i * 0.42;
            val = 0.22 + 0.34 * Math.abs(Math.sin(phase)) + 0.16 * Math.abs(Math.cos(phase * 1.7));
          }
        }
        const h = Math.max(3, val * (canvas.height - 8));
        const x = 12 + i * (w + gap);
        const y = canvas.height - h;
        const grad = ctx.createLinearGradient(0, y, 0, canvas.height);
        grad.addColorStop(0, `rgba(255, 255, 255, 0.92)`);
        grad.addColorStop(0.55, `rgba(${rgb}, 0.78)`);
        grad.addColorStop(1, `rgba(${rgb}, 0.18)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 3);
        ctx.fill();
      }
      if (state.isPlaying) vizRaf = requestAnimationFrame(draw);
    }
    vizRaf = requestAnimationFrame(draw);
  }

  // =========================================================================
  // 7. LYRICS ENGINE (Platform Native LRC -> LRCLIB Fallback)
  // =========================================================================
  async function fetchLyricsForTrack(track) {
    if (!track) return;
    if (track.lyrics && track.lyrics.length) {
      if (state.currentTrackId === track.id) renderLyricsBox(track, true);
      return;
    }
    if (track.isLocal) {
      track.lyricsState = 'none';
      if (state.currentTrackId === track.id) renderLyricsBox(track, true);
      return;
    }

    const token = ++state.lyricsToken;
    track.lyricsState = 'loading';
    if (state.currentTrackId === track.id) renderLyricsBox(track, true);

    let rawLrc = '';
    try {
      if (track.source === 'netease' && track.meta?.lyricId) {
        const p = new URLSearchParams({ types: 'lyric', source: 'netease', id: String(track.meta.lyricId) });
        const d = await fetchJSON(`${state.sources.netease.endpoint}?${p}`, 7000);
        rawLrc = d?.lyric || '';
      } else if (track.source === 'qq' && track.meta?.mid) {
        const d = await fetchJSON(`${state.sources.qq.endpoint}/lyric?${new URLSearchParams({ mid: track.meta.mid })}`, 7000);
        rawLrc = d?.data?.lrc || '';
      }
      if (!rawLrc) {
        const p = new URLSearchParams({ track_name: track.title, artist_name: track.artist || '' });
        const list = await fetchJSON(`https://lrclib.net/api/search?${p}`, 8000);
        const hit = Array.isArray(list) ? (list.find(x => x?.syncedLyrics) || list[0]) : null;
        rawLrc = hit?.syncedLyrics || hit?.plainLyrics || '';
      }
    } catch (_) {}

    if (token !== state.lyricsToken) return;
    const parsed = parseLrc(rawLrc);
    if (parsed.length) {
      track.lyrics = parsed;
      track.lyricsState = 'synced';
    } else {
      track.lyricsState = 'none';
    }
    if (state.currentTrackId === track.id) renderLyricsBox(track, true);
  }

  function renderLyricsBox(track, force) {
    const box = $('lyrics-scroll-box');
    const badge = $('lyrics-type-badge');
    if (!box || !track) return;

    if (track.lyricsState === 'loading') {
      badge.textContent = '歌词 · 查找中';
      box.dataset.key = '';
      box.innerHTML = '<div style="color:var(--muted);font-size:13px">正在获取同步歌词…</div>';
      return;
    }

    const lines = (track.lyrics && track.lyrics.length) ? track.lyrics : [
      { t: 0, text: `「${track.title}」` },
      { t: 10, text: track.isLocal ? '本地音频文件，暂不同步外部歌词。' : '暂未匹配到同步歌词，祝你聆听愉快。' }
    ];
    badge.textContent = track.isOriginal ? '氛围诗笺' : (track.lyrics && track.lyrics.length ? '同步 LRC · 点击跳转' : '纯享模式');

    const key = `${track.id}|${lines.length}|${track.lyricsState || ''}`;
    if (force || box.dataset.key !== key) {
      box.dataset.key = key;
      box.dataset.active = '-1';
      box.innerHTML = lines.map((l, i) => `<div class="lyric-line" data-lyric-idx="${i}" data-lyric-t="${l.t}">${escapeHtml(l.text)}</div>`).join('');
    }

    let activeIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      if (state.currentTime >= lines[i].t) activeIdx = i;
    }
    if (box.dataset.active === String(activeIdx)) return;
    box.dataset.active = String(activeIdx);
    box.querySelectorAll('.lyric-line').forEach((el, i) => el.classList.toggle('active', i === activeIdx));
    const activeEl = box.querySelector(`[data-lyric-idx="${activeIdx}"]`);
    if (activeEl) {
      const targetTop = activeEl.offsetTop - box.clientHeight / 2 + activeEl.clientHeight / 2;
      box.scrollTo({ top: Math.max(0, targetTop), behavior: 'smooth' });
    }
  }

  // =========================================================================
  // 8. PLAYBACK CONTROLS
  // =========================================================================
  function playTrack(trackId, opts = {}) {
    const track = getTrackById(trackId);
    if (!track) return;
    if (!state.queue.includes(trackId)) state.queue.push(trackId);
    state.currentTrackId = trackId;
    state.isPlaying = true;
    const now = new Date();
    const tStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    state.history = [{ id: trackId, playedAt: tStr }, ...state.history.filter(h => h.id !== trackId)].slice(0, 40);
    if (track.isRemote) registerRemote(track);
    persistState();

    fetchLyricsForTrack(track);
    startAudioForTrack(track, true);
    if (opts.openPlayer) openPlayerOverlay('cover');
    renderAll();
  }

  function togglePlayPause() {
    if (!state.currentTrackId) {
      playTrack(ORIGINALS[0].id);
      return;
    }
    const track = getTrackById(state.currentTrackId);
    if (!track) return;
    if (state.isPlaying) {
      state.isPlaying = false;
      if (activeAudio) { try { activeAudio.pause(); } catch (_) {} }
    } else {
      state.isPlaying = true;
      if (activeAudio && activeSrc === track.audioUrl) {
        applyVolume();
        activeAudio.play().catch(() => startAudioForTrack(track, false));
        startSpectrumLoop();
      } else {
        startAudioForTrack(track, false);
      }
    }
    renderTransportUI();
  }

  function handleTrackEnd() {
    if (state.playMode === 'single') playTrack(state.currentTrackId);
    else playNext();
  }

  function playNext() {
    if (!state.queue.length) return;
    if (state.playMode === 'shuffle' && state.queue.length > 1) {
      const others = state.queue.filter(id => id !== state.currentTrackId);
      playTrack(others[Math.floor(Math.random() * others.length)]);
      return;
    }
    const idx = state.queue.indexOf(state.currentTrackId);
    playTrack(state.queue[(idx + 1) % state.queue.length]);
  }

  function playPrev() {
    if (!state.queue.length) return;
    if (state.currentTime > 4) { seekTo(0); return; }
    const idx = state.queue.indexOf(state.currentTrackId);
    playTrack(state.queue[(idx - 1 + state.queue.length) % state.queue.length]);
  }

  function seekTo(sec) {
    const track = getTrackById(state.currentTrackId);
    if (!track) return;
    const total = state.duration || track.duration || 0;
    const clamped = Math.max(0, Math.min(total, sec));
    state.currentTime = clamped;
    if (activeAudio) { try { activeAudio.currentTime = clamped; } catch (_) {} }
    updateProgressUI();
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
    persistState();
    renderTransportUI();
    showToast(`播放模式：${labels[state.playMode]}`);
  }

  function toggleFavorite(trackId) {
    if (!trackId) return;
    const idx = state.favorites.indexOf(trackId);
    if (idx >= 0) {
      state.favorites.splice(idx, 1);
      showToast('已取消收藏');
    } else {
      state.favorites.unshift(trackId);
      showToast('已加入我的收藏');
    }
    persistState();
    renderAll();
  }

  // =========================================================================
  // 9. SEARCH ORCHESTRATION
  // =========================================================================
  async function runSearch() {
    const q = state.searchQuery.trim();
    const pf = state.searchPlatform;
    $('clear-search-btn').classList.toggle('hidden', !q);

    if (!q) {
      state.searchResults = [];
      state.searchMeta = [];
      state.searchLoading = false;
      renderSearch();
      return;
    }

    if (pf === 'noir' || pf === 'local') {
      const pool = pf === 'noir' ? ORIGINALS : state.localTracks;
      const lq = q.toLowerCase();
      state.searchResults = pool.filter(t => `${t.title} ${t.artist} ${t.subtitle || ''}`.toLowerCase().includes(lq));
      state.searchMeta = [{ source: pf, count: state.searchResults.length, error: false }];
      state.searchLoading = false;
      renderSearch();
      return;
    }

    const enabledSources = Object.values(state.sources).filter(s => s.enabled).map(s => s.id);
    const targets = pf === 'all' ? enabledSources : (SEARCHERS[pf] ? [pf] : []);
    if (!targets.length) {
      showToast('请先在「音乐源管理」中至少启用一个音乐源');
      return;
    }

    const cacheKey = `${targets.join(',')}|${q}`;
    if (state.apiCache[cacheKey]) {
      state.searchResults = state.apiCache[cacheKey].tracks;
      state.searchMeta = state.apiCache[cacheKey].meta;
      state.searchLoading = false;
      renderSearch();
      return;
    }

    state.searchLoading = true;
    state.searchResults = [];
    state.searchMeta = [];
    renderSearch();

    const settled = await Promise.all(targets.map(async src => {
      try {
        const list = await SEARCHERS[src](q, pf === 'all' ? 6 : 12);
        return { source: src, tracks: list, error: false };
      } catch (_) {
        return { source: src, tracks: [], error: true };
      }
    }));

    if (state.searchQuery.trim() !== q) return;

    // Interleave results across sources so users see variety immediately
    const interleaved = [];
    const maxLen = Math.max(0, ...settled.map(s => s.tracks.length));
    for (let i = 0; i < maxLen; i++) {
      settled.forEach(s => { if (s.tracks[i]) interleaved.push(s.tracks[i]); });
    }
    interleaved.forEach(registerRemote);

    const meta = settled.map(s => ({ source: s.source, count: s.tracks.length, error: s.error }));
    state.apiCache[cacheKey] = { tracks: interleaved, meta };
    state.searchResults = interleaved;
    state.searchMeta = meta;
    state.searchLoading = false;
    persistState();
    renderSearch();
    hydrateCoversAsync(interleaved);
  }

  // =========================================================================
  // 10. LOCAL AUDIO INDEXEDDB
  // =========================================================================
  function initLocalDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('noir-luxe-audio-v4', 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('files')) {
          req.result.createObjectStore('files', { keyPath: 'id' });
        }
      };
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
        artist: '本地音频',
        subtitle: r.fileName || 'Local Hi-Fi',
        source: 'local',
        sourceName: '本地音乐',
        isLocal: true,
        audioUrl: URL.createObjectURL(r.blob),
        coverUrl: '',
        quality: 'LOCAL LOSSLESS',
        duration: r.duration || 0,
        note: `本地导入文件：${r.fileName || r.title}`
      }));
      renderAll();
    } catch (_) {}
  }

  // =========================================================================
  // 11. RENDERING
  // =========================================================================
  function trackRowHTML(track, opts = {}) {
    const isCurrent = state.currentTrackId === track.id;
    const isFav = state.favorites.includes(track.id);
    return `
      <div class="track-row${isCurrent ? ' playing' : ''}" data-play-track="${escapeHtml(track.id)}">
        <div class="track-cover">${coverImgHtml(track)}</div>
        <div class="track-meta">
          <b>${escapeHtml(track.title)}</b>
          <small>${escapeHtml(track.artist)}${track.subtitle ? ' · ' + escapeHtml(track.subtitle) : ''}</small>
        </div>
        <div class="track-tags">
          <span class="tag-pill${isCurrent ? ' tag-pill--accent' : ''}">${escapeHtml(track.sourceName || 'NOIR')}</span>
        </div>
        <span class="track-dur">${track.duration ? fmtTime(track.duration) : '--:--'}</span>
        <div class="track-actions">
          <button type="button" class="icon-btn${isFav ? ' active-heart' : ''}" data-fav-track="${escapeHtml(track.id)}" title="收藏">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="${isFav ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="2"><path d="M12 20.5s-7.5-4.8-9.5-9.2C.9 7.8 3.2 4.5 6.8 4.5c2.1 0 3.7 1.1 5.2 2.8 1.5-1.7 3.1-2.8 5.2-2.8 3.6 0 5.9 3.3 4.3 6.8-2 4.4-9.5 9.2-9.5 9.2Z"/></svg>
          </button>
          <button type="button" class="icon-btn" data-add-pl="${escapeHtml(track.id)}" title="加入歌单">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 5v14M5 12h14"/></svg>
          </button>
          ${opts.removableQueue ? `<button type="button" class="icon-btn" data-remove-queue="${escapeHtml(track.id)}" title="移出队列"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg></button>` : ''}
        </div>
      </div>`;
  }

  function renderOriginals() {
    $('originals-grid').innerHTML = ORIGINALS.map(t => `
      <button type="button" class="original-card glass-card" data-play-card="${escapeHtml(t.id)}">
        <div class="original-card__art">
          ${coverImgHtml(t)}
          <span class="original-card__play">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="margin-left:2px"><path d="M8 5.14v14l11-7-11-7Z"/></svg>
          </span>
        </div>
        <div class="original-card__title">${escapeHtml(t.title)}</div>
        <div class="original-card__sub">${escapeHtml(t.subtitle)} · ${fmtTime(t.duration)}</div>
      </button>
    `).join('');
  }

  function renderHomeHistory() {
    const el = $('home-history-list');
    const list = state.history.map(h => getTrackById(h.id)).filter(Boolean).slice(0, 5);
    el.innerHTML = list.length
      ? list.map(t => trackRowHTML(t)).join('')
      : '<div class="empty-box">还没有播放记录，点击上方 NOIR 精选或搜索任意歌曲开始聆听。</div>';
  }

  function renderSearch() {
    document.querySelectorAll('#platform-filters .chip').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.platform === state.searchPlatform);
    });

    const status = $('search-status');
    const box = $('search-results');

    if (state.searchLoading) {
      status.textContent = '正在并行检索多平台曲库…';
      box.innerHTML = '<div class="empty-box"><div class="spinner"></div><div>正在连接在线音乐源，请稍候…</div></div>';
      return;
    }

    if (!state.searchQuery.trim()) {
      status.textContent = '输入关键词开始搜索多平台曲库';
      box.innerHTML = '<div class="empty-box">支持同时检索 网易云 · QQ 音乐 · 酷我 · JOOX · Apple Music，可点击右上角热门歌手快速体验。</div>';
      return;
    }

    const nameMap = { netease: '网易云', qq: 'QQ 音乐', kuwo: '酷我', joox: 'JOOX', apple: 'Apple', noir: 'NOIR 精选', local: '本地音乐' };
    status.textContent = state.searchMeta.length
      ? state.searchMeta.map(m => `${nameMap[m.source] || m.source}：${m.error ? '连接超时' : m.count + ' 首'}`).join('  ·  ')
      : `共 ${state.searchResults.length} 首结果`;

    box.innerHTML = state.searchResults.length
      ? state.searchResults.map(t => trackRowHTML(t)).join('')
      : `<div class="empty-box">未检索到匹配曲目，可尝试切换音乐源或更换关键词。<button type="button" class="btn btn-sm" data-empty-action="retry-search">重试搜索</button></div>`;
  }

  function renderLibrary() {
    $('badge-favorites').textContent = state.favorites.length;
    $('badge-playlists').textContent = state.playlists.length;
    $('badge-history').textContent = state.history.length;
    $('badge-local').textContent = state.localTracks.length;
    $('badge-sources').textContent = Object.values(state.sources).filter(s => s.enabled).length;

    document.querySelectorAll('.seg-tab[data-lib-tab]').forEach(b => {
      b.classList.toggle('active', b.dataset.libTab === state.libTab);
    });
    ['favorites', 'playlists', 'history', 'local'].forEach(k => {
      $(`lib-panel-${k}`).classList.toggle('hidden', state.libTab !== k);
    });

    const favTracks = state.favorites.map(getTrackById).filter(Boolean);
    $('lib-panel-favorites').innerHTML = favTracks.length
      ? favTracks.map(t => trackRowHTML(t)).join('')
      : '<div class="empty-box">暂无收藏曲目，点击任意歌曲右侧的爱心即可收藏。</div>';

    const histTracks = state.history.map(h => getTrackById(h.id)).filter(Boolean);
    $('history-container').innerHTML = histTracks.length
      ? histTracks.map(t => trackRowHTML(t)).join('')
      : '<div class="empty-box">暂无最近播放记录。</div>';

    $('local-tracks-list').innerHTML = state.localTracks.length
      ? state.localTracks.map(t => trackRowHTML(t)).join('')
      : '<div class="empty-box">还没有导入本地音频文件。</div>';

    $('playlists-container').innerHTML = state.playlists.length
      ? state.playlists.map(pl => `
          <div class="playlist-card glass-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
              <div>
                <div style="font-size:16px;font-weight:750">${escapeHtml(pl.name)}</div>
                <div style="font-size:12px;color:var(--muted);margin-top:3px">${pl.tracks.length} 首曲目</div>
              </div>
              <button type="button" class="icon-btn" style="width:32px;height:32px" data-del-pl="${escapeHtml(pl.id)}" title="删除歌单">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="btn btn-primary btn-sm" data-play-pl="${escapeHtml(pl.id)}" ${pl.tracks.length ? '' : 'disabled'}>▶ 播放歌单</button>
            </div>
          </div>
        `).join('')
      : '<div class="empty-box" style="grid-column:1/-1">还没有自建歌单，在上方输入名称创建一个吧。</div>';
  }

  function renderSourcesConfig() {
    const grid = $('sources-config-grid');
    grid.innerHTML = Object.values(state.sources).map(src => {
      const h = state.sourceHealth[src.id];
      const pillClass = h ? (h.ok ? 'status-pill ok' : 'status-pill err') : 'status-pill';
      const pillText = h ? (h.ok ? `正常 · ${h.ms}ms` : '连接失败') : '待检测';
      return `
        <div class="source-config-card glass-panel">
          <div class="source-config-head" style="position:relative;z-index:1">
            <div class="source-card__left">
              <div class="source-badge-ic ${src.badgeClass}">${src.badge}</div>
              <div>
                <b style="display:block;font-size:14.5px">${escapeHtml(src.name)}</b>
                <small style="color:var(--muted);font-size:11.5px">${escapeHtml(src.desc)}</small>
              </div>
            </div>
            <button type="button" class="switch${src.enabled ? ' on' : ''}" data-toggle-source="${src.id}" aria-label="开关 ${src.name}"></button>
          </div>
          <div style="position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:8px">
            <span class="${pillClass}">${pillText}</span>
            <button type="button" class="btn btn-sm" data-test-source="${src.id}">测速</button>
          </div>
          <input type="url" class="input-glass" data-source-endpoint="${src.id}" value="${escapeHtml(src.endpoint)}" aria-label="${src.name} 接口地址" style="position:relative;z-index:1" />
        </div>`;
    }).join('');
  }

  async function testSource(id) {
    const t0 = performance.now();
    try {
      const list = await SEARCHERS[id]('周杰伦', 2);
      state.sourceHealth[id] = { ok: list.length > 0, ms: Math.round(performance.now() - t0) };
    } catch (_) {
      state.sourceHealth[id] = { ok: false, ms: Math.round(performance.now() - t0) };
    }
    renderSourcesConfig();
  }

  function renderQueueLists() {
    const tracks = state.queue.map(getTrackById).filter(Boolean);
    $('queue-count-dot').textContent = tracks.length;
    $('pv-queue-count').textContent = `${tracks.length} 首`;
    const html = tracks.length
      ? tracks.map(t => trackRowHTML(t, { removableQueue: true })).join('')
      : '<div class="empty-box">播放队列为空</div>';
    $('drawer-queue-list').innerHTML = html;
    $('pv-queue-list').innerHTML = html;
  }

  function renderTransportUI() {
    const track = getTrackById(state.currentTrackId);
    const playSvg = state.isPlaying
      ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
      : '<path d="M8 5.14v14l11-7-11-7Z"/>';

    $('dock-play-icon').innerHTML = playSvg;
    $('main-play-icon').innerHTML = playSvg;
    $('dock-play-icon').style.marginLeft = state.isPlaying ? '0' : '2px';
    $('main-play-icon').style.marginLeft = state.isPlaying ? '0' : '2px';

    $('hero-vinyl').classList.toggle('paused', !state.isPlaying);
    $('dock-cover').classList.toggle('paused', !state.isPlaying);
    $('dock-eq-indicator').classList.toggle('hidden', !track);
    $('dock-eq-indicator').classList.toggle('paused', !state.isPlaying);

    const modeIcons = {
      list: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
      single: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><text x="12" y="15" text-anchor="middle" font-size="8" fill="currentColor" stroke="none" font-weight="700">1</text>',
      shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'
    };
    $('mode-icon').innerHTML = modeIcons[state.playMode] || modeIcons.list;

    if (!track) return;

    $('dock-title').textContent = track.title;
    $('dock-artist').textContent = `${track.artist} · ${track.sourceName || 'NOIR'}`;
    $('dock-cover').innerHTML = coverImgHtml(track);
    $('hero-vinyl-center').innerHTML = track.coverUrl ? coverImgHtml(track) : '<span>NOIR</span>';
    $('hero-now-label').textContent = `${state.isPlaying ? '正在播放' : '已暂停'}：${track.title} — ${track.artist}`;

    $('player-title').textContent = track.title;
    $('player-artist').textContent = track.artist;
    $('player-note').textContent = track.note || 'NOIR LUXE Liquid Glass Audio';
    $('player-quality-badge').textContent = track.quality || 'HI-FI STREAM';
    $('player-source-badge').textContent = track.sourceName || 'NOIR 精选';
    $('player-cover').innerHTML = coverImgHtml(track);

    document.documentElement.style.setProperty('--art-bg', track.coverUrl ? `url("${track.coverUrl}")` : 'none');

    const isFav = state.favorites.includes(track.id);
    ['dock-fav', 'player-favorite'].forEach(id => {
      const btn = $(id);
      btn.classList.toggle('active-heart', isFav);
      const svg = btn.querySelector('svg');
      if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
    });
  }

  function updateProgressUI() {
    const dur = state.duration || 1;
    const pct = Math.min(100, Math.max(0, (state.currentTime / dur) * 100));
    $('dock-progress-bar').style.width = `${pct}%`;
    if (document.activeElement !== $('player-seek')) {
      $('player-seek').value = Math.round(pct * 10);
    }
    $('time-current').textContent = fmtTime(state.currentTime);
    $('time-total').textContent = fmtTime(state.duration);
    const track = getTrackById(state.currentTrackId);
    if (track && state.playerOverlayOpen && state.playerSubView === 'lyrics') {
      renderLyricsBox(track, false);
    }
  }

  function updateVolumeUI() {
    const v = state.muted ? 0 : Math.round(state.volume * 100);
    $('volume-slider').value = v;
    $('volume-value').textContent = `${v}%`;
    $('volume-icon').innerHTML = v === 0
      ? '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>'
      : '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/>';
  }

  function applyTheme(theme) {
    state.theme = THEMES.includes(theme) ? theme : 'aurora';
    document.documentElement.setAttribute('data-theme', state.theme);
    document.querySelectorAll('.swatch').forEach(b => b.classList.toggle('active', b.dataset.setTheme === state.theme));
    persistState();
  }

  function switchView(view, libTab) {
    state.view = view;
    if (libTab) state.libTab = libTab;

    ['home', 'search', 'library', 'sources'].forEach(v => {
      $(`view-${v}`).classList.toggle('active', v === view);
    });

    const bcMap = {
      home: ['首页空间', 'Liquid Glass Audio'],
      search: ['聚合搜索', '五大音乐源'],
      library: ['我的音乐', { favorites: '我的收藏', playlists: '自建歌单', history: '最近播放', local: '本地音乐' }[state.libTab]],
      sources: ['音乐源管理', '测速与配置']
    };
    const [a, b] = bcMap[view] || bcMap.home;
    $('breadcrumb').innerHTML = `<b>${a}</b><span class="sep">/</span><span>${b}</span>`;

    document.querySelectorAll('.sidebar .nav-item').forEach(btn => {
      const match = view === 'library'
        ? (btn.dataset.sub && btn.dataset.sub === state.libTab)
        : (btn.dataset.nav === view && !btn.dataset.sub);
      btn.classList.toggle('active', !!match);
    });

    // Mobile Liquid Glass Dock sliding lens
    const dockIdxMap = { home: 0, search: 1, library: 2, sources: 3 };
    const idx = dockIdxMap[view] ?? 0;
    const lens = $('dock-lens');
    if (lens) lens.style.transform = `translateX(${idx * 100}%)`;
    document.querySelectorAll('.dock-item').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.dockNav === view);
    });

    if (view === 'sources') renderSourcesConfig();
    renderAll();
  }

  function openPlayerOverlay(sub = 'cover') {
    if (!state.currentTrackId) { showToast('先选择一首歌曲开始聆听'); return; }
    state.playerOverlayOpen = true;
    setPlayerSubView(sub);
    $('player-screen').classList.remove('hidden-overlay');
    $('player-screen').setAttribute('aria-hidden', 'false');
    renderTransportUI();
  }

  function closePlayerOverlay() {
    state.playerOverlayOpen = false;
    $('player-screen').classList.add('hidden-overlay');
    $('player-screen').setAttribute('aria-hidden', 'true');
  }

  function setPlayerSubView(sub) {
    state.playerSubView = sub;
    ['cover', 'lyrics', 'queue'].forEach(k => $(`pv-${k}`).classList.toggle('hidden', k !== sub));
    document.querySelectorAll('.player-mode-tab').forEach(b => b.classList.toggle('active', b.dataset.playerView === sub));
    if (sub === 'lyrics') {
      const t = getTrackById(state.currentTrackId);
      if (t) renderLyricsBox(t, true);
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
    const box = $('modal-playlist-options');
    box.innerHTML = state.playlists.length
      ? state.playlists.map(pl => {
          const has = pl.tracks.includes(trackId);
          return `<button type="button" class="track-row" style="justify-content:space-between" data-pick-pl="${escapeHtml(pl.id)}">
            <b>${escapeHtml(pl.name)}</b><span class="tag-pill">${has ? '已在歌单' : pl.tracks.length + ' 首'}</span>
          </button>`;
        }).join('')
      : '<div style="font-size:12.5px;color:var(--muted);text-align:center;padding:12px 0">暂无歌单，在下方快速新建一个</div>';
    $('playlist-modal').classList.remove('hidden');
  }

  function renderAll() {
    renderOriginals();
    renderHomeHistory();
    renderSearch();
    renderLibrary();
    renderQueueLists();
    renderTransportUI();
    updateVolumeUI();
  }

  // =========================================================================
  // 12. EVENT BINDINGS
  // =========================================================================
  function bindEvents() {
    $('brand-home-btn').addEventListener('click', () => switchView('home'));
    $('mobile-brand-btn').addEventListener('click', () => switchView('home'));
    $('home-see-history').addEventListener('click', () => switchView('library', 'history'));
    $('home-manage-sources').addEventListener('click', () => switchView('sources'));

    document.querySelectorAll('.sidebar .nav-item[data-nav]').forEach(b => {
      b.addEventListener('click', () => switchView(b.dataset.nav, b.dataset.tab));
    });
    document.querySelectorAll('.dock-item[data-dock-nav]').forEach(b => {
      b.addEventListener('click', () => switchView(b.dataset.dockNav));
    });
    document.querySelectorAll('.seg-tab[data-lib-tab]').forEach(b => {
      b.addEventListener('click', () => switchView('library', b.dataset.libTab));
    });

    // Theme switchers
    document.querySelectorAll('.swatch').forEach(b => {
      b.addEventListener('click', () => {
        applyTheme(b.dataset.setTheme);
        showToast(`氛围光色已切换：${THEME_NAMES[state.theme]}`);
      });
    });
    $('theme-cycle-btn').addEventListener('click', () => {
      const next = THEMES[(THEMES.indexOf(state.theme) + 1) % THEMES.length];
      applyTheme(next);
      showToast(`氛围光色已切换：${THEME_NAMES[next]}`);
    });

    // Quick source cards on Home
    document.querySelectorAll('[data-quick-source]').forEach(b => {
      b.addEventListener('click', () => {
        state.searchPlatform = b.dataset.quickSource;
        switchView('search');
        $('search-input').focus();
        if (state.searchQuery.trim()) runSearch();
      });
    });

    // Hot search chips
    document.querySelectorAll('[data-hot]').forEach(b => {
      b.addEventListener('click', () => {
        state.searchQuery = b.dataset.hot;
        $('search-input').value = b.dataset.hot;
        runSearch();
      });
    });

    // Forms
    $('home-search-form').addEventListener('submit', e => {
      e.preventDefault();
      state.searchQuery = $('home-query').value.trim();
      $('search-input').value = state.searchQuery;
      switchView('search');
      runSearch();
    });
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
    $('platform-filters').addEventListener('click', e => {
      const chip = e.target.closest('.chip[data-platform]');
      if (!chip) return;
      state.searchPlatform = chip.dataset.platform;
      if (state.searchQuery.trim()) runSearch();
      else renderSearch();
    });

    // Originals & Hero vinyl
    $('play-all-originals').addEventListener('click', () => {
      state.queue = ORIGINALS.map(t => t.id);
      playTrack(ORIGINALS[0].id);
      showToast('开始播放全部 NOIR 精选');
    });
    $('hero-vinyl-stage').addEventListener('click', togglePlayPause);

    // Library actions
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
          await new Promise((resolve, reject) => {
            const tx = state.db.transaction('files', 'readwrite');
            tx.objectStore('files').put({ id, title: f.name.replace(/\.[^.]+$/, ''), fileName: f.name, blob: f, duration: 0 });
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
          });
        }
        await loadLocalTracks();
        showToast(`已导入 ${files.length} 首本地音乐`);
      } catch (_) {
        showToast('本地导入失败，请检查浏览器存储权限');
      }
      e.target.value = '';
    });

    // Sources Manager actions
    $('test-all-sources-btn').addEventListener('click', async () => {
      showToast('正在并发检测 5 个音乐源…');
      await Promise.all(Object.keys(state.sources).map(id => testSource(id)));
      showToast('全部音乐源检测完成');
    });
    $('reset-sources-btn').addEventListener('click', () => {
      state.sources = JSON.parse(JSON.stringify(DEFAULT_SOURCES));
      state.apiCache = {};
      state.sourceHealth = {};
      persistState();
      renderSourcesConfig();
      renderLibrary();
      showToast('已恢复默认音乐源配置');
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
      state.sources[id].endpoint = inp.value.trim() || DEFAULT_SOURCES[id].endpoint;
      state.apiCache = {};
      persistState();
      showToast(`${state.sources[id].name} 接口地址已保存`);
    });

    // EQ & Transport
    $('eq-select').value = state.eqPreset;
    $('eq-select').addEventListener('change', e => {
      applyEqPreset(e.target.value);
      showToast(`音效已切换：${e.target.options[e.target.selectedIndex].text}`);
    });
    $('dock-open').addEventListener('click', () => openPlayerOverlay('cover'));
    $('open-player-top').addEventListener('click', () => openPlayerOverlay('cover'));
    $('close-player').addEventListener('click', closePlayerOverlay);
    $('dock-play').addEventListener('click', togglePlayPause);
    $('main-play').addEventListener('click', togglePlayPause);
    $('dock-prev').addEventListener('click', playPrev);
    $('prev-track').addEventListener('click', playPrev);
    $('dock-next').addEventListener('click', playNext);
    $('next-track').addEventListener('click', playNext);
    $('mode-button').addEventListener('click', cyclePlayMode);
    $('dock-fav').addEventListener('click', () => toggleFavorite(state.currentTrackId));
    $('player-favorite').addEventListener('click', () => toggleFavorite(state.currentTrackId));
    $('player-add-playlist').addEventListener('click', () => openPlaylistModal(state.currentTrackId));

    $('player-seek').addEventListener('input', e => seekTo((Number(e.target.value) / 1000) * (state.duration || 0)));
    $('dock-progress-wrap').addEventListener('click', e => {
      if (!state.currentTrackId) return;
      const rect = e.currentTarget.getBoundingClientRect();
      seekTo(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * (state.duration || 0));
    });
    $('volume-slider').addEventListener('input', e => setVolume(Number(e.target.value) / 100));
    $('volume-button').addEventListener('click', toggleMute);

    document.querySelectorAll('.player-mode-tab').forEach(b => {
      b.addEventListener('click', () => setPlayerSubView(b.dataset.playerView));
    });
    $('lyrics-scroll-box').addEventListener('click', e => {
      const line = e.target.closest('[data-lyric-t]');
      if (line && state.currentTrackId) seekTo(Number(line.dataset.lyricT));
    });

    // Queue Drawer & Modals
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
        showToast(`已添加到「${pl.name}」`);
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
      showToast(`已新建歌单「${name}」并加入曲目`);
    });

    $('open-shortcuts-btn').addEventListener('click', () => $('shortcuts-modal').classList.remove('hidden'));
    $('close-shortcuts-modal').addEventListener('click', () => $('shortcuts-modal').classList.add('hidden'));
    $('shortcuts-modal').addEventListener('click', e => { if (e.target.id === 'shortcuts-modal') $('shortcuts-modal').classList.add('hidden'); });

    // Global click delegation
    document.addEventListener('click', e => {
      const favBtn = e.target.closest('[data-fav-track]');
      if (favBtn) { e.stopPropagation(); toggleFavorite(favBtn.dataset.favTrack); return; }
      const addBtn = e.target.closest('[data-add-pl]');
      if (addBtn) { e.stopPropagation(); openPlaylistModal(addBtn.dataset.addPl); return; }
      const rmBtn = e.target.closest('[data-remove-queue]');
      if (rmBtn) {
        e.stopPropagation();
        state.queue = state.queue.filter(id => id !== rmBtn.dataset.removeQueue);
        renderQueueLists();
        showToast('已移出播放队列');
        return;
      }
      const playPl = e.target.closest('[data-play-pl]');
      if (playPl) {
        const pl = state.playlists.find(p => p.id === playPl.dataset.playPl);
        if (pl && pl.tracks.length) { state.queue = [...pl.tracks]; playTrack(pl.tracks[0]); }
        return;
      }
      const delPl = e.target.closest('[data-del-pl]');
      if (delPl) {
        state.playlists = state.playlists.filter(p => p.id !== delPl.dataset.delPl);
        persistState();
        renderLibrary();
        showToast('已删除歌单');
        return;
      }
      const emptyAct = e.target.closest('[data-empty-action]');
      if (emptyAct && emptyAct.dataset.emptyAction === 'retry-search') {
        state.apiCache = {};
        runSearch();
        return;
      }
      const card = e.target.closest('[data-play-card]');
      if (card) { playTrack(card.dataset.playCard, { openPlayer: true }); return; }
      const row = e.target.closest('[data-play-track]');
      if (row) playTrack(row.dataset.playTrack);
    });

    // Global Keyboard Shortcuts
    document.addEventListener('keydown', e => {
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') { e.preventDefault(); togglePlayPause(); }
      else if (e.key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); playNext(); }
      else if (e.key === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); playPrev(); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); seekTo(state.currentTime + 5); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); seekTo(state.currentTime - 5); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setVolume(state.volume + 0.05); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); setVolume(state.volume - 0.05); }
      else if (e.key.toLowerCase() === 'm') toggleMute();
      else if (e.key.toLowerCase() === 'q') toggleQueueDrawer();
      else if (e.key.toLowerCase() === 'l' && state.currentTrackId) openPlayerOverlay('lyrics');
      else if (e.key === '?') $('shortcuts-modal').classList.remove('hidden');
      else if (e.key === 'Escape') {
        closePlayerOverlay();
        toggleQueueDrawer(false);
        $('playlist-modal').classList.add('hidden');
        $('shortcuts-modal').classList.add('hidden');
      }
    });
  }

  // =========================================================================
  // 13. BOOT
  // =========================================================================
  loadPersisted();
  applyTheme(state.theme);
  bindEvents();
  renderAll();
  loadLocalTracks();
})();
