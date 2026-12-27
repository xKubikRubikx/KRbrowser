# KRbrowser · Kubik Rubik
**Твой интернет. Твои правила.** · Singularity Design · Windows x64

Текущая версия берётся из единого файла [VERSION](VERSION) (**3.0.5**), на базе **Chromium 159.0.8154.107** (`proprietary_codecs = true`, `ffmpeg_branding = "Chrome"`).

## Готовые файлы релиза (`dist/`)
- `dist/KRbrowser-Setup-3.0.5-x64.exe` — однофайловый установщик Windows x64 (без прав администратора, сохраняет профиль `Data` при обновлении, не меняет браузер по умолчанию без согласия, выбор папки и ярлыков).
- `dist/KRbrowser-Portable-3.0.5-x64.zip` — портативная сборка (профиль `Data` рядом с `KRbrowser.exe`, лаунчер настраивает AppContainer ACL и песочницу Chromium).
- `dist/SHA256.txt` — контрольные суммы всех артефактов.
- `dist/CHANGELOG.md` — история изменений.

Быстрый локальный запуск: `START_KRBROWSER.bat` (автоматически читает `VERSION` и запускает актуальную сборку или установленную копию).

## Основные возможности
- **KRbrowser Singularity Design**: собственная тёмная графитово-ледяная оболочка Windows (Views/Skia/ColorMixer), плавающие стеклянные островки, выдвижная панель VPN прямо под кнопкой `○ VPN`, 7 космических WebGL-миров (`Singularity`, `Земля`, `Марс`, `Солнце`, `Frozen Space`, `Deep Space`, `Minimal`) с календарными сезонными эффектами, безлимитное Табло с группами и папками, 14-категорийный Центр управления (`kr://settings`) и собственные внутренние адреса (`kr://settings`, `kr://vpn`, `kr://about`, `kr://history`, `kr://downloads`, `kr://bookmarks`, `kr://extensions`, `kr://flags`, `kr://passwords`) с полной совместимостью `chrome://`.
- **Независимость от сервисов Google**: скрыты «Я и Google», «ИИ в Chrome» (Glic), промо синхронизации, AI Mode и PWA-иконка установки в адресной строке; отключены телеметрия, MSBB, Link Doctor, автологин Chrome и фоновый режим после закрытия (`Local State: background_mode.enabled = false`). Сохранены Safe Browsing, песочница, проверка сертификатов, Chrome Web Store и полный доступ к сайтам Google/YouTube/Gmail/Gemini.
- **Встроенный VPN `KRNet` (`sing-box 1.14.9`)**: автономный single-file модуль (без `.NET Runtime`), зашифрованное хранилище DPAPI, поддержка подписок **V2Ray/Base64, Sing-box JSON и Clash/Mihomo YAML**, VLESS Reality, Hysteria2 (включая port-hopping `mport`), Trojan, Shadowsocks, VMess, SOCKS5/HTTP, туннельный пинг, Fail-Closed Kill Switch, шифрованный DoH DNS внутри туннеля и шифрованный bootstrap DoH, защита WebRTC (`disable_non_proxied_udp`) и отключение speculative DNS prefetch при активном VPN, маршрутизация обновлений подписок строго через VPN при включённом туннеле и FIFO-очередь команд без конфликтов `busy`.
- **KR Privacy Shield (нативно в Blink/Chromium)**: три режима («Стандартный», «Усиленная приватность», «Максимальная приватность») + исключения по сайтам. Детерминированный per-site/per-session farbling Canvas/Audio/WebGL (без поломки GPU и видеозвонков WebRTC), скрытие `WEBGL_debug_renderer_info`, ограничение системных шрифтов, стандартизация CPU/RAM/Screen/Battery/NetInfo/Speech, опциональный UTC и Global Privacy Control (`Sec-GPC: 1` post-CORS + `navigator.globalPrivacyControl`).
- **Блокировщик рекламы и трекеров (KRShield)**: нативный сетевой фильтр (97 073 домена EasyList/EasyPrivacy) + кешируемая косметика Blink, быстрые исключения по сайтам и поддержка российских сертификатов НУЦ Минцифры с жёсткой привязкой к точному домену по явному выбору пользователя.
- **Media Hunter (`yt-dlp 2026.12.12` + `FFmpeg 9.1`)**: перехват прямых MP4/HLS/DASH-потоков и загрузка видео MP4/M4A с фильтрацией MSE-фрагментов, Windows Job Object (мгновенная очистка дерева процессов при отмене или закрытии вкладки) и соблюдением VPN-прокси / Kill Switch.
- **Закадровый видеопереводчик (`文A`)**: ручной запуск по клику; по умолчанию подключён разрешённый облачный провайдер **MyMemory** (`https://api.mymemory.translated.net/get`) для перевода публичных субтитров с синхронизированным озвучиванием (Windows SAPI) и субтитрами, а также поддерживается любой собственный HTTPS/локальный VOT-сервер (`POST {url, target} -> {audioUrl, subtitles}`).
- **Резервное копирование `KRBOARD2` и автоимпорт**: AES-256-GCM + PBKDF2 (600 000 итераций), сохранение Табло, закладок, вкладок, истории, правил фильтра, громкости, тем и всех параметров приватности (включая `privacyUtc`, `privacyGpc` и исключения сайтов), с отдельным явным подтверждением для доверенных хостов НУЦ и внешнего провайдера видеоперевода. Автоимпорт из Яндекс Браузера, Chrome, Edge, Brave и Opera не читает содержимое закладок/Табло до согласия пользователя и позволяет выбрать конкретный профиль браузера.
- **Подписанные обновления (ECDSA P-256 + SHA-256)**: проверка обновлений строго по нажатию кнопки, криптографическая проверка подписи манифеста через BoringSSL (`crypto::sign::Verify` ECDSA P-256) с отклонением неподписанных/подменённых манифестов, проверка SHA-256 пакета и безопасное атомарное обновление с откатом (`native/update-apply.ps1`, с сохранением `Data`).

## Сборка и разработка
- Единый источник версии: `VERSION`.
- Скрипт подписи манифеста обновлений: `node native/sign-manifest.cjs <keygen|sign|verify>`.
- Детерминированное наложение патчей: `node native/assemble.cjs --apply` и `node native/assemble.cjs --test` (список файлов в `native/files.json`).
- Инкрементальная сборка (используйте окружение `VS18` из `native/compile.ps1`): `pwsh -NoProfile -File native/compile.ps1`.
- Упаковка и установщик:
  1. `pwsh -NoProfile -File native/package.ps1`
  2. `pwsh -NoProfile -File installer/build.ps1` (WiX 5.0.2 + `installer/audit.ps1`)
  3. `pwsh -NoProfile -File installer/build-setup.ps1`
- Полная спецификация: `SPEC.md`, история изменений: `CHANGELOG.md`, известные ограничения: `KNOWN_ISSUES.md`, протокол проверок: `TESTS.md`, журнал работ: `PROGRESS.md`.
