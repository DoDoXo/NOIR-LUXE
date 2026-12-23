/**
 * NOIR LUXE · Cloudflare Worker 聚合代理（完全免费额度内运行）
 * 1. 汽水音乐接口转发（/search, /radio/tracks, /download/url, /song/detail, /lyric）
 * 2. 酷我/HTTP 音频流 HTTPS 跨域代理（/proxy?url=...），支持 Range 断点续传与进度拖动
 *
 * 部署方式：Cloudflare Dashboard -> Workers & Pages -> Create Worker -> 粘贴本代码 -> Deploy
 * 可选环境变量：QISHUI_COOKIE（若填写汽水网页版 sessionid Cookie，可解锁完整汽水账号搜歌）
 */

const LUNA_UA = 'Luna/19.1.0 Android';
const LUNA_PC_UA = 'LunaPC/3.0.0(290101097)';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const ALLOWED_MEDIA_HOSTS = [
  'kuwo.cn',
  'sycdn.kuwo.cn',
  'music.126.net',
  'qqmusic.qq.com',
  'joox.com',
  'douyinvod.com',
  'byteimg.com',
  'snssdk.com',
  'mzstatic.com'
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

function jsonRes(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS_HEADERS }
  });
}

function isAllowedMediaHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return ALLOWED_MEDIA_HOSTS.some(d => h === d || h.endsWith('.' + d));
}

function coverUrl(info) {
  if (!info) return '';
  if (typeof info === 'string') return info.replace(/^http:\/\//i, 'https://');
  const urls = info.urls || info.url_list || [];
  const base = urls[0] || '';
  const uri = info.uri || '';
  const raw = (base && uri && !base.includes(uri)) ? `${base}${uri}~c5_720x720.jpeg` : base;
  return String(raw || '').replace(/^http:\/\//i, 'https://');
}

function normalizeTrack(tr) {
  if (!tr || !tr.id) return null;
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

async function fetchDiscoverPlaylists(cookie, maxPlaylists = 4) {
  const headers = { 'User-Agent': LUNA_UA, 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const r = await fetch('https://beta-luna.douyin.com/luna/discover/mix', {
    method: 'POST',
    headers,
    body: JSON.stringify({ count: 8 })
  });
  if (!r.ok) return [];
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
  const tracks = [];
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
    cover: (s.album && s.album.picUrl) ? String(s.album.picUrl).replace(/^http:\/\//i, 'https://') : '',
    duration: Math.round(Number(s.duration || 0) / 1000)
  }));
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

async function searchQishui(keywords, cookie) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const out = [];

  if (cookie) {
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
            const tr = item?.entity?.track || item?.entity?.track_wrapper?.track || item?.track;
            const n = normalizeTrack(tr);
            if (n) out.push(n);
          }
        }
      }
    } catch (_) {}
  }

  if (!out.length) {
    try {
      const headers = { 'User-Agent': LUNA_UA, 'Content-Type': 'application/json' };
      if (cookie) headers.Cookie = cookie;
      const r = await fetch('https://beta-luna.douyin.com/luna/search/block', {
        method: 'POST',
        headers,
        body: JSON.stringify({ q, search_method: 'input', count: 15, cursor: '0' })
      });
      if (r.ok) {
        const j = await r.json();
        for (const g of (j.result_groups || [])) {
          for (const item of (g.data || [])) {
            const n = normalizeTrack(item?.entity?.track);
            if (n) out.push(n);
          }
        }
      }
    } catch (_) {}
  }

  // 无 Cookie 且 search/block 被风控返回空时，从汽水发现页歌单里匹配同关键词曲目
  if (!out.length) {
    const discover = await fetchDiscoverPlaylists(cookie);
    const low = q.toLowerCase();
    for (const t of discover) {
      if (t.name.toLowerCase().includes(low) || t.artist.toLowerCase().includes(low)) out.push(t);
    }
  }
  return out.slice(0, 15);
}

async function fetchTrackDetail(trackId, quality, cookie) {
  const headers = { 'User-Agent': DESKTOP_UA };
  if (cookie) headers.Cookie = cookie;
  const r = await fetch(`https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(trackId)}&device_platform=web`, { headers });
  if (r.ok) {
    const j = await r.json();
    const lrc = j?.lyric?.content || '';
    const vmRaw = j?.track_player?.video_model;
    if (vmRaw) {
      try {
        const vm = JSON.parse(vmRaw);
        const list = (vm.video_list || []).filter(v => v.main_url || v.backup_url);
        const pref = (quality === 'hires' || quality === 'flac')
          ? ['spatial', 'lossless', 'highest', 'higher', 'medium']
          : (quality === '320' ? ['highest', 'higher', 'medium'] : ['higher', 'medium', 'highest']);
        let chosen = null;
        for (const p of pref) {
          chosen = list.find(v => String(v?.video_meta?.quality || '').toLowerCase() === p);
          if (chosen) break;
        }
        chosen = chosen || list[list.length - 1];
        if (chosen) {
          const br = Number(chosen?.video_meta?.bitrate || 0);
          const kbps = br > 2000 ? Math.round(br / 1000) : Math.round(br);
          const qName = String(chosen?.video_meta?.vtype || 'm4a').toUpperCase();
          return {
            url: (chosen.main_url || chosen.backup_url || '').replace(/^http:\/\//i, 'https://'),
            lyric: lrc,
            quality: kbps >= 700 ? `无损 ${kbps}k` : `${qName} ${kbps || 128}k`
          };
        }
      } catch (_) {}
    }
    if (lrc) return { url: '', lyric: lrc, quality: '' };
  }

  // Fallback: mobile share page
  const sr = await fetch(`https://music.douyin.com/qishui/share/track?track_id=${encodeURIComponent(trackId)}`, {
    headers: { 'User-Agent': MOBILE_UA }
  });
  if (sr.ok) {
    const html = await sr.text();
    const m = html.match(/<script[^>]*id="__MODERN_ROUTER_DATA__"[^>]*>([\s\S]*?)<\/script>/);
    if (m) {
      try {
        const rd = JSON.parse(m[1]);
        for (const node of Object.values(rd.loaderData || {})) {
          const opt = node?.audioWithLyricsOption;
          if (opt?.url) {
            return {
              url: String(opt.url).replace(/^http:\/\//i, 'https://'),
              lyric: opt.lyric?.content || opt.lyric?.lrc || '',
              quality: 'AAC 256k'
            };
          }
        }
      } catch (_) {}
    }
  }
  return { url: '', lyric: '', quality: '' };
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
      const raw = html.slice(jsonStart, end).trim().replace(/;+$/, '');
      try {
        const rd = JSON.parse(raw);
        const pp = rd?.loaderData?.playlist_page;
        const medias = Array.isArray(pp?.medias) ? pp.medias : [];
        const tracks = medias.map(m => normalizeTrack(m?.entity?.track || m?.entity?.track_wrapper?.track)).filter(Boolean);
        const name = pp?.playlistInfo?.title || pp?.metaData?.title || '';
        if (tracks.length) return { name, tracks };
      } catch (_) {}
    }
  }
  return null;
}

async function fetchQishuiPlaylistDetail(pid, cookie) {
  let best = { name: '', tracks: [] };
  // 1. Try H5 share page SSR data first (not subject to overseas API 1-track preview limit)
  try {
    const sr = await fetch(`https://music.douyin.com/qishui/share/playlist?playlist_id=${encodeURIComponent(pid)}`, {
      headers: { 'User-Agent': MOBILE_UA }
    });
    if (sr.ok) {
      const parsed = extractQishuiPlaylistFromHtml(await sr.text());
      if (parsed && parsed.tracks.length) best = parsed;
    }
  } catch (_) {}

  // 2. Also query Luna detail API and take whichever returns more tracks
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
      } else if (!best.name && pj?.playlist?.title) {
        best.name = pj.playlist.title;
      }
    }
  } catch (_) {}

  return { name: best.name || '汽水音乐歌单', tracks: best.tracks };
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

async function handleMediaProxy(targetUrl, request) {
  let parsed;
  try { parsed = new URL(targetUrl); } catch (_) { return jsonRes({ error: 'Invalid url' }, 400); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !isAllowedMediaHost(parsed.hostname)) {
    return jsonRes({ error: 'Host not allowed' }, 403);
  }

  const reqHeaders = new Headers();
  const range = request.headers.get('Range');
  if (range) reqHeaders.set('Range', range);
  reqHeaders.set('User-Agent', MOBILE_UA);

  const upstream = await fetch(parsed.toString(), { headers: reqHeaders, redirect: 'follow' });
  const respHeaders = new Headers(CORS_HEADERS);
  for (const h of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges']) {
    const val = upstream.headers.get(h);
    if (val) respHeaders.set(h, val);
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
  respHeaders.set('Content-Disposition', 'attachment; filename="NOIR-LUXE-android.apk"');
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
      return jsonRes({ ok: true, service: 'noir-luxe-worker', qishui: true, apple: true, netease: true, proxy: true });
    }
    if (path === '/netease-search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      const cache = caches.default;
      const cacheKey = new Request(`https://cache.noir-luxe.local/netease-search?${new URLSearchParams({ keywords, limit: String(limit) })}`);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const songs = await fetchNeteaseWebSearch(keywords, limit);
      const res = new Response(JSON.stringify({ code: 200, data: { songs } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', ...CORS_HEADERS }
      });
      if (songs.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/netease-lyric') {
      const id = url.searchParams.get('id') || '';
      const lrc = await fetchNeteaseLyric(id);
      return jsonRes({ code: 200, lrc });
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
      const cacheKey = new Request(`https://cache.noir-luxe.local/apple?${new URLSearchParams({ term, limit: String(limit), country })}`);
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const data = await fetchAppleSearch(term, limit, country);
      const res = new Response(JSON.stringify(data), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=600', ...CORS_HEADERS }
      });
      if (data.results?.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, res.clone()));
      return res;
    }
    if (path === '/radio/tracks') {
      const count = Math.min(80, Math.max(1, Number(url.searchParams.get('count') || 20)));
      const cache = !cookie ? caches.default : null;
      const cacheKey = cache ? new Request(`https://cache.noir-luxe.local/radio?count=${count <= 10 ? 10 : 40}`) : null;
      if (cache && cacheKey) {
        const cached = await cache.match(cacheKey);
        if (cached) return cached;
      }
      const tracks = await fetchDiscoverPlaylists(cookie, count <= 10 ? 2 : 4);
      const res = new Response(JSON.stringify({ code: 200, data: { tracks: tracks.slice(0, count) } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=300', ...CORS_HEADERS }
      });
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
      const keywords = url.searchParams.get('keywords') || '';
      const tracks = await searchQishui(keywords, cookie);
      return jsonRes({ code: 200, data: { tracks } });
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
