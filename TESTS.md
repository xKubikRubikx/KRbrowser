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
