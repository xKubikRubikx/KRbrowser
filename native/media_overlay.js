(nonce, isRu) => {
  if (globalThis.__krMediaOverlayNonce === nonce) return;
  globalThis.__krMediaOverlayNonce = nonce;
  if (globalThis.__krMediaOverlayCleanup) {
    try { globalThis.__krMediaOverlayCleanup(); } catch {}
  }

  const HIDE_KEY = 'kr-media-pill-hidden';
  try {
    if (localStorage.getItem(HIDE_KEY) === '1') return;
  } catch {}

  const L = (ru, en) => (isRu ? ru : en);
  let activeMedia = null;
  let activeTarget = null;
  let activeIsCustomCard = false;
  let caughtMedia = [];
  let cachedAudioCandidates = [];
  let cachedStreamHosts = new Set();
  let menuOpen = false;
  let hoverPill = false;
  let mutedSite = false;
  let hideTimer = 0;
  let idleTimer = 0;
  let rafPos = 0;
  let posListenersAttached = false;
  const videoEls = document.getElementsByTagName('video');
  const audioEls = document.getElementsByTagName('audio');
  let statusState = 'idle'; // 'idle' | 'downloading' | 'done' | 'error'
  let statusText = '';
  let lastTrackKey = '';
  let lastTrackSwitchMs = 0;

  const host = document.createElement('div');
  host.setAttribute('data-kr-media-pill', '1');
  host.style.cssText = 'position:fixed;right:10px;top:10px;z-index:2147483645;pointer-events:none;display:none;';
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    :host{all:initial}
    .wrap{
      position:relative;display:flex;justify-content:flex-end;
      pointer-events:auto;
      font-family:"Segoe UI Variable","Segoe UI",system-ui,sans-serif;
      user-select:none;
      opacity:0;
      transform:translateY(-2px) scale(0.96);
      transition:opacity .22s ease,transform .22s cubic-bezier(0.22,1,0.36,1);
    }
    .wrap.vis{
      opacity:0.36;
      transform:none;
    }
    .wrap.vis.fs{
      opacity:0.26;
    }
    .wrap.vis:hover,
    .wrap.vis.open,
    .wrap.vis.active{
      opacity:1;
    }
    .pill{
      display:inline-flex;align-items:center;justify-content:center;gap:0;
      height:28px;min-width:28px;padding:0 7px;border-radius:999px;
      background:rgba(9,15,24,0.48);
      border:1px solid rgba(205,232,250,0.16);
      color:rgba(232,243,252,0.92);font-size:12px;font-weight:500;cursor:pointer;
      backdrop-filter:blur(10px);
      box-shadow:0 4px 14px rgba(0,0,0,0.32),inset 0 1px 0 rgba(225,245,255,0.12);
      transition:background .18s,border-color .18s,padding .2s,gap .2s,box-shadow .18s;
      overflow:hidden;
    }
    .ico{
      display:inline-flex;align-items:center;justify-content:center;
      width:14px;height:14px;flex-shrink:0;
    }
    .lbl{
      display:inline-block;max-width:0;opacity:0;white-space:nowrap;overflow:hidden;
      transition:max-width .22s cubic-bezier(0.22,1,0.36,1),opacity .16s ease;
    }
    .wrap:hover .pill,
    .wrap.open .pill,
    .wrap.active .pill{
      gap:6px;padding:0 11px;
      background:rgba(14,23,36,0.90);
      border-color:rgba(91,182,245,0.62);
      color:#F0F7FD;
      box-shadow:0 8px 24px rgba(0,0,0,0.48),inset 0 1px 0 rgba(225,245,255,0.20);
    }
    .wrap:hover .lbl,
    .wrap.open .lbl,
    .wrap.active .lbl{
      max-width:120px;opacity:1;
    }
    .pill.busy{
      border-color:rgba(91,182,245,0.82);
      background:rgba(16,38,58,0.92);
      color:#A8DFF5;
    }
    .pill.done{
      border-color:rgba(92,235,175,0.72);
      background:rgba(14,48,38,0.92);
      color:#98FFD4;
    }
    .pill.err{
      border-color:rgba(255,140,140,0.65);
      background:rgba(56,22,26,0.92);
      color:#FFC4C4;
    }
    .menu{
      position:absolute;right:0;top:34px;min-width:236px;max-width:296px;
      padding:6px;border-radius:14px;
      background:rgba(11,18,28,0.96);
      border:1px solid rgba(168,223,245,0.22);
      backdrop-filter:blur(18px);
      box-shadow:0 16px 42px rgba(0,0,0,0.68),inset 0 1px 0 rgba(225,245,255,0.14);
      display:none;flex-direction:column;gap:3px;
    }
    .menu.open{display:flex}
    .meta{
      padding:4px 9px 6px;font-size:11px;color:#869BB0;
      border-bottom:1px solid rgba(195,224,248,0.10);margin-bottom:3px;
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:276px;
    }
    .item{
      width:100%;text-align:left;padding:8px 10px;border-radius:10px;
      background:transparent;border:1px solid transparent;
      color:#E7F1FA;font:inherit;font-size:12.5px;cursor:pointer;
      display:flex;align-items:center;justify-content:space-between;gap:8px;
      transition:background .13s,border-color .13s;
    }
    .item:hover{
      background:rgba(91,182,245,0.18);
      border-color:rgba(91,182,245,0.34);
      color:#FFFFFF;
    }
    .item.subtle{
      margin-top:3px;padding:6px 10px;font-size:11.5px;color:#7F95AB;
      border-top:1px solid rgba(195,224,248,0.09);border-radius:0 0 10px 10px;
    }
    .item.subtle:hover{
      background:rgba(195,224,248,0.08);border-color:transparent;color:#C4D8EA;
    }
    .item.danger{color:#FFB8B8}
    .item.danger:hover{background:rgba(235,80,80,0.20);border-color:rgba(255,130,130,0.38)}
    .tag{font-size:10.5px;color:#8EA5BC}
  `;

  const wrap = document.createElement('div');
  wrap.className = 'wrap';
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'pill';
  pill.title = L('Скачать видео', 'Download video');

  const ico = document.createElement('span');
  ico.className = 'ico';
  ico.textContent = '↓';
  const lbl = document.createElement('span');
  lbl.className = 'lbl';
  lbl.textContent = L('Скачать', 'Download');
  pill.append(ico, lbl);

  const menu = document.createElement('div');
  menu.className = 'menu';
  wrap.append(pill, menu);
  shadow.append(style, wrap);

  function ensureMounted() {
    if (mutedSite) return;
    const container = document.fullscreenElement || document.documentElement;
    if (container && host.parentElement !== container) {
      container.appendChild(host);
    }
  }

  function isHttpUrl(s) {
    return typeof s === 'string' && /^https?:\/\//i.test(s) && s.length <= 4096;
  }

  function detectAudioExt(url, mime, stream) {
    if (stream) return stream;
    const m = String(mime || '').toLowerCase();
    if (m === 'audio/mpeg' || m === 'audio/mp3') return 'MP3';
    if (m === 'audio/mp4' || m === 'audio/x-m4a' || m === 'audio/m4a') return 'M4A';
    if (m === 'audio/aac' || m === 'audio/x-aac') return 'AAC';
    if (m === 'audio/flac' || m === 'audio/x-flac') return 'FLAC';
    if (m === 'audio/wav' || m === 'audio/x-wav' || m === 'audio/wave') return 'WAV';
    if (m === 'audio/ogg' || m === 'audio/opus') return 'OGG';
    if (m === 'audio/webm') return 'WEBM';
    try {
      const p = new URL(url).pathname.toLowerCase();
      if (p.endsWith('.m3u8')) return 'HLS';
      if (p.endsWith('.mpd')) return 'DASH';
      if (p.endsWith('.mp3')) return 'MP3';
      if (p.endsWith('.m4a')) return 'M4A';
      if (p.endsWith('.aac')) return 'AAC';
      if (p.endsWith('.flac')) return 'FLAC';
      if (p.endsWith('.wav')) return 'WAV';
      if (p.endsWith('.ogg') || p.endsWith('.opus')) return 'OGG';
      if (p.endsWith('.webm')) return 'WEBM';
      if (p.endsWith('.mp4')) return 'MP4';
    } catch {}
    return 'AUDIO';
  }

  function isAudioCandidate(item) {
    if (!item || !isHttpUrl(item.url)) return false;
    if (item.stream === 'HLS' || item.stream === 'DASH') {
      // Allow HLS/DASH audio streams (and generic HLS/DASH when playing audio)
      return true;
    }
    const m = String(item.mime || '').toLowerCase();
    if (m.startsWith('video/')) return false;
    if (item.isAudio || m.startsWith('audio/')) return true;
    try {
      const p = new URL(item.url).pathname.toLowerCase();
      if (/\.(mp3|m4a|aac|flac|wav|ogg|opus)$/.test(p)) return true;
    } catch {}
    return false;
  }

  function isStreamUrl(url, stream) {
    if (stream === 'HLS' || stream === 'DASH') return true;
    try {
      const p = new URL(url).pathname.toLowerCase();
      return p.endsWith('.m3u8') || p.endsWith('.mpd');
    } catch { return false; }
  }

  function getUrlHost(url) {
    try { return new URL(url).hostname.toLowerCase(); } catch { return ''; }
  }

  function extractMediaTokens(url) {
    const out = [];
    const uuid = String(url || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/ig);
    if (uuid) for (const u of uuid) out.push(u.toLowerCase());
    // VK-style owner_audio id (e.g., -200123456_456239012)
    const vkId = String(url || '').match(/-?\d{4,12}_\d{5,12}/g);
    if (vkId) for (const v of vkId) out.push(v);
    try {
      const u = new URL(url);
      for (const key of ['mid', 'id', 'subId', 'track', 'audio_id']) {
        const val = u.searchParams.get(key);
        if (val && val.length >= 6) out.push(val.toLowerCase());
      }
      const seg = u.pathname.split('/').pop() || '';
      const stem = seg.replace(/\.[a-z0-9]{2,5}$/i, '');
      if (stem.length >= 12 && stem.toLowerCase() !== 'index' && stem.toLowerCase() !== 'master') {
        out.push(stem.toLowerCase());
      }
    } catch {}
    return out;
  }

  function getMediaSessionInfo() {
    try {
      const md = navigator.mediaSession && navigator.mediaSession.metadata;
      if (md && (md.title || md.artist)) {
        const artist = String(md.artist || '').trim();
        const title = String(md.title || '').trim();
        const combined = artist && title
          ? (title.toLowerCase().includes(artist.toLowerCase()) ? title : artist + ' — ' + title)
          : (title || artist);
        const key = (artist + '|' + title).toLowerCase();
        if (key && key !== lastTrackKey) {
          lastTrackKey = key;
          lastTrackSwitchMs = Date.now();
        }
        return { artist, title, combined: combined.slice(0, 72) };
      }
    } catch {}
    return null;
  }

  function getMediaSessionTitle() {
    const info = getMediaSessionInfo();
    return info ? info.combined : '';
  }

  function getPlayingAudioState() {
    const auds = audioEls;
    let httpSrc = '';
    let hasBlobPlaying = false;
    let hasAnyPlaying = false;
    for (let i = 0; i < auds.length; i++) {
      const a = auds[i];
      if (a.error || a.readyState === 0) continue;
      const src = a.currentSrc || a.src || '';
      if (!src || /\/sil-\d+/i.test(src)) continue;
      const validDur = isNaN(a.duration) || a.duration > 2.5;
      if (!validDur) continue;
      const playing = !a.paused && !a.ended;
      if (playing) hasAnyPlaying = true;
      if (src.startsWith('blob:')) {
        if (playing) hasBlobPlaying = true;
      } else if (isHttpUrl(src)) {
        if (playing) return { httpSrc: src, hasBlobPlaying: false, hasAnyPlaying: true };
        if (!httpSrc && !a.ended && a.readyState >= 2) httpSrc = src;
      }
    }
    return { httpSrc, hasBlobPlaying, hasAnyPlaying };
  }

  function cleanTextWithoutControls(el) {
    if (!el) return '';
    try {
      const clone = el.cloneNode(true);
      for (const rm of clone.querySelectorAll('button,[role="button"],svg,style,script,time,.audio_row__duration,[class*="duration"i]')) {
        rm.remove();
      }
      return (clone.textContent || '').replace(/\s+/g, ' ').trim();
    } catch {
      return (el.textContent || '').replace(/\s+/g, ' ').trim();
    }
  }

  function stripUiWords(s) {
    return String(s || '')
      .replace(/^(?:pause|play|stop|пауза|воспроизвести|слушать|remix|share|скачать)\b[\s:·-]*/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function getCardTitle(el) {
    if (!el) return '';
    // 1. Explicit Artist + Title pairs (VK Music, SoundCloud, Bandcamp, generic music players)
    const artistEl = el.querySelector(
      '.audio_row__performer,.audio_page_player_title_performer,[class*="performer"i],[class*="artist"i],[data-testid*="artist"i]'
    );
    const titleEl = el.querySelector(
      '.audio_row__title_inner,.audio_page_player_title_song,[class*="track_title"i],[class*="track-title"i],[class*="song_title"i],[class*="song-title"i],[class*="audio_title"i]'
    );
    const artist = stripUiWords(cleanTextWithoutControls(artistEl));
    const songTitle = stripUiWords(cleanTextWithoutControls(titleEl));
    if (artist && songTitle) {
      const combined = songTitle.toLowerCase().includes(artist.toLowerCase())
        ? songTitle
        : artist + ' — ' + songTitle;
      return combined.slice(0, 72);
    }
    if (songTitle && songTitle.length >= 2) return songTitle.slice(0, 72);

    // 2. General heading / track link (excluding button text!)
    const h = el.querySelector('h1,h2,h3,h4,a[href*="/song/"],a[href*="/track/"],[class*="title"i],[class*="name"i],strong');
    if (h && !h.closest('button,[role="button"]')) {
      const txt = stripUiWords(cleanTextWithoutControls(h));
      if (txt && txt.length >= 2 && txt.length <= 96) return txt.slice(0, 72);
    }

    // 3. Clean visible lines excluding buttons & timestamps
    const cleaned = stripUiWords(cleanTextWithoutControls(el));
    if (cleaned && cleaned.length >= 2) {
      const firstLine = cleaned.split(/\r?\n/).map(s => s.trim()).find(s => s.length >= 2 && !/^\d+[:\d]*$/.test(s));
      if (firstLine) return firstLine.slice(0, 72);
    }
    return '';
  }

  function scoreAudioCandidate(c, streamHosts, latestAudioHost, newestNonVideoTs) {
    const host = c.host || getUrlHost(c.url);
    const sameHostAsStream = !!(host && streamHosts.has(host));
    const onActiveAudioHost = !!(host && latestAudioHost && host === latestAudioHost);
    const isChunkableMime = (c.mime === 'audio/mp4' || c.mime === 'audio/x-m4a' || c.mime === 'audio/m4a' || c.mime === 'audio/webm' || c.mime === 'audio/aac');
    const looksLikeFragment = !c.stream && (
      c.partial ||
      (isChunkableMime && sameHostAsStream && (!c.bytes || c.bytes < 1048576)) ||
      (isChunkableMime && c.bytes > 0 && c.bytes < 524288)
    );
    const isStale = !!(newestNonVideoTs > 0 && c.ts > 0 && (newestNonVideoTs - c.ts) > 2000);
    const stalePenalty = isStale ? 260 : 0;
    if (c.stream) {
      if (c.isAudio && !c.hasVideo) return 550 + (onActiveAudioHost ? 60 : 0) - stalePenalty;
      if (!c.hasVideo) return 400 + (onActiveAudioHost ? 140 : 0) - stalePenalty;
      if (c.isAudio) return 260 + (onActiveAudioHost ? 40 : 0) - stalePenalty;
      return 180 - stalePenalty;
    }
    if (c.isAudio && !looksLikeFragment) return 450 + (onActiveAudioHost ? 20 : 0) - stalePenalty;
    if (c.isAudio) return 120 - stalePenalty;
    return 80 - stalePenalty;
  }

  function pickBestActiveAudioCandidate(preferAfterMs) {
    const candidates = caughtMedia.filter(isAudioCandidate);
    if (!candidates.length) return null;
    // Prefer candidates seen around/after the last track switch (within 2.5s tolerance)
    const recent = preferAfterMs > 0
      ? candidates.filter(c => !c.ts || c.ts >= preferAfterMs - 2500)
      : candidates;
    const pool = recent.length ? recent : candidates;
    const streamHosts = new Set();
    for (const c of caughtMedia) {
      if (c.stream) {
        const h = c.host || getUrlHost(c.url);
        if (h) streamHosts.add(h);
      }
    }
    let newestNonVideoTs = 0;
    for (const c of pool) {
      if (!c.hasVideo && c.ts > newestNonVideoTs) newestNonVideoTs = c.ts;
    }
    let latestAudioHost = '';
    for (const c of pool) {
      if (c.isAudio && !c.hasVideo && (!newestNonVideoTs || !c.ts || (newestNonVideoTs - c.ts) <= 2000)) {
        latestAudioHost = c.host || getUrlHost(c.url);
        if (latestAudioHost) break;
      }
    }
    let best = pool[0], bestScore = scoreAudioCandidate(pool[0], streamHosts, latestAudioHost, newestNonVideoTs);
    for (let i = 1; i < pool.length; i++) {
      const sc = scoreAudioCandidate(pool[i], streamHosts, latestAudioHost, newestNonVideoTs);
      if (sc > bestScore) { best = pool[i]; bestScore = sc; }
    }
    return best;
  }

  function matchCaughtItemForElement(el) {
    if (!el || !caughtMedia.length) return null;
    const hayParts = [];
    for (const img of el.querySelectorAll('img[src]')) hayParts.push(img.src);
    for (const a of el.querySelectorAll('a[href]')) hayParts.push(a.href);
    const attrs = ['data-full-id', 'data-audio-id', 'data-track-id', 'data-id', 'data-song-id'];
    for (const attr of attrs) {
      const v = el.getAttribute(attr);
      if (v) hayParts.push(v);
    }
    if (el.dataset) {
      for (const v of Object.values(el.dataset)) {
        if (typeof v === 'string' && v.length >= 6) hayParts.push(v);
      }
    }
    const hay = hayParts.join(' ').toLowerCase();
    if (!hay) return null;
    // Collect ALL matching audio candidates and prefer full stream/track over partial fragment
    const streamHosts = cachedStreamHosts;
    let best = null, bestScore = -1;
    for (const item of cachedAudioCandidates) {
      let matched = false;
      for (const tok of item.tokens) {
        if (hay.includes(tok)) { matched = true; break; }
      }
      if (!matched) continue;
      const sc = scoreAudioCandidate(item, streamHosts, item.host || getUrlHost(item.url), 0);
      if (sc > bestScore) { best = item; bestScore = sc; }
    }
    return best;
  }

  const isMessengerHost = /(^|\.)(web\.telegram\.org|web\.whatsapp\.com|discord\.com)$/i.test(location.hostname);

  function hasTextInput(el) {
    if (!el || !el.querySelector) return false;
    return !!el.querySelector(
      'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="hidden"]):not([type="button"]):not([type="submit"]),' +
      'textarea,[contenteditable="true"],[contenteditable=""],[role="textbox"]'
    );
  }

  function isInsideChatComposer(el) {
    if (!el || !el.closest) return false;
    let p = el;
    for (let i = 0; i < 8 && p && p !== document.body && p !== document.documentElement; i++, p = p.parentElement) {
      const r = p.getBoundingClientRect();
      if (r.height > 260) break;
      if (hasTextInput(p)) return true;
    }
    return false;
  }

  function isAudioLikeCard(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (hasTextInput(el)) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 220 || r.height < 38 || r.height > 230) return false;
    if (r.width > window.innerWidth * 0.98 && r.height > 180) return false;
    const cls = (typeof el.className === 'string' ? el.className : '').toLowerCase();
    const role = (el.getAttribute('role') || '').toLowerCase();
    if (isSuno && el.querySelector('a[href*="/song/"]') && el.querySelector('button')) return true;
    if (cls.includes('audio_row') || cls.includes('audio_page_player') || cls.includes('top_audio_player') ||
        cls.includes('player') || cls.includes('track') || cls.includes('song') || cls.includes('audio') ||
        role === 'listitem') {
      return true;
    }
    const hasImg = !!el.querySelector('img[src]');
    const hasBtn = !!el.querySelector('button,[role="button"]');
    if (hasImg && hasBtn && r.width >= 280 && r.height <= 160) return true;
    if (!isMessengerHost && r.bottom >= window.innerHeight - 16 && r.height <= 130 && r.width >= 320 && hasBtn) return true;
    return false;
  }

  function isElementPlayingCard(el, msInfo) {
    const cls = (typeof el.className === 'string' ? el.className : '').toLowerCase();
    if (cls.includes('audio_row__playing') || cls.includes('audio_row_playing') ||
        cls.includes('is-playing') || cls.includes('playing')) {
      return true;
    }
    if (el.getAttribute('data-playing') === 'true' || el.getAttribute('aria-current') === 'true') {
      return true;
    }
    if (el.querySelector('[aria-label*="pause"i],[aria-label*="пауз"i],[aria-label*="останов"i],[data-playing="true"]')) {
      return true;
    }
    if (msInfo && msInfo.title && msInfo.title.length >= 3) {
      const cardTxt = cleanTextWithoutControls(el).toLowerCase();
      const titleHit = cardTxt.includes(msInfo.title.toLowerCase());
      const artistHit = !msInfo.artist || cardTxt.includes(msInfo.artist.toLowerCase());
      if (titleHit && artistHit) return true;
    }
    return false;
  }

  const isSuno = location.origin === 'https://suno.com' || location.origin === 'https://www.suno.com';
  function sunoTarget(card) {
    const ids = new Set();
    const songId = url => /^\/song\/([a-f0-9-]{36})\/?$/i.exec(url.pathname)?.[1];
    for (const a of card.querySelectorAll('a[href*="/song/"]')) {
      const u = new URL(a.href);
      if (u.origin === location.origin && songId(u)) ids.add(songId(u));
    }
    if (!ids.size) {
      for (const img of card.querySelectorAll('img[src]')) {
        const id = /image_(?:large_)?([a-f0-9-]{36})\./i.exec(img.src)?.[1];
        if (id) ids.add(id);
      }
    }
    if (ids.size > 1) return null;
    const id = [...ids][0];
    if (!id) return null;
    return {
      kind: 'audio',
      suno: true,
      url: 'https://suno.com/song/' + id,
      label: getCardTitle(card) || getMediaSessionTitle() || document.title
    };
  }

  function makeAudioTarget(url, mime, stream, label) {
    const isStr = isStreamUrl(url, stream);
    const streamKind = stream || (isStr ? (/\.mpd(\?|$)/i.test(url) ? 'DASH' : 'HLS') : '');
    return {
      kind: 'audio',
      url,
      direct: !isStr,
      stream: streamKind,
      ext: detectAudioExt(url, mime, streamKind),
      label
    };
  }

  function findCustomAudioCardAtPoint(x, y) {
    const playState = getPlayingAudioState();
    const audioCandidates = cachedAudioCandidates;
    if (!isSuno && !audioCandidates.length && !playState.httpSrc) return null;
    const start = document.elementFromPoint(x, y);
    if (!start || start === host) return null;
    if (isInsideChatComposer(start)) return null;
    const msInfo = getMediaSessionInfo();
    let cur = start;
    let playerFallback = null;
    let playingCardFallback = null;

    for (let depth = 0; depth < 9 && cur && cur !== document.body && cur !== document.documentElement; depth++, cur = cur.parentElement) {
      if (!isAudioLikeCard(cur)) continue;
      const r = cur.getBoundingClientRect();
      const btnX = Math.max(8, Math.min(window.innerWidth - 20, r.right - 20));
      const btnY = Math.max(8, Math.min(window.innerHeight - 20, r.top + 18));
      if (isPointOccluded(cur, btnX, btnY)) continue;

      if (isSuno) {
        const song = sunoTarget(cur);
        if (song) return { el: cur, target: song };
        continue;
      }

      // 1. Exact track ID / UUID match against genuine audio candidates
      const hit = matchCaughtItemForElement(cur);
      if (hit) {
        const title = getCardTitle(cur) || niceFileLabel(hit.url, L('Аудио трек', 'Audio track'));
        return { el: cur, target: makeAudioTarget(hit.url, hit.mime, hit.stream, title) };
      }

      // 2. Actively playing track card (Pause button, playing class, or MediaSession Artist+Title match)
      if (!playingCardFallback && isElementPlayingCard(cur, msInfo)) {
        if (playState.httpSrc) {
          const title = (msInfo && msInfo.combined) || getCardTitle(cur) || niceFileLabel(playState.httpSrc, L('Текущий трек', 'Now playing'));
          playingCardFallback = { el: cur, target: makeAudioTarget(playState.httpSrc, '', '', title) };
        } else {
          const best = pickBestActiveAudioCandidate(lastTrackSwitchMs);
          if (best) {
            const title = (msInfo && msInfo.combined) || getCardTitle(cur) || niceFileLabel(best.url, L('Текущий трек', 'Now playing'));
            playingCardFallback = { el: cur, target: makeAudioTarget(best.url, best.mime, best.stream, title) };
          }
        }
      }

      // 3. Dedicated top/bottom audio player bar while a verified audio candidate is active
      const cls = (typeof cur.className === 'string' ? cur.className : '').toLowerCase();
      const isPlayerBar = cls.includes('audio_page_player') || cls.includes('top_audio_player') ||
        cls.includes('player') || (!isMessengerHost && r.bottom >= window.innerHeight - 20 && r.height <= 130);
      if (!playerFallback && isPlayerBar) {
        if (playState.httpSrc) {
          const title = (msInfo && msInfo.combined) || getCardTitle(cur) || niceFileLabel(playState.httpSrc, L('Текущий трек', 'Now playing'));
          playerFallback = { el: cur, target: makeAudioTarget(playState.httpSrc, '', '', title) };
        } else {
          const best = pickBestActiveAudioCandidate(lastTrackSwitchMs);
          if (best) {
            const title = (msInfo && msInfo.combined) || getCardTitle(cur) || niceFileLabel(best.url, L('Текущий трек', 'Now playing'));
            playerFallback = { el: cur, target: makeAudioTarget(best.url, best.mime, best.stream, title) };
          }
        }
      }
    }
    return playingCardFallback || playerFallback;
  }

  function niceFileLabel(url, fallback) {
    try {
      const seg = decodeURIComponent(new URL(url).pathname.split('/').pop() || '').trim();
      if (seg && seg.includes('.') && seg.length >= 4 && !/^index\./i.test(seg)) return seg.slice(0, 44);
    } catch {}
    return fallback;
  }

  function resolveMediaTarget(el) {
    const isAudio = el && el.tagName === 'AUDIO';
    if (isAudio && isSuno) {
      const song = sunoTarget(el.parentElement || el);
      if (song) return song;
    }
    const directSrc = el.currentSrc || el.src || (el.querySelector('source[src]')?.src) || '';
    if (isHttpUrl(directSrc)) {
      if (isAudio) {
        const title = getMediaSessionTitle() || niceFileLabel(directSrc, L('Прямое аудио', 'Direct audio'));
        return makeAudioTarget(directSrc, '', '', title);
      }
      if (!/\.(m3u8|mpd)(\?|$)/i.test(directSrc)) {
        return { kind: 'video', url: directSrc, direct: true, ext: 'MP4', label: L('Прямое видео', 'Direct video') };
      }
    }
    if (isAudio && directSrc.startsWith('blob:')) {
      const best = pickBestActiveAudioCandidate(lastTrackSwitchMs);
      if (best) {
        const title = getMediaSessionTitle() || niceFileLabel(best.url, L('Аудиопоток', 'Audio stream'));
        return makeAudioTarget(best.url, best.mime, best.stream, title);
      }
    }
    const cardSel = [
      'article', '[data-post-id]', '.post', '.wall_item', '.feed_row',
      'ytd-rich-item-renderer', 'ytd-video-renderer', 'ytd-compact-video-renderer',
      'ytd-reel-video-renderer', '[data-testid="tweet"]', 'shreddit-post',
      '.video_item', '[class*="VideoCard"]', '[class*="video-card"]', '[class*="Post"]',
      '[class*="track"]', '[class*="Track"]', '[class*="audio"]', '[class*="Audio"]'
    ].join(',');
    const linkPatterns = isAudio
      ? [/\/track\//i, /\/song\//i, /\/audio/i, /\/music/i, /soundcloud\.com\//i, /bandcamp\.com\//i, /suno\.com\//i, /\/watch\?v=/i]
      : [
          /\/watch\?v=/i, /\/shorts\//i, /\/video[-_0-9/]/i, /\/clip[-_0-9/]/i,
          /\/status\/\d+/i, /\/reel\//i, /\/wall[-0-9_]+/i, /\/comments\//i,
          /youtu\.be\//i, /rutube\.ru\/video\//i, /vkvideo\.ru\/video/i
        ];
    let container = el.closest(cardSel);
    if (!container) {
      let p = el.parentElement;
      const tag = isAudio ? 'audio' : 'video';
      for (let i = 0; i < 5 && p && p !== document.body; i++) {
        if (p.querySelectorAll(tag).length === 1 && p.querySelector('a[href]')) {
          container = p;
          break;
        }
        p = p.parentElement;
      }
    }
    if (container) {
      const links = [...container.querySelectorAll('a[href]')];
      for (const pat of linkPatterns) {
        const hit = links.find(a => isHttpUrl(a.href) && pat.test(a.href));
        if (hit) {
          const title = (hit.textContent || hit.getAttribute('title') || hit.getAttribute('aria-label') || '').trim().slice(0, 48);
          return { kind: isAudio ? 'audio' : 'video', url: hit.href, direct: false, label: title || new URL(hit.href).pathname.slice(0, 36) };
        }
      }
    }
    return { kind: isAudio ? 'audio' : 'video', url: location.href, direct: false, label: (document.title || location.hostname).slice(0, 48) };
  }

  function sendReq(mode, direct, url, title) {
    const payload = '__KR_DLP__:' + nonce + ':' + mode + ':' + (direct ? '1' : '0') + ':' +
      encodeURIComponent(url || '') + (title ? ':' + encodeURIComponent(title) : '');
    console.debug(payload);
  }

  function renderPill() {
    const isAudio = activeIsCustomCard || (activeMedia && activeMedia.tagName === 'AUDIO');
    pill.className = 'pill' + (statusState === 'downloading' ? ' busy' : statusState === 'done' ? ' done' : statusState === 'error' ? ' err' : '');
    pill.title = isAudio ? L('Скачать аудио', 'Download audio') : L('Скачать видео', 'Download video');
    wrap.classList.toggle('active', statusState !== 'idle');
    wrap.classList.toggle('open', menuOpen);
    wrap.classList.toggle('fs', !!document.fullscreenElement);
    if (statusState === 'downloading') {
      ico.textContent = isAudio ? '♪' : '↓';
      lbl.textContent = L('Скачиваю…', 'Downloading…');
    } else if (statusState === 'done') {
      ico.textContent = '✓';
      lbl.textContent = L('В Загрузках', 'Saved');
    } else if (statusState === 'error') {
      ico.textContent = '!';
      lbl.textContent = L('Ошибка', 'Error');
    } else {
      ico.textContent = isAudio ? '♪' : '↓';
      lbl.textContent = isAudio ? L('Аудио', 'Audio') : L('Скачать', 'Download');
    }
  }

  function buildMenu() {
    menu.replaceChildren();
    if (!activeTarget) return;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = statusText || activeTarget.label;
    meta.title = meta.textContent;
    if (statusText) meta.style.whiteSpace = 'normal';
    menu.appendChild(meta);

    if (statusState === 'downloading') {
      const cancel = document.createElement('button');
      cancel.type = 'button';
      cancel.className = 'item danger';
      cancel.textContent = L('Отменить загрузку', 'Cancel download');
      cancel.onclick = (e) => {
        e.stopPropagation();
        sendReq(-1, false, '');
        menuOpen = false;
        menu.classList.remove('open');
        renderPill();
      };
      menu.appendChild(cancel);
      return;
    }

    const addOpt = (title, tag, mode, direct) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'item';
      const s1 = document.createElement('span'); s1.textContent = title;
      const s2 = document.createElement('span'); s2.className = 'tag'; s2.textContent = tag;
      b.append(s1, s2);
      b.onclick = (e) => {
        if (!e.isTrusted) return;
        e.stopPropagation();
        menuOpen = false;
        menu.classList.remove('open');
        statusState = 'downloading';
        statusText = '';
        renderPill();
        sendReq(mode, direct, activeTarget.url, activeTarget.label || '');
      };
      menu.appendChild(b);
    };

    if (activeTarget.kind === 'audio') {
      if (activeTarget.suno) {
        addOpt(L('♪ Скачать MP3', '♪ Download MP3'), 'yadown.ru', 6, false);
      } else if (activeTarget.stream) {
        addOpt(L('♪ Скачать MP3', '♪ Download MP3'), activeTarget.stream, 7, false);
      } else if (activeTarget.direct) {
        addOpt(L('♪ Скачать MP3', '♪ Download MP3'), 'MP3', 5, true);
        if (activeTarget.ext && activeTarget.ext !== 'MP3') {
          addOpt(L('♪ Скачать оригинал', '♪ Download original'), activeTarget.ext, 8, true);
        }
      } else {
        addOpt(L('♪ Скачать MP3', '♪ Download MP3'), 'MP3', 4, false);
        addOpt(L('♪ Скачать M4A', '♪ Download M4A'), 'M4A', 2, false);
      }
    } else {
      if (activeTarget.direct) {
        addOpt(L('↓ Скачать это видео', '↓ Download this video'), 'MP4', 3, true);
      }
      addOpt(L('↓ MP4 · Лучшее (до 4K/8K)', '↓ MP4 · Best (up to 4K/8K)'), 'MAX', 0, false);
      addOpt(L('↓ MP4 · до 720p', '↓ MP4 · up to 720p'), '720p', 1, false);
      addOpt(L('♪ Только аудио · MP3', '♪ Audio only · MP3'), 'MP3', 4, false);
      addOpt(L('♪ Только аудио · M4A', '♪ Audio only · M4A'), 'M4A', 2, false);
    }

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'item subtle';
    muteBtn.textContent = L('Скрыть кнопку на этом сайте', 'Hide button on this site');
    muteBtn.onclick = (e) => {
      e.stopPropagation();
      mutedSite = true;
      try { localStorage.setItem(HIDE_KEY, '1'); } catch {}
      hideNow();
    };
    menu.appendChild(muteBtn);
  }

  function scheduleIdleFade() {
    clearTimeout(idleTimer);
    if (menuOpen || hoverPill || statusState === 'downloading') return;
    idleTimer = setTimeout(() => {
      if (!menuOpen && !hoverPill && statusState !== 'downloading') {
        wrap.classList.remove('vis');
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          if (!wrap.classList.contains('vis') && !menuOpen && statusState !== 'downloading') {
            host.style.display = 'none';
          }
        }, 240);
      }
    }, 1600);
  }

  function positionOverlay() {
    rafPos = 0;
    if (mutedSite || !activeMedia || !activeMedia.isConnected) {
      hideNow();
      return;
    }
    const isAudio = activeIsCustomCard || activeMedia.tagName === 'AUDIO';
    const r = activeMedia.getBoundingClientRect();
    const minW = isAudio ? 90 : 150;
    const minH = isAudio ? 24 : 85;
    if (r.width < minW || r.height < minH || r.bottom < 10 || r.top > window.innerHeight - 10 ||
        r.right < 10 || r.left > window.innerWidth - 10) {
      if (!menuOpen && statusState !== 'downloading') hideNow();
      return;
    }
    ensureMounted();
    const rightPx = Math.max(8, Math.min(window.innerWidth - 40, window.innerWidth - r.right + (isAudio ? 8 : 10)));
    const topTarget = (isAudio && !activeIsCustomCard && r.height <= 72)
      ? r.top + Math.round((r.height - 28) / 2)
      : r.top + (activeIsCustomCard ? 6 : 10);
    const topPx = Math.min(window.innerHeight - 40, Math.max(8, topTarget));
    host.style.right = Math.round(rightPx) + 'px';
    host.style.top = Math.round(topPx) + 'px';
    host.style.display = 'block';
    attachPosListeners();
    renderPill();
    requestAnimationFrame(() => wrap.classList.add('vis'));
    scheduleIdleFade();
  }

  function schedulePos() {
    if (!rafPos) rafPos = requestAnimationFrame(positionOverlay);
  }

  function attachPosListeners() {
    if (posListenersAttached) return;
    posListenersAttached = true;
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }

  function detachPosListeners() {
    if (!posListenersAttached) return;
    posListenersAttached = false;
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
  }

  function hideNow() {
    clearTimeout(hideTimer);
    clearTimeout(idleTimer);
    if (rafPos) { cancelAnimationFrame(rafPos); rafPos = 0; }
    detachPosListeners();
    menuOpen = false;
    hoverPill = false;
    menu.classList.remove('open');
    wrap.classList.remove('vis', 'open');
    host.style.display = 'none';
    activeMedia = null;
    activeIsCustomCard = false;
  }

  function isPointOccluded(mediaEl, px, py) {
    if (px < 0 || py < 0 || px > window.innerWidth || py > window.innerHeight) return true;
    const stack = document.elementsFromPoint(px, py);
    if (!stack || !stack.length) return false;
    const tag = mediaEl.tagName.toLowerCase();
    let playerRoot = mediaEl.parentElement;
    for (let i = 0; i < 4 && playerRoot && playerRoot !== document.body; i++) {
      if (playerRoot.getElementsByTagName(tag).length > 1) break;
      const pr = playerRoot.getBoundingClientRect();
      const vr = mediaEl.getBoundingClientRect();
      if (pr.width > vr.width * 1.4 + 120 || pr.height > vr.height * 1.4 + 120) break;
      playerRoot = playerRoot.parentElement;
    }
    for (let i = 0; i < stack.length; i++) {
      const el = stack[i];
      if (el === mediaEl) return false;
      if (el === host) continue;
      if (el.contains(mediaEl)) continue;
      if (playerRoot && playerRoot !== document.body && playerRoot.contains(el)) continue;
      if (el.closest('dialog,[role="dialog"],[aria-modal="true"]')) return true;
      try {
        const cs = getComputedStyle(el);
        if (cs.pointerEvents === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.05) continue;
        if (cs.position === 'fixed' || cs.position === 'sticky') return true;
        if (cs.backdropFilter && cs.backdropFilter !== 'none') return true;
        const bg = cs.backgroundColor || '';
        const m = bg.match(/rgba?\(\s*\d+\s*,\s*\d+\s*,\s*\d+(?:\s*,\s*([\d.]+))?\s*\)/);
        if (m && (m[1] === undefined || parseFloat(m[1]) > 0.08)) return true;
      } catch {}
    }
    return false;
  }

  function findMediaAtPoint(x, y) {
    let best = null, bestArea = Infinity;
    const scan = (nodes, minW, minH, isAudio) => {
      for (let i = 0; i < nodes.length; i++) {
        const m = nodes[i];
        const r = m.getBoundingClientRect();
        if (r.width < minW || r.height < minH) continue;
        if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) {
          if (isPointOccluded(m, x, y)) continue;
          const btnX = Math.max(8, Math.min(window.innerWidth - 20, r.right - 20));
          const btnY = Math.max(8, Math.min(window.innerHeight - 20, isAudio && r.height <= 72 ? r.top + r.height / 2 : r.top + 22));
          if (isPointOccluded(m, btnX, btnY)) continue;
          const area = r.width * r.height;
          if (area < bestArea) { best = m; bestArea = area; }
        }
      }
    };
    scan(videoEls, 150, 85, false);
    scan(audioEls, 90, 24, true);
    return best;
  }

  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!activeMedia) return;
    if (!activeIsCustomCard) activeTarget = resolveMediaTarget(activeMedia);
    menuOpen = !menuOpen;
    if (menuOpen) {
      clearTimeout(idleTimer);
      clearTimeout(hideTimer);
      buildMenu();
      menu.classList.add('open');
      const above = pill.getBoundingClientRect().bottom + menu.offsetHeight + 12 > innerHeight;
      menu.style.top = above ? 'auto' : '34px';
      menu.style.bottom = above ? '34px' : 'auto';
    } else {
      menu.classList.remove('open');
      scheduleIdleFade();
    }
    renderPill();
  });

  wrap.addEventListener('pointerenter', () => {
    hoverPill = true;
    clearTimeout(hideTimer);
    clearTimeout(idleTimer);
    wrap.classList.add('vis');
  });
  wrap.addEventListener('pointerleave', () => {
    hoverPill = false;
    if (!menuOpen && statusState !== 'downloading') {
      scheduleIdleFade();
    }
  });

  const onAudioPlay = (e) => {
    if (e && e.target && e.target.tagName === 'AUDIO') {
      lastTrackSwitchMs = Date.now();
    }
  };
  document.addEventListener('play', onAudioPlay, true);

  let moveRaf = 0, lastX = 0, lastY = 0, prevMoveX = -999, prevMoveY = -999;
  let lastScanTs = 0, activeRect = null, activeRectTs = 0;
  const onMove = (e) => {
    if (mutedSite || (!isSuno && !caughtMedia.length && !videoEls.length && !audioEls.length)) return;
    if (Math.abs(e.clientX - prevMoveX) < 4 && Math.abs(e.clientY - prevMoveY) < 4) return;
    prevMoveX = e.clientX; prevMoveY = e.clientY;
    lastX = e.clientX; lastY = e.clientY;
    if (moveRaf) return;
    moveRaf = requestAnimationFrame(() => {
      moveRaf = 0;
      if (menuOpen) return;
      const now = performance.now();
      // Fast path: if cursor stays comfortably inside the active media element, skip expensive DOM/card scans.
      if (activeMedia && activeMedia.isConnected && !activeIsCustomCard) {
        if (!activeRect || now - activeRectTs > 350) {
          activeRect = activeMedia.getBoundingClientRect();
          activeRectTs = now;
        }
        if (activeRect.width >= 90 && activeRect.height >= 24 &&
            lastX >= activeRect.left + 4 && lastX <= activeRect.right - 4 &&
            lastY >= activeRect.top + 4 && lastY <= activeRect.bottom - 4) {
          clearTimeout(hideTimer);
          if (!wrap.classList.contains('vis')) positionOverlay();
          else scheduleIdleFade();
          return;
        }
      }
      if (now - lastScanTs < 65) return;
      lastScanTs = now;
      const m = findMediaAtPoint(lastX, lastY);
      if (m) {
        clearTimeout(hideTimer);
        if (m !== activeMedia || activeIsCustomCard) {
          if (statusState === 'error' || statusState === 'done') {
            statusState = 'idle';
            statusText = '';
          }
          activeMedia = m;
          activeIsCustomCard = false;
          activeRect = m.getBoundingClientRect();
          activeRectTs = now;
          activeTarget = resolveMediaTarget(m);
        }
        positionOverlay();
      } else {
        activeRect = null;
        const cardHit = findCustomAudioCardAtPoint(lastX, lastY);
        if (cardHit) {
          clearTimeout(hideTimer);
          if (cardHit.el !== activeMedia || !activeIsCustomCard) {
            if (statusState === 'error' || statusState === 'done') {
              statusState = 'idle';
              statusText = '';
            }
          }
          activeMedia = cardHit.el;
          activeIsCustomCard = true;
          activeTarget = cardHit.target;
          positionOverlay();
        } else if (activeMedia && !hoverPill && statusState !== 'downloading') {
          clearTimeout(idleTimer);
          clearTimeout(hideTimer);
          wrap.classList.remove('vis');
          hideTimer = setTimeout(() => {
            if (!menuOpen && !hoverPill && statusState !== 'downloading') hideNow();
          }, 260);
        }
      }
    });
  };
  const onDocClick = (e) => {
    if (menuOpen && e.target !== host) {
      menuOpen = false;
      menu.classList.remove('open');
      renderPill();
      scheduleIdleFade();
    }
  };
  const onScroll = () => {
    activeRect = null;
    if (activeMedia && wrap.classList.contains('vis')) schedulePos();
  };

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('click', onDocClick, true);

  globalThis.__krMediaFeed = (items) => {
    if (!Array.isArray(items)) return;
    caughtMedia = items
      .filter(it => it && isHttpUrl(it.url))
      .map(it => ({
        url: it.url,
        host: getUrlHost(it.url),
        mime: String(it.mime || ''),
        stream: String(it.stream || ''),
        isAudio: !!it.isAudio,
        hasVideo: !!it.hasVideo,
        bytes: Number(it.bytes || 0),
        partial: !!it.partial,
        ts: Number(it.ts || 0),
        tokens: extractMediaTokens(it.url)
      }));
    cachedAudioCandidates = caughtMedia.filter(isAudioCandidate);
    cachedStreamHosts = new Set();
    for (const c of caughtMedia) {
      if (c.stream && c.host) cachedStreamHosts.add(c.host);
    }
  };

  globalThis.__krMediaOverlayStatus = (st, msg) => {
    statusState = st || 'idle';
    statusText = msg || '';
    renderPill();
    if (menuOpen) buildMenu();
    if (st === 'done') {
      setTimeout(() => {
        if (statusState === 'done') {
          statusState = 'idle';
          statusText = '';
          renderPill();
          scheduleIdleFade();
        }
      }, 3200);
    }
  };

  globalThis.__krMediaOverlayCleanup = () => {
    clearTimeout(hideTimer);
    clearTimeout(idleTimer);
    if (moveRaf) { cancelAnimationFrame(moveRaf); moveRaf = 0; }
    if (rafPos) { cancelAnimationFrame(rafPos); rafPos = 0; }
    activeRect = null;
    document.removeEventListener('play', onAudioPlay, true);
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('click', onDocClick, true);
    detachPosListeners();
    host.remove();
  };
}
