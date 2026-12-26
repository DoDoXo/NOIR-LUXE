/**
 * Read-only live smoke test across all 5 active sources (QQ / JOOX-via-Worker / Qishui-via-Worker / NetEase / Apple-via-Worker)
 * plus production Worker & site security boundary checks.
 */
const WORKER = 'https://api.noirluxe.dpdns.org';
const SITE = 'https://noirluxe.dpdns.org';
const ORIGIN_HDR = { Origin: SITE };

async function fetchJson(url, opts = {}, timeoutMs = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { ...opts, signal: ctrl.signal });
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) {}
    return { status: r.status, headers: r.headers, json, text };
  } finally {
    clearTimeout(t);
  }
}

async function main() {
  const results = [];
  const check = async (name, fn) => {
    const t0 = Date.now();
    try {
      const detail = await fn();
      results.push({ name, ok: true, ms: Date.now() - t0, detail });
      console.log(`PASS [${Date.now() - t0}ms] ${name}: ${detail}`);
    } catch (err) {
      results.push({ name, ok: false, ms: Date.now() - t0, error: err.message });
      console.error(`FAIL [${Date.now() - t0}ms] ${name}: ${err.message}`);
    }
  };

  await check('Worker /health real probe & workerVersion', async () => {
    const r = await fetchJson(`${WORKER}/health`, { headers: ORIGIN_HDR });
    if (r.status !== 200 || !r.json?.ok || !r.json?.workerVersion) throw new Error(`Bad health: ${r.status} ${r.text}`);
    if (r.headers.get('access-control-allow-origin') !== SITE) throw new Error(`Bad ACAO: ${r.headers.get('access-control-allow-origin')}`);
    return `workerVersion=${r.json.workerVersion}, jooxConfigured=${r.json.jooxConfigured}, qishui=${r.json.qishui}, apple=${r.json.apple}`;
  });

  await check('Worker /feed-catalog via feed-snapshots', async () => {
    const r = await fetchJson(`${WORKER}/feed-catalog`, { headers: ORIGIN_HDR });
    if (r.status !== 200 || !(r.json?.tracks?.length >= 4)) throw new Error(`Bad feed-catalog: ${r.status}`);
    return `branch=${r.json.sourceBranch}, tracks=${r.json.tracks.length}`;
  });

  await check('Worker security boundary (/proxy blocked host & bad Origin)', async () => {
    const r1 = await fetchJson(`${WORKER}/proxy?url=${encodeURIComponent('https://evil.akamaized.net/test')}`, { headers: { Origin: 'https://evil.example' } });
    if (r1.status !== 403) throw new Error(`Expected 403 for akamaized, got ${r1.status}`);
    if (r1.headers.get('access-control-allow-origin')) throw new Error('Disallowed origin must not receive ACAO');
    const r2 = await fetchJson(`${WORKER}/proxy?url=${encodeURIComponent('https://127.0.0.1/test')}`);
    if (r2.status !== 403) throw new Error(`Expected 403 for IP literal, got ${r2.status}`);
    return 'akamaized=403, ip=403, badOriginACAO=null';
  });

  await check('Source 1: QQ Music search', async () => {
    const r = await fetchJson(`https://api.vkeys.cn/v2/music/tencent?word=${encodeURIComponent('晴天 周杰伦')}&num=3`);
    const rows = Array.isArray(r.json?.data) ? r.json.data : [];
    if (!rows.length) throw new Error(`No QQ rows (HTTP ${r.status})`);
    return `hits=${rows.length}, top=${rows[0].song || rows[0].title}`;
  });

  await check('Source 2: JOOX via Worker Secret (/joox-search + /joox-url)', async () => {
    const s = await fetchJson(`${WORKER}/joox-search?keywords=${encodeURIComponent('晴天 周杰伦')}&limit=2`, { headers: ORIGIN_HDR });
    const songs = s.json?.data?.songs || [];
    if (s.status !== 200 || !songs.length) throw new Error(`JOOX search failed (${s.status})`);
    const u = await fetchJson(`${WORKER}/joox-url?q=${encodeURIComponent('晴天 周杰伦')}&n=1&quality=320&ios=1`, { headers: ORIGIN_HDR });
    if (u.status !== 200 || !u.json?.data?.url) throw new Error(`JOOX url failed (${u.status})`);
    return `songs=${songs.length}, duration=${u.json.data.duration}s, quality=${u.json.data.quality}`;
  });

  await check('Source 3: Qishui via Worker (/search + /download/url)', async () => {
    const s = await fetchJson(`${WORKER}/search?keywords=${encodeURIComponent('晴天 周杰伦')}`, { headers: ORIGIN_HDR });
    const tracks = s.json?.data?.tracks || [];
    if (s.status !== 200 || !tracks.length) throw new Error(`Qishui search failed (${s.status})`);
    const d = await fetchJson(`${WORKER}/download/url?track_id=${encodeURIComponent(tracks[0].track_id)}&quality=320`, { headers: ORIGIN_HDR });
    if (d.status !== 200 || !d.json?.data?.url) throw new Error(`Qishui url failed (${d.status})`);
    return `tracks=${tracks.length}, preview=${!!d.json.data.preview}, duration=${d.json.data.duration}s`;
  });

  await check('Source 4: NetEase search (vkeys)', async () => {
    const r = await fetchJson(`https://api.vkeys.cn/v2/music/netease?word=${encodeURIComponent('晴天 周杰伦')}&num=3`);
    const rows = Array.isArray(r.json?.data) ? r.json.data : [];
    if (!rows.length) throw new Error(`No NetEase rows (HTTP ${r.status})`);
    return `hits=${rows.length}, top=${rows[0].song || rows[0].name}`;
  });

  await check('Source 5: Apple Music via Worker (/apple-search)', async () => {
    const r = await fetchJson(`${WORKER}/apple-search?term=${encodeURIComponent('周杰伦')}&limit=2&country=hk`, { headers: ORIGIN_HDR });
    const rows = r.json?.results || [];
    if (r.status !== 200 || !rows.length) throw new Error(`Apple search failed (${r.status})`);
    return `hits=${rows.length}, top=${rows[0].trackName}, previewUrl=${Boolean(rows[0].previewUrl)}`;
  });

  const failed = results.filter(x => !x.ok);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length) process.exit(1);
}

main().catch(err => { console.error(err); process.exit(1); });
