"""Native C-API ctypes wrapper for tinyasr.dll (AVX2 + Silero VAD + TinyLID)."""
from __future__ import annotations

import ctypes
import json
import os
import time
from pathlib import Path
from typing import Any, Callable, Optional

import numpy as np

CLOCK_FUNC = ctypes.CFUNCTYPE(ctypes.c_double)

DEFAULT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DLL = DEFAULT_ROOT / "bin" / "tinyasr.dll"
DEFAULT_ASR = DEFAULT_ROOT / "models" / "en-ru-uk.tzf"
DEFAULT_VAD = DEFAULT_ROOT / "models" / "silero_vad.onnx"
DEFAULT_LID = DEFAULT_ROOT / "models" / "tinylid.bin"
DEFAULT_PAR = DEFAULT_ROOT / "models" / "tinypar.tpar"


class TinyAsrLib:
    """Loaded tinyasr.dll handle with configured C-API signatures."""

    def __init__(self, dll_path: Path | str = DEFAULT_DLL):
        self.dll_path = Path(dll_path)
        if not self.dll_path.exists():
            raise FileNotFoundError(f"tinyasr.dll not found at {self.dll_path}")
        dll = ctypes.CDLL(str(self.dll_path))
        self.dll = dll

        # Version & models
        dll.tinyasr_version.restype = ctypes.c_uint32

        dll.tinyasr_load_file.argtypes = [
            ctypes.c_char_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_size_t
        ]
        dll.tinyasr_load_file.restype = ctypes.c_void_p

        dll.tinyasr_set_para_file.argtypes = [
            ctypes.c_void_p, ctypes.c_char_p, ctypes.c_char_p, ctypes.c_size_t
        ]
        dll.tinyasr_set_para_file.restype = ctypes.c_int

        dll.tinyasr_free.argtypes = [ctypes.c_void_p]
        dll.tinyasr_free.restype = None

        dll.tinyasr_chunk_ms.argtypes = [ctypes.c_void_p]
        dll.tinyasr_chunk_ms.restype = ctypes.c_uint32

        dll.tinyasr_lang_count.argtypes = [ctypes.c_void_p]
        dll.tinyasr_lang_count.restype = ctypes.c_uint32

        dll.tinyasr_lang.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
        dll.tinyasr_lang.restype = ctypes.c_char_p

        dll.tinyasr_set_threads.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
        dll.tinyasr_set_threads.restype = None

        # Streaming session
        dll.tinyasr_session_new.argtypes = [
            ctypes.c_void_p, ctypes.c_char_p, ctypes.c_void_p,
            ctypes.c_uint32, ctypes.c_int, ctypes.c_char_p, ctypes.c_size_t
        ]
        dll.tinyasr_session_new.restype = ctypes.c_void_p

        dll.tinyasr_session_push.argtypes = [
            ctypes.c_void_p, ctypes.POINTER(ctypes.c_float), ctypes.c_size_t
        ]
        dll.tinyasr_session_push.restype = ctypes.c_char_p

        dll.tinyasr_session_finish.argtypes = [ctypes.c_void_p]
        dll.tinyasr_session_finish.restype = ctypes.c_char_p

        dll.tinyasr_session_free.argtypes = [ctypes.c_void_p]
        dll.tinyasr_session_free.restype = None

        # Offline full-context file transcription
        dll.tinyasr_file_new.argtypes = [
            ctypes.c_void_p, ctypes.c_char_p, ctypes.c_uint32,
            ctypes.c_char_p, ctypes.c_size_t
        ]
        dll.tinyasr_file_new.restype = ctypes.c_void_p

        dll.tinyasr_file_push.argtypes = [
            ctypes.c_void_p, ctypes.POINTER(ctypes.c_float), ctypes.c_size_t
        ]
        dll.tinyasr_file_push.restype = None

        dll.tinyasr_file_finish.argtypes = [ctypes.c_void_p]
        dll.tinyasr_file_finish.restype = None

        dll.tinyasr_file_next.argtypes = [ctypes.c_void_p]
        dll.tinyasr_file_next.restype = ctypes.c_char_p

        dll.tinyasr_file_free.argtypes = [ctypes.c_void_p]
        dll.tinyasr_file_free.restype = None

        # TinyLID
        dll.tinylid_load.argtypes = [ctypes.c_char_p, ctypes.c_size_t]
        dll.tinylid_load.restype = ctypes.c_void_p
        dll.tinylid_free.argtypes = [ctypes.c_void_p]
        dll.tinylid_set_vad.argtypes = [ctypes.c_void_p, ctypes.c_char_p, ctypes.c_size_t]
        dll.tinylid_set_vad.restype = ctypes.c_int32
        dll.tinylid_set_threads.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
        dll.tinylid_detect.argtypes = [
            ctypes.c_void_p, ctypes.POINTER(ctypes.c_float), ctypes.c_size_t,
            ctypes.c_char_p, ctypes.c_char_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_float)
        ]
        dll.tinylid_detect.restype = ctypes.c_int32

    def version(self) -> int:
        return int(self.dll.tinyasr_version())


class TinyAsrModels:
    """Loaded ASR + VAD (+ optional TinyLID) models with clean unload."""

    def __init__(
        self,
        lib: TinyAsrLib,
        asr_path: Path | str = DEFAULT_ASR,
        vad_path: Path | str = DEFAULT_VAD,
        threads: int = 4,
        load_lid: bool = False,
        lid_path: Path | str = DEFAULT_LID,
    ):
        self.lib = lib
        self.dll = lib.dll
        err = ctypes.create_string_buffer(512)
        t0 = time.perf_counter()
        self.ptr = self.dll.tinyasr_load_file(
            str(asr_path).encode("utf-8"),
            str(vad_path).encode("utf-8"),
            err,
            512,
        )
        self.load_ms = (time.perf_counter() - t0) * 1000.0
        self.lid_ptr = None
        if not self.ptr:
            raise RuntimeError(f"tinyasr_load_file failed: {err.value.decode('utf-8', 'replace')}")

        self.set_threads(threads)
        n = self.dll.tinyasr_lang_count(self.ptr)
        self.langs = [self.dll.tinyasr_lang(self.ptr, i).decode("utf-8") for i in range(n)]
        self.chunk_ms = int(self.dll.tinyasr_chunk_ms(self.ptr))
        if load_lid and Path(lid_path).exists():
            lid_bytes = Path(lid_path).read_bytes()
            vad_bytes = Path(vad_path).read_bytes()
            self.lid_ptr = self.dll.tinylid_load(lid_bytes, len(lid_bytes))
            if self.lid_ptr:
                self.dll.tinylid_set_vad(self.lid_ptr, vad_bytes, len(vad_bytes))
                self.dll.tinylid_set_threads(self.lid_ptr, max(1, int(threads)))

    def set_threads(self, threads: int) -> None:
        if self.ptr:
            self.dll.tinyasr_set_threads(self.ptr, max(1, int(threads)))
        if self.lid_ptr:
            self.dll.tinylid_set_threads(self.lid_ptr, max(1, int(threads)))

    def detect_lang(self, pcm_16k: np.ndarray, candidates: str = "en,ru") -> tuple[Optional[str], float]:
        if not self.lid_ptr:
            return None, 0.0
        arr = np.ascontiguousarray(pcm_16k, dtype=np.float32)
        lang_buf = ctypes.create_string_buffer(32)
        prob = ctypes.c_float(0.0)
        rc = self.dll.tinylid_detect(
            self.lid_ptr,
            arr.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            arr.size,
            candidates.encode("utf-8"),
            lang_buf,
            32,
            ctypes.byref(prob),
        )
        if rc == 1:
            return lang_buf.value.decode("utf-8"), float(prob.value)
        return None, 0.0

    def close(self) -> None:
        if self.lid_ptr:
            self.dll.tinylid_free(self.lid_ptr)
            self.lid_ptr = None
        if self.ptr:
            self.dll.tinyasr_free(self.ptr)
            self.ptr = None

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass


class TinyAsrSession:
    """Streaming real-time ASR session."""

    def __init__(self, models: TinyAsrModels, lang: str = "en", beam: int = 4, low_cpu: bool = False):
        self.models = models
        self.dll = models.dll
        err = ctypes.create_string_buffer(512)
        self._clock_cb = CLOCK_FUNC(time.perf_counter)
        self.ptr = self.dll.tinyasr_session_new(
            models.ptr,
            lang.encode("utf-8"),
            ctypes.cast(self._clock_cb, ctypes.c_void_p),
            int(beam),
            1 if low_cpu else 0,
            err,
            512,
        )
        if not self.ptr:
            raise RuntimeError(f"tinyasr_session_new failed: {err.value.decode('utf-8', 'replace')}")

    def push(self, pcm_16k: np.ndarray) -> list[dict[str, Any]]:
        if not self.ptr or pcm_16k.size == 0:
            return []
        arr = np.ascontiguousarray(pcm_16k, dtype=np.float32)
        raw = self.dll.tinyasr_session_push(
            self.ptr,
            arr.ctypes.data_as(ctypes.POINTER(ctypes.c_float)),
            arr.size,
        )
        if not raw:
            return []
        return json.loads(raw.decode("utf-8"))

    def finish(self) -> list[dict[str, Any]]:
        if not self.ptr:
            return []
        raw = self.dll.tinyasr_session_finish(self.ptr)
        if not raw:
            return []
        return json.loads(raw.decode("utf-8"))

    def close(self) -> None:
        if self.ptr:
            self.dll.tinyasr_session_free(self.ptr)
            self.ptr = None

    def __del__(self):
        try:
            self.close()
        except Exception:
            pass


def transcribe_file_offline(models: TinyAsrModels, pcm_16k: np.ndarray, lang: str = "en", beam: int = 4) -> list[dict[str, Any]]:
    """Run TinyASR chunked full-context file pass over a complete 16kHz f32 mono buffer."""
    dll = models.dll
    err = ctypes.create_string_buffer(512)
    fptr = dll.tinyasr_file_new(models.ptr, lang.encode("utf-8"), int(beam), err, 512)
    if not fptr:
        raise RuntimeError(f"tinyasr_file_new failed: {err.value.decode('utf-8', 'replace')}")
    words: list[dict[str, Any]] = []
    try:
        arr = np.ascontiguousarray(pcm_16k, dtype=np.float32)
        step = 16000 * 5  # push 5s chunks
        for off in range(0, arr.size, step):
            chunk = arr[off:off + step]
            dll.tinyasr_file_push(fptr, chunk.ctypes.data_as(ctypes.POINTER(ctypes.c_float)), chunk.size)
            while True:
                raw = dll.tinyasr_file_next(fptr)
                if not raw:
                    break
                words.extend(json.loads(raw.decode("utf-8")))
        dll.tinyasr_file_finish(fptr)
        while True:
            raw = dll.tinyasr_file_next(fptr)
            if not raw:
                break
            words.extend(json.loads(raw.decode("utf-8")))
    finally:
        dll.tinyasr_file_free(fptr)
    return words
