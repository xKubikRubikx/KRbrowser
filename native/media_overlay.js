(nonce, isRu) => {
  if (globalThis.__krMediaOverlayNonce === nonce) return;
  globalThis.__krMediaOverlayNonce = nonce;
  if (globalThis.__krMediaOverlayCleanup) {
    try { globalThis.__krMediaOverlayCleanup(); } catch {}
  }

  const L = (ru, en) => (isRu ? ru : en);
  let activeVideo = null;
  let activeTarget = null;
  let menuOpen = false;
  let hideTimer = 0;
  let rafPos = 0;
  let statusState = 'idle'; // 'idle' | 'downloading' | 'done' | 'error'
  let statusText = '';

  const host = document.createElement('div');
  host.setAttribute('data-kr-media-pill', '1');
  host.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483645;pointer-events:none;display:none;';
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = `
    :host{all:initial}
    .wrap{
      position:relative;pointer-events:auto;
      font-family:"Segoe UI Variable","Segoe UI",system-ui,sans-serif;
      user-select:none;
    }
    .pill{
      display:inline-flex;align-items:center;gap:6px;
      height:32px;padding:0 12px;border-radius:999px;
      background:rgba(12,19,30,0.84);
      border:1px solid rgba(168,223,245,0.28);
      color:#EEF6FC;font-size:12.5px;font-weight:500;cursor:pointer;
      backdrop-filter:blur(14px);
      box-shadow:0 8px 24px rgba(0,0,0,0.48),inset 0 1px 0 rgba(225,245,255,0.20);
      transition:background .15s,border-color .15s,transform .14s;
    }
    .pill:hover{
      background:rgba(20,33,50,0.94);
      border-color:rgba(91,182,245,0.72);
      transform:translateY(-1px);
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
      position:absolute;right:0;top:38px;min-width:218px;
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
    .item.danger{color:#FFB8B8}
    .item.danger:hover{background:rgba(235,80,80,0.20);border-color:rgba(255,130,130,0.38)}
    .tag{font-size:10.5px;color:#8EA5BC}
  `;

  const wrap = document.createElement('div');
  wrap.className = 'wrap';
  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'pill';
  pill.textContent = L('↓ Скачать', '↓ Download');
  const menu = document.createElement('div');
  menu.className = 'menu';
  wrap.append(pill, menu);
  shadow.append(style, wrap);

  function ensureMounted() {
    if (!host.isConnected && document.documentElement) {
      document.documentElement.appendChild(host);
    }
  }

  function isHttpUrl(s) {
    return typeof s === 'string' && /^https?:\/\//i.test(s) && s.length <= 2048;
  }

  function resolveVideoTarget(video) {
    // 1. Direct non-blob HTML5 video URL
    const directSrc = video.currentSrc || video.src || (video.querySelector('source[src]')?.src) || '';
    if (isHttpUrl(directSrc) && !/\.(m3u8|mpd)(\?|$)/i.test(directSrc)) {
      return { url: directSrc, direct: true, label: L('Прямое видео', 'Direct video') };
    }
    // 2. Climb feed item / post card ancestors to find THIS specific video's permalink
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
      // Fallback: walk up 5 parents looking for a scoped block with links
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
    // 3. Fallback: current page URL (standalone video page)
    return { url: location.href, direct: false, label: (document.title || location.hostname).slice(0, 40) };
  }

  function sendReq(mode, direct, url) {
    const payload = '__KR_DLP__:' + nonce + ':' + mode + ':' + (direct ? '1' : '0') + ':' + encodeURIComponent(url || '');
    console.debug(payload);
  }

  function renderPill() {
    pill.className = 'pill' + (statusState === 'downloading' ? ' busy' : statusState === 'done' ? ' done' : statusState === 'error' ? ' err' : '');
    if (statusState === 'downloading') {
      pill.textContent = L('↓ Скачиваю…', '↓ Downloading…');
    } else if (statusState === 'done') {
      pill.textContent = L('✓ В Загрузках', '✓ Saved');
    } else if (statusState === 'error') {
      pill.textContent = L('! Ошибка', '! Error');
    } else {
      pill.textContent = L('↓ Скачать', '↓ Download');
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
  }

  function positionOverlay() {
    rafPos = 0;
    if (!activeVideo || !activeVideo.isConnected) {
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
    const x = Math.min(window.innerWidth - 128, Math.max(8, r.right - 124));
    const y = Math.min(window.innerHeight - 44, Math.max(8, r.top + 10));
    host.style.left = Math.round(x) + 'px';
    host.style.top = Math.round(y) + 'px';
    host.style.display = 'block';
  }

  function schedulePos() {
    if (!rafPos) rafPos = requestAnimationFrame(positionOverlay);
  }

  function hideNow() {
    clearTimeout(hideTimer);
    menuOpen = false;
    menu.classList.remove('open');
    host.style.display = 'none';
    activeVideo = null;
  }

  function findVideoAtPoint(x, y) {
    const vids = document.querySelectorAll('video');
    let best = null, bestArea = Infinity;
    for (const v of vids) {
      const r = v.getBoundingClientRect();
      if (r.width < 150 || r.height < 85) continue;
      if (x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 8 && y <= r.bottom + 8) {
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
      buildMenu();
      menu.classList.add('open');
    } else {
      menu.classList.remove('open');
    }
  });

  wrap.addEventListener('pointerenter', () => { clearTimeout(hideTimer); });
  wrap.addEventListener('pointerleave', () => {
    if (!menuOpen && statusState !== 'downloading') {
      hideTimer = setTimeout(hideNow, 450);
    }
  });

  let moveRaf = 0, lastX = 0, lastY = 0;
  const onMove = (e) => {
    if (!document.getElementsByTagName('video').length) return;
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
      } else if (activeVideo && statusState !== 'downloading') {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
          if (!menuOpen && !wrap.matches(':hover')) hideNow();
        }, 500);
      }
    });
  };
  const onDocClick = (e) => {
    if (menuOpen && e.target !== host) {
      menuOpen = false;
      menu.classList.remove('open');
    }
  };
  const onScroll = () => { if (activeVideo) schedulePos(); };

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
        }
      }, 4500);
    }
  };

  globalThis.__krMediaOverlayCleanup = () => {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('click', onDocClick, true);
    window.removeEventListener('scroll', onScroll, true);
    window.removeEventListener('resize', onScroll);
    host.remove();
  };
}
