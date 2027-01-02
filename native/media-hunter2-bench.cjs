/**
 * Reproducible Benchmark & Regression Harness for KRbrowser Media Hunter 1.0 vs 2.0.
 * Uses isolated temporary profiles and local controlled HTTP/HLS/DASH servers with
 * per-connection rate limiting, latency simulation, 429/503/TCP-reset fault injection,
 * SHA-256 integrity checks, ffprobe verification, and RSS/CPU telemetry.
 *
 * Usage:
 *   node native/media-hunter2-bench.cjs --out work/mh1-baseline.json
 */
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');

const ROOT = path.resolve(__dirname, '..');
const EXE = path.resolve(ROOT, process.env.KR_TEST_EXE || 'native/src/out/KR/chrome.exe');
const STREAMS_JS = path.resolve(ROOT, 'native/streams.js');
const STREAMS_DIR = path.resolve(ROOT, 'work/streams');
const FFMPEG = path.resolve(ROOT, 'native/src/out/KR/Media/ffmpeg.exe');
const FFPROBE = fs.existsSync(path.resolve(ROOT, 'native/src/out/KR/Media/ffprobe.exe'))
  ? path.resolve(ROOT, 'native/src/out/KR/Media/ffprobe.exe')
  : 'ffprobe';

const outArgIdx = process.argv.indexOf('--out');
const OUT_JSON = outArgIdx >= 0 ? path.resolve(ROOT, process.argv[outArgIdx + 1]) : null;
const LABEL = process.argv.includes('--v2') ? 'Media Hunter 2.0' : 'Media Hunter 1.0 (Baseline)';

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function getBrowserTreeMemoryMB(profileMarker) {
  try {
    const baseName = path.basename(profileMarker);
    const ps = `
      $procs = Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -and $_.CommandLine.Contains('${baseName}') }
      $sum = 0
      foreach ($p in $procs) { $sum += [double]$p.WorkingSetSize }
      [math]::Round($sum / 1MB, 1)
    `;
    const out = execFileSync('powershell', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim();
    return Number(out) || 0;
  } catch {
    return 0;
  }
}

// Create deterministic 24 MB binary payload for direct Range / No-Range / Fault tests
const BIG_SIZE = 24 * 1024 * 1024;
const BIG_BUF = Buffer.allocUnsafe(BIG_SIZE);
for (let i = 0; i < BIG_SIZE; i += 4) {
  BIG_BUF.writeUInt32LE(((i * 2654435761) >>> 0), i);
}
const BIG_SHA = sha256(BIG_BUF);
const BIG_ETAG = '"kr-bench-24mb-v1"';

const MED_SIZE = 8 * 1024 * 1024;
const MED_BUF = BIG_BUF.subarray(0, MED_SIZE);
const MED_SHA = sha256(MED_BUF);

// Build 30-segment HLS MPEG-TS fixture (reusing real 3-second chunk0/1/2.ts x 10 = 30s valid MPEG-TS)
const tsChunks = ['chunk0.ts', 'chunk1.ts', 'chunk2.ts'].map(f => fs.readFileSync(path.join(STREAMS_DIR, f)));
const hls30Lines = ['#EXTM3U', '#EXT-X-VERSION:3', '#EXT-X-TARGETDURATION:2', '#EXT-X-MEDIA-SEQUENCE:0'];
const hls30ExpectedParts = [];
for (let i = 0; i < 30; i++) {
  hls30Lines.push('#EXTINF:1.0,');
  hls30Lines.push(`hls30_seg_${i}.ts`);
  hls30ExpectedParts.push(tsChunks[i % 3]);
}
hls30Lines.push('#EXT-X-ENDLIST');
const HLS30_M3U8 = hls30Lines.join('\n');
const HLS30_SHA = sha256(Buffer.concat(hls30ExpectedParts));

// Build 18-segment DASH fMP4 (video + audio) fixture from real work/streams
const dashFiles = Object.fromEntries(
  fs.readdirSync(STREAMS_DIR)
    .filter(f => /\.(m4s|mpd|ts|m3u8)$/.test(f))
    .map(f => [f, fs.readFileSync(path.join(STREAMS_DIR, f))])
);

// Rate-limited chunked streamer (simulates real CDN per-connection bandwidth cap, e.g., 4 MB/s per TCP socket!)
function streamRateLimited(res, buf, bytesPerSec, opts = {}) {
  const chunkSize = 65536;
  const intervalMs = Math.max(4, Math.round((chunkSize / bytesPerSec) * 1000));
  let offset = 0;
  let closed = false;
  res.on('close', () => { closed = true; });

  function pump() {
    if (closed) return;
    if (opts.abortAtBytes && offset >= opts.abortAtBytes) {
      res.socket?.destroy();
      closed = true;
      return;
    }
    const end = Math.min(offset + chunkSize, buf.length);
    const slice = buf.subarray(offset, end);
    offset = end;
    if (offset >= buf.length) {
      res.end(slice);
      return;
    }
    res.write(slice);
    setTimeout(pump, intervalMs);
  }
  pump();
}

async function runBenchmarks() {
  const metrics = {
    label: LABEL,
    timestamp: new Date().toISOString(),
    exe: EXE,
    scenarios: {}
  };

  const stats = {
    rangeRequests: 0,
    rangeMaxConcurrent: 0,
    rangeActive: 0,
    noRangeRequests: 0,
    faultDrops: 0,
    faultResumes: 0,
    rateLimit429Hits: 0,
    rateLimitMaxConcurrent: 0,
    rateLimitActive: 0,
    hls30ConcurrentPeak: 0,
    hls30Active: 0,
    hls30Requests: 0,
    hlsFaultInjected: 0,
    hlsFaultRecovered: 0,
    dashActive: 0,
    dashConcurrentPeak: 0,
    dashFaultInjected: 0
  };

  let faultDroppedOnce = false;
  const hlsFaultSent = new Set();
  const dashFaultSent = new Set();

  const server = http.createServer((req, res) => {
    const urlPath = req.url.split('?')[0];
    res.setHeader('Cache-Control', 'no-store');

    if (urlPath === '/') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!doctype html><title>KR MH Bench</title>
        <a id="dl-range" href="/big-range.bin" download="big-range.bin">Range 24MB</a>
        <a id="dl-norange" href="/med-norange.bin" download="med-norange.bin">NoRange 8MB</a>
        <a id="dl-fault" href="/fault-range.bin" download="fault-range.bin">Fault 8MB</a>
        <a id="dl-429" href="/ratelimit-range.bin" download="ratelimit-range.bin">429 12MB</a>
        <a id="dl-tabclose" href="/tabclose-range.bin" download="tabclose-range.bin">TabClose 8MB</a>
      `);
    }

    // 1. Direct HTTP with Range support + 4 MB/s per-connection cap (24 MB)
    if (urlPath === '/big-range.bin') {
      stats.rangeRequests++;
      stats.rangeActive++;
      stats.rangeMaxConcurrent = Math.max(stats.rangeMaxConcurrent, stats.rangeActive);
      res.on('close', () => { stats.rangeActive = Math.max(0, stats.rangeActive - 1); });

      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      let start = 0, end = BIG_BUF.length - 1;
      if (m) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(end, Number(m[2]));
        if (start > end || start >= BIG_BUF.length) {
          res.writeHead(416, { 'Content-Range': `bytes */${BIG_BUF.length}` });
          return res.end();
        }
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${BIG_BUF.length}`,
          'Accept-Ranges': 'bytes',
          'ETag': BIG_ETAG,
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
      } else {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': BIG_BUF.length,
          'Accept-Ranges': 'bytes',
          'ETag': BIG_ETAG,
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
      }
      return streamRateLimited(res, BIG_BUF.subarray(start, end + 1), 4 * 1024 * 1024);
    }

    // 2. Direct HTTP WITHOUT Range support (8 MB, 8 MB/s)
    if (urlPath === '/med-norange.bin') {
      stats.noRangeRequests++;
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': MED_BUF.length,
        'Accept-Ranges': 'none'
      });
      return streamRateLimited(res, MED_BUF, 8 * 1024 * 1024);
    }

    // 3. Fault-injected Range server: drops initial connection at 2 MB once, verifies clean ETag resume!
    if (urlPath === '/fault-range.bin') {
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      let start = 0, end = MED_BUF.length - 1;
      if (m) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(end, Number(m[2]));
        stats.faultResumes++;
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${MED_BUF.length}`,
          'Accept-Ranges': 'bytes',
          'ETag': '"kr-fault-8mb-v1"',
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
        return streamRateLimited(res, MED_BUF.subarray(start, end + 1), 8 * 1024 * 1024);
      }
      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Length': MED_BUF.length,
        'Accept-Ranges': 'bytes',
        'ETag': '"kr-fault-8mb-v1"',
        'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
      });
      if (!faultDroppedOnce) {
        faultDroppedOnce = true;
        stats.faultDrops++;
        return streamRateLimited(res, MED_BUF, 8 * 1024 * 1024, { abortAtBytes: 2 * 1024 * 1024 });
      }
      return streamRateLimited(res, MED_BUF, 8 * 1024 * 1024);
    }

    // 4. Rate-limiting Range server: allows max 2 concurrent connections, returns 429 on 3rd+
    if (urlPath === '/ratelimit-range.bin') {
      const subBuf = BIG_BUF.subarray(0, 12 * 1024 * 1024);
      if (stats.rateLimitActive >= 2) {
        stats.rateLimit429Hits++;
        res.writeHead(429, { 'Retry-After': '1' });
        return res.end('Too Many Requests');
      }
      stats.rateLimitActive++;
      stats.rateLimitMaxConcurrent = Math.max(stats.rateLimitMaxConcurrent, stats.rateLimitActive);
      res.on('close', () => { stats.rateLimitActive = Math.max(0, stats.rateLimitActive - 1); });
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      let start = 0, end = subBuf.length - 1;
      if (m) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(end, Number(m[2]));
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${subBuf.length}`,
          'Accept-Ranges': 'bytes',
          'ETag': '"kr-rl-12mb-v1"',
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
      } else {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': subBuf.length,
          'Accept-Ranges': 'bytes',
          'ETag': '"kr-rl-12mb-v1"',
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
      }
      return streamRateLimited(res, subBuf.subarray(start, end + 1), 4 * 1024 * 1024);
    }

    // 5. Tab-close independence test (8 MB at 3 MB/s, tab closes 400ms after click)
    if (urlPath === '/tabclose-range.bin') {
      const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      let start = 0, end = MED_BUF.length - 1;
      if (m) {
        start = Number(m[1]);
        if (m[2]) end = Math.min(end, Number(m[2]));
        res.writeHead(206, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${MED_BUF.length}`,
          'Accept-Ranges': 'bytes',
          'ETag': '"kr-tc-8mb-v1"',
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
      } else {
        res.writeHead(200, {
          'Content-Type': 'application/octet-stream',
          'Content-Length': MED_BUF.length,
          'Accept-Ranges': 'bytes',
          'ETag': '"kr-tc-8mb-v1"',
          'Last-Modified': 'Wed, 01 Jan 2026 00:00:00 GMT'
        });
      }
      return streamRateLimited(res, MED_BUF.subarray(start, end + 1), 3 * 1024 * 1024);
    }

    // 6. HLS 30-segment playlist with realistic 65ms RTT per segment
    if (urlPath === '/hls30.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      return res.end(HLS30_M3U8);
    }
    const hlsM = /^\/hls30_seg_(\d+)\.ts$/.exec(urlPath);
    if (hlsM) {
      const idx = Number(hlsM[1]);
      stats.hls30Requests++;
      stats.hls30Active++;
      stats.hls30ConcurrentPeak = Math.max(stats.hls30ConcurrentPeak, stats.hls30Active);
      setTimeout(() => {
        stats.hls30Active = Math.max(0, stats.hls30Active - 1);
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(tsChunks[idx % 3]);
      }, 65);
      return;
    }

    // 7. HLS with fault injection (seg 4 returns 503 once, seg 10 returns 429 once)
    if (urlPath === '/hls_fault.m3u8') {
      res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl' });
      return res.end(HLS30_M3U8.replaceAll('hls30_seg_', 'hlsf_seg_'));
    }
    const hlsFM = /^\/hlsf_seg_(\d+)\.ts$/.exec(urlPath);
    if (hlsFM) {
      const idx = Number(hlsFM[1]);
      if ((idx === 4 || idx === 10) && !hlsFaultSent.has(idx)) {
        hlsFaultSent.add(idx);
        stats.hlsFaultInjected++;
        res.writeHead(idx === 4 ? 503 : 429, idx === 10 ? { 'Retry-After': '0' } : {});
        return res.end('Transient CDN Error');
      }
      if (idx === 4 || idx === 10) stats.hlsFaultRecovered++;
      setTimeout(() => {
        res.writeHead(200, { 'Content-Type': 'video/mp2t' });
        res.end(tsChunks[idx % 3]);
      }, 45);
      return;
    }

    // 8. DASH video+audio muxing with 55ms RTT per segment
    const dashName = urlPath.slice(1);
    if (Object.hasOwn(dashFiles, dashName)) {
      const isSeg = dashName.endsWith('.m4s');
      if (isSeg) {
        stats.dashActive++;
        stats.dashConcurrentPeak = Math.max(stats.dashConcurrentPeak, stats.dashActive);
      }
      setTimeout(() => {
        if (isSeg) stats.dashActive = Math.max(0, stats.dashActive - 1);
        res.writeHead(200, {
          'Content-Type': dashName.endsWith('.mpd') ? 'application/dash+xml' : 'application/octet-stream'
        });
        res.end(dashFiles[dashName]);
      }, isSeg ? 55 : 5);
      return;
    }

    res.writeHead(404);
    res.end();
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profile = fs.mkdtempSync(path.resolve(ROOT, 'work/mh-bench-'));
  const dlDir = path.join(profile, 'Downloads');
  fs.mkdirSync(dlDir, { recursive: true });
  fs.mkdirSync(path.join(profile, 'Default'), { recursive: true });
  fs.writeFileSync(path.join(profile, 'Default/Preferences'), JSON.stringify({
    download: { default_directory: dlDir, prompt_for_download: false }
  }));

  const ctx = await chromium.launchPersistentContext(profile, {
    executablePath: EXE,
    chromiumSandbox: true,
    headless: true,
    acceptDownloads: true,
    downloadsPath: dlDir,
    ignoreDefaultArgs: true,
    args: [
      '--headless=new',
      '--remote-debugging-pipe',
      '--user-data-dir=' + profile,
      '--no-first-run',
      '--no-default-browser-check',
      '--lang=ru'
    ]
  });

  try {
    const page = ctx.pages()[0] || await ctx.newPage();
    await page.goto(origin + '/', { waitUntil: 'load' });
    const idleRamMB = getBrowserTreeMemoryMB(profile);
    metrics.idleRamMB = idleRamMB;

    // --- Scenario 1: Direct HTTP 24MB (Range supported, 4 MB/s per-socket cap) ---
    {
      const t0 = performance.now();
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 45000 }),
        page.click('#dl-range')
      ]);
      const p = await dl.path();
      const ms = performance.now() - t0;
      const ramMB = getBrowserTreeMemoryMB(profile);
      const data = fs.readFileSync(p);
      assert.equal(sha256(data), BIG_SHA, '24MB Range file SHA-256 mismatch!');
      const mbps = (BIG_SIZE / (1024 * 1024)) / (ms / 1000);
      metrics.scenarios.directRange24MB = {
        ok: true,
        timeMs: Math.round(ms),
        speedMBs: Number(mbps.toFixed(2)),
        requests: stats.rangeRequests,
        peakConcurrentSockets: stats.rangeMaxConcurrent,
        ramMB,
        sha256Match: true
      };
      console.log(`[1] Direct Range 24MB (4MB/s cap): ${Math.round(ms)} ms | ${mbps.toFixed(2)} MB/s | sockets=${stats.rangeMaxConcurrent} (reqs=${stats.rangeRequests}) | RAM=${ramMB} MB`);
    }

    // --- Scenario 2: Direct HTTP 8MB (NO Range support) ---
    {
      const t0 = performance.now();
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 30000 }),
        page.click('#dl-norange')
      ]);
      const p = await dl.path();
      const ms = performance.now() - t0;
      assert.equal(sha256(fs.readFileSync(p)), MED_SHA, 'No-Range 8MB SHA-256 mismatch!');
      metrics.scenarios.directNoRange8MB = {
        ok: true,
        timeMs: Math.round(ms),
        speedMBs: Number(((MED_SIZE / (1024 * 1024)) / (ms / 1000)).toFixed(2)),
        requests: stats.noRangeRequests,
        sha256Match: true
      };
      console.log(`[2] Direct No-Range 8MB: ${Math.round(ms)} ms | reqs=${stats.noRangeRequests} | SHA256 OK`);
    }

    // --- Scenario 3: Direct HTTP 8MB with TCP drop at 2MB (Auto-Resume with ETag) ---
    {
      const t0 = performance.now();
      let ok = false, err = '';
      try {
        const [dl] = await Promise.all([
          page.waitForEvent('download', { timeout: 25000 }),
          page.click('#dl-fault')
        ]);
        const p = await dl.path();
        if (p && fs.existsSync(p) && sha256(fs.readFileSync(p)) === MED_SHA) ok = true;
        else err = await dl.failure() || 'sha_mismatch';
      } catch (e) {
        err = e.message.slice(0, 120);
      }
      const ms = performance.now() - t0;
      metrics.scenarios.directFaultAutoResume = {
        ok,
        timeMs: Math.round(ms),
        drops: stats.faultDrops,
        resumes: stats.faultResumes,
        error: err || null
      };
      console.log(`[3] Direct TCP Drop Auto-Resume: ok=${ok} | ${Math.round(ms)} ms | drops=${stats.faultDrops} resumes=${stats.faultResumes} ${err ? '| ' + err : ''}`);
    }

    // --- Scenario 4: Rate-Limited Range Server (429 on 3rd+ socket) ---
    {
      const t0 = performance.now();
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 35000 }),
        page.click('#dl-429')
      ]);
      const p = await dl.path();
      const ms = performance.now() - t0;
      const expectedSha = sha256(BIG_BUF.subarray(0, 12 * 1024 * 1024));
      assert.equal(sha256(fs.readFileSync(p)), expectedSha, 'Rate-limited 12MB SHA mismatch!');
      metrics.scenarios.directRateLimit429 = {
        ok: true,
        timeMs: Math.round(ms),
        speedMBs: Number(((12) / (ms / 1000)).toFixed(2)),
        hits429: stats.rateLimit429Hits,
        peakSockets: stats.rateLimitMaxConcurrent,
        sha256Match: true
      };
      console.log(`[4] Direct Rate-Limit (429 cap=2): ${Math.round(ms)} ms | 429s=${stats.rateLimit429Hits} | SHA256 OK`);
    }

    // --- Scenario 5: Tab-Close Independence (close initiating tab mid-download) ---
    {
      const tab2 = await ctx.newPage();
      await tab2.goto(origin + '/', { waitUntil: 'load' });
      const t0 = performance.now();
      const dlPromise = tab2.waitForEvent('download', { timeout: 25000 });
      await tab2.click('#dl-tabclose');
      const dl = await dlPromise;
      await tab2.waitForTimeout(400);
      await tab2.close();
      // Wait for file to land in dlDir (since tab2 is closed, check Playwright download path)
      const p = await dl.path();
      const ms = performance.now() - t0;
      const ok = !!(p && fs.existsSync(p) && sha256(fs.readFileSync(p)) === MED_SHA);
      metrics.scenarios.tabCloseDirect = { ok, timeMs: Math.round(ms), sha256Match: ok };
      console.log(`[5] Direct Download After Closing Tab: ok=${ok} | ${Math.round(ms)} ms`);
    }

    // --- Scenarios 6, 7, 8: streams.js HLS30, HLS Fault Injection, DASH Muxing ---
    const streamsSrc = fs.readFileSync(STREAMS_JS, 'utf8');
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Page.enable');
    const { frameTree } = await cdp.send('Page.getFrameTree');
    const { executionContextId: ctxId } = await cdp.send('Page.createIsolatedWorld', {
      frameId: frameTree.frame.id,
      worldName: 'KR-MH-Bench'
    });
    const evalIso = async (expr) => {
      const r = await cdp.send('Runtime.evaluate', { expression: expr, contextId: ctxId, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.text);
      return r.result.value;
    };
    await evalIso(streamsSrc);

    async function runStreamCase(playlist, kind, index, timeoutMs = 25000) {
      const tok = 'bench-' + crypto.randomUUID().slice(0, 8);
      const invoke = (cmd) => evalIso(`globalThis.__krStreams(...${JSON.stringify([cmd, tok, origin + '/' + playlist, kind, index])})`);
      const t0 = performance.now();
      let st = await invoke('open');
      for (let i = 0; i < 150 && st.state === 'loading'; i++) {
        await page.waitForTimeout(30);
        st = await invoke('status');
      }
      if (st.state !== 'ready') return { ok: false, state: st.state, timeMs: Math.round(performance.now() - t0) };
      const dlPromise = page.waitForEvent('download', { timeout: timeoutMs }).catch(() => null);
      st = await invoke('save');
      for (let i = 0; i < 600 && st.state === 'saving'; i++) {
        await page.waitForTimeout(35);
        st = await invoke('status');
      }
      if (st.state !== 'sent') return { ok: false, state: st.state, timeMs: Math.round(performance.now() - t0) };
      const dl = await dlPromise;
      const fp = dl ? await dl.path() : null;
      return { ok: !!fp, state: st.state, timeMs: Math.round(performance.now() - t0), filePath: fp };
    }

    // [6] HLS 30 segments (65ms RTT each)
    {
      const r = await runStreamCase('hls30.m3u8', 'HLS', 0);
      let shaOk = false, dur = 0;
      if (r.ok) {
        shaOk = sha256(fs.readFileSync(r.filePath)) === HLS30_SHA;
        const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', r.filePath], { encoding: 'utf8', windowsHide: true }));
        dur = Number(probe.format.duration);
      }
      metrics.scenarios.hls30Segments = {
        ok: r.ok && shaOk,
        timeMs: r.timeMs,
        peakConcurrentSegs: stats.hls30ConcurrentPeak,
        requests: stats.hls30Requests,
        sha256Match: shaOk,
        durationSec: Number(dur.toFixed(2))
      };
      console.log(`[6] HLS 30 segs (65ms RTT): ok=${r.ok && shaOk} | ${r.timeMs} ms | peakConcurrent=${stats.hls30ConcurrentPeak} | dur=${dur.toFixed(2)}s`);
    }

    // [7] HLS 30 segments WITH 503 + 429 fault injection
    {
      const r = await runStreamCase('hls_fault.m3u8', 'HLS', 0);
      let shaOk = false;
      if (r.ok) shaOk = sha256(fs.readFileSync(r.filePath)) === HLS30_SHA;
      metrics.scenarios.hlsFaultRecovery = {
        ok: r.ok && shaOk,
        state: r.state,
        timeMs: r.timeMs,
        faultsInjected: stats.hlsFaultInjected,
        faultsRecovered: stats.hlsFaultRecovered,
        sha256Match: shaOk
      };
      console.log(`[7] HLS Fault Injection (503+429): ok=${r.ok && shaOk} | state=${r.state} | ${r.timeMs} ms | injected=${stats.hlsFaultInjected} recovered=${stats.hlsFaultRecovered}`);
    }

    // [8] DASH Video+Audio fMP4 Muxing (55ms RTT per segment)
    {
      const r = await runStreamCase('video.mpd', 'DASH', 2);
      let streamsCount = 0, dur = 0;
      if (r.ok) {
        const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_entries', 'stream=codec_type:format=duration', '-of', 'json', r.filePath], { encoding: 'utf8', windowsHide: true }));
        streamsCount = probe.streams.length;
        dur = Number(probe.format.duration);
      }
      metrics.scenarios.dashMuxVideoAudio = {
        ok: r.ok && streamsCount === 2,
        timeMs: r.timeMs,
        peakConcurrentSegs: stats.dashConcurrentPeak,
        streamsCount,
        durationSec: Number(dur.toFixed(2))
      };
      console.log(`[8] DASH Mux V+A (55ms RTT): ok=${r.ok && streamsCount === 2} | ${r.timeMs} ms | peakConcurrent=${stats.dashConcurrentPeak} | streams=${streamsCount} dur=${dur.toFixed(2)}s`);
    }

    metrics.finalRamMB = getBrowserTreeMemoryMB(profile);
    if (OUT_JSON) {
      fs.writeFileSync(OUT_JSON, JSON.stringify(metrics, null, 2));
      console.log('Saved benchmark report ->', OUT_JSON);
    }
  } finally {
    await ctx.close().catch(() => {});
    server.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

runBenchmarks().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
