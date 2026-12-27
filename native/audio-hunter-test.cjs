const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const cp = require('node:child_process');
const os = require('node:os');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const root = path.resolve(__dirname, '..');
const exe = path.resolve(process.env.KR_TEST_EXE || path.join(root, 'native/src/out/KR/chrome.exe'));
const ffmpegExe = path.join(path.dirname(exe), 'Media/ffmpeg.exe');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-audio-3211-'));
const dlDir = path.join(tmpDir, 'downloads');
const profDir = path.join(tmpDir, 'profile');
fs.mkdirSync(dlDir, { recursive: true });
fs.mkdirSync(path.join(profDir, 'Default'), { recursive: true });
fs.writeFileSync(path.join(profDir, 'Default/Preferences'), JSON.stringify({
  download: { default_directory: dlDir, prompt_for_download: false }
}));

// Generate real audio fixtures with distinct durations so we verify the EXACT song was saved:
// Track 1: 4s HLS (2x 2s .ts segments, 440Hz)
// Track 2: 6s HLS (3x 2s .ts segments, 880Hz)
// Track 3: 5s Direct MP3 (128kbps, 660Hz)
// Track 4: 4s Direct FLAC (520Hz)
// Track 5 (VK/okcdn SegmentBase DASH): 7s fMP4 M4A (192kbps, 330Hz) + 165KB raw HTTP-200 moof fragment
// Track 6 (DASH SegmentTemplate w/ init + duration, no SegmentTimeline): 6s fMP4 split into init.mp4 + seg1..seg3.m4s
const hls1Dir = path.join(tmpDir, 'hls1');
const hls2Dir = path.join(tmpDir, 'hls2');
const dashTplDir = path.join(tmpDir, 'dash_tpl');
fs.mkdirSync(hls1Dir);
fs.mkdirSync(hls2Dir);
fs.mkdirSync(dashTplDir);

cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=4',
  '-c:a', 'aac', '-b:a', '128k', '-f', 'hls', '-hls_time', '2', '-hls_list_size', '0',
  '-hls_segment_filename', path.join(hls1Dir, 'seg%d.ts'), path.join(hls1Dir, 'index.m3u8')
], { windowsHide: true });

cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=880:duration=6',
  '-c:a', 'aac', '-b:a', '128k', '-f', 'hls', '-hls_time', '2', '-hls_list_size', '0',
  '-hls_segment_filename', path.join(hls2Dir, 'seg%d.ts'), path.join(hls2Dir, 'index.m3u8')
], { windowsHide: true });

const mp3Src = path.join(tmpDir, 'direct.mp3');
cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=660:duration=5',
  '-c:a', 'libmp3lame', '-b:a', '192k', mp3Src, '-y'
], { windowsHide: true });

const flacSrc = path.join(tmpDir, 'direct.flac');
cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=520:duration=4',
  '-c:a', 'flac', flacSrc, '-y'
], { windowsHide: true });

// VK/okcdn-style full on-demand DASH M4A (7s, 192k) + lower bitrate (3s fake/64k to prove highest bandwidth is chosen)
const okcdnFull7s = path.join(tmpDir, 'okcdn_full_7s.m4a');
cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=7',
  '-c:a', 'aac', '-b:a', '192k', '-movflags', 'frag_keyframe+empty_moov+dash', okcdnFull7s, '-y'
], { windowsHide: true });
const okcdnLow3s = path.join(tmpDir, 'okcdn_low_3s.m4a');
cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=220:duration=3',
  '-c:a', 'aac', '-b:a', '64k', '-movflags', 'frag_keyframe+empty_moov+dash', okcdnLow3s, '-y'
], { windowsHide: true });

// Extract raw moof-only fragment (~165KB padded or real moof) to simulate okcdn HTTP 200 audio/mp4 fragment!
const rawFull7s = fs.readFileSync(okcdnFull7s);
const moofIdx = rawFull7s.indexOf('moof') - 4;
assert.ok(moofIdx > 0, 'Expected moof box in fragmented m4a');
const rawMoofChunk = rawFull7s.subarray(moofIdx);
// Pad to ~165KB with a trailing free box so it mirrors real 165KB okcdn segment size
const freePadLen = Math.max(8, 165000 - rawMoofChunk.length);
const freeBox = Buffer.alloc(freePadLen);
freeBox.writeUInt32BE(freePadLen, 0);
freeBox.write('free', 4, 'ascii');
const okcdn165kFrag = Buffer.concat([rawMoofChunk, freeBox]);

// DASH SegmentTemplate fixture (6s, 3x 2s segments + init segment via ffmpeg -f dash)
cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=587:duration=6',
  '-c:a', 'aac', '-b:a', '128k', '-f', 'dash', '-seg_duration', '2',
  '-init_seg_name', 'init-$RepresentationID$.m4s',
  '-media_seg_name', 'chunk-$RepresentationID$-$Number%05d$.m4s',
  'manifest.mpd'
], { cwd: dashTplDir, windowsHide: true });

function probeAudio(filePath) {
  const r = cp.spawnSync(ffmpegExe, ['-hide_banner', '-v', 'info', '-xerror', '-i', filePath, '-map', '0:a:0', '-f', 'null', '-'], {
    encoding: 'utf8',
    windowsHide: true
  });
  const err = r.stderr || '';
  const durMatch = err.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  const durSec = durMatch ? (+durMatch[1] * 3600 + +durMatch[2] * 60 + parseFloat(durMatch[3])) : 0;
  return { ok: r.status === 0, durSec, size: fs.statSync(filePath).size, stderr: err };
}

const server = http.createServer((req, res) => {
  const parsed = new URL(req.url, 'http://127.0.0.1');
  const u = parsed.pathname;
  if (u === '/bad-video-frag') {
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': rawMoofChunk.length });
    res.end(rawMoofChunk);
  } else if (u === '/okcdn-video-only') {
    // Video-only DASH MPD on same host (must NOT be chosen over audio DASH, and must fail cleanly with -13 if tried!)
    const mpd = `<?xml version="1.0" encoding="UTF-8"?><MPD mediaPresentationDuration="PT10S" type="static"><Period duration="PT10S"><AdaptationSet id="1" mimeType="video/mp4"><Representation id="1" bandwidth="500000" codecs="avc1.64001E"><BaseURL>/bad-video-frag</BaseURL><SegmentBase indexRange="0-100"><Initialization range="0-50"/></SegmentBase></Representation></AdaptationSet></Period></MPD>`;
    res.writeHead(200, { 'Content-Type': 'application/dash+xml', 'Content-Length': Buffer.byteLength(mpd) });
    res.end(mpd);
  } else if (u === '/okcdn' && parsed.searchParams.get('ct') === '6') {
    // Exact okcdn.ru MPD structure: NO "audio" in URL, &amp; entities in BaseURL, video+audio AdaptationSets, multi-bitrate audio, SegmentBase!
    const mid = parsed.searchParams.get('mid') || '4424214456431';
    const mpd = `<?xml version="1.0" encoding="UTF-8" standalone="no"?><MPD xmlns="urn:mpeg:dash:schema:mpd:2011" mediaPresentationDuration="PT7.00S" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011" type="static"><Period duration="PT7.00S"><AdaptationSet id="1" segmentAlignment="true"><Representation id="1" bandwidth="640000" codecs="avc1.64001E" mimeType="video/mp4" width="640" height="360"><BaseURL>/bad-video-frag</BaseURL><SegmentBase indexRange="0-100"><Initialization range="0-50"/></SegmentBase></Representation></AdaptationSet><AdaptationSet id="2" mimeType="audio/mp4" segmentAlignment="true"><Representation id="7" bandwidth="64000" codecs="mp4a.40.2"><BaseURL>/okcdn?mid=${mid}&amp;type=low&amp;ct=12&amp;full=1</BaseURL><SegmentBase indexRange="818-897"><Initialization range="0-817"/></SegmentBase></Representation><Representation id="11" bandwidth="256000" codecs="mp4a.40.2"><BaseURL>/okcdn?mid=${mid}&amp;type=high&amp;ct=12&amp;full=1</BaseURL><SegmentBase indexRange="818-897"><Initialization range="0-817"/></SegmentBase></Representation></AdaptationSet></Period></MPD>`;
    res.writeHead(200, { 'Content-Type': 'application/dash+xml', 'Content-Length': Buffer.byteLength(mpd) });
    res.end(mpd);
  } else if (u === '/okcdn' && parsed.searchParams.get('ct') === '12') {
    if (parsed.searchParams.get('full') === '1') {
      const b = fs.readFileSync(parsed.searchParams.get('type') === 'high' ? okcdnFull7s : okcdnLow3s);
      res.writeHead(200, { 'Content-Type': 'audio/mp4', 'Content-Length': b.length });
      res.end(b);
    } else {
      // HTTP 200 165KB raw moof fragment (NO HTTP 206!) — exact VK/okcdn.ru trap from 3.2.10!
      res.writeHead(200, { 'Content-Type': 'audio/mp4', 'Content-Length': okcdn165kFrag.length });
      res.end(okcdn165kFrag);
    }
  } else if (u === '/dash-drm.mpd') {
    const mpd = `<?xml version="1.0" encoding="UTF-8"?><MPD mediaPresentationDuration="PT10S" type="static"><Period duration="PT10S"><AdaptationSet id="2" mimeType="audio/mp4"><ContentProtection schemeIdUri="urn:uuid:edef8ba9-79d6-4ace-a3c8-27dcd51d21ed"/><Representation id="1" bandwidth="128000" codecs="mp4a.40.2"><BaseURL>/okcdn?ct=12&amp;full=1&amp;type=high</BaseURL></Representation></AdaptationSet></Period></MPD>`;
    res.writeHead(200, { 'Content-Type': 'application/dash+xml', 'Content-Length': Buffer.byteLength(mpd) });
    res.end(mpd);
  } else if (u.startsWith('/dash_tpl/')) {
    const f = path.join(dashTplDir, path.basename(u));
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    let b = fs.readFileSync(f);
    const ct = f.endsWith('.mpd') ? 'application/dash+xml' : 'audio/mp4';
    res.writeHead(200, { 'Content-Type': ct, 'Content-Length': b.length });
    res.end(b);
  } else if (u.startsWith('/audio/hls1/')) {
    const f = path.join(hls1Dir, path.basename(u));
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    const ct = f.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t';
    const b = fs.readFileSync(f);
    res.writeHead(200, { 'Content-Type': ct, 'Content-Length': b.length });
    res.end(b);
  } else if (u.startsWith('/audio/hls2/')) {
    const f = path.join(hls2Dir, path.basename(u));
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    const ct = f.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t';
    const b = fs.readFileSync(f);
    res.writeHead(200, { 'Content-Type': ct, 'Content-Length': b.length });
    res.end(b);
  } else if (u === '/audio/encrypted/index.m3u8') {
    const m3u8 = '#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:4\n#EXT-X-KEY:METHOD=AES-128,URI="https://127.0.0.1/key.key"\n#EXTINF:4.0,\nseg0.ts\n#EXT-X-ENDLIST\n';
    res.writeHead(200, { 'Content-Type': 'application/vnd.apple.mpegurl', 'Content-Length': Buffer.byteLength(m3u8) });
    res.end(m3u8);
  } else if (u === '/audio/direct.mp3') {
    const b = fs.readFileSync(mp3Src);
    res.writeHead(200, { 'Content-Type': 'audio/mpeg', 'Content-Length': b.length });
    res.end(b);
  } else if (u === '/audio/direct.flac') {
    const b = fs.readFileSync(flacSrc);
    res.writeHead(200, { 'Content-Type': 'audio/flac', 'Content-Length': b.length });
    res.end(b);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Set-Cookie': 'vk_sid=test123; Path=/' });
    res.end(`<!doctype html><html><body style="background:#141414;color:#eee;padding:24px;font-family:sans-serif">
      <h2>VK Music / DASH Local Test Stand</h2>
      <audio id="fragAudio" controls style="display:none;width:420px;height:40px;margin:8px 0"></audio>
      <div id="row1" class="audio_row" data-full-id="100_1" style="display:flex;align-items:center;gap:12px;width:580px;height:46px;padding:6px 12px;margin:6px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">Сергей Лазарев</span> — <span class="audio_row__title_inner">Самообман</span></div>
      </div>
      <div id="row2" class="audio_row" data-full-id="100_2" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">Кино</span> — <span class="audio_row__title_inner">Группа крови</span></div>
      </div>
      <div id="row3" class="audio_row" data-full-id="100_3" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">Защищённый Артист</span> — <span class="audio_row__title_inner">DRM Трек</span></div>
      </div>
      <div id="row4" class="audio_row" data-full-id="100_4" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">Прямой MP3</span> — <span class="audio_row__title_inner">Без Перекодировки</span></div>
      </div>
      <div id="row5" class="audio_row" data-full-id="100_5" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">Тест FLAC</span> — <span class="audio_row__title_inner">Чистый Звук</span></div>
      </div>
      <div id="row6" class="audio_row" data-full-id="100_6" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">VK DASH</span> — <span class="audio_row__title_inner">Окцдн Трек</span></div>
      </div>
      <div id="row7" class="audio_row" data-full-id="100_7" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div><span class="audio_row__performer">DASH Шаблон</span> — <span class="audio_row__title_inner">Сегменты Инит</span></div>
      </div>
      <script>
        window.activateUrls = async (rowId, artist, title, urls) => {
          for (const el of document.querySelectorAll('.audio_row')) {
            el.classList.remove('audio_row__playing');
            const b = el.querySelector('.playbtn');
            b.setAttribute('aria-label', 'Воспроизвести');
            b.textContent = 'Play';
          }
          const row = document.getElementById(rowId);
          row.classList.add('audio_row__playing');
          const btn = row.querySelector('.playbtn');
          btn.setAttribute('aria-label', 'Пауза');
          btn.textContent = 'Pause';
          if ('mediaSession' in navigator) {
            navigator.mediaSession.metadata = new MediaMetadata({ artist, title });
          }
          for (const u of urls) {
            await fetch(u).then(r => r.arrayBuffer());
          }
        };
      </script>
    </body></html>`);
  }
});

async function clickFirstMenuOptionOnRow(p, rowSel) {
  const box = await p.locator(rowSel).boundingBox();
  await p.mouse.move(box.x + 120, box.y + 30);
  await p.mouse.move(box.x + 140, box.y + 32);
  await p.waitForTimeout(450);
  const pillCenter = await p.evaluate(() => {
    const h = document.querySelector('div[data-kr-media-pill="1"]');
    if (!h || h.style.display === 'none') return null;
    const r = h.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, top: r.top };
  });
  assert.ok(pillCenter, 'Pill did not appear on ' + rowSel);
  assert.ok(Math.abs(pillCenter.top - (box.y + 6)) <= 14, `Pill misaligned on ${rowSel}: pillTop=${pillCenter.top} boxY=${box.y}`);
  await p.mouse.click(pillCenter.x, pillCenter.y);
  await p.waitForTimeout(300);
  await p.mouse.click(pillCenter.x - 45, pillCenter.y + 62);
}

async function waitFile(name, timeoutMs = 15000) {
  const full = path.join(dlDir, name);
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (fs.existsSync(full) && fs.statSync(full).size > 2048) return full;
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for ' + name + '; dir=' + JSON.stringify(fs.readdirSync(dlDir)));
}

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const ctx = await chromium.launchPersistentContext(profDir, {
    executablePath: exe,
    headless: true,
    viewport: { width: 1280, height: 960 },
    chromiumSandbox: true,
    ignoreDefaultArgs: true,
    args: ['--headless=new', '--window-size=1280,960', '--remote-debugging-pipe', '--user-data-dir=' + profDir, '--lang=ru', '--no-first-run', '--no-default-browser-check', `http://127.0.0.1:${port}/`]
  });
  try {
    const p = ctx.pages()[0] || await ctx.waitForEvent('page', { timeout: 15000 });
    await p.goto(`http://127.0.0.1:${port}/`);
    await p.waitForSelector('#row1');

    // TEST 1: VK/okcdn.ru DASH SegmentBase + &amp; + multi-bitrate + HTTP 200 165KB M4A moof chunk AFTER MPD!
    // Also fetch a video-only DASH earlier to prove video DASH is skipped.
    await p.evaluate(() => window.activateUrls('row6', 'VK DASH', 'Окцдн Трек', [
      '/okcdn-video-only',
      '/okcdn?mid=4424214456431&ct=6',
      '/okcdn?mid=4424214456431&ct=12&bytes=0-165000'
    ]));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row6');
    const file6 = await waitFile('VK DASH — Окцдн Трек.mp3');
    const pr6 = probeAudio(file6);
    console.log('TEST1_VK_OKCDN_DASH_7S:', { file: path.basename(file6), ok: pr6.ok, dur: pr6.durSec, size: pr6.size });
    assert.equal(pr6.ok, true);
    assert.ok(pr6.durSec >= 6.5 && pr6.durSec <= 7.6, 'Expected 7s high-bitrate okcdn DASH audio, got ' + pr6.durSec);

    // TEST 2: Automatic Fragment-to-DASH recovery (HTTP 200 M4A fragment without bytes= query -> SniffKind::kFragment -> TryFallbackAudio -> DASH!)
    await p.waitForTimeout(3500);
    await p.evaluate((base) => {
      const a = document.getElementById('fragAudio');
      // Point direct <audio> src directly to an HTTP 200 raw moof fragment URL (NO bytes= param!)
      a.src = base + '/okcdn?mid=4424214456431&ct=12';
      a.style.display = 'block';
      a.style.width = '400px';
      a.style.height = '40px';
    }, `http://127.0.0.1:${port}`);
    await p.evaluate(() => window.activateUrls('row6', 'Авто Рекавери', 'Из Фрагмента', [
      '/okcdn?mid=4424214456431&ct=6'
    ]));
    await p.waitForTimeout(500);
    // Hover the <audio> element whose directSrc is the raw moof fragment -> triggers mode 5 direct -> kFragment -> TryFallbackAudio -> okcdn DASH!
    const abox = await p.locator('#fragAudio').boundingBox();
    await p.mouse.move(abox.x + 80, abox.y + 20);
    await p.mouse.move(abox.x + 100, abox.y + 20);
    await p.waitForTimeout(450);
    const apill = await p.evaluate(() => {
      const h = document.querySelector('div[data-kr-media-pill="1"]');
      if (!h || h.style.display === 'none') return null;
      const r = h.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    assert.ok(apill, 'Pill did not appear on #fragAudio');
    await p.mouse.click(apill.x, apill.y);
    await p.waitForTimeout(300);
    await p.mouse.click(apill.x - 45, apill.y + 62);
    const fileRec = await waitFile('Авто Рекавери — Из Фрагмента.mp3');
    const prRec = probeAudio(fileRec);
    console.log('TEST2_FRAGMENT_AUTO_RECOVERY_7S:', { file: path.basename(fileRec), ok: prRec.ok, dur: prRec.durSec, size: prRec.size });
    assert.equal(prRec.ok, true);
    assert.ok(prRec.durSec >= 6.5 && prRec.durSec <= 7.6, 'Expected 7s recovered DASH audio, got ' + prRec.durSec);
    await p.evaluate(() => { const a = document.getElementById('fragAudio'); a.removeAttribute('src'); a.style.display = 'none'; });

    // TEST 3: DASH SegmentTemplate with init segment + segments (6s)
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateUrls('row7', 'DASH Шаблон', 'Сегменты Инит', ['/dash_tpl/manifest.mpd']));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row7');
    const file7 = await waitFile('DASH Шаблон — Сегменты Инит.mp3');
    const pr7 = probeAudio(file7);
    console.log('TEST3_DASH_TEMPLATE_INIT_6S:', { file: path.basename(file7), ok: pr7.ok, dur: pr7.durSec, size: pr7.size });
    assert.equal(pr7.ok, true);
    assert.ok(pr7.durSec >= 5.5 && pr7.durSec <= 6.6, 'Expected 6s DASH SegmentTemplate audio, got ' + pr7.durSec);

    // TEST 4: Track 1 (4s unencrypted HLS) + stray video/mp4 fragment AFTER it + unplayed row check
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateUrls('row1', 'Сергей Лазарев', 'Самообман', ['/audio/hls1/index.m3u8', '/bad-video-frag']));
    await p.waitForTimeout(700);
    const box2 = await p.locator('#row2').boundingBox();
    await p.mouse.move(box2.x + 120, box2.y + 30);
    await p.mouse.move(box2.x + 135, box2.y + 31);
    await p.waitForTimeout(350);
    const hiddenOnUnplayed = await p.evaluate(() => {
      const h = document.querySelector('div[data-kr-media-pill="1"]');
      return !h || h.style.display === 'none';
    });
    assert.equal(hiddenOnUnplayed, true, 'Unplayed row must NOT blindly grab another song!');

    await clickFirstMenuOptionOnRow(p, '#row1');
    const file1 = await waitFile('Сергей Лазарев — Самообман.mp3');
    const pr1 = probeAudio(file1);
    console.log('TEST4_HLS_4S:', { file: path.basename(file1), ok: pr1.ok, dur: pr1.durSec, size: pr1.size });
    assert.equal(pr1.ok, true);
    assert.ok(pr1.durSec >= 3.5 && pr1.durSec <= 4.6, 'Expected ~4s Track 1, got ' + pr1.durSec);

    // TEST 5: Switch to Track 2 (6s HLS)
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateUrls('row2', 'Кино', 'Группа крови', ['/audio/hls2/index.m3u8']));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row2');
    const file2 = await waitFile('Кино — Группа крови.mp3');
    const pr2 = probeAudio(file2);
    console.log('TEST5_HLS_6S:', { file: path.basename(file2), ok: pr2.ok, dur: pr2.durSec, size: pr2.size });
    assert.equal(pr2.ok, true);
    assert.ok(pr2.durSec >= 5.5 && pr2.durSec <= 6.6, 'Expected ~6s Track 2, got ' + pr2.durSec);

    // TEST 6: Encrypted DASH ContentProtection DRM -> cleanly rejected with human Russian DRM reason
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateUrls('row3', 'Защищённый Артист', 'DRM Трек', ['/dash-drm.mpd']));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row3');
    await p.waitForTimeout(1500);
    const hasDrmFile = fs.readdirSync(dlDir).some(f => f.includes('DRM'));
    assert.equal(hasDrmFile, false, 'Encrypted DASH stream must not produce a broken output file');
    const pill3 = await p.evaluate(() => {
      const h = document.querySelector('div[data-kr-media-pill="1"]');
      const r = h.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    });
    await p.mouse.click(pill3.x, pill3.y);
    await p.waitForTimeout(250);
    const cdp = await ctx.newCDPSession(p);
    const { root: domRoot } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
    const { nodeId: pillNodeId } = await cdp.send('DOM.querySelector', { nodeId: domRoot.nodeId, selector: 'div[data-kr-media-pill="1"]' });
    const { node: pillDesc } = await cdp.send('DOM.describeNode', { nodeId: pillNodeId, depth: -1, pierce: true });
    let metaText = '';
    (function walk(n) {
      if (!n) return;
      if (n.attributes && n.attributes.includes('meta')) {
        for (const ch of (n.children || [])) if (ch.nodeValue) metaText += ch.nodeValue;
      }
      for (const ch of (n.children || [])) walk(ch);
      for (const sr of (n.shadowRoots || [])) walk(sr);
    })(pillDesc);
    console.log('TEST6_DASH_DRM_MSG:', metaText);
    assert.ok(metaText.includes('шифрованием') || metaText.includes('DRM'), 'Expected human DRM error message, got: ' + metaText);
    assert.ok(!metaText.includes('-1094995529'), 'Must never show raw numeric error code');
    await p.mouse.click(10, 10);
    await p.waitForTimeout(250);

    // TEST 7: Direct MP3 lossless copy (5s) + FLAC -> MP3 (4s)
    await p.evaluate(() => window.activateUrls('row4', 'Прямой MP3', 'Без Перекодировки', ['/audio/direct.mp3']));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row4');
    const file4 = await waitFile('Прямой MP3 — Без Перекодировки.mp3');
    const pr4 = probeAudio(file4);
    console.log('TEST7_DIRECT_MP3_COPY:', { file: path.basename(file4), ok: pr4.ok, dur: pr4.durSec, size: pr4.size });
    assert.equal(pr4.ok, true);
    assert.ok(pr4.durSec >= 4.5 && pr4.durSec <= 5.5, 'Expected ~5s MP3, got ' + pr4.durSec);

    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateUrls('row5', 'Тест FLAC', 'Чистый Звук', ['/audio/direct.flac']));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row5');
    const file5 = await waitFile('Тест FLAC — Чистый Звук.mp3');
    const pr5 = probeAudio(file5);
    console.log('TEST8_FLAC_TO_MP3:', { file: path.basename(file5), ok: pr5.ok, dur: pr5.durSec, size: pr5.size });
    assert.equal(pr5.ok, true);
    assert.ok(pr5.durSec >= 3.5 && pr5.durSec <= 4.6, 'Expected ~4s FLAC->MP3, got ' + pr5.durSec);

    console.log('ALL_AUDIO_HUNTER_3211_TESTS_PASS=true');
  } finally {
    await ctx.close();
    server.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});
