"""Subtitle pipeline telemetry (Subtitles Edition — no TTS stages)."""
from __future__ import annotations

import statistics
import threading
import time
from collections import deque
from dataclasses import dataclass
from typing import Optional


@dataclass
class SubtitleTrace:
    seq: int
    en_text: str = ""
    ru_text: str = ""
    kind: str = "clause"  # "clause" | "commit" | "tail"
    mt_cache_hit: bool = False
    dropped_reason: str = ""

    speech_end_wall: float = 0.0
    t1_audio_recv: float = 0.0
    t2_vad_done: float = 0.0
    t3_asr_start: float = 0.0
    t4_asr_done: float = 0.0
    t5_fragment_ready: float = 0.0
    t6_mt_enqueue: float = 0.0
    t7_mt_start: float = 0.0
    t8_mt_done: float = 0.0
    t9_subtitle_emit: float = 0.0

    def derived_ms(self) -> dict[str, Optional[float]]:
        def diff(a: float, b: float) -> Optional[float]:
            if a <= 0.0 or b <= 0.0:
                return None
            return round(max(0.0, (b - a) * 1000.0), 1)

        return {
            "vad_ms": diff(self.t1_audio_recv, self.t2_vad_done),
            "asr_compute_ms": diff(self.t3_asr_start, self.t4_asr_done),
            "asr_wait_ms": diff(self.speech_end_wall, self.t5_fragment_ready),
            "mt_queue_wait_ms": diff(self.t6_mt_enqueue, self.t7_mt_start),
            "mt_compute_ms": diff(self.t7_mt_start, self.t8_mt_done),
            "speech_to_sub_ms": diff(self.speech_end_wall, self.t9_subtitle_emit),
            "recv_to_sub_ms": diff(self.t1_audio_recv, self.t9_subtitle_emit),
        }


def _stats(vals: list[float]) -> dict[str, float]:
    clean = sorted(v for v in vals if v is not None)
    if not clean:
        return {"n": 0, "avg": 0.0, "med": 0.0, "p95": 0.0, "max": 0.0}
    n = len(clean)
    p95_idx = min(n - 1, int(round(0.95 * (n - 1))))
    return {
        "n": n,
        "avg": round(statistics.mean(clean), 1),
        "med": round(statistics.median(clean), 1),
        "p95": round(clean[p95_idx], 1),
        "max": round(clean[-1], 1),
    }


class SubtitleTelemetry:
    """Thread-safe ring-buffer telemetry for real-time subtitle benchmarks."""

    def __init__(self, max_traces: int = 2000):
        self._lock = threading.Lock()
        self._traces: deque[SubtitleTrace] = deque(maxlen=max_traces)
        self._timeline: deque[dict] = deque(maxlen=4000)
        self._seq: int = 0
        self.start_wall: float = time.perf_counter()
        self.first_speech_wall: float = 0.0
        self.first_partial_wall: float = 0.0
        self.audio_chunks_in: int = 0
        self.audio_chunks_processed: int = 0
        self.silence_chunks_skipped: int = 0
        self.partial_emits: int = 0
        self.max_mt_queue: int = 0

    def reset(self) -> None:
        with self._lock:
            self._traces.clear()
            self._timeline.clear()
            self._seq = 0
            self.start_wall = time.perf_counter()
            self.first_speech_wall = 0.0
            self.first_partial_wall = 0.0
            self.audio_chunks_in = 0
            self.audio_chunks_processed = 0
            self.silence_chunks_skipped = 0
            self.partial_emits = 0
            self.max_mt_queue = 0

    def new_trace(self, en_text: str, kind: str = "clause") -> SubtitleTrace:
        with self._lock:
            self._seq += 1
            tr = SubtitleTrace(seq=self._seq, en_text=en_text, kind=kind)
            self._traces.append(tr)
            return tr

    def record_first_speech(self, ts: float) -> None:
        if self.first_speech_wall <= 0.0:
            self.first_speech_wall = ts

    def record_first_partial(self, ts: float) -> None:
        if self.first_partial_wall <= 0.0:
            self.first_partial_wall = ts

    def record_mt_queue(self, q_len: int) -> None:
        if q_len > self.max_mt_queue:
            self.max_mt_queue = q_len

    def record_sample(self, ram_mb: float, cpu_pct: float, mt_q: int) -> None:
        now = time.perf_counter()
        with self._lock:
            recent = [
                tr.derived_ms()["speech_to_sub_ms"]
                for tr in list(self._traces)[-6:]
                if tr.t9_subtitle_emit > 0
            ]
            s2s = round(statistics.mean([x for x in recent if x is not None]), 1) if any(x is not None for x in recent) else None
            self._timeline.append({
                "t_s": round(now - self.start_wall, 1),
                "ram_mb": round(ram_mb, 1),
                "cpu_pct": round(cpu_pct, 2),
                "s2s_ms": s2s,
                "mt_q": mt_q,
            })

    def recent_s2s_ms(self) -> float:
        with self._lock:
            vals = [
                tr.derived_ms()["speech_to_sub_ms"]
                for tr in list(self._traces)[-6:]
                if tr.t9_subtitle_emit > 0
            ]
            clean = [x for x in vals if x is not None]
            return round(statistics.mean(clean), 1) if clean else 0.0

    def summarize(self) -> dict:
        with self._lock:
            traces = list(self._traces)
            timeline = list(self._timeline)

        emitted = [t for t in traces if t.t9_subtitle_emit > 0 and not t.dropped_reason]
        dropped = [t for t in traces if t.dropped_reason]

        def collect(key: str, subset: list[SubtitleTrace]) -> list[float]:
            out = []
            for t in subset:
                v = t.derived_ms().get(key)
                if v is not None:
                    out.append(v)
            return out

        first_partial_ms = None
        if self.first_speech_wall > 0 and self.first_partial_wall > 0:
            first_partial_ms = round(max(0.0, (self.first_partial_wall - self.first_speech_wall) * 1000.0), 1)

        return {
            "total_fragments": len(traces),
            "emitted_count": len(emitted),
            "dropped_count": len(dropped),
            "partial_emits": self.partial_emits,
            "mt_cache_hits": sum(1 for t in traces if t.mt_cache_hit),
            "first_partial_ms": first_partial_ms,
            "stages_ms": {
                "asr_compute": _stats(collect("asr_compute_ms", traces)),
                "asr_wait_to_fragment": _stats(collect("asr_wait_ms", traces)),
                "mt_queue_wait": _stats(collect("mt_queue_wait_ms", traces)),
                "mt_compute": _stats(collect("mt_compute_ms", traces)),
                "speech_to_sub": _stats(collect("speech_to_sub_ms", emitted)),
                "recv_to_sub": _stats(collect("recv_to_sub_ms", emitted)),
            },
            "queues_max": {"mt_q": self.max_mt_queue},
            "audio_chunks": {
                "in": self.audio_chunks_in,
                "processed": self.audio_chunks_processed,
                "silence_skipped": self.silence_chunks_skipped,
            },
            "samples": [
                {
                    "seq": t.seq,
                    "kind": t.kind,
                    "en": t.en_text,
                    "ru": t.ru_text,
                    "mt_hit": t.mt_cache_hit,
                    **t.derived_ms(),
                }
                for t in traces[:25]
            ],
            "timeline": timeline,
        }
