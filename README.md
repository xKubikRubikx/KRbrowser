<div align="center">

<img src="app/kr/128.png" alt="KRbrowser Logo" width="88" height="88" />

# KRbrowser · Orbital Glass Final

**Your Internet. Your Rules.** · **Твой интернет. Твои правила.**

[![Version](https://img.shields.io/badge/Version-3.2.13-5BB6F5?style=for-the-badge)](https://github.com/xKubikRubikx/KRbrowser/releases/latest)
[![Chromium](https://img.shields.io/badge/Chromium-159.0.8154.107-1A2738?style=for-the-badge)](https://www.chromium.org/)
[![Platform](https://img.shields.io/badge/Windows-x64-0D1520?style=for-the-badge)](https://github.com/xKubikRubikx/KRbrowser/releases/latest)
[![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20RU%20%2B%2050%2B-6E7AF2?style=for-the-badge)](#-english)
[![License](https://img.shields.io/badge/License-MIT-3AAFA1?style=for-the-badge)](LICENSE)

[**🇬🇧 English**](#-english) · [**🇷🇺 Русский**](#-русский) · [**⬇ Download / Скачать v3.2.13**](https://github.com/xKubikRubikx/KRbrowser/releases/latest)

<br />

<img src="docs/screenshots/01-earth.png" alt="KRbrowser Orbital Glass — Earth 2K" width="960" />

</div>

---

## 🇬🇧 English

**KRbrowser** is an independent desktop web browser for Windows x64 by **Kubik Rubik**, built directly on **Chromium 159** (`proprietary_codecs = true`, H.264/AAC/VP9/AV1/Opus) with a custom native **Orbital Glass** UI shell, 2K NASA planetary worlds, **adaptive English / Russian localization**, built-in VPN, native anti-fingerprinting, Media Hunter video & audio downloader, and instant 1-click translation.

Zero Google telemetry, no forced browser accounts, no ads, and no AI clutter in the omnibox — just speed, visual craft, and full control over your browsing.

### ⬇ Quick Download

Head to [**Releases → v3.2.13**](https://github.com/xKubikRubikx/KRbrowser/releases/latest) and choose your package:
- **`KRbrowser-Setup-3.2.13-x64.exe`** *(recommended)* — single-file Windows x64 installer:
  - automatically adapts to your Windows language (Russian on Russian Windows, English on English and all other Windows locales);
  - requires no administrator rights;
  - preserves your existing `Data` profile, bookmarks, speed dial, logins, extensions, and VPN on upgrades;
  - never hijacks your default browser without permission;
  - supports custom install paths and clean Windows uninstall.
- **`KRbrowser-Portable-3.2.13-x64.zip`** — portable build with a self-contained `Data` folder next to `KRbrowser.exe`.

> [!NOTE]
> Binaries are not signed with a commercial Authenticode EV certificate (self-signed certificates are intentionally never installed into Windows), so Windows SmartScreen may show an "Unknown publisher" prompt on first launch. Click **More info → Run anyway**. Always verify downloads against [SHA256.txt](https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/SHA256.txt).

---

### ✨ Orbital Glass Gallery

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/02-mars.png" alt="Mars 2K" />
      <p align="center"><b>Mars 2K</b> · crater relief, canyons &amp; auto-matched ochre accent</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/03-saturn.png" alt="Saturn 2K" />
      <p align="center"><b>Saturn 2K</b> · multi-layer rings, Cassini gap &amp; solar gold accent</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/04-singularity.png" alt="Singularity" />
      <p align="center"><b>Singularity</b> · black hole with gravitational lensing &amp; accretion disk</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/05-tabs-chrome.png" alt="Tabs and 100-tile Speed Dial" />
      <p align="center"><b>Native Orbital Glass Frame</b> · volumetric glass tabs &amp; 100-tile Speed Dial</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/06-personalization.png" alt="Control Center Personalization" />
      <p align="center"><b>Control Center (14 sections)</b> · 3D worlds, quality tiers &amp; accents</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/07-vpn.png" alt="Built-in VPN Panel" />
      <p align="center"><b>Built-in VPN (KRNet)</b> · toolbar dropdown panel with live ping</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/08-control-menu.png" alt="Native KR Control Menu" width="76%" />
      <p align="center"><b><code>✦ KR</code> Control Menu</b> · split screen, per-tab volume, download rate limiter, screenshots &amp; pinned sidebar</p>
    </td>
  </tr>
</table>

---

### 🌟 Key Features

#### 1. Adaptive Localization (New in 3.2.13)
- **Automatic Windows language detection on first launch:** Russian Windows automatically starts in **Russian**; English and all other unsupported Windows locales automatically start in **English** with zero mixed-language UI.
- **Unified across every KRbrowser component:** Start Page, 14-section Control Center, VPN panel, Media Hunter, 1-click selected-text translator, native menus, notifications, `Setup.exe`, silent auto-updater, and launcher all follow a single extensible locale mechanism.
- **Manual switching & full Chromium multi-language support:** Switch between **Automatic (Windows language)**, **Russian**, and **English** in `kr://settings` → **Languages** with a 1-click restart button, while keeping all 50+ native Chromium `.pak` locales available in `chrome://settings/languages`.

#### 2. Native Orbital Glass Shell & 2K NASA 3D Worlds
- **Custom native Chromium Views/Skia chrome:** Seamless deep-graphite frame, isometric 3D KR Cube in the tab strip, volumetric frosted active tab capsule with luminous top reflection & orbital light drop, calm readable inactive tabs, floating omnibox with restrained focus ring, and Bookmarks Bar visible on all tabs by default (toggleable via `Ctrl+Shift+B` or Settings).
- **2K NASA 3D Worlds (100% offline in `resources.pak`):** WebGL **Earth** (continents, ocean specular glint, drifting clouds with shadows, Black Marble city lights, thin Rayleigh atmosphere & gentle sunrise), **Mars** (2K normal-bump relief & dusty horizon), **Saturn** (oblate gas giant, multi-layer Cassini rings & cast shadows), **Singularity** (black hole with Einstein lensing), **Sun** (2K plasma & prominences), **Eclipse**, **Frozen Space**, **Deep Space**, **Minimal**, and custom wallpapers.
- **Smart Personalization & GPU Efficiency:** 3 graphics quality tiers (**Eco / Balanced / Ultra**), **automatic planet-matched UI accent color** with manual override, glass opacity slider, seasonal particles, lazy 2K texture decoding with immediate eviction, and **0% GPU usage** in hidden tabs or static mode.
- **Unlimited Speed Dial & `kr://` Control Center (14 sections):** Groups, folders, drag-and-drop, custom icons, clean 2-line wrapping, auto-compact layout tested up to 100+ tiles across 100%, 125%, and 150% Windows DPI scaling, plus `kr://settings`, `kr://vpn`, `kr://about`, `kr://history`, `kr://downloads`, `kr://bookmarks`, `kr://extensions`, `kr://flags`, `kr://passwords` (100% compatible with `chrome://` & Chrome Web Store).

#### 3. Built-in VPN `KRNet` (`sing-box 1.14.9`)
- **Self-contained single-file engine:** No `.NET Runtime` required; VPN applies strictly inside KRbrowser without altering Windows network settings.
- **Subscriptions & Protocols:** V2Ray/Base64, Sing-box JSON & Clash/Mihomo YAML subscriptions; **VLESS Reality**, **Hysteria2** (including `mport` port-hopping), **Trojan**, **Shadowsocks**, **VMess**, SOCKS5/HTTP.
- **Leak Protection:** Real tunnel ping, 1-click country switching, domain split-routing, **Fail-Closed Kill Switch**, encrypted DoH DNS, WebRTC leak protection (`disable_non_proxied_udp`), Windows DPAPI encrypted key storage, and subscription updates routed through the active tunnel.

#### 4. Native Privacy & Ad Blocking
- **KR Privacy Shield (native in Blink/Chromium):** 3 tiers (**Standard / Enhanced / Maximum Privacy**) + per-site exceptions. Deterministic per-site Canvas/Audio/WebGL farbling (keeps GPU acceleration & WebRTC calls working), GPU renderer masking, hardware/font standardization, and Global Privacy Control (`Sec-GPC: 1`).
- **KRShield Ad Blocker:** Native network filter (97,073 EasyList/EasyPrivacy domains) + cached Blink cosmetics + 1-click site allowlist.
- **Google-Independent & Secure:** Google telemetry, browser sign-in, Chrome AI clutter, and post-exit background processes are disabled while keeping Chromium's sandbox, Safe Browsing, TLS certificate checks, automatic broken-bookmarks recovery on startup, and full Chrome Web Store compatibility.

#### 5. Media Hunter, Translation & Everyday Productivity
- **Media Hunter (Video & Audio):** Unobtrusive floating **`↓`** / **`♪`** Glass pill on videos and audio players in feeds (auto-fades after 1.6 s of mouse inactivity, expandable on hover, hideable per site) + toolbar `↓ HD` button. Supports direct MP4/WebM/MP3/M4A/FLAC/WAV/OGG, full unencrypted DASH/HLS audio assembly with initialization segment & FFmpeg muxing, and `yt-dlp` up to 4K/8K MP4 or MP3/M4A while strictly honoring VPN & Kill Switch.
- **Suno Integration:** Hover over a song or the bottom player and select **Audio → Download MP3 · yadown.ru**. Clicking sends only the canonical public song URL without query parameters or Suno cookies. Use only for tracks you have permission to download.
- **Instant 1-Click Selected-Text Translator:** Select text (up to 2,000 chars) → click **Translate** → instant inline translation with provider badge (`Google Translate` / `MyMemory`), UTF-8-safe chunking without truncation on fallback, copy button, and editable replacement with `Ctrl+Z` undo.
- **Video Voice-Over Translate (`文A`):** Built-in subtitle & speech voice-over translation out of the box (plus custom VOT server support).
- **Smart Keyboard Layout Fixer (`EN ↔ RU`):** Automatically fixes mistyped layout (`ghbdtn rfr ltkf` → `привет как дела`) while skipping passwords, emails, URLs, code, and valid English words (`Alt+Shift+R` / `Pause` manual flip, `Ctrl+Z` undo).
- **Productivity & Encrypted Backups (`KRBOARD2`):** Split Screen, per-tab volume (0–200%), screenshots, pinned sidebar, download speed limiter & auto-sorting, Memory Saver, AES-256-GCM encrypted backups (PBKDF2 600,000 iterations), and privacy-safe 1-click auto-import from Yandex Browser, Chrome, Edge, Brave, and Opera.

---

### 🔄 Signed GitHub Updates (ECDSA P-256 + SHA-256)

KRbrowser checks the signed GitHub Releases manifest quietly on startup and every 15 minutes (toggleable in **About KRbrowser**). Every release manifest is verified with **ECDSA P-256** (BoringSSL) + **SHA-256**.

1. When an update is available, a softly pulsing **`↑ Update`** button appears in the top toolbar on any site.
2. Click **`↑ Update`** → **`↻ Update & restart`** — KRbrowser downloads the signed installer to `%TEMP%`, verifies ECDSA P-256 + SHA-256, silently upgrades in place while preserving your `Data` profile, relaunches, and cleans up temporary files automatically.
3. For portable builds, atomic rollback updates are available via `native/update-apply.ps1`:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File native\update-apply.ps1 `
     -InstallDir "C:\Path\To\KRbrowser" `
     -ZipPath "KRbrowser-Portable-3.x.x-x64.zip" `
     -ManifestPath "update-manifest.json"
   ```

---

## 🇷🇺 Русский

**KRbrowser** — самостоятельный настольный браузер для Windows x64 от **Kubik Rubik**, собранный на базе свежего движка **Chromium 159** (`proprietary_codecs = true`, H.264/AAC/VP9/AV1/Opus) с собственной нативной оболочкой **Orbital Glass**, 2K-планетами NASA, **адаптивной локализацией (RU / EN)**, встроенным VPN, нативной защитой от трекинга, загрузчиком видео и аудио Media Hunter и мгновенным переводом текста.

Никакой телеметрии Google, навязанных аккаунтов, рекламы и «ИИ-помощников» в адресной строке — только скорость, красота и контроль над интернетом.

### ⬇ Быстрая установка

Перейди в [**Releases → v3.2.13**](https://github.com/xKubikRubikx/KRbrowser/releases/latest) и выбери нужный вариант:
- **`KRbrowser-Setup-3.2.13-x64.exe`** *(рекомендуется)* — однофайловый установщик Windows x64:
  - автоматически подстраивается под язык Windows (русский для русскоязычной Windows, английский для английской и остальных языков);
  - не требует прав администратора;
  - сохраняет все данные (`Data`), закладки, табло, авторизации, расширения и VPN при обновлении поверх старой версии;
  - не меняет браузер по умолчанию без твоего согласия;
  - поддерживает выбор папки и чистое удаление через Windows.
- **`KRbrowser-Portable-3.2.13-x64.zip`** — портативная версия (профиль хранится в папке `Data` рядом с `KRbrowser.exe`).

> [!NOTE]
> При первом запуске Windows SmartScreen может показать «Неизвестный издатель», так как сборка не подписана платным коммерческим EV-сертификатом Windows (самоподписанные сертификаты в систему намеренно не ставятся). Нажми **«Подробнее» → «Выполнить в любом случае»**. Проверить подлинность файлов всегда можно по [SHA256.txt](https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/SHA256.txt).

---

### 🚀 Все возможности и фишки

#### 1. Полноценная адаптивная локализация (новинка 3.2.13)
- **Автоопределение языка Windows при первом запуске:** на русскоязычной Windows сразу включается русский интерфейс, на англоязычной и любых других неподдерживаемых языках — чистый английский без смешения языков.
- **Единый язык во всех компонентах KRbrowser:** стартовая страница, Центр управления (14 разделов), VPN, Media Hunter, переводчик выделения, нативные меню, уведомления, установщик `Setup.exe`, тихий обновлятор и лаунчер работают через единый расширяемый механизм локализации.
- **Ручной выбор и многоязычность Chromium:** в `kr://settings` → **«Языки»** доступно переключение (**Автоматически / Русский / English**) с кнопкой быстрого перезапуска, при этом полностью сохранена штатная многоязычность Chromium (50+ языков в `chrome://settings/languages`).

#### 2. Дизайн Orbital Glass Final (нативный Chromium Views/Skia)
- **Собственная рама браузера:** глубокая бесшовная графитовая поверхность, 3D-куб KR слева в полосе вкладок, объёмная активная вкладка-капсула с верхней световой гранью и светящейся каплей, спокойные читаемые неактивные вкладки, плавающая адресная строка со сдержанным фокусом и панель закладок на всех вкладках по умолчанию (можно скрыть через `Ctrl+Shift+B` или Настройки).
- **2K планеты NASA & WebGL-миры (100% оффлайн):** **Земля** (реальные 2K материки, океаны, динамические облака с тенями, ночные огни городов и мягкий рассвет), **Марс**, **Сатурн** (многослойные кольца со щелью Кассини и тенями), **Сингулярность** (чёрная дыра с гравитационным линзированием), **Солнце**, **Затмение**, **Морозный и Глубокий космос**, **Статичный фон** и **свои обои**.
- **Умная персонализация и экономия GPU:** 3 уровня качества графики (**Экономичное / Сбалансированное / Ультра**), **автоподбор акцентного цвета под планету** с ручным переопределением, прозрачность стекла, сезонные эффекты и **0% нагрузки GPU** при скрытой вкладке или отключённой анимации.
- **Безлимитное Табло и Центр управления (14 разделов):** группы, папки, перетаскивание, свои иконки, компактный режим для 100+ сайтов (DPI 100%/125%/150%), адреса `kr://settings`, `kr://vpn`, `kr://about`, `kr://history`, `kr://downloads`, `kr://bookmarks`, `kr://extensions`, `kr://flags`, `kr://passwords` (полная совместимость с `chrome://` и Chrome Web Store).

#### 3. Встроенный VPN `KRNet` (`sing-box 1.14.9`)
- **Автономный single-file модуль** — установка `.NET Runtime` не требуется, VPN работает строго внутри KRbrowser, не ломая сеть Windows.
- **Подписки и протоколы:** V2Ray/Base64, Sing-box JSON, Clash/Mihomo YAML; **VLESS Reality**, **Hysteria2** (`mport`), **Trojan**, **Shadowsocks**, **VMess**, SOCKS5/HTTP.
- **Защита от утечек:** туннельный пинг, выбор стран в 1 клик, раздельная маршрутизация по доменам, **Fail-Closed Kill Switch**, шифрованный DoH DNS, защита WebRTC и хранение ключей в Windows DPAPI.

#### 4. Нативная приватность, безопасность и блокировщик рекламы
- **KR Privacy Shield (нативно в Blink/Chromium):** 3 режима (**Стандартный / Усиленная / Максимальная приватность**) + исключения по сайтам, детерминированный per-site farbling Canvas/Audio/WebGL без поломки GPU и звонков, `Sec-GPC: 1`.
- **Блокировщик KRShield:** нативный сетевой фильтр (97 073 домена EasyList/EasyPrivacy) + косметика Blink + исключение текущего сайта в 1 клик.
- **Независимость и надёжность:** без телеметрии Google, навязанных аккаунтов и фоновых процессов после закрытия; сохранены песочница Chromium, Safe Browsing, проверка TLS-сертификатов, автовосстановление повреждённых закладок при запуске и Chrome Web Store.

#### 5. Media Hunter, перевод и удобство на каждый день
- **Media Hunter (Видео и Аудио):** ненавязчивая плавающая иконка **`↓`** / **`♪`** у видео и треков в лентах (исчезает через 1.6 с бездействия мыши, раскрывается при наведении, отключается на выбранном сайте) + кнопка `↓ HD` в тулбаре. Прямые файлы, полная сборка незашифрованных DASH/HLS-аудиопотоков (включая init-сегмент и FFmpeg) и `yt-dlp` до 4K/8K MP4 или MP3/M4A с соблюдением VPN и Kill Switch.
- **Suno:** наведи курсор на песню или нижний плеер и выбери **♪ Аудио → Скачать MP3 · yadown.ru** (передаётся только публичная ссылка без параметров и cookies Suno; используй для своих треков и разрешённой музыки).
- **Мгновенный перевод выделения в 1 клик:** выделил текст (до 2000 символов) → нажал **Перевести** → сразу получил перевод с указанием сервиса (`Google Translate` / `MyMemory`), безопасным разбиением длинных текстов без обрезки и заменой в полях ввода с `Ctrl+Z`.
- **Закадровый перевод видео (`文A`), умная раскладка (`EN ↔ RU`), Split Screen, громкость вкладок 0–200%, скриншоты, лимит загрузок, автоимпорт (Яндекс, Chrome, Edge, Brave, Opera) и шифрованный бэкап `KRBOARD2` (AES-256-GCM).**

---

### 🔄 Обновления прямо с GitHub (ECDSA P-256 + SHA-256)

KRbrowser тихо проверяет подписанный манифест GitHub Releases при запуске и каждые 15 минут на любом сайте (можно отключить в «О KRbrowser»). При выходе новой версии в верхнем тулбаре начинает мягко мигать кнопка **`↑ Обнова`**.

1. Нажми на **`↑ Обнова`** в тулбаре → **«↻ Обновить и перезапустить»** — браузер сам скачает установщик в `%TEMP%`, проверит подпись **ECDSA P-256** и **SHA-256**, тихо обновится поверх с сохранением профиля `Data`, перезапустится и удалит временные файлы.
2. Для портативной сборки доступно атомарное обновление с откатом через `native\update-apply.ps1`.

---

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

Documentation: [CHANGELOG.md](CHANGELOG.md) · [KNOWN_ISSUES.md](KNOWN_ISSUES.md) · [TESTS.md](TESTS.md) · [SPEC.md](SPEC.md) · [LICENSE](LICENSE)
