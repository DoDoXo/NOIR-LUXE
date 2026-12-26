/**
 * 声匣 · SONORA — Cloudflare Worker 安全聚合代理（完全免费额度内运行）
 * 1. 汽水音乐开放平台（BYD LunaOpenSDK 免 Cookie 全曲库检索 / 推荐流 / 分页歌单 / 分享页直链+歌词+试听识别 / qs.91lx.cn 兜底）
 * 2. JOOX 服务端代理（/joox-search, /joox-url，使用 Cloudflare Secret `env.JOOX_TOKEN`，前端零明文 Token）
 * 3. 网易云 / QQ 歌单 / Apple 搜索 / Bilibili 兜底 / 每日推荐快照边缘缓存（/feed-catalog）
 * 4. 四套严格隔离白名单 + 逐跳手动重定向验证 + 精确 CORS + 轻量限流 + 安全响应头 + 真实 /health 探活
 */

export const WORKER_VERSION = '2026.12.26.9';

const LUNA_UA = 'Luna/19.1.0 Android';
const LUNA_PC_UA = 'LunaPC/3.0.0(290101097)';
const QISHUI_CAR_UA = 'com.luna.music.car/1.1.33';
const QISHUI_OPEN_UA = 'LunaOpenSDK/1.0.10';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const MOBILE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

const QISHUI_API_BASE = 'https://open.douyin.com/api/luna/v1/platform';
const QISHUI_TOKEN_BASE = 'https://open.qishui.com/api/luna/v1/platform';
const QISHUI_ALT_BASE = 'https://qs.91lx.cn/';
const JOOX_UPSTREAM_API = 'https://apicx.asia/api/joox_music';
const FEED_SNAPSHOT_PRIMARY_URL = 'https://raw.githubusercontent.com/DoDoXo/NOIR-LUXE/feed-snapshots/feed_catalog.json';
const FEED_SNAPSHOT_FALLBACK_URL = 'https://raw.githubusercontent.com/DoDoXo/NOIR-LUXE/main/feed_catalog.json';
const APK_LATEST_URL = 'https://github.com/DoDoXo/NOIR-LUXE/releases/download/latest/NOIR-LUXE-android.apk';

const QISHUI_DEVICE_ID = '7382910461829304751';
const QISHUI_OPEN_COMMON = {
  aid: '765213', app_id: '765213', app_name: 'byte_autoservice_lite',
  version_code: '100010', version_name: '1.0.10', channel: 'bydSong',
  sdk_aid: '753999', caller_name: 'luna_open_sdk', sdk_version_code: '100000100',
  sdk_version_name: '0.0.1', sdk_channel: 'Test',
  vehicle_type: 'BYD', device_brand: 'BYD', device_type: 'BYD',
  device_platform: 'android', resolution: '1920x1080', os_version: '13', ac: 'wifi'
};

// =========================================================================
// 1. STRICT ISOLATED HOST ALLOWLISTS (4 separate surfaces, zero overlap leaks)
// =========================================================================

// Surface 1: Media Proxy (/proxy?url=...) — strictly verified CDN patterns for active sources only.
// Explicitly excludes akamaized.net, mountaintoys.cn, kuwo.cn, kugou.com/net/kgimg.com.
export const MEDIA_PROXY_HOSTS = [
  /^m\d{1,4}[a-z]?\.music\.126\.net$/,
  /^p\d{1,4}\.music\.126\.net$/,
  /^music\.126\.net$/,
  /^[a-z0-9-]+\.stream\.qqmusic\.qq\.com$/,
  /^aqqmusic\.tc\.qq\.com$/,
  /^y\.gtimg\.cn$/,
  /^y\.qq\.com$/,
  /^[a-z0-9-]+\.stream\.music\.joox\.com$/,
  /^[a-z0-9-]+\.music\.joox\.com$/,
  /^stream\.joox\.com$/,
  /^image\.joox\.com$/,
  /^[a-z0-9-]+\.douyinvod\.com$/,
  /^[a-z0-9-]+\.douyinpic\.com$/,
  /^[a-z0-9-]+\.byteimg\.com$/,
  /^[a-z0-9-]+\.snssdk\.com$/,
  /^audio-ssl\.itunes\.apple\.com$/,
  /^[a-z0-9-]+\.mzstatic\.com$/,
  /^[a-z0-9-]+\.bilivideo\.(?:com|cn)$/
];

// Surface 2: Initial share URLs accepted by /resolve-share
export const SHARE_RESOLVE_HOSTS = new Set([
  '163cn.tv',
  'music.163.com',
  'y.music.163.com',
  'm.music.163.com',
  'c6.y.qq.com',
  'i.y.qq.com',
  'y.qq.com',
  'qishui.douyin.com',
  'music.douyin.com',
  'beta-luna.douyin.com',
  'v.douyin.com',
  'www.douyin.com',
  'douyin.com'
]);

// Surface 3: Redirect targets allowed during /resolve-share hop validation
export const SHARE_REDIRECT_HOSTS = new Set([
  ...SHARE_RESOLVE_HOSTS,
  'c.y.qq.com',
  't.y.qq.com',
  'www.iesdouyin.com',
  'iesdouyin.com',
  'm.douyin.com',
  'luna.douyin.com',
  'open.douyin.com',
  'open.qishui.com'
]);

// Surface 4: APK download & redirect hosts for /apk/latest.apk
export const APK_DOWNLOAD_HOSTS = new Set([
  'github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'github-releases.githubusercontent.com'
]);

export const ALLOWED_ORIGINS = new Set([
  'https://noirluxe.dpdns.org',
  'https://www.noirluxe.dpdns.org'
]);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Content-Security-Policy-Report-Only': "default-src 'none'; frame-ancestors 'none'",
  'Vary': 'Origin'
};

const SENSITIVE_FORWARD_HEADERS = [
  'authorization',
  'proxy-authorization',
  'cookie',
  'x-qishui-cookie',
  'x-forwarded-for',
  'cf-connecting-ip',
  'x-real-ip'
];

// =========================================================================
// 2. URL NORMALIZATION, SSRF BOUNDARY VALIDATION & SAFE MANUAL REDIRECTS
// =========================================================================

function isIpOrPrivateHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  // IPv6 literal or IPv4-mapped IPv6
  if (h.includes(':') || h.startsWith('[') || h.endsWith(']')) return true;
  // IPv4 dotted decimal / octal / hex or numeric integer host
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(h)) return true;
  if (/^\d+$/.test(h)) return true;
  if (/^0x[0-9a-f]+$/i.test(h)) return true;
  if (/^(?:0x[0-9a-f]+|0[0-7]+|\d+)(?:\.(?:0x[0-9a-f]+|0[0-7]+|\d+)){1,3}$/i.test(h)) return true;
  return false;
}

export function normalizeHostname(rawHostname) {
  let h = String(rawHostname || '').trim().toLowerCase();
  if (!h) return '';
  // Reject double trailing dots or leading dots or non-ASCII / percent encoding / whitespace
  if (h.startsWith('.') || h.includes('..') || /[^\x21-\x7e]/.test(h) || /[%@\s\\/]/.test(h)) return '';
  if (h.endsWith('.')) h = h.slice(0, -1);
  if (!h || h.endsWith('.')) return '';
  // Reject IDN punycode labels
  if (h.split('.').some(lbl => !lbl || lbl.startsWith('xn--') || lbl.startsWith('-') || lbl.endsWith('-') || !/^[a-z0-9-]+$/.test(lbl))) {
    return '';
  }
  return h;
}

export function isAllowedMediaHost(hostname) {
  const h = normalizeHostname(hostname);
  if (!h || isIpOrPrivateHost(h)) return false;
  return MEDIA_PROXY_HOSTS.some(re => re.test(h));
}

export function isAllowedShareHost(hostname) {
  const h = normalizeHostname(hostname);
  if (!h || isIpOrPrivateHost(h)) return false;
  return SHARE_RESOLVE_HOSTS.has(h);
}

export function isAllowedShareRedirectHost(hostname) {
  const h = normalizeHostname(hostname);
  if (!h || isIpOrPrivateHost(h)) return false;
  return SHARE_REDIRECT_HOSTS.has(h);
}

export function isAllowedApkHost(hostname) {
  const h = normalizeHostname(hostname);
  if (!h || isIpOrPrivateHost(h)) return false;
  return APK_DOWNLOAD_HOSTS.has(h);
}

export function validateSafeTargetUrl(rawUrl, hostValidator, options = {}) {
  const allowHttp = !!options.allowHttp;
  if (typeof rawUrl !== 'string') return { ok: false, status: 400, error: 'Invalid url' };
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 4096 || /[\u0000-\u001f\u007f\s]/.test(trimmed)) {
    return { ok: false, status: 400, error: 'Invalid url' };
  }
  // Inspect raw authority before WHATWG URL parsing to reject sneaky backslashes, non-ASCII, or raw @/ports
  const protoMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\/([^/?#]*)/);
  if (!protoMatch) return { ok: false, status: 400, error: 'Invalid url' };
  const rawProto = protoMatch[1].toLowerCase() + ':';
  const rawAuthority = protoMatch[2];
  if (rawAuthority.includes('\\')) return { ok: false, status: 400, error: 'Invalid authority' };
  if (rawAuthority.includes('@')) return { ok: false, status: 403, error: 'Userinfo not allowed' };
  if (/[^\x20-\x7e]/.test(rawAuthority)) return { ok: false, status: 403, error: 'Non-ASCII host not allowed' };

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch (_) {
    return { ok: false, status: 400, error: 'Invalid url' };
  }

  if (parsed.protocol !== 'https:' && !(allowHttp && parsed.protocol === 'http:')) {
    return { ok: false, status: 403, error: 'Only https protocol is allowed' };
  }
  if (rawProto !== parsed.protocol) {
    return { ok: false, status: 400, error: 'Protocol mismatch' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, status: 403, error: 'Userinfo not allowed' };
  }
  // Reject any non-standard port (URL normalizes :443 for https to ''; also reject explicit :443/:80 ambiguity? Allow standard default only)
  if (parsed.port !== '') {
    return { ok: false, status: 403, error: 'Non-standard port not allowed' };
  }
  // Also catch explicit non-empty port in raw authority if not standard :443 (for https)
  const rawPortMatch = rawAuthority.match(/:(\d+)$/);
  if (rawPortMatch && !((parsed.protocol === 'https:' && rawPortMatch[1] === '443') || (allowHttp && parsed.protocol === 'http:' && rawPortMatch[1] === '80'))) {
    return { ok: false, status: 403, error: 'Non-standard port not allowed' };
  }

  const rawHost = parsed.hostname;
  if (isIpOrPrivateHost(rawHost)) {
    return { ok: false, status: 403, error: 'IP or private host not allowed' };
  }
  const hostname = normalizeHostname(rawHost);
  if (!hostname || isIpOrPrivateHost(hostname)) {
    return { ok: false, status: 403, error: 'Host not allowed' };
  }
  if (typeof hostValidator === 'function' && !hostValidator(hostname)) {
    return { ok: false, status: 403, error: 'Host not allowed' };
  }

  parsed.hostname = hostname;
  return { ok: true, url: parsed.toString(), hostname, parsed };
}

export class SafeFetchError extends Error {
  constructor(code, status, message) {
    super(message || code);
    this.name = 'SafeFetchError';
    this.code = code;
    this.status = status;
  }
}

export async function safeFetchWithRedirects(rawUrl, hostValidator, init = {}, opts = {}) {
  const maxHops = Number.isInteger(opts.maxHops) ? opts.maxHops : 5;
  const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 10000;
  const redirectHostValidator = typeof opts.redirectHostValidator === 'function' ? opts.redirectHostValidator : hostValidator;
  const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : fetch;
  const allowHttp = !!opts.allowHttp;

  const visited = new Set();
  let currentUrl = rawUrl;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    for (let hop = 0; hop <= maxHops; hop++) {
      const validator = hop === 0 ? hostValidator : redirectHostValidator;
      const check = validateSafeTargetUrl(currentUrl, validator, { allowHttp });
      if (!check.ok) {
        throw new SafeFetchError('HOST_NOT_ALLOWED', check.status || 403, check.error || 'Host not allowed');
      }
      if (visited.has(check.url)) {
        throw new SafeFetchError('REDIRECT_LOOP', 400, 'Redirect loop detected');
      }
      visited.add(check.url);

      const hopHeaders = new Headers(init.headers || undefined);
      if (hop > 0) {
        for (const h of SENSITIVE_FORWARD_HEADERS) hopHeaders.delete(h);
      }

      let res;
      try {
        res = await fetchImpl(check.url, {
          ...init,
          headers: hopHeaders,
          redirect: 'manual',
          signal: ctrl.signal
        });
      } catch (err) {
        if (err && err.name === 'AbortError') {
          throw new SafeFetchError('UPSTREAM_TIMEOUT', 504, 'Upstream request timed out');
        }
        throw new SafeFetchError('UPSTREAM_FETCH_ERROR', 502, err?.message || 'Upstream fetch failed');
      }

      if (res && [301, 302, 303, 307, 308].includes(res.status)) {
        const location = res.headers?.get?.('location') || res.headers?.get?.('Location') || '';
        try { await res.body?.cancel?.(); } catch (_) {}
        if (!location) {
          throw new SafeFetchError('INVALID_REDIRECT', 502, 'Redirect missing Location header');
        }
        if (hop >= maxHops) {
          throw new SafeFetchError('TOO_MANY_REDIRECTS', 508, `Exceeded maximum redirects (${maxHops})`);
        }
        try {
          currentUrl = new URL(location, check.url).toString();
        } catch (_) {
          throw new SafeFetchError('INVALID_REDIRECT', 502, 'Invalid redirect Location URL');
        }
        continue;
      }

      return { response: res, finalUrl: check.url, hops: hop };
    }
    throw new SafeFetchError('TOO_MANY_REDIRECTS', 508, `Exceeded maximum redirects (${maxHops})`);
  } finally {
    clearTimeout(timer);
  }
}

// =========================================================================
// 3. EXACT CORS, SECURITY HEADERS & LIGHTWEIGHT PER-ISOLATE RATE LIMITING
// =========================================================================

export function buildCorsHeaders(request) {
  const headers = { ...SECURITY_HEADERS };
  const origin = request?.headers?.get?.('Origin') || '';
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Range, X-Qishui-Cookie';
    headers['Access-Control-Expose-Headers'] = 'Content-Length, Content-Range, Content-Type, Accept-Ranges, Retry-After';
    headers['Access-Control-Max-Age'] = '600';
  }
  return headers;
}

function jsonRes(request, data, status = 200, maxAge = 0, extraHeaders = null) {
  const headers = new Headers(buildCorsHeaders(request));
  headers.set('Content-Type', 'application/json; charset=utf-8');
  if (maxAge > 0) headers.set('Cache-Control', `public, max-age=${maxAge}`);
  else headers.set('Cache-Control', 'no-store');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) headers.set(k, String(v));
  }
  return new Response(JSON.stringify(data), { status, headers });
}

const rateLimitStore = new Map();
const RATE_LIMIT_MAX_KEYS = 2000;

export function resetRateLimitStore() {
  rateLimitStore.clear();
}

export function checkRateLimit(bucketKey, limit = 90, windowMs = 60000, now = Date.now()) {
  let rec = rateLimitStore.get(bucketKey);
  if (!rec || now >= rec.resetAt) {
    if (rateLimitStore.size >= RATE_LIMIT_MAX_KEYS) {
      const oldestKey = rateLimitStore.keys().next().value;
      rateLimitStore.delete(oldestKey);
    }
    rec = { count: 0, resetAt: now + windowMs };
    rateLimitStore.set(bucketKey, rec);
  }
  rec.count += 1;
  const remaining = Math.max(0, limit - rec.count);
  const retryAfter = Math.max(1, Math.ceil((rec.resetAt - now) / 1000));
  return {
    allowed: rec.count <= limit,
    remaining,
    retryAfter,
    limit
  };
}

function enforceRateLimit(request, path) {
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() || 'anonymous';
  let bucket = 'api';
  let limit = 90;
  if (path === '/proxy') { bucket = 'proxy'; limit = 180; }
  else if (path === '/apk/latest.apk') { bucket = 'apk'; limit = 20; }
  else if (path === '/health' || path === '/') { bucket = 'health'; limit = 60; }
  const res = checkRateLimit(`${bucket}:${ip}`, limit, 60000);
  if (!res.allowed) {
    return jsonRes(request, { error: 'Rate limit exceeded', code: 429, retryAfter: res.retryAfter }, 429, 0, {
      'Retry-After': String(res.retryAfter)
    });
  }
  return null;
}

// =========================================================================
// 4. TIMED FETCH HELPERS & UTILITIES
// =========================================================================

async function timedFetch(url, init = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

function makeUuid() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function randomNonce() {
  const arr = new Uint16Array(1);
  crypto.getRandomValues(arr);
  return String((arr[0] % 65535) + 1);
}

function toHttps(u) {
  return u ? String(u).replace(/^http:\/\//i, 'https://') : '';
}

function toAbs(u, base) {
  if (!u) return '';
  try { return new URL(String(u), base).href; } catch (_) { return String(u); }
}

function parseDuration(v) {
  if (typeof v === 'number') return v > 10000 ? Math.round(v / 1000) : Math.round(v);
  const s = String(v || '').trim();
  if (!s) return 0;
  if (/^\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    return n > 10000 ? Math.round(n / 1000) : Math.round(n);
  }
  if (s.includes(':')) return s.split(':').reduce((a, x) => a * 60 + (Number(x) || 0), 0);
  return 0;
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

function getEdgeCache() {
  try {
    return (typeof caches !== 'undefined' && caches.default) ? caches.default : null;
  } catch (_) {
    return null;
  }
}

async function cachedJsonResponse(request, ctx, cacheUrl, ttlSec, fetcher, shouldCache) {
  const cache = getEdgeCache();
  const cacheKey = cache ? new Request(cacheUrl, { method: 'GET' }) : null;
  if (cache && cacheKey) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const body = await hit.text();
        const headers = new Headers(buildCorsHeaders(request));
        headers.set('Content-Type', 'application/json; charset=utf-8');
        headers.set('Cache-Control', `public, max-age=${ttlSec}`);
        return new Response(body, { status: hit.status, headers });
      }
    } catch (_) {}
  }
  const data = await fetcher();
  const res = jsonRes(request, data, 200, ttlSec);
  if (cache && cacheKey && (!shouldCache || shouldCache(data)) && ctx?.waitUntil) {
    const cacheHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${ttlSec}` });
    ctx.waitUntil(cache.put(cacheKey, new Response(JSON.stringify(data), { status: 200, headers: cacheHeaders })));
  }
  return res;
}

// =========================================================================
// 5. QISHUI OPEN PLATFORM ADAPTERS
// =========================================================================

let qsTokenCache = null;

function qishuiOpenQuery() {
  return new URLSearchParams({
    ...QISHUI_OPEN_COMMON,
    device_id: QISHUI_DEVICE_ID,
    did: QISHUI_DEVICE_ID,
    iid: QISHUI_DEVICE_ID,
    vehicle_id: 'qishui-' + QISHUI_DEVICE_ID,
    _timestamp: String(Math.floor(Date.now() / 1000)),
    _nonce: randomNonce()
  }).toString();
}

function qishuiCarQuery() {
  return new URLSearchParams({
    aid: '765213', app_id: '765213', app_name: 'luna_music_car',
    version_code: '101035', version_name: '1.1.35', channel: 'byd',
    sdk_aid: '753999', caller_name: 'luna_open_sdk', luna_sdk_version_code: '101033',
    sdk_version_name: '1.1.33', sdk_channel: 'byd', device_platform: 'android',
    _timestamp: String(Math.floor(Date.now() / 1000)),
    _nonce: randomNonce()
  }).toString();
}

async function qishuiClientToken(force = false) {
  if (!force && qsTokenCache && Date.now() - qsTokenCache.at < 25 * 60 * 1000) {
    return qsTokenCache.token;
  }
  const r = await timedFetch(`${QISHUI_TOKEN_BASE}/client/token/get/?${qishuiOpenQuery()}&trigger_type=cold_start`, {
    headers: { 'User-Agent': QISHUI_OPEN_UA }
  }, 6000);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    throw new Error('TOKEN_HTTP_' + r.status);
  }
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
      const r = await timedFetch(`${QISHUI_API_BASE}${path}?${qishuiOpenQuery()}`, {
        method: 'POST',
        headers: {
          'User-Agent': QISHUI_OPEN_UA,
          'Content-Type': 'application/json',
          'access-token': token
        },
        body: JSON.stringify({ common_params: {}, ...(body || {}) })
      }, 7500);
      if (!r.ok) {
        try { await r.body?.cancel?.(); } catch (_) {}
        throw new Error('HTTP_' + r.status);
      }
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
  const r = await timedFetch('https://beta-luna.douyin.com/luna/discover/mix', {
    method: 'POST',
    headers,
    body: JSON.stringify({ count: 8 })
  }, 6500);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return feed;
  }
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

  try {
    const r = await timedFetch(`${QISHUI_API_BASE}/search/?${qishuiCarQuery()}`, {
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
    }, 6500);
    if (r.ok) {
      const j = await r.json();
      for (const g of (j?.data?.result_groups || [])) {
        for (const it of (g.data || [])) pushTrack(normalizeTrack(it?.entity?.track));
      }
    } else {
      try { await r.body?.cancel?.(); } catch (_) {}
    }
  } catch (_) {}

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

  if (!out.length) {
    try {
      const r = await timedFetch(`${QISHUI_ALT_BASE}?action=search&q=${encodeURIComponent(q)}`, {
        headers: { 'User-Agent': DESKTOP_UA }
      }, 6000);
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
      } else {
        try { await r.body?.cancel?.(); } catch (_) {}
      }
    } catch (_) {}
  }

  if (!out.length && cookie) {
    try {
      const qs = new URLSearchParams({
        aid: '386088', app_name: 'luna_pc', region: 'cn', geo_region: 'cn', os_region: 'cn',
        version_name: '3.0.0', version_code: '30000000', channel: 'official', q, cursor: '0', search_method: 'input'
      });
      const r = await timedFetch(`https://api.qishui.com/luna/pc/search/track?${qs}`, {
        headers: { 'User-Agent': LUNA_PC_UA, Cookie: cookie }
      }, 6000);
      if (r.ok) {
        const j = await r.json();
        for (const g of (j.result_groups || [])) {
          for (const item of (g.data || [])) {
            pushTrack(normalizeTrack(item?.entity?.track || item?.entity?.track_wrapper?.track || item?.track));
          }
        }
      } else {
        try { await r.body?.cancel?.(); } catch (_) {}
      }
    } catch (_) {}
  }

  return out.slice(0, 15);
}

async function fetchQishuiShareDetail(trackId) {
  const sr = await timedFetch(`https://music.douyin.com/qishui/share/track?track_id=${encodeURIComponent(trackId)}`, {
    headers: { 'User-Agent': MOBILE_UA }
  }, 6500);
  if (!sr.ok) {
    try { await sr.body?.cancel?.(); } catch (_) {}
    return null;
  }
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
  try {
    shareRes = await fetchQishuiShareDetail(trackId);
    if (shareRes?.url && !shareRes.preview) {
      if (quality === 'hires' || quality === 'flac') {
        try {
          const headers = { 'User-Agent': DESKTOP_UA };
          if (cookie) headers.Cookie = cookie;
          const r = await timedFetch(`https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(trackId)}&device_platform=web`, { headers }, 5500);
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
          } else {
            try { await r.body?.cancel?.(); } catch (_) {}
          }
        } catch (_) {}
      }
      return shareRes;
    }
  } catch (_) {}

  try {
    const r = await timedFetch(`${QISHUI_ALT_BASE}?action=track&id=${encodeURIComponent(trackId)}`, {
      headers: { 'User-Agent': DESKTOP_UA }
    }, 6000);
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
    } else {
      try { await r.body?.cancel?.(); } catch (_) {}
    }
  } catch (_) {}

  if (shareRes?.url) return shareRes;

  try {
    const headers = { 'User-Agent': DESKTOP_UA };
    if (cookie) headers.Cookie = cookie;
    const r = await timedFetch(`https://beta-luna.douyin.com/luna/h5/seo_track?track_id=${encodeURIComponent(trackId)}&device_platform=web`, { headers }, 5500);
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
    } else {
      try { await r.body?.cancel?.(); } catch (_) {}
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

  if (!best.tracks.length) {
    try {
      const sr = await timedFetch(`https://music.douyin.com/qishui/share/playlist?playlist_id=${encodeURIComponent(pid)}`, {
        headers: { 'User-Agent': MOBILE_UA }
      }, 6500);
      if (sr.ok) {
        const parsed = extractQishuiPlaylistFromHtml(await sr.text());
        if (parsed && parsed.tracks.length > best.tracks.length) best = parsed;
      } else {
        try { await sr.body?.cancel?.(); } catch (_) {}
      }
    } catch (_) {}
  }

  if (!best.tracks.length) {
    try {
      const headers = { 'User-Agent': LUNA_UA, 'Content-Type': 'application/json' };
      if (cookie) headers.Cookie = cookie;
      const r = await timedFetch('https://beta-luna.douyin.com/luna/playlist/detail', {
        method: 'POST',
        headers,
        body: JSON.stringify({ playlist_id: String(pid), count: 80 })
      }, 6500);
      if (r.ok) {
        const pj = await r.json();
        const tracks = (pj.media_resources || [])
          .map(it => normalizeTrack(it?.entity?.track_wrapper?.track || it?.entity?.track))
          .filter(Boolean);
        if (tracks.length > best.tracks.length) {
          best = { name: pj?.playlist?.title || best.name || '汽水音乐歌单', tracks };
        }
      } else {
        try { await r.body?.cancel?.(); } catch (_) {}
      }
    } catch (_) {}
  }

  return { name: best.name || '汽水音乐歌单', tracks: best.tracks };
}

// =========================================================================
// 6. JOOX SERVER-SIDE ADAPTER (Token stored exclusively in env.JOOX_TOKEN)
// =========================================================================

const JOOX_PRIORITY = {
  hires: ['MP3 320', '无损FLAC', 'AAC 192', 'MP3 128', 'AAC 96'],
  flac: ['MP3 320', 'AAC 192', 'MP3 128', '无损FLAC', 'AAC 96'],
  '320': ['MP3 320', 'AAC 192', 'MP3 128', 'AAC 96'],
  '128': ['MP3 128', 'AAC 192', 'AAC 96', 'AAC 48']
};
const JOOX_IOS_PRIORITY = ['MP3 320', 'AAC 192', 'MP3 128', 'AAC 96', 'AAC 48'];

async function fetchJooxSearch(keywords, limit, token) {
  const q = String(keywords || '').trim();
  if (!q || !token) return [];
  const p = new URLSearchParams({ msg: q, token, br: '4' });
  const r = await timedFetch(`${JOOX_UPSTREAM_API}?${p}`, {
    headers: { 'User-Agent': DESKTOP_UA }
  }, 5500);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return [];
  }
  const j = await r.json();
  const rows = (j?.code === 200 && Array.isArray(j?.data?.songs)) ? j.data.songs : [];
  return rows.slice(0, limit).map((x, idx) => ({
    id: String(x.songmid || x['歌曲ID'] || idx + 1),
    songmid: String(x.songmid || x['歌曲ID'] || idx + 1),
    name: x['歌曲名称'] || x.title || '未知曲目',
    artist: x['歌手'] || x.singer || '未知歌手',
    album: x['专辑'] || '',
    cover: toHttps(x['专辑图片'] || x['封面'] || ''),
    duration: parseDuration(x['时长'] || x.duration),
    rank: idx + 1
  }));
}

async function fetchJooxUrl(query, rank, quality, isIos, token) {
  const q = String(query || '').trim();
  if (!q || !token) return null;
  const n = Math.min(20, Math.max(1, Number(rank || 1)));
  const p = new URLSearchParams({ msg: q, n: String(n), token, br: '4' });
  const r = await timedFetch(`${JOOX_UPSTREAM_API}?${p}`, {
    headers: { 'User-Agent': DESKTOP_UA }
  }, 6000);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return null;
  }
  const d0 = await r.json();
  const d = d0?.data || {};
  const links = d['播放链接'] || {};
  const priority = isIos ? JOOX_IOS_PRIORITY : (JOOX_PRIORITY[quality] || JOOX_PRIORITY['320']);
  const picked = priority.find(k => links[k] && !(isIos && /\.flac(\?|$)/i.test(String(links[k]))));
  const rawUrl = picked ? String(links[picked]) : String(d.url || d.play_url || '');
  const cleanUrl = toHttps(rawUrl);
  if (!cleanUrl || (isIos && /\.flac(\?|$)/i.test(cleanUrl))) return null;
  return {
    id: String(d.songmid || d['歌曲ID'] || ''),
    title: d['歌曲名称'] || d.title || '',
    artist: d['歌手'] || d.singer || '',
    album: d['专辑'] || '',
    cover: toHttps(d['专辑图片'] || d['封面'] || ''),
    duration: parseDuration(d['时长'] || d.duration || 0),
    url: cleanUrl,
    quality: picked || (/\.flac/i.test(cleanUrl) ? '无损 FLAC' : '320k MP3'),
    lyric: d['歌词内容'] || '',
    preview: false
  };
}

// =========================================================================
// 7. NETEASE / APPLE / QQ PLAYLIST / BILIBILI / FEED CATALOG
// =========================================================================

async function fetchNeteaseWebSearch(keywords, limit = 10) {
  const q = String(keywords || '').trim();
  if (!q) return [];
  const qs = new URLSearchParams({ csrf_token: '', s: q, type: '1', offset: '0', total: 'true', limit: String(limit) });
  const r = await timedFetch(`https://music.163.com/api/search/get/web?${qs}`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
  }, 5500);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return [];
  }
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
      const r = await timedFetch(`https://music.163.com/api/song/enhance/player/url?id=${encodeURIComponent(id)}&ids=${encodeURIComponent('[' + id + ']')}&br=${br}`, {
        headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
      }, 4500);
      if (!r.ok) {
        try { await r.body?.cancel?.(); } catch (_) {}
        continue;
      }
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
  const r = await timedFetch(`https://music.163.com/api/song/lyric?id=${encodeURIComponent(id)}&lv=1&kv=1&tv=-1`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
  }, 4500);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return '';
  }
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
      const r = await timedFetch(`https://itunes.apple.com/search?${qs}`, { headers: { 'User-Agent': DESKTOP_UA } }, 4500);
      if (r.ok) {
        const j = await r.json();
        if (Array.isArray(j?.results) && j.results.length) return j;
      } else {
        try { await r.body?.cancel?.(); } catch (_) {}
      }
    } catch (_) {}
  }
  return { resultCount: 0, results: [] };
}

async function fetchQQPlaylist(id) {
  const u = `https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg?type=1&json=1&utf8=1&onlysong=0&disstid=${encodeURIComponent(id)}&format=json`;
  const r = await timedFetch(u, { headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://y.qq.com/' } }, 6000);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return { name: '', tracks: [] };
  }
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

async function fetchFeedCatalog() {
  for (const sourceUrl of [FEED_SNAPSHOT_PRIMARY_URL, FEED_SNAPSHOT_FALLBACK_URL]) {
    try {
      const r = await timedFetch(sourceUrl, { headers: { 'User-Agent': DESKTOP_UA, Accept: 'application/json' } }, 5000);
      if (!r.ok) {
        try { await r.body?.cancel?.(); } catch (_) {}
        continue;
      }
      const j = await r.json();
      if (j && Array.isArray(j.tracks) && j.tracks.length >= 4) {
        return {
          ...j,
          sourceBranch: sourceUrl === FEED_SNAPSHOT_PRIMARY_URL ? 'feed-snapshots' : 'main'
        };
      }
    } catch (_) {}
  }
  return { generatedAt: null, count: 0, tracks: [], sourceBranch: 'none' };
}

let biliBuvidCache = null;

async function getBiliCookie() {
  if (biliBuvidCache && Date.now() - biliBuvidCache.at < 30 * 60 * 1000) return biliBuvidCache.cookie;
  try {
    const r = await timedFetch('https://api.bilibili.com/x/frontend/finger/spi', { headers: { 'User-Agent': DESKTOP_UA } }, 4000);
    if (r.ok) {
      const j = await r.json();
      const b3 = j?.data?.b_3 || '';
      const b4 = j?.data?.b_4 || '';
      if (b3) {
        const cookie = `buvid3=${b3}; buvid4=${b4};`;
        biliBuvidCache = { cookie, at: Date.now() };
        return cookie;
      }
    } else {
      try { await r.body?.cancel?.(); } catch (_) {}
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
  const r = await timedFetch(url, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.bilibili.com/', Cookie: cookie }
  }, 5500);
  if (!r.ok) {
    try { await r.body?.cancel?.(); } catch (_) {}
    return [];
  }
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
  const vr = await timedFetch(`https://api.bilibili.com/x/web-interface/view?bvid=${encodeURIComponent(bvid)}`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.bilibili.com/', Cookie: cookie }
  }, 5000);
  if (!vr.ok) {
    try { await vr.body?.cancel?.(); } catch (_) {}
    return null;
  }
  const vj = await vr.json();
  const cid = vj?.data?.cid;
  const dur = Number(vj?.data?.duration || 0);
  if (!cid) return null;
  const pr = await timedFetch(`https://api.bilibili.com/x/player/playurl?bvid=${encodeURIComponent(bvid)}&cid=${cid}&fnval=16`, {
    headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://www.bilibili.com/', Cookie: cookie }
  }, 5000);
  if (!pr.ok) {
    try { await pr.body?.cancel?.(); } catch (_) {}
    return null;
  }
  const pj = await pr.json();
  const auds = Array.isArray(pj?.data?.dash?.audio) ? pj.data.dash.audio : [];
  if (!auds.length) return null;
  const preferred = [30280, 30232, 30216];
  let chosen = null;
  for (const pid of preferred) {
    chosen = auds.find(a => Number(a.id) === pid);
    if (chosen) break;
  }
  chosen = chosen || auds[0];
  const allUrls = [chosen.baseUrl, chosen.base_url, ...(chosen.backupUrl || chosen.backup_url || [])].filter(Boolean);
  const bestRaw = allUrls.find(u => /bilivideo\.(?:com|cn)/i.test(u)) || '';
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

// =========================================================================
// 8. HARDENED PROXY, SHARE RESOLVER, APK PROXY & REAL /health PROBE
// =========================================================================

async function resolveShareLink(rawUrl, fetchImpl = fetch) {
  const initialCheck = validateSafeTargetUrl(rawUrl, isAllowedShareHost);
  if (!initialCheck.ok) {
    return { error: initialCheck.error, status: initialCheck.status || 403 };
  }
  try {
    const { response: r, finalUrl: hopUrl } = await safeFetchWithRedirects(
      initialCheck.url,
      isAllowedShareHost,
      { headers: { 'User-Agent': MOBILE_UA } },
      { maxHops: 5, timeoutMs: 8000, redirectHostValidator: isAllowedShareRedirectHost, fetchImpl }
    );
    let finalUrl = hopUrl || initialCheck.url;
    if (!/[?&#/](?:id|disstid|playlist_id)=(\d+)|\/playlist\/(\d+)/i.test(finalUrl)) {
      try {
        const html = (await r.text()).slice(0, 200000);
        const urlHit = html.match(/https?:\/\/(?:music\.douyin\.com\/qishui\/share\/playlist|music\.163\.com\/[#\w/]*playlist|y\.qq\.com\/n\/ryqq\/playlist)[^"'\s<>\\]+/i);
        if (urlHit) {
          finalUrl = toHttps(urlHit[0].replace(/\\u002F/gi, '/'));
        } else {
          const pidHit = html.match(/(?:playlist_id|disstid)["':=\s\\u0026]+(\d{6,})/i);
          if (pidHit && /douyin|qishui/i.test(finalUrl + html)) {
            finalUrl = `https://music.douyin.com/qishui/share/playlist?playlist_id=${pidHit[1]}`;
          }
        }
      } catch (_) {}
    } else {
      try { await r.body?.cancel?.(); } catch (_) {}
    }
    return { finalUrl, status: r.status };
  } catch (err) {
    if (err instanceof SafeFetchError) {
      return { error: err.message, code: err.code, status: err.status };
    }
    return { error: 'Share resolve failed', status: 502 };
  }
}

async function handleMediaProxy(targetUrl, request, fetchImpl = fetch) {
  const check = validateSafeTargetUrl(targetUrl, isAllowedMediaHost);
  if (!check.ok) {
    return jsonRes(request, { error: check.error || 'Host not allowed' }, check.status || 403);
  }

  const reqHeaders = new Headers();
  const range = request.headers.get('Range');
  if (range) reqHeaders.set('Range', range);
  const isBili = /\.bilivideo\.(?:com|cn)$/i.test(check.hostname);
  reqHeaders.set('User-Agent', isBili ? DESKTOP_UA : MOBILE_UA);
  if (isBili) {
    reqHeaders.set('Referer', 'https://www.bilibili.com/');
    reqHeaders.set('Origin', 'https://www.bilibili.com');
  }

  try {
    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    const { response: upstream } = await safeFetchWithRedirects(
      check.url,
      isAllowedMediaHost,
      { method, headers: reqHeaders },
      { maxHops: 5, timeoutMs: 12000, redirectHostValidator: isAllowedMediaHost, fetchImpl }
    );
    const respHeaders = new Headers(buildCorsHeaders(request));
    for (const h of ['Content-Type', 'Content-Length', 'Content-Range', 'Accept-Ranges']) {
      const val = upstream.headers.get(h);
      if (val) respHeaders.set(h, val);
    }
    if (isBili && (!respHeaders.get('Content-Type') || /octet-stream/i.test(respHeaders.get('Content-Type')))) {
      respHeaders.set('Content-Type', 'audio/mp4');
    }
    return new Response(method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: respHeaders });
  } catch (err) {
    if (err instanceof SafeFetchError) {
      return jsonRes(request, { error: err.message, code: err.code }, err.status || 502);
    }
    return jsonRes(request, { error: 'Proxy upstream error', code: 'UPSTREAM_ERROR' }, 502);
  }
}

async function handleApkProxy(request, fetchImpl = fetch) {
  const reqHeaders = new Headers({ 'User-Agent': DESKTOP_UA });
  const range = request.headers.get('Range');
  if (range) reqHeaders.set('Range', range);

  try {
    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    const { response: upstream } = await safeFetchWithRedirects(
      APK_LATEST_URL,
      isAllowedApkHost,
      { method, headers: reqHeaders },
      { maxHops: 5, timeoutMs: 15000, redirectHostValidator: isAllowedApkHost, fetchImpl }
    );
    const respHeaders = new Headers(buildCorsHeaders(request));
    respHeaders.set('Content-Type', 'application/vnd.android.package-archive');
    respHeaders.set('Content-Disposition', 'attachment; filename="SONORA-android.apk"');
    respHeaders.set('Cache-Control', 'no-cache');
    for (const h of ['Content-Length', 'Content-Range', 'Accept-Ranges']) {
      const val = upstream.headers.get(h);
      if (val) respHeaders.set(h, val);
    }
    return new Response(method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: respHeaders });
  } catch (err) {
    if (err instanceof SafeFetchError) {
      return jsonRes(request, { error: err.message, code: err.code }, err.status || 502);
    }
    return jsonRes(request, { error: 'APK proxy failed', code: 'APK_UPSTREAM_ERROR' }, 502);
  }
}

async function probeService(fn) {
  const t0 = Date.now();
  try {
    const ok = !!(await fn());
    return { ok, ms: Math.max(0, Date.now() - t0) };
  } catch (_) {
    return { ok: false, ms: Math.max(0, Date.now() - t0) };
  }
}

async function buildRealHealthReport(env) {
  const jooxToken = String(env?.JOOX_TOKEN || '').trim();
  const [qishui, netease, apple, feedCatalog, joox] = await Promise.all([
    probeService(async () => {
      const tok = await qishuiClientToken(false);
      return !!tok;
    }),
    probeService(async () => {
      const r = await timedFetch('https://music.163.com/api/search/get/web?csrf_token=&s=%E6%99%B4%E5%A4%A9&type=1&offset=0&total=true&limit=1', {
        headers: { 'User-Agent': DESKTOP_UA, Referer: 'https://music.163.com/' }
      }, 3000);
      if (!r.ok) { try { await r.body?.cancel?.(); } catch (_) {} return false; }
      const j = await r.json();
      return Array.isArray(j?.result?.songs) && j.result.songs.length > 0;
    }),
    probeService(async () => {
      const j = await fetchAppleSearch('jay', 1, 'hk');
      return Array.isArray(j?.results) && j.results.length > 0;
    }),
    probeService(async () => {
      const r = await timedFetch(FEED_SNAPSHOT_PRIMARY_URL, { method: 'HEAD', headers: { 'User-Agent': DESKTOP_UA } }, 3000);
      try { await r.body?.cancel?.(); } catch (_) {}
      return r.ok;
    }),
    jooxToken
      ? probeService(async () => {
          const p = new URLSearchParams({ msg: '晴天', token: jooxToken, br: '4' });
          const r = await timedFetch(`${JOOX_UPSTREAM_API}?${p}`, { headers: { 'User-Agent': DESKTOP_UA } }, 3000);
          if (!r.ok) { try { await r.body?.cancel?.(); } catch (_) {} return false; }
          const j = await r.json();
          return j?.code === 200 && Array.isArray(j?.data?.songs) && j.data.songs.length > 0;
        })
      : Promise.resolve({ ok: false, ms: 0 })
  ]);

  const anyUpstreamOk = qishui.ok || netease.ok || apple.ok || joox.ok || feedCatalog.ok;
  return {
    ok: anyUpstreamOk,
    service: 'sonora-worker',
    workerVersion: WORKER_VERSION,
    checkedAt: new Date().toISOString(),
    jooxConfigured: !!jooxToken,
    checks: { qishui, netease, apple, joox, feedCatalog },
    qishui: qishui.ok,
    qishuiOpenSdk: qishui.ok,
    netease: netease.ok,
    apple: apple.ok,
    joox: joox.ok,
    feedCatalog: feedCatalog.ok,
    proxy: true
  };
}

// =========================================================================
// 9. WORKER ENTRYPOINT
// =========================================================================

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get('Origin') || '';
    if (request.method === 'OPTIONS') {
      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403, headers: buildCorsHeaders(request) });
      }
      return new Response(null, { status: 204, headers: buildCorsHeaders(request) });
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonRes(request, { error: 'Method not allowed' }, 405);
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    const limited = enforceRateLimit(request, path);
    if (limited) return limited;

    const cookie = request.headers.get('X-Qishui-Cookie') || env?.QISHUI_COOKIE || '';

    if (path === '/' || path === '/health') {
      return cachedJsonResponse(
        request,
        ctx,
        `https://cache.sonora.local/health?v=${WORKER_VERSION}&jt=${env?.JOOX_TOKEN ? '1' : '0'}`,
        60,
        () => buildRealHealthReport(env),
        report => !!report && typeof report.ok === 'boolean'
      );
    }

    if (path === '/feed-catalog') {
      return cachedJsonResponse(
        request,
        ctx,
        'https://cache.sonora.local/feed-catalog',
        300,
        () => fetchFeedCatalog(),
        data => Array.isArray(data?.tracks) && data.tracks.length >= 4
      );
    }

    if (path === '/joox-search') {
      const token = String(env?.JOOX_TOKEN || '').trim();
      if (!token) return jsonRes(request, { code: 503, error: 'JOOX service not configured', data: { songs: [] } }, 503);
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      return cachedJsonResponse(
        request,
        ctx,
        `https://cache.sonora.local/joox-search?${new URLSearchParams({ keywords, limit: String(limit) })}`,
        300,
        async () => ({ code: 200, data: { songs: await fetchJooxSearch(keywords, limit, token) } }),
        res => Array.isArray(res?.data?.songs) && res.data.songs.length > 0
      );
    }

    if (path === '/joox-url') {
      const token = String(env?.JOOX_TOKEN || '').trim();
      if (!token) return jsonRes(request, { code: 503, error: 'JOOX service not configured', data: { url: '', preview: false } }, 503);
      const q = url.searchParams.get('q') || url.searchParams.get('msg') || '';
      const n = url.searchParams.get('n') || '1';
      const quality = url.searchParams.get('quality') || '320';
      const isIos = url.searchParams.get('ios') === '1';
      const data = await fetchJooxUrl(q, n, quality, isIos, token);
      return jsonRes(request, { code: 200, data: data || { url: '', preview: false } });
    }

    if (path === '/bili-search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(12, Math.max(1, Number(url.searchParams.get('limit') || 6)));
      return cachedJsonResponse(
        request,
        ctx,
        `https://cache.sonora.local/bili-search?${new URLSearchParams({ keywords, limit: String(limit) })}`,
        300,
        async () => ({ code: 200, data: { songs: await fetchBiliSearch(keywords, limit) } }),
        res => Array.isArray(res?.data?.songs) && res.data.songs.length > 0
      );
    }

    if (path === '/bili-url') {
      const bvid = url.searchParams.get('bvid') || '';
      const data = await fetchBiliAudio(bvid);
      return jsonRes(request, { code: 200, data: data || { url: '', preview: false } });
    }

    if (path === '/netease-search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      const limit = Math.min(20, Math.max(1, Number(url.searchParams.get('limit') || 10)));
      return cachedJsonResponse(
        request,
        ctx,
        `https://cache.sonora.local/netease-search?${new URLSearchParams({ keywords, limit: String(limit) })}`,
        300,
        async () => ({ code: 200, data: { songs: await fetchNeteaseWebSearch(keywords, limit) } }),
        res => Array.isArray(res?.data?.songs) && res.data.songs.length > 0
      );
    }

    if (path === '/netease-url') {
      const id = url.searchParams.get('id') || '';
      const quality = url.searchParams.get('quality') || 'flac';
      const data = await fetchNeteaseDirectUrl(id, quality);
      return jsonRes(request, { code: 200, data: data || { url: '', preview: false } });
    }

    if (path === '/netease-lyric') {
      const id = url.searchParams.get('id') || '';
      const lrc = await fetchNeteaseLyric(id);
      return jsonRes(request, { code: 200, lrc });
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
      return cachedJsonResponse(
        request,
        ctx,
        `https://cache.sonora.local/apple?${new URLSearchParams({ term, limit: String(limit), country })}`,
        600,
        () => fetchAppleSearch(term, limit, country),
        data => Array.isArray(data?.results) && data.results.length > 0
      );
    }

    if (path === '/radio/tracks') {
      const count = Math.min(80, Math.max(1, Number(url.searchParams.get('count') || 20)));
      if (!cookie) {
        return cachedJsonResponse(
          request,
          ctx,
          `https://cache.sonora.local/radio?count=${count <= 10 ? 10 : 40}`,
          300,
          async () => ({ code: 200, data: { tracks: (await fetchDiscoverPlaylists('', count <= 10 ? 2 : 3)).slice(0, count) } }),
          res => Array.isArray(res?.data?.tracks) && res.data.tracks.length > 0
        );
      }
      const tracks = await fetchDiscoverPlaylists(cookie, count <= 10 ? 2 : 3);
      return jsonRes(request, { code: 200, data: { tracks: tracks.slice(0, count) } }, 200, 0);
    }

    if (path === '/playlist/detail') {
      const pid = url.searchParams.get('playlist_id') || url.searchParams.get('id') || '';
      if (!pid) return jsonRes(request, { code: 400, error: 'Missing playlist_id' }, 400);
      const data = await fetchQishuiPlaylistDetail(pid, cookie);
      return jsonRes(request, { code: 200, data });
    }

    if (path === '/qq-playlist') {
      const id = url.searchParams.get('id') || '';
      if (!id) return jsonRes(request, { code: 400, error: 'Missing id' }, 400);
      const data = await fetchQQPlaylist(id);
      return jsonRes(request, { code: 200, data });
    }

    if (path === '/resolve-share') {
      const target = url.searchParams.get('url') || '';
      const out = await resolveShareLink(target);
      return jsonRes(request, out, out.error ? (out.status || 400) : 200);
    }

    if (path === '/search') {
      const keywords = url.searchParams.get('keywords') || url.searchParams.get('q') || '';
      if (!cookie) {
        return cachedJsonResponse(
          request,
          ctx,
          `https://cache.sonora.local/qs-search?${new URLSearchParams({ keywords })}`,
          300,
          async () => ({ code: 200, data: { tracks: await searchQishui(keywords, '') } }),
          res => Array.isArray(res?.data?.tracks) && res.data.tracks.length > 0
        );
      }
      const tracks = await searchQishui(keywords, cookie);
      return jsonRes(request, { code: 200, data: { tracks } }, 200, 0);
    }

    if (path === '/download/url' || path === '/song/detail') {
      const trackId = url.searchParams.get('track_id') || '';
      const quality = url.searchParams.get('quality') || 'flac';
      const detail = await fetchTrackDetail(trackId, quality, cookie);
      return jsonRes(request, { code: 200, data: detail });
    }

    if (path === '/lyric') {
      const trackId = url.searchParams.get('track_id') || '';
      const detail = await fetchTrackDetail(trackId, 'flac', cookie);
      return jsonRes(request, { code: 200, data: { lrc: detail.lyric || '' } });
    }

    return jsonRes(request, { error: 'Not found' }, 404);
  }
};
