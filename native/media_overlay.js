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
  let activeVideo = null;
  let activeTarget = null;
  let menuOpen = false;
  let hoverPill = false;
  let mutedSite = false;
  let hideTimer = 0;
  let idleTimer = 0;
  let rafPos = 0;
  let statusState = 'idle'; // 'idle' | 'downloading' | 'done' | 'error'
  let statusText = '';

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
      position:absolute;right:0;top:34px;min-width:222px;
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
      white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:240px;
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
    return typeof s === 'string' && /^https?:\/\//i.test(s) && s.length <= 2048;
  }

  function resolveVideoTarget(video) {
    const directSrc = video.currentSrc || video.src || (video.querySelector('source[src]')?.src) || '';
    if (isHttpUrl(directSrc) && !/\.(m3u8|mpd)(\?|$)/i.test(directSrc)) {
      return { url: directSrc, direct: true, label: L('Прямое видео', 'Direct video') };
    }
    const cardSel = [
      'article', '[data-post-id]', '.post', '.wall_item', '.feed_row',
      'ytd-rich-item-renderer', 'ytd-video-renderer', 'ytd-compact-video-renderer',
      'ytd-reel-video-renderer', '[data-testid="tweet"]', 'shreddit-post',
      '.video_item', '[class*="VideoCard"]', '[class*="video-card"]', '[class*="Post"]'
    ].join(',');
    const linkPatterns = [
      /\/watch\?v=/i, /\/shorts\//i, /\/video[-_0-9/]/i, /\/clip[-_0-9/]/i,
      /\/status\/\d+/i, /\/reel\//i, /\/wall[-0-9_]+/i, /\/comments\//i,
      /youtu\.be\//i, /rutube\.ru\/video\//i, /vkvideo\.ru\/video/i
    ];
    let container = video.closest(cardSel);
    if (!container) {
      let p = video.parentElement;
      for (let i = 0; i < 5 && p && p !== document.body; i++) {
        if (p.querySelectorAll('video').length === 1 && p.querySelector('a[href]')) {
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
          const title = (hit.textContent || hit.getAttribute('title') || hit.getAttribute('aria-label') || '').trim().slice(0, 42);
          return { url: hit.href, direct: false, label: title || new URL(hit.href).pathname.slice(0, 36) };
        }
      }
    }
    return { url: location.href, direct: false, label: (document.title || location.hostname).slice(0, 40) };
  }

  function sendReq(mode, direct, url) {
    const payload = '__KR_DLP__:' + nonce + ':' + mode + ':' + (direct ? '1' : '0') + ':' + encodeURIComponent(url || '');
    console.debug(payload);
  }

  function renderPill() {
    pill.className = 'pill' + (statusState === 'downloading' ? ' busy' : statusState === 'done' ? ' done' : statusState === 'error' ? ' err' : '');
    wrap.classList.toggle('active', statusState !== 'idle');
    wrap.classList.toggle('open', menuOpen);
    wrap.classList.toggle('fs', !!document.fullscreenElement);
    if (statusState === 'downloading') {
      ico.textContent = '↓';
      lbl.textContent = L('Скачиваю…', 'Downloading…');
    } else if (statusState === 'done') {
      ico.textContent = '✓';
      lbl.textContent = L('В Загрузках', 'Saved');
    } else if (statusState === 'error') {
      ico.textContent = '!';
      lbl.textContent = L('Ошибка', 'Error');
    } else {
      ico.textContent = '↓';
      lbl.textContent = L('Скачать', 'Download');
    }
  }

  function buildMenu() {
    menu.replaceChildren();
    if (!activeTarget) return;
    const meta = document.createElement('div');
    meta.className = 'meta';
    meta.textContent = statusText || activeTarget.label;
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
        e.stopPropagation();
        menuOpen = false;
        menu.classList.remove('open');
        statusState = 'downloading';
        statusText = '';
        renderPill();
        sendReq(mode, direct, activeTarget.url);
      };
      menu.appendChild(b);
    };

    if (activeTarget.direct) {
      addOpt(L('↓ Скачать это видео', '↓ Download this video'), 'MP4', 3, true);
    }
    addOpt(L('↓ MP4 · Лучшее качество', '↓ MP4 · Best quality'), 'HD', 0, false);
    addOpt(L('↓ MP4 · до 720p', '↓ MP4 · up to 720p'), '720p', 1, false);
    addOpt(L('♪ Только аудио', '♪ Audio only'), 'M4A', 2, false);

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
    // Fade completely out after 1.6s of mouse stillness so it never distracts while watching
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
    if (mutedSite || !activeVideo || !activeVideo.isConnected) {
      hideNow();
      return;
    }
    const r = activeVideo.getBoundingClientRect();
    if (r.width < 150 || r.height < 85 || r.bottom < 10 || r.top > window.innerHeight - 10 ||
        r.right < 10 || r.left > window.innerWidth - 10) {
      if (!menuOpen && statusState !== 'downloading') hideNow();
      return;
    }
    ensureMounted();
    const rightPx = Math.max(8, Math.min(window.innerWidth - 40, window.innerWidth - r.right + 10));
    const topPx = Math.min(window.innerHeight - 40, Math.max(8, r.top + 10));
    host.style.right = Math.round(rightPx) + 'px';
    host.style.top = Math.round(topPx) + 'px';
    host.style.display = 'block';
    wrap.classList.toggle('fs', !!document.fullscreenElement);
    requestAnimationFrame(() => wrap.classList.add('vis'));
    scheduleIdleFade();
  }

  function schedulePos() {
    if (!rafPos) rafPos = requestAnimationFrame(positionOverlay);
  }

  function hideNow() {
    clearTimeout(hideTimer);
    clearTimeout(idleTimer);
    menuOpen = false;
    hoverPill = false;
    menu.classList.remove('open');
    wrap.classList.remove('vis', 'open');
    host.style.display = 'none';
    activeVideo = null;
  }

  function isPointOccluded(video, px, py) {
    if (px < 0 || py < 0 || px > window.innerWidth || py > window.innerHeight) return true;
    const stack = document.elementsFromPoint(px, py);
    if (!stack || !stack.length) return false;
    // Climb up to a small player wrapper (up to 4 levels, while it only wraps this single video)
    let playerRoot = video.parentElement;
    for (let i = 0; i < 4 && playerRoot && playerRoot !== document.body; i++) {
      if (playerRoot.getElementsByTagName('video').length > 1) break;
      const pr = playerRoot.getBoundingClientRect();
      const vr = video.getBoundingClientRect();
      if (pr.width > vr.width * 1.4 + 120 || pr.height > vr.height * 1.4 + 120) break;
      playerRoot = playerRoot.parentElement;
    }
    for (let i = 0; i < stack.length; i++) {
      const el = stack[i];
      if (el === video) return false;
      if (el === host) continue;
      if (el.contains(video)) continue; // ancestor of video
      if (playerRoot && playerRoot !== document.body && playerRoot.contains(el)) continue; // own player controls
      // Foreign element sitting above the video (modal dialog, roulette popup, sticky header, etc.)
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

  function findVideoAtPoint(x, y) {
    const vids = document.getElementsByTagName('video');
    let best = null, bestArea = Infinity;
    for (let i = 0; i < vids.length; i++) {
      const v = vids[i];
      const r = v.getBoundingClientRect();
      if (r.width < 150 || r.height < 85) continue;
      if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) {
        if (isPointOccluded(v, x, y)) continue;
        const btnX = Math.max(8, Math.min(window.innerWidth - 20, r.right - 22));
        const btnY = Math.max(8, Math.min(window.innerHeight - 20, r.top + 22));
        if (isPointOccluded(v, btnX, btnY)) continue;
        const area = r.width * r.height;
        if (area < bestArea) { best = v; bestArea = area; }
      }
    }
    return best;
  }

  pill.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    if (!activeVideo) return;
    activeTarget = resolveVideoTarget(activeVideo);
    menuOpen = !menuOpen;
    if (menuOpen) {
      clearTimeout(idleTimer);
      clearTimeout(hideTimer);
      buildMenu();
      menu.classList.add('open');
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

  let moveRaf = 0, lastX = 0, lastY = 0, prevMoveX = -999, prevMoveY = -999;
  const onMove = (e) => {
    if (mutedSite || !document.getElementsByTagName('video').length) return;
    // Ignore sub-pixel jitter so idle auto-fade stays stable while watching
    if (Math.abs(e.clientX - prevMoveX) < 3 && Math.abs(e.clientY - prevMoveY) < 3) return;
    prevMoveX = e.clientX; prevMoveY = e.clientY;
    lastX = e.clientX; lastY = e.clientY;
    if (moveRaf) return;
    moveRaf = requestAnimationFrame(() => {
      moveRaf = 0;
      if (menuOpen) return;
      const v = findVideoAtPoint(lastX, lastY);
      if (v) {
        clearTimeout(hideTimer);
        if (v !== activeVideo) {
          activeVideo = v;
          activeTarget = resolveVideoTarget(v);
        }
        positionOverlay();
      } else if (activeVideo && !hoverPill && statusState !== 'downloading') {
        clearTimeout(idleTimer);
        clearTimeout(hideTimer);
        wrap.classList.remove('vis');
        hideTimer = setTimeout(() => {
          if (!menuOpen && !hoverPill && statusState !== 'downloading') hideNow();
        }, 260);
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
  const onScroll = () => { if (activeVideo && wrap.classList.contains('vis')) schedulePos(); };

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('click', onDocClick, true);
  window.addEventListener('scroll', onScroll, { passive: true, capture: true });
  window.addEventListener('resize', onScroll, { passive: true });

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
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('click', onDocClick, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
    host.remove();
  };
}
