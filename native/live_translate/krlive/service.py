"""Unified headless localhost HTTP service for KR Translate (Subtitles + Local GigaEdge Voice).

- Zero Qt / PySide6 imports.
- Listens strictly on 127.0.0.1:<port> with mandatory X-KR-Token authentication.
- Parent-PID watchdog: automatically unloads all models, kills audiocpp_server.exe, and exits
  if KRbrowser closes or crashes.
- Modes:
    * "subtitles": Audio -> Silero VAD -> TinyASR -> OPUS-MT -> Subtitles (0 VRAM, no TTS)
    * "voice":     Smart Path A (ready subtitles + lookahead pre-synth, skips ASR/VAD) OR
                   Path B (ProcessLoopback -> VAD -> TinyASR -> OPUS-MT -> Streaming GigaEdge)
    * "both":      Local GigaEdge voiceover + local subtitles overlay simultaneously
- Zero background processes and 0 MB VRAM when stopped.
"""
from __future__ import annotations

import argparse
import ctypes
import json
import os
import threading
import time
from collections import deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Optional
from urllib.parse import parse_qs, urlparse

from .model_manager import (
    check_models,
    check_voice_models,
    ensure_models,
    ensure_voice_models,
    resolve_models_dir,
)
from .pipeline import LiveSubtitlesPipeline, PipelineMetrics, SubtitleEvent
from .subtitles_sync import CrossPathDeduplicator, SubtitleSyncScheduler
from .translator import LocalTranslator
from .voice_engine import GigaEdgeVoiceEngine


def _is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return True
    PROCESS_QUERY_LIMITED_INFORMATION = 0x1000
    STILL_ACTIVE = 259
    k32 = ctypes.windll.kernel32
    h = k32.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
    if not h:
        return False
    try:
        code = ctypes.c_ulong(0)
        if not k32.GetExitCodeProcess(h, ctypes.byref(code)):
            return False
        return code.value == STILL_ACTIVE
    finally:
        k32.CloseHandle(h)


class LiveTranslateState:
    """Thread-safe controller for KR Live Subtitles + KR Live Voice (GigaEdge)."""

    def __init__(self, token: str, parent_pid: int = 0):
        self.token = token
        self.parent_pid = parent_pid
        self._lock = threading.Lock()
        self.seq: int = 0
        self.mode: str = "subtitles"  # subtitles | voice | both
        self.state: str = "starting"  # off | starting | downloading | listening | translating | needs_download | error
        self.status_text: str = "Запуск KR Translate…"
        self.download_pct: int = 0
        self.error_text: str = ""
        self.partial_en: str = ""
        self.partial_ru: str = ""
        self.lines: deque[dict] = deque(maxlen=12)
        self.last_update_wall: float = time.perf_counter()
        self.last_speech_wall: float = 0.0

        self.voice_gender: str = "male"
        self.voice_vol: float = 1.0
        self.duck_vol: float = 0.15
        self.use_system_duck: bool = False
        self.voice_path: str = "idle"  # idle | subtitles | audio
        self.speaking: bool = False
        self.threads: int = 4
        self.lang: str = "en"
        self.allow_download: bool = True

        self.metrics: dict = {
            "ramMb": 0.0, "cpuPct": 0.0, "latMs": 0.0,
            "asrMs": 0.0, "mtMs": 0.0, "ttfaMs": 0.0,
            "cacheHits": 0, "audioMode": "idle",
        }
        self._stop_req = threading.Event()
        self._start_lock = threading.Lock()
        self._asr_running: bool = False
        self._path_a_mt: Optional[LocalTranslator] = None
        self._path_a_mt_lock = threading.Lock()

        self.dedup = CrossPathDeduplicator(window_s=8.0)
        self.voice = GigaEdgeVoiceEngine(on_speaking_changed=self._on_speaking_changed)
        self.sub_sync = SubtitleSyncScheduler(
            translate_fn=self._translate_for_path_a,
            presynth_fn=self.voice.presynth,
            speak_fn=self._speak_from_path_a,
            flush_fn=lambda: self.voice.flush(abort_current=True),
            set_paused_fn=self.voice.set_paused,
            on_caption_fn=self._on_path_a_caption,
            dedup=self.dedup,
            lookahead=2,
        )
        self.pipeline = LiveSubtitlesPipeline(
            on_subtitle=self._on_subtitle,
            on_metrics=self._on_metrics,
            on_status=self._on_asr_status,
        )

    def _on_speaking_changed(self, speaking: bool) -> None:
        with self._lock:
            self.speaking = speaking
            self.seq += 1
            if speaking:
                self.last_speech_wall = time.perf_counter()

    def _translate_for_path_a(self, text: str) -> str:
        with self._path_a_mt_lock:
            if self._path_a_mt is None:
                mdir = ensure_models(need_asr=False, need_mt=True)
                tr = LocalTranslator()
                tr.load("opus_en_ru", threads=max(2, self.threads // 2), models_dir=mdir)
                self._path_a_mt = tr
            tr = self._path_a_mt
        ru, _ = tr.translate(text)
        return ru

    def _speak_from_path_a(self, ru_text: str, speed: float, priority: bool) -> None:
        if self.mode in ("voice", "both") and self.voice.is_loaded:
            self.voice.speak(ru_text, speed=speed, max_age_s=3.5, priority=priority)

    def _on_path_a_caption(self, orig: str, ru: str, ts_s: float) -> None:
        now = time.perf_counter()
        with self._lock:
            self.seq += 1
            self.last_update_wall = now
            self.last_speech_wall = now
            self.state = "translating"
            self.status_text = "Озвучка по субтитрам"
            self.partial_en = ""
            self.partial_ru = ""
            self.lines.append({"id": self.seq, "en": orig, "ru": ru, "ts": round(ts_s, 2)})

    def _on_subtitle(self, ev: SubtitleEvent) -> None:
        now = time.perf_counter()
        with self._lock:
            # If Path A took over, ignore stale Path B events
            if self.voice_path == "subtitles":
                return
            self.seq += 1
            self.last_update_wall = now
            self.last_speech_wall = now
            if ev.kind == "partial":
                self.partial_en = ev.original
                self.partial_ru = ev.translated
            elif ev.kind == "commit":
                self.partial_en = ""
                self.partial_ru = ""
                self.lines.append({
                    "id": self.seq,
                    "en": ev.original,
                    "ru": ev.translated,
                    "ts": round(ev.timestamp_s, 2),
                })
            elif ev.kind == "clear":
                self.partial_en = ""
                self.partial_ru = ""
                self.lines.clear()
            want_voice = self.mode in ("voice", "both") and self.voice.is_loaded

        if ev.kind == "commit" and want_voice and ev.translated:
            if self.dedup.should_emit(ev.translated):
                self.voice.speak(ev.translated)

    def _on_metrics(self, m: PipelineMetrics) -> None:
        with self._lock:
            self.metrics = {
                "ramMb": round(m.ram_rss_mb + self.voice.server_rss_mb(), 1),
                "cpuPct": m.cpu_pct,
                "latMs": m.s2s_latency_ms,
                "asrMs": m.asr_chunk_ms,
                "mtMs": m.mt_ms,
                "ttfaMs": round(self.voice.last_ttfa_ms, 1),
                "cacheHits": m.cache_hits + self.voice.cache_hits,
                "audioMode": m.audio_mode,
                "mtQueue": m.mt_queue_len,
                "vadSpeech": m.vad_speech,
            }

    def _on_asr_status(self, state: str, text: str, pct: int) -> None:
        with self._lock:
            if self.voice_path == "subtitles" and state != "error":
                return
            self.seq += 1
            self.state = state
            self.status_text = text
            self.download_pct = pct
            if state == "error":
                self.error_text = text
            elif state in ("listening", "translating"):
                self.error_text = ""

    def _set_status(self, state: str, text: str, pct: int = 0) -> None:
        with self._lock:
            self.seq += 1
            self.state = state
            self.status_text = text
            self.download_pct = pct
            if state == "error":
                self.error_text = text
            elif state in ("listening", "translating"):
                self.error_text = ""

    def _start_asr_pipeline(self) -> None:
        if self._asr_running:
            return
        self._asr_running = True
        with self._lock:
            if self.mode in ("voice", "both"):
                self.voice_path = "audio"
        self.pipeline.start(
            asr_lang=self.lang,
            translate_enabled=True,
            threads=self.threads,
            chunk_ms=200,
            unload_on_stop=True,
            auto_download=self.allow_download,
        )

    def _stop_asr_pipeline(self) -> None:
        if not self._asr_running:
            return
        self._asr_running = False
        try:
            self.pipeline.stop(unload=True)
        except Exception:
            pass

    def start_async(
        self,
        lang: str = "en",
        threads: int = 4,
        mode: str = "subtitles",
        voice_gender: str = "male",
        voice_vol: float = 1.0,
        duck_vol: float = 0.15,
        use_system_duck: bool = False,
        allow_download: bool = True,
        has_subtitles: bool = False,
    ) -> None:
        self.lang = lang
        self.threads = max(1, min(8, int(threads)))
        self.mode = mode if mode in ("subtitles", "voice", "both") else "subtitles"
        self.voice_gender = "female" if voice_gender == "female" else "male"
        self.voice_vol = float(max(0.0, min(1.5, voice_vol)))
        self.duck_vol = float(max(0.0, min(1.0, duck_vol)))
        self.use_system_duck = bool(use_system_duck)
        self.allow_download = bool(allow_download)

        def _worker() -> None:
            with self._start_lock:
                try:
                    if self.mode == "subtitles":
                        self._set_status("starting", "Запуск локальных субтитров…", 0)
                        self._start_asr_pipeline()
                        return

                    # Voice or Both mode: verify consent before downloading anything!
                    vst = check_voice_models()
                    if not vst["voice_ready"] and not self.allow_download:
                        self._set_status(
                            "needs_download",
                            f"Требуется загрузка локальной озвучки (~{vst['download_estimate_mb']} МБ)",
                            0,
                        )
                        return

                    # 1. Ensure slim audio.cpp + auto-selected GigaEdge model
                    if not vst["voice_ready"]:
                        self._set_status("downloading", "Загрузка локальной озвучки…", 2)
                    else:
                        self._set_status("starting", "Запуск локальной озвучки…", 0)

                    def _vprog(pct: int, msg: str) -> None:
                        if self._stop_req.is_set():
                            return
                        # Scale voice download to 0..75% if ASR/MT also need downloading
                        sub_ok = check_models()["ready"]
                        scaled = pct if sub_ok else int(pct * 0.72)
                        self._set_status("downloading", msg, max(1, min(99, scaled)))

                    vbin, model_path, backend = ensure_voice_models(on_progress=_vprog)
                    if self._stop_req.is_set():
                        return

                    # 2. Ensure subtitle/MT models if needed for Path B or EN subtitles
                    if not has_subtitles and not check_models()["ready"]:
                        if not self.allow_download:
                            self._set_status("needs_download", "Требуется загрузка языковых моделей", 0)
                            return
                        ensure_models(
                            on_progress=lambda p, m: self._set_status("downloading", m, 72 + int(p * 0.27)),
                            need_asr=True,
                            need_mt=True,
                        )
                    elif has_subtitles and not check_models()["mt_ready"] and self.allow_download:
                        ensure_models(
                            on_progress=lambda p, m: self._set_status("downloading", m, 80 + int(p * 0.19)),
                            need_asr=False,
                            need_mt=True,
                        )

                    if self._stop_req.is_set():
                        return

                    # 3. Start native GigaEdge streaming server (auto Vulkan -> CPU fallback)
                    self._set_status("starting", "Загрузка голосового движка GigaEdge…", 0)
                    self.voice.set_volumes(self.voice_vol, self.duck_vol, use_system_duck=self.use_system_duck)
                    self.voice.start(
                        bin_dir=vbin,
                        model_path=model_path,
                        backend=backend,
                        voice_gender=self.voice_gender,
                        threads=self.threads,
                    )
                    self.sub_sync.start()

                    if self._stop_req.is_set():
                        self.voice.stop()
                        return

                    # 4. Path A if browser already pushed cues (or promised cues within 1.5s), else Path B!
                    if self.sub_sync.has_cues:
                        with self._lock:
                            self.voice_path = "subtitles"
                        self._set_status("listening", "Локальная озвучка · по субтитрам", 0)
                    elif has_subtitles:
                        with self._lock:
                            self.voice_path = "subtitles"
                        self._set_status("listening", "Ожидание субтитров…", 0)
                        # Fallback to Path B automatically if cues don't arrive within 2.5s
                        def _path_a_fallback() -> None:
                            time.sleep(2.5)
                            if self._stop_req.is_set():
                                return
                            if not self.sub_sync.has_cues and not self._asr_running and self.voice.is_loaded:
                                try:
                                    self._start_asr_pipeline()
                                except Exception as exc:
                                    self._set_status("error", str(exc), 0)
                        threading.Thread(target=_path_a_fallback, daemon=True).start()
                    else:
                        self._start_asr_pipeline()
                except Exception as exc:
                    self._set_status("error", str(exc), 0)

        threading.Thread(target=_worker, name="StartWorker", daemon=True).start()

    def update_config(self, body: dict) -> None:
        if "voiceGender" in body:
            self.voice_gender = "female" if str(body["voiceGender"]).lower() == "female" else "male"
            self.voice.set_voice_gender(self.voice_gender)
        if "voiceVol" in body or "duckVol" in body or "useSystemDuck" in body:
            if "voiceVol" in body:
                self.voice_vol = float(max(0.0, min(1.5, float(body["voiceVol"]))))
            if "duckVol" in body:
                self.duck_vol = float(max(0.0, min(1.0, float(body["duckVol"]))))
            if "useSystemDuck" in body:
                self.use_system_duck = bool(body["useSystemDuck"])
            self.voice.set_volumes(self.voice_vol, self.duck_vol, use_system_duck=self.use_system_duck)

        new_mode = body.get("mode")
        if new_mode in ("subtitles", "voice", "both") and new_mode != self.mode:
            old_mode = self.mode
            self.mode = new_mode
            if new_mode == "subtitles":
                # Unload GigaEdge immediately to free VRAM/RAM!
                self.sub_sync.stop()
                self.voice.stop()
                with self._lock:
                    self.voice_path = "idle"
                    self.speaking = False
                if not self._asr_running:
                    threading.Thread(target=self._start_asr_pipeline, daemon=True).start()
            elif old_mode == "subtitles" and new_mode in ("voice", "both"):
                self.start_async(
                    lang=self.lang,
                    threads=self.threads,
                    mode=new_mode,
                    voice_gender=self.voice_gender,
                    voice_vol=self.voice_vol,
                    duck_vol=self.duck_vol,
                    use_system_duck=self.use_system_duck,
                    allow_download=bool(body.get("allowDownload", self.allow_download)),
                    has_subtitles=self.sub_sync.has_cues,
                )

    def load_subtitles(self, raw_cues: list[dict], video_id: str = "") -> dict:
        count, dom = self.sub_sync.load_cues(raw_cues, video_id=video_id)
        if count > 0 and self.mode in ("voice", "both"):
            # Path A activated: unload ASR/VAD so CPU stays near 0%!
            self._stop_asr_pipeline()
            with self._lock:
                self.voice_path = "subtitles"
            if self.voice.is_loaded:
                self._set_status("listening", "Локальная озвучка · по субтитрам", 0)
        return {"ok": True, "count": count, "lang": dom, "path": self.voice_path}

    def clear_subtitles(self) -> dict:
        self.sub_sync.clear()
        self.voice.flush(abort_current=True)
        if self.mode in ("voice", "both") and self.voice.is_loaded and not self._asr_running:
            threading.Thread(target=self._start_asr_pipeline, daemon=True).start()
        return {"ok": True}

    def tick_subtitles(self, current_time: float, rate: float, paused: bool, seeking: bool) -> None:
        if self.sub_sync.has_cues:
            self.sub_sync.on_tick(current_time, rate=rate, paused=paused, seeking=seeking)
        else:
            if seeking:
                self.voice.flush(abort_current=True)
            self.voice.set_paused(paused)

    def flush_voice(self) -> None:
        self.voice.flush(abort_current=True)

    def stop_all(self) -> None:
        self._stop_req.set()
        try:
            self.sub_sync.stop()
        except Exception:
            pass
        try:
            self.voice.stop()
        except Exception:
            pass
        try:
            self._stop_asr_pipeline()
        except Exception:
            pass
        with self._path_a_mt_lock:
            if self._path_a_mt is not None:
                try:
                    self._path_a_mt.unload()
                except Exception:
                    pass
                self._path_a_mt = None

    def snapshot(self) -> dict:
        now = time.perf_counter()
        with self._lock:
            idle_s = (
                round(now - self.last_speech_wall, 1)
                if self.last_speech_wall > 0
                else round(now - self.last_update_wall, 1)
            )
            return {
                "ok": True,
                "seq": self.seq,
                "mode": self.mode,
                "state": self.state,
                "statusText": self.status_text,
                "downloadPct": self.download_pct,
                "error": self.error_text,
                "partialEn": self.partial_en,
                "partialRu": self.partial_ru,
                "lines": list(self.lines),
                "idleSec": idle_s,
                "voiceActive": self.mode in ("voice", "both") and self.voice.is_loaded,
                "voicePath": self.voice_path,
                "voiceGender": self.voice_gender,
                "speaking": self.speaking,
                "metrics": dict(self.metrics),
            }


def make_handler(svc: LiveTranslateState, server_ref: list):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, format, *args):
            return

        def _check_auth(self) -> bool:
            if not svc.token:
                return True
            hdr = self.headers.get("X-KR-Token", "")
            q = parse_qs(urlparse(self.path).query)
            qtok = q.get("token", [""])[0]
            if hdr == svc.token or qtok == svc.token:
                return True
            self._send_json(403, {"ok": False, "error": "forbidden"})
            return False

        def _send_json(self, code: int, obj: dict) -> None:
            raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(raw)

        def do_GET(self) -> None:
            if not self._check_auth():
                return
            p = urlparse(self.path).path
            if p == "/health":
                self._send_json(
                    200,
                    {
                        "ok": True,
                        "state": svc.state,
                        "mode": svc.mode,
                        "models": check_models(),
                        "voice": check_voice_models(),
                    },
                )
                return
            if p == "/state":
                self._send_json(200, svc.snapshot())
                return
            self._send_json(404, {"ok": False, "error": "not_found"})

        def do_POST(self) -> None:
            if not self._check_auth():
                return
            parsed = urlparse(self.path)
            p = parsed.path
            length = int(self.headers.get("Content-Length") or 0)
            body = {}
            if 0 < length <= 4 * 1024 * 1024:
                try:
                    body = json.loads(self.rfile.read(length).decode("utf-8"))
                except Exception:
                    body = {}
            if p == "/start":
                svc.start_async(
                    lang=str(body.get("lang", "en")),
                    threads=int(body.get("threads", 4)),
                    mode=str(body.get("mode", "subtitles")),
                    voice_gender=str(body.get("voiceGender", "male")),
                    voice_vol=float(body.get("voiceVol", 1.0)),
                    duck_vol=float(body.get("duckVol", 0.15)),
                    use_system_duck=bool(body.get("useSystemDuck", False)),
                    allow_download=bool(body.get("allowDownload", True)),
                    has_subtitles=bool(body.get("hasSubtitles", False)),
                )
                self._send_json(200, {"ok": True, "state": svc.state})
                return
            if p == "/config":
                svc.update_config(body)
                self._send_json(200, {"ok": True, "mode": svc.mode, "voiceGender": svc.voice_gender})
                return
            if p == "/subtitles/load":
                cues = body.get("cues") or []
                vid = str(body.get("videoId", ""))
                res = svc.load_subtitles(cues, video_id=vid)
                self._send_json(200, res)
                return
            if p == "/subtitles/clear":
                self._send_json(200, svc.clear_subtitles())
                return
            if p == "/subtitles/tick":
                svc.tick_subtitles(
                    current_time=float(body.get("time", 0.0)),
                    rate=float(body.get("rate", 1.0)),
                    paused=bool(body.get("paused", False)),
                    seeking=bool(body.get("seeking", False)),
                )
                self._send_json(200, {"ok": True, "speaking": svc.speaking, "voicePath": svc.voice_path})
                return
            if p == "/voice/flush":
                svc.flush_voice()
                self._send_json(200, {"ok": True})
                return
            if p == "/stop":
                q = parse_qs(parsed.query)
                do_exit = q.get("exit", ["1"])[0] != "0"
                self._send_json(200, {"ok": True, "state": "off"})

                def _shutdown() -> None:
                    svc.stop_all()
                    if do_exit:
                        try:
                            if server_ref:
                                server_ref[0].shutdown()
                        except Exception:
                            pass
                        os._exit(0)

                threading.Thread(target=_shutdown, daemon=True).start()
                return
            self._send_json(404, {"ok": False, "error": "not_found"})

    return Handler


def main() -> None:
    ap = argparse.ArgumentParser(description="KR Translate headless localhost service (Subtitles + Local Voice)")
    ap.add_argument("--port", type=int, default=0)
    ap.add_argument("--port-file", type=str, default="")
    ap.add_argument("--token", type=str, default="")
    ap.add_argument("--parent-pid", type=int, default=0)
    ap.add_argument("--lang", type=str, default="en")
    ap.add_argument("--threads", type=int, default=4)
    ap.add_argument("--mode", type=str, default="subtitles")
    ap.add_argument("--voice-gender", type=str, default="male")
    ap.add_argument("--voice-vol", type=float, default=1.0)
    ap.add_argument("--duck-vol", type=float, default=0.15)
    ap.add_argument("--system-duck", action="store_true")
    ap.add_argument("--no-download", action="store_true")
    ap.add_argument("--has-subtitles", action="store_true")
    ap.add_argument("--autostart", action="store_true")
    args = ap.parse_args()

    svc = LiveTranslateState(token=args.token, parent_pid=args.parent_pid)
    server_ref: list[ThreadingHTTPServer] = []
    httpd = ThreadingHTTPServer(("127.0.0.1", args.port), make_handler(svc, server_ref))
    httpd.daemon_threads = True
    server_ref.append(httpd)

    actual_port = httpd.server_address[1]
    if args.port_file:
        tmp_pf = args.port_file + ".tmp"
        with open(tmp_pf, "w", encoding="utf-8") as f:
            json.dump({"port": actual_port, "pid": os.getpid()}, f)
        os.replace(tmp_pf, args.port_file)

    if args.parent_pid > 0:
        def _watchdog() -> None:
            while not svc._stop_req.is_set():
                time.sleep(1.5)
                if not _is_pid_alive(args.parent_pid):
                    svc.stop_all()
                    os._exit(0)
        threading.Thread(target=_watchdog, name="ParentWatchdog", daemon=True).start()

    if args.autostart:
        svc.start_async(
            lang=args.lang,
            threads=args.threads,
            mode=args.mode,
            voice_gender=args.voice_gender,
            voice_vol=args.voice_vol,
            duck_vol=args.duck_vol,
            use_system_duck=args.system_duck,
            allow_download=not args.no_download,
            has_subtitles=args.has_subtitles,
        )

    try:
        httpd.serve_forever(poll_interval=0.25)
    except KeyboardInterrupt:
        pass
    finally:
        svc.stop_all()
        httpd.server_close()


if __name__ == "__main__":
    main()
