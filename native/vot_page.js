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
  if (action === 'stop') return stopAll();
  if (action === 'state') {
    const st = globalThis.__krVot;
    if (!st) return { active: false };
    const elapsed = st.playing ? (st.ctx.currentTime - st.startedCtx) * (st.video.playbackRate || 1) + st.startedAt : st.startedAt;
    return {
      active: true,
      playing: !!st.playing,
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
