import test from 'node:test';
import assert from 'node:assert/strict';
import worker, {
  WORKER_VERSION,
  validateSafeTargetUrl,
  safeFetchWithRedirects,
  SafeFetchError,
  isAllowedMediaHost,
  isAllowedShareHost,
  isAllowedShareRedirectHost,
  isAllowedApkHost,
  buildCorsHeaders,
  checkRateLimit,
  resetRateLimitStore
} from '../worker/cloudflare-worker.js';

test('URL validation enforces 4 isolated allowlists and rejects SSRF / bypass vectors', () => {
  // Valid media CDN hosts
  const validMedia = [
    'https://m801.music.126.net/song.mp3',
    'https://M701.MUSIC.126.NET/song.mp3',
    'https://m801.music.126.net./song.mp3',
    'https://m801.music.126.net:443/song.mp3',
    'https://ws.stream.qqmusic.qq.com/C400.m4a',
    'https://hk.stream.music.joox.com/track.mp3',
    'https://v5-se-sjy-daily-luna.douyinvod.com/stream.m4a',
    'https://audio-ssl.itunes.apple.com/preview.m4a',
    'https://upos-sz-mirrorcos.bilivideo.com/audio.m4s'
  ];
  for (const u of validMedia) {
    const res = validateSafeTargetUrl(u, isAllowedMediaHost);
    assert.equal(res.ok, true, `Expected valid media URL: ${u}`);
    assert.equal(res.hostname.endsWith('.'), false, 'Trailing dot must be normalized away');
  }

  // Removed high-risk or deprecated hosts must be rejected on media proxy
  const blockedMedia = [
    'https://evil.akamaized.net/secret',
    'https://x.mountaintoys.cn/a.mp3',
    'https://sycdn.kuwo.cn/a.mp3',
    'https://m.kugou.com/a.mp3',
    'https://github.com/DoDoXo/NOIR-LUXE/releases/download/latest/NOIR-LUXE-android.apk',
    'https://music.163.com/playlist?id=123',
    // Protocol downgrade & bad schemes
    'http://m801.music.126.net/song.mp3',
    'file:///etc/passwd',
    'javascript:alert(1)',
    // Ports
    'https://m801.music.126.net:8443/song.mp3',
    'https://m801.music.126.net:80/song.mp3',
    // Userinfo & authority tricks
    'https://user:pass@m801.music.126.net/song.mp3',
    'https://m801.music.126.net@evil.example/song.mp3',
    'https://m801.music.126.net\\@evil.example/song.mp3',
    // Double trailing dots & multi-level subdomain spoofing
    'https://m801.music.126.net../song.mp3',
    'https://evil.m801.music.126.net/song.mp3',
    'https://m801.music.126.net.evil.com/song.mp3',
    'https://evil-music.126.net/song.mp3',
    // IDN / non-ASCII / punycode
    'https://xn--m801.music.126.net/song.mp3',
    'https://m801.music.126.n\u0435t/song.mp3',
    // IP literals (IPv4, decimal, hex, octal, IPv6, IPv4-mapped IPv6, localhost)
    'https://127.0.0.1/audio.mp3',
    'https://169.254.169.254/latest/meta-data/',
    'https://2130706433/audio.mp3',
    'https://0x7f000001/audio.mp3',
    'https://0177.0.0.1/audio.mp3',
    'https://[::1]/audio.mp3',
    'https://[::ffff:127.0.0.1]/audio.mp3',
    'https://localhost/audio.mp3',
    'https://internal.local/audio.mp3'
  ];
  for (const u of blockedMedia) {
    const res = validateSafeTargetUrl(u, isAllowedMediaHost);
    assert.equal(res.ok, false, `Expected blocked media URL: ${u}`);
  }

  // Isolation between share, share-redirect, and APK allowlists
  assert.equal(validateSafeTargetUrl('https://163cn.tv/abc', isAllowedShareHost).ok, true);
  assert.equal(validateSafeTargetUrl('https://163cn.tv/abc', isAllowedMediaHost).ok, false);
  assert.equal(validateSafeTargetUrl('https://163cn.tv/abc', isAllowedApkHost).ok, false);

  assert.equal(validateSafeTargetUrl('https://www.iesdouyin.com/share/playlist/123', isAllowedShareHost).ok, false);
  assert.equal(validateSafeTargetUrl('https://www.iesdouyin.com/share/playlist/123', isAllowedShareRedirectHost).ok, true);

  assert.equal(validateSafeTargetUrl('https://objects.githubusercontent.com/release.apk', isAllowedApkHost).ok, true);
  assert.equal(validateSafeTargetUrl('https://objects.githubusercontent.com/release.apk', isAllowedMediaHost).ok, false);
  assert.equal(validateSafeTargetUrl('https://evil.github.com/release.apk', isAllowedApkHost).ok, false);
});

test('safeFetchWithRedirects enforces manual hops, relative resolution, header stripping, loop and max-hop limits', async () => {
  // 1. Valid multi-hop redirect with relative Location + sensitive header stripping
  const seenHeaders = [];
  const fetchMultiHop = async (url, init) => {
    assert.equal(init.redirect, 'manual', 'Must always force redirect: manual');
    seenHeaders.push({ url, auth: init.headers.get('authorization'), cookie: init.headers.get('cookie'), range: init.headers.get('range') });
    if (url === 'https://m801.music.126.net/step1') {
      return new Response(null, { status: 302, headers: { Location: '/step2' } });
    }
    if (url === 'https://m801.music.126.net/step2') {
      return new Response(null, { status: 307, headers: { Location: 'https://m701.music.126.net/final.mp3' } });
    }
    return new Response('AUDIO-DATA', { status: 200, headers: { 'Content-Type': 'audio/mpeg' } });
  };
  const out = await safeFetchWithRedirects(
    'https://m801.music.126.net/step1',
    isAllowedMediaHost,
    { headers: { Range: 'bytes=0-100', Authorization: 'Bearer secret', Cookie: 'sid=123' } },
    { maxHops: 5, fetchImpl: fetchMultiHop }
  );
  assert.equal(out.hops, 2);
  assert.equal(out.finalUrl, 'https://m701.music.126.net/final.mp3');
  assert.equal(await out.response.text(), 'AUDIO-DATA');
  assert.equal(seenHeaders[1].auth, null, 'Authorization must be stripped on redirect');
  assert.equal(seenHeaders[1].cookie, null, 'Cookie must be stripped on redirect');
  assert.equal(seenHeaders[1].range, 'bytes=0-100', 'Range header should be preserved');

  // 2. Rejects redirect to disallowed host (SSRF pivot)
  await assert.rejects(
    () => safeFetchWithRedirects(
      'https://m801.music.126.net/start',
      isAllowedMediaHost,
      {},
      {
        fetchImpl: async () => new Response(null, { status: 302, headers: { Location: 'https://169.254.169.254/latest/meta-data/' } })
      }
    ),
    err => err instanceof SafeFetchError && err.code === 'HOST_NOT_ALLOWED' && err.status === 403
  );

  // 3. Rejects redirect loop
  await assert.rejects(
    () => safeFetchWithRedirects(
      'https://m801.music.126.net/a',
      isAllowedMediaHost,
      {},
      {
        fetchImpl: async (url) => new Response(null, {
          status: 302,
          headers: { Location: url.endsWith('/a') ? 'https://m801.music.126.net/b' : 'https://m801.music.126.net/a' }
        })
      }
    ),
    err => err instanceof SafeFetchError && err.code === 'REDIRECT_LOOP' && err.status === 400
  );

  // 4. Rejects > maxHops redirects
  let counter = 0;
  await assert.rejects(
    () => safeFetchWithRedirects(
      'https://m801.music.126.net/hop0',
      isAllowedMediaHost,
      {},
      {
        maxHops: 5,
        fetchImpl: async () => new Response(null, {
          status: 302,
          headers: { Location: `https://m801.music.126.net/hop${++counter}` }
        })
      }
    ),
    err => err instanceof SafeFetchError && err.code === 'TOO_MANY_REDIRECTS' && err.status === 508
  );

  // 5. Structured timeout error
  await assert.rejects(
    () => safeFetchWithRedirects(
      'https://m801.music.126.net/slow',
      isAllowedMediaHost,
      {},
      {
        timeoutMs: 30,
        fetchImpl: (_url, init) => new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const e = new Error('aborted');
            e.name = 'AbortError';
            reject(e);
          });
        })
      }
    ),
    err => err instanceof SafeFetchError && err.code === 'UPSTREAM_TIMEOUT' && err.status === 504
  );
});

test('CORS is exact-origin (no wildcard) and security headers are always present', async () => {
  resetRateLimitStore();

  // Allowed origin preflight
  const preOk = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/search?q=test', {
    method: 'OPTIONS',
    headers: { Origin: 'https://noirluxe.dpdns.org' }
  }), {}, {});
  assert.equal(preOk.status, 204);
  assert.equal(preOk.headers.get('Access-Control-Allow-Origin'), 'https://noirluxe.dpdns.org');
  assert.equal(preOk.headers.get('Vary'), 'Origin');
  assert.equal(preOk.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(preOk.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(preOk.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(preOk.headers.get('Strict-Transport-Security') || '', /max-age=/);
  assert.match(preOk.headers.get('Content-Security-Policy-Report-Only') || '', /default-src 'none'/);

  // Disallowed origin preflight -> 403 and NO Access-Control-Allow-Origin
  const preBad = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/search?q=test', {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example.com' }
  }), {}, {});
  assert.equal(preBad.status, 403);
  assert.equal(preBad.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(preBad.headers.get('Vary'), 'Origin');

  // Disallowed origin GET on /proxy blocked host -> 403 and NO wildcard CORS
  const proxyBad = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/proxy?url=' + encodeURIComponent('https://evil.akamaized.net/x'), {
    method: 'GET',
    headers: { Origin: 'https://evil.example.com', 'CF-Connecting-IP': '198.51.100.10' }
  }), {}, {});
  assert.equal(proxyBad.status, 403);
  assert.equal(proxyBad.headers.get('Access-Control-Allow-Origin'), null);
  assert.equal(proxyBad.headers.get('Vary'), 'Origin');

  // Direct GET with no Origin (e.g. Android native or audio tag) -> no wildcard '*'
  const headersNoOrigin = buildCorsHeaders(new Request('https://api.noirluxe.dpdns.org/health'));
  assert.equal(headersNoOrigin['Access-Control-Allow-Origin'], undefined);
  assert.equal(headersNoOrigin['Vary'], 'Origin');
});

test('Rate limiter returns 429 with Retry-After once quota is exhausted', async () => {
  resetRateLimitStore();
  const now = 1_700_000_000_000;
  for (let i = 0; i < 3; i++) {
    const r = checkRateLimit('unit:ip', 3, 60000, now + i * 100);
    assert.equal(r.allowed, true);
  }
  const blocked = checkRateLimit('unit:ip', 3, 60000, now + 400);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfter >= 1);

  // Also test live Worker 429 on /apk/latest.apk (limit 20/min)
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('APK', { status: 200 });
  try {
    let lastStatus = 0;
    let retryAfter = null;
    for (let i = 0; i < 21; i++) {
      const res = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/apk/latest.apk', {
        method: 'HEAD',
        headers: { 'CF-Connecting-IP': '203.0.113.77', Origin: 'https://noirluxe.dpdns.org' }
      }), {}, {});
      lastStatus = res.status;
      retryAfter = res.headers.get('Retry-After');
    }
    assert.equal(lastStatus, 429);
    assert.ok(Number(retryAfter) >= 1, 'Expected numeric Retry-After header on 429');
  } finally {
    globalThis.fetch = origFetch;
    resetRateLimitStore();
  }
});

test('/joox-search & /joox-url read env.JOOX_TOKEN server-side and never leak it', async () => {
  resetRateLimitStore();
  // Missing secret -> 503
  const missing = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/joox-search?keywords=test', {
    headers: { 'CF-Connecting-IP': '203.0.113.88' }
  }), {}, {});
  assert.equal(missing.status, 503);

  // Configured secret -> calls upstream with secret, strips secret from response
  const fakeSecret = 'SECRET_UNIT_TEST_TOKEN_999';
  const origFetch = globalThis.fetch;
  let capturedUrl = '';
  globalThis.fetch = async (url) => {
    capturedUrl = String(url);
    return new Response(JSON.stringify({
      code: 200,
      data: {
        songs: [{ songmid: 'jx1', '歌曲名称': '晴天', '歌手': '周杰伦', '时长': '04:29', '专辑图片': 'http://image.joox.com/c.jpg' }]
      }
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  try {
    const okRes = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/joox-search?keywords=晴天', {
      headers: { Origin: 'https://noirluxe.dpdns.org', 'CF-Connecting-IP': '203.0.113.88' }
    }), { JOOX_TOKEN: fakeSecret }, {});
    assert.equal(okRes.status, 200);
    assert.ok(capturedUrl.includes(`token=${fakeSecret}`), 'Upstream request should receive env.JOOX_TOKEN');
    const text = await okRes.text();
    assert.equal(text.includes(fakeSecret), false, 'Response must never leak JOOX_TOKEN');
    const body = JSON.parse(text);
    assert.equal(body.data.songs.length, 1);
    assert.equal(body.data.songs[0].cover, 'https://image.joox.com/c.jpg');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('/health reflects real upstream status and exposes workerVersion (never hardcoded true)', async () => {
  resetRateLimitStore();
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('itunes.apple.com')) {
      return new Response(JSON.stringify({ results: [{ trackId: 1 }] }), { status: 200 });
    }
    return new Response('down', { status: 503 });
  };
  try {
    const res = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/health', {
      headers: { Origin: 'https://noirluxe.dpdns.org', 'CF-Connecting-IP': '203.0.113.99' }
    }), {}, {});
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.workerVersion, WORKER_VERSION);
    assert.equal(body.apple, true);
    assert.equal(body.netease, false, 'Failed netease probe must report false');
    assert.equal(body.joox, false, 'Missing JOOX_TOKEN must report false');
    assert.equal(body.jooxConfigured, false);
    assert.equal(body.checks.netease.ok, false);
    assert.equal(body.checks.apple.ok, true);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('/feed-catalog prefers feed-snapshots branch and falls back to main cleanly', async () => {
  resetRateLimitStore();
  const origFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url) => {
    const u = String(url);
    seen.push(u);
    if (u.includes('/feed-snapshots/')) {
      return new Response('Not Found', { status: 404 });
    }
    return new Response(JSON.stringify({
      generatedAt: '2026-12-26T00:00:00Z',
      count: 4,
      tracks: [
        { title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'D' }
      ]
    }), { status: 200 });
  };
  try {
    const res = await worker.fetch(new Request('https://api.noirluxe.dpdns.org/feed-catalog', {
      headers: { Origin: 'https://noirluxe.dpdns.org', 'CF-Connecting-IP': '203.0.113.101' }
    }), {}, {});
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(seen.length, 2);
    assert.ok(seen[0].includes('/feed-snapshots/feed_catalog.json'));
    assert.ok(seen[1].includes('/main/feed_catalog.json'));
    assert.equal(body.sourceBranch, 'main');
    assert.equal(body.tracks.length, 4);
  } finally {
    globalThis.fetch = origFetch;
  }
});
