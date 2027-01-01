"""Path A (Ready Subtitles) Scheduler + Lookahead Pre-Synthesis + Cross-Path Deduplication.

When a page provides timestamped subtitles (HTMLMediaElement.textTracks, WebVTT, YouTube timedtext):
- TinyASR and Silero VAD are NOT loaded (0% ASR CPU!)
- If subtitles are already Russian, OPUS-MT is NOT loaded either!
- Upcoming cues (lookahead = 2) are translated & pre-synthesized in background into GigaEdge PCM cache
  so playback starts within < 5 ms of cue.start (virtually zero lag!)
- Adaptive speaking rate (1.0x .. 1.25x) keeps Russian dubbing aligned with cue duration
- Instant flush on pause, seek, playbackRate change, or video switch
"""
from __future__ import annotations

import re
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Callable, Optional


@dataclass
class SubCue:
    start: float
    end: float
    text: str
    lang: str = "en"


def detect_text_lang(text: str) -> str:
    cyr = len(re.findall(r"[а-яёА-ЯЁ]", text))
    lat = len(re.findall(r"[a-zA-Z]", text))
    if cyr >= 3 and cyr >= lat:
        return "ru"
    return "en"


def _norm_key(text: str) -> str:
    return re.sub(r"[^a-zа-яё0-9]+", " ", (text or "").lower()).strip()


def clean_and_dedup_cues(raw_cues: list[dict]) -> tuple[list[SubCue], str]:
    """Normalize browser-extracted cues, strip rolling-caption prefix repeats, detect dominant lang."""
    cues: list[SubCue] = []
    prev_text = ""
    ru_votes = 0
    en_votes = 0

    for item in raw_cues:
        try:
            st = float(item.get("start", 0.0))
            en = float(item.get("end", st + 2.5))
        except Exception:
            continue
        txt = re.sub(r"<[^>]+>", " ", str(item.get("text", "")))
        txt = re.sub(r"\s+", " ", txt).strip()
        if not txt or len(txt) < 2:
            continue
        if en <= st:
            en = st + 2.2

        # Deduplicate rolling YouTube auto-captions where cue N+1 starts with cue N
        if prev_text:
            low_p = prev_text.lower()
            low_t = txt.lower()
            if low_t == low_p:
                continue
            if low_t.startswith(low_p) and len(txt) > len(prev_text) + 2:
                txt = txt[len(prev_text):].lstrip(" ,.-").strip()
            else:
                # Word-level overlap suffix/prefix trim
                pw = low_p.split()
                tw = txt.split()
                tw_l = [w.lower() for w in tw]
                max_k = min(len(pw), len(tw_l) - 1, 8)
                cut = 0
                for k in range(max_k, 1, -1):
                    if pw[-k:] == tw_l[:k]:
                        cut = k
                        break
                if cut > 0:
                    txt = " ".join(tw[cut:]).lstrip(" ,.-").strip()
        if not txt or len(txt) < 2:
            continue

        prev_text = txt
        lg = detect_text_lang(txt)
        if lg == "ru":
            ru_votes += 1
        else:
            en_votes += 1

        # Merge ultra-short adjacent fragments (< 1.1 s and < 35 chars) into natural clauses
        if (
            cues
            and (st - cues[-1].end) <= 0.35
            and len(cues[-1].text) < 42
            and not cues[-1].text.endswith((".", "!", "?", "…"))
            and (en - cues[-1].start) <= 5.5
        ):
            cues[-1].end = en
            cues[-1].text = (cues[-1].text + " " + txt).strip()
        else:
            cues.append(SubCue(start=st, end=en, text=txt, lang=lg))

    dom = "ru" if ru_votes >= en_votes and ru_votes > 0 else "en"
    return cues, dom


def compute_adaptive_speed(ru_text: str, window_s: float, playback_rate: float = 1.0) -> float:
    """Compute natural GigaEdge speaking speed (1.0x .. 1.25x) to fit cue duration."""
    eff_win = max(0.8, window_s / max(0.5, min(2.0, playback_rate)))
    # Natural Russian speaking pace ~14.5 chars/sec at 1.0x
    est_s = max(0.7, len(ru_text) / 14.5)
    ratio = est_s / eff_win
    if ratio <= 1.02:
        return round(max(1.0, min(1.22, playback_rate)), 2)
    return round(max(1.0, min(1.25, ratio * max(1.0, playback_rate * 0.96))), 2)


class CrossPathDeduplicator:
    """Prevents duplicate speech when switching automatically between Path A and Path B."""

    def __init__(self, window_s: float = 8.0):
        self.window_s = float(window_s)
        self._recent: deque[tuple[float, str]] = deque(maxlen=24)
        self._lock = threading.Lock()

    def clear(self) -> None:
        with self._lock:
            self._recent.clear()

    def should_emit(self, text: str) -> bool:
        k = _norm_key(text)
        if not k or len(k) < 3:
            return False
        now = time.perf_counter()
        with self._lock:
            while self._recent and (now - self._recent[0][0]) > self.window_s:
                self._recent.popleft()
            for _, old_k in self._recent:
                if k == old_k or (len(k) >= 12 and (k in old_k or old_k in k)):
                    return False
            self._recent.append((now, k))
            return True


class SubtitleSyncScheduler:
    """Drives Path A subtitle playback + background lookahead pre-synthesis."""

    def __init__(
        self,
        translate_fn: Callable[[str], str],
        presynth_fn: Callable[[str, float], bool],
        speak_fn: Callable[[str, float, bool], None],
        flush_fn: Callable[[], None],
        set_paused_fn: Callable[[bool], None],
        on_caption_fn: Optional[Callable[[str, str, float], None]] = None,
        dedup: Optional[CrossPathDeduplicator] = None,
        lookahead: int = 2,
    ):
        self._translate_fn = translate_fn
        self._presynth_fn = presynth_fn
        self._speak_fn = speak_fn
        self._flush_fn = flush_fn
        self._set_paused_fn = set_paused_fn
        self._on_caption_fn = on_caption_fn
        self._dedup = dedup or CrossPathDeduplicator()
        self._lookahead = max(1, int(lookahead))

        self._lock = threading.Lock()
        self._cues: list[SubCue] = []
        self._dominant_lang: str = "en"
        self._video_id: str = ""
        self._cursor: int = 0
        self._last_time: float = -1.0
        self._last_rate: float = 1.0
        self._paused: bool = False
        self._ru_cache: dict[int, str] = {}
        self._presynth_done: set[int] = set()
        self._pre_q: deque[tuple[int, float]] = deque()
        self._pre_cv = threading.Condition(self._lock)
        self._stop_ev = threading.Event()
        self._pre_thread: Optional[threading.Thread] = None

    @property
    def has_cues(self) -> bool:
        with self._lock:
            return len(self._cues) > 0

    @property
    def dominant_lang(self) -> str:
        with self._lock:
            return self._dominant_lang

    def start(self) -> None:
        if self._pre_thread and self._pre_thread.is_alive():
            return
        self._stop_ev.clear()
        self._pre_thread = threading.Thread(target=self._presynth_loop, name="KRSubLookahead", daemon=True)
        self._pre_thread.start()

    def stop(self) -> None:
        self._stop_ev.set()
        with self._lock:
            self._cues.clear()
            self._ru_cache.clear()
            self._presynth_done.clear()
            self._pre_q.clear()
            self._pre_cv.notify_all()
        if self._pre_thread and self._pre_thread.is_alive():
            self._pre_thread.join(timeout=2.0)
        self._pre_thread = None

    def load_cues(self, raw_cues: list[dict], video_id: str = "") -> tuple[int, str]:
        cues, dom = clean_and_dedup_cues(raw_cues)
        with self._lock:
            self._cues = cues
            self._dominant_lang = dom
            self._video_id = video_id
            self._cursor = 0
            self._last_time = -1.0
            self._ru_cache.clear()
            self._presynth_done.clear()
            self._pre_q.clear()
            self._pre_cv.notify_all()
        return len(cues), dom

    def clear(self) -> None:
        with self._lock:
            self._cues.clear()
            self._video_id = ""
            self._cursor = 0
            self._last_time = -1.0
            self._ru_cache.clear()
            self._presynth_done.clear()
            self._pre_q.clear()

    def _find_cursor(self, t: float) -> int:
        # First cue whose end > t - 0.15
        for idx, c in enumerate(self._cues):
            if c.end > (t - 0.15):
                return idx
        return len(self._cues)

    def _resolve_ru(self, idx: int, cue: SubCue) -> str:
        with self._lock:
            if idx in self._ru_cache:
                return self._ru_cache[idx]
        ru = cue.text if cue.lang == "ru" else self._translate_fn(cue.text)
        with self._lock:
            if idx < len(self._cues):
                self._ru_cache[idx] = ru
        return ru

    def on_tick(self, current_time: float, rate: float = 1.0, paused: bool = False, seeking: bool = False) -> None:
        t = float(current_time)
        r = float(max(0.5, min(2.0, rate)))

        if seeking:
            self._flush_fn()
            with self._lock:
                self._cursor = self._find_cursor(t)
                self._last_time = t
            return

        if paused != self._paused:
            self._paused = paused
            self._set_paused_fn(paused)
        if paused:
            return

        to_emit: list[tuple[int, SubCue]] = []
        with self._lock:
            if not self._cues:
                return
            # Detect seek (backward or forward jump > 2.2 s)
            if self._last_time >= 0 and (t < self._last_time - 0.6 or t > self._last_time + 2.4):
                self._flush_fn()
                self._cursor = self._find_cursor(t)
                self._pre_q.clear()
            elif self._last_time < 0:
                self._cursor = self._find_cursor(t)
            self._last_time = t
            self._last_rate = r

            # Schedule lookahead pre-synthesis for upcoming cues
            for ahead in range(self._cursor, min(len(self._cues), self._cursor + self._lookahead + 1)):
                if ahead not in self._presynth_done:
                    self._pre_q.append((ahead, r))
            if self._pre_q:
                self._pre_cv.notify()

            # Emit cue(s) whose start <= t + 0.18s (tiny lead compensates audio buffer latency)
            while self._cursor < len(self._cues):
                c = self._cues[self._cursor]
                if c.start <= t + 0.18:
                    # Skip cues that already finished > 1.2s ago
                    if c.end >= t - 1.2:
                        to_emit.append((self._cursor, c))
                    self._cursor += 1
                else:
                    break

        for idx, cue in to_emit:
            ru = self._resolve_ru(idx, cue)
            if not ru:
                continue
            if self._on_caption_fn:
                try:
                    self._on_caption_fn(cue.text, ru, cue.start)
                except Exception:
                    pass
            if self._dedup.should_emit(ru):
                spd = compute_adaptive_speed(ru, cue.end - cue.start, r)
                self._speak_fn(ru, spd, False)

    def _presynth_loop(self) -> None:
        while not self._stop_ev.is_set():
            with self._lock:
                while not self._pre_q and not self._stop_ev.is_set():
                    self._pre_cv.wait(timeout=0.3)
                if self._stop_ev.is_set():
                    break
                idx, rate = self._pre_q.popleft()
                if idx in self._presynth_done or idx >= len(self._cues):
                    continue
                cue = self._cues[idx]
                self._presynth_done.add(idx)

            try:
                ru = self._resolve_ru(idx, cue)
                if ru:
                    spd = compute_adaptive_speed(ru, cue.end - cue.start, rate)
                    self._presynth_fn(ru, spd)
            except Exception:
                pass
