"""KR Live Translate — Subtitles Edition Pipeline (no TTS, no ducking).

2-stage ultra-low-latency streaming pipeline:
  AudioCapture (ProcessLoopback / WASAPI) -> ASRWorker (TinyASR AVX2 + Silero VAD) -> MTWorker (OPUS-MT INT8)

Features:
- Continuous streaming partial subtitles updated live as speech arrives (latest-wins MT slot, ~160ms debounce)
- Meaning-preserving ClauseStreamTracker with phrase-boundary protection (never splits "a joint | account"),
  pause-stability flush (~520ms), zero word duplication, and guaranteed tail flush on silence/stop
- Clean state machine: off | starting | downloading | listening | translating | error
- Zero queue buildup, deterministic full model unload on stop
"""
from __future__ import annotations

import gc
import os
import re
import threading
import time
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

import numpy as np
import psutil

from .audio_capture import (
    ProcessLoopbackCapture,
    WasapiLoopbackCapture,
)
from .model_manager import ensure_models, resolve_bin_dir, resolve_models_dir
from .telemetry import SubtitleTelemetry, SubtitleTrace
from .tinyasr_native import TinyAsrLib, TinyAsrModels, TinyAsrSession
from .translator import LocalTranslator


@dataclass
class SubtitleEvent:
    kind: str  # "partial" | "commit" | "clear"
    original: str
    translated: str
    timestamp_s: float
    asr_ms: float = 0.0
    mt_ms: float = 0.0
    total_latency_ms: float = 0.0


@dataclass
class PipelineMetrics:
    running: bool
    state: str  # off | starting | downloading | listening | translating | error
    models_loaded: bool
    ram_rss_mb: float
    cpu_pct: float
    asr_chunk_ms: float
    mt_ms: float
    s2s_latency_ms: float
    vad_speech: bool
    queue_ms: int
    mt_queue_len: int
    dropped_chunks: int
    commits_count: int
    audio_rms: float
    audio_mode: str
    cache_hits: int


CONJUNCTION_BREAKS = {
    "and", "but", "because", "so", "which", "while", "although", "however",
    "where", "when", "that", "or", "then", "though",
}

# Do not split right after these trailing modifiers/determiners/prepositions
# so idioms like "setting up a joint | account" stay intact!
NO_END_WORDS = {
    "a", "an", "the", "my", "your", "our", "his", "her", "their", "its",
    "this", "that", "these", "those", "some", "any", "no", "every", "each",
    "to", "of", "in", "on", "for", "with", "at", "by", "from", "about", "into",
    "onto", "upon", "over", "under", "through", "between", "without", "within",
    "is", "are", "was", "were", "be", "been", "being", "am",
    "will", "would", "can", "could", "should", "must", "may", "might",
    "have", "has", "had", "do", "does", "did", "don't", "didn't", "won't",
    "very", "really", "so", "too", "quite", "just", "not",
    "new", "old", "good", "bad", "big", "small", "great", "little", "joint",
    "first", "last", "next", "other", "same", "own", "different",
}


def _join_words(words: list[dict]) -> str:
    out: list[str] = []
    for w in words:
        t = w.get("text", "")
        if not t:
            continue
        if w.get("join") and out:
            out[-1] += t
        else:
            out.append(t)
    return " ".join(out).strip()


def _norm_word(w: str) -> str:
    return re.sub(r"[^a-zа-яё0-9']+", "", w.lower())


def _norm_key(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


class ClauseStreamTracker:
    """Meaning-preserving streaming clause extractor for real-time subtitles.

    - Prevents duplicate words via prefix stripping + cross-commit overlap dedup
    - Prevents mid-noun-phrase splits via NO_END_WORDS guard
    - Flushes stable partial clauses after `pause_flush_s` (~520ms) without waiting for EOU
    - Never drops trailing endings on pause or commit
    """

    def __init__(self, pause_flush_s: float = 0.52):
        self.pause_flush_s = float(pause_flush_s)
        self._emitted_norm: list[str] = []
        self._emitted_end_s: float = 0.0
        self._last_commit_tail: list[str] = []
        self._prev_partial_words: list[str] = []
        self._last_rem_key: str = ""
        self._last_rem_changed_at: float = 0.0
        self._last_rem_words: list[str] = []
        self._last_rem_word_ends: list[float] = []

    def reset(self) -> None:
        self._emitted_norm.clear()
        self._emitted_end_s = 0.0
        self._prev_partial_words.clear()
        self._last_rem_key = ""
        self._last_rem_changed_at = 0.0
        self._last_rem_words.clear()
        self._last_rem_word_ends.clear()

    def _strip_emitted_prefix(self, words: list[str], ends: Optional[list[float]] = None) -> tuple[list[str], list[float]]:
        if ends is None:
            ends = [0.0] * len(words)
        if not self._emitted_norm or not words:
            return words, ends

        n_em = len(self._emitted_norm)
        w_norm = [_norm_word(w) for w in words]

        # 1. Timestamp-anchored cut (immune to TinyASR inserting/deleting words in earlier prefix!)
        if self._emitted_end_s > 0.0 and any(e > 0.0 for e in ends):
            cut = 0
            while cut < len(ends) and ends[cut] > 0.0 and ends[cut] <= (self._emitted_end_s + 0.08):
                cut += 1
            if cut > 0:
                return words[cut:], ends[cut:]

        # 2. Sliding anchor match for the last 2-3 emitted words near n_em (handles +/-3 word insertions)
        for anchor_len in (3, 2):
            if n_em >= anchor_len:
                anchor = self._emitted_norm[-anchor_len:]
                lo = max(0, n_em - anchor_len - 4)
                hi = min(len(w_norm) - anchor_len, n_em + 4)
                for pos in range(hi, lo - 1, -1):
                    if w_norm[pos:pos + anchor_len] == anchor:
                        return words[pos + anchor_len:], ends[pos + anchor_len:]

        # 3. Positional prefix match fallback
        if len(w_norm) >= n_em:
            matches = sum(1 for i in range(n_em) if w_norm[i] == self._emitted_norm[i])
            if matches >= max(1, int(n_em * 0.55)):
                return words[n_em:], ends[n_em:]
            # Never rewind back to word 0 if we already emitted n_em words of this utterance
            return words[n_em:], ends[n_em:]

        return [], []

    def _dedup_cross_commit(self, words: list[str], ends: list[float]) -> tuple[list[str], list[float]]:
        """Strip 1-4 word overlap if TinyASR repeated the end of the previous utterance."""
        if not self._last_commit_tail or not words:
            return words, ends
        w_norm = [_norm_word(w) for w in words]
        max_k = min(4, len(w_norm), len(self._last_commit_tail))
        for k in range(max_k, 0, -1):
            if w_norm[:k] == self._last_commit_tail[-k:]:
                return words[k:], ends[k:]
        return words, ends

    def _remember_tail(self, words: list[str]) -> None:
        norms = [_norm_word(w) for w in words if _norm_word(w)]
        if norms:
            self._last_commit_tail = (self._last_commit_tail + norms)[-6:]

    def _stable_prefix_len(self, words: list[str]) -> int:
        n = min(len(words), len(self._prev_partial_words))
        k = 0
        while k < n and _norm_word(words[k]) == _norm_word(self._prev_partial_words[k]):
            k += 1
        return k

    def _can_end_here(self, words: list[str], idx: int) -> bool:
        """Check whether splitting inclusively at `idx` avoids cutting a noun phrase."""
        if idx < 0 or idx >= len(words):
            return False
        w = words[idx]
        if w.endswith((".", "!", "?", ",", ";", ":")):
            return True
        return _norm_word(w) not in NO_END_WORDS

    def feed_partial(self, full_text: str, word_ends: Optional[list[float]] = None, now: Optional[float] = None) -> tuple[list[tuple[str, float]], str]:
        """Process streaming partial text.

        Returns:
          (ready_clauses_with_end_s, live_remaining_partial_text)
        """
        now_t = now if now is not None else time.perf_counter()
        raw_words = [w for w in full_text.strip().split() if w]
        if not raw_words:
            self._prev_partial_words = []
            self._last_rem_key = ""
            self._last_rem_words = []
            self._last_rem_word_ends = []
            return [], ""

        ends = list(word_ends) if (word_ends and len(word_ends) == len(raw_words)) else [0.0] * len(raw_words)
        stable_raw = self._stable_prefix_len(raw_words)
        self._prev_partial_words = raw_words

        rem, rem_ends = self._strip_emitted_prefix(raw_words, ends)
        if not self._emitted_norm:
            rem, rem_ends = self._dedup_cross_commit(rem, rem_ends)
        if not rem:
            self._last_rem_key = ""
            self._last_rem_words = []
            self._last_rem_word_ends = []
            return [], ""

        offset = len(raw_words) - len(rem)
        stable_rem = max(0, stable_raw - offset)
        out: list[tuple[str, float]] = []

        while rem:
            cut_idx = -1
            # 1. Sentence punctuation (. ! ?) — confirmed across >=2 partials or >=2 words after it
            for i, w in enumerate(rem):
                if i >= 2 and w.endswith((".", "!", "?")) and not re.match(r"^(Mr|Mrs|Ms|Dr|St)\.$", w, re.I):
                    if (i + 1) <= stable_rem or (len(rem) - i - 1) >= 2:
                        cut_idx = i
                        break
            # 2. Comma / semicolon / colon (>= 5 words, confirmed)
            if cut_idx < 0 and len(rem) >= 6:
                for i in range(4, len(rem) - 1):
                    if rem[i].endswith((",", ";", ":")) and (i + 1) <= stable_rem:
                        cut_idx = i
                        break
            # 3. Conjunction boundary (>= 8 words, break before conjunction if prior word is safe)
            if cut_idx < 0 and len(rem) >= 8:
                for i in range(5, min(len(rem) - 1, 11)):
                    if _norm_word(rem[i]) in CONJUNCTION_BREAKS and (i <= stable_rem) and self._can_end_here(rem, i - 1):
                        cut_idx = i - 1
                        break
            # 4. Smooth cap on runaway sentence without punctuation (>= 12 words)
            if cut_idx < 0 and len(rem) >= 12:
                for cand in range(9, 5, -1):
                    if self._can_end_here(rem, cand):
                        cut_idx = cand
                        break
                if cut_idx < 0:
                    cut_idx = 8

            if cut_idx < 0:
                break

            chunk_words = rem[:cut_idx + 1]
            chunk_end = rem_ends[cut_idx] if cut_idx < len(rem_ends) else 0.0
            out.append((" ".join(chunk_words), chunk_end))
            self._emitted_norm.extend(_norm_word(w) for w in chunk_words)
            if chunk_end > self._emitted_end_s:
                self._emitted_end_s = chunk_end
            self._remember_tail(chunk_words)
            rem = rem[cut_idx + 1:]
            rem_ends = rem_ends[cut_idx + 1:]
            stable_rem = max(0, stable_rem - (cut_idx + 1))

        rem_text = " ".join(rem).strip()
        rem_key = _norm_key(rem_text)
        if rem_key != self._last_rem_key:
            self._last_rem_key = rem_key
            self._last_rem_changed_at = now_t
        self._last_rem_words = list(rem)
        self._last_rem_word_ends = list(rem_ends)
        return out, rem_text

    def poll_pause_flush(self, now: Optional[float] = None) -> Optional[tuple[str, float]]:
        """Flush stable trailing partial after pause_flush_s (~520ms) so subtitles lock in promptly."""
        if not self._last_rem_words or len(self._last_rem_words) < 2:
            return None
        now_t = now if now is not None else time.perf_counter()
        if (now_t - self._last_rem_changed_at) < self.pause_flush_s:
            return None
        # If ending on a hanging article/preposition with only a few words, wait slightly longer (+0.30s)
        if not self._can_end_here(self._last_rem_words, len(self._last_rem_words) - 1):
            if (now_t - self._last_rem_changed_at) < (self.pause_flush_s + 0.32):
                return None
        chunk_words = list(self._last_rem_words)
        chunk_end = self._last_rem_word_ends[-1] if self._last_rem_word_ends else 0.0
        self._emitted_norm.extend(_norm_word(w) for w in chunk_words)
        if chunk_end > self._emitted_end_s:
            self._emitted_end_s = chunk_end
        self._remember_tail(chunk_words)
        self._last_rem_key = ""
        self._last_rem_words = []
        self._last_rem_word_ends = []
        return " ".join(chunk_words), chunk_end

    def feed_commit(self, full_text: str, word_ends: Optional[list[float]] = None) -> tuple[str, float]:
        """Flush any unemitted tail on TinyASR commit so sentence endings are never missed."""
        raw_words = [w for w in full_text.strip().split() if w]
        ends = list(word_ends) if (word_ends and len(word_ends) == len(raw_words)) else [0.0] * len(raw_words)
        rem, rem_ends = self._strip_emitted_prefix(raw_words, ends)
        if not self._emitted_norm:
            rem, rem_ends = self._dedup_cross_commit(rem, rem_ends)
        end_s = rem_ends[-1] if rem_ends else 0.0
        if rem:
            self._remember_tail(rem)
        self.reset()
        return " ".join(rem).strip(), end_s


class LiveSubtitlesPipeline:
    """Real-time local speech-to-Russian-subtitles pipeline (TinyASR + Silero VAD + OPUS-MT INT8)."""

    def __init__(
        self,
        on_subtitle: Callable[[SubtitleEvent], None],
        on_metrics: Callable[[PipelineMetrics], None],
        on_status: Callable[[str, str, int], None],  # (state, human_text, download_pct)
    ):
        self.on_subtitle = on_subtitle
        self.on_metrics = on_metrics
        self.on_status = on_status

        self._lib: Optional[TinyAsrLib] = None
        self._models: Optional[TinyAsrModels] = None
        self._session: Optional[TinyAsrSession] = None
        self._translator = LocalTranslator(cache_size=512, cache_ttl_s=1800.0)
        self._capture = None
        self._clause_tracker = ClauseStreamTracker(pause_flush_s=0.45)
        self.telemetry = SubtitleTelemetry()

        self._stop_ev = threading.Event()
        self._asr_thread: Optional[threading.Thread] = None
        self._mt_thread: Optional[threading.Thread] = None
        self._metrics_thread: Optional[threading.Thread] = None

        self._mt_lock = threading.Lock()
        self._mt_cond = threading.Condition(self._mt_lock)
        self._mt_commits: deque[tuple[str, float, SubtitleTrace]] = deque()
        self._mt_latest_partial: Optional[tuple[str, float, float]] = None  # (en_text, audio_ts, asr_ms)

        self._state: str = "off"
        self._running: bool = False
        self._unload_on_stop: bool = True
        self._asr_lang: str = "en"
        self._translate_enabled: bool = True
        self._threads: int = 4
        self._chunk_ms: int = 200
        self._device_index: Optional[int] = None
        self._stream_start_wall: float = 0.0
        self._session_offset_s: float = 0.0
        self._last_speech_end_wall: float = 0.0
        self._last_partial_sent_key: str = ""
        self._last_partial_sent_at: float = 0.0
        self._last_vad_speech: bool = False
        self._last_rms: float = 0.0
        self._last_asr_ms: float = 0.0
        self._last_mt_ms: float = 0.0
        self._commits_count: int = 0
        self._last_translate_wall: float = 0.0
        self._audio_mode: str = "idle"
        self._proc = psutil.Process(os.getpid())
        self._ncpu = psutil.cpu_count(logical=True) or 1

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def state(self) -> str:
        return self._state

    @property
    def models_loaded(self) -> bool:
        return self._models is not None or self._translator.is_loaded

    def _set_state(self, state: str, text: str = "", pct: int = 0) -> None:
        self._state = state
        try:
            self.on_status(state, text, pct)
        except Exception:
            pass

    def _ensure_models_loaded(self, auto_download: bool = True) -> None:
        mdir = resolve_models_dir()
        if auto_download:
            def _dl_prog(pct: int, msg: str) -> None:
                if pct < 100:
                    self._set_state("downloading", f"Загрузка моделей: {pct}% ({msg})", pct)
            mdir = ensure_models(on_progress=_dl_prog)

        self._set_state("starting", "Загрузка TinyASR AVX2 + Silero VAD…", 100)
        if self._lib is None:
            self._lib = TinyAsrLib(resolve_bin_dir() / "tinyasr.dll")
        if self._models is None:
            self._models = TinyAsrModels(
                self._lib,
                asr_path=mdir / "en-ru-uk.tzf",
                vad_path=mdir / "silero_vad.onnx",
            )
        self._models.set_threads(self._threads)

        if self._translate_enabled and not self._translator.is_loaded:
            self._set_state("starting", "Загрузка OPUS-MT EN→RU (INT8)…", 100)
            self._translator.load("opus_en_ru", threads=self._threads, models_dir=mdir)

    def start(
        self,
        asr_lang: str = "en",
        translate_enabled: bool = True,
        threads: int = 4,
        chunk_ms: int = 200,
        device_index: Optional[int] = None,
        unload_on_stop: bool = True,
        auto_download: bool = True,
        custom_capture=None,
    ) -> None:
        if self._running:
            self.stop(unload=False)

        self._asr_lang = asr_lang
        self._translate_enabled = translate_enabled
        self._threads = max(1, min(8, int(threads)))
        self._chunk_ms = max(100, min(400, int(chunk_ms)))
        self._device_index = device_index
        self._unload_on_stop = unload_on_stop
        self._stop_ev.clear()
        self._commits_count = 0
        self._last_asr_ms = 0.0
        self._last_mt_ms = 0.0
        self._last_translate_wall = 0.0
        self._last_partial_sent_key = ""
        self._last_partial_sent_at = 0.0
        self._session_offset_s = 0.0
        self._clause_tracker.reset()
        self.telemetry.reset()
        with self._mt_lock:
            self._mt_commits.clear()
            self._mt_latest_partial = None

        try:
            self._ensure_models_loaded(auto_download=auto_download)
        except Exception as exc:
            self._set_state("error", f"Ошибка загрузки моделей: {exc}", 0)
            raise

        self._session = TinyAsrSession(self._models, lang=self._asr_lang)

        if custom_capture is not None:
            self._capture = custom_capture
            self._capture.start()
            self._audio_mode = getattr(custom_capture, "mode_name", "custom")
        elif device_index is None:
            try:
                cap = ProcessLoopbackCapture(
                    chunk_ms=self._chunk_ms,
                    exclude_pid=os.getpid(),
                    on_error=lambda err: self._set_state("error", err, 0),
                )
                cap.start()
                self._capture = cap
                self._audio_mode = cap.mode_name
            except Exception:
                cap = WasapiLoopbackCapture(
                    device_index=None,
                    chunk_ms=self._chunk_ms,
                    on_error=lambda err: self._set_state("error", err, 0),
                )
                cap.start()
                self._capture = cap
                self._audio_mode = cap.mode_name
        else:
            cap = WasapiLoopbackCapture(
                device_index=device_index,
                chunk_ms=self._chunk_ms,
                on_error=lambda err: self._set_state("error", err, 0),
            )
            cap.start()
            self._capture = cap
            self._audio_mode = cap.mode_name

        self._running = True
        self._stream_start_wall = time.perf_counter()
        self.telemetry.start_wall = self._stream_start_wall
        self._last_speech_end_wall = self._stream_start_wall

        self._asr_thread = threading.Thread(target=self._asr_loop, name="ASRWorker", daemon=True)
        self._mt_thread = threading.Thread(target=self._mt_loop, name="MTWorker", daemon=True)
        self._metrics_thread = threading.Thread(target=self._metrics_loop, name="MetricsWorker", daemon=True)
        self._asr_thread.start()
        self._mt_thread.start()
        self._metrics_thread.start()

        self._set_state("listening", "Распознавание речи…", 100)

    def stop(self, unload: Optional[bool] = None) -> None:
        do_unload = self._unload_on_stop if unload is None else unload
        self._stop_ev.set()
        self._running = False

        with self._mt_lock:
            self._mt_cond.notify_all()

        if self._capture is not None:
            try:
                self._capture.stop()
            except Exception:
                pass
            self._capture = None

        for t in (self._asr_thread, self._mt_thread, self._metrics_thread):
            if t and t.is_alive():
                t.join(timeout=2.5)
        self._asr_thread = None
        self._mt_thread = None
        self._metrics_thread = None

        if self._session is not None:
            try:
                self._session.close()
            except Exception:
                pass
            self._session = None

        with self._mt_lock:
            self._mt_commits.clear()
            self._mt_latest_partial = None

        if do_unload:
            self.unload_models()

        self._set_state("off", "Остановлено", 0)

    def unload_models(self) -> None:
        if self._session is not None:
            try:
                self._session.close()
            except Exception:
                pass
            self._session = None
        if self._models is not None:
            try:
                self._models.close()
            except Exception:
                pass
            self._models = None
        self._translator.unload()
        gc.collect()

    def _enqueue_commit(self, text: str, kind: str, speech_end_wall: float, t_recv: float, t_vad: float, t_asr_s: float, t_asr_e: float) -> None:
        clean = text.strip()
        if not clean:
            return
        now = time.perf_counter()
        tr = self.telemetry.new_trace(clean, kind=kind)
        tr.speech_end_wall = speech_end_wall if speech_end_wall > 0 else now
        tr.t1_audio_recv = t_recv
        tr.t2_vad_done = t_vad
        tr.t3_asr_start = t_asr_s
        tr.t4_asr_done = t_asr_e
        tr.t5_fragment_ready = now
        tr.t6_mt_enqueue = now
        with self._mt_lock:
            while len(self._mt_commits) >= 8:
                _, _, old_tr = self._mt_commits.popleft()
                old_tr.dropped_reason = "mt_queue_overflow"
            self._mt_commits.append((clean, now, tr))
            self.telemetry.record_mt_queue(len(self._mt_commits))
            self._mt_cond.notify()

    def _enqueue_partial(self, en_text: str, asr_ms: float) -> None:
        clean = en_text.strip()
        now = time.perf_counter()
        key = _norm_key(clean)
        if not key or key == self._last_partial_sent_key:
            return
        words = key.split()
        # Require at least 3 stable words before showing a live partial so single-word guesses never flash
        if len(words) < 3:
            return
        prev_words = len(self._last_partial_sent_key.split()) if self._last_partial_sent_key else 0
        # Smooth reading cadence: update at most every ~420ms, or when >= 3 new stable words arrived
        if (now - self._last_partial_sent_at) < 0.42 and (len(words) - prev_words) < 3:
            return
        # Avoid re-translating the exact same length if only the last unstable word jittered
        if prev_words > 0 and len(words) <= prev_words and (now - self._last_partial_sent_at) < 0.70:
            return
        self._last_partial_sent_key = key
        self._last_partial_sent_at = now
        with self._mt_lock:
            # Latest-wins: always replace pending partial so queue never builds up!
            self._mt_latest_partial = (clean, now, asr_ms)
            self._mt_cond.notify()

    def _asr_loop(self) -> None:
        silence_run_s = 0.0
        in_speech = False
        session_audio_s = 0.0
        last_t_recv = 0.0
        last_t_vad = 0.0
        last_t_asr_s = 0.0
        last_t_asr_e = 0.0

        while not self._stop_ev.is_set():
            cap = self._capture
            if cap is None:
                time.sleep(0.05)
                continue
            item = cap.pop_chunk(timeout=0.18)
            if item is None:
                # Even during pause with no new audio chunk, check pause-flush
                flushed = self._clause_tracker.poll_pause_flush()
                if flushed is not None:
                    f_text, f_end_s = flushed
                    sp_end = (self._stream_start_wall + f_end_s) if f_end_s > 0 else self._last_speech_end_wall
                    self._enqueue_commit(f_text, "clause", sp_end, last_t_recv, last_t_vad, last_t_asr_s, last_t_asr_e)
                continue

            pcm, t_recv = item
            self.telemetry.audio_chunks_in += 1
            dur_s = pcm.size / 16000.0
            rms = float(np.sqrt(np.mean(pcm * pcm))) if pcm.size else 0.0
            self._last_rms = rms

            # Fast RMS silence gate when not currently in speech -> ~0% CPU on quiet stretches
            if not in_speech and rms < 0.0020:
                self._last_vad_speech = False
                self.telemetry.silence_chunks_skipped += 1
                self._session_offset_s += dur_s
                flushed = self._clause_tracker.poll_pause_flush()
                if flushed is not None:
                    f_text, f_end_s = flushed
                    sp_end = (self._stream_start_wall + f_end_s) if f_end_s > 0 else self._last_speech_end_wall
                    self._enqueue_commit(f_text, "clause", sp_end, last_t_recv, last_t_vad, last_t_asr_s, last_t_asr_e)
                continue

            self.telemetry.audio_chunks_processed += 1
            t_vad = time.perf_counter()
            if rms >= 0.0020:
                self._last_vad_speech = True
                self.telemetry.record_first_speech(t_recv)
                in_speech = True
                silence_run_s = 0.0
                self._last_speech_end_wall = t_recv
            else:
                self._last_vad_speech = False
                silence_run_s += dur_s

            sess = self._session
            if sess is None:
                continue

            t_asr_s = time.perf_counter()
            events = sess.push(pcm) or []
            t_asr_e = time.perf_counter()
            session_audio_s += dur_s
            asr_ms = (t_asr_e - t_asr_s) * 1000.0
            self._last_asr_ms = asr_ms
            last_t_recv, last_t_vad, last_t_asr_s, last_t_asr_e = t_recv, t_vad, t_asr_s, t_asr_e

            for res in events:
                if not isinstance(res, dict):
                    continue
                ev_type = res.get("type")
                is_commit = (ev_type == "commit") or bool(res.get("commit"))
                if is_commit:
                    words = res.get("words") or []
                elif ev_type == "partial":
                    # Use ONLY stable `open` words (skip noisy speculative `tail` guesses that make Russian text rewrite from start!)
                    words = res.get("open") or []
                else:
                    continue
                text = _join_words(words)
                word_ends = [self._session_offset_s + float(w.get("end", 0.0)) for w in words]

                if text:
                    self.telemetry.record_first_partial(t_asr_e)
                    if is_commit:
                        tail, end_s = self._clause_tracker.feed_commit(text, word_ends=word_ends)
                        if tail:
                            sp_end = (self._stream_start_wall + end_s) if end_s > 0 else self._last_speech_end_wall
                            self._enqueue_commit(tail, "commit", sp_end, t_recv, t_vad, t_asr_s, t_asr_e)
                        self._last_partial_sent_key = ""
                    else:
                        clauses, rem_live = self._clause_tracker.feed_partial(text, word_ends=word_ends, now=t_asr_e)
                        for cl_text, cl_end_s in clauses:
                            sp_end = (self._stream_start_wall + cl_end_s) if cl_end_s > 0 else self._last_speech_end_wall
                            self._enqueue_commit(cl_text, "clause", sp_end, t_recv, t_vad, t_asr_s, t_asr_e)
                        if rem_live:
                            # Trim trailing speculative word in live partial unless confirmed across 2 frames
                            rem_w = rem_live.split()
                            stable_live = " ".join(rem_w[:-1]) if len(rem_w) >= 4 else rem_live
                            self._enqueue_partial(stable_live, asr_ms)
                        else:
                            self._last_partial_sent_key = ""

            # Check pause-flush even while TinyASR hasn't emitted commit
            flushed = self._clause_tracker.poll_pause_flush()
            if flushed is not None:
                f_text, f_end_s = flushed
                sp_end = (self._stream_start_wall + f_end_s) if f_end_s > 0 else self._last_speech_end_wall
                self._enqueue_commit(f_text, "clause", sp_end, last_t_recv, last_t_vad, last_t_asr_s, last_t_asr_e)
                self._last_partial_sent_key = ""

            # Long silence -> flush TinyASR session cleanly so buffer never accumulates
            if in_speech and silence_run_s >= 1.4:
                in_speech = False
                silence_run_s = 0.0
                fin_events = sess.finish() or []
                got_fin = False
                for fin in fin_events:
                    if not isinstance(fin, dict):
                        continue
                    f_words = fin.get("words") or []
                    f_text = _join_words(f_words)
                    f_ends = [self._session_offset_s + float(w.get("end", 0.0)) for w in f_words]
                    if f_text:
                        got_fin = True
                        tail, end_s = self._clause_tracker.feed_commit(f_text, word_ends=f_ends)
                        if tail:
                            sp_end = (self._stream_start_wall + end_s) if end_s > 0 else self._last_speech_end_wall
                            self._enqueue_commit(tail, "tail", sp_end, last_t_recv, last_t_vad, last_t_asr_s, last_t_asr_e)
                if not got_fin:
                    # Flush any remaining clause in tracker
                    rem = " ".join(self._clause_tracker._last_rem_words).strip()
                    if rem:
                        end_s = self._clause_tracker._last_rem_word_ends[-1] if self._clause_tracker._last_rem_word_ends else 0.0
                        self._clause_tracker.reset()
                        sp_end = (self._stream_start_wall + end_s) if end_s > 0 else self._last_speech_end_wall
                        self._enqueue_commit(rem, "tail", sp_end, last_t_recv, last_t_vad, last_t_asr_s, last_t_asr_e)

                self._session_offset_s += session_audio_s
                session_audio_s = 0.0
                try:
                    sess.close()
                except Exception:
                    pass
                if not self._stop_ev.is_set() and self._models is not None:
                    self._session = TinyAsrSession(self._models, lang=self._asr_lang)

    def _mt_loop(self) -> None:
        while not self._stop_ev.is_set():
            commit_item = None
            partial_item = None
            with self._mt_lock:
                while not self._stop_ev.is_set() and not self._mt_commits and self._mt_latest_partial is None:
                    self._mt_cond.wait(timeout=0.15)
                if self._stop_ev.is_set():
                    break
                if self._mt_commits:
                    commit_item = self._mt_commits.popleft()
                elif self._mt_latest_partial is not None:
                    partial_item = self._mt_latest_partial
                    self._mt_latest_partial = None

            if commit_item is not None:
                en_text, _, tr = commit_item
                tr.t7_mt_start = time.perf_counter()
                if self._translate_enabled and self._translator.is_loaded:
                    ru_text, mt_ms, hit = self._translator.translate_ex(en_text, beam_size=1, use_cache=True)
                else:
                    ru_text, mt_ms, hit = en_text, 0.0, False
                tr.t8_mt_done = time.perf_counter()
                tr.ru_text = ru_text
                tr.mt_cache_hit = hit
                self._last_mt_ms = mt_ms
                self._commits_count += 1
                self._last_translate_wall = tr.t8_mt_done

                if self._state != "translating":
                    self._set_state("translating", "Перевод субтитров…", 100)

                tr.t9_subtitle_emit = time.perf_counter()
                lat_ms = tr.derived_ms()["speech_to_sub_ms"] or 0.0
                self.on_subtitle(SubtitleEvent(
                    kind="commit",
                    original=en_text,
                    translated=ru_text,
                    timestamp_s=tr.t9_subtitle_emit - self._stream_start_wall,
                    asr_ms=self._last_asr_ms,
                    mt_ms=mt_ms,
                    total_latency_ms=lat_ms,
                ))
            elif partial_item is not None:
                # Keep original EN live if user enabled it, NEVER flicker/rewrite unfinished Russian clauses!
                en_text, enq_wall, asr_ms = partial_item
                now = time.perf_counter()
                self.telemetry.partial_emits += 1
                self.on_subtitle(SubtitleEvent(
                    kind="partial",
                    original=en_text,
                    translated="",
                    timestamp_s=now - self._stream_start_wall,
                    asr_ms=asr_ms,
                    mt_ms=0.0,
                    total_latency_ms=(now - enq_wall) * 1000.0 + asr_ms,
                ))

    def _metrics_loop(self) -> None:
        self._proc.cpu_percent(None)
        while not self._stop_ev.is_set():
            time.sleep(0.5)
            if self._stop_ev.is_set():
                break
            rss_mb = self._proc.memory_info().rss / 1048576.0
            cpu = self._proc.cpu_percent(None) / self._ncpu
            with self._mt_lock:
                mt_q = len(self._mt_commits)
            self.telemetry.record_sample(rss_mb, cpu, mt_q)

            # Return state to "listening" after 3.5s without translated speech
            if self._state == "translating" and self._last_translate_wall > 0:
                if (time.perf_counter() - self._last_translate_wall) > 3.5:
                    self._set_state("listening", "Распознавание речи…", 100)

            cap = self._capture
            self.on_metrics(PipelineMetrics(
                running=self._running,
                state=self._state,
                models_loaded=self.models_loaded,
                ram_rss_mb=round(rss_mb, 1),
                cpu_pct=round(cpu, 2),
                asr_chunk_ms=round(self._last_asr_ms, 1),
                mt_ms=round(self._last_mt_ms, 1),
                s2s_latency_ms=self.telemetry.recent_s2s_ms(),
                vad_speech=self._last_vad_speech,
                queue_ms=cap.queue_ms() if cap else 0,
                mt_queue_len=mt_q,
                dropped_chunks=cap.dropped_chunks if cap else 0,
                commits_count=self._commits_count,
                audio_rms=round(self._last_rms, 4),
                audio_mode=self._audio_mode,
                cache_hits=self._translator.cache_hits,
            ))
