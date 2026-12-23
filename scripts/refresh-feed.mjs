/**
 * 声匣 · SONORA — 每日推荐预解析歌单快照生成器
 * 生成同源静态 feed_catalog.json（每条均为验证过的完整版直链 >= 75s，绝无 30s 试听），
 * 前端打开即 0ms 秒切，由 GitHub Actions 每 4 小时自动刷新。
 */
import fs from 'node:fs';
import path from 'node:path';

const WORKER = 'https://api.noirluxe.dpdns.org';
const JOOX_API = 'https://apicx.asia/api/joox_music';
const JOOX_TOKEN = 'f84ao9lMF_q7husBWRfgUw';
const KUWO_API = 'https://oiapi.net/api/Kuwo';
const QQ_LINK_API = 'https://api.vkeys.cn/music/tencent/song/link';
const QQ_SEARCH_API = 'https://api.vkeys.cn/v2/music/tencent';

const CURATED = [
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
  { title: '大鱼', artist: '周深', tag: '空灵天籁' },
  { title: '七里香', artist: '周杰伦', tag: '夏日限定' },
  { title: '孤勇者', artist: '陈奕迅', tag: '热歌必听' },
  { title: '江南', artist: '林俊杰', tag: '复古国风' },
  { title: '泡沫', artist: '邓紫棋', tag: '高音震撼' },
  { title: '夜曲', artist: '周杰伦', tag: '深夜氛围' },
  { title: '唯一', artist: '告五人', tag: '浪漫巡航' },
  { title: '春秋', artist: '张敬轩', tag: '粤语质感' },
  { title: '以后别做朋友', artist: '周兴哲', tag: '深情流行' },
  { title: '说谎', artist: '林宥嘉', tag: '都市伤感' },
  { title: '普通朋友', artist: '陶喆', tag: 'R&B 经典' },
  { title: '勇气', artist: '梁静茹', tag: '温暖治愈' },
  { title: '李白', artist: '李荣浩', tag: '轻快自在' },
  { title: '给我一个理由忘记', artist: 'A-Lin', tag: '实力唱将' }
];

function toHttps(u) {
  return u ? String(u).replace(/^http:\/\//i, 'https://') : '';
}

function parseDuration(v) {
  if (typeof v === 'number') return v > 10000 ? Math.round(v / 1000) : Math.round(v);
  const s = String(v || '').trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) return Math.round(Number(s));
  if (s.includes(':')) return s.split(':').reduce((a, x) => a * 60 + (Number(x) || 0), 0);
  return 0;
}

async function fetchJson(url, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}

function extractExpireAt(url) {
  const now = Math.floor(Date.now() / 1000);
  try {
    const u = new URL(url);
    for (const k of ['x-expires', 'expires', 'expire', 'e', 't']) {
      const raw = u.searchParams.get(k);
      if (!raw) continue;
      let num = Number(raw);
      if (Number.isNaN(num) && /^[0-9a-f]{8}$/i.test(raw)) num = parseInt(raw, 16);
      if (num > now + 600 && num < now + 86400 * 30) return Math.floor(num);
    }
  } catch (_) {}
  return now + 18000; // Default 5h validity (workflow runs every 4h)
}

async function probeAudio(url) {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  try {
    const r = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-1023', 'User-Agent': 'Mozilla/5.0' },
      signal: ctrl.signal,
      redirect: 'follow'
    });
    const ct = String(r.headers.get('content-type') || '').toLowerCase();
    const cr = String(r.headers.get('content-range') || '');
    const cl = Number(r.headers.get('content-length') || 0);
    let totalBytes = cl;
    const m = cr.match(/\/(\d+)$/);
    if (m) totalBytes = Number(m[1]);
    try { await r.body?.cancel(); } catch (_) {}
    if (!r.ok && r.status !== 206) return false;
    if (ct && /text\/|application\/json|application\/xml|text\/html/.test(ct)) return false;
    // Reject tiny < 1MB files which are almost certainly 30s VIP previews (full 3-4 min MP3/M4A is > 2MB)
    if (totalBytes > 0 && totalBytes < 1100000) return false;
    return true;
  } catch (_) {
    return false;
  } finally {
    clearTimeout(t);
  }
}

async function resolveViaJoox(item) {
  try {
    const q = `${item.title} ${item.artist}`;
    const p = new URLSearchParams({ msg: q, n: '1', token: JOOX_TOKEN, br: '4' });
    const d0 = await fetchJson(`${JOOX_API}?${p}`, 8000);
    const d = d0?.data || {};
    const links = d['播放链接'] || {};
    const order = ['MP3 320', 'AAC 192', 'MP3 128'];
    const picked = order.find(k => links[k]);
    const rawUrl = picked ? toHttps(links[picked]) : toHttps(d.url || '');
    const dur = parseDuration(d['时长'] || d.duration || 0);
    if (!rawUrl || /\.flac(\?|$)/i.test(rawUrl) || (dur > 0 && dur < 115)) return null;
    // Proxy HK JOOX MP3 through our Cloudflare Worker so Mainland China iOS/Android play without VPN!
    const proxiedUrl = `${WORKER}/proxy?url=${encodeURIComponent(rawUrl)}`;
    if (!(await probeAudio(proxiedUrl))) return null;
    return {
      source: 'joox',
      sourceId: String(d.songmid || d['歌曲ID'] || item.title),
      title: item.title,
      artist: item.artist,
      album: d['专辑'] || '',
      tag: item.tag,
      coverUrl: toHttps(d['专辑图片'] || d['封面'] || ''),
      duration: dur || 220,
      audioUrl: proxiedUrl,
      qualityTag: picked || '320k MP3',
      expireAt: extractExpireAt(rawUrl),
      meta: { provider: 'apicx', query: q, rank: 1 }
    };
  } catch (_) {
    return null;
  }
}

async function resolveViaQishuiSearch(item) {
  try {
    const q = `${item.title} ${item.artist}`;
    const s = await fetchJson(`${WORKER}/search?keywords=${encodeURIComponent(q)}`, 8000);
    const list = s?.data?.tracks || [];
    for (const tr of list.slice(0, 3)) {
      if (tr.duration && tr.duration < 115) continue;
      const d = await fetchJson(`${WORKER}/download/url?track_id=${encodeURIComponent(tr.track_id)}&quality=320`, 8000);
      const info = d?.data || {};
      if (!info.url || info.preview || (info.duration && info.duration < 115)) continue;
      const url = toHttps(info.url);
      if (!(await probeAudio(url))) continue;
      return {
        source: 'qishui',
        sourceId: String(tr.track_id),
        title: item.title,
        artist: item.artist,
        album: tr.album || '',
        tag: item.tag,
        coverUrl: toHttps(info.cover || tr.cover || ''),
        duration: Number(info.duration || tr.duration || 210),
        audioUrl: url,
        qualityTag: info.quality || '高音质',
        expireAt: extractExpireAt(url),
        meta: { trackId: String(tr.track_id) }
      };
    }
  } catch (_) {}
  return null;
}

async function resolveViaQQ(item) {
  try {
    const q = `${item.title} ${item.artist}`;
    const s = await fetchJson(`${QQ_SEARCH_API}?${new URLSearchParams({ word: q, num: '3' })}`, 7000);
    const rows = Array.isArray(s?.data) ? s.data : [];
    for (const row of rows.slice(0, 2)) {
      const mid = row.mid || '';
      if (!mid) continue;
      for (const qv of ['8', '6', '4']) {
        const d = await fetchJson(`${QQ_LINK_API}?${new URLSearchParams({ mid, quality: qv })}`, 6500);
        const info = d?.data;
        if (!info?.url || /试听/.test(String(info.message || '')) || /\/RS02/i.test(info.url) || /\.flac(\?|$)/i.test(info.url)) continue;
        const url = toHttps(info.url);
        const dur = parseDuration(row.interval || 0);
        if (dur > 0 && dur < 115) continue;
        if (!(await probeAudio(url))) continue;
        return {
          source: 'qq',
          sourceId: mid,
          title: item.title,
          artist: item.artist,
          album: row.album || '',
          tag: item.tag,
          coverUrl: toHttps(row.cover || ''),
          duration: dur || 220,
          audioUrl: url,
          qualityTag: String(info.kbps || '320k').replace(/kbps/i, 'k').trim(),
          expireAt: extractExpireAt(url),
          meta: { mid }
        };
      }
    }
  } catch (_) {}
  return null;
}

async function resolveViaKuwo(item) {
  try {
    const q = `${item.title} ${item.artist}`;
    const d0 = await fetchJson(`${KUWO_API}?${new URLSearchParams({ msg: q, n: '1', br: '5' })}`, 7000);
    const d = (d0 && d0.data && !Array.isArray(d0.data)) ? d0.data : d0;
    const rawUrl = d?.url || d?.play_url || '';
    if (!rawUrl || /\.ogg(\?|$)/i.test(rawUrl)) return null;
    const url = /^http:\/\//i.test(rawUrl) ? `${WORKER}/proxy?url=${encodeURIComponent(rawUrl)}` : rawUrl;
    if (!(await probeAudio(rawUrl))) return null;
    return {
      source: 'kuwo',
      sourceId: String(d?.rid || item.title),
      title: item.title,
      artist: item.artist,
      album: d?.album || '',
      tag: item.tag,
      coverUrl: toHttps(d?.picture || d?.pic || ''),
      duration: parseDuration(d?.duration || d?.time || 220) || 220,
      audioUrl: url,
      qualityTag: '320k MP3',
      expireAt: extractExpireAt(rawUrl),
      meta: { query: q, rank: 1 }
    };
  } catch (_) {}
  return null;
}

async function hydrateCover(track) {
  if (track.coverUrl) return track;
  try {
    const d = await fetchJson(`${WORKER}/apple-search?${new URLSearchParams({ term: `${track.title} ${track.artist}`, limit: '1', country: 'hk' })}`, 5000);
    const cov = d?.results?.[0]?.artworkUrl100;
    if (cov) track.coverUrl = toHttps(cov.replace('100x100', '600x600'));
  } catch (_) {}
  return track;
}

async function run() {
  const out = [];
  const seen = new Set();

  // 1. Resolve curated classics in batches of 4
  for (let i = 0; i < CURATED.length; i += 4) {
    const batch = CURATED.slice(i, i + 4);
    const settled = await Promise.all(batch.map(async item => {
      // Priority: 1. QQ direct Mainland China HTTPS MP3 -> 2. Worker-proxied JOOX MP3 320 -> 3. Qishui full track (deleted dead Kuwo 410)
      const hit = (await resolveViaQQ(item))
        || (await resolveViaJoox(item))
        || (await resolveViaQishuiSearch(item));
      if (!hit) return null;
      return hydrateCover(hit);
    }));
    for (const h of settled) {
      if (h && !seen.has(h.title + '|' + h.artist)) {
        seen.add(h.title + '|' + h.artist);
        out.push(h);
        console.log(`✓ [${h.source}] ${h.title} - ${h.artist} (${h.duration}s, ${h.qualityTag})`);
      }
    }
  }

  // 2. Supplement with live Qishui feed tracks (full-length only) if < 24 tracks
  if (out.length < 24) {
    try {
      const r = await fetchJson(`${WORKER}/radio/tracks?count=16`, 9000);
      const feed = r?.data?.tracks || [];
      for (const tr of feed) {
        if (out.length >= 24) break;
        const name = String(tr.name || '').trim();
        const artist = String(tr.artist || '').trim();
        if (!name || /[\u0400-\u04FF\u0600-\u06FF]|骂我|玩不起|DJ版|喊麦|土嗨/i.test(`${name} ${artist}`)) continue;
        const key = `${name}|${artist}`;
        if (seen.has(key) || (tr.duration && tr.duration < 115)) continue;
        try {
          const d = await fetchJson(`${WORKER}/download/url?track_id=${encodeURIComponent(tr.track_id)}&quality=320`, 7000);
          const info = d?.data || {};
          if (!info.url || info.preview || (info.duration && info.duration < 115)) continue;
          const url = toHttps(info.url);
          if (!(await probeAudio(url))) continue;
          seen.add(key);
          out.push({
            source: 'qishui',
            sourceId: String(tr.track_id),
            title: tr.name,
            artist: tr.artist,
            album: tr.album || '',
            tag: '汽水精选',
            coverUrl: toHttps(info.cover || tr.cover || ''),
            duration: Number(info.duration || tr.duration || 210),
            audioUrl: url,
            qualityTag: info.quality || '高音质',
            expireAt: extractExpireAt(url),
            meta: { trackId: String(tr.track_id) }
          });
          console.log(`✓ [qishui-feed] ${tr.name} - ${tr.artist} (${info.duration || tr.duration}s)`);
        } catch (_) {}
      }
    } catch (_) {}
  }

  if (out.length < 4) {
    console.error(`Only resolved ${out.length} tracks; keeping existing feed_catalog.json if present.`);
    process.exit(fs.existsSync(path.join(process.cwd(), 'feed_catalog.json')) ? 0 : 1);
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    count: out.length,
    tracks: out
  };
  const dest = path.join(process.cwd(), 'feed_catalog.json');
  fs.writeFileSync(dest, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`\nSaved ${out.length} verified full-length tracks to feed_catalog.json`);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
