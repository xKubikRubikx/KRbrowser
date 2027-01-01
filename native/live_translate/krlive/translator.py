"""Local CPU machine translation engine (CTranslate2 INT8 + SentencePiece)
with bounded LRU+TTL cache and dynamic model directory resolution.
"""
from __future__ import annotations

import gc
import re
import time
from collections import OrderedDict
from pathlib import Path
from typing import Optional

import ctranslate2
import sentencepiece as spm

from .model_manager import resolve_models_dir

AVAILABLE_MT_MODELS = {
    "opus_en_ru": {
        "label": "OPUS-MT EN->RU (CT2 INT8 · 81 MB)",
        "subdir": "opus-mt-en-ru-ct2-int8",
        "kind": "opus",
        "version": "helsinki-opus-mt-en-ru-ct2-int8-v1",
        "src_lang": "en",
        "tgt_lang": "ru",
        "license": "Apache-2.0 / CC-BY-4.0",
    },
}


def _norm_cache_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip())


class LocalTranslator:
    """Fast CPU-only CTranslate2 INT8 translator with bounded LRU+TTL cache and deterministic unload."""

    def __init__(self, cache_size: int = 512, cache_ttl_s: float = 1800.0):
        self.model_key: Optional[str] = None
        self.model_version: str = ""
        self.src_lang: str = "en"
        self.tgt_lang: str = "ru"
        self.kind: Optional[str] = None
        self.translator: Optional[ctranslate2.Translator] = None
        self.sp_src: Optional[spm.SentencePieceProcessor] = None
        self.sp_tgt: Optional[spm.SentencePieceProcessor] = None
        self.load_ms: float = 0.0

        self.cache_size = max(16, int(cache_size))
        self.cache_ttl_s = float(cache_ttl_s)
        self._cache: OrderedDict[tuple, tuple[str, float]] = OrderedDict()
        self.cache_hits: int = 0
        self.cache_misses: int = 0
        self.cache_evictions: int = 0

    @property
    def is_loaded(self) -> bool:
        return self.translator is not None

    def cache_stats(self) -> dict:
        return {
            "entries": len(self._cache),
            "max_entries": self.cache_size,
            "hits": self.cache_hits,
            "misses": self.cache_misses,
            "evictions": self.cache_evictions,
        }

    def load(
        self,
        model_key: str = "opus_en_ru",
        threads: int = 4,
        models_dir: Optional[Path] = None,
    ) -> float:
        self.unload()
        if model_key not in AVAILABLE_MT_MODELS:
            raise ValueError(f"Unknown MT model: {model_key}")
        spec = AVAILABLE_MT_MODELS[model_key]
        base = Path(models_dir) if models_dir else resolve_models_dir()
        mdir = base / "mt" / spec["subdir"]
        if not mdir.exists():
            raise FileNotFoundError(f"MT model directory missing: {mdir}")

        t0 = time.perf_counter()
        self.sp_src = spm.SentencePieceProcessor(model_file=str(mdir / "source.spm"))
        self.sp_tgt = spm.SentencePieceProcessor(model_file=str(mdir / "target.spm"))
        self.translator = ctranslate2.Translator(
            str(mdir),
            device="cpu",
            intra_threads=max(1, int(threads)),
            inter_threads=1,
        )
        self.model_key = model_key
        self.model_version = spec["version"]
        self.src_lang = spec["src_lang"]
        self.tgt_lang = spec["tgt_lang"]
        self.kind = spec["kind"]
        self.translate("Hello.", beam_size=1, use_cache=False)
        self.load_ms = (time.perf_counter() - t0) * 1000.0
        return self.load_ms

    def translate_ex(self, text: str, beam_size: int = 1, use_cache: bool = True) -> tuple[str, float, bool]:
        clean = _norm_cache_text(text)
        if not clean or not self.translator or not self.sp_src or not self.sp_tgt:
            return clean, 0.0, False

        now = time.monotonic()
        cache_key = (clean.lower(), self.src_lang, self.tgt_lang, self.model_key, self.model_version, int(beam_size))
        if use_cache and cache_key in self._cache:
            val, exp = self._cache[cache_key]
            if now < exp:
                self._cache.move_to_end(cache_key)
                self.cache_hits += 1
                return val, 0.0, True
            del self._cache[cache_key]

        self.cache_misses += 1
        t0 = time.perf_counter()
        tokens = self.sp_src.encode(clean, out_type=str) + ["</s>"]
        res = self.translator.translate_batch(
            [tokens],
            beam_size=beam_size,
            max_decoding_length=160,
            no_repeat_ngram_size=3,
        )
        hyp = [t for t in res[0].hypotheses[0] if t not in ("</s>", "<pad>")]
        out = self.sp_tgt.decode(hyp).strip()
        dt_ms = (time.perf_counter() - t0) * 1000.0

        if use_cache:
            self._cache[cache_key] = (out, now + self.cache_ttl_s)
            while len(self._cache) > self.cache_size:
                self._cache.popitem(last=False)
                self.cache_evictions += 1
        return out, dt_ms, False

    def translate(self, text: str, beam_size: int = 1, use_cache: bool = True) -> tuple[str, float]:
        out, dt_ms, _ = self.translate_ex(text, beam_size=beam_size, use_cache=use_cache)
        return out, dt_ms

    def unload(self) -> None:
        self._cache.clear()
        self.cache_hits = 0
        self.cache_misses = 0
        self.cache_evictions = 0
        self.translator = None
        self.sp_src = None
        self.sp_tgt = None
        self.model_key = None
        self.model_version = ""
        self.kind = None
        gc.collect()
