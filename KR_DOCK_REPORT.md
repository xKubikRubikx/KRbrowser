# KRbrowser 4.3.0 — KR Dock Technical & Test Report

**Branch:** `main` (merged from `feature/kr-dock`)  
**Release Setup:** `dist/KRbrowser-Setup-4.3.0-x64.exe` (271.4 MiB, `SHA-256: 021F6FA3E2E3F924902667DF2628E1A51DAE47B67FBA9152B720FE1B30F7BA01`)  
**Release Portable:** `dist/KRbrowser-Portable-4.3.0-x64.zip` (327.6 MiB, `SHA-256: ECB74F68A3F3497F591E7ED41CFD51C624CFCBC01D921FCE0DEC4EA1F81DBBCD`)  
**Engine:** Chromium `159.0.8154.107` (incremental build, 7 object files + `resources.pak` + `chrome.dll`, zero ABI changes)

---

## 1. Architecture

### 1.1 Native KR Dock (`native/kr_dock_layout.h`, `native/kr_dock.inc`, `native/dock.cjs`)

KR Dock is implemented natively in C++ Chromium Views inside the browser window frame — **not** via `iframe`, extensions, or background tabs:

- **Zero-ABI integration into `BrowserView`:** `KrDockView` is attached to `BrowserView` via `kr_dock::AttachToBrowserView(this)` and tracked through a lightweight static registry (`BrowserView* → KrDockView*`) declared in `kr_dock_layout.h`. `BrowserViewTabbedLayoutImpl::CalculateProposedLayout` reads `kr_dock::GetLayoutMetrics(browser_view_)` to lay out the dock cleanly in both **Push** (resizes workspace / web contents area) and **Overlay** (floats above the active page) modes, on either the **left** or **right** edge, without overlapping `KR Notebook` (`SidePanel`) or `Split View`.
- **Full `content::WebContents` per app (`KrDockAppHost`):**
  - Strictly **lazy initialization**: zero `WebContents` are created on browser startup, when apps are added, or when KR Dock is disabled.
  - Uses the active browser `Profile` with intact Chromium security policies (**CSP, CORS, X-Frame-Options, Sandbox, Site Isolation, VPN/Kill Switch, KRShield, Extensions, Privacy Shield** are never weakened).
  - Full `WebContentsDelegate` + `WebContentsObserver` + `FaviconDriverObserver`:
    - Cookies, `LocalStorage`, `IndexedDB`, Service Workers, clipboard, audio/video/calls (`MediaCaptureDevicesDispatcher`), file upload/download (`FileSelectHelper::RunFileChooser`).
    - OAuth popups via `chrome::AddWebContents` preserving `window.opener`.
    - External links (`target="_blank"` / new-tab dispositions) open in normal browser tabs via `chrome::AddAndReturnTabAt`.
    - Per-app Web Notification policy (`allow` / `ask` / `block`) applied through `HostContentSettingsMap` (`ContentSettingsType::NOTIFICATIONS`).
    - Unread counter badge parsed event-driven from `TitleWasSet` (`(N)` / `[N]`) with **zero DOM polling**; audio playback indicator via `OnAudioStateChanged`.
- **Three per-app background lifecycle modes:**
  - **Active (`active`):** keeps `WebContents` loaded with `WasOccluded()` on collapse (best for active chats).
  - **Eco (`eco`):** calls `WasHidden()` so Chromium applies standard background throttling/freezing while preserving push/notifications and auth state.
  - **Unload (`unload`):** destroys `WebContents` on collapse (releasing renderer RAM immediately) while keeping cookies/auth intact.
  - **Active media/call protection:** apps with `IsCurrentlyAudible() == true` are never force-unloaded on collapse.
- **Native Dark Liquid Matte UI (`KrDockView`, `KrDockTileButton`):**
  - Compact 48 px vertical icon rail (`#0D1117`), rounded glass tiles, active accent bar, background-loaded dot, unread badge, audio dot, vertical drag-reorder, right-click native context menu (`Open/Collapse`, `Reload`, `Open in regular tab`, `Active/Eco/Unload`, `Unload now`, `Edit…`, `Remove`).
  - Native `+` `BubbleDialogDelegate` popover with **8 ready-made presets** (Telegram Web, WhatsApp Web, VK, Discord, ChatGPT, Google Gemini, Gmail, Yandex Mail — never auto-loaded) plus quick custom URL form.
  - Sliding app pane (`gfx::SlideAnimation`, 190 ms) with header controls (`←`, `↻`, `↗`, `◫ Overlay/Push`, `⇄ Left/Right`, `✕`) and `views::ResizeArea` saving per-app width (`320..900 px`) into profile prefs (`kr.dock.enabled`, `kr.dock.side`, `kr.dock.overlay`, `kr.dock.apps`).
- **Control Center & Menu Integration (`native/control_center.js`, `native/kr_network.cc`, `native/dock.cjs`):**
  - Full RU/EN **KR Dock** section in Control Center (`kr://settings/dock`): enable/hide, left/right, push/overlay, 8 presets, add/edit/delete arbitrary site, custom icon file picker (`IFileOpenDialog` + `ffmpeg.exe` 64×64 PNG resize), width slider, background mode, notifications, reorder, unload, live status badges.
  - Quick toggle `◧ KR Dock · вкл/выкл` in `⋮ KR` menu.

### 1.2 Additional 4.3.0 Improvements Included

1. **Split View Home Page Fix (`native/dock.cjs` → `browser_commands.cc`, `toolbar_view.cc`):**
   - `NewSplitTab()` now opens the KRbrowser Start Page (`chrome::ChromeUINewTabURLAsGURL()`) instead of Chromium's `tab-search` stub.
   - Added `⌂ Главная в этой половине` / `⌂ Home in this split pane` in Split View controls.
2. **Capsule Tab Favicon Vertical Alignment Fix (`native/dock.cjs` → `tab.cc`):**
   - Centered `favicon_bounds` vertically inside `contents_rect` (`contents_rect.y() + Center(contents_rect.height(), gfx::kFaviconSize)`), aligning active and inactive tab favicons on the same vertical axis as title text and close button `×` across 100%, 125%, and 150% DPI without changing capsule geometry or Dark Liquid Matte styling.
3. **KR Notebook Icon & Local Disk Media Storage (`native/cryo.cjs`, `native/kr_network.cc`, `native/kr_notes.js`, `native/kr_notes.css`):**
   - Replaced generic 3-line toolbar icon with recognizable notepad+pencil icon (`vector_icons::kEditSquareIcon`).
   - Added local media attachments (images, `Ctrl+V` screenshots, video, audio) and auto-detected clickable links in note text (`.np-link-chip` + `Ctrl+Click` in textarea).
   - Files are stored **separately from note JSON** on disk in `<Profile>\KRNotesMedia\<id>.<ext>` (zero Base64 in `localStorage`), served via native `WebUIDataSource::SetRequestFilter` (`/kr-notes-media/<file>`).
   - Video and audio load **strictly on-demand** (zero decoder/disk read until clicked; unloaded on tab switch/hide).
   - Attachments survive deletion of the original file from Downloads/PC, and deleting an attachment or sheet **physically deletes the local copy from disk** via `base::DeleteFile` (`notes-media-delete`).

---

## 2. Modified & Added Files

- **Added:**
  - `native/kr_dock_layout.h` — lightweight ABI-safe layout & control declarations for KR Dock.
  - `native/kr_dock.inc` — complete native C++ implementation of `KrDockAppHost`, `KrDockTileButton`, and `KrDockView`.
  - `native/dock.cjs` — reproducible generator wiring KR Dock prefs, `BrowserView`, `BrowserViewTabbedLayoutImpl`, `toolbar_view.cc`, `browser_commands.cc` (Split View Home), and `tab.cc` (favicon vertical centering).
  - `KR_DOCK_REPORT.md` — this report.
- **Modified:**
  - `VERSION` (`4.2.0` → `4.3.0`)
  - `native/assemble.cjs`, `native/files.json` (159 tracked patch targets; `--test` reproducible reconstruction PASS)
  - `native/kr_network.cc` (`dock-read`, `dock-save`, `dock-action`, `dock-pick-icon`, `notes-media-pick`, `notes-media-save`, `notes-media-delete`, `/kr-notes-media/` WebUI DataSource)
  - `native/control_center.js` (full RU/EN KR Dock settings section)
  - `native/cryo.cjs` (Notebook icon `kEditSquareIcon`)
  - `native/kr_notes.js`, `native/kr_notes.css` (local disk attachments, on-demand video/audio, physical disk delete, clickable links)
  - `native/liquid-test.cjs` (updated section count `14 → 15`)
  - `CHANGELOG.md`, `ANTIGRAVITY.md`, `PROGRESS.md`, `TESTS.md`

---

## 3. Real Test Results

All checks were executed on the compiled native binary (`native/src/out/KR/chrome.exe` / `chrome.dll`) in isolated temporary profiles:

| Scenario | Result | Details |
|---|---|---|
| Reproducible patch tree (`node native/assemble.cjs --test`) | **PASS** | 159 files, clean double reconstruction, 0 pending changes, user-edit guard OK |
| Control Center KR Dock UI (RU & EN, 1280px & 425px) | **PASS** | All 8 presets present (not auto-loaded), 15/15 sections, 0 overflow, 0 JS errors (`liquid-test.cjs`) |
| Lazy init & restart persistence | **PASS** | Added 3 apps → restarted browser → 3 apps & width `460px` persisted, `0/3` loaded before click |
| Real `WebContents` (not `iframe`) | **PASS** | Loaded page serving `X-Frame-Options: DENY` & `CSP: frame-ancestors 'none'`; Cookies & `localStorage` intact |
| Unread counter badge (event-driven) | **PASS** | Parsed `unread: 3` from `(3) Local Chat` via `TitleWasSet`, zero polling |
| Web Notifications permission | **PASS** | Per-app `allow` policy yielded `Notification.permission === 'granted'` inside app |
| OAuth popup (`window.opener`) | **PASS** | Popup posted token back via `window.opener.postMessage` → `OAUTH_OK:tok_kr_430` |
| External links (`target="_blank"`) | **PASS** | Opened `/external` in a regular browser tab (`tabs: 3 → 4`) |
| Regular tab switching | **PASS** | Draft input (`unsent-msg-430`) survived switching regular tabs |
| Multi-app switching & lifecycle modes | **PASS** | `active` app remained loaded in background; `unload` app freed immediately on collapse |
| Left/Right & Push/Overlay switching | **PASS** | Clean toggling without layout glitches |
| Coexistence with KR Notebook & Split View | **PASS** | Verified visually (`KR Notebook` + `KR Dock` + Start Page simultaneously without overlap) |
| Real Telegram Web load (`https://web.telegram.org/a/`) | **PASS** | Loaded cleanly in KR Dock (`shared_worker` active, zero CSP/frame blocks) |
| Split View Start Page | **PASS** | New split pane opens `chrome://new-tab-page-third-party/`, no `tab-search` stub |
| Capsule tab favicon vertical alignment (100%, 125%, 150% DPI) | **PASS** | Visually verified active & inactive tabs + new `kEditSquareIcon` Notebook icon at all 3 DPIs |
| Notebook disk media, original deletion & physical PC cleanup | **PASS** | 3 files (`PNG/MP4/MP3`) stored in `<Profile>\Default\KRNotesMedia\`, `0` Base64 in `localStorage` (794 B); survived deleting originals; on-demand `<video>` played (`readyState=4, duration=2s`); deleting 1 card left `2` files; clearing sheet left `0` files on disk |
| Native WebUI smoke (`node native/smoke.cjs`) | **PASS** | Startup & persistence OK |
| Local build packaging (`native/package.ps1`) | **PASS** | `KRbrowser-4.3.0-dev` + `.zip` + `SHA256SUMS.txt` built cleanly |

---

## 4. RAM & CPU Benchmarks

Measured on Windows 10 Pro (x64, isolated profile, `1366×840`, 1.5 s CPU sampling across all `chrome.exe` processes of the profile; each test app intentionally allocates a 24 MB JS `Uint8Array` to simulate a real web SPA):

| State | Processes | Private Bytes (MB) | Working Set (MB) | CPU (%) |
|---|---:|---:|---:|---:|
| KR Dock disabled (`enabled: false`) | 9 | 446.3 | 635.8 | 2% |
| KR Dock enabled, idle rail (3 apps added, 0 loaded) | 9 | 412.2 | 625.2 | **0%** |
| 1 active app loaded in KR Dock | 10 | 557.1 | 729.0 | 2% |
| 3 apps loaded (1 active + 2 background) | 12 | 534.3 | 910.9 | **0%** |
| After unloading all 3 apps (`dock-action: unload`) | **9** | 528.7 | **642.8** (−268.1 MB) | 1% |

**Key takeaways:**
- **Zero idle overhead:** enabling KR Dock with configured apps adds **0 extra processes** and **0% CPU**.
- **Real resource release on unload:** unloading 3 apps terminates all 3 renderer processes (`12 → 9`) and drops Working Set by **268.1 MB** (`910.9 → 642.8 MB`), returning to baseline. (Windows Private Commit drops further lazily during Chromium's PartitionAlloc background scavenge.)

---

## 5. Known Limitations & Interactive Verification Notes

1. **Interactive Telegram / WhatsApp / VK / Discord login:** automated testing verified real loading of `https://web.telegram.org/a/` in KR Dock (including `SharedWorker` startup and zero framing/CSP issues), plus full OAuth/cookie/notification/file-chooser mechanics on local fixtures. End-to-end login with a real Telegram account (QR code / phone code) and live VPN testing require the owner's interactive session.
2. **Unread counter badges:** powered purely by Chromium's event-driven `TitleWasSet` (`(N)` / `[N]` title convention used by Telegram Web, WhatsApp Web, VK, Discord, Gmail, etc.). Sites that do not expose unread counts in `document.title` do not show a numeric badge (deliberately no fragile DOM scraping/polling).
3. **Notebook media size cap for paste/drag-drop:** `Ctrl+V` / Drag & Drop saves up to 64 MB via base64 IPC; larger files (up to 200 MB) should be attached via the native `Медиа` button (`notes-media-pick`), which performs direct disk-to-disk `base::CopyFile` with zero JS memory overhead.
