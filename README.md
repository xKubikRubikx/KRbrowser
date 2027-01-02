<div align="center">

<img src="app/kr/128.png" alt="KRbrowser Logo" width="88" height="88" />

# KRbrowser 4.7 · Dark Liquid Matte

**Your Internet. Your Rules.** · **Твой интернет. Твои правила.**

[![Version](https://img.shields.io/badge/Version-4.7.0-D8A95A?style=for-the-badge)](https://github.com/xKubikRubikx/KRbrowser/releases/latest)
[![Edition](https://img.shields.io/badge/KR%20Translate-Local%20Voice%20%2B%20Subs-3AAFA1?style=for-the-badge)](#-english)
[![Design](https://img.shields.io/badge/Design-Dark%20Liquid%20Matte-1A1D24?style=for-the-badge)](#-english)
[![Chromium](https://img.shields.io/badge/Chromium-159.0.8154.107-232730?style=for-the-badge)](https://www.chromium.org/)
[![Platform](https://img.shields.io/badge/Windows-x64-0D1016?style=for-the-badge)](https://github.com/xKubikRubikx/KRbrowser/releases/latest)
[![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20RU%20%2B%2050%2B-6E7AF2?style=for-the-badge)](#-english)
[![License](https://img.shields.io/badge/License-MIT-3AAFA1?style=for-the-badge)](LICENSE)

[**🇬🇧 English**](#-english) · [**🇷🇺 Русский**](#-русский) · [**⚡ Benchmarks**](#-performance-400--450) · [**⬇ Download / Скачать v4.7.0**](https://github.com/xKubikRubikx/KRbrowser/releases/latest)

<br />

<img src="docs/screenshots/03-saturn.png" alt="KRbrowser 4.6 Dark Liquid Matte — Saturn 2K" width="960" />

</div>

---

## 🇬🇧 English

**KRbrowser 4.7** is an independent desktop web browser for Windows x64 by **Kubik Rubik**, built directly on **Chromium 159** (`proprietary_codecs = true`, H.264/AAC/VP9/AV1/Opus) with the native **Dark Liquid Matte** interface, **Media Hunter 2.0** (adaptive multi-connection HTTP downloading up to 4.6× faster on per-socket capped CDNs, parallel HLS/DASH engine with retry/backoff, disk-backed OPFS streaming, ephemeral single-domain session cookies for authorized video downloads, and full Suno/TikTok/VK preservation), **KR Translate — unified wave capsule with 100% local neural Russian voiceover (`GigaEdge TTS`, Auto / Cloud / On-Device, Male / Female, smart subtitle pre-synthesis + real-time audio fallback on ANY site, local files, live streams, Split View & KR Dock)** alongside **100% local real-time subtitles (`TinyASR AVX2 + OPUS-MT INT8`) and opt-in cloud voiceover**, **KR Dock universal sidebar for web apps with optional automatic link routing** (Telegram, WhatsApp, VK, Discord, ChatGPT, Gemini, Gmail, Yandex Mail & any site on real `WebContents`), adaptive world-matched capsule chrome, 2K NASA planetary worlds, **built-in VPN client (`KRNet`, requires your own server or subscription)**, Zero-RAM native ad blocking (`KRShield`), native anti-fingerprinting, **tactile Paper Notebook side panel with local media attachments**, **local offline KR Media Studio (audio/video trimmer & converter)**, Quick Extensions Toggle, adaptive EN/RU localization, and instant 1-click text translation.

Zero Google telemetry, no forced browser accounts, no ads, and no AI clutter in the omnibox — engineered to match and outperform stock Google Chrome on multi-tab memory efficiency, closed-tab memory release, and video CPU usage while keeping 100% of the approved Dark Liquid Matte visuals and security.

### ⬇ Quick Download

Head to [**Releases → v4.7.0**](https://github.com/xKubikRubikx/KRbrowser/releases/latest) and choose your package:
- **`KRbrowser-Setup-4.7.0-x64.exe`** *(recommended)* — single-file Windows x64 installer in Dark Liquid Matte style:
  - automatically adapts to your Windows language (Russian on Russian Windows, English on English and all other Windows locales);
  - requires no administrator rights;
  - seamlessly upgrades from `4.6.x` / `4.5.x` / `4.4.0` / `4.3.x` / `4.2.0` / `4.1.x` / `4.0.0` / `3.2.x` while preserving your `Data` profile, passwords, history, bookmarks, speed dial, extensions, and VPN;
  - never hijacks your default browser without permission;
  - supports custom install paths and clean Windows uninstall.
- **`KRbrowser-Portable-4.7.0-x64.zip`** — portable build with a self-contained `Data` folder next to `KRbrowser.exe`.

> [!NOTE]
> Binaries are not signed with a commercial Authenticode EV certificate (self-signed certificates are intentionally never installed into Windows), so Windows SmartScreen may show an "Unknown publisher" prompt on first launch. Click **More info → Run anyway**. Always verify downloads against [SHA256.txt](https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/SHA256.txt).

---

### ⚡ Performance (`4.0.0 → 4.5.0`)

Real-world benchmarks measured on Windows x64 (Xeon E5-2667 v4, 32 GB RAM, RTX 5060 Ti, 100 Hz) using `native/perf-bench.cjs` with full hardware acceleration, sandbox, Site Isolation, KRShield, KR Translate, KR Dock, Notebook, and Dark Liquid Matte enabled (no `EmptyWorkingSet` tricks). Full methodology & per-process breakdown: [**PERFORMANCE_REPORT.md**](PERFORMANCE_REPORT.md).

| Metric | KRbrowser 4.0.0 | KRbrowser 4.1.0 | **KRbrowser 4.5.0** | Google Chrome 159 | Change (`4.5.0` vs `4.0.0`) |
|---|---:|---:|---:|---:|---:|
| **Cold start (`chrome.exe`, median)** | `6035 ms` | `1491 ms` | **`584 ms`** | `530 ms` | **`-90.3%`** (`10×` faster) |
| **Warm start (`chrome.exe`, median)** | `891 ms` | `554 ms` | **`580 ms`** | `454 ms` | **`-34.9%`** |
| **1 tab NTP — Private RAM (procs)** | `685.2 MB (15)` | `557.4 MB (11)` | **`420.9 MB (9)`** | `439.2 MB (14)` | **`-38.6%`** (lighter than Chrome) |
| **10 tabs — Private RAM** | `893.3 MB` | `757.0 MB` | **`730.4 MB`** | `711.4 MB` | **`-18.2%`** (`-162.9 MB`) |
| **30 tabs — Private RAM** | `1690.1 MB` | `1364.0 MB` | **`1280.9 MB`** | `1353.8 MB` | **`-24.2%`** (`-72.9 MB` vs Chrome) |
| **50 tabs (burst) — Private RAM** | `2455.7 MB` | `1984.7 MB` | **`1900.7 MB`** | `1915.5 MB` | **`-22.6%`** (lighter than Chrome) |
| **After closing 40 tabs — Private RAM (procs)** | `1306.1 MB (32)` | `745.7 MB (19)` | **`709.7 MB (20)`** | `762.6 MB (23)` | **`-45.7%`** (`-52.9 MB` vs Chrome) |
| **Minimized browser — Private RAM** | `659.2 MB` | `497.7 MB` | **`365.1 MB`** | `431.1 MB` | **`-44.6%`** (`-66.0 MB` vs Chrome) |
| **1080p video — Private RAM / CPU** | `653.2 MB / 10.35%` | `461.7 MB / 1.17%` | **`437.7 MB / 1.48%`** | `489.6 MB / 0.31%` | **`-33.0% RAM` / `-85.7% CPU`** |
| **4K video — Private RAM / CPU / dropped** | `729.5 MB / 1.48% / 0` | `581.6 MB / 0.58% / 0` | **`565.1 MB / 0.78% / 0`** | `642.9 MB / 2.03% / 0` | **`-22.5% RAM` / `-47.3% CPU`** |
| **Audio + Media Hunter hover — RAM / CPU** | `537.9 MB / 2.57%` | `392.8 MB / 0.49%` | **`386.7 MB / 0.68%`** | `473.0 MB / 0.97%` | **`-28.1% RAM` / `-73.5% CPU`** |
| **Fresh profile disk growth (12 s idle)** | `71.10 MB` | `14.14 MB` | **`14.16 MB`** | `15.28 MB` | **`-80.1%`** (smaller than Chrome) |
| **Leftover processes after clean exit** | `0` | `0` | **`0`** | `0` | `0` leaks |

**What powers 4.5.0:** Zero-RAM Blink-native `.rodata` cosmetic filter (0 heap bytes per tab for all 12,805 selectors), production Chromium variations handling (eliminates 10 zombie keep-alive renderers), Adaptive Memory Saver + lazy session restore, lazy KR Dock & KR Translate (`0` background processes when off), per-world lazy WebGL shaders with timer-paced VSync and full hidden-tab GPU disposal, cached Views `cc::PaintShader` gradients, lazy `KRNet.exe`, and zero-allocation Media Hunter subresource filtering.

---

### ✨ KRbrowser 4.6 · Dark Liquid Matte Gallery

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/16-kr-translate-menu.png" alt="KR Translate 4.6 — Local Neural Voiceover & Subtitles Menu" />
      <p align="center"><b>KR Translate 4.6 · Local Neural Voiceover (New in 4.6)</b> · Auto / Cloud / On-Device engine &amp; Male / Female voice on <b>any site or local video</b></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/17-kr-translate-subtitles.png" alt="KR Live Translate — Local Real-Time Subtitles" />
      <p align="center"><b>KR Live Translate · 100% Local Subtitles</b> · real-time Russian captions on CPU (TinyASR AVX2 + OPUS-MT INT8) in a translucent Dark Liquid Matte overlay</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/18-kr-translate-settings.png" alt="KR Translate Subtitle Settings with Live Preview" />
      <p align="center"><b>Subtitle Settings &amp; Live Preview</b> · customize font size, colors, opacity, width, lines, drag-position &amp; auto-hide with instant preview</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/08-control-center.png" alt="Control Center — Search, Translation & Settings" />
      <p align="center"><b>Control Center (15 sections)</b> · unified <code>kr://settings</code>, search engine picker, KR Translate controls &amp; ECDSA signed updates</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/13-kr-dock.png" alt="KR Dock — Universal Sidebar Web Apps" />
      <p align="center"><b>KR Dock · Native Sidebar Web Apps</b> · Telegram, ChatGPT, VK, Gmail &amp; any site on real <code>WebContents</code> with crisp native vector icons</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/14-notebook.png" alt="KR Tactile Paper Notebook" />
      <p align="center"><b>KR Notebook · Tactile Paper Side Panel</b> · inline clickable links, checklists, sheet tabs with <code>×</code> &amp; local disk media attachments</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/15-media-studio.png" alt="KR Media Studio — Offline Video & Audio Trimmer" />
      <p align="center"><b>KR Media Studio · 100% Offline Trimmer</b> · built-in FFmpeg waveform editor for MP4, MP3, M4A, WAV &amp; GIF with zero uploads</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/05-tabs-frame.png" alt="Native Dark Liquid Matte Frame and Capsule Tabs" />
      <p align="center"><b>Native Capsule Chrome</b> · centered tab favicons, floating omnibox, KR Translate wave pill, Notebook &amp; KR Dock toggles</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/11-media-hunter.png" alt="Media Hunter Video & Audio Downloader" />
      <p align="center"><b>Media Hunter</b> · floating Glass download menu on videos &amp; audio tracks (up to 4K/8K MP4, pure MP3, DASH/HLS)</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/01-earth.png" alt="Earth 2K — Dark Liquid Matte" />
      <p align="center"><b>Earth 2K</b> · continents, drifting clouds, night lights &amp; auto Ice accent</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/04-singularity.png" alt="Singularity Black Hole" />
      <p align="center"><b>Singularity</b> · black hole with gravitational lensing &amp; indigo accent</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/12-sun.png" alt="Sun 2K Plasma" />
      <p align="center"><b>Sun 2K</b> · dynamic solar plasma, prominences &amp; corona</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/06-personalization.png" alt="Personalization Settings" />
      <p align="center"><b>Personalization</b> · 3D worlds, graphics quality tiers, auto-accent &amp; opacity</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/10-worlds.png" alt="Cosmic Worlds Picker" />
      <p align="center"><b>Cosmic Worlds Picker</b> · 9 orbital scenes with instant world dock switching</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/07-vpn.png" alt="Built-in VPN KRNet" />
      <p align="center"><b>Built-in VPN (KRNet)</b> · VLESS Reality, Hysteria2, Trojan, SS, VMess &amp; Kill Switch</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/09-privacy.png" alt="Privacy & Anti-Fingerprinting Shield" />
      <p align="center"><b>Privacy &amp; Shield</b> · 3 anti-fingerprinting tiers, 97k ad-block domains &amp; GPC</p>
    </td>
  </tr>
</table>

---

### 🌟 Key Features

#### 1. Dark Liquid Matte Native Design (Chromium Views / Skia)
- **Adaptive native capsule chrome:** Matte obsidian top frame (`#0B0D11`), sculpted capsule active tab with reflected edge harmonized to the active planet accent, calm readable inactive tabs, refined floating omnibox, isometric 3D KR Cube brand icon, clean toolbar pills (`VPN`, `✦ KR`), and Bookmarks Bar visible on all tabs by default (toggleable via `Ctrl+Shift+B` or Settings).
- **Refined Start Page & Speed Dial:** Crisp responsive typography, unified search capsule with engine divider & vector arrow submit button, quick bottom-right **World Dock** (`< Saturn >`), matte glass Speed Dial tiles with automatic 4-column layout (plus dense compact mode for 100+ tiles), folders, drag-and-drop, and custom icons.
- **2K NASA 3D Worlds (100% offline in `resources.pak`):** WebGL **Saturn** (enhanced swirling cloud bands, multi-layer Cassini rings, shadows & moon), **Earth** (continents, drifting clouds, Black Marble city lights & thin atmosphere), **Mars** (2K crater/canyon relief & dusty horizon), **Singularity** (black hole with Einstein lensing), **Sun** (2K plasma & prominences), **Eclipse**, **Frozen Space**, **Deep Space**, **Minimal**, and custom wallpapers. Includes **3 graphics quality tiers** (`Eco / Balanced / Ultra`), **automatic planet-matched UI accent**, and **0% GPU pause** in hidden tabs.

#### 2. Adaptive Localization (EN / RU + Full Chromium Multi-Language)
- **Automatic Windows language detection on first launch:** Russian Windows starts in **Russian**; English and all other unsupported Windows locales start in **English** with zero mixed-language UI.
- **Unified across every component:** Start Page, 15-section Control Center, KR Dock, Notebook, Media Studio, VPN panel, Media Hunter, 1-click translator, native menus, notifications, `Setup.exe`, silent auto-updater, and launcher share one extensible localization system.
- **Manual switching & 50+ Chromium locales:** Switch between **Automatic (Windows language)**, **Russian**, and **English** in `kr://settings` → **Languages** with a 1-click restart button, while keeping all 50+ native Chromium `.pak` locales in `chrome://settings/languages`.

#### 3. Built-in VPN Client `KRNet` (`sing-box 1.14.9`)
- **Bring your own server or subscription:** `KRNet` is a built-in VPN **client** — no free or bundled proxy servers are included; connect your own VPN server link or subscription.
- **Self-contained single-file engine:** No `.NET Runtime` required; applies strictly inside KRbrowser without touching Windows network settings.
- **Subscriptions & Protocols:** V2Ray/Base64, Sing-box JSON & Clash/Mihomo YAML subscriptions; **VLESS Reality**, **Hysteria2** (including `mport`), **Trojan**, **Shadowsocks**, **VMess**, SOCKS5/HTTP.
- **Leak Protection:** Tunnel ping, 1-click country switching, domain split-routing, **Fail-Closed Kill Switch**, encrypted DoH DNS, WebRTC leak protection (`disable_non_proxied_udp`), and Windows DPAPI encrypted key storage.

#### 4. Native Privacy, Security & Ad Blocking
- **KR Privacy Shield (native in Blink/Chromium):** 3 tiers (**Standard / Enhanced / Maximum Privacy**) + per-site exceptions, deterministic per-site Canvas/Audio/WebGL farbling (keeps GPU & WebRTC calls working), GPU renderer masking, hardware/font standardization, and Global Privacy Control (`Sec-GPC: 1`).
- **KRShield Ad Blocker:** Native network filter (97,073 EasyList/EasyPrivacy domains) + cached Blink cosmetics + 1-click site allowlist.
- **Google-Independent & Hardened:** Google telemetry, browser sign-in, Chrome AI clutter, and post-exit background processes are disabled while keeping Chromium's sandbox, Safe Browsing, TLS certificate checks, automatic broken-bookmarks recovery on startup, and full Chrome Web Store compatibility.

#### 5. Media Hunter, Translation & Everyday Productivity
- **Media Hunter (Video & Audio):** Unobtrusive floating **`↓`** / **`♪`** Glass pill on videos and audio players in feeds (auto-fades after 1.6 s of mouse inactivity, expandable on hover, hideable per site) + toolbar `↓ HD`. Supports direct MP4/WebM/MP3/M4A/FLAC/WAV/OGG, full unencrypted DASH/HLS audio assembly (including initialization segment & automatic fragment recovery for VK/`okcdn.ru`), and `yt-dlp` + `FFmpeg` up to 4K/8K MP4 or pure MP3 while strictly honoring VPN & Kill Switch.
- **Suno Integration:** Hover a song or the bottom player and choose **Audio → Download MP3 · yadown.ru** (sends only the canonical public song URL without query parameters or cookies; use for tracks you have permission to download).
- **KR Dock — Native Sidebar Web Apps:** Keep Telegram Web, WhatsApp Web, VK, Discord, ChatGPT, Google Gemini, Gmail, Yandex Mail, or **any custom website** in a dedicated Dark Liquid Matte sidebar powered by real Chromium `content::WebContents` (never `iframe`). Independent from regular tabs and Split View, with **optional automatic link routing** (opening matching links directly in your pinned Dock app while keeping OAuth popups, explicit downloads, Ctrl/middle-click, and external redirects safe), crisp native vector header controls, 1-click toolbar toggle, **built-in KR Translate wave button**, **full Smart Layout + 1-click Selection Translate + Media Hunter support inside sidebar apps**, **true full-monitor video fullscreen** (`Esc` to snap back), per-app **Mobile / Desktop** view switching, per-app **Zoom (`50%–150%` via `Ctrl +` / `Ctrl −` / `Ctrl 0` & `Ctrl + Mouse Wheel`)**, full Cookies/OAuth/Web Notifications/file upload support, left/right placement, Push/Overlay modes, drag-reorder, per-app saved width, strict lazy init (`0` apps loaded at startup), and Active/Eco/Unload lifecycle modes. Technical report: [KR_DOCK_REPORT.md](KR_DOCK_REPORT.md).
- **Tactile Paper Notebook (Side Panel):** Click the notepad+pencil icon next to `← → ↻` to slide out a live paper notepad that follows you across all tabs (`0 MB` RAM when closed). Powered by **IndexedDB + atomic disk backup** (`<Profile>\KRNotesMedia\notebook-backup.json`) with conflict-safe multi-window sync and explicit storage-error protection (warning banner + 1-click JSON export & backup restore). Features **Dark Moleskine** (default) & **Warm Cream** paper themes, 4 rulings (`Lined / Dots / Grid / Blank`), multi-sheet colored tabs with instant `×` close buttons, interactive checklists, inline clickable links directly inside note text, 1-click `📎 Tab link`, Drag & Drop, **local media attachments** (images, `Ctrl+V` screenshots, on-demand video & audio stored on disk in `<Profile>\KRNotesMedia\` — zero Base64 in JSON, survives deleting originals, and physically deleted from disk when removed in Notebook), left/right side flip (`⇄`), `Ctrl+F` search, and `.md` export.
- **Built-in KR Media Studio (100% Offline Audio & Video Trimmer / Converter):** Open via the **`✂ Media`** button on the Start Page or **`⋮ KR → ✂ Media Studio`**. Powered by the bundled `FFmpeg` (zero uploads, zero watermarks, zero open local ports via native Chromium WebUI streaming): 200-bar interactive waveform with drag handles, `15s / 30s / 60s / Full` presets, loop preview, lossless instant MP4 copy (`-c copy`) & frame-accurate MP4, 320 kbps MP3 / 256 kbps M4A / WAV audio extraction, GIF maker, Fade In/Out, Mute, Telegram compression, and direct save to Downloads.
- **Quick Extensions Toggle:** Click the puzzle-piece icon in the top toolbar to enable or disable any installed extension in 1 click inside a Dark Liquid Matte popover without opening `chrome://extensions`.
- **Instant 1-Click Selected-Text Translator:** Select up to 2,000 chars → click **Translate** → inline result with provider badge (`Google Translate` / `MyMemory`), UTF-8-safe chunking without truncation, copy button, and editable replacement with `Ctrl+Z` undo.
- **KR Translate — Local Neural Voiceover (`GigaEdge TTS`) + Local Subtitles + Cloud Voiceover (New in 4.6):** Unified wave capsule in the top toolbar and KR Dock header — works on **any website, local `file://` videos, live streams, embedded players, Split View, and KR Dock** (no longer tied to a cloud site allowlist):
  - **Left half (Wave):** 1-click toggle for **100% local real-time Russian subtitles** (`TinyASR AVX2 + Silero VAD + OPUS-MT INT8` on CPU) or instant stop for active voiceover (`0` background processes & `0 MB` VRAM when off).
  - **Right half (Arrow):** Opens the Dark Liquid Matte translation menu (**Subtitles / Voice / Both**, **Auto / Cloud / On-Device** engine selector, **Male / Female** voice toggle, source/target languages, original/translation volume sliders, and Subtitle Settings with live preview).
  - **100% Local Neural Russian Voiceover (`GigaEdge TTS`, On-Device):** Zero manual technical settings — KRbrowser automatically detects your GPU/CPU hardware (`Vulkan + F16` on compatible GPUs with ≥1 GB free VRAM, or `CPU AVX2 + F32` fallback), downloads components once only after your explicit click, and automatically switches between **Path A (ready WebVTT / `textTracks` / YouTube captions with lookahead pre-synthesis, skipping ASR)** and **Path B (real-time audio capture → Silero VAD → TinyASR → OPUS-MT → streaming GigaEdge TTS)** with smooth audio ducking.
  - **Auto Mode & Cloud Fallback:** In **Auto** mode, if Cloud voiceover is unavailable for a site or returns an error, KRbrowser automatically switches to On-Device voiceover when installed — or offers a 1-click download prompt without ever downloading behind your back. Explicit **Cloud** or **On-Device** choices are always remembered and strictly respected. See [native/TRANSLATION.md](native/TRANSLATION.md) and [KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md](KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md).
- **Smart Keyboard Layout Fixer (`EN ↔ RU`), Split Screen (with in-pane video fullscreen), Per-Tab Volume (0–200%), Screenshots, Pinned Sidebar, Download Rate Limiter, Encrypted Backups (`KRBOARD2`, AES-256-GCM), and 1-Click Auto-Import** from Yandex Browser, Chrome, Edge, Brave, and Opera.

---

### 🔄 Signed GitHub Updates (ECDSA P-256 + SHA-256)

KRbrowser checks the signed GitHub Releases manifest quietly on startup and every 15 minutes (toggleable in **About KRbrowser**). Every manifest is verified with **ECDSA P-256** (BoringSSL) + **SHA-256**.

1. When a new version arrives, a softly pulsing **`↑ Update`** button appears in the top toolbar on any site.
2. Click **`↑ Update`** → **`↻ Update & restart`** — KRbrowser downloads the signed installer to `%TEMP%`, verifies ECDSA P-256 + SHA-256, silently upgrades in place while preserving your `Data` profile, relaunches, and cleans up temporary files automatically.
3. For portable builds, atomic rollback updates are available via `native/update-apply.ps1`:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File native\update-apply.ps1 `
     -InstallDir "C:\Path\To\KRbrowser" `
     -ZipPath "KRbrowser-Portable-4.7.0-x64.zip" `
     -ManifestPath "update-manifest.json"
   ```

---

## 🇷🇺 Русский

**KRbrowser 4.7** — самостоятельный настольный браузер для Windows x64 от **Kubik Rubik**, собранный на базе **Chromium 159** (`proprietary_codecs = true`, H.264/AAC/VP9/AV1/Opus) с нативным дизайном **Dark Liquid Matte**, **Media Hunter 2.0** (адаптивная многопоточная загрузка до 4.6× быстрее на серверах с ограничением на сокет, параллельный HLS/DASH-движок с повторами и потоковой записью на диск через OPFS, одноразовые cookies сессии для авторизованного скачивания видео и полное сохранение Suno/TikTok/VK), **единым переводчиком видео KR Translate с полностью локальной нейросетевой русской озвучкой (`GigaEdge TTS`, режимы «Авто / Облако / На устройстве», мужской и женский голос, автоматическое переключение «готовые субтитры ↔ распознавание речи» на ЛЮБЫХ сайтах, локальных файлах, стримах, Split View и KR Dock)**, локальными субтитрами (`TinyASR AVX2 + OPUS-MT INT8`) и облачной озвучкой, **нативной боковой панелью веб-приложений KR Dock с опциональной автомаршрутизацией ссылок**, адаптивными вкладками-капсулами, 2K-планетами NASA, **встроенным VPN-клиентом (`KRNet`, требует собственного сервера или подписки)**, Zero-RAM нативным блокировщиком рекламы (`KRShield`), защитой от трекинга, **тактильным бумажным Блокнотом с локальными медиа-вложениями**, **встроенной оффлайн KR Медиа-студией**, быстрыми тумблерами расширений, адаптивной локализацией (RU/EN) и мгновенным переводом текста.

Никакой телеметрии Google, навязанных аккаунтов, рекламы и «ИИ-помощников» в адресной строке — браузер оптимизирован по памяти, запуску, CPU/GPU и диску, догнав и во многих сценариях обогнав обычный Google Chrome при полном сохранении дизайна Dark Liquid Matte и всех функций.

### ⬇ Быстрая установка

Перейди в [**Releases → v4.7.0**](https://github.com/xKubikRubikx/KRbrowser/releases/latest) и выбери нужный вариант:
- **`KRbrowser-Setup-4.7.0-x64.exe`** *(рекомендуется)* — однофайловый установщик Windows x64 в стиле Dark Liquid Matte:
  - автоматически подстраивается под язык Windows (русский для русскоязычной Windows, английский для английской и остальных языков);
  - не требует прав администратора;
  - обновляет версию `4.6.x` / `4.5.x` / `4.4.0` / `4.3.x` / `4.2.0` / `4.1.x` / `4.0.0` / `3.2.x` поверх с полным сохранением профиля `Data`, паролей, истории, закладок, табло, расширений и VPN;
  - не меняет браузер по умолчанию без твоего согласия;
  - поддерживает выбор папки и чистое удаление через Windows.
- **`KRbrowser-Portable-4.7.0-x64.zip`** — портативная версия (профиль хранится рядом в папке `Data`).

> [!NOTE]
> При первом запуске Windows SmartScreen может показать «Неизвестный издатель», так как сборка не подписана платным коммерческим EV-сертификатом Windows (самоподписанные сертификаты в систему намеренно не ставятся). Нажми **«Подробнее» → «Выполнить в любом случае»**. Проверить подлинность файлов всегда можно по [SHA256.txt](https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/SHA256.txt).

---

### ⚡ Реальные результаты производительности (`4.0.0 → 4.5.0`)

Замеры на реальном ПК (Windows x64, Xeon E5-2667 v4, 32 ГБ RAM, RTX 5060 Ti, 100 Гц) стендом `native/perf-bench.cjs` при включённом аппаратном ускорении, песочнице, Site Isolation, KRShield, KR Translate, KR Dock, Блокноте и полном дизайне Dark Liquid Matte (без `EmptyWorkingSet` и урезания графики). Подробный отчёт и по-процессный аудит: [**PERFORMANCE_REPORT.md**](PERFORMANCE_REPORT.md).

| Показатель | KRbrowser 4.0.0 | KRbrowser 4.1.0 | **KRbrowser 4.5.0** | Google Chrome 159 | Изменение (`4.5.0` vs `4.0.0`) |
|---|---:|---:|---:|---:|---:|
| **Холодный старт (`chrome.exe`, медиана)** | `6035 мс` | `1491 мс` | **`584 мс`** | `530 мс` | **`-90.3%`** (`10×` быстрее) |
| **Повторный старт (`chrome.exe`, медиана)** | `891 мс` | `554 мс` | **`580 мс`** | `454 мс` | **`-34.9%`** |
| **1 вкладка NTP — Private RAM (проц.)** | `685.2 МБ (15)` | `557.4 МБ (11)` | **`420.9 МБ (9)`** | `439.2 МБ (14)` | **`-38.6%`** (легче Chrome) |
| **10 вкладок — Private RAM** | `893.3 МБ` | `757.0 МБ` | **`730.4 МБ`** | `711.4 МБ` | **`-18.2%`** (`-162.9 МБ`) |
| **30 вкладок — Private RAM** | `1690.1 МБ` | `1364.0 МБ` | **`1280.9 МБ`** | `1353.8 МБ` | **`-24.2%`** (на `72.9 МБ` легче Chrome) |
| **50 вкладок (залп) — Private RAM** | `2455.7 МБ` | `1984.7 МБ` | **`1900.7 МБ`** | `1915.5 МБ` | **`-22.6%`** (легче Chrome) |
| **После закрытия 40 вкладок — RAM (проц.)** | `1306.1 МБ (32)` | `745.7 МБ (19)` | **`709.7 МБ (20)`** | `762.6 МБ (23)` | **`-45.7%`** (на `52.9 МБ` легче Chrome) |
| **Свёрнутый браузер — Private RAM** | `659.2 МБ` | `497.7 МБ` | **`365.1 МБ`** | `431.1 МБ` | **`-44.6%`** (на `66.0 МБ` легче Chrome) |
| **Видео 1080p — Private RAM / CPU** | `653.2 МБ / 10.35%` | `461.7 МБ / 1.17%` | **`437.7 МБ / 1.48%`** | `489.6 МБ / 0.31%` | **`-33.0% RAM` / `-85.7% CPU`** |
| **Видео 4K — Private RAM / CPU / пропуски** | `729.5 МБ / 1.48% / 0` | `581.6 МБ / 0.58% / 0` | **`565.1 МБ / 0.78% / 0`** | `642.9 МБ / 2.03% / 0` | **`-22.5% RAM` / `-47.3% CPU`** |
| **Аудио + Media Hunter hover — RAM / CPU** | `537.9 МБ / 2.57%` | `392.8 МБ / 0.49%` | **`386.7 МБ / 0.68%`** | `473.0 МБ / 0.97%` | **`-28.1% RAM` / `-73.5% CPU`** |
| **Рост чистого профиля на диске (12 с idle)** | `71.10 МБ` | `14.14 МБ` | **`14.16 МБ`** | `15.28 МБ` | **`-80.1%`** (меньше Chrome) |
| **Остаточные процессы после закрытия** | `0` | `0` | **`0`** | `0` | `0` утечек |

**За счёт чего 4.5.0 остаётся таким лёгким:** Zero-RAM косметический фильтр KRShield на `.rodata`-таблицах в Blink (`0 байт` кучи на вкладку для 12 805 селекторов), отключение тестовых canary-экспериментов Chromium, адаптивный Memory Saver + ленивое восстановление сессий, ленивые KR Dock и KR Translate (`0` фоновых процессов в покое), попланетные ленивые WebGL-шейдеры с timer-paced VSync, кэширование градиентов `cc::PaintShader`, ленивый `KRNet.exe` и zero-alloc фильтрация в Media Hunter.

---

### 🚀 Ключевые возможности KRbrowser 4.6

#### 1. Нативный дизайн Dark Liquid Matte (Chromium Views / Skia)
- **Адаптивная нативная рамка с капсулами:** глубокая матовая графитовая поверхность (`#0B0D11`), объёмная активная вкладка-капсула с тёплой/ледяной световой гранью под цвет выбранной планеты, спокойные читаемые неактивные вкладки, обновлённая плавающая адресная строка, 3D-куб KR слева в шапке, аккуратные кнопки `VPN` и `✦ KR` и панель закладок на всех вкладках по умолчанию (отключается через `Ctrl+Shift+B` или Настройки).
- **Обновлённая стартовая страница и Табло:** крупная чёткая типографика, цельная капсула поиска с разделителем поисковика и векторной SVG-кнопкой перехода, быстрый док переключения миров внизу справа (`< Сатурн >`), матовые плитки Табло в аккуратной сетке на 4 колонки (плюс компактный режим для 100+ сайтов), группы, папки, перетаскивание и пользовательские иконки.
- **2K планеты NASA & WebGL-миры (100% оффлайн):** обновлённый **Сатурн** (облачные вихри, многослойные кольца со щелью Кассини, тени и спутник), **Земля** (материки, облака, ночные огни городов и тонкая атмосфера), **Марс**, **Сингулярность** (чёрная дыра с гравитационным линзированием), **Солнце** (2K плазма и протуберанцы), **Затмение**, **Морозный и Глубокий космос**, **Статичный фон** и **свои обои**. 3 уровня качества графики (**Экономичное / Сбалансированное / Ультра**), **автоподбор акцента под планету** и **0% нагрузки GPU** в скрытых вкладках.

#### 2. Адаптивная локализация (RU / EN + штатная многоязычность Chromium)
- **Автоопределение языка Windows при первом запуске:** на русскоязычной Windows сразу включается русский интерфейс, на англоязычной и любых других неподдерживаемых языках — чистый английский без смешения языков.
- **Единый язык всех компонентов и ручной выбор:** Стартовая страница, Центр управления (15 разделов), KR Dock, Блокнот, Медиа-студия, VPN, Media Hunter, переводчик, меню, уведомления, установщик `Setup.exe` и автообновлятор переключаются в `kr://settings` → **«Языки»** (**Автоматически / Русский / English**) с кнопкой быстрого перезапуска и сохранением всех 50+ языков Chromium.

#### 3. Встроенный VPN-клиент `KRNet` (`sing-box 1.14.9`)
- **Требует собственного сервера или подписки:** `KRNet` — это встроенный VPN-**клиент** (бесплатные/готовые серверы в браузер не вшиты — подключай свой сервер или подписку).
- Автономный single-file модуль (без `.NET Runtime`), работает строго внутри KRbrowser, не ломая сеть Windows.
- Подписки V2Ray/Base64, Sing-box JSON, Clash/Mihomo YAML; протоколы **VLESS Reality**, **Hysteria2** (`mport`), **Trojan**, **Shadowsocks**, **VMess**, SOCKS5/HTTP; туннельный пинг, раздельная маршрутизация, **Fail-Closed Kill Switch**, DoH DNS, защита WebRTC и хранение ключей в Windows DPAPI.

#### 4. Нативная приватность, безопасность и блокировщик рекламы
- **KR Privacy Shield (нативно в Blink/Chromium):** 3 режима (**Стандартный / Усиленная / Максимальная приватность**) + исключения по сайтам, детерминированный per-site farbling Canvas/Audio/WebGL без поломки GPU и звонков, `Sec-GPC: 1`.
- **Блокировщик KRShield:** нативный сетевой фильтр (97 073 домена EasyList/EasyPrivacy) + косметика Blink + исключение сайта в 1 клик.
- **Надёжность:** без телеметрии Google, навязанных аккаунтов и фоновых процессов; сохранены песочница Chromium, Safe Browsing, проверка TLS-сертификатов, автовосстановление повреждённых закладок при запуске и Chrome Web Store.

#### 5. Media Hunter, перевод и инструменты на каждый день
- **Media Hunter (Видео и Аудио):** ненавязчивая плавающая кнопка **`↓`** / **`♪`** у видео и аудиоплееров в лентах + кнопка `↓ HD` в тулбаре. Поддержка прямых MP4/WebM/MP3/M4A/FLAC/WAV/OGG, нативной сборки незашифрованных DASH/HLS-аудиопотоков (с автовосстановлением из фрагментов для VK/`okcdn.ru`) и `yt-dlp` + `FFmpeg` до 4K/8K MP4 или чистого MP3 с соблюдением VPN и Kill Switch.
- **Suno:** наведи курсор на песню или нижний плеер и выбери **♪ Аудио → Скачать MP3 · yadown.ru** (отправляется только каноническая публичная ссылка без cookies; используй для своих треков и разрешённой музыки).
- **KR Dock — универсальная боковая панель веб-приложений:** Telegram Web, WhatsApp Web, ВКонтакте, Discord, ChatGPT, Google Gemini, Gmail, Яндекс Почта и **любые сайты** в компактной нативной панели Dark Liquid Matte на базе полноценных `content::WebContents` (не `iframe`). Работает независимо от обычных вкладок и Split View, поддерживает **опциональную автоматическую маршрутизацию ссылок** (переход по ссылкам сразу в открытое приложение Dock без поломки OAuth-окон, загрузок, Ctrl/среднего клика и редиректов), оснащена чистыми векторными иконками, **встроенной кнопкой KR Translate**, кнопкой скрытия/показа на тулбаре, **полной поддержкой Умной раскладки, перевода выделения и Media Hunter («Скачать») прямо внутри панели**, **настоящим полноэкранным режимом для видео на весь монитор** (`Esc` возвращает в панель), переключателем **Моб / ПК** для каждого приложения, независимым масштабом **`50%–150%`** (`Ctrl +` / `Ctrl −` / `Ctrl 0` и `Ctrl + колесо мыши`), поддержкой Cookies, OAuth-окон, веб-уведомлений и отправки файлов, размещением слева/справа, режимами Сдвиг/Поверх, перетаскиванием порядка, запоминанием ширины, строгой ленивой загрузкой (`0` приложений на старте) и 3 режимами фона (Активный / Экономичный / Выгрузка). Подробнее: [KR_DOCK_REPORT.md](KR_DOCK_REPORT.md).
- **Тактильный бумажный Блокнот (боковая панель):** иконка блокнота с карандашом рядом с `← → ↻` открывает живой блокнот с текстурой бумаги, который ходит с тобой по всем вкладкам (в закрытом виде `0 МБ` ОЗУ). Хранит заметки в **IndexedDB + атомарный дисковый бэкап** (`<Profile>\KRNotesMedia\notebook-backup.json`) с бесконфликтной синхронизацией между окнами и явной защитой от ошибок записи (баннер предупреждения + экспорт JSON и восстановление копии). Тёмная бумага Moleskine (по умолчанию) и тёплая кремовая бумага в 1 клик, 4 разлиновки (`Линейка / Точки / Клетка / Чистый`), цветные закладки-листы с крестиком `×` на каждой вкладке, чеклисты (`☑`), кликабельные ссылки прямо в тексте, `📎 Ссылка вкладки`, **локальные медиа-вложения** (фото, скриншоты `Ctrl+V`, видео и аудио по клику — хранятся отдельными файлами в `<Profile>\KRNotesMedia\` без Base64 в JSON, сохраняются после удаления оригинала из Загрузок и физически удаляются с диска при удалении из блокнота), перекидывание влево/вправо (`⇄`), поиск (`Ctrl+F`) и экспорт в `.md`.
- **Встроенная KR Медиа-студия (100% локальная обрезка и конвертация видео/аудио):** кнопка **`✂ Медиа`** справа от шестерёнки на главной и пункт **`✂ Медиа-студия`** в меню `⋮ KR`. Работает локально через встроенный `FFmpeg` (без загрузки в интернет, без водяных знаков и без открытых локальных портов): 200-полосная звуковая волна с перетаскиваемыми бегунками, пресеты `15 / 30 / 60 сек / Весь файл`, зацикленное прослушивание, мгновенная обрезка MP4 без потери качества (`-c copy`) и точная до кадра, извлечение/обрезка MP3 320k / M4A / WAV, создание GIF, Fade In/Out, вырезка звука, сжатие для Telegram и сохранение в Загрузки с кнопкой «Показать в папке».
- **Быстрые тумблеры расширений:** иконка пазла в тулбаре позволяет включать и отключать любые расширения в 1 клик без перехода в `chrome://extensions`.
- **KR Translate — локальная нейросетевая озвучка (`GigaEdge TTS`) + локальные субтитры + облачная озвучка (Новое в 4.6):** единая капсула с волной в тулбаре и в шапке KR Dock работает на **любых сайтах, локальных видеофайлах `file://`, прямых эфирах, встроенных плеерах, в Split View и KR Dock** (без привязки к списку сайтов Яндекса):
  - **Левая половина (волна):** в 1 клик включает/выключает **100% локальные русские субтитры в реальном времени** (`TinyASR AVX2 + Silero VAD + OPUS-MT INT8`) либо мгновенно останавливает активную озвучку (`0` фоновых процессов и `0 МБ` VRAM при выключении).
  - **Правая половина (стрелка):** открывает меню **«Перевод видео»** в стиле Dark Liquid Matte (**Субтитры / Озвучка / Вместе**, выбор движка **Авто / Облако / На устройстве**, голос **Мужской / Женский**, языки, ползунки громкости и окно настроек субтитров с живым предпросмотром).
  - **Локальная нейросетевая озвучка (`GigaEdge TTS`, «На устройстве»):** без каких-либо технических настроек — браузер сам определяет видеокарту и процессор (`Vulkan + F16` при наличии GPU с ≥1 ГБ свободной VRAM либо `CPU AVX2 + F32`), скачивает компоненты один раз строго после явного нажатия пользователя и автоматически выбирает **Путь A (готовые субтитры WebVTT / `textTracks` / YouTube с предсинтезом без запуска ASR)** или **Путь B (захват аудио в реальном времени → Silero VAD → TinyASR → OPUS-MT → потоковый GigaEdge TTS)** с плавным приглушением оригинала.
  - **Умный режим «Авто» и уважение выбора:** если облачная озвучка недоступна на текущем сайте или вернула ошибку, в режиме **«Авто»** браузер сам переключится на локальную озвучку (если модели установлены) или предложит скачать их в 1 клик (ничего не качается и не запускается без твоего согласия). Явный выбор **«Облако»** или **«На устройстве»** запоминается и никогда не перебивается. Подробнее: [native/TRANSLATION.md](native/TRANSLATION.md) и [KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md](KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md).
- **Мгновенный перевод выделения в 1 клик, умная раскладка (`EN ↔ RU`), Split Screen (с полным экраном внутри половины), громкость вкладок 0–200%, скриншоты, боковая панель, лимит загрузок, автоимпорт (Яндекс, Chrome, Edge, Brave, Opera) и шифрованный бэкап `KRBOARD2` (AES-256-GCM).**

---

### 🔄 Обновления прямо с GitHub (ECDSA P-256 + SHA-256)

KRbrowser тихо проверяет подписанный манифест GitHub Releases при запуске и каждые 15 минут (отключаемо в «О KRbrowser»). При выходе новой версии в тулбаре мягко мигает кнопка **`↑ Обнова`** → **«↻ Обновить и перезапустить»** — браузер сам скачает установщик в `%TEMP%`, проверит подпись **ECDSA P-256** и **SHA-256**, обновится поверх с сохранением `Data`, перезапустится и удалит временные файлы.

---

## Поддержать KRStudio · Support KRStudio

KRbrowser можно использовать бесплатно. Если хотите помочь с разработкой, [поддержите KRStudio на DonationAlerts](https://www.donationalerts.com/r/xkubikrubikx). Новости и обратная связь — в [группе VK](https://vk.ru/krstudioo).

KRbrowser is free to use. If you would like to help fund development, [support KRStudio on DonationAlerts](https://www.donationalerts.com/r/xkubikrubikx). For news and feedback, [join us on VK](https://vk.ru/krstudioo).

## 🛠 Building from Source / Сборка из исходников

This repository contains the deterministic overlay generator and all KRbrowser sources (without the ~50 GB upstream Chromium checkout).

1. Sync Chromium `159.0.8154.107` (pinned commit in `native/files.json`) into `native/src`.
2. Apply & verify deterministic overlays:
   ```bash
   node native/assemble.cjs --apply --test
   ```
3. Build Chromium & package Windows x64 releases:
   ```powershell
   pwsh -NoProfile -File native/compile.ps1
   pwsh -NoProfile -File native/package.ps1
   pwsh -NoProfile -File installer/build.ps1
   pwsh -NoProfile -File installer/build-setup.ps1
   ```

Documentation: [KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md](KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md) · [KR_DOCK_REPORT.md](KR_DOCK_REPORT.md) · [PERFORMANCE_REPORT.md](PERFORMANCE_REPORT.md) · [CHANGELOG.md](CHANGELOG.md) · [KNOWN_ISSUES.md](KNOWN_ISSUES.md) · [SECURITY.md](SECURITY.md) · [TESTS.md](TESTS.md) · [SPEC.md](SPEC.md) · [LICENSE](LICENSE) · [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)
