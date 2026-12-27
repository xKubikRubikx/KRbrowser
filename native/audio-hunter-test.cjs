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

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kr-audio-3210-'));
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
const hls1Dir = path.join(tmpDir, 'hls1');
const hls2Dir = path.join(tmpDir, 'hls2');
fs.mkdirSync(hls1Dir);
fs.mkdirSync(hls2Dir);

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

// Fake video/mp4 fMP4 moof-only fragment (simulates vk-probe.cjs failure case)
const fragMp4 = path.join(tmpDir, 'frag.mp4');
cp.execFileSync(ffmpegExe, [
  '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=duration=4',
  '-c:a', 'aac', '-movflags', 'frag_keyframe+empty_moov', fragMp4, '-y'
], { windowsHide: true });
const rawFrag = fs.readFileSync(fragMp4);
const badMoofBuf = rawFrag.subarray(rawFrag.indexOf('moof') - 4);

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
  const u = req.url.split('?')[0];
  if (u === '/bad-video-frag') {
    res.writeHead(200, { 'Content-Type': 'video/mp4', 'Content-Length': badMoofBuf.length });
    res.end(badMoofBuf);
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
      <h2>VK Music Local Test Stand</h2>
      <div id="row1" class="audio_row" data-full-id="100_1" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div>
          <span class="audio_row__performer">Сергей Лазарев</span> —
          <span class="audio_row__title_inner">Самообман</span>
        </div>
      </div>
      <div id="row2" class="audio_row" data-full-id="100_2" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div>
          <span class="audio_row__performer">Кино</span> —
          <span class="audio_row__title_inner">Группа крови</span>
        </div>
      </div>
      <div id="row3" class="audio_row" data-full-id="100_3" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div>
          <span class="audio_row__performer">Защищённый Артист</span> —
          <span class="audio_row__title_inner">DRM Трек</span>
        </div>
      </div>
      <div id="row4" class="audio_row" data-full-id="100_4" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div>
          <span class="audio_row__performer">Прямой MP3</span> —
          <span class="audio_row__title_inner">Без Перекодировки</span>
        </div>
      </div>
      <div id="row5" class="audio_row" data-full-id="100_5" style="display:flex;align-items:center;gap:12px;width:580px;height:62px;padding:8px 12px;margin:8px 0;background:#222;border-radius:10px">
        <button class="playbtn" aria-label="Воспроизвести">Play</button>
        <div>
          <span class="audio_row__performer">Тест FLAC</span> —
          <span class="audio_row__title_inner">Чистый Звук</span>
        </div>
      </div>
      <audio id="blobPlayer" style="display:none"></audio>
      <script>
        window.activateTrack = async (rowId, artist, title, mediaUrl, fetchBadVideoAfter) => {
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
          await fetch(mediaUrl).then(r => r.arrayBuffer());
          if (fetchBadVideoAfter) {
            // Simulate a video/mp4 feed fragment arriving AFTER the song!
            await fetch('/bad-video-frag').then(r => r.arrayBuffer());
          }
        };
      </script>
    </body></html>`);
  }
});

async function clickFirstMenuOptionOnRow(p, rowSel) {
  const box = await p.locator(rowSel).boundingBox();
  // Move across the row so pointermove triggers overlay positioning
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
  // Click #1 menu item ("♪ Скачать MP3")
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
    chromiumSandbox: true,
    ignoreDefaultArgs: true,
    args: ['--headless=new', '--remote-debugging-pipe', '--user-data-dir=' + profDir, '--lang=ru', '--no-first-run', '--no-default-browser-check', `http://127.0.0.1:${port}/`]
  });
  try {
    const p = ctx.pages()[0] || await ctx.waitForEvent('page', { timeout: 15000 });
    await p.goto(`http://127.0.0.1:${port}/`);
    await p.waitForSelector('#row1');

    // Test 1: Track 1 (4s unencrypted HLS) + stray video/mp4 fragment arriving AFTER it!
    await p.evaluate(() => window.activateTrack('row1', 'Сергей Лазарев', 'Самообман', '/audio/hls1/index.m3u8', true));
    await p.waitForTimeout(700);
    // Hovering UNPLAYED #row2 must NOT show pill!
    const box2 = await p.locator('#row2').boundingBox();
    await p.mouse.move(box2.x + 120, box2.y + 30);
    await p.mouse.move(box2.x + 135, box2.y + 31);
    await p.waitForTimeout(350);
    const hiddenOnUnplayed = await p.evaluate(() => {
      const h = document.querySelector('div[data-kr-media-pill="1"]');
      return !h || h.style.display === 'none';
    });
    assert.equal(hiddenOnUnplayed, true, 'Unplayed row must NOT blindly grab another song!');

    // Now download Track 1
    await clickFirstMenuOptionOnRow(p, '#row1');
    const file1 = await waitFile('Сергей Лазарев — Самообман.mp3');
    const pr1 = probeAudio(file1);
    console.log('TEST1_HLS_4S:', { file: path.basename(file1), ok: pr1.ok, dur: pr1.durSec, size: pr1.size });
    assert.equal(pr1.ok, true);
    assert.ok(pr1.durSec >= 3.5 && pr1.durSec <= 4.6, 'Expected ~4s Track 1, got ' + pr1.durSec);

    // Test 2: Switch to Track 2 (6s unencrypted HLS) -> must download Track 2 (~6s), NOT Track 1!
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateTrack('row2', 'Кино', 'Группа крови', '/audio/hls2/index.m3u8', false));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row2');
    const file2 = await waitFile('Кино — Группа крови.mp3');
    const pr2 = probeAudio(file2);
    console.log('TEST2_HLS_6S:', { file: path.basename(file2), ok: pr2.ok, dur: pr2.durSec, size: pr2.size });
    assert.equal(pr2.ok, true);
    assert.ok(pr2.durSec >= 5.5 && pr2.durSec <= 6.6, 'Expected ~6s Track 2, got ' + pr2.durSec);

    // Test 3: Encrypted HLS AES-128 -> must NOT save broken file and must show human Russian DRM reason (never -1094995529)!
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateTrack('row3', 'Защищённый Артист', 'DRM Трек', '/audio/encrypted/index.m3u8', false));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row3');
    await p.waitForTimeout(1500);
    const hasDrmFile = fs.readdirSync(dlDir).some(f => f.includes('DRM'));
    assert.equal(hasDrmFile, false, 'Encrypted stream must not produce a broken output file');
    // Click pill to open menu and read shadow DOM .meta text via CDP
    const box3 = await p.locator('#row3').boundingBox();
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
    console.log('TEST3_DRM_MSG:', metaText);
    assert.ok(metaText.includes('шифрованием') || metaText.includes('DRM'), 'Expected human DRM error message, got: ' + metaText);
    assert.ok(!metaText.includes('-1094995529'), 'Must never show raw numeric error code');
    // Close menu before moving to row4
    await p.mouse.click(10, 10);
    await p.waitForTimeout(250);
    console.log('TEST3_ENCRYPTED_HLS_REJECTED: OK');

    // Test 4: Direct MP3 copy without re-encoding (5s)
    await p.evaluate(() => window.activateTrack('row4', 'Прямой MP3', 'Без Перекодировки', '/audio/direct.mp3', false));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row4');
    const file4 = await waitFile('Прямой MP3 — Без Перекодировки.mp3');
    const pr4 = probeAudio(file4);
    console.log('TEST4_DIRECT_MP3_COPY:', { file: path.basename(file4), ok: pr4.ok, dur: pr4.durSec, size: pr4.size });
    assert.equal(pr4.ok, true);
    assert.ok(pr4.durSec >= 4.5 && pr4.durSec <= 5.5, 'Expected ~5s MP3, got ' + pr4.durSec);

    // Test 5: Direct FLAC -> MP3 conversion (4s)
    await p.waitForTimeout(3500);
    await p.evaluate(() => window.activateTrack('row5', 'Тест FLAC', 'Чистый Звук', '/audio/direct.flac', false));
    await p.waitForTimeout(700);
    await clickFirstMenuOptionOnRow(p, '#row5');
    const file5 = await waitFile('Тест FLAC — Чистый Звук.mp3');
    const pr5 = probeAudio(file5);
    console.log('TEST5_FLAC_TO_MP3:', { file: path.basename(file5), ok: pr5.ok, dur: pr5.durSec, size: pr5.size });
    assert.equal(pr5.ok, true);
    assert.ok(pr5.durSec >= 3.5 && pr5.durSec <= 4.6, 'Expected ~4s FLAC->MP3, got ' + pr5.durSec);

    console.log('ALL_AUDIO_HUNTER_3210_TESTS_PASS=true');
  } finally {
    await ctx.close();
    server.close();
    try { fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 3 }); } catch {}
  }
});
