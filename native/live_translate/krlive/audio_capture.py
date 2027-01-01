"""Clean system audio capture backends for KR Live Translate (Subtitles Edition).

No TTS / no ducking — pure low-latency 16 kHz mono float32 capture:
1. ProcessLoopbackCapture — native Windows 10/11 WASAPI Process Loopback (kr_process_loopback.dll)
2. WasapiLoopbackCapture — universal device-wide WASAPI Loopback via PyAudioWPatch
3. LocalVideoAudioFeed — direct ffmpeg PCM reader for offline/local-file benchmarks
"""
from __future__ import annotations

import ctypes
import os
import subprocess
import threading
import time
from collections import deque
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Optional

import numpy as np
import pyaudiowpatch as pyaudio

from .model_manager import resolve_bin_dir

_NATIVE_DLL: Optional[ctypes.CDLL] = None


def _get_native_dll() -> Optional[ctypes.CDLL]:
    global _NATIVE_DLL
    if _NATIVE_DLL is not None:
        return _NATIVE_DLL
    dll_path = resolve_bin_dir() / "kr_process_loopback.dll"
    if not dll_path.exists():
        return None
    dll = ctypes.CDLL(str(dll_path))
    dll.kr_loopback_start.argtypes = [ctypes.c_uint32]
    dll.kr_loopback_start.restype = ctypes.c_void_p
    dll.kr_loopback_read.argtypes = [
        ctypes.c_void_p, ctypes.POINTER(ctypes.c_float), ctypes.c_int, ctypes.c_int
    ]
    dll.kr_loopback_read.restype = ctypes.c_int
    dll.kr_loopback_clear.argtypes = [ctypes.c_void_p]
    dll.kr_loopback_buffered_samples.argtypes = [ctypes.c_void_p]
    dll.kr_loopback_buffered_samples.restype = ctypes.c_int
    dll.kr_loopback_stop.argtypes = [ctypes.c_void_p]
    _NATIVE_DLL = dll
    return dll


@dataclass
class LoopbackDeviceInfo:
    index: int
    name: str
    sample_rate: int
    channels: int
    is_default: bool = False


def list_loopback_devices() -> list[LoopbackDeviceInfo]:
    """Return available Windows WASAPI Loopback output devices."""
    devices: list[LoopbackDeviceInfo] = []
    pa = pyaudio.PyAudio()
    try:
        wasapi = pa.get_host_api_info_by_type(pyaudio.paWASAPI)
        default_out_idx = wasapi.get("defaultOutputDevice", -1)
        default_out_name = ""
        if default_out_idx >= 0:
            default_out_name = pa.get_device_info_by_index(default_out_idx).get("name", "")

        for d in pa.get_loopback_device_info_generator():
            name = str(d.get("name", "WASAPI Loopback"))
            is_def = bool(default_out_name and default_out_name in name)
            devices.append(
                LoopbackDeviceInfo(
                    index=int(d["index"]),
                    name=name,
                    sample_rate=int(round(d["defaultSampleRate"])),
                    channels=max(1, int(d["maxInputChannels"])),
                    is_default=is_def,
                )
            )
    finally:
        pa.terminate()

    devices.sort(key=lambda x: (not x.is_default, x.name))
    return devices


def resample_to_16k_mono(pcm: np.ndarray, src_rate: int, channels: int) -> np.ndarray:
    """Fast low-latency downmix + resample to 16 kHz mono float32 in [-1, 1]."""
    if channels > 1:
        mono = pcm.reshape(-1, channels).mean(axis=1, dtype=np.float32)
    else:
        mono = pcm.astype(np.float32, copy=False)

    if src_rate == 16000 or mono.size == 0:
        return np.ascontiguousarray(mono, dtype=np.float32)

    if src_rate == 48000 and mono.size >= 3:
        n3 = (mono.size // 3) * 3
        return np.ascontiguousarray(mono[:n3].reshape(-1, 3).mean(axis=1, dtype=np.float32))

    dst_len = max(1, int(round(mono.size * 16000.0 / src_rate)))
    x_old = np.linspace(0.0, 1.0, mono.size, endpoint=False, dtype=np.float64)
    x_new = np.linspace(0.0, 1.0, dst_len, endpoint=False, dtype=np.float64)
    return np.ascontiguousarray(np.interp(x_new, x_old, mono).astype(np.float32))


class ProcessLoopbackCapture:
    """Windows 10/11 native Process Loopback capturing system audio at 16 kHz mono."""

    def __init__(
        self,
        chunk_ms: int = 200,
        exclude_pid: Optional[int] = None,
        on_error: Optional[Callable[[str], None]] = None,
    ):
        self.chunk_ms = max(40, int(chunk_ms))
        self.exclude_pid = int(exclude_pid or os.getpid())
        self.on_error = on_error
        self._dll = _get_native_dll()
        self._handle: Optional[int] = None
        self.dropped_chunks: int = 0
        self.device_name: str = "Windows Process Loopback"
        self.mode_name: str = "process_loopback"

    def start(self) -> None:
        if self._dll is None:
            raise RuntimeError("kr_process_loopback.dll not found")
        if self._handle:
            return
        h = self._dll.kr_loopback_start(self.exclude_pid)
        if not h:
            raise RuntimeError("Windows Process Loopback activation failed")
        self._handle = h

    def stop(self) -> None:
        if self._handle and self._dll:
            self._dll.kr_loopback_stop(self._handle)
            self._handle = None

    def clear_buffer(self) -> None:
        if self._handle and self._dll:
            self._dll.kr_loopback_clear(self._handle)

    def queue_ms(self) -> int:
        if not self._handle or not self._dll:
            return 0
        samples = self._dll.kr_loopback_buffered_samples(self._handle)
        return int(samples * 1000 / 16000)

    def pop_chunk(self, timeout: float = 0.25) -> Optional[tuple[np.ndarray, float]]:
        if not self._handle or not self._dll:
            time.sleep(0.05)
            return None
        want = int(16000 * self.chunk_ms / 1000)
        buf = np.empty(want, dtype=np.float32)
        n = self._dll.kr_loopback_read(
            self._handle,
            buf.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            want,
            int(timeout * 1000),
        )
        if n <= 0:
            return None
        return buf[:n].copy(), time.perf_counter()


class WasapiLoopbackCapture:
    """Universal device-wide WASAPI Loopback reader via PyAudioWPatch."""

    def __init__(
        self,
        device_index: Optional[int] = None,
        chunk_ms: int = 200,
        max_queue_ms: int = 2000,
        on_error: Optional[Callable[[str], None]] = None,
    ):
        self.device_index = device_index
        self.chunk_ms = max(40, int(chunk_ms))
        self.max_chunks = max(4, int(max_queue_ms // self.chunk_ms))
        self.on_error = on_error
        self.mode_name: str = "device_loopback"

        self._lock = threading.Lock()
        self._queue: deque[tuple[np.ndarray, float]] = deque()
        self._event = threading.Event()
        self._stop = threading.Event()
        self._thread: Optional[threading.Thread] = None
        self.dropped_chunks: int = 0
        self.device_name: str = ""
        self.device_rate: int = 48000

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop.clear()
        self.dropped_chunks = 0
        self._thread = threading.Thread(target=self._run, name="WasapiLoopback", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._event.set()
        if self._thread:
            self._thread.join(timeout=2.0)
            self._thread = None
        with self._lock:
            self._queue.clear()

    def clear_buffer(self) -> None:
        with self._lock:
            self._queue.clear()

    def queue_ms(self) -> int:
        with self._lock:
            return len(self._queue) * self.chunk_ms

    def pop_chunk(self, timeout: float = 0.2) -> Optional[tuple[np.ndarray, float]]:
        if not self._event.wait(timeout=timeout):
            return None
        with self._lock:
            if not self._queue:
                self._event.clear()
                return None
            item = self._queue.popleft()
            if not self._queue:
                self._event.clear()
            return item

    def _run(self) -> None:
        pa = pyaudio.PyAudio()
        stream = None
        try:
            if self.device_index is None:
                dev = pa.get_default_wasapi_loopback()
            else:
                dev = pa.get_device_info_by_index(self.device_index)

            self.device_name = str(dev["name"])
            rate = int(round(dev["defaultSampleRate"]))
            channels = max(1, int(dev["maxInputChannels"]))
            self.device_rate = rate
            frames_per_chunk = max(256, int(rate * self.chunk_ms / 1000))

            stream = pa.open(
                format=pyaudio.paFloat32,
                channels=channels,
                rate=rate,
                input=True,
                input_device_index=int(dev["index"]),
                frames_per_buffer=frames_per_chunk,
            )

            while not self._stop.is_set():
                try:
                    raw = stream.read(frames_per_chunk, exception_on_overflow=False)
                except Exception:
                    if self._stop.is_set():
                        break
                    time.sleep(0.05)
                    continue
                if not raw:
                    continue
                pcm = np.frombuffer(raw, dtype=np.float32)
                pcm_16k = resample_to_16k_mono(pcm, rate, channels)
                ts = time.perf_counter()
                with self._lock:
                    while len(self._queue) >= self.max_chunks:
                        self._queue.popleft()
                        self.dropped_chunks += 1
                    self._queue.append((pcm_16k, ts))
                    self._event.set()
        except Exception as exc:
            if self.on_error and not self._stop.is_set():
                self.on_error(f"WASAPI Loopback error: {exc}")
        finally:
            if stream is not None:
                try:
                    stream.stop_stream()
                    stream.close()
                except Exception:
                    pass
            pa.terminate()


class LocalVideoAudioFeed:
    """Direct 16 kHz PCM feed from a local video file synced to a player position."""

    def __init__(
        self,
        video_path: str,
        get_player_state: Callable[[], tuple[bool, float]],
        chunk_ms: int = 200,
    ):
        self.video_path = str(video_path)
        self.get_player_state = get_player_state
        self.chunk_ms = max(60, int(chunk_ms))
        self.mode_name: str = "local_file_direct"
        self.device_name: str = f"File ({Path(video_path).name})"
        self.dropped_chunks: int = 0

        self._stop = threading.Event()
        self._seek_ev = threading.Event()
        self._proc: Optional[subprocess.Popen] = None
        self._feed_pos_s: float = 0.0
        self._lock = threading.Lock()
        self._queue: deque[tuple[np.ndarray, float]] = deque()
        self._q_ev = threading.Event()
        self._thread: Optional[threading.Thread] = None

    def start(self) -> None:
        self._stop.clear()
        self._seek_ev.clear()
        self._thread = threading.Thread(target=self._run, name="LocalFileAudioFeed", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop.set()
        self._q_ev.set()
        self._kill_ffmpeg()
        if self._thread:
            self._thread.join(timeout=2.0)
            self._thread = None
        with self._lock:
            self._queue.clear()

    def clear_buffer(self) -> None:
        with self._lock:
            self._queue.clear()
        self._seek_ev.set()

    def queue_ms(self) -> int:
        with self._lock:
            return len(self._queue) * self.chunk_ms

    def pop_chunk(self, timeout: float = 0.2) -> Optional[tuple[np.ndarray, float]]:
        if not self._q_ev.wait(timeout=timeout):
            return None
        with self._lock:
            if not self._queue:
                self._q_ev.clear()
                return None
            item = self._queue.popleft()
            if not self._queue:
                self._q_ev.clear()
            return item

    def _kill_ffmpeg(self) -> None:
        p = self._proc
        self._proc = None
        if p is not None:
            try:
                p.kill()
                p.wait(timeout=1.0)
            except Exception:
                pass

    def _spawn_ffmpeg(self, start_sec: float) -> subprocess.Popen:
        self._kill_ffmpeg()
        cmd = [
            "ffmpeg", "-hide_banner", "-loglevel", "error",
            "-ss", f"{max(0.0, start_sec):.3f}",
            "-i", self.video_path,
            "-vn", "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "1", "-ar", "16000",
            "pipe:1",
        ]
        cf = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        self._proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=cf)
        self._feed_pos_s = max(0.0, start_sec)
        return self._proc

    def _run(self) -> None:
        chunk_samples = int(16000 * self.chunk_ms / 1000)
        chunk_bytes = chunk_samples * 4
        try:
            while not self._stop.is_set():
                playing, player_pos = self.get_player_state()
                if not playing:
                    time.sleep(0.08)
                    continue
                if self._proc is None or self._seek_ev.is_set() or abs(self._feed_pos_s - player_pos) > 0.75:
                    self._seek_ev.clear()
                    self._spawn_ffmpeg(player_pos)
                ahead = self._feed_pos_s - player_pos
                if ahead > 0.25:
                    time.sleep(min(0.12, ahead - 0.15))
                    continue
                proc = self._proc
                if proc is None or proc.stdout is None:
                    time.sleep(0.05)
                    continue
                raw = proc.stdout.read(chunk_bytes)
                if not raw:
                    self._kill_ffmpeg()
                    time.sleep(0.2)
                    continue
                pcm = np.frombuffer(raw, dtype=np.float32).copy()
                self._feed_pos_s += pcm.size / 16000.0
                ts = time.perf_counter()
                with self._lock:
                    while len(self._queue) >= 10:
                        self._queue.popleft()
                        self.dropped_chunks += 1
                    self._queue.append((pcm, ts))
                    self._q_ev.set()
        finally:
            self._kill_ffmpeg()
