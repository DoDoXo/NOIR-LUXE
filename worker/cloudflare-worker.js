/**
 * 声匣 · SONORA — Cloudflare Worker 聚合代理（完全免费额度内运行）
 * 1. 汽水音乐开放平台（BYD LunaOpenSDK 免 Cookie 全曲库检索 / 推荐流 / 分页歌单 / 分享页直链+歌词+试听识别 / qs.91lx.cn 兜底）
 * 2. 网易云 / 酷狗 / Apple 代理与准确试听标记（freeTrialInfo / preview）
 * 3. HTTPS 音频流跨域代理（/proxy?url=...）与安卓 APK 自建加速下载（/apk/latest.apk）
 */

const LUNA_UA = 'Luna/19.1.0 Android';
const LUNA_PC_UA = 'LunaPC/3.0.0(290101097)';
const QISHUI_CAR_UA = 'com.luna.music.car/1.1.33';
const QISHUI_OPEN_UA = 'LunaOpenSDK/1.0.10';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const QISHUI_API_BASE = 'https://open.douyin.com/api/luna/v1/platform';
const QISHUI_TOKEN_BASE = 'https://open.qishui.com/api/luna/v1/platform';
const QISHUI_ALT_BASE = 'https://qs.91lx.cn/';
const QISHUI_DEVICE_ID = '7382910461829304751';
const QISHUI_OPEN_COMMON = {
  aid: '765213', app_id: '765213', app_name: 'byte_autoservice_lite',
  version_code: '100010', version_name: '1.0.10', channel: 'bydSong',
  sdk_aid: '753999', caller_name: 'luna_open_sdk', sdk_version_code: '100000100',
  sdk_version_name: '0.0.1', sdk_channel: 'Test',
  vehicle_type: 'BYD', device_brand: 'BYD', device_type: 'BYD',
  device_platform: 'android', resolution: '1920x1080', os_version: '13', ac: 'wifi'
};

let qsTokenCache = null;
let biliBuvidCache = null;

const ALLOWED_MEDIA_HOSTS = [
  'kuwo.cn',
  'sycdn.kuwo.cn',
  'music.126.net',
  'qqmusic.qq.com',
  'joox.com',
  'douyinvod.com',
  'byteimg.com',
  'snssdk.com',
  'mzstatic.com',
  'kugou.com',
  'kugou.net',
  'kgimg.com',
  'bilivideo.com',
  'bilivideo.cn',
  'akamaized.net',
  'mountaintoys.cn'
];

const ALLOWED_SHARE_HOSTS = [
  '163cn.tv',
  'music.163.com',
  'y.music.163.com',
  'c6.y.qq.com',
  'i.y.qq.com',
  'y.qq.com',
  'qishui.douyin.com',
  'music.douyin.com',
  'beta-luna.douyin.com',
  'v.douyin.com',
  'www.douyin.com',
  'douyin.com'
];

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Range, X-Qishui-Cookie',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Content-Type, Accept-Ranges'
};

function jsonRes(data, status = 200, maxAge = 0) {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS };
  if (maxAge > 0) headers['Cache-Control'] = `public, max-age=${maxAge}`;
  return new Response(JSON.stringify(data), { status, headers });
}

function makeUuid() {
  try {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  } catch (_) {}
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

function isAllowedMediaHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return ALLOWED_MEDIA_HOSTS.some(d => h === d || h.endsWith('.' + d));
}

function toHttps(u) {
  return u ? String(u).replace(/^http:\/\//i, 'https://') : '';
}

function toAbs(u, base) {
  if (!u) return '';
  try { return new URL(String(u), base).href; } catch (_) { return String(u); }
}

function coverUrl(info) {
  if (!info) return '';
  if (typeof info === 'string') return toHttps(info);
  const urls = info.urls || info.url_list || [];
  const base = urls[0] || '';
  const uri = info.uri || '';
  if (uri) {
    const root = base || 'https://p3-luna.douyinpic.com/img/';
    if (root.includes(uri)) return toHttps(root);
    const tpl = info.template ? `~${info.template}` : '~c5_720x720.jpeg';
    return toHttps(`${root}${uri}${tpl}`);
  }
  return toHttps(base || info.url || '');
}

function normalizeTrack(tr) {
  if (!tr) return null;
  if (tr.base_info && tr.base_info.id) {
    const b = tr.base_info;
    const rel = tr.related_info || {};
    const artists = (rel.artist_links || []).map(a => a && (a.name || a.simple_display_name)).filter(Boolean).join(' / ');
    return {
      track_id: String(b.id),
      id: String(b.id),
      name: b.name || '未知曲目',
      artist: artists || '未知歌手',
      album: (rel.album_link && rel.album_link.name) || '',
      cover: coverUrl(tr.display_info && tr.display_info.cover_url),
      duration: Math.round((Number(b.duration_ms) || 0) / 1000)
    };
  }
  if (!tr.id) return null;
  const artists = Array.isArray(tr.artists) ? tr.artists.map(a => a?.name).filter(Boolean).join(' / ') : (tr.artist || '未知歌手');
  const dur = Number(tr.duration || 0);
  return {
    track_id: String(tr.id),
    id: String(tr.id),
    name: tr.name || '未知曲目',
    artist: artists || '未知歌手',
    album: tr.album?.name || '',
    cover: coverUrl(tr.album?.url_cover),
    duration: dur > 1000 ? Math.round(dur / 1000) : Math.round(dur)
  };
}

function qishuiOpenQuery() {
  return new URLSearchParams({
    ...QISHUI_OPEN_COMMON,
    device_id: QISHUI_DEVICE_ID,
    did: QISHUI_DEVICE_ID,
    iid: QISHUI_DEVICE_ID,
    vehicle_id: 'qishui-' + QISHUI_DEVICE_ID,
    _timestamp: String(Math.floor(Date.now() / 1000)),
    _nonce: String(Math.floor(Math.random() * 65535) + 1)
  }).toString();
}

function qishuiCarQuery() {
  return new URLSearchParams({
    aid: '765213', app_id: '765213', app_name: 'luna_music_car',
    version_code: '101035', version_name: '1.1.35', channel: 'byd',
    sdk_aid: '753999', caller_name: 'luna_open_sdk', luna_sdk_version_code: '101033',
    sdk_version_name: '1.1.33', sdk_channel: 'byd', device_platform: 'android',
    _timestamp: String(Math.floor(Date.now() / 1000)),
    _nonce: String(Math.floor(Math.random() * 65535) + 1)
  }).toString();
}

async function qishuiClientToken(force = false) {
  if (!force && qsTokenCache && Date.now() - qsTokenCache.at < 25 * 60 * 1000) {
    return qsTokenCache.token;
  }
  const r = await fetch(`${QISHUI_TOKEN_BASE}/client/token/get/?${qishuiOpenQuery()}&trigger_type=cold_start`, {
    headers: { 'User-Agent': QISHUI_OPEN_UA }
  });
  if (!r.ok) throw new Error('TOKEN_HTTP_' + r.status);
  const j = await r.json();
  if (!j?.client_token) throw new Error('NO_CLIENT_TOKEN');
  qsTokenCache = { token: j.client_token, at: Date.now() };
  return j.client_token;
}

async function qishuiPlatform(path, body) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const token = await qishuiClientToken(attempt > 0);
      const r = await fetch(`${QISHUI_API_BASE}${path}?${qishuiOpenQuery()}`, {
        method: 'POST',
        headers: {
          'User-Agent': QISHUI_OPEN_UA,
          'Content-Type': 'application/json',
          'access-token': token
        },
        body: JSON.stringify({ common_params: {}, ...(body || {}) })
      });
      if (!r.ok) throw new Error('HTTP_' + r.status);
      const j = await r.json();
      const errNo = Number(j?.err_no || j?.data?.error_code || 0);
      if (errNo) {
        lastErr = new Error('QISHUI_ERR_' + errNo);
        if (errNo === 28001008) { qsTokenCache = null; continue; }
        throw lastErr;
      }
      return j?.data || {};
    } catch (e) {
      lastErr = e;
      if (attempt === 0) { qsTokenCache = null; continue; }
    }
  }
  throw lastErr || new Error('QISHUI_PLATFORM_FAIL');
}

function parseQishuiRouterData(html) {
  const s = String(html || '');
  const i = s.indexOf('_ROUTER_DATA');
  if (i < 0) return null;
  const start = s.indexOf('{', i);
  if (start < 0) return null;
  let depth = 0, inStr = false, esc = false;
  for (let k = start; k < s.length; k++) {
    const ch = s[k];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === '\\') esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try { return JSON.parse(s.slice(start, k + 1)); } catch (_) { return null; }
      }
    }
  }
  return null;
}

function sentencesToLrc(sentences) {
  if (!Array.isArray(sentences) || !sentences.length) return '';
  return sentences.map(s => {
    const text = String(s?.text || '').trim();
    if (!text) return '';
    const ms = Math.max(0, Number(s?.startMs || 0));
    const min = Math.floor(ms / 60000);
    const sec = Math.floor((ms % 60000) / 1000);
    const cs = Math.floor((ms % 1000) / 10);
    return `[${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}]${text}`;
  }).filter(Boolean).join('\n');
}

async function fetchQishuiFeed(count = 20) {
  try {
    const d = await qishuiPlatform('/feed/song-tab/', {
      played_media: [],
      is_first_request: true,
      with_client_cache: false,
      is_did_first_request: false,
      count: Math.min(40, Math.max(8, count)),
      feed_preference: {
        scene_mode_id: null, scene_mode_select_time: null, preference_mode: null,
        total_request_count: 1, preference_mode_request_count: 1, current_mode_request_count: 1
      }
    });
    const out = [];
    for (const it of (d.items || [])) {
      const tr = it?.entity?.media?.track_entity || it?.entity?.track;
      const n = normalizeTrack(tr);
      if (n && !out.some(x => x.track_id === n.track_id)) out.push(n);
    }
    if (out.length) return out;
  } catch (_) {}
  return [];
}

async function fetchDiscoverPlaylists(cookie, maxPlaylists = 3) {
  const feed = await fetchQishuiFeed(20);
  if (feed.length >= 6) return feed;

  const headers = { 'User-Agent': LUNA_UA, 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const r = await fetch('https://beta-luna.douyin.com/luna/discover/mix', {
    method: 'POST',
    headers,
    body: JSON.stringify({ count: 8 })
  });
  if (!r.ok) return feed;
  const j = await r.json();
  const pids = [];
  for (const blk of (j.inner_block || [])) {
    for (const res of (blk.resources || [])) {
      const pid = res?.entity?.playlist?.id;
      if (pid && !pids.includes(String(pid))) pids.push(String(pid));
      if (pids.length >= maxPlaylists) break;
    }
    if (pids.length >= maxPlaylists) break;
  }
  const tracks = [...feed];
  await Promise.all(pids.slice(0, maxPlaylists).map(async pid => {
    try {
      const detail = await fetchQishuiPlaylistDetail(pid, cookie);
      for (const t of (detail.tracks || []).slice(0, 20)) {
        if (t && !tracks.some(x => x.track_id === t.track_id)) tracks.push(t);
      }
    } catch (_) {}
  }));
  return tracks;
}

async function searchQishui(keywords, cookie) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const out = [];
  const pushTrack = (n) => {
    if (n && !out.some(x => x.track_id === n.track_id)) out.push(n);
  };

  // 1. BYD Car open search (no cookie required, fast)
  try {
    const r = await fetch(`${QISHUI_API_BASE}/search/?${qishuiCarQuery()}`, {
      method: 'POST',
      headers: {
        'User-Agent': QISHUI_CAR_UA,
        'Content-Type': 'application/json',
        'x-luna-teen-mode': '0',
        'x-luna-is-background-req': '0',
        'x-luna-background-type': '0'
      },
      body: JSON.stringify({
        common_params: { user_id: '' }, q, search_type: 'track', cursor: '0',
        search_method: 'input', search_id: makeUuid(), from_search_id: '',
        search_scene: 'main', scene_name: 'search'
      })
    });
    if (r.ok) {
      const j = await r.json();
      for (const g of (j?.data?.result_groups || [])) {
        for (const it of (g.data || [])) pushTrack(normalizeTrack(it?.entity?.track));
      }
    }
  } catch (_) {}

  // 2. LunaOpenSDK token-based search (no cookie required)
  if (!out.length) {
    try {
      const d = await qishuiPlatform('/search/', {
        q, cursor: '0', search_id: makeUuid(), from_search_id: makeUuid(),
        search_method: 'input', search_type: 'track', search_scene: 'normal',
        scene_name: 'search', ab_param: '', last_viewed_media: {}
      });
      for (const g of (d?.result_groups || [])) {
        for (const it of (g.data || [])) pushTrack(normalizeTrack(it?.entity?.track));
      }
    } catch (_) {}
  }

  // 3. qs.91lx.cn public search fallback
  if (!out.length) {
    try {
      const r = await fetch(`${QISHUI_ALT_BASE}?action=search&q=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': DESKTOP_UA }
      });
      if (r.ok) {
        const j = await r.json();
        for (const x of (j?.data?.items || []).slice(0, 15)) {
          if (!x?.id) continue;
          const artist = (Array.isArray(x.artists) && x.artists.length ? x.artists.join(' / ') : x.artist) || '未知歌手';
          let name = x.name || '未知曲目';
          if (name.endsWith(' - ' + artist)) name = name.slice(0, name.length - artist.length - 3);
          pushTrack({
            track_id: String(x.id),
            id: String(x.id),
            name,
            artist,
            album: x.album || '',
            cover: toHttps(x.cover_large || x.cover || ''),
            duration: Math.round(Number(x.duration || 0))
          });
        }
      }
    } catch (_) {}
  }

  // 4. Optional Cookie PC search fallback
  if (!out.length && cookie) {
    try {
      const qs = new URLSearchParams({
        aid: '386088', app_name: 'luna_pc', region: 'cn', geo_region: 'cn', os_region: 'cn',
        version_name: '3.0.0', version_code: '30000000', channel: 'official', q, cursor: '0', search_method: 'input'
      });
      const r = await fetch(`https://api.qishui.com/luna/pc/search/track?${qs}`, {
        headers: { 'User-Agent': LUNA_PC_UA, Cookie: cookie }
      });
      if (r.ok) {
        const j = await r.json();
        for (const g of (j.result_groups || [])) {
          for (const item of (g.data || [])) {
            pushTrack(normalizeTrack(item?.entity?.track || item?.entity?.track_wrapper?.track || item?.track));
          }
        }
      }
    } catch (_) {}
  }

  return out.slice(0, 15);
}

async function fetchQishuiShareDetail(trackId) {
  const sr = await fetch(`https://music.douyin.com/qishui/share/track?track_id=${encodeURIComponent(trackId)}`, {
    headers: { 'User-Agent': MOBILE_UA }
  });
  if (!sr.ok) return null;
  const html = await sr.text();
  const rd = parseQishuiRouterData(html);
  const ld = rd?.loaderData || {};
  let page = ld.track_page;
  if (!page) {
    for (const node of Object.values(ld)) {
      if (node && node.audioWithLyricsOption) { page = node; break; }
    }
  }
  const a = page?.audioWithLyricsOption;
  if (!a?.url) return null;
  const dur = Math.round(Number(a.duration || 0));
  const preview = (a.group_playable_level && a.group_playable_level !== 'free')
    || (Number(a.previewStart) > 0.5 && Math.abs(Number(a.previewEnd || dur) - dur) > 1.5 && dur > 0)
    || (Number(a.offsetDuration) > 0 && Number(a.offsetDuration) < dur - 5);
  const lrc = a.lyrics?.sentences ? sentencesToLrc(a.lyrics.sentences) : (a.lyric?.content || a.lyric?.lrc || '');
  return {
    url: toHttps(toAbs(a.url, 'https://music.douyin.com/')),
    lyric: lrc,
    quality: preview ? '试听 60s' : '高音质',
    preview: !!preview,
    duration: dur,
    cover: toHttps(a.coverURL || '')
  };
}

async function fetchTrackDetail(trackId, quality, cookie) {
  let shareRes = null;
  // 1. Try share page SSR first: accurately exposes `preview` flag + synced lyrics + audio URL in 1 request
  try {
    shareRes = await fetchQishuiShareDetail(trackId);
    if (shareRes?.url && !shareRes.preview) {
      // If user asks for FLAC/Hi-Res, also check seo_track quickly for lossless bitrate
      if (quality === 'hires' || quality === 'flac') {
        try {
          const headers = { 'User-Agent': DESKTOP_UA };
          if (cookie) headers.Cookie = cookie;
          const r = await fetch(`https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(trackId)}&device_platform=web`, { headers });
          if (r.ok) {
            const j = await r.json();
            const vm = j?.track_player?.video_model ? JSON.parse(j.track_player.video_model) : null;
            const list = (vm?.video_list || []).filter(v => v.main_url || v.backup_url);
            const lossless = list.find(v => /spatial|lossless|highest/i.test(String(v?.video_meta?.quality || '')));
            if (lossless) {
              const br = Number(lossless?.video_meta?.bitrate || 0);
              const kbps = br > 2000 ? Math.round(br / 1000) : Math.round(br);
              const u = toHttps(lossless.main_url || lossless.backup_url);
              if (u && kbps >= 300) {
                return {
                  url: u,
                  lyric: shareRes.lyric || j?.lyric?.content || '',
                  quality: kbps >= 700 ? `无损 ${kbps}k` : `高音质 ${kbps}k`,
                  preview: false,
                  duration: shareRes.duration || 0,
                  cover: shareRes.cover || ''
                };
              }
            }
          }
        } catch (_) {}
      }
      return shareRes;
    }
  } catch (_) {}

  // 2. Fallback: qs.91lx.cn
  try {
    const r = await fetch(`${QISHUI_ALT_BASE}?action=track&id=${encodeURIComponent(trackId)}`, {
      headers: { 'User-Agent': DESKTOP_UA }
    });
    if (r.ok) {
      const j = await r.json();
      const s = j?.data?.stream || {};
      const t = j?.data?.track || {};
      if (s.url && (!s.preview || !shareRes?.url)) {
        return {
          url: toHttps(s.url),
          lyric: j?.data?.lyric || shareRes?.lyric || '',
          quality: s.preview ? '试听 60s' : '高音质',
          preview: !!s.preview,
          duration: Math.round(Number(s.duration || t.duration || shareRes?.duration || 0)),
          cover: toHttps(t.cover_large || t.cover || shareRes?.cover || '')
        };
      }
    }
  } catch (_) {}

  if (shareRes?.url) return shareRes;

  // 3. Final fallback: seo_track
  try {
    const headers = { 'User-Agent': DESKTOP_UA };
    if (cookie) headers.Cookie = cookie;
    const r = await fetch(`https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(trackId)}&device_platform=web`, { headers });
    if (r.ok) {
      const j = await r.json();
      const lrc = j?.lyric?.content || '';
      const vm = j?.track_player?.video_model ? JSON.parse(j.track_player.video_model) : null;
      const list = (vm?.video_list || []).filter(v => v.main_url || v.backup_url);
      const chosen = list[list.length - 1];
      if (chosen) {
        const br = Number(chosen?.video_meta?.bitrate || 0);
        const kbps = br > 2000 ? Math.round(br / 1000) : Math.round(br);
        return {
          url: toHttps(chosen.main_url || chosen.backup_url),
          lyric: lrc,
          quality: kbps >= 700 ? `无损 ${kbps}k` : `AAC ${kbps || 128}k`,
          preview: false
        };
      }
      if (lrc) return { url: '', lyric: lrc, quality: '', preview: false };
    }
  } catch (_) {}

  return { url: '', lyric: '', quality: '', preview: false };
}

function extractQishuiPlaylistFromHtml(html) {
  const rd = parseQishuiRouterData(html);
  const ld = rd?.loaderData || {};
  let pp = ld.playlist_page;
  if (!pp) {
    for (const node of Object.values(ld)) {
      if (node && Array.isArray(node.medias)) { pp = node; break; }
    }
  }
  const medias = Array.isArray(pp?.medias) ? pp.medias : [];
  const tracks = medias.map(m => {
    const ent = m?.entity;
    return normalizeTrack(ent?.track || ent?.track_wrapper?.track || ent?.track_entity || ent?.media?.track_entity);
  }).filter(Boolean);
  const name = pp?.playlistInfo?.title || pp?.playlistInfo?.public_title || pp?.metaData?.title || '';
  return tracks.length ? { name, tracks } : null;
}

async function fetchQishuiPlaylistDetail(pid, cookie) {
  let best = { name: '', tracks: [] };

  // 1. Open Platform paginated playlist detail (handles large playlists cleanly up to 300 songs)
  try {
    let cursor = '0';
    let title = '';
    const out = [];
    const seen = new Set();
    for (let page = 0; page < 10 && out.length < 250; page++) {
      const d = await qishuiPlatform('/playlist/detail/', {
        playlist_id: String(pid), owner_id: '', count: 100, cursor: String(cursor), type: null
      });
      if (!title) title = d?.playlist?.base_info?.title || '';
      for (const e of (d.media_entities || [])) {
        const tr = e?.track_entity || e?.entity?.media?.track_entity || e;
        const n = normalizeTrack(tr);
        if (n && !seen.has(n.track_id)) { seen.add(n.track_id); out.push(n); }
      }
      const next = String(d.next_cursor ?? '');
      if (!d.has_more || !next || next === cursor) break;
      cursor = next;
    }
    if (out.length) best = { name: title, tracks: out };
  } catch (_) {}

  // 2. H5 Share Page SSR fallback (works for "My Likes" and public share playlists)
  if (!best.tracks.length) {
    try {
      const sr = await fetch(`https://music.douyin.com/qishui/share/playlist?playlist_id=${encodeURIComponent(pid)}`, {
        headers: { 'User-Agent': MOBILE_UA }
      });
      if (sr.ok) {
        const parsed = extractQishuiPlaylistFromHtml(await sr.text());
        if (parsed && parsed.tracks.length > best.tracks.length) best = parsed;
      }
    } catch (_) {}
  }

  // 3. Legacy Luna detail fallback
  if (!best.tracks.length) {
    try {
      const headers = { 'User-Agent': LUNA_UA, 'Content-Type': 'application/json' };
      if (cookie) headers.Cookie = cookie;
      const r = await fetch('https://beta-luna.douyin.com/luna/playlist/detail', {
        method: 'POST',
        headers,
        body: JSON.stringify({ playlist_id: String(pid), count: 80 })
      });
      if (r.ok) {
        const pj = await r.json();
        const tracks = (pj.media_resources || [])
          .map(it => normalizeTrack(it?.entity?.track_wrapper?.track || it?.entity?.track))
          .filter(Boolean);
        if (tracks.length > best.tracks.length) {
          best = { name: pj?.playlist?.title || best.name || '汽水音乐歌单', tracks };
        }
      }
    } catch (_) {}
  }

  return { name: best.name || '汽水音乐歌单', tracks: best.tracks };
}

async function fetchNeteaseWebSearch(keywords, limit = 10) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const qs = new URLSearchParams({ csrf_token: '', s: q, type: '1', offset: '0', total: 'true', limit: String(limit) });
  const r = await fetch(`https://music.163.com/api/search/get/web?${qs}`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
  });
  if (!r.ok) return [];
  const j = await r.json();
  const songs = (j && j.result && Array.isArray(j.result.songs)) ? j.result.songs : [];
  return songs.slice(0, limit).map(s => ({
    id: String(s.id),
    name: s.name || '未知曲目',
    artist: Array.isArray(s.artists) ? s.artists.map(a => a && a.name).filter(Boolean).join(' / ') : '未知歌手',
    album: (s.album && s.album.name) || '',
    cover: (s.album && s.album.picUrl) ? toHttps(s.album.picUrl) : '',
    duration: Math.round(Number(s.duration || 0) / 1000)
  }));
}

async function fetchNeteaseDirectUrl(id, quality = 'flac') {
  if (!id) return null;
  const chain = (quality === 'hires' || quality === 'flac')
    ? ['999000', '320000', '192000', '128000']
    : (quality === '320' ? ['320000', '128000'] : ['128000', '320000']);
  for (const br of chain) {
    try {
      const r = await fetch(`https://music.163.com/api/song/enhance/player/url?id=${encodeURIComponent(id)}&ids=${encodeURIComponent('[' + id + ']')}&br=${br}`, {
        headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
      });
      if (!r.ok) continue;
      const j = await r.json();
      const d = j?.data?.[0];
      if (d && d.url) {
        const brNum = Number(d.br || br) || Number(br);
        const isTrial = !!d.freeTrialInfo || (Number(d.time || 0) > 0 && Number(d.time || 0) <= 45000);
        const tag = isTrial
          ? '试听 30s'
          : (brNum >= 999000 ? 'Hi-Res FLAC' : (brNum >= 740000 ? '无损 FLAC' : (brNum >= 320000 ? '320k' : '128k')));
        return {
          url: toHttps(d.url),
          quality: tag,
          preview: isTrial,
          duration: Math.round(Number(d.time || 0) / 1000)
        };
      }
    } catch (_) {}
  }
  return null;
}

async function fetchNeteaseLyric(id) {
  if (!id) return '';
  const r = await fetch(`https://music.163.com/api/song/lyric?id=${encodeURIComponent(id)}&lv=1&kv=1&tv=-1`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
  });
  if (!r.ok) return '';
  const j = await r.json();
  return (j && j.lrc && j.lrc.lyric) || '';
}

async function fetchKugouSearch(keywords, limit = 10) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const p = new URLSearchParams({
    keyword: q, page: '1', pagesize: String(limit), platform: 'WebFilter',
    userid: '-1', clientver: '2000', iscorrection: '1', privilege_filter: '0', filter: '10'
  });
  const r = await fetch(`https://songsearch.kugou.com/song_search_v2?${p}`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.kugou.com/' }
  });
  if (!r.ok) return [];
  const j = await r.json();
  const lists = j?.data?.lists || [];
  return lists.slice(0, limit).map(s => ({
    hash: String(s.FileHash || ''),
    name: String(s.SongName || '未知曲目').replace(/<[^>]+>/g, ''),
    artist: String(s.SingerName || '未知歌手').replace(/<[^>]+>/g, ''),
    album: s.AlbumName || '',
    cover: s.Image ? toHttps(String(s.Image).replace('{size}', '400')) : '',
    duration: Number(s.Duration || 0),
    payType: Number(s.PayType || 0)
  })).filter(x => x.hash);
}

async function fetchKugouUrl(hash) {
  if (!hash) return null;
  const r = await fetch(`https://m.kugou.com/app/i/getSongInfo.php?cmd=playInfo&hash=${encodeURIComponent(hash)}`, {
    headers: { 'User-Agent': MOBILE_UA, Referer: 'https://www.kugou.com/' }
  });
  if (!r.ok) return null;
  const j = await r.json();
  if (!j?.url) return null;
  const br = Number(j.bitRate || j.bitrate || 0);
  const dur = Number(j.timeLength || j.time || 0);
  const isPreview = Number(j.privilege || 0) === 10 || Number(j.is_free_part || 0) === 1 || /_60s|preview/i.test(String(j.url));
  const kbps = br > 2000 ? Math.round(br / 1000) : Math.round(br);
  return {
    url: toHttps(j.url),
    quality: isPreview ? '试听' : (kbps >= 700 ? '无损 FLAC' : (kbps >= 300 ? '320k' : `${kbps || 128}k`)),
    preview: isPreview,
    duration: dur,
    cover: j.imgUrl ? toHttps(String(j.imgUrl).replace('{size}', '400')) : ''
  };
}

async function fetchAppleSearch(term, limit = 10, country = 'hk') {
  const q = String(term || '').trim();
  if (!q) return { resultCount: 0, results: [] };
  const tryCountries = country ? [country, 'us', 'tw'] : ['hk', 'us'];
  for (const c of [...new Set(tryCountries)]) {
    try {
      const qs = new URLSearchParams({ term: q, media: 'music', entity: 'song', limit: String(limit), country: c });
      const r = await fetch(`https://itunes.apple.com/search?${qs}`, { headers: { 'User-Agent': DESKTOP_UA } });
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j?.results) && j.results.length) return j;
      }
    } catch (_) {}
  }
  return { resultCount: 0, results: [] };
}

async function fetchQQPlaylist(id) {
  const u = `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${encodeURIComponent(id)}&format=json`;
  const r = await fetch(u, { headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://y.qq.com/' } });
  if (!r.ok) return { name: '', tracks: [] };
  const j = await r.json();
  const cd = (j.cdlist && j.cdlist[0]) || {};
  const tracks = (cd.songlist || []).map(s => ({
    mid: s.songmid || s.mid || '',
    name: s.songname || s.name || '',
    artist: Array.isArray(s.singer) ? s.singer.map(x => x.name).filter(Boolean).join(' / ') : '',
    album: s.albumname || '',
    cover: s.albummid ? `https://y.gtimg.cn/music/photo_new/T002R500x500M000${s.albummid}.jpg` : '',
    duration: Number(s.interval || 0)
  })).filter(x => x.name);
  return { name: cd.dissname || 'QQ 音乐歌单', tracks };
}

async function resolveShareLink(rawUrl) {
  let parsed;
  try { parsed = new URL(rawUrl); } catch (_) { return { error: 'Invalid url' }; }
  const h = parsed.hostname.toLowerCase();
  if (!ALLOWED_SHARE_HOSTS.some(d => h === d || h.endsWith('.' + d))) {
    return { error: 'Host not allowed' };
  }
  const r = await fetch(parsed.toString(), {
    headers: { 'User-Agent': MOBILE_UA },
    redirect: 'follow'
  });
  let finalUrl = r.url || parsed.toString();
  if (!/[?&#/](?:id|disstid|playlist_id)=(\d+)|\/playlist\/(\d+)/i.test(finalUrl)) {
    try {
      const html = await r.text();
      const urlHit = html.match(/https?:\/\/(?:music\.douyin\.com\/qishui\/share\/playlist|music\.163\.com\/[#\w/]*playlist|y\.qq\.com\/n\/ryqq\/playlist)[^"'\s<>\\]+/i);
      if (urlHit) {
        finalUrl = urlHit[0].replace(/\\u002F/gi, '/');
      } else {
        const pidHit = html.match(/(?:playlist_id|disstid)["':=\s\\u0026]+(\d{6,})/i);
        if (pidHit && /douyin|qishui/i.test(finalUrl + html)) {
          finalUrl = `https://music.douyin.com/qishui/share/playlist?playlist_id=${pidHit[1]}`;
        }
      }
    } catch (_) {}
  }
  return { finalUrl, status: r.status };
}

async function getBiliCookie() {
  if (biliBuvidCache && Date.now() - biliBuvidCache.at < 30 * 60 * 1000) return biliBuvidCache.cookie;
  try {
    const r = await fetch('https://api.bilibili.com/x/frontend/finger/spi', { headers: { 'User-Agent': DESKTOP_UA } });
    if (r.ok) {
      const j = await r.json();
      const b3 = j?.data?.b_3 || '';
      const b4 = j?.data?.b_4 || '';
      if (b3) {
        const cookie = `buvid3=${b3}; buvid4=${b4};`;
        biliBuvidCache = { cookie, at: Date.now() };
        return cookie;
      }
    }
  } catch (_) {}
  return 'buvid3=infoc;';
}

function parseBiliDur(s) {
  const parts = String(s || '').split(':').map(Number);
  if (parts.length === 2) return (parts[0] || 0) * 60 + (parts[1] || 0);
  if (parts.length === 3) return (parts[0] || 0) * 3600 + (parts[1] || 0) * 60 + (parts[2] || 0);
  return 0;
}

async function fetchBiliSearch(keywords, limit = 8) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const cookie = await getBiliCookie();
  const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(q)}&page=1&page_size=${Math.min(15, limit + 5)}`;
  const r = await fetch(url, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.bilibili.com/', Cookie: cookie }
  });
  if (!r.ok) return [];
  const j = await r.json();
  const rows = Array.isArray(j?.data?.result) ? j.data.result : [];
  return rows.map(v => {
    const dur = parseBiliDur(v.duration);
    const title = String(v.title || '').replace(/<[^>]+>/g, '').trim();
    const pic = v.pic ? toHttps(v.pic.startsWith('//') ? 'https:' + v.pic : v.pic) : '';
    return {
      bvid: String(v.bvid || ''),
      name: title,
      artist: String(v.author || 'Bilibili'),
      cover: pic,
      duration: dur
    };
  }).filter(x => x.bvid && x.duration >= 95 && x.duration <= 600).slice(0, limit);
}

async function fetchBiliAudio(bvid) {
  if (!bvid) return null;
  const cookie = await getBiliCookie();
  const vr = await fetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.bilibili.com/', Cookie: cookie }
  });
  if (!vr.ok) return null;
  const vj = await vr.json();
  const cid = vj?.data?.cid;
  const dur = Number(vj?.data?.duration || 0);
  if (!cid) return null;
  const pr = await fetch(`https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&fnval=16`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.bilibili.com/', Cookie: cookie }
  });
  if (!pr.ok) return null;
  const pj = await pr.json();
  const auds = Array.isArray(pj?.data?.dash?.audio) ? pj.data.dash.audio : [];
  if (!auds.length) return null;
  // Prefer AAC-LC 192k (30280) -> 132k (30232) -> 64k (30216); never FLAC/Dolby for universal iOS/Android playback
  const preferred = [30280, 30232, 30216];
  let chosen = null;
  for (const pid of preferred) {
    chosen = auds.find(a => Number(a.id) === pid);
    if (chosen) break;
  }
  chosen = chosen || auds[0];
  const allUrls = [chosen.baseUrl, chosen.base_url, ...(chosen.backupUrl || chosen.backup_url || [])].filter(Boolean);
  // Prefer official bilivideo.com CDN host over PCDN when available
  const bestRaw = allUrls.find(u => /bilivideo\.(?:com|cn)/i.test(u)) || allUrls[0] || '';
  if (!bestRaw) return null;
  const kbps = Math.round((Number(chosen.bandwidth || 192000)) / 1000);
  return {
    url: toHttps(bestRaw),
    quality: kbps >= 160 ? 'AAC 192k' : `AAC ${kbps || 128}k`,
    preview: false,
    duration: dur,
    cover: vj?.data?.pic ? toHttps(vj.data.pic) : ''
  };
}

async function handleMediaProxy(targetUrl, request) {
  let parsed;
  try { parsed = new URL(targetUrl); } catch (_) { return jsonRes({ error: 'Invalid url' }, 400); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !isAllowedMediaHost(parsed.hostname)) {
    return jsonRes({ error: 'Host not allowed' }, 403);
  }

  const reqHeaders = new Headers();
  const range = request.headers.get('Range');
  if (range) reqHeaders.set('Range', range);
  const isBili = /bilivideo|akamaized|mountaintoys/i.test(parsed.hostname);
  reqHeaders.set('User-Agent', isBili ? DESKTOP_UA : MOBILE_UA);
  if (isBili) {
    reqHeaders.set('Referer', 'https://www.bilibili.com/');
    reqHeaders.set('Origin', 'https://www.bilibili.com');
  }

  const upstream = await fetch(parsed.toString(), { headers: reqHeaders, redirect: 'follow' });
  const respHeaders = new Headers(CORS_HEADERS);
  for (const h of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges']) {
    const val = upstream.headers.get(h);
    if (val) respHeaders.set(h, val);
  }
  if (isBili && (!respHeaders.get('Content-Type') || /octet-stream/i.test(respHeaders.get('Content-Type')))) {
    respHeaders.set('Content-Type', 'audio/mp4');
  }
  return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
}

async function handleApkProxy(request) {
  const target = 'https://github.com/DoDoXo/NOIR-LUXE/releases/download/latest/NOIR-LUXE-android.apk';
  const reqHeaders = new Headers({ 'User-Agent': DESKTOP_UA });
  const range = request.headers.get('Range');
  if (range) reqHeaders.set('Range', range);
  const upstream = await fetch(target, { headers: reqHeaders, redirect: 'follow' });
  const respHeaders = new Headers(CORS_HEADERS);
  respHeaders.set('Content-Type', 'application/vnd.android.package-archive');
  respHeaders.set('Content-Disposition', 'attachment; filename="SONORA-android.apk"');
  respHeaders.set('Cache-Control', 'no-cache');
  for (const h of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
    const val = upstream.headers.get(h);
    if (val) respHeaders.set(h, val);
  }
  return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const cookie = request.headers.get('X-Qishui-Cookie') || env?.QISHUI_COOKIE || '';

    if (path === '/' || path === '/health') {
      return jsonRes({
        ok: true,
        service: 'sonora-worker',
        qishui: true,
        qishuiOpenSdk: true,
        bilibili: true,
        kugou: true,
        apple: true,
        netease: true,
        proxy: true
      });
    }
    if (path === '/bili-search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(12, Math.max(1, Number(url.searchParams.get('limit') || 6)));
      const cache = caches.default;
      const cacheKey = new Request(`https://cache.sonora.local/bili-search?${new URLSearchParams({ keywords, limit: String(limit) })}`);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const songs = await fetchBiliSearch(keywords, limit);
      const res = jsonRes({ code: 200, data: { songs } }, 200, 300);
      if (songs.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/bili-url') {
      const bvid = url.searchParams.get('bvid') || '';
      const data = await fetchBiliAudio(bvid);
      return jsonRes({ code: 200, data: data || { url: '', preview: false } });
    }
    if (path === '/netease-search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      const cache = caches.default;
      const cacheKey = new Request(`https://cache.sonora.local/netease-search?${new URLSearchParams({ keywords, limit: String(limit) })}`);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const songs = await fetchNeteaseWebSearch(keywords, limit);
      const res = jsonRes({ code: 200, data: { songs } }, 200, 300);
      if (songs.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/netease-url') {
      const id = url.searchParams.get('id') || '';
      const quality = url.searchParams.get('quality') || 'flac';
      const data = await fetchNeteaseDirectUrl(id, quality);
      return jsonRes({ code: 200, data: data || { url: '', preview: false } });
    }
    if (path === '/netease-lyric') {
      const id = url.searchParams.get('id') || '';
      const lrc = await fetchNeteaseLyric(id);
      return jsonRes({ code: 200, lrc });
    }
    if (path === '/kugou-search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      const cache = caches.default;
      const cacheKey = new Request(`https://cache.sonora.local/kugou-search?${new URLSearchParams({ keywords, limit: String(limit) })}`);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const songs = await fetchKugouSearch(keywords, limit);
      const res = jsonRes({ code: 200, data: { songs } }, 200, 300);
      if (songs.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/kugou-url') {
      const hash = url.searchParams.get('hash') || '';
      const data = await fetchKugouUrl(hash);
      return jsonRes({ code: 200, data: data || { url: '', preview: false } });
    }
    if (path === '/proxy') {
      const target = url.searchParams.get('url') || '';
      return handleMediaProxy(target, request);
    }
    if (path === '/apk/latest.apk') {
      return handleApkProxy(request);
    }
    if (path === '/apple-search') {
      const term = url.searchParams.get('term') || '';
      const limit = Math.min(25, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      const country = url.searchParams.get('country') || 'hk';
      const cache = caches.default;
      const cacheKey = new Request(`https://cache.sonora.local/apple?${new URLSearchParams({ term, limit: String(limit), country })}`);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const data = await fetchAppleSearch(term, limit, country);
      const res = jsonRes(data, 200, 600);
      if (data.results?.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/radio/tracks') {
      const count = Math.min(80, Math.max(1, Number(url.searchParams.get('count') || 20)));
      const cache = !cookie ? caches.default : null;
      const cacheKey = cache ? new Request(`https://cache.sonora.local/radio?count=${count <= 10 ? 10 : 40}`) : null;
      if (cache && cacheKey) {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
      }
      const tracks = await fetchDiscoverPlaylists(cookie, count <= 10 ? 2 : 3);
      const res = jsonRes({ code: 200, data: { tracks: tracks.slice(0, count) } }, 200, 300);
      if (cache && cacheKey && tracks.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/playlist/detail') {
      const pid = url.searchParams.get('playlist_id') || url.searchParams.get('id') || '';
      if (!pid) return jsonRes({ code: 400, error: 'Missing playlist_id' }, 400);
      const data = await fetchQishuiPlaylistDetail(pid, cookie);
      return jsonRes({ code: 200, data });
    }
    if (path === '/qq-playlist') {
      const id = url.searchParams.get('id') || '';
      if (!id) return jsonRes({ code: 400, error: 'Missing id' }, 400);
      const data = await fetchQQPlaylist(id);
      return jsonRes({ code: 200, data });
    }
    if (path === '/resolve-share') {
      const target = url.searchParams.get('url') || '';
      const out = await resolveShareLink(target);
      return jsonRes(out, out.error ? 400 : 200);
    }
    if (path === '/search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const cache = !cookie ? caches.default : null;
      const cacheKey = cache ? new Request(`https://cache.sonora.local/qs-search?${new URLSearchParams({ keywords })}`) : null;
      if (cache && cacheKey) {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
      }
      const tracks = await searchQishui(keywords, cookie);
      const res = jsonRes({ code: 200, data: { tracks } }, 200, 300);
      if (cache && cacheKey && tracks.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/download/url' || path === '/song/detail') {
      const trackId = url.searchParams.get('track_id') || '';
      const quality = url.searchParams.get('quality') || 'flac';
      const detail = await fetchTrackDetail(trackId, quality, cookie);
      return jsonRes({ code: 200, data: detail });
    }
    if (path === '/lyric') {
      const trackId = url.searchParams.get('track_id') || '';
      const detail = await fetchTrackDetail(trackId, 'flac', cookie);
      return jsonRes({ code: 200, data: { lrc: detail.lyric || '' } });
    }
    return jsonRes({ error: 'Not found' }, 404);
  }
};
