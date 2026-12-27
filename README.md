<div align="center">

<img src="app/kr/128.png" alt="KRbrowser Logo" width="88" height="88" />

# KRbrowser · Orbital Glass Final

**Твой интернет. Твои правила.** · **Your Internet. Your Rules.**

[![Version](https://img.shields.io/badge/Version-3.2.12-5BB6F5?style=for-the-badge)](https://github.com/xKubikRubikx/KRbrowser/releases/latest)
[![Chromium](https://img.shields.io/badge/Chromium-159.0.8154.107-1A2738?style=for-the-badge)](https://www.chromium.org/)
[![Platform](https://img.shields.io/badge/Windows-x64-0D1520?style=for-the-badge)](https://github.com/xKubikRubikx/KRbrowser/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-3AAFA1?style=for-the-badge)](LICENSE)

[**🇷🇺 Русский**](#-русский) · [**🇬🇧 English**](#-english) · [**⬇ Скачать / Download v3.2.12**](https://github.com/xKubikRubikx/KRbrowser/releases/latest)

<br />

<img src="docs/screenshots/01-earth.png" alt="KRbrowser 3.2.0 Orbital Glass — Earth 2K" width="960" />

</div>

---

## 🇷🇺 Русский

**KRbrowser** — самостоятельный настольный браузер для Windows x64 от **Kubik Rubik**, собранный на базе свежего движка **Chromium 159** (`proprietary_codecs = true`, H.264/AAC/VP9/AV1/Opus) с собственной нативной оболочкой **Orbital Glass**, 2K-планетами NASA, встроенным VPN, нативной защитой от трекинга, загрузчиком видео прямо из лент и мгновенным переводом текста.

Никакой телеметрии Google, навязанных аккаунтов, рекламы и «ИИ-помощников» в адресной строке — только скорость, красота и контроль над интернетом.

### ⬇ Быстрая установка

Перейди в [**Releases → v3.2.10**](https://github.com/xKubikRubikx/KRbrowser/releases/latest) и выбери нужный вариант:
- **`KRbrowser-Setup-3.2.10-x64.exe`** *(рекомендуется)* — однофайловый установщик Windows x64:
  - не требует прав администратора;
  - сохраняет все данные (`Data`), закладки, табло, авторизации и VPN при обновлении поверх старой версии;
  - не меняет браузер по умолчанию без твоего согласия;
  - поддерживает выбор папки и чистое удаление через Windows.
- **`KRbrowser-Portable-3.2.10-x64.zip`** — портативная версия (профиль хранится в папке `Data` рядом с `KRbrowser.exe`).

> [!NOTE]
> При первом запуске Windows SmartScreen может показать «Неизвестный издатель», так как сборка не подписана платным коммерческим EV-сертификатом Windows (самоподписанные сертификаты в систему намеренно не ставятся). Нажми **«Подробнее» → «Выполнить в любом случае»**. Проверить подлинность файлов всегда можно по [SHA256.txt](https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/SHA256.txt).

---

### ✨ Галерея Orbital Glass Final

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/02-mars.png" alt="Марс 2K" />
      <p align="center"><b>Марс 2K</b> · рельеф, кратеры и авто-акцент (охра)</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/03-saturn.png" alt="Сатурн 2K" />
      <p align="center"><b>Сатурн 2K</b> · многослойные кольца, тени и золотой акцент</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/04-singularity.png" alt="Сингулярность" />
      <p align="center"><b>Сингулярность</b> · чёрная дыра и гравитационное линзирование</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/05-tabs-chrome.png" alt="Вкладки и табло на 100 сайтов" />
      <p align="center"><b>Нативная рамка Orbital Glass</b> · объёмные вкладки и табло на 100 сайтов</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/06-personalization.png" alt="Персонализация" />
      <p align="center"><b>Центр управления (14 разделов)</b> · 3D-миры, качество и акценты</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/07-vpn.png" alt="Выдвижная панель VPN" />
      <p align="center"><b>Встроенный VPN (KRNet)</b> · выдвижная панель прямо из тулбара</p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="docs/screenshots/08-control-menu.png" alt="Нативное меню KR" width="76%" />
      <p align="center"><b>Меню управления <code>✦ KR</code></b> · сплит-экран, громкость вкладок, лимит загрузок, скриншоты и панель сайтов</p>
    </td>
  </tr>
</table>

---

### 🚀 Все возможности и фишки

#### 1. Дизайн Orbital Glass Final (нативный Chromium Views/Skia)
- **Собственная рама браузера:** глубокая бесшовная графитовая поверхность, 3D-куб KR слева в полосе вкладок, объёмная активная вкладка-капсула с верхней световой гранью и светящейся каплей, спокойные читаемые неактивные вкладки, плавающая адресная строка со сдержанным фокусом.
- **2K планеты NASA & WebGL-миры (100% оффлайн):**
  - **Земля** — реальные 2K материки, океаны с физическим бликом, отдельный вращающийся слой облаков с тенями, ночные огни городов на тёмной стороне, тонкая голубая атмосфера и мягкий рассвет без белой засветки.
  - **Марс** — 2K рельеф с объёмными кратерами и каньонами, полярная шапка и пылевая атмосфера.
  - **Сатурн** — сплюснутый газовый гигант, многослойные кольца со щелью Кассини и естественными тенями.
  - **Сингулярность** — чёрная дыра с кольцом Эйнштейна, гравитационным линзированием звёзд и объёмным аккреционным диском.
  - **Солнце**, **Затмение**, **Морозный космос**, **Глубокий космос**, **Статичный фон** и **свои обои**.
- **Умная персонализация:** 3 уровня качества графики (**Экономичное / Сбалансированное / Ультра**), **автоподбор акцентного цвета под планету** с ручным переопределением, ползунок прозрачности стекла, сезонные эффекты и **0% нагрузки GPU** при скрытой вкладке или отключённой анимации.
- **Безлимитное Табло:** группы, папки, перетаскивание, пользовательские иконки, аккуратный 2-строчный перенос длинных названий и автоматический компактный режим для 100+ сайтов (проверено на DPI 100%, 125%, 150%).
- **Собственные адреса и Центр управления (14 разделов):** `kr://settings`, `kr://vpn`, `kr://about`, `kr://history`, `kr://downloads`, `kr://bookmarks`, `kr://extensions`, `kr://flags`, `kr://passwords` (при полной совместимости со всеми `chrome://` адресами и расширениями Chrome Web Store).

#### 2. Встроенный VPN `KRNet` (`sing-box 1.14.9`)
- **Автономный single-file модуль** — установка `.NET Runtime` не требуется, VPN работает строго внутри KRbrowser, не ломая остальную систему.
- **Подписки и протоколы:** V2Ray/Base64, Sing-box JSON, Clash/Mihomo YAML; поддержка **VLESS Reality**, **Hysteria2** (включая port-hopping `mport`), **Trojan**, **Shadowsocks**, **VMess**, SOCKS5/HTTP.
- **Защита от утечек:** туннельный пинг серверов, выбор стран в 1 клик, раздельная маршрутизация по доменам, **Fail-Closed Kill Switch**, зашифрованный DoH DNS, защита WebRTC (`disable_non_proxied_udp`), хранение ключей в Windows DPAPI и обновление подписок строго через VPN при активном туннеле.

#### 3. Нативная приватность и блокировщик рекламы
- **KR Privacy Shield (на уровне Blink/Chromium):** 3 режима (**Стандартный / Усиленная / Максимальная приватность**) + исключения по сайтам. Детерминированный per-site farbling Canvas/Audio/WebGL (без поломки GPU и видеозвонков WebRTC), скрытие модели GPU, стандартизация CPU/RAM/шрифтов/экрана, скрытие Battery/NetInfo/Speech и Global Privacy Control (`Sec-GPC: 1`).
- **Блокировщик KRShield:** нативный сетевой фильтр (97 073 домена EasyList/EasyPrivacy) + кешируемая косметика Blink и быстрое исключение текущего сайта.
- **Независимость от сервисов Google:** вырезаны телеметрия, «Я и Google», «ИИ в Chrome», промо синхронизации, кнопка AI Mode и фоновые процессы после закрытия. Сохранены Safe Browsing, песочница Chromium, проверка сертификатов (плюс опциональные российские сертификаты НУЦ Минцифры с привязкой к точному домену), Chrome Web Store и полный доступ к YouTube/Google/Gmail.

#### 4. Медиа, перевод и удобство на каждый день
- **Suno.** Наведи курсор на песню или нижний плеер и выбери **♪ Аудио → Скачать MP3 · yadown.ru**. После клика сервис получит публичную ссылку на песню без параметров и cookies Suno. Используй для своих треков и музыки, которую разрешено скачивать.
- **Скачивание видео прямо из лент (Media Hunter):** ненавязчивая полупрозрачная мини-иконка **`↓`** (28×28 px) в правом верхнем углу видео, которая сама исчезает через 1.6 с бездействия мыши (не отвлекает от просмотра), плавно раскрывается в **`↓ Скачать`** только при наведении на саму иконку и позволяет скрыть её на выбранном сайте. Выбор качества: прямое видео / MP4 Лучшее / 720p / M4A аудио через встроенные `yt-dlp` + `FFmpeg` с соблюдением VPN/Kill Switch; также всегда доступна кнопка `↓ HD` в тулбаре.
- **Мгновенный перевод выделения в 1 клик:** выделил текст (до 2000 символов) → нажал **`Перевести`** → сразу получил перевод без лишних окон, с указанием сервиса (`Google Translate` / `MyMemory`), UTF-8-безопасным разбиением длинных текстов без обрезки, копированием и заменой в полях ввода с откатом `Ctrl+Z`.
- **Закадровый перевод видео (`文A`):** работает «из коробки» на облачном MyMemory для публичных субтитров с озвучкой Windows SAPI, приглушением оригинала и субтитрами + поддержка собственного VOT-сервера.
- **Умная раскладка клавиатуры (`EN ↔ RU`, новинка 3.2.1):** забыл переключить раскладку (`ghbdtn rfr ltkf`) — KRbrowser сам аккуратно исправит в `привет как дела` на стартовой и в обычных полях на сайтах, не трогая пароли, почту, URL, код и реальные английские слова (`github`, `youtube`, `google` и др.). 3 режима в «Поиск и перевод» (**Автоисправление / Только подсказка Tab / Выключено**), ручное переключение **`Alt+Shift+R`** или **`Pause`**, мгновенная отмена **`Ctrl+Z`**.
- **Оптимизация ОЗУ и CPU (новинка 3.2.1):** ленивая декодировка 2K-текстур только активного мира с мгновенным `ImageBitmap.close()` и выгрузкой неиспользуемых WebGL-текстур, адаптивный FPS и пауза при потере фокуса, отказ от лишних per-tile GPU blur-проходов и нулевая инъекция видео-оверлея на обычных текстовых сайтах (ОЗУ стартовой вкладки `-54%`, CPU стартовой `-75%`, потребление на 4 вкладках `-60 МБ` / `-27%` CPU).
- **Продуктивность в меню `✦ KR`:** Split Screen (два сайта рядом или друг над другом, 50/50, 70/30), громкость каждой вкладки 0–200%, скриншоты области / экрана / всей страницы, боковая панель закреплённых сайтов, лимит скорости и автосортировка загрузок по категориям, усыпление неактивных вкладок (Memory Saver).
- **Перенос данных и шифрованный бэкап `KRBOARD2`:** автоимпорт Табло, закладок и истории из Яндекс Браузера, Chrome, Edge, Brave и Opera с выбором профиля (без чтения до твоего согласия) + резервная копия AES-256-GCM (PBKDF2 600 000 итераций) для Табло, закладок, вкладок, истории и настроек.

---

### 🔄 Обновления прямо с GitHub (ECDSA P-256 + SHA-256)

KRbrowser никогда не ставит обновления втихую — все релизы защищены криптографической подписью **ECDSA P-256** (BoringSSL) + проверкой **SHA-256**. При выходе новой подписанной версии браузер тихо (при запуске и каждые 30 минут на любом сайте, отключаемо в «О KRbrowser») проверяет манифест GitHub Releases и включает **мягко мигающую кнопку `↑ Обнова`** прямо в верхнем тулбаре (видна на любом сайте!).

1. Нажми на мигающую **`↑ Обнова`** в тулбаре или открой **`kr://settings`** → **«О KRbrowser»**.
2. Нажми **«↻ Обновить и перезапустить»** — браузер сам скачает установщик в `%TEMP%` с живым прогрессом, проверит цифровую подпись **ECDSA P-256** и **SHA-256**, тихо обновится поверх (сохранив все данные, пароли, закладки, табло и VPN), откроется обратно и сам удалит временные файлы после запуска! *(Также всегда доступна кнопка ручного скачивания `.exe`.)*
3. Для портативной сборки безопасное атомарное обновление с откатом и сохранением `Data` выполняется командой:
   ```powershell
   pwsh -NoProfile -ExecutionPolicy Bypass -File native\update-apply.ps1 `
     -InstallDir "C:\Path\To\KRbrowser" `
     -ZipPath "KRbrowser-Portable-3.x.x-x64.zip" `
     -ManifestPath "update-manifest.json"
   ```
   *(Установленную через Setup EXE версию достаточно просто обновить запуском нового `KRbrowser-Setup-3.x.x-x64.exe` поверх.)*

---

## 🇬🇧 English

**KRbrowser** is an independent desktop web browser for Windows x64 by **Kubik Rubik**, built directly on **Chromium 159** (`proprietary_codecs = true`, H.264/AAC/VP9/AV1/Opus) with a custom native **Orbital Glass** UI shell, 2K NASA planetary worlds, built-in VPN, native anti-fingerprinting, per-video feed downloader, and instant 1-click translation.

Zero Google telemetry, no forced browser accounts, no ads, and no AI clutter in the omnibox — just speed, visual craft, and control over your browsing.

### ⬇ Quick Download

Head to [**Releases → v3.2.10**](https://github.com/xKubikRubikx/KRbrowser/releases/latest):
- **`KRbrowser-Setup-3.2.10-x64.exe`** *(recommended)* — single-file Windows x64 installer (no admin rights required, preserves your `Data` profile on upgrades, never hijacks default browser, supports custom install folder and clean uninstall).
- **`KRbrowser-Portable-3.2.10-x64.zip`** — portable build with self-contained `Data` folder next to `KRbrowser.exe`.

> [!NOTE]
> Binaries are not signed with a commercial Authenticode EV certificate (self-signed certificates are intentionally never installed into Windows), so Windows SmartScreen may show an "Unknown publisher" prompt on first launch. Always verify downloads against [SHA256.txt](https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/SHA256.txt).

### 🌟 Key Features

- **Native Orbital Glass Shell (Views / Skia / ColorMixer):** Seamless deep-graphite frame, isometric 3D KR Cube in the tab strip, volumetric frosted active tab capsule with luminous top reflection & orbital light drop, calm readable inactive tabs, floating omnibox with restrained focus ring, and a 14-section native Control Center (`kr://settings`) plus `kr://` internal URLs (`kr://vpn`, `kr://about`, `kr://history`, `kr://downloads`, `kr://bookmarks`, `kr://extensions`, `kr://flags`, `kr://passwords`) with full `chrome://` & Chrome Web Store compatibility.
- **2K NASA 3D Worlds (100% Offline in `resources.pak`):** WebGL **Earth** (continents, ocean specular glint, separate drifting clouds with shadows, Black Marble city lights, thin Rayleigh atmosphere & gentle sunrise), **Mars** (2K crater/canyon normal-bump relief & dusty horizon), **Saturn** (oblate gas giant, multi-layer Cassini rings & cast shadows), **Singularity** (Gargantua black hole with Einstein lensing), **Sun** (2K plasma & prominences), **Eclipse**, **Frozen Space**, **Deep Space**, **Minimal**, and custom wallpapers. Includes **3 graphics quality tiers** (`Eco / Balanced / Ultra`), **automatic planet-matched UI accent color** with manual override, glass opacity slider, seasonal particles, and automatic **0% GPU pause** in hidden tabs.
- **Unlimited Speed Dial Board:** Groups, folders, drag-and-drop, custom icons, clean 2-line wrapping for long titles, auto-compact dense layout tested up to 100+ tiles across 100%, 125%, and 150% Windows DPI scaling.
- **Built-in VPN `KRNet` (`sing-box 1.14.9`):** Self-contained single-file engine (no `.NET Runtime` needed), toolbar dropdown panel, V2Ray/Base64, Sing-box JSON & Clash/Mihomo YAML subscriptions, VLESS Reality, Hysteria2 (including `mport` hopping), Trojan, Shadowsocks, VMess, real tunnel ping, split routing, Fail-Closed Kill Switch, encrypted DoH DNS, WebRTC leak protection, and Windows DPAPI encrypted key storage.
- **Native Privacy & Ad Blocking:** **KR Privacy Shield** directly in Blink/Chromium (3 tiers + per-site exceptions, deterministic per-site Canvas/Audio/WebGL farbling keeping GPU & WebRTC calls working, hardware/font standardization, `Sec-GPC: 1`) + **KRShield** native network blocker (97,073 EasyList/EasyPrivacy domains + Blink cosmetics). Google telemetry, browser sign-in, Chrome AI, and post-exit background processes are disabled while keeping Chromium sandbox, Safe Browsing, TLS checks, and full access to Google sites & Chrome Web Store.
- **Suno.** Hover over a song or the bottom player and select **Audio → Download MP3 · yadown.ru**. Clicking sends the public song link without query parameters or Suno cookies to yadown.ru. Use only for music you have permission to download.
- **Media Hunter & Translators:** Floating **`↓ Скачать`** Glass pill on every `<video>` in social feeds (closed Shadow DOM, per-document 128-bit nonce, direct MP4/WebM or `yt-dlp` + `FFmpeg` with Job Object cleanup & VPN routing) + toolbar `↓ HD`; **instant 1-click text selection translation** (up to 2000 chars, UTF-8-safe chunking without truncation on fallback, service indicator, toggleable MyMemory fallback, editable replacement with `Ctrl+Z`); and built-in **video voice-over translation (`文A`)**.
- **Encrypted Backups (`KRBOARD2`) & Auto-Import:** AES-256-GCM + PBKDF2 (600,000 iterations) covering Speed Dial, bookmarks, tabs, history (up to 60,000 entries), rules, audio/theme/privacy settings with explicit opt-in guards for custom CA roots and translation providers; privacy-safe per-profile import from Yandex Browser, Chrome, Edge, Brave, and Opera.
- **Smart Keyboard Layout Fixer (`EN ↔ RU`, new in 3.2.1):** Automatically fixes mistyped Russian/English layout (`ghbdtn rfr ltkf` → `привет как дела`) on the New Tab search box and regular web forms while strictly skipping passwords, emails, URLs, code editors, and real English words. Configurable (`Auto / Suggestion Pill (Tab) / Off`), manual flip via `Alt+Shift+R` or `Pause`, instant `Ctrl+Z` undo.
- **Memory & CPU Optimization (new in 3.2.1):** On-demand 2K planet texture decoding with immediate `ImageBitmap.close()` & GPU texture eviction, adaptive FPS with focus-loss auto-pause, zero per-tile GPU blur passes, and zero video-overlay injection on non-video pages (`-54%` NTP renderer RAM, `-75%` NTP CPU, `-60 MB` / `-27%` CPU on 4 tabs).
- **Signed Update Notifications (ECDSA P-256 + SHA-256):** Quiet 6-hour toggleable check of the signed GitHub Releases feed highlights **`✦ KR · ↑`** in the toolbar, shows an Orbital Glass **`↑ Update`** pill on the New Tab page, and provides 1-click installer download in `kr://settings` → About (plus atomic rollback via `native/update-apply.ps1`).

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
