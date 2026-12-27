(action, payload) => {
  const findVideo = () => {
    const vids = [...document.querySelectorAll('video')].filter(v => {
      const r = v.getBoundingClientRect();
      return r.width >= 120 && r.height >= 60 && getComputedStyle(v).visibility !== 'hidden';
    });
    vids.sort((a, b) => (b.clientWidth * b.clientHeight) - (a.clientWidth * a.clientHeight));
    return vids[0] || document.querySelector('video') || null;
  };
  const stopAll = () => {
    const st = globalThis.__krVot;
    if (!st) return { active: false };
    try {
      for (const [ev, fn] of st.listeners || []) st.video?.removeEventListener(ev, fn);
      if (st.src) { try { st.src.stop(); } catch {} st.src.disconnect(); }
      if (st.ctx) { try { st.ctx.close(); } catch {} }
      if (st.ttsMode && window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch {} }
      if (st.video && typeof st.savedVolume === 'number') st.video.volume = st.savedVolume;
      if (st.subHost) st.subHost.remove();
    } finally {
      delete globalThis.__krVot;
    }
    return { active: false };
  };
  if (action === 'detect') {
    const v = findVideo();
    if (!v) return { found: false };
    return {
      found: true,
      duration: Number.isFinite(v.duration) ? v.duration : 0,
      currentTime: Number.isFinite(v.currentTime) ? v.currentTime : 0,
      paused: !!v.paused,
      lang: (document.documentElement.lang || '').slice(0, 16)
    };
  }
  if (action === 'extract-captions') {
    const v = findVideo();
    if (!v) return { cues: [] };
    const clean = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const guessLang = txt => /[а-яёА-ЯЁ]/.test(txt) ? 'ru' : ((document.documentElement.lang || 'en').slice(0, 2).toLowerCase() || 'en');
    // 1. HTML5 <track> / TextTrack cues already loaded by the page
    const cues = [];
    let srcLang = '';
    if (v.textTracks && v.textTracks.length) {
      for (const track of v.textTracks) {
        if (track.kind !== 'subtitles' && track.kind !== 'captions') continue;
        if (track.mode === 'disabled') track.mode = 'hidden';
        if (track.cues && track.cues.length) {
          srcLang = (track.language || '').slice(0, 2).toLowerCase();
          for (let i = 0; i < track.cues.length && cues.length < 80; i++) {
            const c = track.cues[i];
            const tx = clean(c.text);
            if (tx) cues.push({ start: Number(c.startTime) || 0, end: Number(c.endTime) || (Number(c.startTime) + 3), text: tx.slice(0, 280) });
          }
          if (cues.length) break;
        }
      }
    }
    if (cues.length) {
      return { sourceLang: srcLang || guessLang(cues[0].text), cues };
    }
    // 2. Return public <track src> or YouTube captionTracks VTT URL for C++ SimpleURLLoader fetch
    try {
      const trackEl = v.querySelector('track[src]');
      if (trackEl && trackEl.src) {
        return { captionUrl: trackEl.src, sourceLang: (trackEl.srclang || 'en').slice(0, 2).toLowerCase() };
      }
      if (/youtube\.com$/i.test(location.hostname)) {
        let tracks = null;
        for (const sc of document.querySelectorAll('script')) {
          const m = sc.textContent && sc.textContent.match(/"captionTracks":(\[[\s\S]*?\])/);
          if (m) { try { tracks = JSON.parse(m[1]); break; } catch {} }
        }
        if (Array.isArray(tracks) && tracks.length) {
          const pick = tracks.find(t => t.languageCode !== (payload?.target || 'ru')) || tracks[0];
          if (pick && pick.baseUrl) {
            const u = new URL(pick.baseUrl);
            u.searchParams.set('fmt', 'vtt');
            return { captionUrl: u.toString(), sourceLang: (pick.languageCode || 'en').slice(0, 2).toLowerCase() };
          }
        }
      }
    } catch {}
    return { cues: [] };
  }
  if (action === 'stop') return stopAll();
  if (action === 'state') {
    const st = globalThis.__krVot;
    if (!st) return { active: false };
    const elapsed = st.ttsMode ? (st.video ? st.video.currentTime : 0) : (st.playing ? (st.ctx.currentTime - st.startedCtx) * (st.video.playbackRate || 1) + st.startedAt : st.startedAt);
    return {
      active: true,
      playing: st.ttsMode ? !(st.video && st.video.paused) : !!st.playing,
      videoTime: st.video ? st.video.currentTime : 0,
      audioTime: Math.max(0, elapsed),
      origVol: st.origVol,
      transVol: st.transVol,
      showSubs: !!st.showSubs,
      subText: st.lastSub || ''
    };
  }
  if (action === 'volume') {
    const st = globalThis.__krVot;
    if (!st) return { active: false };
    if (typeof payload?.origVol === 'number') {
      st.origVol = Math.max(0, Math.min(100, payload.origVol));
      if (st.video) st.video.volume = st.origVol / 100;
    }
    if (typeof payload?.transVol === 'number') {
      st.transVol = Math.max(0, Math.min(150, payload.transVol));
      if (st.gain) st.gain.gain.value = st.transVol / 100;
    }
    return { active: true, origVol: st.origVol, transVol: st.transVol };
  }
  if (action === 'subs') {
    const st = globalThis.__krVot;
    if (!st) return { active: false };
    st.showSubs = !!payload?.showSubs;
    if (st.updateSub) st.updateSub();
    return { active: true, showSubs: st.showSubs };
  }
  if (action === 'attach-tts') {
    stopAll();
    const video = findVideo();
    const subs = Array.isArray(payload?.subtitles) ? payload.subtitles : [];
    if (!video || !subs.length) return { active: false, error: 'no-subs' };
    const origVol = typeof payload.origVol === 'number' ? Math.max(0, Math.min(100, payload.origVol)) : 25;
    const transVol = typeof payload.transVol === 'number' ? Math.max(0, Math.min(150, payload.transVol)) : 100;
    const savedVolume = video.volume;
    video.volume = origVol / 100;
    const subHost = document.createElement('div');
    subHost.setAttribute('data-kr-vot-subs', '1');
    subHost.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;display:flex;justify-content:center;align-items:flex-end;box-sizing:border-box;padding:12px;';
    const shadow = subHost.attachShadow({ mode: 'closed' });
    const pill = document.createElement('div');
    pill.style.cssText = 'display:none;max-width:90%;background:rgba(16,18,22,0.84);color:#eef6fb;border:1px solid rgba(168,207,224,0.28);border-radius:12px;padding:6px 12px;font:500 15px/1.35 system-ui,sans-serif;text-align:center;backdrop-filter:blur(6px);';
    shadow.appendChild(pill);
    document.documentElement.appendChild(subHost);
    const langTag = { ru: 'ru-RU', en: 'en-US', de: 'de-DE', fr: 'fr-FR' }[payload.target] || 'ru-RU';
    const st = {
      ttsMode: true, video, savedVolume, origVol, transVol,
      showSubs: payload.showSubs !== false, subs, subHost, pill,
      lastSub: '', lastSpokenIdx: -1, listeners: []
    };
    const positionSub = () => {
      const r = video.getBoundingClientRect();
      subHost.style.left = Math.max(0, r.left) + 'px';
      subHost.style.top = Math.max(0, r.top) + 'px';
      subHost.style.width = Math.max(0, r.width) + 'px';
      subHost.style.height = Math.max(0, r.height) + 'px';
    };
    const updateSub = () => {
      positionSub();
      const t = video.currentTime || 0;
      const idx = subs.findIndex(s => t >= s.start && t <= s.end);
      const cue = idx >= 0 ? subs[idx] : null;
      if (st.showSubs && cue && cue.text) {
        pill.textContent = cue.text;
        pill.style.display = 'block';
        st.lastSub = cue.text;
      } else {
        pill.style.display = 'none';
        st.lastSub = '';
      }
      if (cue && idx !== st.lastSpokenIdx && !video.paused && !video.ended && window.speechSynthesis) {
        st.lastSpokenIdx = idx;
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(cue.text);
          u.lang = langTag;
          u.volume = Math.max(0, Math.min(1, st.transVol / 100));
          u.rate = Math.max(0.7, Math.min(2.0, (video.playbackRate || 1) * 1.12));
          window.speechSynthesis.speak(u);
        } catch {}
      }
    };
    st.updateSub = updateSub;
    const onPause = () => { if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch {} updateSub(); };
    const onSeek = () => { st.lastSpokenIdx = -1; if (window.speechSynthesis) try { window.speechSynthesis.cancel(); } catch {} updateSub(); };
    for (const [ev, fn] of [['timeupdate', updateSub], ['play', updateSub], ['pause', onPause], ['ended', onPause], ['seeking', onSeek], ['seeked', onSeek]]) {
      video.addEventListener(ev, fn);
      st.listeners.push([ev, fn]);
    }
    globalThis.__krVot = st;
    updateSub();
    return { active: true, origVol, transVol, showSubs: st.showSubs };
  }
  if (action === 'attach') {
    stopAll();
    const video = findVideo();
    if (!video || !payload?.audioBase64) return { active: false, error: 'no-video' };
    const bin = atob(payload.audioBase64);
    const buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    const gain = ctx.createGain();
    gain.connect(ctx.destination);
    const origVol = typeof payload.origVol === 'number' ? Math.max(0, Math.min(100, payload.origVol)) : 25;
    const transVol = typeof payload.transVol === 'number' ? Math.max(0, Math.min(150, payload.transVol)) : 100;
    gain.gain.value = transVol / 100;
    const savedVolume = video.volume;
    video.volume = origVol / 100;
    const subHost = document.createElement('div');
    subHost.setAttribute('data-kr-vot-subs', '1');
    subHost.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;display:flex;justify-content:center;align-items:flex-end;box-sizing:border-box;padding:12px;';
    const shadow = subHost.attachShadow({ mode: 'closed' });
    const pill = document.createElement('div');
    pill.style.cssText = 'display:none;max-width:90%;background:rgba(16,18,22,0.84);color:#eef6fb;border:1px solid rgba(168,207,224,0.28);border-radius:12px;padding:6px 12px;font:500 15px/1.35 system-ui,sans-serif;text-align:center;backdrop-filter:blur(6px);';
    shadow.appendChild(pill);
    document.documentElement.appendChild(subHost);
    const subs = Array.isArray(payload.subtitles) ? payload.subtitles : [];
    const st = {
      video, ctx, gain, buffer: null, src: null, playing: false,
      startedAt: video.currentTime || 0, startedCtx: 0,
      savedVolume, origVol, transVol,
      showSubs: payload.showSubs !== false, subs, subHost, pill, lastSub: '',
      listeners: []
    };
    const positionSub = () => {
      const r = video.getBoundingClientRect();
      subHost.style.left = Math.max(0, r.left) + 'px';
      subHost.style.top = Math.max(0, r.top) + 'px';
      subHost.style.width = Math.max(0, r.width) + 'px';
      subHost.style.height = Math.max(0, r.height) + 'px';
    };
    const updateSub = () => {
      positionSub();
      if (!st.showSubs || !subs.length) {
        pill.style.display = 'none';
        st.lastSub = '';
        return;
      }
      const t = video.currentTime || 0;
      const cue = subs.find(s => t >= s.start && t <= s.end);
      if (cue && cue.text) {
        pill.textContent = cue.text;
        pill.style.display = 'block';
        st.lastSub = cue.text;
      } else {
        pill.style.display = 'none';
        st.lastSub = '';
      }
    };
    st.updateSub = updateSub;
    const stopSrc = () => {
      if (st.src) {
        try { st.src.onended = null; st.src.stop(); } catch {}
        try { st.src.disconnect(); } catch {}
        st.src = null;
      }
      st.playing = false;
    };
    const startSrc = () => {
      stopSrc();
      if (!st.buffer || video.paused || video.ended) return;
      const offset = Math.max(0, video.currentTime || 0);
      if (offset >= st.buffer.duration) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const s = ctx.createBufferSource();
      s.buffer = st.buffer;
      s.playbackRate.value = video.playbackRate || 1;
      s.connect(gain);
      s.start(0, offset);
      st.src = s;
      st.startedAt = offset;
      st.startedCtx = ctx.currentTime;
      st.playing = true;
      s.onended = () => { if (st.src === s) { st.src = null; st.playing = false; } };
    };
    const onTime = () => {
      updateSub();
      if (st.playing && st.buffer) {
        const expected = st.startedAt + (ctx.currentTime - st.startedCtx) * (video.playbackRate || 1);
        if (Math.abs(expected - (video.currentTime || 0)) > 0.35) startSrc();
      }
    };
    const onPause = () => { stopSrc(); st.startedAt = video.currentTime || 0; updateSub(); };
    const onPlay = () => { startSrc(); updateSub(); };
    const onSeek = () => { st.startedAt = video.currentTime || 0; if (!video.paused) startSrc(); else stopSrc(); updateSub(); };
    const onRate = () => { if (st.playing) startSrc(); };
    for (const [ev, fn] of [['play', onPlay], ['playing', onPlay], ['pause', onPause], ['ended', onPause], ['seeking', onSeek], ['seeked', onSeek], ['ratechange', onRate], ['timeupdate', onTime]]) {
      video.addEventListener(ev, fn);
      st.listeners.push([ev, fn]);
    }
    globalThis.__krVot = st;
    ctx.decodeAudioData(buf.buffer).then(decoded => {
      if (globalThis.__krVot !== st) return;
      st.buffer = decoded;
      updateSub();
      if (!video.paused) startSrc();
    }).catch(() => {
      if (globalThis.__krVot === st) stopAll();
    });
    updateSub();
    return { active: true, origVol, transVol, showSubs: st.showSubs };
  }
  return null;
}
