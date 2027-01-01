# Third-Party Notices & Attribution / Сторонние компоненты и лицензии

KRbrowser's own source code in this repository is licensed under the [MIT License](LICENSE).
KRbrowser builds upon, bundles, or downloads on demand the following open-source software, models, and datasets, each governed by its own license:

---

## Core Browser Engine & Bundled Components

| Component | Version / Scope | License | Source / Notes |
|---|---|---|---|
| **Chromium** | `159.0.8154.107` (browser engine) | BSD-3-Clause & third-party notices | https://www.chromium.org/ · Full credits in `chrome://credits` and `LICENSE-Chromium.txt` in releases |
| **sing-box** | `1.14.9` (bundled in `Application/KRNet/`) | GNU GPL-3.0-or-later | https://github.com/SagerNet/sing-box/tree/v1.14.9 · License in `Application/KRNet/LICENSE` |
| **EasyList & EasyPrivacy** | Derived native domain & cosmetic lists (`native/filters/`) | CC BY-SA 3.0 Unported / GPL-3.0 | https://easylist.to/ · Attribution in `native/filters/data/attribution.json` and `Application/licenses/KRShield/` |
| **FFmpeg** | Bundled in `Application/Media/` (Media Hunter & Media Studio) | LGPL / GPL | https://ffmpeg.org/ · License in `Application/Media/LICENSE-ffmpeg.txt` |
| **yt-dlp** | Bundled in `Application/Media/` (Media Hunter) | Unlicense | https://github.com/yt-dlp/yt-dlp |
| **Dark Reader** | `4.9.135` (`app/kr/`) | MIT | https://github.com/darkreader/darkreader |

---

## KR Translate (On-Demand Local Speech, Translation & Voiceover Models)

These components are **not bundled in the browser installer** and are downloaded only on explicit user consent when activating local subtitles or local neural voiceover:

| Component | Artifact / Scope | License | Source |
|---|---|---|---|
| **TinyASR** | `tinyasr.dll` (bundled native engine) & `en-ru-uk.tzf` (on-demand ASR model) | Apache-2.0 | https://github.com/dkaraush/tinyasr · https://huggingface.co/TelegramMessenger/TinyASR |
| **Silero VAD** | `silero_vad.onnx` (on-demand voice activity detector) | MIT | https://github.com/snakers4/silero-vad |
| **OPUS-MT EN→RU** | `Helsinki-NLP/opus-mt-en-ru` (quantized INT8 on-demand translation model) | CC BY 4.0 | https://huggingface.co/Helsinki-NLP/opus-mt-en-ru |
| **CTranslate2** | On-demand CPU inference runtime for OPUS-MT INT8 | MIT | https://github.com/OpenNMT/CTranslate2 |
| **audio.cpp + GGML** | On-demand native C++ Vulkan/CPU TTS runtime (`audiocpp_server.exe`, `ggml*.dll`) | Apache-2.0 / MIT | https://github.com/0xShug0/audio.cpp |
| **GigaEdge TTS** | On-demand Russian neural voiceover model (VITS+BERT + RUAccent + Silero Stress, male & female voices) | MIT / Apache-2.0 | https://huggingface.co/audio-cpp/audio.cpp-gguf |
| **Python Embeddable** | Official Windows x64 embeddable runtime (downloaded on demand only if Python is absent) | PSF License 2.0 | https://www.python.org/ |

---

## Astronomical Textures & Visual Assets

| Asset | Location | License | Source |
|---|---|---|---|
| **Solar System Scope 2K Textures** (Earth, Mars, Saturn, Sun, clouds & rings; derived from NASA Visible Earth / Viking / MOLA / Cassini / SDO) | `app/kr/textures/` | CC BY 4.0 | https://www.solarsystemscope.com/textures/ · Full details in [app/kr/textures/ATTRIBUTION.txt](app/kr/textures/ATTRIBUTION.txt) |
| **NASA Visible Earth & three.js Earth Specular Map** | `app/kr/textures/` | Public Domain / MIT | https://visibleearth.nasa.gov/ · https://github.com/mrdoob/three.js |

---

## Development & Test Dependencies (Not Distributed in Releases)

- **playwright-core** (`^1.66.0`, Apache-2.0) — automated E2E verification scripts in `native/`.
- **sharp** (`^0.35.6`, Apache-2.0 / libvips LGPL) — icon & screenshot tooling.
- **WiX Toolset** (`5.0.2`, MS-RL) — per-user Windows MSI packaging.
