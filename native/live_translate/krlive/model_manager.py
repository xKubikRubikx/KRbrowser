"""On-demand model & native voice runtime manager for KR Translate (4.6.0).

Zero manual technical settings for the user:
- Subtitle models (TinyASR + Silero VAD + OPUS-MT EN->RU INT8): ~101 MB total
- Local voice runtime (slim audio.cpp Vulkan+CPU server, Apache-2.0): ~58 MB zip (~113 MB unpacked)
- Hardware auto-detection selects GigaEdge variant automatically:
    * Vulkan GPU with >= 1024 MB free VRAM -> gigaedge-tts-f16.gguf (198 MB, MIT+Apache-2.0)
    * CPU-only or low VRAM                 -> gigaedge-tts-f32.gguf (292 MB, 3.5x realtime on AVX2 CPU)

Never downloads anything during browser install and never downloads without user consent.
After first download, works 100% offline.
"""
from __future__ import annotations

import gzip
import hashlib
import json
import os
import shutil
import subprocess
import urllib.request
import zipfile
from pathlib import Path
from typing import Callable, Optional

DEFAULT_ROOT = Path(__file__).resolve().parent.parent

OPUS_ZIP_URL = "https://github.com/xKubikRubikx/KRbrowser/releases/download/v4.4.0/kr-live-translate-opus-en-ru-ct2-int8.zip"
OPUS_ZIP_SHA256 = "CCEE163CF5C24D50A25CAF904EED917175D61FCCAFB808E8FB47F6944CA3E0C6"

AUDIOCPP_VULKAN_ZIP_URL = (
    "https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/"
    "audio-v0.9.10-preview-bin-windows-x64-vulkan-portable.zip"
)
GIGAEDGE_BASE_URL = (
    "https://huggingface.co/amx-community/GigaEdge-TTS-GGUF/resolve/main/"
)

GIGAEDGE_FILES = {
    "f16": ("gigaedge-tts-f16.gguf", 180_000_000),  # 198.3 MB
    "f32": ("gigaedge-tts-f32.gguf", 270_000_000),  # 292.1 MB
}

# Keep only slim server runtime binaries (~113 MB instead of ~151 MB; skip cli/gguf tools)
_SLIM_VOICE_BIN_PREFIXES = (
    "audiocpp_server.exe",
    "ggml",
    "vcruntime",
    "msvcp",
    "vcomp",
    "license",
)

MODEL_LICENSES = [
    {
        "component": "TinyASR (en-ru-uk.tzf)",
        "license": "Apache-2.0",
        "source": "https://huggingface.co/TelegramMessenger/TinyASR",
        "size_mb": 31.9,
    },
    {
        "component": "Silero VAD (silero_vad.onnx)",
        "license": "MIT",
        "source": "https://github.com/snakers4/silero-vad",
        "size_mb": 1.9,
    },
    {
        "component": "OPUS-MT EN->RU (Helsinki-NLP, CTranslate2 INT8)",
        "license": "Apache-2.0 / CC-BY-4.0",
        "source": "https://huggingface.co/Helsinki-NLP/opus-mt-en-ru",
        "size_mb": 67.0,
    },
    {
        "component": "audio.cpp + GGML (Vulkan/CPU runtime)",
        "license": "Apache-2.0 / MIT",
        "source": "https://github.com/0xShug0/audio.cpp",
        "size_mb": 57.6,
    },
    {
        "component": "GigaEdge TTS (RU VITS+BERT+RUAccent+SileroStress)",
        "license": "MIT / Apache-2.0",
        "source": "https://huggingface.co/audio-cpp/audio.cpp-gguf",
        "size_mb": 198.3,
    },
]

TINYASR_URLS = {
    "en-ru-uk.tzf": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/en-ru-uk.tzf.gz",
    "silero_vad.onnx": "https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz",
}

_DETECT_CACHE: Optional[dict] = None


def user_base_dir() -> Path:
    local_app = os.environ.get("LOCALAPPDATA", "").strip()
    if local_app:
        return Path(local_app) / "KRbrowser" / "LiveTranslate"
    return DEFAULT_ROOT


def user_models_dir() -> Path:
    env = os.environ.get("KR_LIVE_MODELS_DIR", "").strip()
    if env:
        return Path(env)
    return user_base_dir() / "models"


def user_voice_bin_dir() -> Path:
    env = os.environ.get("KR_LIVE_VOICE_BIN_DIR", "").strip()
    if env:
        return Path(env)
    return user_base_dir() / "voice_bin"


def _has_mt_model(root: Path) -> bool:
    mt = root / "mt" / "opus-mt-en-ru-ct2-int8"
    return (
        (mt / "model.bin").is_file()
        and (mt / "source.spm").is_file()
        and (mt / "target.spm").is_file()
    )


def _has_asr_models(root: Path) -> bool:
    asr = root / "en-ru-uk.tzf"
    vad = root / "silero_vad.onnx"
    return (
        asr.is_file() and asr.stat().st_size > 1_000_000
        and vad.is_file() and vad.stat().st_size > 100_000
    )


def _has_required_models(root: Path) -> bool:
    return _has_asr_models(root) and _has_mt_model(root)


def resolve_models_dir() -> Path:
    candidates = []
    env = os.environ.get("KR_LIVE_MODELS_DIR", "").strip()
    if env:
        candidates.append(Path(env))
    u = user_models_dir()
    if u not in candidates:
        candidates.append(u)
    local_repo = DEFAULT_ROOT / "models"
    if local_repo not in candidates:
        candidates.append(local_repo)
    dev_lt = Path(r"D:\Project\KRLiveTranslate\models")
    if dev_lt not in candidates:
        candidates.append(dev_lt)
    for c in candidates:
        if _has_required_models(c):
            return c
    for c in candidates:
        if _has_mt_model(c):
            return c
    return u


def resolve_bin_dir() -> Path:
    env = os.environ.get("KR_LIVE_BIN_DIR", "").strip()
    if env and (Path(env) / "tinyasr.dll").is_file():
        return Path(env)
    local_bin = DEFAULT_ROOT / "bin"
    if (local_bin / "tinyasr.dll").is_file():
        return local_bin
    here = Path(__file__).resolve().parent.parent / "bin"
    if (here / "tinyasr.dll").is_file():
        return here
    return local_bin


def resolve_voice_bin_dir() -> Optional[Path]:
    candidates = []
    env = os.environ.get("KR_LIVE_VOICE_BIN_DIR", "").strip()
    if env:
        candidates.append(Path(env))
    candidates.append(user_voice_bin_dir())
    candidates.append(DEFAULT_ROOT / "voice_bin")
    candidates.append(Path(r"D:\Project\KRLiveVoice\bin\vulkan"))
    for c in candidates:
        if (c / "audiocpp_server.exe").is_file() and (c / "ggml.dll").is_file():
            return c
    return None


def resolve_gigaedge_model(precision: str = "f16") -> Optional[Path]:
    fname, min_bytes = GIGAEDGE_FILES.get(precision, GIGAEDGE_FILES["f16"])
    candidates = []
    env = os.environ.get("KR_LIVE_VOICE_MODELS_DIR", "").strip()
    if env:
        candidates.append(Path(env))
    candidates.append(user_models_dir() / "GigaEdge-TTS-GGUF")
    candidates.append(DEFAULT_ROOT / "models" / "GigaEdge-TTS-GGUF")
    candidates.append(Path(r"D:\Project\KRLiveVoice\models\GigaEdge-TTS-GGUF"))
    for c in candidates:
        p = c / fname
        if p.is_file() and p.stat().st_size >= min_bytes:
            return p
    return None


def detect_voice_hardware(bin_dir: Optional[Path] = None) -> dict:
    """Automatically detect best backend & GigaEdge precision with zero user config."""
    global _DETECT_CACHE
    if _DETECT_CACHE is not None and bin_dir is None:
        return dict(_DETECT_CACHE)

    bdir = bin_dir or resolve_voice_bin_dir()
    backend = "cpu"
    precision = "f32"
    gpu_name = ""
    free_vram_mb = 0

    if bdir and (bdir / "audiocpp_server.exe").is_file():
        try:
            proc = subprocess.run(
                [str(bdir / "audiocpp_server.exe"), "--list-devices", "--json"],
                cwd=str(bdir),
                capture_output=True,
                text=True,
                timeout=8,
                creationflags=subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0,
            )
            txt = (proc.stdout or "").strip()
            jstart = txt.find("{")
            if jstart >= 0:
                parsed = json.loads(txt[jstart:])
                devs = parsed.get("devices", []) if isinstance(parsed, dict) else parsed
                best_vk = None
                for d in devs:
                    if str(d.get("backend", "")).lower() == "vulkan" and str(d.get("type", "")).lower() == "gpu":
                        mem = d.get("memory") or {}
                        free_mb = int(mem.get("free_bytes", 0)) // (1024 * 1024)
                        tot_mb = int(mem.get("total_bytes", 0)) // (1024 * 1024)
                        eff_free = free_mb if free_mb > 0 else tot_mb
                        if best_vk is None or eff_free > best_vk[0]:
                            best_vk = (eff_free, str(d.get("description") or d.get("name") or "Vulkan GPU"))
                if best_vk and best_vk[0] >= 1024:
                    backend = "vulkan"
                    precision = "f16"
                    free_vram_mb = best_vk[0]
                    gpu_name = best_vk[1]
        except Exception:
            pass

    # If the opposite precision GGUF is already downloaded locally and preferred isn't,
    # still prefer optimal on-demand; if already present on disk we can also use F16 on CPU cleanly.
    res = {
        "backend": backend,
        "precision": precision,
        "gpu_name": gpu_name,
        "free_vram_mb": free_vram_mb,
    }
    if bdir is not None:
        _DETECT_CACHE = dict(res)
    return res


def check_models() -> dict:
    mdir = resolve_models_dir()
    missing: list[str] = []
    if not (mdir / "en-ru-uk.tzf").is_file():
        missing.append("en-ru-uk.tzf")
    if not (mdir / "silero_vad.onnx").is_file():
        missing.append("silero_vad.onnx")
    if not _has_mt_model(mdir):
        missing.append("opus-mt-en-ru-ct2-int8")
    return {
        "ready": len(missing) == 0,
        "asr_ready": _has_asr_models(mdir),
        "mt_ready": _has_mt_model(mdir),
        "models_dir": str(mdir),
        "bin_dir": str(resolve_bin_dir()),
        "missing": missing,
        "total_download_mb": 101,
        "licenses": MODEL_LICENSES,
    }


def check_voice_models() -> dict:
    vbin = resolve_voice_bin_dir()
    hw = detect_voice_hardware(vbin)
    pref_prec = hw["precision"]
    model_path = resolve_gigaedge_model(pref_prec) or resolve_gigaedge_model("f16") or resolve_gigaedge_model("f32")
    missing = []
    est_mb = 0
    if vbin is None:
        missing.append("voice_runtime")
        est_mb += 58
    if model_path is None:
        missing.append(GIGAEDGE_FILES[pref_prec][0])
        est_mb += 198 if pref_prec == "f16" else 292
    sub_st = check_models()
    if not sub_st["ready"]:
        est_mb += 101
    return {
        "voice_ready": vbin is not None and model_path is not None,
        "runtime_ready": vbin is not None,
        "model_ready": model_path is not None,
        "voice_bin_dir": str(vbin) if vbin else "",
        "model_path": str(model_path) if model_path else "",
        "backend": hw["backend"],
        "precision": pref_prec,
        "gpu_name": hw["gpu_name"],
        "missing": missing,
        "download_estimate_mb": max(est_mb, 0),
    }


def _download_file(
    url: str,
    dest: Path,
    on_progress: Callable[[int, int], None],
    expected_sha256: str = "",
) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": "KRbrowser-LiveTranslate/4.6"})
    h = hashlib.sha256() if expected_sha256 else None
    with urllib.request.urlopen(req, timeout=90) as resp:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        with open(tmp, "wb") as f:
            while True:
                chunk = resp.read(262144)
                if not chunk:
                    break
                f.write(chunk)
                if h is not None:
                    h.update(chunk)
                done += len(chunk)
                on_progress(done, total)
    if h is not None and h.hexdigest().upper() != expected_sha256.upper():
        try:
            tmp.unlink(missing_ok=True)
        except Exception:
            pass
        raise RuntimeError(f"SHA-256 verification failed for {dest.name}")
    os.replace(tmp, dest)


def ensure_models(
    on_progress: Optional[Callable[[int, str], None]] = None,
    need_asr: bool = True,
    need_mt: bool = True,
) -> Path:
    """Ensure required subtitle/MT models exist locally, downloading only missing parts."""
    mdir = resolve_models_dir()
    asr_ok = (not need_asr) or _has_asr_models(mdir)
    mt_ok = (not need_mt) or _has_mt_model(mdir)
    if asr_ok and mt_ok:
        if on_progress:
            on_progress(100, "ready")
        return mdir

    dest_dir = user_models_dir()
    dest_dir.mkdir(parents=True, exist_ok=True)

    # 1. TinyASR + Silero VAD (~33.8 MB -> 0..35%)
    if need_asr and not _has_asr_models(dest_dir):
        for idx, (fname, url) in enumerate(TINYASR_URLS.items()):
            target = dest_dir / fname
            if target.is_file() and target.stat().st_size > 100_000:
                continue
            base_pct = 4 if idx == 0 else 30
            span_pct = 25 if idx == 0 else 5
            if on_progress:
                on_progress(base_pct, f"Загрузка {fname}")
            if url.endswith(".gz"):
                gz_file = target.with_suffix(target.suffix + ".gz")
                _download_file(
                    url,
                    gz_file,
                    lambda done, total, bp=base_pct, sp=span_pct, fn=fname: (
                        on_progress(bp + int(sp * min(1.0, done / max(1, total))), f"Загрузка {fn}")
                        if on_progress and total > 0
                        else None
                    ),
                )
                tmp_out = target.with_suffix(target.suffix + ".part")
                with gzip.open(gz_file, "rb") as src_f, open(tmp_out, "wb") as dst_f:
                    shutil.copyfileobj(src_f, dst_f, length=262144)
                os.replace(tmp_out, target)
                try:
                    gz_file.unlink(missing_ok=True)
                except Exception:
                    pass
            else:
                _download_file(
                    url,
                    target,
                    lambda done, total, bp=base_pct, sp=span_pct, fn=fname: (
                        on_progress(bp + int(sp * min(1.0, done / max(1, total))), f"Загрузка {fn}")
                        if on_progress and total > 0
                        else None
                    ),
                )

    # 2. OPUS-MT EN->RU INT8 (~67 MB zip with SHA-256 verification -> 36..98%)
    if need_mt and not _has_mt_model(dest_dir):
        mt_root = dest_dir / "mt"
        mt_dir = mt_root / "opus-mt-en-ru-ct2-int8"
        mt_root.mkdir(parents=True, exist_ok=True)
        zip_file = mt_root / "opus-mt-en-ru-ct2-int8.zip"
        if on_progress:
            on_progress(38, "Загрузка переводчика EN→RU")
        _download_file(
            OPUS_ZIP_URL,
            zip_file,
            lambda done, total: (
                on_progress(38 + int(52 * min(1.0, done / max(1, total))), "Загрузка переводчика EN→RU")
                if on_progress and total > 0
                else None
            ),
            expected_sha256=OPUS_ZIP_SHA256,
        )
        if on_progress:
            on_progress(92, "Распаковка переводчика")
        tmp_extract = mt_root / "_extract_tmp"
        if tmp_extract.exists():
            shutil.rmtree(tmp_extract, ignore_errors=True)
        with zipfile.ZipFile(zip_file, "r") as zf:
            for member in zf.infolist():
                norm = Path(member.filename)
                if norm.is_absolute() or ".." in norm.parts:
                    raise RuntimeError(f"Unsafe archive entry: {member.filename}")
            zf.extractall(tmp_extract)
        extracted_dir = tmp_extract / "opus-mt-en-ru-ct2-int8"
        if not (extracted_dir / "model.bin").is_file():
            raise RuntimeError("OPUS-MT archive missing model.bin")
        if mt_dir.exists():
            shutil.rmtree(mt_dir, ignore_errors=True)
        extracted_dir.rename(mt_dir)
        shutil.rmtree(tmp_extract, ignore_errors=True)
        try:
            zip_file.unlink(missing_ok=True)
        except Exception:
            pass

    if on_progress:
        on_progress(100, "ready")
    return dest_dir


def ensure_voice_models(
    on_progress: Optional[Callable[[int, str], None]] = None,
) -> tuple[Path, Path, str]:
    """Download slim audio.cpp runtime + optimal GigaEdge GGUF automatically.

    Returns (voice_bin_dir, gigaedge_model_path, backend_name).
    """
    global _DETECT_CACHE

    # 1. Ensure slim native audio.cpp Vulkan+CPU runtime (~57.6 MB zip -> 0..30%)
    vbin = resolve_voice_bin_dir()
    if vbin is None:
        target_bin = user_voice_bin_dir()
        stage = target_bin.parent / "voice_bin_staging"
        if stage.exists():
            shutil.rmtree(stage, ignore_errors=True)
        stage.mkdir(parents=True, exist_ok=True)
        zip_path = stage / "audiocpp.zip"
        if on_progress:
            on_progress(4, "Загрузка голосового движка…")
        _download_file(
            AUDIOCPP_VULKAN_ZIP_URL,
            zip_path,
            lambda done, total: (
                on_progress(4 + int(22 * min(1.0, done / max(1, total))), "Загрузка голосового движка…")
                if on_progress and total > 0
                else None
            ),
        )
        if on_progress:
            on_progress(27, "Распаковка голосового движка…")
        with zipfile.ZipFile(zip_path, "r") as zf:
            for member in zf.infolist():
                if member.is_dir():
                    continue
                base_name = Path(member.filename).name
                low = base_name.lower()
                if not low or not any(low.startswith(pref) for pref in _SLIM_VOICE_BIN_PREFIXES):
                    continue
                if ".." in Path(member.filename).parts:
                    raise RuntimeError(f"Unsafe zip member: {member.filename}")
                with zf.open(member, "r") as src, open(stage / base_name, "wb") as dst:
                    shutil.copyfileobj(src, dst)
        try:
            zip_path.unlink(missing_ok=True)
        except Exception:
            pass
        if not (stage / "audiocpp_server.exe").is_file():
            raise RuntimeError("Voice runtime archive missing audiocpp_server.exe")
        if target_bin.exists():
            shutil.rmtree(target_bin, ignore_errors=True)
        stage.rename(target_bin)
        vbin = target_bin
        _DETECT_CACHE = None

    # 2. Auto-detect GPU Vulkan vs CPU AVX2 to select optimal GigaEdge GGUF
    hw = detect_voice_hardware(vbin)
    backend = hw["backend"]
    precision = hw["precision"]

    # Reuse already-present GigaEdge GGUF if exact match exists (or fallback to any valid GigaEdge)
    model_path = resolve_gigaedge_model(precision)
    if model_path is None:
        # If user already has f16 locally and we're on CPU (or vice versa), reuse it to avoid double download
        alt = resolve_gigaedge_model("f16" if precision == "f32" else "f32")
        if alt is not None:
            model_path = alt

    if model_path is None:
        fname, min_bytes = GIGAEDGE_FILES[precision]
        dest_model = user_models_dir() / "GigaEdge-TTS-GGUF" / fname
        url = GIGAEDGE_BASE_URL + fname
        if on_progress:
            on_progress(32, "Загрузка русской голосовой модели GigaEdge…")
        _download_file(
            url,
            dest_model,
            lambda done, total: (
                on_progress(
                    32 + int(65 * min(1.0, done / max(1, total))),
                    "Загрузка русской голосовой модели GigaEdge…",
                )
                if on_progress and total > 0
                else None
            ),
        )
        if not dest_model.is_file() or dest_model.stat().st_size < min_bytes:
            raise RuntimeError(f"Downloaded model {fname} appears incomplete")
        model_path = dest_model

    if on_progress:
        on_progress(100, "Готово")
    return vbin, model_path, backend
