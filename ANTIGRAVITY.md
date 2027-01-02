# KRbrowser 4.6.3 · Кнопка «Поддержка» и постоянная карточка Blook VPN · Актуальный релиз на `main` (2 января 2027)

- **`native/support.js`, `native/liquid.css`:** сердечко на стартовой → капсула `♡ Поддержка` / `♡ Support` (узкие окна ≤540 px — круглая иконка), док миров сдвинут на `+148px`.
- **`native/network.js`:** `#krPartner` (Blook VPN) больше не скрывается при наличии своих серверов/подписок.
- **Проверки и артефакты `v4.6.3` (`Latest`):** `support-dock-test.cjs --ui` (RU + EN), `liquid-test.cjs` (RU/EN, 15 разделов, 1280/425), визуальная проверка скриншотов стартовой (RU/EN) и окна VPN, упакованный `smoke.cjs`, `upgrade-test.cjs` (`4.6.2 → 4.6.3`), `assemble.cjs --test` (`161` файл, `0` расхождений), MSI audit (`294` файла), `verify-versions.ps1` (`VERSION=4.6.3`, `ECDSA=PASS`).
  - `dist/KRbrowser-Setup-4.6.3-x64.exe` (`272.1 MiB`, `FileVersion 4.6.3.0`, `SHA-256: 61B9EADFDC6A2B9B3A0D5383D666C255EB518BF80DE2318E28AA887DDBD74E31`)
  - `dist/KRbrowser-Portable-4.6.3-x64.zip` (`328.3 MiB`, `KRbrowser.exe 4.6.3.0`, `SHA-256: B67463673839190E042E5946950ED3336B719C5AD211EA5E76E4174A0245CD02`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.6.2 · Хотфикс удержания меню KR Translate во время озвучки · Предыдущий релиз на `main` (1 января 2027)

- **Исправление самозакрытия меню (`native/kr_voice.js`, `native/local-voice-test.cjs`):** авто-закрытие панели после первой загрузки моделей привязано к однократному флагу `autoCloseAfterDl`, чтобы при повторном открытии меню во время активной озвучки оно оставалось открытым (проверено автотестом удержания >1.2 с поверх 180 мс тиков).
- **Проверки и артефакты `v4.6.2` (`Latest`):**
  - Пройдены `local-voice-test.cjs` (5/5 с проверкой удержания меню >1.2 с), упакованный `smoke.cjs`, `upgrade-test.cjs` (`4.6.1 → 4.6.2`), `assemble.cjs --test` (`161` файл, `0` расхождений), MSI audit (`294` файла) и `verify-versions.ps1` (`VERSION=4.6.2`, `ECDSA=PASS`).
  - `dist/KRbrowser-Setup-4.6.2-x64.exe` (`272.1 MiB`, `FileVersion 4.6.2.0`, `SHA-256: F4F2F3D845CFD0734767EE8CF00544769BF1A20EDE187CD987C6C6C06BFD8896`)
  - `dist/KRbrowser-Portable-4.6.2-x64.zip` (`328.3 MiB`, `KRbrowser.exe 4.6.2.0`, `SHA-256: 24065C131A1D4BF5023538C02AF8BED488B4920E74ED3C656FF3192D5704B638`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.6.1 · Хотфикс первого запуска и загрузки локальной озвучки KR Translate · Предыдущий релиз на `main` (1 января 2027)

- **Исправление запуска на чистом Windows (`native/live_translate/run_service.py`, `native/vot.h`, `native/package.ps1`):** встроенный embeddable Python 3.11 (`python311._pth`) игнорирует `PYTHONPATH`; добавлен `LiveTranslate/run_service.py`, запускаемый напрямую из `vot.h`.
- **Исправление URL моделей (`native/live_translate/krlive/model_manager.py`):** переведено на `amx-community/GigaEdge-TTS-GGUF` и `TelegramMessenger/TinyASR/resolve/main/models/*.gz` с распаковкой `gzip` (подтверждено полным скачиванием с нуля за 52 с на чистом embeddable Python).
- **Показ ошибок локального сервиса (`native/kr_voice.js`):** вывод `data.localStatus` при `localState === 'error'`.
- **Проверки и артефакты `v4.6.1` (`Latest`):**
  - Пройдены `local-voice-test.cjs` (5/5 на чистом embeddable Python), `smoke.cjs` на упакованном `4.6.1`, `upgrade-test.cjs` (`4.6.0 → 4.6.1`), `assemble.cjs --test` (`161` файл, `0` расхождений), MSI audit (`294` файла) и `verify-versions.ps1` (`VERSION=4.6.1`, `ECDSA=PASS`).
  - `dist/KRbrowser-Setup-4.6.1-x64.exe` (`272.1 MiB`, `FileVersion 4.6.1.0`, `SHA-256: 414FBA1761848AAB47D881C741E5C05C53724AEB33DD365B978B28B6C8A8B3C0`)
  - `dist/KRbrowser-Portable-4.6.1-x64.zip` (`328.3 MiB`, `KRbrowser.exe 4.6.1.0`, `SHA-256: 0F6F100E30F8AF8A9C31FB5C3B144206F39829DE0F3343F7833CE4B2F748DC67`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.6.0 · KR Translate Local Neural Voiceover (GigaEdge TTS), KR Dock Link Routing & Support · Предыдущий релиз на `main` (1 января 2027)

- **KR Translate — локальная нейросетевая озвучка GigaEdge TTS (`native/live_translate/krlive/`, `native/vot.h`, `native/kr_voice.inc`, `native/kr_voice.js`, `native/vot.cjs`, `native/control_center.js`, `native/package.ps1`):**
  - Встроен единственный локальный движок русской нейросетевой озвучки **GigaEdge TTS** (Apache-2.0) через компактный нативный рантайм `audio.cpp` (MIT, `~58 МБ` загрузка по требованию) с полным сохранением облачной озвучки Яндекса (`work/kr-voice/config.json`, вне Git) и 100% локальных субтитров (`TinyASR AVX2 + Silero VAD + OPUS-MT INT8`).
  - Нулевые технические настройки в UI: только **Авто / Облако / На устройстве** + голос **Мужской / Женский** (`voice_2` / `voice_1`, горячее переключение без перезапуска). Автоопределение железа через `audiocpp_server.exe --list-devices --json` (`Vulkan + GigaEdge F16` при ≥1 ГБ свободной VRAM, иначе `CPU AVX2 + GigaEdge F32`, с тихим рантайм-откатом Vulkan→CPU).
  - Снята зависимость от списка сайтов Яндекса: кнопка и меню KR Translate работают на **любых сайтах, локальных видео `file://`, прямых эфирах, встроенных плеерах, в Split View и KR Dock**.
  - Автоматический **Путь A** (готовые субтитры `textTracks` / `<track>` WebVTT / YouTube `captionTracks` с предсинтезом `lookahead=2`, без запуска ASR, и без OPUS-MT для RU) ↔ **Путь B** (ProcessLoopback → Silero VAD → TinyASR → OPUS-MT → потоковый SSE GigaEdge TTS с TTFA ~55–80 мс и плавным ducking).
  - Строгая защита согласия (никакой загрузки без явного клика, в `Авто` — переключение на установленные модели либо предложение скачать `~240 МБ`; явный выбор `Облако` / `На устройстве` сохраняется в `kr.video_translate` и строго соблюдается) и `0` остаточных процессов `krlive`/`audiocpp_server` после остановки.
- **Объединение ветки Codex `feat/support-dock-links` (коммит `b7f070a`) + проверка всех замечаний:**
  - Опциональная автоматическая маршрутизация ссылок в KR Dock (Active / Eco / Unload / скрытая панель, защита OAuth/download/Ctrl/middle/`_blank`/форм/iframe/редиректов).
  - Добровольные ссылки поддержки KRStudio (DonationAlerts) и группы VK в нативном меню KR, разделе «О KRbrowser» и VPN popup (RU/EN).
  - Подтверждено точное сохранение пропорции Split View `30/70` после перезапуска (`1190×211 / 1190×506` в `native/split-test.cjs`).
- **Скриншоты и документация:** обновлены `docs/screenshots/08-control-center.png`, `docs/screenshots/16-kr-translate-menu.png`, `README.md`, `CHANGELOG.md`, `THIRD_PARTY_NOTICES.md`, `native/TRANSLATION.md`, `native/preview.txt`, `TESTS.md`, `PROGRESS.md`.
- **Проверки и артефакты `v4.6.0` (`Latest`):**
  - Пройдены все 15/15 живых тестов на `out/KR/chrome.exe` (`voice-links-test.cjs` 74/74, `smoke.cjs`, `local-voice-test.cjs` 5/5, `voice-test.cjs --both` и `--embed`, `live-translate-test.cjs` 10/10, `support-dock-test.cjs --native`, `--en --ui`, `--services`, `split-test.cjs`, `split-fullscreen-test.cjs`, `dock-integration-test.cjs` 5/5, `liquid-test.cjs`, `notes-storage-test.cjs` 4/4), плюс упакованный `smoke.cjs`, `upgrade-test.cjs` (`4.5.1 → 4.6.0`), `assemble.cjs --test` (`161` файл, `0` расхождений), MSI audit (`303` файла) и `verify-versions.ps1` (`VERSION=4.6.0`, `ECDSA=PASS`).
  - `dist/KRbrowser-Setup-4.6.0-x64.exe` (`272.2 MiB`, `FileVersion 4.6.0.0`, `SHA-256: 0E29AC3ED72E2B1945B31ACA22485451BB7DDF666A37D2E82D49667D17D1C825`)
  - `dist/KRbrowser-Portable-4.6.0-x64.zip` (`328.4 MiB`, `KRbrowser.exe 4.6.0.0`, `SHA-256: FF18A5D750DFA5FB2D7241BE0264AAF3A823B23663AE26D831CE9CA6D1A2898E`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.5.1 · KR Translate в KR Dock и фикс Media Hunter в чатах · Предыдущий релиз на `main` (1 января 2027)

- **KR Translate в боковой панели KR Dock (`native/kr_dock.inc`, `native/kr_dock_layout.h`, `native/dock.cjs`, `native/vot.h`, `native/vot.cjs`, `native/kr_voice.inc`, `native/vot_page.js`):**
  - В шапке открытого приложения KR Dock добавлена компактная кнопка волны KR Translate (левая половина — локальные субтитры / стоп, правая — меню **«Субтитры / Озвучка / Вместе»**).
  - В `KrLiveTranslateHost` добавлена привязка `pinned_to_dock_`, чтобы обычные вкладки не перехватывали субтитры у боковой панели; оверлей адаптируется под узкую ширину (`<= 560 px`).
- **Фикс Media Hunter в мессенджерах (`native/media_overlay.js`):**
  - Исключены контейнеры с полем ввода (`input`, `textarea`, `contenteditable`, `role="textbox"`) и отключена эвристика нижней полосы плеера на `web.telegram.org`, `web.whatsapp.com`, `discord.com` — кнопка `♪ Аудио` больше не перекрывает смайлы и запись голосовых.
- **Проверки и артефакты `v4.5.1` (`Latest`):**
  - Пройдены живой тест обоих фиксов (4/4), `dock-integration-test.cjs` (5/5), `voice-links-test.cjs` (74/74), `smoke.cjs` на упакованном `4.5.1`, `assemble.cjs --test` (`161` файл), MSI audit (`291` файл), `verify-versions.ps1` (`VERSION=4.5.1`, `ECDSA=PASS`).
  - `dist/KRbrowser-Setup-4.5.1-x64.exe` (`272.0 MiB`, `FileVersion 4.5.1.0`, `SHA-256: 3F8F34C4D1FF185F001857C199C424CF7AFDCECAB15838A8DA0F5E7D7CEC14BB`)
  - `dist/KRbrowser-Portable-4.5.1-x64.zip` (`328.3 MiB`, `KRbrowser.exe 4.5.1.0`, `SHA-256: 934828F91E4D6AACC7584486AAB74E812E6A87C4668F9E622E6CF43B62C07CF7`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.5.0 · KR Translate (Subtitles + Voiceover) & UI Polish · Предыдущий релиз на `main` (1 января 2027)

- **Ветка `feat/kr-translate-voice` (коммиты Codex до `3092c12` + релизная сборка `4.5.0`) объединена с `main`:**
  - **KR Translate (`native/kr_voice.h`, `native/kr_voice.inc`, `native/kr_voice.js`, `native/vot.cjs`, `native/vot.h`, `native/vot_page.js`, `native/vot_ui.js`, `native/vot_ui.css`):** единая нативная капсула с волной в тулбаре (левая половина — 100% локальные субтитры / стоп, правая со стрелкой — меню **«Субтитры / Озвучка / Вместе»** в 1 клик с выбором языка до старта), привязка к выбранному встроенному плееру (`WeakDocumentPtr`), расширенный фильтр из 49 доменных записей (фильтр распознавания, без гарантий по всем 49 доменам; фактически подтверждены YouTube и Rutube).
  - **Локальная конфигурация озвучки:** `work/kr-voice/config.json` проверена (непустые `client` + `version`, не отслеживается Git), применена через `node native/assemble.cjs --apply --test` (`TB_HAS_PLACEHOLDER=false`) и встроена в собранный `chrome.dll`. В исходниках Git только плейсхолдеры; условия использования внешнего неофициального сервиса честно описаны в `README.md` и `native/TRANSLATION.md`.
  - **Финальная полировка интерфейса (`native/control_center.js`, `native/liquid.css`, `native/vot_ui.css`, `native/auto_import.js`):** обновлённое окно настроек субтитров с живым предпросмотром, исправлен выбор поисковика в Центре управления и восстановление при индексе `-1`, обновлены разделы поиска, сведений о браузере и плашка импорта.
- **Скриншоты GitHub (`docs/screenshots/`):** добавлены `16-kr-translate-menu.png`, `17-kr-translate-subtitles.png`, `18-kr-translate-settings.png`, обновлены `05-tabs-frame.png` и `08-control-center.png`.
- **Пройденные проверки на финальной сборке `4.5.0`:**
  - `native/voice-links-test.cjs` (74/74), `native/voice-test.cjs --both` (YouTube + Trusted Types CSP + HTTP 206 + субтитры), `native/voice-test.cjs --embed` (iframe), `native/voice-test.cjs --live` (реальный **Rutube** HTTP 206), `native/live-translate-test.cjs` (10/10, `0` фоновых процессов).
  - Полный 9-шаговый предрелизный прогон (`assemble.cjs --test` 161 файл / `0` расхождений, `verify-versions.ps1` `VERSION=4.5.0` / `ECDSA=PASS`, `smoke.cjs`, `liquid-test.cjs`, `notes-storage-test.cjs`, `dock-integration-test.cjs`, `split-fullscreen-test.cjs`, `live-translate-test.cjs`, `upgrade-test.cjs` `4.4.0 → 4.5.0` с сохранением `Data`), MSI audit (`291` файл).
- **Релизные артефакты `v4.5.0` (`Latest`):**
  - `dist/KRbrowser-Setup-4.5.0-x64.exe` (`272.0 MiB`, `FileVersion 4.5.0.0`, `SHA-256: E5DFBD581D3AE6F8CAE6D7D229ACED7BFA10A05E2DB142C940A1D86B95702354`)
  - `dist/KRbrowser-Portable-4.5.0-x64.zip` (`328.3 MiB`, `KRbrowser.exe 4.5.0.0`, `SHA-256: 3EFA8D900E2786275E8A9024576FA8F018607A3622CE1E66D183F663BD51F1DF`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.4.0 · KR Live Translate (Subtitles Edition) · Предыдущий релиз на `main` (31 декабря 2026)

- **Удалён старый переводчик видео (Яндекс / MyMemory / VOT / SAPI)** из тулбара и Центра управления.
- **Интегрирован KR Live Translate (Subtitles Edition)** (`native/vot.h`, `native/vot.cjs`, `native/vot_page.js`, `native/vot_ui.js`, `native/control_center.js`, `native/cryo_board.js`, `native/data_ext.cjs`, `native/package.ps1`, `native/setup_live_translate_runtime.ps1`, `native/TRANSLATION.md`, `native/live-translate-test.cjs`):
  - Нативная кнопка **`CC`** в тулбаре (видна на HTTP/HTTPS/file://) с 5 состояниями (`CC`, `CC · запуск / XX%`, `CC · слушаю`, `CC · перевод`, `CC · ошибка`), 1-клик старт / повторный клик стоп.
  - Прозрачный Shadow DOM оверлей **Dark Liquid Matte** (работает поверх обычного окна, Split View и полноэкранного видео `document.fullscreenElement`, 100% **Trusted Types CSP** без `innerHTML`, плавный потоковый вывод русских фраз без скачков и мерцания) со всеми 8 пользовательскими настройками.
  - Headless-сервис `LiveTranslate/krlive/service.py` (TinyASR AVX2 + Silero VAD + OPUS-MT INT8, `127.0.0.1` + `X-KR-Token` + parent-PID watchdog, `0` фоновых процессов при выключении, загрузка рантайма и моделей по требованию со сверкой SHA-256; в установщик входит ~1.5 МБ кода + DLL без моделей).
  - Реальные замеры: RAM `222–247 МБ` (10-мин плато `273.1 МБ`, дрейф `+3.3 МБ`), CPU `10.1%`, 4K 60fps `0/584` dropped (`0.00%`), задержка `S2S` `0.81–1.04 с`, `0` потерянных фраз.
- **Пройдены все 9/9 предрелизных проверок (`native/release-check.ps1`):** `assemble.cjs --test` (`161` файл, `0` расхождений), `verify-versions.ps1` (`VERSION=4.4.0`, `ECDSA=PASS`), `smoke.cjs`, `liquid-test.cjs`, `notes-storage-test.cjs`, `dock-integration-test.cjs`, `split-fullscreen-test.cjs`, `live-translate-test.cjs` (под строгим Trusted Types CSP), `upgrade-test.cjs` (`4.3.5 → 4.4.0`, `Data` сохранён), MSI audit (`291` файл).
- **Релизные артефакты `v4.4.0` (`Latest`):**
  - `dist/KRbrowser-Setup-4.4.0-x64.exe` (`272.0 MiB`, `FileVersion 4.4.0.0`, `SHA-256: DFF93609CF66CA257F60F99DFB78E4795DE06EC1921B2562194F468088D67C66`)
  - `dist/KRbrowser-Portable-4.4.0-x64.zip` (`328.3 MiB`, `KRbrowser.exe 4.4.0.0`, `SHA-256: 60388354543982898D1ACC809A58B8E50CC98A635B240A88C689E4F7D6BE297C`)
  - `dist/kr-live-translate-opus-en-ru-ct2-int8.zip` (`67.0 MiB`, `SHA-256: CCEE163CF5C24D50A25CAF904EED917175D61FCCAFB808E8FB47F6944CA3E0C6`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).
- **Подробный отчёт:** `KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md`.
- **Архив голосового прототипа `v2-optimized`:** `D:\Project\KRLiveTranslate_Voice_Archive_v2.zip` (вне репозитория браузера).

---

# KRbrowser 4.3.5 · Split View In-Pane Video Fullscreen & Tracked Pre-Release Suite · Предыдущий релиз на `main` (29 декабря 2026)

- **Split View Fullscreen (`native/dock.cjs` → `fullscreen_controller.cc`, `browser_view.cc`; `native/files.json` = 161 файл):**
  - Видео в любой половине Split View разворачивается строго **внутри своей половины** (`FullscreenWithinTab` / `kPseudoContent`) без закрытия Split View, без скрытия второй половины и без перезагрузки страницы.
  - Разрешён прямой 1-клик fullscreen на обеих половинах сплита (`CanEnterFullscreenModeForTab`), выход по **`Esc`** перехватывается в `BrowserView::PreHandleKeyboardEvent` (с маской модификаторов, устойчивой к `NumLock`/`CapsLock`, и для активной, и для неактивной половины) + `HandleUserPressedEscape` с `will_cause_resize = false`.
- **KR Dock Rail Auto-Hide (`native/dock.cjs` → `browser_view_tabbed_layout_impl.cc`):** 48-пиксельная рельса автоматически скрывается при обычном полноэкранном режиме окна (`IsFullscreen()`).
- **Предрелизный набор автотестов в Git (`native/release-check.ps1`):** 8/8 проверок PASS (`assemble --test`, `verify-versions.ps1`, `smoke.cjs`, `liquid-test.cjs`, `notes-storage-test.cjs`, `dock-integration-test.cjs`, `split-fullscreen-test.cjs`, `upgrade-test.cjs`).
- **Опубликован GitHub Release `v4.3.5` (`Latest`):**
  - `dist/KRbrowser-Setup-4.3.5-x64.exe` (`271.4 MiB`, `FileVersion 4.3.5.0`, `SHA-256: A9CC1FC48E234042C090B5D482D52BEF47730B40BE8A4E8BFC5D49D990722741`)
  - `dist/KRbrowser-Portable-4.3.5-x64.zip` (`327.6 MiB`, `KRbrowser.exe 4.3.5.0`, `SHA-256: 8AEE4A2DBB446991031DB8B35B58AA1A878ED90A32348AD41E975607DD93262B`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.3.4 · KR Dock Helpers, True Video Fullscreen & Taskbar Shortcut Fix · Предыдущий релиз на `main` (29 декабря 2026)

- **KR Dock (`native/kr_dock.inc`, `native/kr_dock_layout.h`, `native/dock.cjs`):**
  - Подключены **Умная раскладка**, **перевод выделения** и **Media Hunter** (`KrTranslate`, `KrMedia`, `KrDlp`) через `kr_dock::AttachKrTabHelpers()` при загрузке любого приложения в KR Dock.
  - Реализован **настоящий полноэкранный режим на весь монитор** для видео из KR Dock (`EnterFullscreenModeForTab` / `ExitFullscreenModeForTab` / `Esc` + `KrDockView::SetFullscreenActive` + полноразмерный layout в `browser_view_tabbed_layout_impl.cc`).
  - Расширен `ParseUnreadFromTitle()` для распознавания `(N)`/`[N]` в любом месте заголовка (`Входящие (17) — Gmail`, ВК, WhatsApp, Telegram).
- **Установщик и автообновление (`installer/generate.cjs`, `installer/Setup.cs`):** убрана привязка ярлыков к удаляемому кэшу MSI (`{GUID}\KR.ico`), тихое обновление сохраняет выбор пользователя по ярлыку на Рабочем столе (`ADDLOCAL=Core` если ярлыка нет) и вызывает `SHChangeNotify`.
- **Опубликован GitHub Release `v4.3.4` (`Latest`):**
  - `dist/KRbrowser-Setup-4.3.4-x64.exe` (`271.4 MiB`, `FileVersion 4.3.4.0`, `SHA-256: EEE55487B5B8FFBC5928F96A5605A36CB83B5B0A0D8A744542D6EC0D0BE930A1`)
  - `dist/KRbrowser-Portable-4.3.4-x64.zip` (`327.6 MiB`, `KRbrowser.exe 4.3.4.0`, `SHA-256: 957AB3E12035BFF350D4E7F1EB247ED5169462F0E0D47312F963E317CFEFE10B`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, `VERSION_PARITY_OK`).

---

# KRbrowser 4.3.3 · Notebook IndexedDB & Data Safety, Auto EXE Versioning · Предыдущий релиз на `main` (29 декабря 2026)

- **Критическая доработка сохранности данных Блокнота (`native/kr_notes.js`, `native/kr_notes.css`, `native/kr_network.cc`):**
  - Основное хранилище переведено на **IndexedDB (`kr-notebook-db`)** с rolling-резервной копией (`main` + `backup`) и автоматической безопасной миграцией существующих заметок из `localStorage['kr-notebook-v1']`.
  - Добавлено нативное атомарное резервное сохранение на диск профиля (`notes-backup-save` / `notes-backup-load` → `<Profile>\KRNotesMedia\notebook-backup.json` + `.prev.json` через временный файл и `base::ReplaceFile`).
  - Полностью убрано молчаливое проглатывание ошибок записи: при ошибке/переполнении IndexedDB показывается баннер предупреждения (`.np-alert`) с кнопками **«⬇ Экспорт JSON»**, **«↻ Повторить»** и **«↺ Восстановить копию»**, статусом `⚠ Не сохранено` и защитой `beforeunload`.
  - Исключены гонки и конфликты при редактировании из разных окон: `BroadcastChannel` + `navigator.locks` + по-листовое слияние с созданием `(копия конфликта)` при одновременных расходящихся правках одного листа + счётчик `localMutationGen` (устранена гонка перезаписи при быстром наборе во время коммита IDB).
- **Автоматическая генерация версий EXE (`native/Launcher.cs`, `installer/Setup.cs`, `native/package.ps1`, `installer/build-setup.ps1`, `native/verify-versions.ps1`):**
  - Убрана захардкоженная `4.1.0.0`; `AssemblyVersion`, `AssemblyFileVersion` и `AssemblyInformationalVersion` генерируются автоматически из `VERSION` (`4.3.3.0`) со строгой проверкой после компиляции и единым пре-релизным скриптом `native/verify-versions.ps1`.
- **Улучшения установщика и обновлятора (`installer/Setup.cs`, `installer/build.ps1`, `native/update-apply.ps1`):**
  - В `Setup.cs` добавлен `REINSTALLMODE=amus` для гарантированной перезаписи `chrome.dll` при равной версии Chromium (`159.0.8154.107`).
  - В `native/update-apply.ps1` добавлена нативная CNG ECDSA P-256 верификация на Windows PowerShell 5.1 (.NET 4.8).
- **Опубликован GitHub Release `v4.3.3` (`Latest`):**
  - `dist/KRbrowser-Setup-4.3.3-x64.exe` (`271.4 MiB`, `FileVersion 4.3.3.0`, `SHA-256: C47E687B05ABA365AFC4595863E3B30E5ABF344903FFD4E253B1D283F4BF53AD`)
  - `dist/KRbrowser-Portable-4.3.3-x64.zip` (`327.6 MiB`, `KRbrowser.exe FileVersion 4.3.3.0`, `SHA-256: 54EEB8E07FBC9F5C085909DC22D56F2C69E1F9B652297D56A34CB6D80BC58724`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`, проверен `sign-manifest.cjs`).

---

# KRbrowser 4.3.2 · Startup Crash Fix, KR Dock Native Vector Icons & Working Zoom · Предыдущий релиз (29 декабря 2026)

- **Критическое исправление запуска после обновления (`native/dock.cjs` → `chrome/browser/ui/views/frame/app_menu_button.cc`, `native/files.json` = 160 файлов):** устранён `CHECK(element)` краш в `AppMenuButton::GetAnchor()` при появлении `SessionCrashedBubble` до показа окна (после тихого обновления/аварийного выхода). Проверено на изолированной копии `Preferences` с `exit_type: "Crashed"` (`RUNNING_OK`).
- **KR Dock (`native/kr_dock.inc`, `native/kr_network.cc`):**
  - Все кнопки в шапке и внизу рельсы переведены на нативные векторные иконки Chromium (`KrDockIconButton`: `kArrowBackIcon`, `kRefreshIcon`, `kMobileIcon`/`kDesktopWindowsIcon`, `kOpenInNewIcon`, `kKeepIcon`/`kKeepOffIcon`, `kDockToRightIcon`/`kDockToLeftIcon`, `kCloseIcon`, `kAddIcon`, `kSettingsIcon`, `kLeftPanelCloseFlippableIcon`/`kRightPanelCloseFlippableIcon`) в стиле Dark Liquid Matte без серых квадратов.
  - Масштабирование `50–150%` перенесено в `PreHandleKeyboardEvent` (`Ctrl +`/`−`/`0`) + добавлен `ContentsZoomChange` (`Ctrl + колесо мыши`).
  - Исправлен переключатель `Моб / ПК` для Gmail / Яндекс Почты (переход на корневой `cfg_.url` при смене режима).
- **Обновлена галерея скриншотов и GitHub:** добавлены свежие `1920×1080` скриншоты (`13-kr-dock.png`, `14-notebook.png`, `15-media-studio.png`, обновлены `05-tabs-frame.png` и `08-control-center.png`), обновлены двуязычный `README.md` и описание репозитория на GitHub.
- **Опубликован GitHub Release `v4.3.2` (`Latest`):**
  - `dist/KRbrowser-Setup-4.3.2-x64.exe` (271.4 MiB, `SHA-256: 260952AD796727FCF1C4DA31081240932EB3705675398EC77B72D2FB48D9BE23`)
  - `dist/KRbrowser-Portable-4.3.2-x64.zip` (327.6 MiB, `SHA-256: D6A7E7FF22FCD03808FC567473BADBD557BA5E1C4997CFDFB607796B80CC8464`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`).

---

# KRbrowser 4.3.1 · KR Dock Mobile View, Toolbar Toggle & Notebook Inline Links · Предыдущий релиз на `main` (29 декабря 2026)

- **KR Dock (`native/kr_dock.inc`, `native/dock.cjs`, `native/kr_network.cc`, `native/control_center.js`):** добавлен переключатель **`Моб` / `ПК`** в шапке панели и ПКМ-меню (нативный `UserAgentOverride` + `Sec-CH-UA-Mobile: ?1`, для ВК включён по умолчанию), независимое масштабирование `75–150%` (`Ctrl +`/`−`/`0` + `HostZoomMap::SetTemporaryZoomLevel`) и кнопка `kDockToLeftIcon` на тулбаре рядом с Блокнотом.
- **KR Блокнот (`native/kr_notes.js`, `native/kr_notes.css`):** убран нижний дубль ссылок — ссылки кликабельны прямо внутри строки текста (`contenteditable` без `innerHTML`), добавлен крестик `×` (и средняя кнопка) на вкладках-листах (пустой лист закрывается в 1 клик, заполненный — по подтверждению с физическим удалением файлов из `KRNotesMedia\`).
- **Опубликован GitHub Release `v4.3.1` (`Latest`):**
  - `dist/KRbrowser-Setup-4.3.1-x64.exe` (271.4 MiB, `SHA-256: CC66F7A26CBE6C9728AFD4514535D118AA15156FBB8E0689F132E2066D9924EF`)
  - `dist/KRbrowser-Portable-4.3.1-x64.zip` (327.6 MiB, `SHA-256: F7469348D69A0069F519BC6DFA0ADC2FD112F3C1374D14349032AAE90A6E7A4E`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`).

---

# KRbrowser 4.3.0 · KR Dock · Предыдущий релиз (29 декабря 2026)

- **Ветка `feature/kr-dock` объединена в `main`, опубликован GitHub Release `v4.3.0` (`Latest`) в `xKubikRubikx/KRbrowser` с 4 файлами:**
  - `dist/KRbrowser-Setup-4.3.0-x64.exe` (271.4 MiB, `SHA-256: 021F6FA3E2E3F924902667DF2628E1A51DAE47B67FBA9152B720FE1B30F7BA01`)
  - `dist/KRbrowser-Portable-4.3.0-x64.zip` (327.6 MiB, `SHA-256: ECB74F68A3F3497F591E7ED41CFD51C624CFCBC01D921FCE0DEC4EA1F81DBBCD`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`).
- **Нативный KR Dock (`native/kr_dock_layout.h`, `native/kr_dock.inc`, `native/dock.cjs`, `native/control_center.js`, `native/kr_network.cc`):** независимая боковая панель веб-приложений на полноценных `content::WebContents` (без `iframe`), с нулевым изменением ABI `BrowserView` (статический реестр `BrowserView* → KrDockView*`). Поддерживает 8 пресетов (Telegram Web, WhatsApp Web, ВКонтакте, Discord, ChatGPT, Google Gemini, Gmail, Яндекс Почта — не загружаются автоматически) + любые пользовательские сайты, перетаскивание иконок, контекстное меню, изменение ширины с запоминанием на приложение, режимы Сдвиг/Поверх, слева/справа, полное скрытие, OAuth popups (`window.opener`), внешние ссылки в обычных вкладках, уведомления, счётчик непрочитанных из `TitleWasSet`, ленивую инициализацию (`0` загруженных на старте) и 3 режима жизненного цикла (`active` / `eco` / `unload`, защита активного аудио/звонков).
- **Split View Home (`native/dock.cjs` → `browser_commands.cc`, `toolbar_view.cc`):** новая половина Split View открывает стартовую страницу KRbrowser вместо `tab-search` + добавлена кнопка `⌂ Главная в этой половине`.
- **Выравнивание фавиконок вкладок (`native/dock.cjs` → `tab.cc`):** `favicon_bounds` выровнен по вертикальному центру `contents_rect` на 100%, 125% и 150% DPI без изменения геометрии капсул Dark Liquid Matte.
- **KR Блокнот (`native/cryo.cjs`, `native/kr_network.cc`, `native/kr_notes.js`, `native/kr_notes.css`):** новая иконка блокнота с карандашом (`vector_icons::kEditSquareIcon`), кликабельные ссылки в тексте, локальные медиа-вложения (фото/скриншоты `Ctrl+V`/видео/аудио) в `<Profile>\KRNotesMedia\` (0 Base64 в JSON, загрузка видео/аудио по клику, сохранность после удаления оригинала и мгновенное физическое `base::DeleteFile` при удалении из блокнота).
- **Полный отчёт:** `KR_DOCK_REPORT.md`.

---

# KRbrowser 4.2.0 · Tactile Paper Notebook & Built-in KR Media Studio · Предыдущий релиз (29 декабря 2026)

- **Тактильный бумажный Блокнот (`native/kr_notes.js`, `native/kr_notes.css`, `native/cryo.cjs`, `native/kr_network.cc`):** кнопка `kNotesIcon` слева на тулбаре после `← → ↻` открывает нативный `SidePanel` (`SidePanelEntryId::kFeed`, без заголовка, слева по умолчанию через `kSidePanelAlignmentOverrides["kFeed"] = false`, ходит по всем вкладкам, `0 МБ` ОЗУ когда закрыт). Тёмная бумага Moleskine + тёплая кремовая бумага, 4 разлиновки, цветные листы-закладки, чеклисты, `📎 Ссылка вкладки` (`notes-tab` / `notes-open`), Drag & Drop, перекидывание влево/вправо (`notes-flip`), поиск (`Ctrl+F`), экспорт `.md`.
- **Встроенная локальная KR Медиа-студия (`native/kr_studio.h`, `native/kr_studio.js`, `native/kr_studio.css`, `native/cryo_board.js`, `native/independence.cjs`, `native/network.cjs`, `native/webui.cjs`):** кнопка `✂ Медиа` справа от шестерёнки на главной (`🪐 Миры | ⚙ | ✂ Медиа`) и пункт `✂ Медиа-студия` в меню `⋮ KR`. 100% локальная обрезка и конвертация видео/аудио на базе встроенного `Media\ffmpeg.exe` (`+0 МБ` к установщику) с нативным потоковым `WebUIDataSource::SetRequestFilter` (`/kr-studio-media/<token>.<ext>`, `0` открытых локальных TCP-портов, нативный HTTP Range), COM STA `IFileOpenDialog` (`CreateCOMSTATaskRunner`), 200-полосной волной, пресетами `15/30/60s/Full`, быстрым MP4 (`-c copy`), точным MP4, MP3 320k / M4A / WAV, GIF, Fade In/Out, Mute, сжатием для Telegram и `Показать в папке`.
- **Иконка расширений (`native/cryo.cjs`):** заменена с `kTuneIcon` на классический пазл `vector_icons::kExtensionFilledIcon`.
- Опубликован GitHub Release `v4.2.0` (`Latest`) в `xKubikRubikx/KRbrowser` с 4 файлами:
  - `dist/KRbrowser-Setup-4.2.0-x64.exe` (271.4 MiB, `SHA-256: D9E8D778F2D93398348F7E789A004F70AFB5EC40FEF7B51908341752A499C7A4`)
  - `dist/KRbrowser-Portable-4.2.0-x64.zip` (327.5 MiB, `SHA-256: DC6BBA6DD240A934615A104120B8A6802A20F778587376E9B24910FCAD07DB13`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`).

---

# KRbrowser 4.1.2 · VPN Stability (SOCKS5) & Quick Extensions Toggle · Предыдущий релиз (29 декабря 2026)

- **Стабильность встроенного VPN (`native/kr_network.cc`, `vpn/Core.cs`, `vpn/Links.cs`):** переход с `http://127.0.0.1:<port>` на `socks5://127.0.0.1:<port>` (нативный Chromium silent-retry + 0 утечек DNS), локальный `bootstrap_dns` (`type: "local"`) для резолва адреса VPN-сервера (без сбросов ТСПУ на прямом `1.1.1.1:443`), `tcp_keep_alive: "30s"`, `tcp_keep_alive_interval: "10s"`, `connect_timeout: "10s"`, `packet_encoding: "xudp"` для VLESS, `interrupt_exist_connections: false` в `urltest`.
- **Кнопка быстрого переключения расширений на панели (`native/cryo.cjs` → `toolbar_view.h/cc`):** иконка тумблеров (`vector_icons::kTuneIcon`) перед `VPN` открывает Dark Liquid Matte поповер со всеми включёнными и выключенными расширениями, мгновенными `views::ToggleButton` (без закрытия поповера) и кнопкой `Все расширения…` (`IDC_MANAGE_EXTENSIONS`).
- Опубликован GitHub Release `v4.1.2` (`Latest`) в `xKubikRubikx/KRbrowser` с 4 файлами:
  - `dist/KRbrowser-Setup-4.1.2-x64.exe` (271.4 MiB, `SHA-256: 99F801530E8C58995E891A6B70938804764AF2C055405EA772EE14E0346CAEA1`)
  - `dist/KRbrowser-Portable-4.1.2-x64.zip` (327.5 MiB, `SHA-256: 1936A53E5D867A62E22726D9564AF64663F4A1F981C9A1FB81952A979D8C3E8C`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`).

---

# KRbrowser 4.1.1 Hotfix · Актуальный релиз на `main` (29 декабря 2026)

- **Хотфикс белого экрана Новой вкладки после сворачивания окна > 8 с (`native/singularity_bg.js`):** после `WEBGL_lose_context.loseContext()` в `disposeMainPipe()` старый `<canvas id="krCryoCanvas">` удаляется и заменяется свежим скрытым `<canvas>` (с фоном `#080D15`), добавлена обработка системного `webglcontextlost` и проверка `isContextLost()`. Вся экономия RAM/VRAM из `4.1.0` сохранена.
- Опубликован GitHub Release `v4.1.1` (`Latest`) в `xKubikRubikx/KRbrowser` с 4 файлами:
  - `dist/KRbrowser-Setup-4.1.1-x64.exe` (267.0 MiB, `SHA-256: 415BE0B75354B9773CA75FF09C98190CF72A9D139321E704E8D5A157132CF8F4`)
  - `dist/KRbrowser-Portable-4.1.1-x64.zip` (327.3 MiB, `SHA-256: 630A30F1BF59908550899982516A4589B8A62A967DCCD6775032C48B6F384A3B`)
  - `dist/SHA256.txt` и `dist/update-manifest.json` (обе подписи ECDSA P-256 `KRUPDATE1` + `KRSETUP1` существующим ключом, верифицированы).
  - MSI audit: 280 файлов, user-scope, 2 ярлыка — PASS.

---

# KRbrowser 4.1.0 Performance Edition · Актуальный релиз на `main` (29 декабря 2026)

- **Ветка `performance/4.1` (`a06fd68`) объединена в `main`**, опубликован GitHub Release `v4.1.0` (`Latest`) в `xKubikRubikx/KRbrowser` с 4 файлами (`KRbrowser-Setup-4.1.0-x64.exe`, `KRbrowser-Portable-4.1.0-x64.zip`, `SHA256.txt`, подписанный `update-manifest.json` с обеими подписями ECDSA P-256 `KRUPDATE1` и `KRSETUP1`).
- Релизные артефакты `4.1.0`:
  - `dist/KRbrowser-Setup-4.1.0-x64.exe` (267.0 MiB, `SHA-256: C4F75D06CDDFC99A2943F39D26AC760BE7BB5604EAA9B621E4F84CCBA6D6B7E5`)
  - `dist/KRbrowser-Portable-4.1.0-x64.zip` (327.3 MiB, `SHA-256: D661538463E7A49F4146017198B65EB70BA4F004B5DE1480049B18CBC23D55EF`)
  - MSI audit (`8BDC5EE69E7FF2D50C7B6082AF397B9FEF3476570CA7EDD32387CEE76FE10190`): 280 файлов, user-scope, 2 ярлыка — PASS.
- Базовая локальная `4.0.0` (`release/KRbrowser-4.0.0-dev`) сохранена нетронутой.
- Полный сравнительный отчёт (`4.0.0` / `первоначальная 4.1.0` / `доработанная 4.1.0` / `Google Chrome 159`) и по-процессный аудит 50 вкладок: `PERFORMANCE_REPORT.md`.
- **Ключевые результаты Round 2 (100% сохранение утверждённого дизайна Dark Liquid Matte, песочницы, Site Isolation, TLS, Privacy Shield, KRShield, VPN/Kill Switch, Media Hunter/VK/Suno, локализации, перевода, доступности и озвучивания):**
  - **50 вкладок RAM:** `2455.7 МБ` (4.0.0) / `2479.9 МБ` (R1) → **`1984.7 МБ`** (залп, `-19.2%`, в пределах `+3.6%` от Chrome `1915.5 МБ`) и **`1724.2 МБ`** в установившемся режиме (`-10.3%` легче Chrome `1922.7 МБ`!).
  - **10 / 30 вкладок RAM:** **`757.0 МБ`** (`-15.3%`) и **`1364.0 МБ`** (`-19.3%`, паритет с Chrome `1353.8 МБ`).
  - **После закрытия 40 вкладок:** `1306.1 МБ` (4.0.0) / `1222.6 МБ` (R1) → **`745.7 МБ` / 19 процессов** (`-42.9%`, легче Chrome `762.6 МБ` / 23 процесса!).
  - **Тёплый старт `chrome.exe`:** `891 → 554 мс` (`-37.8%`); холодный: `6035 → 1491 мс` (`-75.3%`); реальный `KRbrowser.exe`: `657 мс` холод. / `623 мс` тёпл., `0` остаточных процессов.
  - **Персонализация:** `692.0 → 535.4 МБ`, CPU `5.21% → 0.68%` (`-86.9%`). **Аудио + Media Hunter:** `392.8 МБ / 0.49% CPU` (легче Chrome). **4K видео:** `581.6 МБ`, `0.58% CPU`, `0` dropped frames.
- **Основные архитектурные изменения (Round 1 + Round 2):**
  - **Zero-RAM Blink-native косметический фильтр KRShield** (`native/filters/cosmetic.cjs`, `native/filters/cosmetic-renderer.inc`, `native/theme/kr_document_tone.h`, `third_party/blink/renderer/core/css/kr_cosmetic_data.inc` + `style_resolver.cc`): 12 805 `#id`/`.class` переведены из per-document 190-КБ `InsertStyleSheet` (`+5.3 МБ`/рендерер) в общие read-only `.rodata` `std::array` таблицы + `base::span` O(log N) хук в `StyleResolver::MatchAllRules` (`0 байт` приватной кучи на вкладку).
  - **Отключение `fieldtrial_testing_config.json` без флага** (`native/perf_opt.cjs` → `components/variations/service/variations_field_trial_creator.cc`): приведено к поведению официального Chrome; устранило утечку 10 закрытых рендереров `TransientKeepAlivePolicy` (`-360 МБ`) и canary-оверхед (`-148 МБ`).
  - **Событийный `KrVideoTranslate`** (`native/vot.h`): убрано создание `ISOLATED_WORLD_ID_CHROME_INTERNAL` V8-контекста на обычных текстовых страницах (`DidFinishLoad` только для `IsVideoHost`, остальные — по `MediaStartedPlaying(has_video)`).
  - **Возвращены функциональные компоненты Chromium** (`native/perf_opt.cjs` → `component_updater/registration.cc`): `ScreenAI`, `TranslateKit` (+ языковые пакеты) и `WasmTtsEngine` сохранены (on-demand), профиль `14.14 МБ` (меньше Chrome `15.28 МБ`).
  - **Memory Saver по умолчанию + адаптивный таймаут + ленивое восстановление сессий** (`native/perf_opt.cjs`).
  - **WebGL Round 2** (`native/singularity_bg.js`, `native/control_center.js`): timer-paced VSync без 100-Гц rAF busy-polling, запрет инициализации WebGL на скрытых NTP, один активный `WebGLProgram` на `mainPipe`, полное освобождение контекста (`WEBGL_lose_context` + `1×1` canvas) через 8 с скрытия / `pagehide` / `minimal` / custom bg.
  - **Кэширование `cc::PaintShader` в нативном Views UI** (`native/matte.patch` — `location_bar_view.cc`, `horizontal_tab_style_views.cc`, `vertical_tab_style_views.cc`) с 0 визуальных отличий.
  - **Media Hunter & скрипты** (`native/kr_media.cc` zero-alloc fast-reject, `native/media_overlay.js` динамические `scroll`/`resize` listeners + кэш `videoEls`/`audioEls`, `native/cryo_board.js` rAF-throttle + кэш rect, `native/media_dlp.h` `OnFocusChangedInPage` + `WeakDocumentPtr` + `120 мс` дебаунс, `native/kr_network.cc` ленивый `KRNet.exe`, `native/Launcher.cs` кэш-маркеры).
- Постоянный стенд A/B-замеров: `native/perf-bench.cjs`.

---

# KRbrowser 4.0.0 · Dark Liquid Matte · Актуальное состояние релиза (28 декабря 2026)

Перед работой сверь `VERSION`, `git status`, `git log -1` и последний релиз на GitHub (`xKubikRubikx/KRbrowser`).

- **Ветка `main` обновлена до финального релиза `4.0.0` (Dark Liquid Matte)**:
  - Утверждённый Димой дизайн из `design/kr4-dark-liquid-matte` (`0548bc2`) полностью объединён с `main` (`3.2.13`) без потери функций и без изменения визуального дизайна Codex (капсульные вкладки, высота панели, адаптивные цвета миров, вихри Сатурна, матовые плитки, разделитель поисковика и векторная SVG-кнопка поиска).
  - Выполнена полноценная инкрементальная нативная сборка из дерева Chromium `native/src` (`resources.pak` через `grit`/`pak_util.py`, 8 изменённых `.obj`, `mixers.lib`, линковка `out/KR/chrome.dll`).
  - Установщик `Setup.exe` и `art.ps1` оформлены в единой палитре 4.0 Dark Liquid Matte с сохранением адаптивной локализации RU/EN.
  - Все 12 демонстрационных скриншотов `1920×1080` в `docs/screenshots/` обновлены с живого `KRbrowser 4.0.0` (главный скриншот README — `03-saturn.png`), `README.md` обновлён на двух языках (EN → RU).
  - Пройдены `native/liquid-test.cjs`, `native/i18n-test.cjs`, `native/smoke.cjs`, `native/audio-hunter-test.cjs` (8/8), аудит MSI (280 файлов, 0 `--lang=ru`), изолированный тест обновления `3.2.13 → 4.0.0` с сохранением профиля `Data`, подпись `dist/update-manifest.json` существующим ключом ECDSA P-256 (`KRUPDATE1` + `KRSETUP1`).

## KR4 · утверждённый Димой дизайн · 28 декабря 2026 (архив ветки дизайна)

Продолжай в design/kr4-dark-liquid-matte. Дима одобрил текущую версию после замены маленькой стрелки возле выбора поисковика на SVG. Сохрани капсулы, высоту панели, цвета миров, облачные вихри Сатурна, матовые плитки и разделитель у поисковика. Отдельного запроса на публикацию 4.0 не было.

- Локальная копия — release/KR4-Preview/KRbrowser.exe, снимки в подпапке Preview. Профиль отдельный. По умолчанию Земля, для золотой темы выбрать Миры → Сатурн. Плитки на снимках тестовые.
- Актуальная команда из корня проекта — node native/kr4-preview.cjs. Она заменила временные скрипты в work. Требуются собранное native/src/out/KR и release/KRbrowser-3.2.13-dev той же ревизии. При существующей копии создаёт новую папку с суффиксом, не трогает Data. Скрипт предназначен только для локального просмотра дизайна.
- Проверка — node native/liquid-test.cjs release/KR4-Preview/Application/chrome.exe. Поменяй путь при использовании папки с суффиксом. Новая кнопка и выбор поисковика находятся в native/cryo_board.js и native/liquid.css. Нативный интерфейс — native/matte.patch и native/singularity.cjs. Табло — native/independence.cjs. Планеты — native/singularity_bg.js.
- Это локальная сборка с базой 3.2.13. Для релиза отдельно собрать полное дерево штатным способом. Не переносить тестовые профили, не заменять ключи, не публиковать без просьбы владельца.


# KRbrowser 3.2.13 · Передача проекта

Перед работой сверь VERSION, git status, git log -1 и последний релиз на GitHub. История PROGRESS.md и TESTS.md содержит и старые этапы. Для 3.2.13 смотри последние записи. Не откатывай изменения, сделанные после 3.2.8.

- В 3.2.13 реализована полноценная адаптивная локализация RU / EN:
  - Убраны захардкоженные `--lang=ru` из `native/Launcher.cs`, `installer/Setup.cs` и `installer/generate.cjs`. При первом запуске язык определяется по Windows UI Culture (`ru` → `"ru"`, английский и все остальные языки → `"en-US"`), с сохранением штатной многоязычности Chromium (`50+` `.pak` локалей в `chrome://settings/languages`).
  - Единый расширяемый слой локализации: C++ (`native/kr_settings.h` `DetectWindowsUiLang` / `IsSupportedUiLang` / `ResolveUiLang` / `kr.ui_lang` + `Local State` `intl.app_locale` + `kr-relaunch`), WebUI (`app/kr/home.html` `$i18n{language}` + `app/kr/home.js` `window.krI18n`), Центр управления (`native/control_center.js` выбор `auto` / `ru` / `en` + кнопка перезапуска), переводчик (`native/translate.h`), импорт (`native/auto_import.h`), VPN (`native/network.js`), обновлятор (`native/updater.js`), VOT (`native/vot.cjs`), английский `chromium_strings.grd` (`native/independence.cjs`) и установщик/автообновлятор (`installer/Setup.cs` с поддержкой `--lang=en`/`--lang=ru` для проверки).
  - Добавлен постоянный живой тест `native/i18n-test.cjs` (проверяет `--lang=en` с 0 утечек кириллицы по всем 14 разделам + VPN + `chrome://settings`, `--lang=ru`, `--lang=de` fallback на английский при немецком Chromium, и ручное переключение с сохранением в `Local State` без `--lang`).
- В 3.2.12 панель закладок (`bookmarks::prefs::kShowBookmarkBar` / `kBookmarkBarVisibilityState` в `components/bookmarks/browser/bookmark_utils.cc` через `native/polish.cjs` и `native/kr_settings.h`) включена **по умолчанию на всех вкладках** (`true` / `kAlwaysShow`), с полным сохранением возможности отключить её в любой момент (`Ctrl+Shift+B`, ПКМ или Центр управления → Оформление).

## Media Hunter Audio 2.1 (DASH / VK / okcdn.ru) и Suno

- В 3.2.11 устранены три корневые проблемы скачивания DASH-музыки VK (`vd*.okcdn.ru`, ошибка «Получен неполный фрагмент потока»):
  - `native/kr_media.h` + `native/kr_media.cc` + `native/media_dlp.cjs`: определение фрагментов не ограничено HTTP 206 — HTTP 200 fMP4/WebM-сегменты (`bytes=`, `range=`, `ct=12` `< 1 МиБ` на том же хосте/ID, что и DASH/HLS-манифест) коррелируются с родительским манифестом (поднимают его наверх списка, помечают `is_audio`, а видео-сегменты помечают `has_video`), после чего не засоряют выдачу. Обычные прямые `MP3`/`FLAC`/`WAV`/`OGG` файлы не затрагиваются.
  - `native/media_overlay.js`: скоринг аудиоисточников отдаёт приоритет незашифрованному аудио-DASH/HLS (`550+`) над fMP4/WebM-фрагментами (`120`), учитывает свежесть трека (штраф за устаревание `> 2 с` при переключении песен), игнорирует скрытые/упавшие `<audio>` элементы (`a.error` / `readyState === 0`) и предпочитает полные потоки при совпадении токенов карточки.
  - `native/media_dlp.h`: `TryFallbackAudio()` больше не требует `item.is_audio` — при обнаружении фрагмента (`SniffKind::kFragment` / `-12`) автоматически подбирает парный `DASH`/`HLS` манифест по аффинности (хост + `mid`/`id`/`subId` → хост → домен CDN → свежий аудиопоток, исключая `has_video`) и передаёт его в полноценный парсер `ParseDashAndDownload()` с разэкранированием XML-сущностей (`&amp;`), выбором аудиотрека максимального `bandwidth`, поддержкой `<SegmentBase>`, `<SegmentTemplate>` (`SegmentTimeline` + `r="-1"` + фиксированный `duration` + `$Number%0Nd$`) и `<SegmentList>` (`sourceURL`/`media`/`range`/`mediaRange`) с обязательным `<Initialization>` и защитой от `<ContentProtection>` DRM.
- Базовая архитектура Media Hunter Audio 2.0 (`native/kr_media.h`, `native/kr_media.cc`, `native/media.cjs`, `native/media_dlp.h`, `native/media_dlp.cjs`, `native/media_overlay.js`):
  - Убран слепой fallback на `caughtMedia[0]` (раньше видео-фрагменты `video/mp4` и огрызки могли попасть в аудио-кнопку с подписью `AUDIO` и падать в FFmpeg с кодом `-1094995529`).
  - Строгая фильтрация аудиокандидатов (`isAudioCandidate`): только реальные аудио-MIME/расширения (`MP3`, `M4A`, `AAC`, `FLAC`, `WAV`, `OGG`, `Opus`, `WebM`) и аудио-манифесты (`HLS`/`DASH`), с отсевом MSE-фрагментов (`init.*`, `seg-*`, `chunk-*`, `frag-*`), рекламы, звуков интерфейса (`sil-*`, `beep*`, `notify*`) и мелких файлов `< 32 КБ`.
  - Точная привязка кнопки к конкретному треку: учёт карточки, URL/UUID, `MediaSession` (`artist`/`title`), активного воспроизведения и времени переключения трека (`lastTrackSwitchMs`). Не проигрывавшаяся строка без собственного источника не получает URL чужой песни.
  - Извлечение названия трека (`Исполнитель — Название`, включая кириллицу и VK-селекторы `.audio_row__performer` / `.audio_row__title_inner`) с очисткой текста кнопок плеера.
  - Нативный сборщик незашифрованных аудиопотоков HLS/DASH (`mode = 7`, плюс авто-апгрейд из `mode = 5` при обнаружении `#EXTM3U`/`<MPD`): использует сетевой контекст Chromium (куки сессии, `Referer`, активный VPN и Kill Switch), не отправляет куки и приватные данные сторонним сервисам, честно распознаёт `#EXT-X-KEY` (AES-128) / DASH `ContentProtection` / Encrypted MP4 как DRM без обхода.
  - Байтовая проверка контейнера (`SniffMediaFile`) перед FFmpeg, копирование готового MP3 без повторного кодирования (`-c:a copy` с fallback на `libmp3lame -q:a 0`), обязательная проверка декодируемости результата (`VerifyAudioDecodable`) до сохранения в `Downloads` и понятные русские/английские сообщения об ошибках вместо `-1094995529`.
  - Режим `mode = 8` — проверенное скачивание оригинала с валидацией контейнера и декодируемости.
- Интеграция **Suno** из 3.2.9 полностью сохранена (`mode = 6`, «♪ Скачать MP3 · yadown.ru»):
  - `sunoTarget` связывает кнопку с UUID из ссылки или обложки конкретной карточки; меню нижнего плеера раскрывается вверх; стороний сервис получает только канонический публичный адрес по явному клику без cookie и Referer.
  - При недоступности `yadown.ru` добавлен безопасный независимый резерв `SunoPublicFallback`, проверяющий публичную страницу `suno.com/song/<uuid>` (только разрешённый незашифрованный `og:audio`, без обхода авторизации и без отправки cookie).
- Правь исходники в `native`, Chromium в `native/src` восстанавливается генератором (`node native/assemble.cjs --apply`). Соблюдай `AGENTS.md`. Перед сборкой проверь отсутствие параллельных процессов и примени `native/refresh.ps1`. Штатная сборка — `native/compile.ps1`.
- Живые проверки:
  - `node native/audio-hunter-test.cjs` — полный прогон Media Hunter Audio (переключение двух HLS-треков подряд на фоне видео-фрагмента, распознавание HLS AES-128 DRM с человеческим сообщением, прямой MP3 copy без перекодирования, FLAC → MP3, проверка длительности и декодируемости через FFmpeg).
  - `node native/suno-test.cjs <публичная_URL_Suno> [--preview]` — проверка Suno (`--preview` без запроса к загрузчику). `KR_TEST_EXE` позволяет проверить упакованный `Application/chrome.exe`.
- В репозиторий не включай профили, файлы песен, временные токены и закрытые ключи. Для обновления нужны SHA-256 и две подписи из `native/updater.h`, `KRUPDATE1` для ZIP и `KRSETUP1` для EXE. Не генерируй новый ключ для существующего канала. Публикуй только по просьбе владельца.

## KR4 · продолжение 28.12, визуальная полировка
Последняя отдельная копия: `release/KR4-Polish-Preview/KRbrowser.exe`. Всё ещё 3.2.13 внутри; не обновлять из стабильного канала. Изменения в native/liquid.css. Движок совпадает с предыдущим Preview; преобразованы только ресурсы после `node native/assemble.cjs --stage`. Тесты RU/EN и широкого/узкого/плотного табло пройдены, скриншоты в Preview. Не переносить пользовательский профиль и не публиковать. Следующий этап: DPI 125/150%, закреплённые вкладки, пользовательский фон и обычный запуск новой копии; проверить полоски у горизонта Земли как отдельный визуальный дефект.

## KR Translate Preview

Работа в feat/kr-translate-voice. См. native/TRANSLATION.md, TESTS.md и PROGRESS.md. Не затирать локальный перевод, не добавлять локальный синтез. Проверять выбор озвучки на записи через правую половину кнопки. Сборка в release/KRbrowser-4.4.0-Translate-Preview. Реальный Rutube прошёл, YouTube требует повторной проверки в авторизованном профиле. На Vimeo есть отказ сервиса. Другие маршруты требуют отдельных проверок. Проверить влияние loopback на качество текста в режиме «Вместе».

Параметры из присланного пользователем клиента лежат вне Git в work/kr-voice/config.json. Не коммитить их или сгенерированные исходники. Для пересборки см. native/import-voice.ps1. Без конфигурации клиент озвучки отключён. Перед публичным релизом проверить условия распространения, обработку отказов внешнего сервиса, VPN/Kill Switch, затем провести стандартную полную проверку пакета. Релиз не опубликован.

### KR Translate · обновление интерфейса

Одна команда «Озвучка» или «Вместе» запускает запрос только для выбранного видео. Не возвращать лишнюю кнопку и не отправлять ссылки при открытии меню, навигации или запуске субтитров. Не подменять адрес сайта. Для встроенных плееров используется адрес выбранного документа. Список из 49 доменных записей включает алиасы, не обещать озвучку на 49 сервисах. При изменениях запустить также node native/voice-test.cjs --embed.

### Передача Антигравити · финальная правка интерфейса KR Translate *(выполнено и опубликовано в релизе 4.5.0)*
Ветка feat/kr-translate-voice, база 4.4.0, VERSION ещё не поднят. Обновлена локальная release/KRbrowser-4.4.0-Translate-Preview (chrome.dll, resources.pak, SHA256SUMS, без изменения Data). Пересобрать релиз из этой ветки по штатной схеме, обновив версию до свободной. Не публиковать Preview, профиль, marketing, work или ключи. Не пропустить native/vot_ui.css и локальную конфигурацию из native/TRANSLATION.md. Без неё озвучка отключена. Проверить возможность распространения клиента до публичного релиза, параметры клиента встроены в DLL. Обновить README и скриншоты. Реальные ограничения площадок указаны в TESTS.md.

## Support & KR Dock · локальная Preview на 4.5.1
Ветка feat/support-dock-links. Сборка release/KRbrowser-4.5.1-Support-Dock-Preview/KRbrowser.exe, новый профиль Data. Не опубликована. В KR Dock по умолчанию routeLinks выключен. Включить в настройках KR Dock. Прямые ссылки совпадают по схеме, хосту и порту, при нескольких приложениях выбирается наиболее точный путь. При неоднозначности обычная вкладка. Ctrl+клик или средняя кнопка обходят панель. Адаптеры discord.gg и wa.me, прямые адреса web.telegram.org. t.me и системные схемы остаются штатными. Поддержка в меню, стартовом экране и «О KRbrowser», в том числе группа VK. Партнёрские ссылки в свёрнутой карточке KRNet при отсутствии серверов и подписок. Условия по скриншоту владельца. Не коммитить скриншот, конфиги и профили.
