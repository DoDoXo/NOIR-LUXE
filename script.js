(function () {
  'use strict';

  const STORE_KEY = 'noir-luxe-ios27-v5';
  const SOURCE_ORDER = ['qishui', 'netease', 'qq', 'kuwo', 'joox', 'apple'];
  const SOURCE_LABELS = {
    qishui: '汽水音乐',
    netease: '网易云',
    qq: 'QQ 音乐',
    kuwo: '酷我',
    joox: 'JOOX',
    apple: 'Apple 试听',
    noir: 'NOIR 原声',
    local: '本地无损'
  };

  // =========================================================================
  // 1. SIX INTEGRATED SOURCES (Including GitHub guowenye/qishui-api)
  // =========================================================================
  const DEFAULT_SOURCES = {
    qishui: {
      id: 'qishui',
      name: '汽水音乐',
      badge: '汽',
      badgeClass: 'src-qishui',
      desc: '兼容 GitHub 开源 guowenye/qishui-api（音源 + 歌词 + 每日推荐）',
      endpoint: 'http://127.0.0.1:3300',
      enabled: true
    },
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
      desc: 'vkeys 实时检索 + 800px 封面 + 同步歌词',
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
      desc: 'iTunes 官方试听（高稳定兜底）',
      endpoint: 'https://itunes.apple.com/search',
      enabled: true
    }
  };

  const JOOX_PRIORITY = [
    '无损FLAC', 'Hi-Res无损', 'MP3 320', 'OGG 320',
    'AAC 192', 'MP3 128', '母带无损', 'Atmos全景声', 'AAC 96', 'AAC 48'
  ];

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

  const ORIGINALS = [
    {
      id: 'noir-1',
      title: '午夜丝绒',
      subtitle: 'Midnight Velvet',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 原声',
      isOriginal: true,
      audioUrl: 'assets/audio/midnight-velvet.m4a',
      coverUrl: 'assets/covers/midnight-velvet.jpg',
      duration: 238,
      note: '温暖电钢琴铺陈丝绒般的和声，融合细腻黑胶质感与低音大提琴，适合深夜独处。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 午夜丝绒」' },
        { t: 10, text: '液态微光落在黑胶唱针上，时间开始放慢。' },
        { t: 28, text: '温暖电钢琴在低频空气中缓缓散开。' },
        { t: 54, text: '城市退回窗外，只剩呼吸与和弦共振。' }
      ]
    },
    {
      id: 'noir-2',
      title: '黑曜华尔兹',
      subtitle: 'Obsidian Waltz',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 原声',
      isOriginal: true,
      audioUrl: 'assets/audio/obsidian-waltz.m4a',
      coverUrl: 'assets/covers/obsidian-waltz.jpg',
      duration: 151,
      note: '三拍子优雅律动勾勒克制而深邃的空间轮廓，弦乐光泽与钢琴琶音交织。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 黑曜华尔兹」' },
        { t: 12, text: '三拍子起落之间，光影在地面缓缓旋转。' },
        { t: 38, text: '克制的低音线条托起轻盈的钢琴琶音。' }
      ]
    },
    {
      id: 'noir-3',
      title: '月光房间',
      subtitle: 'Moonlight Suite',
      artist: 'NOIR Ensemble',
      source: 'noir',
      sourceName: 'NOIR 原声',
      isOriginal: true,
      audioUrl: 'assets/audio/moonlit-room.m4a',
      coverUrl: 'assets/covers/silk-and-smoke.jpg',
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
      sourceName: 'NOIR 原声',
      isOriginal: true,
      audioUrl: 'assets/audio/rainy-trumpet.m4a',
      coverUrl: 'assets/covers/neon-rain.jpg',
      duration: 245,
      note: '细雨敲打玻璃的夜色里，一支略带沙哑的小号缓慢升起，霓虹倒影在湿润街面泛光。',
      lyrics: [
        { t: 0, text: '「纯音乐 · 雨夜小号」' },
        { t: 14, text: '雨点轻敲玻璃，远处霓虹被拉成柔和色带。' },
        { t: 45, text: '小号在夜雾里低声诉说，节奏松弛而笃定。' }
      ]
    }
  ];

  // =========================================================================
  // 3. STATE & PERSISTENCE
  // =========================================================================
  const state = {
    view: 'home',
    libTab: 'favorites',
    theme: 'apple',
    appearance: 'dark',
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
    dailyOffset: 0,
    dailyTracks: [],
    searchQuery: '',
    searchResults: [],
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
      if (raw.theme) state.theme = raw.theme;
      if (raw.appearance === 'light' || raw.appearance === 'dark') state.appearance = raw.appearance;
      if (raw.eqPreset) state.eqPreset = raw.eqPreset;
      if (raw.playMode) state.playMode = raw.playMode;
      if (typeof raw.volume === 'number') state.volume = Math.max(0, Math.min(1, raw.volume));
      if (Array.isArray(raw.favorites)) state.favorites = raw.favorites;
      if (Array.isArray(raw.playlists)) state.playlists = raw.playlists;
      if (Array.isArray(raw.history)) state.history = raw.history;
      if (raw.remote && typeof raw.remote === 'object') state.remote = raw.remote;
      if (raw.sources && typeof raw.sources === 'object') {
        Object.keys(DEFAULT_SOURCES).forEach(k => {
          if (raw.sources[k]) state.sources[k] = Object.assign({}, DEFAULT_SOURCES[k], raw.sources[k]);
        });
      }
    } catch (_) {}
  }

  function persistState() {
    try {
      const keep = new Set([...state.favorites, ...state.queue, ...state.history.map(h => h.id)]);
      state.playlists.forEach(p => (p.tracks || []).forEach(id => keep.add(id)));
      const compact = {};
      Object.keys(state.remote).slice(-80).forEach(k => { compact[k] = state.remote[k]; });
      keep.forEach(id => { if (state.remote[id]) compact[id] = state.remote[id]; });

      localStorage.setItem(STORE_KEY, JSON.stringify({
        theme: state.theme,
        appearance: state.appearance,
        eqPreset: state.eqPreset,
        playMode: state.playMode,
        volume: state.volume,
        favorites: state.favorites,
        playlists: state.playlists,
        history: state.history.slice(0, 40),
        remote: compact,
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

  // Normalize Traditional/Simplified & strip brackets so identical songs ALWAYS merge into 1
  const TRAD_MAP = {
    '週': '周', '傑': '杰', '倫': '伦', '説': '说', '說': '说', '祕': '秘', '愛': '爱',
    '夢': '梦', '聽': '听', '風': '风', '雲': '云', '電': '电', '華': '华', '語': '语',
    '歌': '歌', '樂': '乐', '國': '国', '時': '时', '間': '间', '開': '开', '關': '关',
    '飛': '飞', '點': '点', '線': '线', '紅': '红', '藍': '蓝', '黑': '黑', '萬': '万',
    '與': '与', '無': '无', '來': '来', '還': '还', '這': '这', '為': '为', '對': '对',
    '過': '过', '會': '会', '裡': '里', '樣': '样', '氣': '气', '實': '实', '現': '现',
    '陳': '陈', '鄧': '邓', '張': '张', '劉': '刘', '黃': '黄', '許': '许', '楊': '杨',
    '蔡': '蔡', '孫': '孙', '韋': '韦', '蘇': '苏', '盧': '卢', '蕭': '萧', '謝': '谢',
    '陶': '陶', '喆': '喆', '齊': '齐', '葉': '叶', '溫': '温', '嵐': '岚', '吳': '吴',
    '憲': '宪', '榮': '荣', '銘': '铭', '軒': '轩', '潔': '洁', '儀': '仪', '靜': '静'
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

  function coverDataUri(label) {
    const ch = escapeHtml((label || '♫').slice(0, 2).toUpperCase());
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ff3b6b" stop-opacity="0.45"/><stop offset="100%" stop-color="#2c3e80" stop-opacity="0.9"/></linearGradient></defs>
      <rect width="240" height="240" fill="url(#g)"/>
      <text x="50%" y="55%" text-anchor="middle" fill="#fff" font-family="-apple-system,sans-serif" font-size="48" font-weight="800" opacity="0.88">${ch}</text>
    </svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }

  function coverImgHtml(track) {
    const fb = coverDataUri(track.title);
    const src = track.coverUrl ? escapeHtml(track.coverUrl) : fb;
    return `<img src="${src}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${fb}'" />`;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  async function fetchJSON(url, timeout = 8000) {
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
  // 5. SOURCE ADAPTERS (Qishui + Netease + QQ + Kuwo + JOOX + Apple)
  // =========================================================================
  async function searchQishui(q, limit = 10) {
    const base = state.sources.qishui.endpoint.replace(/\/+$/, '');
    // Short timeout for localhost/self-hosted qishui-api so it never slows down static visits
    const timeout = /127\.0\.0\.1|localhost/.test(base) ? 1600 : 6500;
    const payload = await fetchJSON(`${base}/search?${new URLSearchParams({ keywords: q })}`, timeout);
    const list = payload?.data?.tracks || payload?.data?.items || payload?.tracks || (Array.isArray(payload?.data) ? payload.data : []);
    if (!Array.isArray(list)) return [];
    return list.slice(0, limit).map(x => {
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

  async function resolveQishui(cand) {
    const base = state.sources.qishui.endpoint.replace(/\/+$/, '');
    const tid = cand.meta?.trackId || cand.sourceId;
    try {
      const d = await fetchJSON(`${base}/download/url?${new URLSearchParams({ track_id: tid })}`, 7000);
      const url = d?.data?.url || d?.url || d?.data?.play_url || '';
      if (url) { cand.audioUrl = toHttps(url); return cand.audioUrl; }
    } catch (_) {}
    try {
      const d2 = await fetchJSON(`${base}/song/detail?${new URLSearchParams({ track_id: tid })}`, 7000);
      const url = d2?.data?.url || d2?.data?.audio_url || d2?.data?.play_url || '';
      if (url) { cand.audioUrl = toHttps(url); return cand.audioUrl; }
    } catch (_) {}
    return '';
  }

  async function searchNetease(q, limit = 10) {
    const base = state.sources.netease.endpoint;
    const p = new URLSearchParams({ types: 'search', source: 'netease', name: q, count: String(limit), pages: '1' });
    const rows = await fetchJSON(`${base}?${p}`, 8000);
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, limit).map(x => ({
      source: 'netease',
      sourceId: String(x.id),
      title: x.name || '未知曲目',
      artist: Array.isArray(x.artist) ? x.artist.join(' / ') : (x.artist || '未知歌手'),
      album: x.album || '',
      coverUrl: '',
      duration: 0,
      audioUrl: '',
      meta: { urlId: x.url_id || x.id, picId: x.pic_id || '', lyricId: x.lyric_id || x.id }
    }));
  }

  async function resolveNetease(cand) {
    const base = state.sources.netease.endpoint;
    const id = cand.meta?.urlId || cand.sourceId;
    for (const br of ['320', '192', '128']) {
      try {
        const d = await fetchJSON(`${base}?${new URLSearchParams({ types: 'url', source: 'netease', id: String(id), br })}`, 7000);
        if (d && d.url) { cand.audioUrl = toHttps(d.url); break; }
      } catch (_) {}
    }
    if (!cand.coverUrl && cand.meta?.picId) {
      try {
        const pic = await fetchJSON(`${base}?${new URLSearchParams({ types: 'pic', source: 'netease', id: String(cand.meta.picId), size: '500' })}`, 5000);
        if (pic && pic.url) cand.coverUrl = toHttps(pic.url);
      } catch (_) {}
    }
    return cand.audioUrl;
  }

  async function searchQQ(q, limit = 10) {
    const base = state.sources.qq.endpoint;
    const payload = await fetchJSON(`${base}?${new URLSearchParams({ word: q, num: String(limit) })}`, 8000);
    const rows = Array.isArray(payload?.data) ? payload.data : [];
    return rows.slice(0, limit).map(x => ({
      source: 'qq',
      sourceId: String(x.mid || x.id),
      title: x.song || x.title || '未知曲目',
      artist: x.singer || '未知歌手',
      album: x.album || '',
      coverUrl: toHttps(x.cover || ''),
      duration: parseDuration(x.interval),
      audioUrl: '',
      meta: { mid: x.mid || '' }
    }));
  }

  async function resolveQQ(cand) {
    const base = state.sources.qq.endpoint;
    const mid = cand.meta?.mid || cand.sourceId;
    const d = await fetchJSON(`${base}?${new URLSearchParams({ mid })}`, 8000);
    const info = d?.data;
    if (info && info.url) {
      cand.audioUrl = toHttps(info.url);
      if (info.cover) cand.coverUrl = toHttps(info.cover);
      if (info.interval) cand.duration = parseDuration(info.interval);
    }
    return cand.audioUrl;
  }

  async function searchKuwo(q, limit = 10) {
    const base = state.sources.kuwo.endpoint;
    const payload = await fetchJSON(`${base}?${new URLSearchParams({ msg: q, page: '1', limit: String(limit) })}`, 8000);
    const bag = payload?.data;
    const rows = Array.isArray(bag) ? bag : (Array.isArray(bag?.items) ? bag.items : []);
    return rows.slice(0, limit).map((x, idx) => ({
      source: 'kuwo',
      sourceId: String(x.rid || idx + 1),
      title: x.song || x.name || '未知曲目',
      artist: x.singer || '未知歌手',
      album: x.album || '',
      coverUrl: toHttps(x.picture || x.pic || ''),
      duration: parseDuration(x.time || x.duration),
      audioUrl: '',
      meta: { query: q, rank: idx + 1, rid: x.rid || '' }
    }));
  }

  async function resolveKuwo(cand) {
    const base = state.sources.kuwo.endpoint;
    const d0 = await fetchJSON(`${base}?${new URLSearchParams({ msg: cand.meta?.query || cand.title, n: String(cand.meta?.rank || 1), br: '1' })}`, 8000);
    const d = (d0 && d0.data && !Array.isArray(d0.data)) ? d0.data : d0;
    const url = d?.url || d?.play_url || '';
    if (url) cand.audioUrl = toHttps(url);
    return cand.audioUrl;
  }

  async function searchJoox(q, limit = 10) {
    const cfg = state.sources.joox;
    try {
      const p = new URLSearchParams({ msg: q, token: cfg.token || DEFAULT_SOURCES.joox.token, br: '4' });
      const payload = await fetchJSON(`${cfg.endpoint}?${p}`, 7500);
      const rows = (payload?.code === 200 && Array.isArray(payload?.data?.songs)) ? payload.data.songs : [];
      if (rows.length) {
        return rows.slice(0, limit).map((x, idx) => ({
          source: 'joox',
          sourceId: String(x.songmid || x['歌曲ID'] || idx + 1),
          title: x['歌曲名称'] || x.title || '未知曲目',
          artist: x['歌手'] || x.singer || '未知歌手',
          album: x['专辑'] || '',
          coverUrl: toHttps(x['专辑图片'] || x['封面'] || ''),
          duration: parseDuration(x['时长'] || x.duration),
          audioUrl: '',
          meta: { provider: 'apicx', query: q, rank: idx + 1 }
        }));
      }
    } catch (_) {}

    const fb = cfg.fallbackEndpoint || DEFAULT_SOURCES.joox.fallbackEndpoint;
    const rows = await fetchJSON(`${fb}?${new URLSearchParams({ types: 'search', source: 'joox', name: q, count: String(limit), pages: '1' })}`, 7500);
    if (!Array.isArray(rows)) return [];
    return rows.slice(0, limit).map(x => ({
      source: 'joox',
      sourceId: String(x.id),
      title: x.name || '未知曲目',
      artist: Array.isArray(x.artist) ? x.artist.join(' / ') : (x.artist || '未知歌手'),
      album: x.album || '',
      coverUrl: '',
      duration: 0,
      audioUrl: '',
      meta: { provider: 'gdstudio', urlId: x.url_id || x.id, picId: x.pic_id || '', lyricId: x.lyric_id || x.id }
    }));
  }

  async function resolveJoox(cand) {
    const cfg = state.sources.joox;
    if (cand.meta?.provider === 'apicx') {
      const p = new URLSearchParams({ msg: cand.meta.query || cand.title, n: String(cand.meta.rank || 1), token: cfg.token || DEFAULT_SOURCES.joox.token, br: '4' });
      const d0 = await fetchJSON(`${cfg.endpoint}?${p}`, 8000);
      const d = d0?.data || {};
      const links = d['播放链接'] || {};
      const picked = JOOX_PRIORITY.find(k => links[k]);
      const url = picked ? links[picked] : (d.url || d.play_url || '');
      if (url) {
        cand.audioUrl = toHttps(url);
        if (d['歌词内容']) cand.rawLrc = d['歌词内容'];
      }
    } else {
      const fb = cfg.fallbackEndpoint || DEFAULT_SOURCES.joox.fallbackEndpoint;
      const d = await fetchJSON(`${fb}?${new URLSearchParams({ types: 'url', source: 'joox', id: String(cand.meta?.urlId || ''), br: '320' })}`, 8000);
      if (d && d.url) cand.audioUrl = toHttps(d.url);
    }
    return cand.audioUrl;
  }

  async function searchApple(q, limit = 10) {
    const base = state.sources.apple.endpoint;
    const payload = await fetchJSON(`${base}?${new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: String(limit), country: 'hk' })}`, 7500);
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
      meta: {}
    }));
  }

  const SEARCHERS = { qishui: searchQishui, netease: searchNetease, qq: searchQQ, kuwo: searchKuwo, joox: searchJoox, apple: searchApple };
  const RESOLVERS = { qishui: resolveQishui, netease: resolveNetease, qq: resolveQQ, kuwo: resolveKuwo, joox: resolveJoox };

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
          return g._aKey.includes(aKey) || aKey.includes(g._aKey);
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

  async function searchAllMerged(q, perSourceLimit = 8) {
    const enabled = SOURCE_ORDER.filter(id => state.sources[id]?.enabled);
    const settled = await Promise.all(enabled.map(async src => {
      try { return await SEARCHERS[src](q, perSourceLimit); }
      catch (_) { return []; }
    }));
    return dedupeAndMerge(settled.flat());
  }

  // =========================================================================
  // 7. DAILY RECOMMENDATIONS (Date-Seeded + Auto-Cover Hydration + Qishui)
  // =========================================================================
  function getTodaySeed() {
    const d = new Date();
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    $('cal-month').textContent = months[d.getMonth()];
    $('cal-day').textContent = String(d.getDate());
    $('today-date-label').textContent = `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 每日推荐`;
    return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  }

  function buildDailyList() {
    const seed = getTodaySeed() + state.dailyOffset * 7;
    const pool = DAILY_POOL.slice();
    // Deterministic Fisher-Yates shuffle by seed
    let s = seed;
    for (let i = pool.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) % 4294967296;
      const j = s % (i + 1);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    state.dailyTracks = pool.slice(0, 8).map((item, idx) => {
      const id = `daily:${foldText(item.title)}:${foldText(item.artist)}`;
      const cached = state.remote[id];
      return Object.assign({
        id,
        title: item.title,
        artist: item.artist,
        subtitle: item.tag,
        tag: item.tag,
        isDaily: true,
        isRemote: true,
        source: 'auto',
        sourceName: '自动换源',
        coverUrl: cached?.coverUrl || '',
        duration: cached?.duration || 0,
        candidates: cached?.candidates || [],
        activeCandidateIndex: 0,
        note: `今日推荐 · ${item.tag} · 点击即自动匹配最佳音源`
      }, cached || {});
    });
    renderDailyGrid();
    hydrateDailyCovers();
  }

  async function hydrateDailyCovers() {
    // Also try Qishui /radio/tracks if local qishui-api is live
    if (state.sources.qishui?.enabled) {
      try {
        const base = state.sources.qishui.endpoint.replace(/\/+$/, '');
        const d = await fetchJSON(`${base}/radio/tracks?count=8`, 1400);
        const list = d?.data?.tracks || d?.tracks || [];
        if (Array.isArray(list) && list.length >= 4) {
          $('daily-subtitle').textContent = '已同步汽水音乐实时推荐流 · 自动换源护航';
        }
      } catch (_) {}
    }

    // Hydrate crisp album covers for Daily cards via iTunes/QQ (fast, CORS=*)
    state.dailyTracks.forEach(async track => {
      if (track.coverUrl) return;
      try {
        const res = await searchApple(`${track.title} ${track.artist}`, 1);
        if (res[0]?.coverUrl) {
          track.coverUrl = res[0].coverUrl;
          registerRemote(track);
          const img = document.querySelector(`[data-play-daily="${CSS.escape(track.id)}"] img`);
          if (img) img.src = track.coverUrl;
        }
      } catch (_) {}
    });
  }

  // =========================================================================
  // 8. DUAL-CHANNEL AUDIO ENGINE + AUTOMATIC SOURCE FAILOVER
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
      const cur = getTrackById(state.currentTrackId);
      // AUTOMATIC FAILOVER: seamlessly jump to the next backup source!
      if (cur && cur.isRemote && Array.isArray(cur.candidates) && cur.activeCandidateIndex + 1 < cur.candidates.length) {
        cur.activeCandidateIndex++;
        const nextSrc = SOURCE_LABELS[cur.candidates[cur.activeCandidateIndex].source] || '备用音源';
        showToast(`当前音源不可用，已自动切换至 ${nextSrc}…`);
        startAudioForTrack(cur, true);
        return;
      }
      state.isPlaying = false;
      renderTransportUI();
      showToast('全部可用音源均加载失败，请稍后重试');
    });
  }

  function ensureWaAudio() {
    if (!waAudio) {
      waAudio = new Audio();
      waAudio.crossOrigin = 'anonymous';
      waAudio.preload = 'auto';
      bindAudioEvents(waAudio);
      try { waSource = audioCtx.createMediaElementSource(waAudio); waSource.connect(bassFilter); } catch (_) {}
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
    [waAudio, plainAudio].forEach(el => { if (el) try { el.pause(); } catch (_) {} });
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

    // If Daily track hasn't gathered multi-source candidates yet, search now
    if (track.isRemote && (!Array.isArray(track.candidates) || !track.candidates.length) && !track.audioUrl) {
      showToast(`正在为「${track.title}」自动匹配最优音源…`);
      const merged = await searchAllMerged(`${track.title} ${track.artist}`, 4);
      if (token !== state.playToken) return;
      const best = merged[0];
      if (best && best.candidates.length) {
        track.candidates = best.candidates;
        track.activeCandidateIndex = 0;
        if (!track.coverUrl && best.coverUrl) track.coverUrl = best.coverUrl;
        if (!track.duration && best.duration) track.duration = best.duration;
        registerRemote(track);
      }
    }

    // Auto-resolve through candidates until one yields a valid stream URL
    if (track.isRemote && Array.isArray(track.candidates) && track.candidates.length) {
      let resolvedUrl = '';
      for (let i = track.activeCandidateIndex || 0; i < track.candidates.length; i++) {
        const cand = track.candidates[i];
        track.activeCandidateIndex = i;
        track.source = cand.source;
        track.sourceName = SOURCE_LABELS[cand.source] || cand.source;
        if (cand.audioUrl && !RESOLVERS[cand.source]) {
          resolvedUrl = cand.audioUrl;
        } else if (RESOLVERS[cand.source]) {
          try { resolvedUrl = await RESOLVERS[cand.source](cand); } catch (_) { resolvedUrl = ''; }
        }
        if (token !== state.playToken) return;
        if (resolvedUrl) {
          track.audioUrl = resolvedUrl;
          if (cand.coverUrl && !track.coverUrl) track.coverUrl = cand.coverUrl;
          if (cand.rawLrc && !track.lyrics) {
            track.lyrics = parseLrc(cand.rawLrc);
            track.lyricsState = track.lyrics.length ? 'synced' : '';
          }
          break;
        }
      }
      registerRemote(track);
    }

    if (!track.audioUrl) {
      state.isPlaying = false;
      renderTransportUI();
      showToast('未获取到可播放音源，请稍后再试');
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
    if (resetTime) { try { el.currentTime = 0; } catch (_) {} }
    applyVolume();
    el.play().then(() => updateMediaSession(track)).catch(() => {
      showToast('请再次点击播放按钮以开始播放');
    });

    fetchLyricsForTrack(track);
    renderTransportUI();
    startSpectrumLoop();
  }

  function switchToNextSource() {
    const track = getTrackById(state.currentTrackId);
    if (!track || !track.isRemote || !Array.isArray(track.candidates) || track.candidates.length < 2) {
      showToast('当前曲目没有更多备用音源');
      return;
    }
    track.activeCandidateIndex = ((track.activeCandidateIndex || 0) + 1) % track.candidates.length;
    const nextLabel = SOURCE_LABELS[track.candidates[track.activeCandidateIndex].source] || '备用源';
    showToast(`正在切换至 ${nextLabel}…`);
    state.isPlaying = true;
    startAudioForTrack(track, true);
  }

  function updateMediaSession(track) {
    if (!('mediaSession' in navigator) || !track) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist || 'NOIR LUXE',
        album: track.subtitle || 'NOIR LUXE',
        artwork: track.coverUrl ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }] : []
      });
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('previoustrack', playPrev);
      navigator.mediaSession.setActionHandler('nexttrack', playNext);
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
      const bars = 26, gap = 4;
      const w = (canvas.width - 24 - gap * (bars - 1)) / bars;
      const rgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '250, 45, 85';

      if (analyser && state.isPlaying && state.useWebAudio) analyser.getByteFrequencyData(buffer);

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
        const grad = ctx.createLinearGradient(0, y, 0, canvas.height);
        grad.addColorStop(0, 'rgba(255,255,255,0.95)');
        grad.addColorStop(0.6, `rgba(${rgb},0.82)`);
        grad.addColorStop(1, `rgba(${rgb},0.16)`);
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
  // 9. LYRICS WATERFALL (Qishui -> Netease -> QQ -> JOOX -> LRCLIB)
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
    const cands = Array.isArray(track.candidates) ? track.candidates : [];

    // 1. Qishui lyrics (/lyric?track_id=)
    const qs = cands.find(c => c.source === 'qishui');
    if (!rawLrc && qs && state.sources.qishui?.enabled) {
      try {
        const base = state.sources.qishui.endpoint.replace(/\/+$/, '');
        const d = await fetchJSON(`${base}/lyric?${new URLSearchParams({ track_id: qs.meta?.trackId || qs.sourceId })}`, 4500);
        rawLrc = d?.data?.lrc || d?.data?.lyric || d?.lrc || d?.lyric || '';
      } catch (_) {}
    }
    // 2. Netease lyrics
    const ne = cands.find(c => c.source === 'netease');
    if (!rawLrc && ne) {
      try {
        const d = await fetchJSON(`${state.sources.netease.endpoint}?${new URLSearchParams({ types: 'lyric', source: 'netease', id: String(ne.meta?.lyricId || ne.sourceId) })}`, 6000);
        rawLrc = d?.lyric || '';
      } catch (_) {}
    }
    // 3. QQ lyrics
    const qq = cands.find(c => c.source === 'qq');
    if (!rawLrc && qq) {
      try {
        const d = await fetchJSON(`${state.sources.qq.endpoint}/lyric?${new URLSearchParams({ mid: qq.meta?.mid || qq.sourceId })}`, 6000);
        rawLrc = d?.data?.lrc || '';
      } catch (_) {}
    }
    // 4. LRCLIB fallback
    if (!rawLrc) {
      try {
        const list = await fetchJSON(`https://lrclib.net/api/search?${new URLSearchParams({ track_name: track.title, artist_name: track.artist || '' })}`, 7000);
        const hit = Array.isArray(list) ? (list.find(x => x?.syncedLyrics) || list[0]) : null;
        rawLrc = hit?.syncedLyrics || hit?.plainLyrics || '';
      } catch (_) {}
    }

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
      badge.textContent = '歌词匹配中…';
      box.dataset.key = '';
      box.innerHTML = '<div style="color:rgba(255,255,255,0.55);font-size:15px">正在获取同步歌词…</div>';
      return;
    }

    const lines = (track.lyrics && track.lyrics.length) ? track.lyrics : [
      { t: 0, text: `「${track.title}」` },
      { t: 10, text: '暂未匹配到同步歌词，静享纯音乐律动。' }
    ];
    badge.textContent = (track.lyrics && track.lyrics.length) ? '同步 LRC · 点击跳转' : '纯享模式';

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
      box.scrollTo({ top: Math.max(0, activeEl.offsetTop - box.clientHeight / 2 + activeEl.clientHeight / 2), behavior: 'smooth' });
    }
  }

  // =========================================================================
  // 10. PLAYBACK ACTIONS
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

    startAudioForTrack(track, true);
    if (opts.openPlayer) openPlayerOverlay('cover');
    renderAll();
  }

  function togglePlayPause() {
    if (!state.currentTrackId) { playTrack(ORIGINALS[0].id); return; }
    const track = getTrackById(state.currentTrackId);
    if (!track) return;
    if (state.isPlaying) {
      state.isPlaying = false;
      if (activeAudio) try { activeAudio.pause(); } catch (_) {}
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
    const clamped = Math.max(0, Math.min(state.duration || track.duration || 0, sec));
    state.currentTime = clamped;
    if (activeAudio) try { activeAudio.currentTime = clamped; } catch (_) {}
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
    const i = state.favorites.indexOf(trackId);
    if (i >= 0) { state.favorites.splice(i, 1); showToast('已取消喜爱'); }
    else { state.favorites.unshift(trackId); showToast('已加入喜爱歌曲'); }
    persistState();
    renderAll();
  }

  // =========================================================================
  // 11. SEARCH (Single Deduplicated Song Per Match)
  // =========================================================================
  async function runSearch() {
    const q = state.searchQuery.trim();
    $('clear-search-btn').classList.toggle('hidden', !q);
    if (!q) {
      state.searchResults = [];
      state.searchLoading = false;
      renderSearch();
      return;
    }

    if (state.apiCache[q]) {
      state.searchResults = state.apiCache[q];
      state.searchLoading = false;
      renderSearch();
      return;
    }

    state.searchLoading = true;
    state.searchResults = [];
    renderSearch();

    const merged = await searchAllMerged(q, 8);
    if (state.searchQuery.trim() !== q) return;

    merged.forEach(registerRemote);
    state.apiCache[q] = merged;
    state.searchResults = merged;
    state.searchLoading = false;
    persistState();
    renderSearch();

    // Hydrate missing covers for top search results
    merged.filter(t => !t.coverUrl).slice(0, 8).forEach(async t => {
      const ne = t.candidates?.find(c => c.source === 'netease' && c.meta?.picId);
      if (!ne) return;
      try {
        const d = await fetchJSON(`${state.sources.netease.endpoint}?${new URLSearchParams({ types: 'pic', source: 'netease', id: String(ne.meta.picId), size: '300' })}`, 5000);
        if (d && d.url) {
          t.coverUrl = toHttps(d.url);
          registerRemote(t);
          const img = document.querySelector(`[data-play-track="${CSS.escape(t.id)}"] .track-cover img`);
          if (img) img.src = t.coverUrl;
        }
      } catch (_) {}
    });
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
        <div class="track-cover">${coverImgHtml(track)}</div>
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

  function renderDailyGrid() {
    $('daily-grid').innerHTML = state.dailyTracks.map(t => `
      <button type="button" class="daily-card lg-card" data-play-daily="${escapeHtml(t.id)}">
        <div class="daily-card__art">
          ${coverImgHtml(t)}
          <span class="daily-card__tag">${escapeHtml(t.tag || '今日推荐')}</span>
          <span class="daily-card__play">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="margin-left:2px"><path d="M8 5.14v14l11-7-11-7Z"/></svg>
          </span>
        </div>
        <div class="daily-card__title">${escapeHtml(t.title)}</div>
        <div class="daily-card__artist">${escapeHtml(t.artist)}</div>
      </button>
    `).join('');
  }

  function renderOriginals() {
    $('originals-grid').innerHTML = ORIGINALS.map(t => `
      <button type="button" class="daily-card lg-card" data-play-card="${escapeHtml(t.id)}">
        <div class="daily-card__art">
          ${coverImgHtml(t)}
          <span class="daily-card__tag">NOIR 原声</span>
          <span class="daily-card__play">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" style="margin-left:2px"><path d="M8 5.14v14l11-7-11-7Z"/></svg>
          </span>
        </div>
        <div class="daily-card__title">${escapeHtml(t.title)}</div>
        <div class="daily-card__artist">${escapeHtml(t.subtitle)} · ${fmtTime(t.duration)}</div>
      </button>
    `).join('');
  }

  function renderHomeHistory() {
    const list = state.history.map(h => getTrackById(h.id)).filter(Boolean).slice(0, 5);
    $('home-history-list').innerHTML = list.length
      ? list.map(t => trackRowHTML(t)).join('')
      : '<div class="empty-box">暂无播放记录，点一首每日推荐开始聆听吧。</div>';
  }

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
    $('badge-favorites').textContent = state.favorites.length;
    $('badge-playlists').textContent = state.playlists.length;
    $('badge-history').textContent = state.history.length;
    $('badge-local').textContent = state.localTracks.length;
    $('badge-sources').textContent = Object.values(state.sources).filter(s => s.enabled).length;

    document.querySelectorAll('.seg-tab[data-lib-tab]').forEach(b => b.classList.toggle('active', b.dataset.libTab === state.libTab));
    ['favorites', 'playlists', 'history', 'local'].forEach(k => $(`lib-panel-${k}`).classList.toggle('hidden', state.libTab !== k));

    const favs = state.favorites.map(getTrackById).filter(Boolean);
    $('lib-panel-favorites').innerHTML = favs.length ? favs.map(t => trackRowHTML(t)).join('') : '<div class="empty-box">暂无喜爱歌曲。</div>';

    const hist = state.history.map(h => getTrackById(h.id)).filter(Boolean);
    $('history-container').innerHTML = hist.length ? hist.map(t => trackRowHTML(t)).join('') : '<div class="empty-box">暂无播放记录。</div>';

    $('local-tracks-list').innerHTML = state.localTracks.length ? state.localTracks.map(t => trackRowHTML(t)).join('') : '<div class="empty-box">暂无本地音频文件。</div>';

    $('playlists-container').innerHTML = state.playlists.length
      ? state.playlists.map(pl => `
          <div class="lg-card" style="padding:18px;display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <div><b style="font-size:16px">${escapeHtml(pl.name)}</b><div style="font-size:12px;color:var(--muted)">${pl.tracks.length} 首曲目</div></div>
              <button type="button" class="lg-orb" style="width:32px;height:32px" data-del-pl="${escapeHtml(pl.id)}" title="删除">✕</button>
            </div>
            <button type="button" class="lg-btn lg-btn--primary lg-btn--sm" data-play-pl="${escapeHtml(pl.id)}" ${pl.tracks.length ? '' : 'disabled'}>▶ 播放歌单</button>
          </div>`).join('')
      : '<div class="empty-box" style="grid-column:1/-1">还没有自建歌单。</div>';
  }

  function renderSourcesConfig() {
    $('sources-config-grid').innerHTML = SOURCE_ORDER.map(id => {
      const src = state.sources[id];
      const h = state.sourceHealth[id];
      const pillClass = h ? (h.ok ? 'status-pill ok' : 'status-pill err') : 'status-pill';
      const pillText = h ? (h.ok ? `正常 · ${h.ms}ms` : (id === 'qishui' ? '需运行 qishui-api 服务' : '连接失败')) : '待检测';
      return `
        <div class="source-card lg-surface">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            <div style="display:flex;align-items:center;gap:11px;min-width:0">
              <div class="src-icon ${src.badgeClass}">${src.badge}</div>
              <div style="min-width:0">
                <b style="display:block;font-size:14.5px">${escapeHtml(src.name)}</b>
                <small style="color:var(--muted);font-size:11.5px">${escapeHtml(src.desc)}</small>
              </div>
            </div>
            <button type="button" class="switch${src.enabled ? ' on' : ''}" data-toggle-source="${id}" aria-label="开关 ${src.name}"></button>
          </div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px">
            <span class="${pillClass}">${pillText}</span>
            <button type="button" class="lg-btn lg-btn--sm" data-test-source="${id}">测速</button>
          </div>
          <input type="url" class="input-glass" data-source-endpoint="${id}" value="${escapeHtml(src.endpoint)}" aria-label="${src.name} 接口地址" />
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
    const html = tracks.length ? tracks.map(t => trackRowHTML(t, { removableQueue: true })).join('') : '<div class="empty-box">播放队列为空</div>';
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
    $('main-play-icon').style.marginLeft = state.isPlaying ? '0' : '3px';
    $('player-art-frame').classList.toggle('paused', !state.isPlaying);

    const modeIcons = {
      list: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
      single: '<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/><text x="12" y="15" text-anchor="middle" font-size="8" fill="currentColor" stroke="none" font-weight="800">1</text>',
      shuffle: '<path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M4 4l5 5"/>'
    };
    $('mode-icon').innerHTML = modeIcons[state.playMode] || modeIcons.list;

    if (!track) return;

    const srcName = SOURCE_LABELS[track.source] || track.sourceName || '自动音源';
    const candCount = Array.isArray(track.candidates) ? track.candidates.length : 0;
    $('dock-title').textContent = track.title;
    $('dock-artist').textContent = `${track.artist} · ${srcName}`;
    $('dock-cover').innerHTML = coverImgHtml(track);

    $('player-title').textContent = track.title;
    $('player-artist').textContent = track.artist;
    $('player-note').textContent = track.note || '';
    $('player-source-badge').textContent = candCount > 1 ? `当前音源：${srcName}（共 ${candCount} 源）` : `当前音源：${srcName}`;
    $('switch-source-btn').classList.toggle('hidden', candCount < 2);
    $('player-cover').innerHTML = coverImgHtml(track);
    document.documentElement.style.setProperty('--art-bg', track.coverUrl ? `url("${track.coverUrl}")` : 'none');

    const isFav = state.favorites.includes(track.id);
    const favBtn = $('player-favorite');
    favBtn.classList.toggle('active-heart', isFav);
    const svg = favBtn.querySelector('svg');
    if (svg) svg.setAttribute('fill', isFav ? 'currentColor' : 'none');
  }

  function updateProgressUI() {
    const dur = state.duration || 1;
    const pct = Math.min(100, Math.max(0, (state.currentTime / dur) * 100));
    $('dock-progress-bar').style.width = `${pct}%`;
    if (document.activeElement !== $('player-seek')) $('player-seek').value = Math.round(pct * 10);
    $('time-current').textContent = fmtTime(state.currentTime);
    $('time-total').textContent = fmtTime(state.duration);
    const t = getTrackById(state.currentTrackId);
    if (t && state.playerOverlayOpen && state.playerSubView === 'lyrics') renderLyricsBox(t, false);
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
    state.theme = theme || 'apple';
    document.documentElement.setAttribute('data-theme', state.theme);
    document.querySelectorAll('.swatch').forEach(b => b.classList.toggle('active', b.dataset.setTheme === state.theme));
    persistState();
  }

  function applyAppearance(mode) {
    state.appearance = mode === 'light' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-appearance', state.appearance);
    $('appearance-icon').innerHTML = state.appearance === 'light'
      ? '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/>'
      : '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
    persistState();
  }

  function switchView(view, libTab) {
    state.view = view;
    if (libTab) state.libTab = libTab;
    ['home', 'search', 'library', 'sources'].forEach(v => $(`view-${v}`).classList.toggle('active', v === view));

    const titles = {
      home: ['每日推荐', 'Apple Liquid Glass · 自动换源'],
      search: ['智能搜索', '同名自动去重 · 无缝换源'],
      library: ['资料库', { favorites: '喜爱歌曲', playlists: '自建歌单', history: '最近播放', local: '本地无损' }[state.libTab]],
      sources: ['音源与汽水', '6 大平台自动容灾']
    };
    const [h, s] = titles[view] || titles.home;
    $('topbar-heading').innerHTML = `${h}<span class="topbar-sub">${s}</span>`;

    document.querySelectorAll('.sidebar .nav-item').forEach(b => {
      const m = view === 'library' ? (b.dataset.sub && b.dataset.sub === state.libTab) : (b.dataset.nav === view && !b.dataset.sub);
      b.classList.toggle('active', !!m);
    });

    const dockIdx = { home: 0, search: 1, library: 2, sources: 3 }[view] ?? 0;
    const lens = $('dock-lens');
    if (lens) lens.style.transform = `translateX(${dockIdx * 100}%)`;
    document.querySelectorAll('.dock-item').forEach(b => b.classList.toggle('active', b.dataset.dockNav === view));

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
    $('modal-playlist-options').innerHTML = state.playlists.length
      ? state.playlists.map(pl => `<button type="button" class="track-row" style="justify-content:space-between" data-pick-pl="${escapeHtml(pl.id)}"><b>${escapeHtml(pl.name)}</b><span class="track-pill">${pl.tracks.length} 首</span></button>`).join('')
      : '<div style="font-size:12.5px;color:var(--muted);text-align:center;padding:10px">暂无歌单，在下方新建</div>';
    $('playlist-modal').classList.remove('hidden');
  }

  function renderAll() {
    renderDailyGrid();
    renderOriginals();
    renderHomeHistory();
    renderSearch();
    renderLibrary();
    renderQueueLists();
    renderTransportUI();
    updateVolumeUI();
  }

  // =========================================================================
  // 14. INTERACTIVE SPECULAR GLINT (iOS 27 Glass Feel)
  // =========================================================================
  function initGlassGlint() {
    document.addEventListener('pointermove', e => {
      const el = e.target.closest?.('.lg-surface');
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - r.left}px`);
      el.style.setProperty('--my', `${e.clientY - r.top}px`);
    }, { passive: true });
  }

  // =========================================================================
  // 15. EVENT BINDINGS
  // =========================================================================
  function bindEvents() {
    $('brand-home-btn').addEventListener('click', () => switchView('home'));
    $('mobile-brand-btn').addEventListener('click', () => switchView('home'));
    $('home-see-history').addEventListener('click', () => switchView('library', 'history'));

    document.querySelectorAll('.sidebar .nav-item[data-nav]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.nav, b.dataset.tab)));
    document.querySelectorAll('.dock-item[data-dock-nav]').forEach(b => b.addEventListener('click', () => switchView(b.dataset.dockNav)));
    document.querySelectorAll('.seg-tab[data-lib-tab]').forEach(b => b.addEventListener('click', () => switchView('library', b.dataset.libTab)));

    document.querySelectorAll('.swatch').forEach(b => b.addEventListener('click', () => applyTheme(b.dataset.setTheme)));
    $('appearance-toggle-btn').addEventListener('click', () => {
      applyAppearance(state.appearance === 'dark' ? 'light' : 'dark');
      showToast(state.appearance === 'light' ? '已切换：浅色珍珠液态玻璃' : '已切换：深色极光液态玻璃');
    });

    // Daily Recommendations controls
    $('play-all-daily').addEventListener('click', () => {
      if (!state.dailyTracks.length) return;
      state.queue = state.dailyTracks.map(t => t.id);
      playTrack(state.dailyTracks[0].id, { openPlayer: true });
    });
    const refreshDaily = () => {
      state.dailyOffset++;
      buildDailyList();
      showToast('已为你刷新今日推荐歌单');
    };
    $('refresh-daily-btn').addEventListener('click', refreshDaily);
    $('refresh-daily-btn-2').addEventListener('click', refreshDaily);

    $('play-all-originals').addEventListener('click', () => {
      state.queue = ORIGINALS.map(t => t.id);
      playTrack(ORIGINALS[0].id);
    });

    // Search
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
    $('test-all-sources-btn').addEventListener('click', async () => {
      showToast('正在并发检测 6 个音乐源…');
      await Promise.all(SOURCE_ORDER.map(id => testSource(id)));
      showToast('全部音源检测完成');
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
      state.sources[id].endpoint = inp.value.trim() || DEFAULT_SOURCES[id].endpoint;
      state.apiCache = {};
      persistState();
      showToast(`${state.sources[id].name} 地址已保存`);
    });

    // Transport & Modals
    $('eq-select').value = state.eqPreset;
    $('eq-select').addEventListener('change', e => {
      applyEqPreset(e.target.value);
      showToast(`音效：${e.target.options[e.target.selectedIndex].text}`);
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
    $('player-favorite').addEventListener('click', () => toggleFavorite(state.currentTrackId));
    $('player-add-playlist').addEventListener('click', () => openPlaylistModal(state.currentTrackId));
    $('switch-source-btn').addEventListener('click', switchToNextSource);

    $('player-seek').addEventListener('input', e => seekTo((Number(e.target.value) / 1000) * (state.duration || 0)));
    $('dock-progress-wrap').addEventListener('click', e => {
      if (!state.currentTrackId) return;
      const r = e.currentTarget.getBoundingClientRect();
      seekTo(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (state.duration || 0));
    });
    $('volume-slider').addEventListener('input', e => setVolume(Number(e.target.value) / 100));
    $('volume-button').addEventListener('click', toggleMute);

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

    $('open-shortcuts-btn').addEventListener('click', () => $('shortcuts-modal').classList.remove('hidden'));
    $('close-shortcuts-modal').addEventListener('click', () => $('shortcuts-modal').classList.add('hidden'));
    $('shortcuts-modal').addEventListener('click', e => { if (e.target.id === 'shortcuts-modal') $('shortcuts-modal').classList.add('hidden'); });

    document.addEventListener('click', e => {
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
        const pl = state.playlists.find(p => p.id === playPl.dataset.playPl);
        if (pl && pl.tracks.length) { state.queue = [...pl.tracks]; playTrack(pl.tracks[0]); }
        return;
      }
      const delPl = e.target.closest('[data-del-pl]');
      if (delPl) {
        state.playlists = state.playlists.filter(p => p.id !== delPl.dataset.delPl);
        persistState();
        renderLibrary();
        return;
      }
      const retry = e.target.closest('[data-empty-action="retry-search"]');
      if (retry) { delete state.apiCache[state.searchQuery.trim()]; runSearch(); return; }
      const daily = e.target.closest('[data-play-daily]');
      if (daily) { playTrack(daily.dataset.playDaily, { openPlayer: true }); return; }
      const card = e.target.closest('[data-play-card]');
      if (card) { playTrack(card.dataset.playCard, { openPlayer: true }); return; }
      const row = e.target.closest('[data-play-track]');
      if (row) playTrack(row.dataset.playTrack);
    });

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
  // 16. BOOT
  // =========================================================================
  loadPersisted();
  applyTheme(state.theme);
  applyAppearance(state.appearance);
  initGlassGlint();
  bindEvents();
  buildDailyList();
  renderAll();
  loadLocalTracks();
})();
