# Протокол 17.12.2026
Критерии приёмки — весь SPEC §27. Ниже результаты только стенда .58. Всё остальное не подтверждено.
- ffmpeg -f lavfi -i testsrc=size=160x90:rate=10 -f lavfi -i sine=frequency=440 -t 1 -pix_fmt yuv420p -c:v libx264 -c:a aac -movflags faststart work/sample.mp4
- node test.cjs. Chromium с sandbox и явным временным профилем work/test*, новая вкладка KRbrowser, добавление через форму, 150 плиток через storage и сохранение после перезапуска. Локальный HTTP, JS, Dark Reader, воспроизведение muted H264 160×90 длительностью 1 с, обнаружение video/mp4 и отдельный вызов downloads.download со статусом complete 14418 байт. Кнопка выбора пути и звук не проверены. Первые прогоны без явного аргумента профиля не учитываются.
- node check-routes.cjs. 20 проверок JS PAC с имитацией isPlainHostName и dnsDomainIs. Не доказывает защиту от утечек.
- Визуальный просмотр work/home.png с одной плиткой при 1250×760. Нативный UI не оценивался.
- native/src git apply --reverse --check ../matte.patch и git diff --check -- chrome прошли. Компиляция этим не проверяется.
node webui-test.cjs — сгенерированные ресурсы Chromium WebUI на localhost без расширения. IndexedDB, добавление, перезагрузка, правка, раздел и папка прошли. Протокол chrome:// и доступ к favicon не проверены.
node proxy-test.cjs. Два локальных HTTP-сервера, тестовый резолвер для *.kr.test. Проверены 4 фактических пути запросов в режимах only и except. Внешних сетей, DNS, WebRTC и отказа прокси тест не касается.
17.12.2026 02:02. gn gen out\KR --fail-on-unused-args успешно, 37231 цель, 5131 файл. node replay-test.cjs — наложение изменений панели и Media Hunter на чистые исходники дважды без расхождений. Это не проверяет выполнение C++.
17.12, 10:43. node replay-test.cjs прошёл с pin.cjs на чистом commit и при повторном применении. node webui-test.cjs с backup-test.cjs прошёл на localhost в стендовом Chromium. 80 добавлений из двух вкладок, отклонение устаревших изменений после правки и удаления, валидация черновика плитки, подтверждение и отмена. Копия KRBOARD1 скачана, проверена независимым расшифрованием в Node.js. Неверный пароль и изменённый байт отвергнуты. Проверены отмена, восстановление в чистом BrowserContext с перезагрузкой, выборочные выгрузки сайтов и оформления. Не тестировались перенос на другой ПК, нативный вызов через Views и скачивание с chrome://.
10:45. Повторный node webui-test.cjs прошёл с RU → EN → перезагрузка страницы → RU, показом формы сайта и формы экспорта на английском. Визуально проверен work/backup-en.png (стенд, не нативное окно).
10:54. node native/media-test.cjs --reference с отдельным профилем и локальным сервером. Без входа 401, после POST с HttpOnly cookie получены 206 (512 байт), два ответа 200 и скачанный MP4 из 14418 байт. SHA-256 равен исходному 6753e4a3cf362aabd3fbc061692b44ace3ffd62649a856b45a717d2e8ce6d69c. UIA на стенде проверяет только отсутствие кнопки. Для приёмки нужен node native/media-test.cjs без --reference с реальной кнопкой KR. В браузере тест должен увидеть один вариант после повторных ответов и отсутствие кнопки после смены страницы.
node native/check-pak.cjs проверил совпадение HTML, JS, CSS, PNG в out/KR/gen/chrome/browser_resources.pak с исходными файлами по ID из сгенерированного заголовка. Это не проверка запуска EXE.
В 10:55:08 autotarget kr-objects успешно завершён. Подтверждены только компиляция 10 объектных файлов и упаковка ресурсов. Нужны успешная линковка и запуск.
11:02. ./vpn/prepare.ps1 собрал KRNet, node vpn/test.cjs завершился 0. Проверены 9 конфигураций через sing-box check, отклонение небезопасных ссылок, повторное открытие зашифрованного DPAPI файла, правка и удаление. Фактический HTTP через два локальных прокси, адрес напрямую, смена сервера, остановка, отключённый первый узел и автоматический выбор живого узла. Стенд Chromium отправил HTTP через группу, прямой HTTP-запрос не попал на контрольный сервер после завершения брокера. Проверка только локальная, не проверены DNS/WebRTC/QUIC, смена работающего узла в ходе отказа, внешний IP и туннели до удалённых серверов.
11:11. node native/network.cjs --stage собрал временное дерево work/network-check. Синтаксическая проверка clang-cl /Zs на флагах GN для kr_network.cc, new_tab_page_third_party_ui.cc и proxy_config_monitor.cc завершена с кодами 0. Линковка, WebUI сообщения и прокси профиля не проверены.
node vpn/ui-test.cjs открыл WebUI на локальном стенде и отправил реальные команды по stdin KRNet через подменённый только в тесте транспорт Playwright. Создание, правка, проверка URL резервной группы, запуск, остановка, удаление прошли. После визуальной проверки исправлены подсказка и скрытые кнопки. Повтор прошёл, document.elementFromPoint подтвердил доступность кнопки при высоте 540 и 820. Нужен тот же тест через C++ в KRbrowser.
17:09. native/filters/test.cmd собрал автономный C++20 /W4 /WX MSVC. 97 073 домена, их поддомены, односайтовые запросы, исключения, пользовательские правила, отклонение ошибочных записей без сброса действующих, отключение прошли. Временные Mojo-заголовки для сетевой службы сформированы в work/shield-check. Clang /Zs прошёл по отдельности для kr_matcher, network_service_network_delegate, network_context, profile_network_context_service и kr_network. Эти проверки не доказывают успех линковки. node native/filters/browser-test.cjs --reference получил все 5 запросов, включая редирект, в изолированном профиле ungoogled с локальным разрешением имён. В варианте с нативным фильтром тест не запускался.
17:16. native/filters/test.cmd после выделения общего парсера снова прошёл 97073 домена плюс переключение для поддомена без изменения соседних сайтов, сохранение других правил, отклонение дубликатов и отключённое глобальное состояние. Две группы Mojo заголовков сгенерированы в work/shield-check, Clang /Zs успешно проверил обновлённые toolbar_view, profile_network_context_service, kr_network, chrome_render_frame_observer, tab_features, kr_matcher, network_context и network_service_network_delegate по отдельности. Первая попытка toolbar_view обнаружила замечание chromium-style, исправлено и проверено. node native/filters/browser-test.cjs --reference проверил все 12805 селекторов в CSSOM на локальной странице, скрытие существующего и динамического элемента с классом ad-slot, сохранение видимости текста и кнопки и обратное снятие стиля. CSS на стенде добавлялся через Playwright, выполнение Blink-хука и Mojo в бинарнике пока не проверено.
17:56:09. Первая нативная сборка chrome, Chromium 159.0.8154.107, успешно слинкована за 6:56:22 после предыдущих этапов. native/smoke.cjs открыл chrome://new-tab-page-third-party/ KRbrowser, добавил адрес на табло, полностью перезапустил и проверил сохранение.
22:33. node native/media-test.cjs БЕЗ --reference прошёл на этом EXE через реальную кнопку в Views, UI Automation и сервер на 127.0.0.1. После отказа 401 и тестового входа через HttpOnly cookie проверены 206 и два ответа 200, индикатор одного файла и его исчезновение при навигации. Скачанный MP4 совпал по SHA256, 14418 байт. Это не тест кодека проигрывателя или HLS.
22:38. Устранено падение распакованной версии из-за отсутствия у AppContainer разрешения RX на программу. Лаунчер даёт наследуемое чтение и выполнение S-1-15-2-2 только на каталоге Application. native/test-package.ps1 распаковал окончательный ZIP в изолированную папку, сверил SHA256SUMS.txt, открыл окно KRbrowser – Chromium, снял скриншот, штатно закрыл и проверил настройки сеанса и CVC. SHA256 ZIP BD061971D878642D09C7D59D86B8C4D2DA232A6D5550B53DE338C0BA5785116C. Перенос на чистую машину не проверен.
22:40. Для контрольного теста цветов создать work/kr-colors.webm через ffmpeg -f lavfi -i testsrc2=size=320x180:rate=5 -t 1 -c:v libvpx-vp9 -threads 2 -deadline realtime work/kr-colors.webm. node native/theme/test.cjs --reference на первом KRbrowser с эмуляцией DevTools прошёл. Фон 255→18, собственная тёмная секция RGB 22,39,56 сохранилась в авто, хеши образцов изображения и видеокадра одинаковы. Реальные настройки ещё не проверены.
22:43. node native/assemble.cjs --test дважды создал 64 файла из 48 исходных объектов Git и 16 новых. Файлы совпали с деревом второй сборки. Проверены повторное применение без изменений и отказ при ручной правке.
22:42. node vpn/native-test.cjs --reference проверил доступность локального тестового сервера из 0.1-dev. Интеграция KRNet через WebUI требует отдельного прогона без --reference на второй сборке.
22:49. На 0.1-dev проверка простого наличия session.restore_on_startup=1 после первого выхода дала ложное впечатление. При повторном запуске сеанс терял обычную вкладку, защищённая настройка исчезала. Контроль node native/session-test.cjs --preview --control-default со штатным параметром Chromium SessionRestoreInfobar:continue_session/true прошёл. Три запуска, локальное MV3, JS, тестовый вход с HttpOnly, закладка в папке, история, закрепление, дублирование, перемещение, группа и её сворачивание, масштаб, восстановление закрытой вкладки, изоляция приватного контекста, повторное открытие обеих вкладок с группой и сохранение выбора новой вкладки через chrome://settings/onStartup. Без параметра проверить после пересборки.
22:52. pwsh -NoProfile -File native/crash-test.ps1 -Preview прошёл после ожидания записи на диск и готовности диалога. Убит только проверенный браузер теста с уникальным заголовком в work/crash-*. Exit type Crashed, UIA нашла диалог и нажала «Восстановить», вернулась страница localhost с одноразовым заголовком. Не моделировалось физическое отключение питания. В test-package.ps1 для версий после 0.1-dev включены штатное и аварийное восстановление через распакованный лаунчер.

## 18 декабря 2026
10:30–10:32. Вторая нативная сборка, 761 шаг за 15 мин 19 с, готова 17 декабря 22:57. Дважды открылась новая вкладка с сохранённой плиткой. node native/check-pak.cjs сверил 4 ресурса побайтно, строка заголовка ещё Chromium в en-US и ru. node native/filters/browser-test.cjs прошёл на локальном HTTP, подмене DNS на loopback и настоящем WebUI. Проверены отбрасывание сторонних доменов, редирект, счётчики, свои правила, приоритет исключений, отключение и возврат CSS.
node native/theme/test.cjs с colorScheme:null убрал принудительный светлый режим тестового драйвера. Белый фон 255 стал 18 и после изменения яркости/контраста 33. Автоматический режим сохранил RGB 22,39,56 тёмной секции. Хеши областей фотографии и кадра VP9 совпали. node native/media-test.cjs прошёл после ожидания открытия окна через UIA, файл 14418 байт, SHA256 6753e4a3cf362aabd3fbc061692b44ace3ffd62649a856b45a717d2e8ce6d69c.
node vpn/native-test.cjs прошёл без --reference на локальном HTTP-прокси. Устранён неверный подсчёт Referer для favicon. Проверены контрольный прямой запрос, выбор зоны kr.test, прохождение через прокси, блокировка после перезапуска, повторный запуск ядра, отказ при остановке дочернего процесса, явное отключение и возврат профиля к исходным настройкам. Это не подтверждает защиту DNS, WebRTC и других транспортов. Реальные внешние VPN не использовались.
10:35–10:40. Третья сборка прошла native/session-test.cjs без эмуляции. В ru и en-US заголовки окна и текст для диктора используют KRbrowser. В реальном окне пройдены быстрые кнопки добавления на табло, VPN, защиты и цветов. Первый прогон разрешений и Media Hunter нестабилен. Архив 0.2-dev НЕ выдавать. У теста архива обычная вкладка вернулась, но при аварии через 4 с после повторного старта профиль ещё содержал Normal и восстановление произошло без предложения. Снимок PrintWindow изначально пустой, повторная съёмка с ожиданием отрисовки прошла.
10:45. Четвёртая сборка завершила 45 шагов. Для native/smoke.cjs в оконном режиме тайм-аут снимков и на 12 и на 35 с. Повторный запуск в headless с движком KR прошёл, сохранение плитки после рестарта проверено. Оконный запуск оставлен через --headed. В work/regression-20261218-104629 успешны sources, resources, session, crash, theme, filter. Проверки через Windows UIA уточняются. UDP-контроль через локальный STUN не получил даже контрольных пакетов. Альтернатива — две RTCPeerConnection, виртуальное медиаустройство и разрешение на синтетическом origin без записи звука. Проверять получение данных и выбранный транспорт. При блокировке HTTP после перезапуска стенду нужен локальный HTML через Playwright route исключительно для запуска JS теста WebRTC.
10:49. Архив 0.2-dev2 SHA256 F08D3FA04735A76552CB7D3A41CDBEE2CE77F373D7CBF597196B519BD6CE2FCB. native/test-package.ps1 на чистой распаковке прошёл, включая перечень файлов, запуск лаунчера, CVC, штатное и раннее аварийное восстановление через 4 с после повторного запуска, нажатие кнопки Windows UIA и сверку одноразового заголовка. Снимок work/native-window-0.2-dev2.png просмотрен вручную. node native/panel-test.cjs --permissions открыл сведения о сайте через нативную кнопку после фокусировки в Windows UIA. Остальные панели нужно проверить в том же прогоне.
10:58. 0.2-dev3, work/regression-20261218-105632/results.log PASS (9/9). Через реальную панель подтверждены добавление плитки, открытие VPN, защиты, цветов и переход в настройки разрешений нужного origin без пути, параметров и фрагмента. UIA повторно открыла всплывающую панель перед «Цвета» дважды. Успешны session, crash, theme, filter, media и network. WebRTC между локальными пирами получил данные по UDP до подключения и после отключения. При защите, рестарте и обрыве ядра не было прямых ICE-кандидатов и доставки данных. Включение записалось в Preferences до выхода. Это не проверка внешних утечек DNS, QUIC или STUN. Отдельный native/permissions-test.cjs прошёл для двух локальных origin, включая JS, блокировку доступа к камере, микрофону, геолокации, уведомлениям и чтению буфера и возврат исходных настроек. Добавлен к следующим прогонам. Проверен распакованный ZIP native/test-package.ps1, включая ранний сбой, см. work/test-dev3.log. Сверены 7 основных файлов с inputs.sha256. SHA256 ZIP 58E33BEB5FB0C90E595366864E87899BBF5E5F957FA928460A73BD302A424CD8.
15:20–15:35. 0.3-dev. native/payments-test.cjs в тестовом профиле проверил сохранение и редактирование синтетической карты с тестовым CVC через реальный settings API, отсутствие записей в local_stored_cvc/server_stored_cvc и номера открытым текстом в столбце карты, перезапуски и удаление. Удалён переключатель CVC и запись на уровне БД. Не проверяет дампы и память. native/palette-test.cjs прошёл 6 палитр, отмену, свой цвет, нативный цвет окна в Preferences, картинку, степень затемнения, восстановление настроек из зашифрованной копии, перезапуск и сброс. Снимок work/kr-palette.png. native/installer-prompt.cjs на безвредном тексте с расширением .EXE проверил системный диалог с уникальным именем и отмену без файла в Downloads. Временный файл до выбора создаётся. Управляемые политикой пути, служебные и уже начатые загрузки сохраняют поведение Chromium.
Сеть. Прямой переход vk.com → vk.ru и id.vk.com → id.vk.ru прошёл с TLS 1.3, форма телефона видна. Вход не выполнялся. При поиске «вк» на Яндексе 0.2-dev3 показал рекламную ссылку через yabs.yandex.ru, один из запросов hdrc.yandex.net вернул ERR_CERT_AUTHORITY_INVALID. 0.3-dev после добавления ограниченного доменами Яндекса косметического правила показал 0 видимых из 36 рекламных ссылок и 6 видимых прямых ссылок VK. node native/filters/browser-test.cjs повторил выборочную фильтрацию локально. Источник загрузки пользователя точно не установлен.
ZIP B0CCFEBC55ECACEEBABBC83D765059C8800A953244F6E1A79E9823A2F22ADF20. work/archive03-test.log прошёл обычный запуск, восстановление после закрытия и ранней аварии с кнопкой «Восстановить». Снимок work/native-window-0.3-dev.png. Для 0.3-dev проверены изменения по частям, общий прогон всех новых сценариев ещё нужен.
18 декабря 15:45. 0.3.1-dev. work/regression-20261218-154250/results.log PASS. 13 успешных этапов на собранном браузере, включая панели, разрешения, платежи с синтетической картой, темы, запрос перед сохранением установщика, сеансы, защиту, Media Hunter и KRNet. work/cert-live2.log — отклонение незнакомой цепочки по умолчанию и при другом разрешённом хосте, отказ от добавления, TLS 1.2 и 200 по hdrc.yandex.net после явного включения для него на тестовом профиле, отклонение после удаления. Пустой список в пользовательском профиле по умолчанию. work/test031.log — запуск ZIP, чистое закрытие, ранний сбой, восстановление. SHA256 ZIP CF57AD7BDF627EC850F8D6FDE6CF93657A3D290F6CFA940A234CE44EF7A3A48B. SHA256 MSI CF6C57FE8E6DE43B19B07BA2311A87ECD6F6138482F404DDAA079F5696B58B82. work/msi-audit.log — декомпиляция и сравнение 281 файла, двух ярлыков и HKCU. Установка, удаление, назначение по умолчанию и обновление в живой системе не выполнялись.
19 декабря. Отдельный сценарий native/streams-test.cjs на чистом профиле с локальным сервером и HttpOnly cookie. В work/stream-range.log подтверждены HLS 90p и 180p, HLS byte ranges, статические DASH video/mp4 и audio/mp4, их объединение. Для 36 видеопакетов и 131 аудиопакета совпали SHA256, PTS и DTS. Отдельный контроль --only=cancel подтвердил разрыв зависшего ответа. Первичная нативная интеграция в work/stream-native3.log прошла загрузки и сверку пакетов, но иногда теряла всплывающую панель при проверке предупреждения. Повторная проверка нужна после правки фокуса.
19 декабря 14:55. work/stream-native9.log прошёл 11 сценариев через кнопки Views на движке 0.4.0. Проверены два качества HLS, HLS byte ranges, DASH video, DASH audio, объединённый MP4. Совпали хеши и время 36 видеопакетов и 131 аудиопакета. Защищённые HLS/DASH, незаконченный эфир и сторонний источник фрагментов остановлены до загрузки сегментов. Отмена прервала открытый ответ. Внешние площадки не проверены. work/040-direct.log — реальный прямой MP4 повторно прошёл с тестовой авторизацией. 22:20. work/test040c.log — штатное и аварийное восстановление ZIP с UIA и снимком после двух пустых попыток PrintWindow. work/msi040.log — извлечены из MSI и сверены 281 файл и 2 ярлыка. Установка не проводилась. ZIP E916E6AA3EDF317B6BF7708BB59264770056A959193D1EC3A6FB67B2CC214F75. MSI 41530B90B124A10111A100CCD57001E1D8E8EA26AC4BC3699BEC1FE309FB7BCE.
20 декабря. 0.5.0-dev. native/gain-test.cmd проверяет PCM и 128 кадров плавного перехода. work/audio-ui4.log проверяет tabs.audible двух вкладок одного сайта с тестовым аудиоустройством, 110→0→110, сохранение 90 после перезапуска и сброс. Реальные колонки не проверялись. work/split-ui2.log проверяет обе ориентации, 70/30, 30/70, перестановку и замену вкладки, закрепление, историю, перезапуск и выход. Перетаскивание не проверено. work/test050.log подтверждает запуск ZIP, CVC, штатное и аварийное восстановление. work/msi050.log проверяет 281 файл и 2 ярлыка без установки. ZIP E5516E436DF90124DD6EEFD791A8BD3C4452585B3C78A462C34945EEBB8B89AE. MSI 8210128C720FEAC59398876E970025631A06F28C3E544673093AEFC1803AE717.
20 декабря. work/regression-20261220-094832 проверил панели, звук, разрешения, оплаты, палитру, отмену установки EXE без записи, сеанс, восстановление, темы и фильтр на тестовой выдаче Яндекса. В split повторно терялась активная панель UIA после смены фокуса, последняя правка автоматики не подтверждена. Живой поиск показал капчу, прямой vk.ru и id.vk.ru подтвердили TLS 1.3 и поле входа. work/capture06b.log — сохранение PNG всей страницы 1264×2350 со сверкой трёх цветов и возвратом позиции 301, видимая часть 1264×805. В work/sites06.log панель шириной 386, закрепление, открытие и скрытие с возвратом ширины. Буфер пользователя не изменялся.
20 декабря. 0.6.0. work/region06b.log подтверждает выделение 250×200 через сообщения мыши в тестовое окно. work/translate06c.log — для синтетических полей пароля и карты функция выбора вернула null, в textarea выделение «Тихий лес на рассвете» после подтверждения через Views переведено в «A quiet forest at dawn», замена и Ctrl+Z прошли. work/launch060.log — распаковка, сверка хешей ZIP, нативное окно, UIA, настройка хранения CVC и завершение. SHA256 ZIP 602AF89C90D7A43DD45C372ABB99B5E833929324D141CDCAEB5B17C11DA8C89E.
work/msi060.log — 281 файл, 2 ярлыка, SHA256 MSI 95A2F424050C6DAB0F4E593640112CB9420CB7FABA819A1B7847C2F4E84F90D4. Установка в Windows не выполнялась.
20 декабря. Ограничение скорости work/rate07.log — локальный файл 4 МиБ сохранён за 8,21 с при лимите 512 КиБ/с, фактически 499 КиБ/с вместе с запуском. Совпадение байтов подтверждено.
22 декабря. work/queue07b.log — после исправления ранней паузы очередь удерживала второй файл на 0 байт, затем оба по 3670016 байт завершены в Documents. work/background07.log — в тестовом профиле включён фон, закрыто последнее окно при частичной загрузке, HWND=0, получен точный файл 3 МиБ и процесс завершился с кодом 0.
22 декабря. work/portable07b.log, два изолированных профиля. UI создал KRBOARD2 без открытого имени папки. Во втором профиле выбранные разделы восстановились с сохранением существующей папки. Проверены URL, закрепление, громкость 85 и категория документов. Вкладки и правила при открытии копии по умолчанию не выбраны.
22 декабря. work/import07.log — тестовый Netscape HTML с вложенной папкой и UTF-8. Предпросмотр без записи, одна закладка импортирована, пропущены повтор, file и javascript. Исходный файл не изменился. work/launch070.log — хеши, заголовок, закрытие и CVC проверены, PrintWindow вернул пустое изображение, интерфейс окна не подтверждён. Отдельно в извлечённой копии через headless открыты табло и настройки с кнопкой импорта, снимок work/board070.png. ZIP 43AA915DEED9236560809421401A37B560F61E719FF5E6901F3D11D01223A7F7.
work/msi070.log проверил 281 файл и 2 ярлыка. MSI SHA256 A7CAC9444E28E29CFE2F06A23EE74A5D22FB459485B0392EF3D2629193A83507. Установка и удаление не выполнялись.
22 декабря. work/dns08.log — 5 глобальных провайдеров Chromium и собственный адрес. HTTP отклонён, тестовый HTTPS на неиспользуемом loopback сохранился, GetSecureDnsConfiguration вернул secure после перезагрузки WebUI. Передача DNS-запросов, DoT и отсутствие утечек этим тестом не подтверждаются.
22 декабря 00:21. Исправлены небезопасный доступ по индексу и неявное преобразование int в uint8_t. kr-objects OK для изменённых частей защиты, общий chrome и проверка первого скрипта в процессе. В native/privacy-test.cjs нет обращений к внешним сайтам.
22 декабря. Снимок изменений истории work/stagehist.log содержит только kr_network.cc и home.js. work/syntaxhistory.log — Clang OK kr_network в отдельной папке. Ожидается проверка сохранения двух посещений одного адреса в разных профилях. Лимит 60 000 визитов, 16 МиБ на данные профиля, восстановление следует сроку хранения Chromium. История включается только отдельным выбором.
23 декабря. work/privacy08.log — первый скрипт, вложенный фрейм, исключение сайта, смена общего режима. В приватном режиме WebGL сохранился без WEBGL_debug_renderer_info, CPU/RAM 8/4, в строгом 4/2, экран 1400×1000 совпал с CSS. В строгом режиме Canvas и OffscreenCanvas вернули SecurityError, OfflineAudioContext и RTC — NotAllowedError. Те же значения CPU/RAM в выделенном воркере. В обычном режиме 16/32, исходные API доступны. Заголовки arch, bitness, device-memory на тестовом запросе присутствовали только в обычном режиме. work/history08.log — перенос двух визитов на один URL с точными исходными метками времени в чистый профиль.
25 декабря. 0.8.0-dev: native/compile.ps1 (kr-objects OK, kr-chrome OK, native-test OK), replay-test.cjs OK (113 файлов, 0 расхождений), privacy-test.cjs OK, portable-test.cjs --history OK, dns-test.cjs OK, center-test.cjs OK (origin, 5 разрешений, строгий режим, WebRTC/DNS, отсутствие внешнего запроса IP без клика; work/center08.png). test-package.ps1 0.8.0-dev OK (хеши, запуск, заголовок KRbrowser, CVC=false, чистый перезапуск, crash-test; work/native-window-0.8.0-dev.png). ZIP SHA256 48F0984A34DCCB34B399092E23E3E4D494EA6A579114B73AB77ED17396703D79. installer/build.ps1 + audit.ps1 0.8.0 OK (281 файл, 2 ярлыка, perUser). MSI SHA256 4E6888B68D1EBD4480F84B9680EE2E040B8F6791BC1A043BEAAE418480CBB496. Визуальная проверка выявила штатные кнопки Chromium «Режим ИИ» в омнибоксе и иконку профиля в тулбаре — поставлены в работу на 0.9.0.
25 декабря. 0.9.0-dev: native/compile.ps1 OK, replay-test.cjs OK (114 файлов, 0 расхождений), polish-test.cjs OK (кнопки «Режим ИИ» и профиля скрыты в обычном окне, Memory Saver + агрессивность + таймаут + исключения + kr-reduced сохраняются и восстанавливаются; work/perf09.png), panel-test.cjs OK, center-test.cjs OK. test-package.ps1 0.9.0-dev (хеши, запуск, заголовок KRbrowser, CVC=false, чистый перезапуск, crash-test) + CaptureOnly OK (work/native-window-0.9.0-dev.png). ZIP SHA256 E8008F88693AFEB9445AE3D1DD194E071E6DACBFC2765EF680C57DDF6FB754C5. installer/build.ps1 + audit.ps1 0.9.0 OK (281 файл, 2 ярлыка, perUser). MSI SHA256 7E0600AA7B3F1C7F77933A352AF0342E08BA6262BADA72603ED07FBB6A887F85.
25 декабря. 0.10.0: native/compile.ps1 OK, replay-test.cjs OK (114 файлов, 0 расхождений), native/vot-test.cjs OK (настройка провайдера видеоперевода, прямой импорт JSON Bookmarks с отбрасыванием javascript:, отсутствие автозапуска на обычной и видео-странице, появление кнопки «文A», ручной запуск, потоковая загрузка озвучки до 32 МиБ, приглушение оригинала до 20%, перемотка/пауза, субтитры поверх видео work/vot10.png, мгновенное отключение с возвратом громкости 100%), native/portable-test.cjs --history OK.
25 декабря. 1.0.0-dev: native/compile.ps1 OK (smoke OK), replay-test.cjs OK (114 файлов, 0 расхождений), updater-test.cjs OK (манифест 1.1.0, сверка SHA-256 good/tampered, update-apply.ps1 отклон подмены + атомарное обновление с сохранением Data), bench-test.cjs OK (старт 987 ms; 3 вкладки / 14 процессов: WorkingSet=1154.2 MiB, Private=534.9 MiB, TotalCPU=9.89s), polish-test OK, vot-test OK, center-test OK, privacy-test OK, portable-test --history OK, dns-test OK, panel-test OK, payments-test OK, permissions-test OK, session-test OK, theme/test OK, filters/browser-test OK, media-test OK. test-package.ps1 1.0.0-dev OK (хеши, заголовок KRbrowser, CVC=false, чистый рестарт, crash-test, work/native-window-1.0.0-dev.png). ZIP SHA256 FB820BF8931681ED025474A3B2C4B4A71320C8D3DEC7947E9B3F0331FD32E863. installer/build.ps1 + audit.ps1 1.0.0 OK (281 файл, 2 ярлыка, perUser). MSI SHA256 ADAF0BFDF23B5BA35657549AAC649ECE83F53802F1B5B540A3AC43EA37D87AAC.
25 декабря. 1.0.1-dev: пересборка с proprietary_codecs=true и ffmpeg_branding="Chrome" OK (smoke OK), native/codecs-test.cjs OK (h264=probably, aac=probably, mp4Full=probably, vp9=probably, av1=probably, mseH264=true; живое воспроизведение H.264+AAC MP4 320×180 readyState=4 error=null), vot-test.cjs OK, media-test.cjs OK. test-package.ps1 1.0.1-dev OK (хеши, заголовок KRbrowser, CVC=false, чистый рестарт, crash-test). ZIP SHA256 D1F7156ED9CC25D298046EF1EA69895F6C979893D1D1E1D6DED7B244BEF03DFC. installer/build.ps1 + audit.ps1 1.0.1 OK (281 файл, 2 ярлыка, perUser). MSI SHA256 ACA740775E35FC246A408CE27121623D05D37397B732855481556500D4ED46D6.
25 декабря. 1.0.2-dev: self-contained single-file KRNet.exe (35.9 МБ) прошёл vpn/native-test.cjs OK (туннель, блокировка утечек WebRTC, Kill Switch при рестарте/падении процесса, реконнект, чистое отключение). test-package.ps1 1.0.2-dev OK (хеши, заголовок KRbrowser, CVC=false, чистый рестарт, crash-test). ZIP SHA256 161640A3D5C486CD3979D4A0BA55CAB06BBDDAA2C2C03BEF55B45D9D89A9D4F6. installer/build.ps1 + audit.ps1 1.0.2 OK (277 файлов, 2 ярлыка, perUser, баннеры Dark Liquid Matte, галочка «Запустить KRbrowser») + живой msiexec /a extract OK. dist/KRbrowser-Setup-1.0.2-x64.msi (251.6 MiB) SHA256 5A05FDAAB214A603F6997AE26DD4E5646D677DDAC98F4F32CC5CD1131A88201D.
25 декабря. 1.1.0-dev («Cryo Singularity»): native/compile.ps1 OK, replay-test.cjs OK (114 файлов, 0 расхождений), cryo-test.cjs OK (живой Canvas сингулярности work/cryo-board-110.png, автопоиск 3 браузеров на ПК без блокировки UI work/cryo-import-110.png, скрытие промо-модалки Яндекса promo=none/real=block, yt-dlp 2026.12.12 + ffmpeg в Media/), filters/browser-test OK, media-test OK, polish-test OK (◎ VPN, ◈ Щит, KR в тулбаре; AI Mode и профиль скрыты). test-package.ps1 1.1.0-dev OK (work/native-window-1.1.0-dev.png). ZIP SHA256 182A470D5A70078FC1605E3559AC5F20C41BB0E09B35A4810F0A15F9D76CAD07. MSI audit OK (280 файлов, 2 ярлыка, SHA256 AE6C51E40793EF6D4888D1FAD130A3E0CED62F1520E562F934A8DFBC4F8685FF). dist/KRbrowser-Setup-1.1.0-x64.exe (305.6 MiB) SHA256 E3EBA7A6EA96864C566BA128A5A78BB57662FD1524B54A64D39A73AC01FDBDEC.
25 декабря. 1.1.1-dev: native/compile.ps1 OK, replay-test.cjs OK (114 файлов, 0 расхождений), native/media-dlp-test.cjs OK (открытие панели ↓ HD на странице без прямых MP4, клик по «Лучшее качество» без краша и без DCHECK). test-package.ps1 1.1.1-dev OK. ZIP SHA256 609D8EE1574F6E0CD734BD612240D26D82BD467D35C57E8B282A6C32D74BE4EF. MSI audit OK (280 файлов, 2 ярлыка, SHA256 1A9F92BAEA08495ED48B3AE71A7F72F708C7A20DD4427624A2CAD97242EDC321). dist/KRbrowser-Setup-1.1.1-x64.exe (305.6 MiB) SHA256 063848FCE1FC386EDB7452025F4463BE619CA02E779B22BF062525D656BA5A04.


## 25 декабря 2026 (1.1.2-dev)
- `vpn/prepare.ps1` + `node vpn/test.cjs`: self-contained `KRNet.exe`, все 9 протоколов, DPAPI, маршрутизация, пул, kill-switch OK.
- `node replay-test.cjs`: чистая реконструкция 114 файлов, повторный проход и защита ручных правок OK.
- `native/compile.ps1` + `native/smoke.cjs`: сборка `chrome.exe` и базовый smoke OK.
- `node vpn/sub-test.cjs`: закрытие и персистентность плашки импорта, загрузка base64-подписки (`profile-title`, `subscription-userinfo`, `VLESS Reality` с `spx=%2F` и `flow=xtls-rprx-vision-udp443`, `Hysteria2` с `mport`, HTTP-узел), TCP-пинг, подключение страны в 1 клик, живой проход трафика через выбранную страну, отключение, реальный импорт из Яндекс Браузера (`Табло: 16`, `Закладки: 5`, `История: 2996`) — все проверки и визуальный осмотр скриншотов OK.
- `node vpn/native-test.cjs`, `node native/cryo-test.cjs`, `node native/media-dlp-test.cjs`: все пройдены (код 0).
- `native/package.ps1` + `native/test-package.ps1` + `installer/build.ps1` (280 хешей, MSI audit) + `installer/build-setup.ps1`: `dist/KRbrowser-Setup-1.1.2-x64.exe` (305.6 MiB, SHA-256 `BB4F74FEFD1CF8F4A4C6E6DEB86E25C36429DAF08B9DDD79D39B577295EA632A`) OK.


## 25 декабря 2026 (1.1.3-dev)
- `node replay-test.cjs`, `native/compile.ps1`, `node vpn/sub-test.cjs` (на реальной `chrome://newtab/`), `node vpn/native-test.cjs` — все пройдены (код 0).
- `native/package.ps1` + `native/test-package.ps1` + `installer/build.ps1` (280 хешей, MSI audit) + `installer/build-setup.ps1`: `dist/KRbrowser-Setup-1.1.3-x64.exe` (305.6 MiB, SHA-256 `D9860069E9C87F80E72BEF0E71A4F19D1153E10BF03855258D7B701C53148856`) OK.


## 25 декабря 2026 (2.0.0-dev — Singularity Design)
- `vpn/prepare.ps1` + `node vpn/test.cjs`: Hysteria2 port-hopping, туннельный пинг через `sing-box`, все 9 протоколов и kill-switch OK.
- `node replay-test.cjs`: чистая реконструкция 116 файлов, повторный проход и защита ручных правок OK.
- `native/compile.ps1` + `native/smoke.cjs`: полная сборка оболочки Views/Skia/ColorMixer + WebUI и smoke OK.
- `node native/singularity-test.cjs`: WebGL Чёрная дыра, все 4 атмосферных режима (`Singularity`, `Frozen Space`, `Deep Space`, `Minimal`), `chrome://settings`, `chrome://history`, 0 JS ошибок OK.
- Регрессионный пакет: `node vpn/sub-test.cjs`, `node vpn/native-test.cjs`, `node native/media-dlp-test.cjs`, `node native/filters/browser-test.cjs` — все пройдены (код 0).
- `native/package.ps1` + `native/test-package.ps1` + `installer/build.ps1` (280 хешей, MSI audit) + `installer/build-setup.ps1`: `dist/KRbrowser-Setup-2.0.0-x64.exe` (305.6 MiB, SHA-256 `F2A594C354EC343C2F1CD9F36CFB6EE562C6AA2244A28DCD69B08C326384B3BF`) OK.


## 25 декабря 2026 (2.1.0-dev — Singularity Floating Islands)
- `node replay-test.cjs` (119 файлов), `native/compile.ps1`, `native/smoke.cjs` OK.
- Живой захват нативного окна Windows (`work/shell-website-210.png` на обычном веб-сайте с 3 вкладками и панелью закладок + `work/native-window-2.1.0-dev.png` на стартовой странице): проверены глазами единый бесшовный `#070B12`, 3 парящих островка жидкого стекла, капсульные вкладки, парящая капсула закладок и скруглённые стеклянные кнопки окна `— □ ×`.
- Регрессии: `node native/singularity-test.cjs`, `node vpn/sub-test.cjs`, `node native/media-dlp-test.cjs`, `node native/filters/browser-test.cjs` — все пройдены (код 0).
- `native/package.ps1` + `native/test-package.ps1` + `installer/build.ps1` (280 хешей, MSI audit) + `installer/build-setup.ps1`: `dist/KRbrowser-Setup-2.1.0-x64.exe` (305.6 MiB, SHA-256 `41A048B368913A777B65DBF8E1917AB0E99B00F0B55EA77C2AC178349BD7BC25`) OK.


## 27 декабря 2026 (3.0.5 — аудит 18 пунктов)
- `node native/assemble.cjs --apply --test` + `node native/check-pak.cjs`: все 137 файлов детерминированы, ресурсы `home.js` / `ui.css` / заголовки `KRbrowser` совпали побайтно.
- `node native/smoke.cjs`: запуск нативного `chrome.exe` (`Chromium 159.0.8154.107`), `chrome://new-tab-page-third-party/`, сохранение табло после перезапуска — PASS.
- `node vpn/test.cjs`: все 9 протоколов через `sing-box 1.14.9`, DPAPI, маршрутизация, пул, Kill Switch — PASS.
- `node vpn/rtc-test.cjs`: проверка WebRTC при включённой защите — PASS.
- `node work/verify-305-audit.cjs`:
  - `[1-2]` `update-read` возвращает `3.0.5` и `ECDSA-P256-SHA256`;
  - `[3]` Центр управления → «О KRbrowser» показывает честный статус без фиктивной надписи;
  - `[4a-4d]` неподписанный и поддельный манифесты отклонены, устаревшая `2.1.0` не предлагается, подписанная `3.1.0` подтверждена через BoringSSL ECDSA P-256;
  - `[7]` 4 параллельных запроса `status` + `list` в `KRNet` прошли через FIFO-очередь без `busy`;
  - `[8]` честные описания KR Privacy Shield (farbling + WebGPU) без переполнения карточек;
  - `[9-11]` GUI-скачивание `KRbrowser-2026-12-27.krboard` (485 байт, заголовок `KRBOARD2`) и восстановление в чистый профиль сохранили `privacyUtc=true`, `privacyGpc=false`, `audit-site.example`, при этом неподтверждённые NUC и VOT-провайдер были защищены, а подтверждённые применились;
  - `[12]` `background_mode.enabled = false` синхронизирован в `Local State`;
  - `[13]` `import-detect` не читает закладки/табло до согласия и возвращает список профилей (`yandex[Default]`, `chrome[Default,Profile 3]`, `edge[Default]`);
  - `[15]` провайдер видеоперевода по умолчанию = `https://api.mymemory.translated.net/get`.
- `node native/updater-test.cjs`: подпись ECDSA P-256 в WebUI + `native/update-apply.ps1` (отклон плохой подписи/хеша, атомарное обновление, сохранение `Data/user-profile.txt`) — PASS.
- `node native/media-dlp-test.cjs`: запуск `↓ HD` без краша — PASS.
- `node work/verify-extra-305.cjs`:
  - `[5]` `KRNet.exe` при `routed=true` (Kill Switch) вернул `vpn-locked` без прямого HTTP-запроса;
  - `[12]` после закрытия окна осталось 0 процессов `chrome.exe` для тестового профиля;
  - `[15]` живой облачный видеоперевод MyMemory «из коробки» на HTML5 `<video><track>` скачал VTT, перевёл субтитры (`Привет, мир, из браузера`, подтверждено визуально), приглушил оригинал до 25%;
  - `[17]` подтверждены аппаратное ускорение (`chrome://gpu`) и активная песочница (`chrome://sandbox`).
- Упаковка и живой цикл MSI (п. 16):
  - `native/package.ps1` → `KRbrowser-Portable-3.0.5-x64.zip` (`84DAB43A22C494D78F41819C31743CD190C77EA8B0912077A8FDAB14493A4097`), `KRbrowser.exe` FileVersion `3.0.5.0`.
  - `installer/build.ps1` + `installer/audit.ps1`: 280 файлов, все хеши, `perUser`, 2 ярлыка (`2BFCE0B15812425BF2D4FD93CAB9CCE7C603334EFE07C00D34FFA845CDF75BC8`).
  - `installer/build-setup.ps1`: `dist/KRbrowser-Setup-3.0.5-x64.exe` (265.7 MiB, `73238F65DD38C5A9F4A8AC9B1B7BABFF76F859C9A0D37AED921FAA9179065077`, FileVersion `3.0.5.0`).
  - Живой `msiexec /i` в пользовательскую папку `work/msi-live-test` → засев `Data/Default/profile-marker.txt` → обновление поверх без указания `INSTALLFOLDER` (путь восстановлен из `HKCU\Software\Kubik Rubik\KRbrowser\InstallFolder`) → `msiexec /x` чисто удалил файлы и ярлык, сохранив `Data` — PASS.


## 27 декабря 2026 (3.1.0 — KRbrowser · Orbital Glass)
- `node native/assemble.cjs --test`: детерминированная реконструкция 139 файлов, повторный проход и защита ручных правок — PASS.
- `node native/smoke.cjs`: запуск нативного `chrome.exe` (`3.1.0`, `Chromium 159.0.8154.107`) и сохранение табло — PASS.
- Полная визуальная и функциональная приёмка Orbital Glass на временном профиле:
  - пустое табло (`0` предустановленных плиток, `scrollWidth <= innerWidth`),
  - заполненное табло (4 плитки + 3 вкладки) и плотное табло (18 плиток, авто-компактный режим `kr-dense-board`, `0` горизонтальной прокрутки),
  - Персонализация (живое превью мира, 6 карточек с Сингулярностью, 5 акцентов, ползунок прозрачности, переключатель анимации, все 14 категорий с TrustedHTML SVG),
  - 3D-миры: Земля, Марс, Сатурн, Затмение, Сингулярность + статичный режим (`kr-no-anim`),
  - обычный сайт, выпадающая панель VPN, 30 открытых вкладок, узкое окно (`640×860`, `scrollWidth <= innerWidth`), масштаб `150%` (`devicePixelRatio = 1.5`), клавиатурная навигация (`Tab` + видимый фокус).
- Упаковка и аудит 3.1.0:
  - `KRbrowser-Portable-3.1.0-x64.zip` (`73594405354E3DA38EAA7539340A84B602B5A7522387870CE30DE1F84B92AEA8`), `KRbrowser.exe` FileVersion `3.1.0.0`.
  - MSI audit (`0B1BEDF8B1EB112374876960D8AFB1F2CC23C643F08E5697EE47E63023717D8A`): 280 файлов, все хеши, `perUser`, 2 ярлыка.
  - `dist/KRbrowser-Setup-3.1.0-x64.exe` (265.7 MiB, `8EFA264D9E10FA0A39614EC347533FB272182A9725E459401860928E9E248CC9`, FileVersion `3.1.0.0`).


## 27 декабря 2026 (3.1.1 — Кнопка скачивания на каждом видео + 1-клик перевод)
- `node native/assemble.cjs --apply --test`: детерминированная реконструкция 139 файлов, 0 расхождений — PASS.
- `node native/smoke.cjs`: запуск нативного `chrome.exe` (`3.1.1`) и сохранение табло — PASS.
- Живой тест двух новых функций на нативном `chrome.exe`:
  - **Кнопка `↓ Скачать` на каждом видео в ленте**: на странице с двумя `<video>` (`clip1.webm` и `clip2.webm`) наведение на видео №2 показало плавающую кнопку Orbital Glass в его правом верхнем углу, клик открыл меню качества и скачал именно `clip2.webm` (`DOWNLOAD_EVENT: clip2.webm`, `clip1.webm` не затронут) — PASS.
  - **Перевод выделенного текста в 1 клик**: тройной клик по русскому абзацу → нажатие `Перевести` без дополнительных подтверждений → получен реальный перевод `Stop wasting time learning how to write prompts: just feed it these 7 open projects from GitHub and let it evolve and work on its own` + кнопка `Копировать` (`HAS_COPY:True`) — PASS.
- Упаковка и аудит 3.1.1:
  - `KRbrowser-Portable-3.1.1-x64.zip` (326.1 MiB, `807A1A458AB99DD8CC47AB4075E8305BE13A9713FDE3DECEE429CDB8C9A276C0`), `KRbrowser.exe` FileVersion `3.1.1.0`.
  - MSI audit (`AA7028FF6D69B03E807BC58782EFECB43840ED3A75618E1D67F999AAB6D9F1FA`): 280 файлов, все хеши, `perUser`, 2 ярлыка.
  - `dist/KRbrowser-Setup-3.1.1-x64.exe` (265.7 MiB, `2FE9EC6D25B4B6E46385D7E9A42AA7EAC5F605514B71EFEB68EB383D6A94092D`, FileVersion `3.1.1.0`).


## 27 декабря 2026 (3.2.0 — KRbrowser · Orbital Glass Final)
- `node native/assemble.cjs --apply --test`: детерминированная реконструкция 140 файлов (включая `planets.bin` с 8 текстурами 2K NASA / Solar System Scope), 0 расхождений — PASS.
- `node native/smoke.cjs`: запуск нативного `chrome.exe` (`3.2.0`) и сохранение табло — PASS.
- `node native/portable-test.cjs --history`: полный цикл создания и восстановления зашифрованной копии `KRBOARD2` **с историей** через `chrome://new-tab-page-third-party/#kr-settings/import` (468 мс вместо 52-секундного зависания, обе записи истории восстановлены с точными метками времени, закладки и закреплённая вкладка сохранены) — PASS.
- `node native/translate-test.cjs` + живой тест длинного многострочного текста (>650 байт UTF-8): 1-клик перевод без обрезки (`len=532, hasNL=true`, `Сервис: Google Translate`), сохранение абзацев, замена в `<textarea>` и точный откат `Ctrl+Z` — PASS.
- Тест `native/update-apply.ps1` (4.3): отклон понижения версии (`3.2.0 -> 3.1.0`, `Refusing downgrade`), успешное обновление (`3.2.0 -> 3.3.0`) с полным сохранением `Data` и постороннего пользовательского файла `my-extra-file.txt` — PASS.
- Масштабирование Windows DPI `100%`, `125%`, `150%`: Новая вкладка, первая плитка «Первый сайт» (`scrollWidth=71 <= clientWidth=71`, 0 обрезки), табло на 100 плиток (`kr-dense-board`, 0 горизонтального скролла) и Центр управления — PASS.
- 3D-миры и авто-акцент: `planets.bin` (1 117 713 байт) загружен оффлайн через XHR, авто-акцент Марса (`#D97A54`) и Сатурна (`#D8A95A`) подтверждён, 3 уровня качества графики видны в Персонализации, сняты и визуально проверены все 8 скриншотов собранного окна (`Земля`, `Марс`, `Сатурн`, `Чёрная дыра`, `4 вкладки + 100 сайтов`, `Персонализация`, `VPN`, `Меню управления KR`) — PASS.
- Стабильность и безопасность: `chrome://gpu` (аппаратное ускорение активно), `chrome://sandbox` (песочница активна), 0 остаточных процессов `chrome.exe` после закрытия — PASS.
- Упаковка и аудит 3.2.0 (со встроенным GitHub-обновлятором):
  - `KRbrowser-Portable-3.2.0-x64.zip` (`031BCB547107164057240169FC377EAF7E599365249189A5712521AF64E0B41A`), `KRbrowser.exe` FileVersion `3.2.0.0`, `README.txt` актуализирован под `3.2.0 Orbital Glass Final`.
  - MSI audit (`AA700B4B99655556841BB65F02C0CECC39555F6F299004D1CA68D1A9B846BBF3`): 280 файлов, все хеши, `perUser`, 2 ярлыка.
  - `dist/KRbrowser-Setup-3.2.0-x64.exe` (266.8 MiB, `39FE95DC747896D999C8AF3B41FFCD512B7F3E171D199CAFB130D7DDFDA4C5E0`, FileVersion `3.2.0.0`).
  - Живой тест кнопки «Проверить обновления» на чистом профиле к `https://github.com/xKubikRubikx/KRbrowser/releases/latest/download/update-manifest.json` (редиректы GitHub + ECDSA P-256 BoringSSL) — `✓ Установлена актуальная версия 3.2.0` PASS.

## 3.2.9 · 27.12.2026

- node native/smoke.cjs — запуск нативной новой вкладки и сохранение плитки после перезапуска прошли.
- Проверка Suno на отдельном профиле — воспроизведение по публичной короткой ссылке, клик по плавающей кнопке в нижнем плеере, выбор MP3 и полное декодирование результата встроенным FFmpeg. Получено 4 542 012 байт, 113,49 с, стерео, 48 кГц. Эти значения относятся к одному тестовому треку.
- Приватная библиотека, отдельный VPN-сценарий и установка поверх личного профиля не проверялись.
- Повторный запуск native/suno-test.cjs на упакованном Application/chrome.exe версии 3.2.9 прошёл. Проверены также версия на странице «О браузере» и открытие окна проверки обновления.


## 3.2.10 · 27.12.2026

- `node native/assemble.cjs`: проверено 144 файла, `changes required: 0`.
- `node native/smoke.cjs`: запуск нативной новой вкладки и сохранение плитки после перезапуска — PASS.
- `node native/audio-hunter-test.cjs` (прогон на собранном `out/KR/chrome.exe` и повторно на упакованном `release/KRbrowser-3.2.10-dev/Application/chrome.exe` в изолированном профиле):
  - **TEST1 (HLS 4с + посторонний `video/mp4` фрагмент + не запущенный второй трек)**: скачан именно `Сергей Лазарев — Самообман.mp3` (37 857 байт, полное декодирование FFmpeg `ok: true`, длительность `4.04 с`), видео-фрагмент проигнорирован, второй не запущенный трек не получил чужой URL — PASS.
  - **TEST2 (переключение на вторую песню подряд, HLS 6с)**: скачан именно `Кино — Группа крови.mp3` (51 008 байт, полное декодирование FFmpeg `ok: true`, длительность `6.04 с`) — PASS.
  - **TEST3 (зашифрованный HLS `#EXT-X-KEY:METHOD=AES-128`)**: честно распознан без обхода DRM и без `-1094995529`, показано понятное сообщение `Аудио защищено шифрованием сайта (HLS AES-128 / DRM) — скачать нельзя.`, битый файл не создан — PASS.
  - **TEST4 (прямой MP3 без повторного кодирования)**: `Прямой MP3 — Без Перекодировки.mp3` (121 670 байт, полное декодирование FFmpeg `ok: true`, длительность `5.0 с`) — PASS.
  - **TEST5 (FLAC → MP3 через FFmpeg)**: `Тест FLAC — Чистый Звук.mp3` (38 288 байт, полное декодирование FFmpeg `ok: true`, длительность `4.0 с`) — PASS.
- `node native/suno-test.cjs https://suno.com/s/bSuTcMBQEwxVgu0L --preview`: выбор карточки и нажатие кнопки MP3 в нижнем плеере Suno (`mode = 6`, `yadown.ru`) — PASS.
- Упаковка, аудит и подпись `3.2.10`:
  - `KRbrowser-Portable-3.2.10-x64.zip` (`9DF19F8E55E9C42FA24FE53F1EC6A406C71FD56870E98DC575F1EA86E40B1890`).
  - MSI audit (`C11301651BB8B1BF681B266C059EB46AE746C96B7BFD946D2BC09196E3BF5E7D`): 280 файлов, user-scope, 2 ярлыка — PASS.
  - `KRbrowser-Setup-3.2.10-x64.exe` (266.9 MiB, `DB18C7FA8B3B17780B3876331AA44F6EF3845E8F355B167DA6327EA6C145231A`).
  - `dist/update-manifest.json`: обе подписи ECDSA P-256 (`KRUPDATE1` и `KRSETUP1`) созданы существующим ключом и верифицированы по `native/updater_pubkey.pem` (`okZip: true`, `okSetup: true`) — PASS.
- **Ограничения проверки**: живая авторизованная страница VK Музыки в изолированном тестовом профиле не проверялась (нет сессии пользователя); на реальном VK треки, отданные через зашифрованный HLS (`AES-128`), будут честно отклоняться с сообщением о DRM без попытки обхода, а незашифрованные HLS/DASH и прямые аудиопотоки — собираться и сохраняться в MP3. Установка поверх личного профиля пользователя не выполнялась.


## 3.2.11 · 27.12.2026

- `node native/assemble.cjs`: проверено 144 файла, `changes required: 0`.
- `node native/smoke.cjs`: запуск нативной новой вкладки и сохранение плитки после перезапуска — PASS.
- `node native/audio-hunter-test.cjs` (все 8 сценариев в изолированном профиле):
  - **TEST1 (VK/okcdn DASH `<SegmentBase>` + `&amp;` + 2 битрейта + HTTP 200 165 КБ `moof`-фрагмент после MPD + видео-only DASH)**: скачан именно `VK DASH — Окцдн Трек.mp3` (высокий битрейт, `62 203 B`, FFmpeg `ok: true`, `7.04 с`), видео-DASH и HTTP 200 фрагмент проигнорированы — PASS.
  - **TEST2 (автоматическое восстановление из HTTP 200 фрагмента без перезапуска через `TryFallbackAudio`)**: прямой клик по фрагменту (`SniffKind::kFragment`) автоматически нашёл парный `DASH` (без `item.is_audio`) и сохранил `Авто Рекавери — Из Фрагмента.mp3` (`62 203 B`, FFmpeg `ok: true`, `7.04 с`) — PASS.
  - **TEST3 (DASH `<SegmentTemplate>` с `init-0.m4s` + 3 сегмента `.m4s`)**: `DASH Шаблон — Сегменты Инит.mp3` (`57 213 B`, FFmpeg `ok: true`, `6.01 с`) — PASS.
  - **TEST4 (HLS 4с + видео-фрагмент + не запущенная строка)**: `Сергей Лазарев — Самообман.mp3` (`37 857 B`, `4.04 с`), чужая строка не получила чужой URL — PASS.
  - **TEST5 (переключение на 2-ю песню, HLS 6с)**: `Кино — Группа крови.mp3` (`51 008 B`, `6.04 с`) — PASS.
  - **TEST6 (DASH `<ContentProtection>` DRM)**: честно отклонён без обхода и без `-1094995529`, сообщение `Аудио защищено шифрованием сайта (HLS AES-128 / DRM) — скачать нельзя.`, битый файл не создан — PASS.
  - **TEST7 (прямой MP3 copy, 5с)** и **TEST8 (FLAC → MP3, 4с)**: `121 670 B` (`5.0 с`) и `38 288 B` (`4.0 с`), FFmpeg `ok: true` — PASS.
- **Живая проверка реального потока VK / `okcdn.ru`** (`vkvd674.okcdn.ru` из публичной записи VK, с реальным MPD `ct=6` + частичным фрагментом `ct=12` после него, на собранном и упакованном `3.2.11`):
  - Сохранён `VK Live — OKCDN Реальный Поток.mp3` (`636 364 B`, полное декодирование FFmpeg `ok: true`, длительность `20.04 с` при ожидаемых `20 с`) — PASS.
- `node native/suno-test.cjs https://suno.com/s/bSuTcMBQEwxVgu0L --preview`: выбор карточки и нажатие MP3 в нижнем плеере (`yadown.ru`) — PASS.
- Упаковка, аудит и подпись `3.2.11`:
  - `KRbrowser-Portable-3.2.11-x64.zip` (`FC52E0A0ACEA311AA782E84A7AE6D27F38237951E9BF657C8058DCC9EC67E776`).
  - MSI audit (`F07FFC3DEF28792EFA488D64D1A93ACD67D5CA8ACC263B45C56BAEAAD2E5E48B`): 280 файлов, user-scope, 2 ярлыка — PASS.
  - `KRbrowser-Setup-3.2.11-x64.exe` (266.9 MiB, `F586B09A131BD47408FC1EEB1262C9BD14C796BE03ACB38AF757470AF6B61974`).
  - `dist/update-manifest.json`: обе подписи ECDSA P-256 (`KRUPDATE1` и `KRSETUP1`) созданы существующим ключом и верифицированы по `native/updater_pubkey.pem` (`okZip: true`, `okSetup: true`) — PASS.
- **Ограничения проверки**: живая проверка `okcdn.ru` выполнена на реальном публичном VK DASH-потоке (`vkvd674.okcdn.ru`, `20.04 с`); авторизованный раздел «Моя музыка» VK (требующий личную сессию пользователя) в изолированном профиле не открывался, личный профиль `Data` пользователя не затрагивался.

## 3.2.12 · 28.12.2026

- `node native/assemble.cjs`: проверено 145 файлов, `changes required: 0`.
- Живой тест панели закладок в чистом изолированном профиле:
  - Значение по умолчанию «Всегда показывать панель закладок»: `true` — PASS.
  - Отключение пользователем + полный перезапуск браузера → сохранено `false` — PASS.
- `node native/smoke.cjs`: запуск нативной новой вкладки и сохранение плитки после перезапуска — PASS.
- Живой тест фонового авточекера (`toolbar_update.h`):
  - `3.2.11` в фоне за 10 с без кликов автоматически обнаружила `3.2.12` (`availVer: '3.2.12'`) — PASS.
  - `3.2.12` в фоне за 8 с обновила `lastCheck` и не дала ложного срабатывания на саму себя (`availVer: ''`) — PASS.
- Упаковка, аудит и подпись `3.2.12` (финальная сборка `main`):
  - `KRbrowser-Portable-3.2.12-x64.zip` (`4C93115C6D8506182F22A53243372A0EDBFBFE02AD1BF5C07C82C5F543D81E9B`).
  - MSI audit (`45FEFD99C3C2D503FDCCBE33BD224453639FA793FFA81D181AB939433173841D`): 280 файлов, user-scope, 2 ярлыка — PASS.
  - `KRbrowser-Setup-3.2.12-x64.exe` (266.9 MiB, `8D1314018245EB2ECD73E775286FD3BB6E52186934C2D3C496CA32EEED190572`).
  - `dist/update-manifest.json`: обе подписи ECDSA P-256 (`KRUPDATE1` и `KRSETUP1`) созданы существующим ключом и верифицированы по `native/updater_pubkey.pem` (`okZip: true`, `okSetup: true`) — PASS.

## 3.2.13 · 28.12.2026

- `node native/assemble.cjs`: проверено 145 файлов, `changes required: 0`.
- `node native/i18n-test.cjs` (живой прогон на собранном `chrome.exe`):
  - `--lang=en`: 0 утечек кириллицы на Стартовой странице, во всех 14 разделах Центра управления, в панели VPN и в `chrome://settings` (устранена утечка «Профиль KRbrowser» в английском `en-US.pak`) — PASS.
  - `--lang=ru`: полный русский интерфейс (Стартовая, Центр управления, выбор `Автоматически / Русский / English`) — PASS.
  - `--lang=de` (неподдерживаемая локаль KRbrowser): Chromium работает на немецком (многоязычность сохранена), KRbrowser чисто переключается на английский с 0 кириллицы — PASS.
  - Ручное переключение `en → ru → en` в Центре управления без флага `--lang`: запись `kr.ui_lang` в `Preferences` и `intl.app_locale` в `Local State`, появление кнопки перезапуска, корректный запуск на выбранном языке после перезапуска (привязка WebUI к `$i18n{language}` независимо от `Accept-Language`) — PASS.
- `node native/smoke.cjs`: запуск нативной новой вкладки и сохранение плитки после перезапуска — PASS.
- Визуальная проверка установщика `KRbrowser-Setup-3.2.13-x64.exe`: сняты и проверены скриншоты `--lang=en` (`work/setup-ui-3.2.13-en.png`) и `--lang=ru` (`work/setup-ui-3.2.13-ru.png`) — 0 обрезаний, чистый EN/RU UI — PASS.
- Упаковка, аудит и подпись `3.2.13`:
  - `KRbrowser-Portable-3.2.13-x64.zip` (`0929CA8931D658BDF0A9B962FD5957D9179B2FE8686BD97D2903826411018D6F`).
  - MSI audit (`DF0C6F1283DA1FA22288497EF8D9F82151987DAE6EC312628689DECB40CEE871`): 280 файлов, user-scope, 2 ярлыка, 0 флагов `--lang=ru` — PASS.
  - `KRbrowser-Setup-3.2.13-x64.exe` (266.9 MiB, `DA72111E9652AB5304D8D00E45D94B57F89BB3FA5EB99F5590BE90F5A2AEDB59`).
  - `dist/update-manifest.json`: обе подписи ECDSA P-256 (`KRUPDATE1` и `KRSETUP1`) созданы существующим ключом и верифицированы по `native/updater_pubkey.pem` (`okZip: true`, `okSetup: true`) — PASS.


## KR4 · первый проход
node native/assemble.cjs --stage прошёл, изменились home.js и ui.css. Локальный work/kr4preview.cjs подставил их в копию resources.pak KRbrowser 3.2.11 на отдельном профиле. Проверены отображение Сатурна при 1440×850 и переключение на Землю. Полной сборки и проверки нативной рамки ещё не было.
KR4, вкладка — node native/assemble.cjs --stage успешно. Clang-cl собрал horizontal_tab_style_views.cc из work/shield-check с флагами GN out/KR в отдельный work/kr4-tabs.obj. Линковка и визуальная проверка рамки ещё не выполнены.
KR4. Изолированные прогоны work/kr4-final.cjs и work/kr4qa.cjs — 14 категорий RU/EN, узкий экран EN 425px, ручной и автоакцент, переключение миров, меню и диалоги. Проверка рамки с PrintWindow и отключением учёта перекрытия в тесте. При обычном запуске отдельный захват был пустым, требуется повторная проверка. Постоянный native/liquid-test.cjs добавлен, отдельно пока не прогонялся.

## KR4 · Visual polish 28.12.2026
- `node native/liquid-test.cjs release/KR4-Polish-Preview/Application/chrome.exe` — PASS RU/EN, all 14 settings at 1280/425 px, navigation, manual and automatic accents.
- Isolated `work/kr4-polish-review.cjs` compares previous and refined rendered WebUI: at 1440 px search 520 → 626 px, time 84 → 93.6 px, tiles 112 → ~146 px (4 columns); no horizontal document overflow at 1440/1100/910/425 px. 105 tiles activate dense layout; six 100 px columns at 1440; no JS page errors. Visual screenshots `release/KR4-Polish-Preview/Preview/` (fixture icons are numbered, not user data).
- The earlier KR4 Preview ordinary launcher displayed Earth and the new-tab UI in a user screenshot; blank background-window captures do not establish a failed launch. New polish copy is tested headless; full installation, DPI and native window visual validation not performed. Its chrome.dll matches prior KR4 Preview byte-for-byte (SHA-256); only staged WebUI resource pack replaced. Stable release untouched, not published.KR4 · 28.12.2026. Успешны сборка native/kr4-preview.cjs, обычный запуск KRbrowser.exe в отдельной копии и native/liquid-test.cjs на финальном Application/chrome.exe. Сверены SHA256 лаунчера, DLL и ресурсов двух копий. RU/EN, 14 категорий при 1280 и 425 px, выбор DuckDuckGo при 360 px, 7 и 8 плиток, 4 колонки при 1440, 1100, 910, 1366 и 1024 px, автоакцент и ручной выбор. Обновление поверх личного профиля и выпуск не выполнялись.

## 4.0.0 · Финальный релиз (Dark Liquid Matte) · 28.12.2026

- `node native/assemble.cjs`: проверено 145 файлов, `changes required: 0` — PASS.
- Полноценная инкрементальная нативная сборка из `native/src`: `grit`/`pak_util.py` → `resources.pak`, 8 изменённых `.obj` + `obj/ui/color/mixers.lib` + линковка `out/KR/chrome.dll` — PASS (0 ошибок).
- `node native/liquid-test.cjs native/src/out/KR/chrome.exe`: RU и EN, 14 разделов при 1280 и 425 px, выбор DuckDuckGo при 360 px, SVG-кнопка поиска, 7 и 8 плиток, 4 колонки на всех ширинах, док миров, автоакцент и ручной акцент, 0 ошибок страницы — PASS.
- `node native/i18n-test.cjs`: `--lang=en` (0 утечек кириллицы по всем 14 разделам, VPN и `chrome://settings`), `--lang=ru`, `--lang=de` (fallback KRbrowser на EN при немецком Chromium), ручное переключение `en → ru → en` без `--lang` с сохранением в `Local State` — PASS.
- `node native/smoke.cjs`: нативный запуск новой вкладки и сохранение плитки после перезапуска — PASS.
- `node native/audio-hunter-test.cjs`: 8/8 сценариев Media Hunter Audio 2.1 (VK/okcdn DASH, автовосстановление из HTTP 200 фрагмента, DASH SegmentTemplate, HLS, DRM, прямой MP3 copy, FLAC → MP3) — PASS.
- Визуальная проверка 12 реальных скриншотов `1920×1080` (`docs/screenshots/01-earth.png`..`12-sun.png`) и обоих языков нового установщика `KRbrowser-Setup-4.0.0-x64.exe` (`work/setup-ui-4.0.0-en.png`, `work/setup-ui-4.0.0-ru.png`) — PASS.
- Упаковка, аудит MSI и подпись `4.0.0`:
  - `KRbrowser-Portable-4.0.0-x64.zip` (`F0B15238AFF0EA345A687F87ECE1B0B44FED40B17C325287ED346ED71C96FF4D`).
  - MSI audit (`4148C28006F90F30366E25DC4F5099133E809681519F8BD115CE7FB98CB28CB4`): 280 файлов, user-scope, 2 ярлыка, 0 `--lang=ru` — PASS.
  - `KRbrowser-Setup-4.0.0-x64.exe` (266.9 MiB, `2241DB8E81B4FF94EE0FCF804BB4534D22FBB8E3F0958497CA1FD2A3D904F619`).
  - `dist/update-manifest.json`: обе подписи ECDSA P-256 (`KRUPDATE1` и `KRSETUP1`) созданы существующим ключом и верифицированы по `native/updater_pubkey.pem` (`okZip: true`, `okSetup: true`) — PASS.
- Изолированное обновление `3.2.13 → 4.0.0` через `native/update-apply.ps1` на отдельном профиле (с проверкой ECDSA P-256, SHA-256, сохранности `Data`/закладок/VPN-файла/языка и запуском обновлённого `4.0.0`) — PASS.


## 4.1.0 · Performance Edition (ветка `performance/4.1`, локальная проверка) · 28.12.2026

- `node native/assemble.cjs --test` и `--apply`: чистая воспроизводимая реконструкция 149 файлов (включая `native/perf_opt.cjs`) — PASS.
- Инкрементальная сборка 8 `.obj` + `obj/components/performance_manager/performance_manager.lib` (135 objs) + `grit`/`pak_util.py` (`resources.pak`) + линковка `out/KR/chrome.dll` — PASS (0 ошибок).
- Полный честный A/B-стенд `native/perf-bench.cjs` (одинаковые условия, per-PID VRAM/GPU%, `windowsHide: true`, медиана по 3 прогонам) для `KRbrowser 4.0.0`, `KRbrowser 4.1.0` и `Google Chrome 159.0.8154.113` (подробная таблица в `PERFORMANCE_REPORT.md`):
  - Холодный старт: `6035 мс → 1247 мс` (`-79.3%`, Chrome `530 мс`); повторный: `891 → 830 мс` (`-6.8%`).
  - 1 вкладка NTP: RAM `685.2 → 636.7 МБ` (`-7.1%`), CPU `5.11% → 2.19%` (`-57.1%`), GPU `1.45% → 0.94%` (`-35.2%`), стабильные 100 FPS (`9.94 мс`).
  - Персонализация открыта: RAM `692.0 → 629.2 МБ` (`-9.1%`), VRAM `194.9 → 157.0 МБ` (`-19.4%`), CPU `5.21% → 2.97%` (`-43.0%`), GPU `3.40% → 1.63%` (`-52.1%`).
  - Планеты 3D WebGL (7 из 8 активных): GPU снизился на `33–39%` при 100 FPS.
  - Видео 1080p: RAM `653.2 → 564.0 МБ` (`-13.7%`), CPU `10.35% → 1.05%` (`-89.9%`), VRAM `118.1 → 72.7 МБ` (`-38.4%`), пропущенные кадры `24 → 0`.
  - Видео 4K: RAM `729.5 → 665.1 МБ` (`-8.8%`), CPU `1.48% → 0.78%` (`-47.3%`, вдвое ниже Chrome `2.03%`), VRAM `247.4 → 229.3 МБ` (`-7.3%`), пропущенные кадры `0`.
  - Аудио + Media Hunter hover: RAM `537.9 → 507.2 МБ` (`-5.7%`), VRAM `83.8 → 56.1 МБ` (`-33.1%`), CPU `-18.3%`.
  - Свёрнутый браузер: RAM `659.2 → 576.1 МБ` (`-12.6%`), VRAM `205.1 → 139.5 МБ` (`-32.0%`).
  - Реальное восстановление 15 вкладок (`--restore-last-session` без CDP): RAM `543.8 → 389.6 МБ` (`-28.4%`), рендереры `14 → 7` (`-50.0%`).
  - Рост чистого профиля за 12 с: `71.10 → 6.80 МБ` (`-90.4%`, Chrome `15.28 МБ`); остаточные процессы после закрытия: `0`.
- Регрессионный и совместимостный прогон `4.1.0`:
  - `node native/liquid-test.cjs native/src/out/KR/chrome.exe` — PASS (RU/EN, 14 разделов, 1280/425 px, миры, акценты).
  - `node native/i18n-test.cjs` — PASS (EN 0 утечек кириллицы, RU, DE fallback, переключение и Local State).
  - `node native/audio-hunter-test.cjs` — PASS (8/8: VK/okcdn DASH, автовосстановление фрагмента, DASH Template, HLS, DRM, прямой MP3 copy, FLAC → MP3).
  - `node native/smoke.cjs` — PASS.
  - `native/filters/browser-test.cjs`: косметическая и сетевая фильтрация Яндекса (`Yandex ad scope and organic results OK`) подтверждена.
  - Изолированная миграция профиля `4.0.0 → 4.1.0` — PASS (сохранён `saturn`, `opacity: 75`, Memory Saver включён по умолчанию `enabled: true`, `KRNet.exe` на простое `0`, Smart Layout через `OnFocusChangedInPage` перевёл `ghbdtn ` → `привет `).
  - Визуальное сравнение скриншотов `4.0.0` vs `4.1.0` (Земля, Сатурн, Персонализация) — пиксель в пиксель без отклонений.
  - Локальная упаковка `release/KRbrowser-4.1.0-dev.zip` (`SHA-256: 904B44A146726186594810D287D83E239F884BB2DCDAB9B0E5D17C0337635666`) — PASS.

## 4.1.0 · Performance Edition · Round 2 (ветка `performance/4.1`, финальная локальная проверка) · 29.12.2026

- `node native/assemble.cjs --test` и `--apply`: чистая воспроизводимая реконструкция 152 файлов (включая `variations_field_trial_creator.cc`, `style_resolver.cc`, `kr_cosmetic_data.inc`) — PASS.
- Единая инкрементальная сборка 9 изменённых `.obj` + 3 `.lib` (`renderer.lib`, `service.lib`, `core_hot.lib`) + `grit`/`pak_util.py` (`resources.pak`) + линковка `out/KR/chrome.dll` (`14.4 с`) — PASS (0 ошибок).
- Полный сравнительный прогон `node native/perf-bench.cjs --label kr410-r2 --exe native/src/out/KR/chrome.exe --kr --planets`:
  - Холодный / тёплый старт: `1491 мс` (`-75.3%` vs 4.0.0) / `554 мс` (`-37.8%` vs 4.0.0; Chrome `454 мс`).
  - RAM: 1 вкладка `557.4 МБ` (`11` проц.), 10 вкладок `757.0 МБ` (`19` проц.), 30 вкладок `1364.0 МБ` (`39` проц., `+0.8%` к Chrome), 50 вкладок `1984.7 МБ` (`59` проц., `-19.2%` vs 4.0.0 / `-20.0%` vs R1, `+3.6%` к Chrome `1915.5 МБ`), после закрытия 40 вкладок `745.7 МБ` (`19` проц., `-42.9%` vs 4.0.0, на `16.9 МБ` легче Chrome `762.6 МБ`).
  - По-процессная разбивка 50 вкладок (10 с установившийся режим): итог **`1724.2 МБ`** (Browser `94.8`, Renderer×54 `1129.7` / `20.9 МБ` на процесс, Network `17.7`, Utility `9.1`, GPU `469.1`) — на **`198.5 МБ` (`-10.3%`) легче Chrome (`1922.7 МБ`)**!
  - Персонализация: `535.4 МБ` / `0.68% CPU` (`-86.9% CPU`). Deep Space GPU: `1.38%` (регрессия R1 устранена). Minimal: `0% CPU / 0% GPU`.
  - Видео 1080p: `461.7 МБ` (легче Chrome `489.6 МБ`); Видео 4K: `581.6 МБ`, `0.58% CPU`, `0` dropped frames.
  - Аудио + Media Hunter hover: `392.8 МБ`, `0.49% CPU`, `0% GPU` (легче Chrome `473.0 МБ / 0.97% CPU`).
  - Профиль за 12 с: `14.14 МБ` (меньше Chrome `15.28 МБ` при возвращённых `ScreenAI`, `TranslateKit` и `WasmTtsEngine`). Clean exit: `0` процессов.
- Реальный запуск через настоящий `release/KRbrowser-4.1.0-dev/KRbrowser.exe` (3 холодных + 3 тёплых запуска vs `4.0.0`): медиана `657 мс` холод. / `623 мс` тёпл. (против `690 / 603 мс` у 4.0.0), `0` остаточных процессов во всех прогонах.
- Регрессионные тесты (100% PASS):
  - `node native/liquid-test.cjs native/src/out/KR/chrome.exe` — PASS (RU + EN, 14 разделов, 1280/425 px, миры, акценты).
  - `node native/filters/browser-test.cjs` — PASS (Zero-RAM Blink-native cosmetic filter: статика, динамический DOM, Yandex, органика, переключение Shield off/on, сеть, счётчики, исключения, custom rules).
  - `node native/audio-hunter-test.cjs` — PASS (8/8).
  - `node native/smoke.cjs` — PASS.
- Локальная упаковка `release/KRbrowser-4.1.0-dev` и `release/KRbrowser-4.1.0-dev.zip` (`SHA-256: C6D557FB9FD632BCD1DFA393920D3113DC183647506112127F1A89FB78D9AAE7`, `327.3 МиБ`) — PASS.
- Релизная упаковка `4.1.0` (`main`):
  - `KRbrowser-Portable-4.1.0-x64.zip` (327.3 MiB, `D661538463E7A49F4146017198B65EB70BA4F004B5DE1480049B18CBC23D55EF`).
  - MSI audit (`8BDC5EE69E7FF2D50C7B6082AF397B9FEF3476570CA7EDD32387CEE76FE10190`): 280 файлов, user-scope, 2 ярлыка — PASS.
  - `KRbrowser-Setup-4.1.0-x64.exe` (267.0 MiB, `C4F75D06CDDFC99A2943F39D26AC760BE7BB5604EAA9B621E4F84CCBA6D6B7E5`) + визуальный снимок окна установщика `work/setup-ui-4.1.0.png` — PASS.
  - `dist/update-manifest.json`: обе подписи ECDSA P-256 (`KRUPDATE1` и `KRSETUP1`) созданы существующим ключом и верифицированы по `native/updater_pubkey.pem` (`okZip: true`, `okSetup: true`) — PASS.

## 4.1.1 · Hotfix WebGL-восстановления (29.12.2026)

- `node --check native/singularity_bg.js` и `node native/assemble.cjs --apply` (3 файла: `home.js`, `toolbar_view.cc`, `kr_network.cc`) — PASS.
- Быстрая сборка (`toolbar_view.obj`, `kr_network.obj`, `grit` 3.9 с, `pak_util` 1.9 с, `lld-link chrome.dll` 33.8 с) + `node native/smoke.cjs` — PASS.
- Живой тест реального сворачивания чистого `chrome.exe` (без Playwright/CDP) через Win32 `SW_MINIMIZE` на 10.5 с (>8 с таймера `hiddenEvictTimer`) → `SW_RESTORE` + снимок `PrintWindow`: `avgLum=42.3`, `whitePct=0.33%` (визуально подтверждён чистый 2K-фон Земли без белых артефактов) — PASS.
- Живые тесты переключения `minimal → saturn` (`avgLum=34.3`, `whitePct=0.06%`) и имитации `webglcontextlost` (`avgLum=34.3`, `whitePct=0.06%`) — PASS.
- Упаковка `4.1.1`: `KRbrowser-Portable-4.1.1-x64.zip` (`630A30F1BF59908550899982516A4589B8A62A967DCCD6775032C48B6F384A3B`), MSI audit (280 файлов, user-scope, 2 ярлыка — PASS), `KRbrowser-Setup-4.1.1-x64.exe` (`415BE0B75354B9773CA75FF09C98190CF72A9D139321E704E8D5A157132CF8F4`, 267.0 MiB), `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.

## 4.1.2 · VPN SOCKS5 Stability & Quick Extensions Toggle (29.12.2026)

- Пересборка `KRNet.exe` (`vpn/prepare.ps1`) + `node vpn/test.cjs` (все 9 протоколов: `reality`, `grpc`, `hy2`, `trojan`, `ss`, `vmess`, `socks`, `https`, `http` + DPAPI + роутинг + `urltest` + Kill Switch) — PASS.
- `node native/assemble.cjs --apply`, компиляция `kr_network.obj` + `toolbar_view.obj`, перепаковка `resources.pak`, линковка `chrome.dll` (14.2 с) + `node native/smoke.cjs` — PASS.
- Живой сквозной тест `node vpn/native-test.cjs` (обновлён вызов `window.krOpenPanel(1)`): `socks5://127.0.0.1:<port>` прокси-трафик, блокировка WebRTC UDP (`0` утечек), Kill Switch при перезапуске и убийстве ядра, переподключение и чистое отключение — PASS (31 с).
- Живой UIA-тест новой кнопки расширений на 2 реальных расширениях (`Demo AdGuard Helper`, `Dark Reader Test`): открытие поповера по кнопке `Расширения (быстро вкл/выкл)`, визуальный контроль Dark Liquid Matte, цикл `ToggleButton` `On → Off → On` с сохранением в списке — PASS.
- Упаковка `4.1.2`: `KRbrowser-Portable-4.1.2-x64.zip` (`1936A53E5D867A62E22726D9564AF64663F4A1F981C9A1FB81952A979D8C3E8C`), MSI audit (280 файлов, user-scope, 2 ярлыка — PASS), `KRbrowser-Setup-4.1.2-x64.exe` (`99F801530E8C58995E891A6B70938804764AF2C055405EA772EE14E0346CAEA1`, 271.4 MiB), `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.

## 4.2.0 · Tactile Paper Notebook & Built-in KR Media Studio (29.12.2026)

- `node native/assemble.cjs --apply` (153 файла), компиляция `kr_network.obj`, `new_tab_page_third_party_ui.obj`, `new_tab_page_ui.obj`, `toolbar_view.obj`, перепаковка `resources.pak`, линковка `chrome.dll` + `node native/smoke.cjs` — PASS.
- Живой тест Блокнота и пазла расширений: открытие нативного `SidePanel` слева по кнопке `kNotesIcon`, переключение тем бумаги `dark ↔ cream`, перекидывание стороны (`SIDE_FLIP_VERIFIED: left_x=69 -> right_x=1115`), прикрепление ссылки активной вкладки (`CLIP_LINK_ATTACHED=True`), сохранение при переключении вкладок (`PERSISTED_ACROSS_TABS_OK`), `CONSOLE_ERRORS=0`, визуальный контроль — PASS.
- Живой тест KR Media Studio: проверка порядка кнопок в шапке (`Миры → ⚙ → Медиа`), мгновенный переход в `#kr-studio`, нативный Windows `IFileOpenDialog` (COM STA) + WebUI streaming `/kr-studio-media/<token>.<ext>` (`readyState=4`), реальная обрезка `10s MP3 → 4.0s MP3` с Fade In/Out (`163 048 байт`, `dur=4.00s` через `ffmpeg -i`), реальная быстрая обрезка `10s 720p MP4 → MP4` (`-c copy`, `4 770 526 байт`, `1280x720`, H264+AAC), `CONSOLE_ERRORS=0`, визуальная проверка всех скриншотов (главная, пустая студия, аудио-редактор, видео-редактор) — PASS.
- Упаковка `4.2.0`: `KRbrowser-Portable-4.2.0-x64.zip` (`DC6BBA6DD240A934615A104120B8A6802A20F778587376E9B24910FCAD07DB13`, 327.5 MiB), MSI audit (280 файлов, user-scope, 2 ярлыка — PASS), `KRbrowser-Setup-4.2.0-x64.exe` (`D9E8D778F2D93398348F7E789A004F70AFB5EC40FEF7B51908341752A499C7A4`, 271.4 MiB) + визуальный снимок установщика, `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.

## 4.3.0 · KR Dock, Split View Home, Tab Favicon Alignment & Notebook Disk Media (ветка `feature/kr-dock`, локально · 29.12.2026)

- `node native/assemble.cjs --test`: чистая воспроизводимая реконструкция 159 файлов, 0 расхождений, защита ручных правок — PASS.
- Инкрементальная сборка (7 `.obj` + `grit`/`pak_util` + `lld-link chrome.dll`) — PASS (0 ошибок).
- Живой сквозной тест KR Dock + Блокнота + DPI:
  - Control Center RU/EN: все 8 пресетов присутствуют, не автозагружаются; после перезапуска настройки и ширина `460px` сохранились, загружено `0/3` приложений (строгий lazy init) — PASS.
  - Загрузка приложения с `X-Frame-Options: DENY` и `CSP: frame-ancestors 'none'` (настоящий `WebContents`, не `iframe`), `Notification.permission === 'granted'`, `Cookies` + `LocalStorage`, парсинг `unread: 3` через `TitleWasSet`, OAuth popup (`window.opener.postMessage` → `OAUTH_OK:tok_kr_430`), внешняя ссылка `target="_blank"` открылась в обычной вкладке (`tabs: 3 → 4`), черновик пережил переключение обычных вкладок, переключение Push/Overlay и Left/Right, жизненный цикл `active` vs `unload`, загрузка живого `https://web.telegram.org/a/` (`SharedWorker` активен) — PASS.
  - Совместная работа `KR Блокнот + KR Dock + Стартовая страница` подтверждена визуально без перекрытий — PASS.
  - Split View: проверено отсутствие `tab-search`, новая половина открывает `chrome://new-tab-page-third-party/` — PASS.
  - Выравнивание фавиконок в капсульных вкладках (активные и неактивные) + новая иконка Блокнота `kEditSquareIcon` подтверждены визуально на скриншотах **100%, 125% и 150% DPI** — PASS.
  - KR Блокнот: 2 авто-кликабельные ссылки; 3 вложения (`PNG/MP4/MP3`) записаны файлами в `<Profile>\Default\KRNotesMedia\` (`0` Base64 в `localStorage`, 794 байта), пережили удаление оригиналов с диска, видео загрузилось строго по клику (`readyState=4, duration=2s`), удаление 1 карточки удалило файл с диска (`3 → 2`), очистка листа физически удалила все оставшиеся файлы (`2 → 0`) — PASS.
- Чистый замер RAM/CPU (3 SPA-приложения по 24 МБ): Disabled `9 проц / 635.8 МБ WS` → Idle `9 проц / 625.2 МБ WS / 0% CPU` → 1 App `10 проц / 729.0 МБ` → 3 Apps `12 проц / 910.9 МБ / 0% CPU` → Unloaded **`9 проц / 642.8 МБ WS` (−268.1 МБ)** — PASS.
- Регрессии: `node native/smoke.cjs` — PASS; `node native/liquid-test.cjs` (RU + EN, 15 разделов, 1280 & 425 px, 0 ошибок) — PASS.
- Релизная упаковка `4.3.0`: `KRbrowser-Portable-4.3.0-x64.zip` (`ECB74F68A3F3497F591E7ED41CFD51C624CFCBC01D921FCE0DEC4EA1F81DBBCD`, 327.6 MiB), MSI audit (280 файлов, user-scope, 2 ярлыка — PASS), `KRbrowser-Setup-4.3.0-x64.exe` (`021F6FA3E2E3F924902667DF2628E1A51DAE47B67FBA9152B720FE1B30F7BA01`, 271.4 MiB) + визуальный снимок установщика, `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS. Подробности в `KR_DOCK_REPORT.md`.

## 4.3.1 · KR Dock Mobile View, Zoom, Toolbar Toggle & Notebook Inline Links (29.12.2026)

- `node native/assemble.cjs --test` (159 файлов, 0 расхождений) — PASS.
- Живой прогон 4.3.1: UIA клик по новой кнопке `kDockToLeftIcon` на тулбаре (`enabled: true → false → true`), мобильный UA (`Android 14; Pixel 8` + `Sec-CH-UA-Mobile: ?1`), переключение обратно в Desktop UA (`Windows NT 10.0` + `Sec-CH-UA-Mobile: ?0`), per-app Zoom `80%` (`innerWidth: 440 → 550 px`), Блокнот inline clickable links (`dupChips=0`, `inlineLinks=2`, `https://chat.qwen.ai/`), крестик `×` на вкладках Блокнота (пустой лист закрывается в 1 клик `2 → 1`, заполненный просит подтверждение `.armed` и удаляется на 2-й клик `2 → 1`) — PASS.
- Регрессии: `node native/smoke.cjs` — PASS; `node native/liquid-test.cjs` (RU + EN, 15 разделов, 1280 & 425 px) — PASS.
- Упаковка `4.3.1`: `KRbrowser-Portable-4.3.1-x64.zip` (`F7469348D69A0069F519BC6DFA0ADC2FD112F3C1374D14349032AAE90A6E7A4E`, 327.6 MiB), MSI audit (280 файлов, user-scope, 2 ярлыка — PASS), `KRbrowser-Setup-4.3.1-x64.exe` (`CC66F7A26CBE6C9728AFD4514535D118AA15156FBB8E0689F132E2066D9924EF`, 271.4 MiB), `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.

## 4.3.2 · Post-Update Crash Fix, KR Dock Native Vector Icons & Working Zoom (29.12.2026)

- `node native/assemble.cjs --apply --test` (160 файлов, 0 расхождений) — PASS.
- Воспроизведение и проверка краша запуска на изолированной копии профиля с `exit_type: "Crashed"`: до патча — немедленный краш в `AppMenuButton::GetAnchor()`; после патча `app_menu_button.cc` — стабильный запуск `RUNNING_OK` без вылета — PASS.
- Визуальная проверка `KrDockIconButton` (нативные векторные иконки Dark Liquid Matte в шапке и внизу рельсы, прозрачный покой, без серых квадратов) и всех 5 новых/обновлённых `1920×1080` скриншотов (`05-tabs-frame.png`, `08-control-center.png`, `13-kr-dock.png`, `14-notebook.png`, `15-media-studio.png`) — PASS.
- Упаковка `4.3.2`: `KRbrowser-Portable-4.3.2-x64.zip` (`D6A7E7FF22FCD03808FC567473BADBD557BA5E1C4997CFDFB607796B80CC8464`, 327.6 MiB), MSI audit (280 файлов, user-scope, 2 ярлыка — PASS), `KRbrowser-Setup-4.3.2-x64.exe` (`260952AD796727FCF1C4DA31081240932EB3705675398EC77B72D2FB48D9BE23`, 271.4 MiB), `dist/update-manifest.json` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.

## 4.3.3 · Codex Audit Hardening: Notebook Data Safety, Auto EXE Versioning & Side-Panel Verification (локально · 29.12.2026)

- `node native/assemble.cjs --apply --test` (160 файлов, 0 расхождений) — PASS.
- **Блокнот (`native/notes-storage-test.cjs`):**
  - **[1A] Миграция `localStorage → IndexedDB + Disk Backup`:** перенесены заголовок, кириллица, кликабельная ссылка, 2 задачи и клип; создан `KRNotesMedia\notebook-backup.json` (`idbRev=1`) — PASS.
  - **[1B] Полностью заполненный `localStorage` (`QuotaExceededError`, воспроизведение аудита Codex):** ввод текста, добавление задачи, вставка ссылки и прикрепление реального PNG + полная перезагрузка страницы — `0` потерь данных, всё сохранено в IndexedDB и на диск (попутно выявлена и исправлена гонка перезаписи `state=committedState` при наборе во время асинхронного коммита IDB через `localMutationGen`) — PASS.
  - **[1C] Симуляция `QuotaExceededError` в IndexedDB:** баннер `.np-alert` появился мгновенно, кнопка «⬇ Экспорт JSON» скачала валидный `kr-notebook-backup-v1` с несохранённой строкой, кнопка «↻ Повторить» после снятия ошибки восстановила сохранение и скрыла баннер — PASS.
  - **[1D] Многооконное редактирование:** живая синхронизация нового листа через `BroadcastChannel`, одновременные расходящиеся правки одного листа из двух окон сохранили обе версии (`sheets=3`, создана копия конфликта, `0` потерь) — PASS.
- **Media Studio:** чистый запуск `#kr-studio`, заголовок `Медиа-студия · KRbrowser`, `0` ошибок консоли — PASS.
- **Восстановление после аварийного закрытия (`exit_type: "Crashed"`):** стабильный старт без падения — PASS.
- **KR Dock + проверка утечек памяти при многократном открытии/закрытии боковых панелей:**
  - `10×` открытие/закрытие Блокнота: число процессов неизменно (`8 → 8`), память стабилизировалась и после цикла KR Dock снизилась (`459.7 → 427.9 МБ`).
  - `6×` открытие/выгрузка KR Dock на сервере с `X-Frame-Options: DENY` (`12` реальных HTTP-хитов `WebContents`): `runtime.loaded = false`, число процессов `8 → 8`, steady-state дельта после прогрева `+13.4 МБ` — PASS.
- **Изолированное обновление `4.3.2 → 4.3.3` (`native/upgrade-test.cjs`):**
  - Проверено применение подписанного `dist/update-manifest.json` через `native/update-apply.ps1` (ECDSA P-256 + SHA-256 под Windows PowerShell 5.1).
  - `KRbrowser.exe FileVersion: 4.1.0.0 → 4.3.3.0`, `Setup.exe FileVersion: 4.3.3.0`, `О KRbrowser` показывает `KRbrowser 4.3.3`.
  - Сохранены `Data`, Закладки, настройки KR Dock (`right`, `overlay`, `width=477`), заметки Блокнота (восстановлены из `notebook-backup.json` в IndexedDB) и безаварийный запуск при `exit_type: "Crashed"` — PASS.
- **Регрессии и сборка:** `native/smoke.cjs` — PASS; `native/liquid-test.cjs` (RU + EN, 15 разделов, 1280 & 425 px) — PASS; MSI audit (`280` файлов, user-scope, 2 ярлыка) — PASS; `native/verify-versions.ps1` (`VERSION_PARITY_OK`, `ECDSA=PASS`) — PASS.

## 4.3.4 · KR Dock Full Browser Integration, Video Fullscreen & Taskbar Shortcut Fix (29.12.2026)

- `node native/assemble.cjs --apply --test` (`160` файлов, `0` расхождений) — PASS.
- Живой тест `native/dock-integration-test.cjs` на реальном `WebContents` KR Dock:
  - Счётчик непрочитанных из `Входящие (17) — Gmail` → `unread: 17` — PASS.
  - Умная раскладка внутри KR Dock (реальный доверенный ввод CDP `ghbdtn `) → автоматически исправлено в `"привет "` — PASS.
  - Полноэкранный режим видео из 420 px боковой панели KR Dock → `{ fs: true, w: 1920, h: 1080 }`, выход из полного экрана → `{ fs: false, w: 420, h: 637 }` — PASS.
  - Подключение `KrTranslate`, `KrMedia` и `KrDlp` в KR Dock — PASS.
- `node native/smoke.cjs` — PASS; MSI audit (`280` файлов, user-scope, 2 ярлыка без временного `Icon="KR.ico"`) — PASS; `native/verify-versions.ps1` (`VERSION=4.3.4`, `Launcher=4.3.4.0`, `Setup=4.3.4.0`, `Manifest=4.3.4`, `ECDSA=PASS`) — PASS.

## 4.3.5 · Split View In-Pane Video Fullscreen & Unified 8-Step Release Check (29.12.2026)

- Полный предрелизный прогон `powershell.exe -NoProfile -ExecutionPolicy Bypass -File native/release-check.ps1` — **`ALL_RELEASE_CHECKS_PASS` (8/8)**:
  - `[1/8]` `node native/assemble.cjs --test`: 161 файл, воспроизводимая реконструкция и 0 расхождений — PASS.
  - `[2/8]` `native/verify-versions.ps1`: `VERSION=4.3.5`, `Launcher=4.3.5.0`, `Setup=4.3.5.0`, `Manifest=4.3.5`, `ECDSA=PASS` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.
  - `[3/8]` `node native/smoke.cjs`: запуск и сохранение табло — PASS.
  - `[4/8]` `node native/liquid-test.cjs`: RU + EN, 15 разделов, 1280 & 425 px, миры и акценты — PASS.
  - `[5/8]` `node native/notes-storage-test.cjs`: 4/4 (миграция IDB + дисковый бэкап, заполненный `localStorage`, `QuotaExceededError` в IDB + баннер + экспорт + повтор, многооконный merge с копией конфликта) — PASS.
  - `[6/8]` `node native/dock-integration-test.cjs`: 5/5 (XFO:DENY + счётчик непрочитанных `17`, Умная раскладка `"ghbdtn " → "привет "`, полномониторный фулскрин видео `420px → 1920×1080 → 420px`, 5× цикл памяти `-74 МБ`, Media Studio + Crash Recovery) — PASS.
  - `[7/8]` `node native/split-fullscreen-test.cjs`: правая половина `585×657` в FS при видимой левой `585`, выход по реальному `Esc` → `boxW=300`, левая половина в 1 клик `585×592` при видимой правой, выход по `Esc` → `boxW=300`, `hits={left:1, right:1}` (0 перезагрузок) — PASS.
  - `[8/8]` `node native/upgrade-test.cjs`: изолированное подписанное обновление `4.3.4 → 4.3.5` (ECDSA P-256 + SHA-256, `Data` сохранён, `KRbrowser.exe=4.3.5.0`, `Setup.exe=4.3.5.0`) — PASS.
- MSI audit (`280` файлов, user-scope, 2 ярлыка) — PASS.

## 4.4.0 · KR Live Translate (Subtitles Edition) (31.12.2026)

- Предрелизный набор проверок (9/9 PASS):
  - `[1/9]` `node native/assemble.cjs --test`: `161` файл, воспроизводимая реконструкция, `changes required: 0` — PASS.
  - `[2/9]` `native/verify-versions.ps1`: `VERSION=4.4.0`, `Launcher=4.4.0.0`, `Setup=4.4.0.0`, `Manifest=4.4.0`, `ECDSA=PASS` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.
  - `[3/9]` `node native/smoke.cjs`: нативный запуск и сохранение табло — PASS.
  - `[4/9]` `node native/liquid-test.cjs`: RU + EN, 15 разделов, 1280 & 425 px, миры и акценты — PASS.
  - `[5/9]` `node native/notes-storage-test.cjs`: 4/4 (миграция IDB + бэкап, переполнение `localStorage`, `QuotaExceededError` в IDB, многооконный merge) — PASS.
  - `[6/9]` `node native/dock-integration-test.cjs`: 5/5 (XFO:DENY + unread `17`, Умная раскладка, полноэкранное видео, 5× цикл памяти `-82.5 МБ`, Media Studio + Crash Recovery) — PASS.
  - `[7/9]` `node native/split-fullscreen-test.cjs`: обе половины в FS + выход по `Esc` без перезагрузки (`hits={left:1, right:1}`) — PASS.
  - `[8/9]` `node native/live-translate-test.cjs`: 10/10 под строгим `Content-Security-Policy: require-trusted-types-for 'script'` (удаление Яндекса, сохранение 8 настроек, `0` фоновых процессов до/после, переходы `CC → CC · запуск → CC · слушаю → CC · перевод → CC`, HTML5, `file://`, YouTube, Twitch) — PASS.
  - `[9/9]` `node native/upgrade-test.cjs`: изолированное подписанное обновление `4.3.5 → 4.4.0` (`KRbrowser.exe=4.4.0.0`, `Setup.exe=4.4.0.0`, `Data` сохранён) — PASS.
- Упаковка и замеры: MSI audit (`291` файл, user-scope, 2 ярлыка) — PASS; 4K 60fps `0/584` dropped (`0.00%`); 10-мин 1× realtime `240` коммитов, `0` пропусков, RAM `265.8 → 273.1 МБ` (`+3.3 МБ`), CPU `10.05%`, `S2S 1047 мс`; живая ручная проверка владельцем на YouTube и Twitch (`8м21с`, `0` остаточных процессов после закрытия) — PASS. Подробности в `KR_LIVE_TRANSLATE_SUBTITLES_REPORT.md`.

## KR Translate Preview · проверка на отдельном профиле

- node native/voice-links-test.cjs — 15/15, включая обрезку query и отказ для локальных файлов, поддельных доменов и Twitch Live.
- node native/voice-test.cjs --both — локальная WebM-фикстура на маршруте YouTube с Trusted Types, реальный ответ Яндекса для UF8uR6Z6KLc, аудио HTTP 206, локальный оверлей и состояние «слушаю». Проверены пауза, переход на 45 с, 1.5×, восстановление громкости 0.078 → 0.52 и остановка. На реальной странице YouTube чистый профиль потребовал вход. Качество и синхронность речи на слух не проверялись.
- KR_TEST_URL=https://rutube.ru/video/20c4bd8902fb1c12bc8427ccc87218dd/ и node native/voice-test.cjs --live — реальный плеер 853 с, дорожка HTTP 206, пауза, переход на 45 с, 1.5×, остановка и громкость прошли. Для TED ответ сервиса с URL получен, на Vimeo 76979871 сервис вернул ошибку. Остальные сайты не считать подтверждёнными.
- node native/live-translate-test.cjs с KR_VOICE_EXE на тестовой DLL и KR_LIVE_TRANSLATE_DIR=D:\Project\KRLiveTranslate — сохранение настроек, HTML5, состояния слушаю/перевод, file://, отсутствие процесса после остановки и видимость кнопки YouTube/Twitch прошли. Видимость кнопки не подтверждает озвучку сайта. Не проверены VPN, Kill Switch и установка с нуля.

### KR Translate · запуск в один клик и iframe

- 74 проверки в native/voice-links-test.cjs. Канонизация URL, очистка параметров, отрицательные проверки, домены C++.
- native/voice-test.cjs --embed. Тестовый iframe YouTube на другом origin, локальное видео, реальный запрос озвучки для UF8uR6Z6KLc. Пройдены HTTP 206, приглушение, пауза, переход на 45 с, скорость 1.5× и открытие меню в основном документе после удаления плеера.
- native/voice-test.cjs --both. Пройдены реальный запрос дорожки, одновременный запуск локального оверлея и остановка на тестовом видео.
- native/voice-test.cjs --live с тем же реальным роликом Rutube. Пройдены запуск одним нажатием, звук HTTP 206, пауза, переход и восстановление громкости. YouTube в предыдущем Preview подтверждён владельцем. Работа встроенных плееров на живых сторонних страницах не проверена.
- Дополнительно через клиент из архива сервис вернул ошибку на проверенном примере TikTok и состояние ожидания на Apple Developer. Новые маршруты не равнозначны подтверждённым площадкам.
- native/live-translate-test.cjs на итоговой DLL прошёл. После остановки не осталось процессов субтитров.
Полировка KR Translate. Прошли liquid-test.cjs (RU/EN, 15 разделов, 1280 и 425, все три поисковика, восстановление после -1, окно субтитров 375/650/1280), live-translate-test.cjs, voice-test.cjs --both и --live на Rutube. Скриншоты в work/kr-voice. Проверки на отдельных профилях. Установщик и обновление новой версии ещё не проверялись.

## 4.5.0 · KR Translate (Subtitles + 1-Click Voiceover) & UI Polish (01.01.2027)

- Инкрементальная сборка Chromium (`toolbar_view.obj`, `kr_network.obj`, `browser_resources.pak`, `resources.pak`, `chrome.dll` с локальной конфигурацией `work/kr-voice/config.json`) — PASS (1м 16с).
- Проверки KR Translate (озвучка + локальные субтитры на финальном `out/KR/chrome.exe`):
  - `node native/voice-links-test.cjs`: 74 проверки (15 privacy/route + 59 permalink, 49 доменных записей C++) — PASS.
  - `node native/voice-test.cjs --both`: YouTube + Trusted Types CSP, `audio HTTP 206`, `dual overlay mounted`, `mixed / pause / seek 45s 1.5× / stop OK` — PASS.
  - `node native/voice-test.cjs --embed`: сторонний origin + iframe YouTube, `audio HTTP 206`, отцепление при удалении iframe — PASS.
  - `KR_TEST_URL=https://rutube.ru/video/20c4bd8902fb1c12bc8427ccc87218dd/ node native/voice-test.cjs --live`: реальный плеер Rutube (`853.4 с`), `audio HTTP 206`, `mixed / pause / seek 45s 1.5× / stop OK` — PASS.
- Полный 9-шаговый предрелизный набор (`native/release-check.ps1`, 9/9 PASS):
  - `[1/9]` `node native/assemble.cjs --test`: `161` файл, воспроизводимая реконструкция, `changes required: 0` — PASS.
  - `[2/9]` `native/verify-versions.ps1`: `VERSION=4.5.0`, `Launcher=4.5.0.0`, `Setup=4.5.0.0`, `Manifest=4.5.0`, `ECDSA=PASS` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.
  - `[3/9]` `node native/smoke.cjs`: нативный старт и сохранение табло — PASS.
  - `[4/9]` `node native/liquid-test.cjs`: RU + EN, 15 разделов, 1280/425, 3 поисковика + восстановление `-1`, окно субтитров — PASS.
  - `[5/9]` `node native/notes-storage-test.cjs`: 4/4 (IDB миграция, переполнение `localStorage`, `QuotaExceededError` в IDB, многооконный merge) — PASS.
  - `[6/9]` `node native/dock-integration-test.cjs`: 5/5 (XFO:DENY + unread `17`, Умная раскладка, фулскрин видео, 5× цикл памяти `-70.8 МБ`, Media Studio + Crash Recovery) — PASS.
  - `[7/9]` `node native/split-fullscreen-test.cjs`: обе половины в FS + выход по `Esc` без перезагрузки — PASS.
  - `[8/9]` `node native/live-translate-test.cjs`: 10/10 под строгим Trusted Types CSP (`0` фоновых процессов до/после, HTML5, `file://`, YouTube, Twitch) — PASS.
  - `[9/9]` `node native/upgrade-test.cjs`: изолированное подписанное обновление `4.4.0 → 4.5.0` (`KRbrowser.exe=4.5.0.0`, `Setup.exe=4.5.0.0`, `Data` сохранён) — PASS.
- Упаковка и скриншоты: MSI audit (`291` файл, user-scope, 2 ярлыка) — PASS; визуальная проверка 5 новых/обновлённых скриншотов в `docs/screenshots/` — PASS.

## 4.5.1 · KR Translate в KR Dock и фикс Media Hunter в чатах (01.01.2027)

- Живой тест обоих фиксов на свежесобранном `chrome.exe` (4/4 PASS):
  - `[1/4]` Наведение на кнопки смайла и микрофона в нижней строке ввода чата с активным аудио (`96 КБ WAV`) в KR Dock → плавающая кнопка Media Hunter `♪ Аудио` не появляется — PASS.
  - `[2/4]` Наведение на реальную аудио-карточку `.audio_row` выше → `♪ Аудио` появляется штатно — PASS.
  - `[3/4]` Правый клик UIA по кнопке волны KR Translate в шапке KR Dock → панель «Перевод видео» открывается и умещается в ширине `420 px` (`358×257`) — PASS.
  - `[4/4]` Левый клик запускает локальные субтитры (`CC · слушаю`) в KR Dock, переход на обычной вкладке их не перехватывает, повторный клик чисто останавливает (`0` фоновых процессов `krlive`) — PASS.
- Регрессия и целостность:
  - `node native/dock-integration-test.cjs`: 5/5 PASS (счётчики `17`, Умная раскладка, fullscreen `420 → 1920×1080 → 420`, память `-102.9 МБ`, Media Studio + Crash Recovery).
  - `node native/voice-links-test.cjs`: 74/74 PASS.
  - `node native/smoke.cjs` на упакованном `release/KRbrowser-4.5.1-dev/Application/chrome.exe` — PASS.
  - `node native/assemble.cjs --test` (`161` файл, `changes required: 0`) — PASS.
  - MSI audit (`291` файл, user-scope, 2 ярлыка) и `native/verify-versions.ps1` (`VERSION=4.5.1`, `Launcher=4.5.1.0`, `Setup=4.5.1.0`, `Manifest=4.5.1`, `KRUPDATE1=true`, `KRSETUP1=true`) — PASS.

## Support & Dock Preview
На отдельных профилях прошли native/support-dock-test.cjs (RU, EN, --route и --services), native/liquid-test.cjs и native/dock-integration-test.cjs. Включая URL DonationAlerts/VK и обе ссылки Blook через перехват без оплаты, Telegram Web #123 → #456 без входа, произвольный сайт, совпадение пути и порта, похожий домен, POST, iframe, redirect, OAuth popup, download, Ctrl/средняя, target blank, три режима, скрытая панель и сохранение переключателя. Отдельный --native дошёл до DonationAlerts, сравнение URL исправлено после попадания URL подресурса, повтор не выполнен. Проверить кнопки нативного меню и отдельный VPN popup вручную. Dock fullscreen и выгрузка прошли, процессов 10 → 10, private memory +94.5 MB за 5 циклов. Отсутствие утечек не доказано. Split-test прошёл переключения до перезапуска, затем сбой Unexpected pane ratio для 30/70. Не установлено, связан ли он с изменениями. До релиза проверить повторно вместе с KR Translate, внешними приложениями, реальными входами, адаптерами и нагрузкой. Фильтрация авторизации эвристическая.

## 4.6.0 · KR Translate Local Neural Voiceover (GigaEdge TTS), KR Dock Link Routing & Voluntary Support (01.01.2027)

- Инкрементальная сборка Chromium (`toolbar_view.obj`, `browser_view.obj`, `kr_network.obj`, `chrome_content_browser_client.obj`, `profile_network_context_service.obj`, `browser_resources.pak`, `resources.pak`, `chrome.dll` с `work/kr-voice/config.json`) — PASS.
- Полный живой прогон 15/15 на финальном `out/KR/chrome.exe`:
  - `node native/voice-links-test.cjs`: 74/74 PASS.
  - `node native/smoke.cjs`: нативный запуск и сохранение табло — PASS.
  - `node native/local-voice-test.cjs`: 5/5 PASS (произвольный HTML5-сайт с Trusted Types CSP, `0` технического жаргона в UI, строгое соблюдение режима «Облако», Путь A `<track>` WebVTT + GigaEdge Vulkan F16, чистая остановка `0 krlive / 0 audiocpp` + возврат громкости, сохранение настроек после перезапуска, локальный `file://` видеофайл, защита согласия «Скачать и включить (~240 МБ)»).
  - `node native/voice-test.cjs --both`: YouTube + Trusted Types CSP, HTTP 206, одновременный локальный оверлей, пауза/перемотка 45 с 1.5×/стоп — PASS.
  - `node native/voice-test.cjs --embed`: сторонний origin + iframe YouTube, HTTP 206, отцепление при удалении iframe — PASS.
  - `node native/live-translate-test.cjs`: 10/10 PASS (`0` фоновых процессов до/после).
  - `node native/support-dock-test.cjs --native`: нативное меню KR («Поддержать» / «Группа VK»), VPN popup `#krPartner`, маршрутизация ссылок KR Dock (active/eco/unload/hidden/OAuth/redirect/forms/iframe/Ctrl/средняя/`_blank`/рестарт) — PASS.
  - `node native/support-dock-test.cjs --en --ui` и `--services`: Telegram Web `#123 → #456`, отклонение похожего домена, OAuth popup, явная загрузка, совпадение пути — PASS.
  - `node native/split-test.cjs`: все раскладки + точное сохранение пропорции `30/70` (`1190×211 / 1190×506`) после перезапуска, перестановка, замена, отсоединение — PASS.
  - `node native/split-fullscreen-test.cjs`: обе половины в FS + реальный Windows `Esc` + `0` перезагрузок — PASS.
  - `node native/dock-integration-test.cjs`: 5/5 PASS (XFO:DENY + unread `17`, Умная раскладка, полноэкранное видео, 5× цикл памяти `-53.7 МБ`, Media Studio + Crash Recovery).
  - `node native/liquid-test.cjs`: RU + EN, 15 разделов, 1280 & 425 px — PASS.
  - `node native/notes-storage-test.cjs`: 4/4 PASS.
- Упаковка, целостность и апгрейд:
  - `node native/assemble.cjs --test`: `161` файл, `changes required: 0` — PASS.
  - MSI audit (`installer/build.ps1`): `303` файла, user-scope, 2 ярлыка — PASS; визуальная проверка `work/setup-ui-4.6.0.png` — PASS.
  - `native/verify-versions.ps1`: `VERSION=4.6.0`, `Launcher=4.6.0.0`, `Setup=4.6.0.0`, `Manifest=4.6.0`, `ECDSA=PASS` (`KRUPDATE1=true`, `KRSETUP1=true`) — PASS.
  - `node native/smoke.cjs` на упакованном `release/KRbrowser-4.6.0-dev/Application/chrome.exe` — PASS.
  - `node native/upgrade-test.cjs`: изолированное подписанное обновление `4.5.1 → 4.6.0` с сохранением профиля `Data` — PASS.

## 4.6.1 · Хотфикс первого запуска и загрузки локальной озвучки KR Translate (01.01.2027)

- Живой тест загрузки с нуля на чистом embeddable Python 3.11 (`run_service.py` + `model_manager.py`): `voice_bin`, `gigaedge-tts-f16.gguf`, `en-ru-uk.tzf.gz`, `silero_vad.onnx.gz`, `opus-mt-en-ru-ct2-int8.zip` — полная загрузка, распаковка и переход в `state=listening` за `52 с` — PASS.
- `node native/local-voice-test.cjs` на свежесобранном `out/KR/chrome.exe` (чистый embeddable Python без dev `.venv`): `5/5 PASS` (`LOCAL_VOICE_E2E_ALL_PASS`).
- `node native/assemble.cjs --test` (`161` файл, `changes required: 0`), MSI audit (`294` файла), `verify-versions.ps1` (`VERSION=4.6.1`, `ECDSA=PASS`), упакованный `smoke.cjs` и `upgrade-test.cjs` (`4.6.0 → 4.6.1`) — PASS.

## 4.6.2 · Хотфикс удержания меню KR Translate во время озвучки (01.01.2027)

- `node native/local-voice-test.cjs`: `5/5 PASS` (`LOCAL_VOICE_E2E_ALL_PASS`), включая новую проверку удержания открытого меню `> 1.2 с` поверх активных `180 мс` тиков `watch` во время локальной озвучки.
- `node native/assemble.cjs --test` (`161` файл, `changes required: 0`), MSI audit (`294` файла), `verify-versions.ps1` (`VERSION=4.6.2`, `ECDSA=PASS`), упакованный `smoke.cjs` и `upgrade-test.cjs` (`4.6.1 → 4.6.2`) — PASS.

## 4.6.3 · Кнопка «Поддержка» и постоянная карточка Blook VPN (02.01.2027)

- `node native/support-dock-test.cjs --ui` (RU) и `--en --ui` (EN): поддержка, VK, обе ссылки Blook VPN, отсутствие самопроизвольных переходов, переключатель маршрутизации Dock — PASS.
- `node native/liquid-test.cjs`: RU + EN, 15 разделов, 1280 и 425 px — PASS.
- Визуальная проверка `work/kr-support/ru-start.png`, `en-start.png` (капсула `♡ Поддержка` / `♡ Support` без наложений) и `ru-vpn.png` (карточка Blook VPN) — PASS.
- `assemble.cjs --test`, MSI audit, `verify-versions.ps1` (`VERSION=4.6.3`, `ECDSA=PASS`), упакованный `smoke.cjs`, `upgrade-test.cjs` (`4.6.2 → 4.6.3`) — PASS.
