(action, payload) => {
  const DEFAULTS = {
    fontSize: 22,
    textColor: '#eef6fb',
    bgColor: '#0d1219',
    bgOpacity: 78,
    position: 'bottom', // bottom | top | center | custom
    widthPct: 72,
    maxLines: 2,
    showOriginal: false,
    draggable: true,
    posX: 50,
    posY: 86,
    autoHideSec: 8
  };

  const clamp = (v, lo, hi, fb) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : fb;
  };
  const hexToRgb = (hex) => {
    const m = String(hex || '#0d1219').trim().match(/^#?([0-9a-f]{6})$/i);
    if (!m) return [13, 18, 25];
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const normPrefs = (p) => {
    const src = Object.assign({}, DEFAULTS, p || {});
    return {
      fontSize: Math.round(clamp(src.fontSize, 14, 36, 22)),
      textColor: /^#[0-9a-f]{6}$/i.test(String(src.textColor || '')) ? String(src.textColor) : '#eef6fb',
      bgColor: /^#[0-9a-f]{6}$/i.test(String(src.bgColor || '')) ? String(src.bgColor) : '#0d1219',
      bgOpacity: Math.round(clamp(src.bgOpacity, 0, 95, 78)),
      position: ['bottom', 'top', 'center', 'custom'].includes(src.position) ? src.position : 'bottom',
      widthPct: Math.round(clamp(src.widthPct, 40, 95, 72)),
      maxLines: Math.round(clamp(src.maxLines, 1, 4, 2)),
      showOriginal: src.showOriginal === true,
      draggable: src.draggable !== false,
      posX: Math.round(clamp(src.posX, 8, 92, 50) * 10) / 10,
      posY: Math.round(clamp(src.posY, 8, 92, 86) * 10) / 10,
      autoHideSec: Math.round(clamp(src.autoHideSec, 0, 60, 8))
    };
  };

  const destroy = () => {
    const st = globalThis.__krLiveSubs;
    if (!st) return { active: false };
    try {
      if (st.onFs) document.removeEventListener('fullscreenchange', st.onFs);
      if (st.onResize) window.removeEventListener('resize', st.onResize);
      if (st.host && st.host.parentNode) st.host.remove();
    } finally {
      delete globalThis.__krLiveSubs;
    }
    return { active: false };
  };

  if (action === 'stop') return destroy();

  const ensureOverlay = (prefs, isRu) => {
    let st = globalThis.__krLiveSubs;
    if (st && st.host && st.host.isConnected) {
      if (!st.prefsDirty) st.prefs = normPrefs(prefs);
      return st;
    }
    destroy();

    const host = document.createElement('div');
    host.setAttribute('data-kr-live-subs', '1');
    host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647;';
    const shadow = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      * { box-sizing: border-box; font-family: "Segoe UI", system-ui, -apple-system, sans-serif; }
      .wrap {
        position: fixed;
        transform: translateX(-50%);
        display: flex;
        flex-direction: column;
        align-items: center;
        transition: opacity 0.24s ease;
        user-select: none;
      }
      .wrap.hidden-idle { opacity: 0; pointer-events: none !important; }
      .box {
        width: 100%;
        min-height: 76px;
        border-radius: 16px;
        padding: 10px 22px 13px;
        border: 1px solid rgba(176, 214, 232, 0.24);
        backdrop-filter: blur(14px) saturate(1.15);
        -webkit-backdrop-filter: blur(14px) saturate(1.15);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        text-align: center;
        position: relative;
        transition: border-color 0.2s ease, box-shadow 0.2s ease;
      }
      .wrap.draggable .box { pointer-events: auto; cursor: grab; }
      .wrap.draggable .box.dragging { cursor: grabbing; border-color: rgba(130, 214, 245, 0.65); }
      .wrap.locked .box { pointer-events: none; }
      .bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 4px;
        min-height: 18px;
        opacity: 0.0;
        transition: opacity 0.18s ease;
        pointer-events: auto;
      }
      .wrap:hover .bar, .wrap.show-bar .bar { opacity: 1; }
      .status-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: rgba(206, 230, 244, 0.92);
        padding: 2px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(176, 214, 232, 0.16);
      }
      .dot { width: 7px; height: 7px; border-radius: 50%; background: #6fd3f5; }
      .dot.starting, .dot.downloading { background: #f5c36f; }
      .dot.listening { background: #63c7b2; }
      .dot.translating { background: #7dd8ff; box-shadow: 0 0 8px rgba(125,216,255,0.85); }
      .dot.error { background: #ff7c7c; }
      .acts { display: inline-flex; align-items: center; gap: 4px; }
      .btn {
        appearance: none;
        border: 1px solid rgba(176, 214, 232, 0.2);
        background: rgba(20, 28, 38, 0.72);
        color: #dcebf5;
        border-radius: 8px;
        padding: 2px 7px;
        font-size: 11px;
        cursor: pointer;
        line-height: 1.4;
      }
      .btn:hover { background: rgba(54, 88, 110, 0.85); border-color: rgba(176, 214, 232, 0.45); }
      .btn.stop:hover { background: rgba(120, 42, 48, 0.88); border-color: rgba(255, 148, 148, 0.5); }
      .prog-track {
        width: 100%;
        height: 4px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
        overflow: hidden;
        margin: 6px 0 4px;
        display: none;
      }
      .prog-fill {
        height: 100%;
        width: 0%;
        background: linear-gradient(90deg, #56b9db, #9ae3ff);
        transition: width 0.25s ease;
      }
      .orig {
        color: rgba(196, 220, 238, 0.84);
        line-height: 1.3;
        margin-bottom: 4px;
        text-shadow: 0 1px 4px rgba(0,0,0,0.92), 0 0 2px rgba(0,0,0,0.95);
        word-break: break-word;
      }
      .ru {
        line-height: 1.36;
        font-weight: 600;
        text-shadow: 0 2px 6px rgba(0,0,0,0.96), 0 0 3px rgba(0,0,0,0.96), 0 1px 1px rgba(0,0,0,1);
        word-break: break-word;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        gap: 4px;
      }
      .ru-line { margin: 0; }
      .ru-prev { opacity: 0.72; font-weight: 500; font-size: 0.88em; }
      .ru-live { opacity: 0.94; }
      .err-msg { color: #ffbbb5; font-size: 13px; margin-top: 4px; }
      .panel {
        display: none;
        width: min(360px, 92vw);
        margin-top: 8px;
        padding: 12px 14px;
        border-radius: 16px;
        background: rgba(16, 21, 29, 0.95);
        border: 1px solid rgba(176, 214, 232, 0.26);
        backdrop-filter: blur(16px);
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.62);
        color: #e4f0f8;
        font-size: 12px;
        pointer-events: auto;
        text-align: left;
      }
      .panel.open {
        display:block;position:fixed;inset:14px 14px auto auto;margin:0;
        width:min(358px,calc(100vw - 28px));max-height:calc(100dvh - 28px);
        overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:#ffffff32 transparent;
        background:radial-gradient(ellipse at 8% 0%,#31516a66,transparent 67%),#10151df7;
        padding:17px 18px;border:1px solid #ffffff26;border-radius:22px;color-scheme:dark;
        box-shadow:0 18px 52px #0008,inset 0 1px #ffffff1f
      }
      .panel.open h4 {font-size:16px;margin:0 0 15px}
      .panel.open .grid {gap:13px 14px}
      .panel.open .field {min-width:0}
      .panel.open .field label {font-size:12px;color:#c0cedd}
      .panel.open .field label b {font-weight:500;color:#abe1ff}
      .panel.open input,.panel.open select {min-width:0;margin:0}
      .panel.open select,.panel.open input[type=color] {height:33px;width:100%;border-radius:11px}
      .panel.open .field.chk-row {flex-direction:row;align-items:center}
      .panel.open .chk-row input {width:17px;height:17px}
      .panel.open .panel-foot {margin-top:15px;border-top:1px solid #ffffff19;padding-top:13px}
      .panel.open .panel-foot button {border-radius:22px;font-size:13px;padding:7px 13px}
      .panel.open .panel-foot button:last-child {background:#abe1ff;color:#092031;font-weight:600}
      .panel.open input[type=color]::-webkit-color-swatch {border:none;border-radius:6px}
      .panel.open .field input[type=range] {height:16px}
      .bar:focus-within {opacity:1}
      .bar .btn,.panel.open h4 button {width:27px;height:27px;padding:0;display:grid;place-items:center;border-radius:50%}
      .bar .btn svg {pointer-events:none}
      @media(max-width:370px){.panel.open .field:not(.chk-row){grid-column:1/-1}}
      @media(prefers-reduced-motion:reduce){.wrap,.box,.bar{transition:none}}
      .panel h4 { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: #f2f8fc; display: flex; justify-content: space-between; align-items: center; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 10px; }
      .field { display: flex; flex-direction: column; gap: 4px; }
      .field.full { grid-column: 1 / -1; }
      .field label { color: #9eb4c6; font-size: 11px; display: flex; justify-content: space-between; }
      .field input[type=range] { width: 100%; accent-color: #7cc9e8; }
      .field select, .field input[type=color] {
        background: #0d1219; color: #e4f0f8; border: 1px solid rgba(176,214,232,0.22);
        border-radius: 8px; padding: 4px 7px; font-size: 12px; height: 28px;
      }
      .chk-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
      .chk-row input { accent-color: #7cc9e8; }
      .panel-foot { margin-top: 10px; display: flex; justify-content: space-between; gap: 8px; }
    `;
    shadow.appendChild(style);

    const wrap = document.createElement('div');
    wrap.className = 'wrap show-bar';
    const box = document.createElement('div');
    box.className = 'box';

    const bar = document.createElement('div');
    bar.className = 'bar';
    const statusPill = document.createElement('span');
    statusPill.className = 'status-pill';
    const dot = document.createElement('span');
    dot.className = 'dot starting';
    const statusLbl = document.createElement('span');
    statusLbl.textContent = 'KR Live Translate';
    statusPill.append(dot, statusLbl);

    const acts = document.createElement('div');
    acts.className = 'acts';
    const btnCfg = document.createElement('button');
    btnCfg.className = 'btn';
    btnCfg.type = 'button';
    const mark = (b,d) => {
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
      for(const [k,v] of Object.entries({width:15,height:15,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','aria-hidden':true}))svg.setAttribute(k,v);
      path.setAttribute('d',d);svg.append(path);b.append(svg);
    };
    mark(btnCfg,'M3 7h4m5 0h9M3 17h9m5 0h4M7 7a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0M12 17a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0');
    btnCfg.title = isRu ? 'Настройки субтитров' : 'Subtitle settings';
    const btnStop = document.createElement('button');
    btnStop.className = 'btn stop';
    btnStop.type = 'button';
    mark(btnStop,'M6 6l12 12M18 6L6 18');
    btnStop.title = isRu ? 'Остановить перевод' : 'Stop translation';
    acts.append(btnCfg, btnStop);
    bar.append(statusPill, acts);

    const progTrack = document.createElement('div');
    progTrack.className = 'prog-track';
    const progFill = document.createElement('div');
    progFill.className = 'prog-fill';
    progTrack.appendChild(progFill);

    const origEl = document.createElement('div');
    origEl.className = 'orig';
    const ruEl = document.createElement('div');
    ruEl.className = 'ru';
    const errEl = document.createElement('div');
    errEl.className = 'err-msg';

    box.append(bar, progTrack, origEl, ruEl, errEl);

    // Inline Dark Liquid Matte settings popover (all 8 user settings — 100% Trusted Types safe DOM API)
    const panel = document.createElement('div');
    panel.className = 'panel';
    const L = (ru, en) => (isRu ? ru : en);
    const mk = (tag, parent, attrs, text) => {
      const n = document.createElement(tag);
      if (attrs) for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
      if (text !== undefined) n.textContent = text;
      if (parent) parent.appendChild(n);
      return n;
    };
    const h4 = mk('h4', panel);
    mk('span', h4, null, L('Настройки субтитров', 'Subtitle Settings'));
    mk('button', h4, { type: 'button', class: 'btn', 'data-act': 'close-panel' }, '✕');

    const grid = mk('div', panel, { class: 'grid' });
    const addRange = (lblText, k, min, max) => {
      const f = mk('div', grid, { class: 'field' });
      const lb = mk('label', f, null, lblText + ' ');
      mk('b', lb, { 'data-v': k });
      mk('input', f, { 'aria-label':lblText, type: 'range', min: String(min), max: String(max), 'data-k': k });
    };
    const addColor = (lblText, k) => {
      const f = mk('div', grid, { class: 'field' });
      mk('label', f, null, lblText);
      mk('input', f, { 'aria-label':lblText, type: 'color', 'data-k': k });
    };
    const addSelect = (lblText, k, opts) => {
      const f = mk('div', grid, { class: 'field' });
      mk('label', f, null, lblText);
      const sel = mk('select', f, { 'aria-label':lblText, 'data-k': k });
      for (const [val, txt] of opts) mk('option', sel, { value: val }, txt);
    };
    const addCheck = (lblText, k) => {
      const f = mk('div', grid, { class: 'field full chk-row' });
      mk('label', f, null, lblText);
      mk('input', f, { 'aria-label':lblText, type: 'checkbox', 'data-k': k });
    };

    addRange(L('Размер шрифта', 'Font size'), 'fontSize', 14, 36);
    addRange(L('Плотность фона', 'BG opacity'), 'bgOpacity', 0, 95);
    addColor(L('Цвет текста', 'Text color'), 'textColor');
    addColor(L('Цвет фона', 'BG color'), 'bgColor');
    addRange(L('Ширина блока', 'Block width'), 'widthPct', 40, 95);
    addSelect(L('Кол-во строк', 'Max lines'), 'maxLines', [['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']]);
    addSelect(L('Положение', 'Position'), 'position', [
      ['bottom', L('Снизу над плеером', 'Bottom (above player)')],
      ['top', L('Сверху', 'Top')],
      ['center', L('По центру', 'Center')],
      ['custom', L('Своё (перетащено)', 'Custom (dragged)')]
    ]);
    addSelect(L('Автоскрытие', 'Auto-hide'), 'autoHideSec', [
      ['0', L('Выкл', 'Off')],
      ['4', '4 ' + L('сек', 's')],
      ['8', '8 ' + L('сек', 's')],
      ['15', '15 ' + L('сек', 's')]
    ]);
    addCheck(L('Показывать оригинал (EN)', 'Show original (EN)'), 'showOriginal');
    addCheck(L('Перетаскивание мышью', 'Allow mouse drag'), 'draggable');

    const foot = mk('div', panel, { class: 'panel-foot' });
    mk('button', foot, { type: 'button', class: 'btn', 'data-act': 'reset-pos' }, L('Сбросить позицию', 'Reset position'));
    mk('button', foot, { type: 'button', class: 'btn', 'data-act': 'close-panel' }, L('Готово', 'Done'));

    wrap.append(box);
    shadow.append(wrap, panel);

    const mount = () => {
      const target = document.fullscreenElement || document.documentElement || document.body;
      if (target && host.parentNode !== target) target.appendChild(host);
    };
    mount();

    st = {
      host, shadow, wrap, box, dot, statusLbl, progTrack, progFill,
      origEl, ruEl, errEl, panel,
      prefs: normPrefs(prefs),
      prefsDirty: false,
      stopRequested: false,
      isRu: !!isRu
    };

    const syncPanelInputs = () => {
      const p = st.prefs;
      for (const el of panel.querySelectorAll('[data-k]')) {
        const k = el.getAttribute('data-k');
        if (el.type === 'checkbox') el.checked = !!p[k];
        else {
          if (k==='autoHideSec' && ![...el.options].some(o=>o.value===String(p[k]))) {
            mk('option',el,{value:String(p[k])},p[k]+L(' сек',' s'));
          }
          el.value = String(p[k]);
        }
      }
      const setV = (k, t) => { const n = panel.querySelector(`[data-v="${k}"]`); if (n) n.textContent = t; };
      setV('fontSize', p.fontSize + 'px');
      setV('bgOpacity', p.bgOpacity + '%');
      setV('widthPct', p.widthPct + '%');
    };

    const applyVisuals = () => {
      const p = st.prefs;
      const [r, g, b] = hexToRgb(p.bgColor);
      const alpha = (p.bgOpacity / 100).toFixed(2);
      box.style.background = `rgba(${r},${g},${b},${alpha})`;
      box.style.borderColor = p.bgOpacity < 10 ? 'transparent' : 'rgba(176, 214, 232, 0.24)';
      box.style.backdropFilter = p.bgOpacity < 10 ? 'none' : 'blur(14px) saturate(1.15)';
      const narrow = window.innerWidth > 0 && window.innerWidth <= 560;
      const effFont = narrow ? Math.min(p.fontSize, 17) : p.fontSize;
      ruEl.style.color = p.textColor;
      ruEl.style.fontSize = effFont + 'px';
      origEl.style.fontSize = Math.max(11, Math.round(effFont * 0.66)) + 'px';
      wrap.style.width = narrow ? 'min(94vw, 520px)' : `min(${p.widthPct}vw, 1280px)`;
      wrap.classList.toggle('draggable', !!p.draggable);
      wrap.classList.toggle('locked', !p.draggable);

      wrap.style.top = '';
      wrap.style.bottom = '';
      if (p.position === 'top') {
        wrap.style.left = '50%';
        wrap.style.top = '28px';
        wrap.style.transform = 'translateX(-50%)';
      } else if (p.position === 'center') {
        wrap.style.left = '50%';
        wrap.style.top = '50%';
        wrap.style.transform = 'translate(-50%, -50%)';
      } else if (p.position === 'custom') {
        wrap.style.left = p.posX + '%';
        wrap.style.top = p.posY + '%';
        wrap.style.transform = 'translate(-50%, -50%)';
      } else {
        // Default bottom: cleanly above YouTube/Twitch/HTML5 player control bar
        wrap.style.left = '50%';
        wrap.style.bottom = '78px';
        wrap.style.transform = 'translateX(-50%)';
      }
      syncPanelInputs();
    };
    st.applyVisuals = applyVisuals;

    btnCfg.addEventListener('click', (e) => {
      e.stopPropagation();
      panel.classList.toggle('open');
      syncPanelInputs();
    });
    btnStop.addEventListener('click', (e) => {
      e.stopPropagation();
      st.stopRequested = true;
    });
    panel.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key==='Escape'){panel.classList.remove('open');btnCfg.focus({preventScroll:true})}
    });
    panel.addEventListener('click', (e) => {
      e.stopPropagation();
      const act = e.target && e.target.getAttribute && e.target.getAttribute('data-act');
      if (act === 'close-panel') panel.classList.remove('open');
      if (act === 'reset-pos') {
        st.prefs.position = 'bottom';
        st.prefs.posX = 50;
        st.prefs.posY = 86;
        st.prefsDirty = true;
        applyVisuals();
      }
    });
    panel.addEventListener('input', (e) => {
      const el = e.target;
      const k = el && el.getAttribute && el.getAttribute('data-k');
      if (!k) return;
      if (el.type === 'checkbox') st.prefs[k] = !!el.checked;
      else if (el.type === 'range' || el.tagName === 'SELECT' && ['maxLines', 'autoHideSec'].includes(k)) st.prefs[k] = Number(el.value);
      else st.prefs[k] = el.value;
      st.prefs = normPrefs(st.prefs);
      st.prefsDirty = true;
      applyVisuals();
    });

    // Smooth mouse dragging anywhere on screen
    let drag = null;
    box.addEventListener('pointerdown', (e) => {
      if (!st.prefs.draggable || e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      const r = wrap.getBoundingClientRect();
      drag = {
        id: e.pointerId,
        dx: e.clientX - (r.left + r.width / 2),
        dy: e.clientY - (r.top + r.height / 2)
      };
      box.classList.add('dragging');
      try { box.setPointerCapture(e.pointerId); } catch {}
      e.preventDefault();
    });
    box.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const vw = Math.max(320, window.innerWidth);
      const vh = Math.max(240, window.innerHeight);
      const cx = Math.max(60, Math.min(vw - 60, e.clientX - drag.dx));
      const cy = Math.max(36, Math.min(vh - 36, e.clientY - drag.dy));
      st.prefs.position = 'custom';
      st.prefs.posX = Math.round((cx / vw) * 1000) / 10;
      st.prefs.posY = Math.round((cy / vh) * 1000) / 10;
      st.prefsDirty = true;
      applyVisuals();
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      box.classList.remove('dragging');
      try { box.releasePointerCapture(e.pointerId); } catch {}
    };
    box.addEventListener('pointerup', endDrag);
    box.addEventListener('pointercancel', endDrag);

    st.onFs = mount;
    st.onResize = applyVisuals;
    document.addEventListener('fullscreenchange', st.onFs);
    window.addEventListener('resize', st.onResize);
    applyVisuals();
    globalThis.__krLiveSubs = st;
    return st;
  };

  if (action === 'render') {
    const isRu = !!payload?.ru;
    const st = ensureOverlay(payload?.prefs, isRu);
    if (!st.prefsDirty && payload?.prefs) {
      st.prefs = normPrefs(payload.prefs);
      st.applyVisuals();
    }

    const state = String(payload?.state || 'starting');
    const dlPct = Number(payload?.downloadPct || 0);
    const partialEn = String(payload?.partialEn || '').trim();
    const partialRu = String(payload?.partialRu || '').trim();
    const lines = Array.isArray(payload?.lines) ? payload.lines : [];
    const idleSec = Number(payload?.idleSec || 0);
    const errText = String(payload?.error || '').trim();
    const statusText = String(payload?.statusText || '').trim();

    st.dot.className = 'dot ' + state;
    const stateLabels = isRu ? {
      starting: 'Запуск…',
      downloading: `Загрузка моделей ${dlPct}%`,
      listening: 'Распознавание…',
      translating: 'Перевод · RU',
      error: 'Ошибка'
    } : {
      starting: 'Starting…',
      downloading: `Downloading models ${dlPct}%`,
      listening: 'Listening…',
      translating: 'Translating · RU',
      error: 'Error'
    };
    st.statusLbl.textContent = 'KR Live · ' + (stateLabels[state] || state);

    st.progTrack.style.display = state === 'downloading' ? 'block' : 'none';
    if (state === 'downloading') st.progFill.style.width = Math.max(4, Math.min(100, dlPct)) + '%';

    // Compose visible lines smoothly (hold-on-bottom: committed line stays put until next speech starts!)
    const maxL = st.prefs.maxLines;
    const ruBlocks = [];
    const hasLive = !!partialRu;
    const histTake = Math.max(0, maxL - (hasLive ? 1 : 0));
    const recentCommits = histTake > 0 ? lines.slice(-histTake) : [];
    for (let idx = 0; idx < recentCommits.length; idx++) {
      const item = recentCommits[idx];
      if (!item || !item.ru) continue;
      const isPrimary = !hasLive && (idx === recentCommits.length - 1);
      ruBlocks.push({ text: String(item.ru), live: false, prev: !isPrimary });
    }
    if (hasLive) ruBlocks.push({ text: partialRu, live: true, prev: false });

    // Only redraw DOM when text actually changed (prevents layout jitter)
    const renderKey = ruBlocks.map(b => (b.prev ? 'P:' : (b.live ? 'L:' : 'C:')) + b.text).join('\n') + '|' + state + '|' + (st.prefs.showOriginal ? (partialEn || '') : '');
    if (st.lastRenderKey !== renderKey) {
      st.lastRenderKey = renderKey;
      let showOrigText = '';
      if (st.prefs.showOriginal) {
        if (partialEn) showOrigText = partialEn;
        else if (recentCommits.length) showOrigText = String(recentCommits[recentCommits.length - 1].en || '');
      }
      st.origEl.textContent = showOrigText;
      st.origEl.style.display = showOrigText ? 'block' : 'none';

      st.ruEl.textContent = '';
      if (ruBlocks.length) {
        for (const blk of ruBlocks) {
          const d = document.createElement('div');
          d.className = 'ru-line' + (blk.prev ? ' ru-prev' : (blk.live ? ' ru-live' : ''));
          d.textContent = blk.text;
          st.ruEl.appendChild(d);
        }
        st.wrap.classList.remove('show-bar');
      } else if (state === 'starting' || state === 'downloading' || state === 'listening') {
        const d = document.createElement('div');
        d.className = 'ru-line ru-live';
        d.style.fontSize = Math.max(13, Math.round(st.prefs.fontSize * 0.76)) + 'px';
        d.style.opacity = '0.82';
        d.textContent = statusText || (isRu ? 'Ожидание речи…' : 'Waiting for speech…');
        st.ruEl.appendChild(d);
        st.wrap.classList.add('show-bar');
      }
    }

    st.errEl.textContent = state === 'error' ? (errText || statusText) : '';
    st.errEl.style.display = st.errEl.textContent ? 'block' : 'none';
    if (state === 'error') st.wrap.classList.add('show-bar');

    // Auto-hide during silence (only when not starting/downloading/error and settings panel closed)
    const canHide = st.prefs.autoHideSec > 0 &&
      (state === 'listening' || state === 'translating') &&
      !partialRu &&
      idleSec >= st.prefs.autoHideSec &&
      !st.panel.classList.contains('open');
    st.wrap.classList.toggle('hidden-idle', canHide);

    const out = { active: true, stopRequested: st.stopRequested };
    if (st.prefsDirty) {
      out.dirtyPrefs = Object.assign({}, st.prefs);
      st.prefsDirty = false;
    }
    st.stopRequested = false;
    return out;
  }

  if (action === 'open-settings') {
    const st = globalThis.__krLiveSubs;
    if (st && st.panel) {
      st.panel.classList.add('open');
      st.wrap.classList.remove('hidden-idle');
      return { ok: true };
    }
    return { ok: false };
  }

  return null;
}
