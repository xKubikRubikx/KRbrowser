# KRbrowser · Kubik Rubik
Твой интернет. Твои правила.

Проект в разработке. Для повседневного использования пока не готов.

- START_KRBROWSER.bat запускает тестовую нативную сборку release/KRbrowser-0.2-dev3/KRbrowser.exe. Профиль в Data рядом с лаунчером. Запускайте через KRbrowser.exe, так как лаунчер настраивает доступ AppContainer к Application. Песочница включена. Архив версии в release, см. README.txt внутри. Только для тестов без настоящих учётных и платёжных данных.
- START_LAB.bat запускает экспериментальный стенд ungoogled в app с профилем app/Data. На первом старте дождитесь табло. Меню расширений → KRbrowser открывает панель. В контекстном меню страницы есть добавление сайта. Настройки табло открываются шестерёнкой. Наведите на плитку для редактирования.
- Целевое приложение собирается отдельно в native/src/out/KR. Не устанавливайте эту сборку в систему до замены оставшихся регистрационных идентификаторов Chromium и проверки.
- Не чистите work целиком. Здесь установлена Visual Studio Build Tools 2026, удаляется только через Visual Studio Installer.
- Полный запрос в SPEC.md, фактический статус в PROGRESS.md, критерии в TESTS.md.

## Сборка
Из корня выполнить npm ci --ignore-scripts --cache work/npm, node icons.cjs. Для стенда при отсутствии app/core выполнить core.ps1. Для теста подготовить work/sample.mp4 командой из TESTS.md.
Исходники уже находятся в native/src. Для новой копии клонировать depot_tools в native/depot_tools, в native выполнить gclient config https://chromium.googlesource.com/chromium/src.git и git clone --depth 1 --branch 159.0.8154.107 -c core.autocrlf=false -c core.longpaths=true https://chromium.googlesource.com/chromium/src.git src. Указать текущую папку depot_tools в PATH. Требуются NTFS, SDK и средства из DEPENDENCIES.md.
Запуск native/build.cmd из PowerShell. Параметр synced пропускает синхронизацию только после успешного sync.ps1. Журнал синхронизации work/sync.log. При обновлении выбрать проверенный стабильный тег, сменить контрольный commit в sync.ps1, перенести matte.patch и brand.cjs в чистое дерево и прогнать тесты до смены ядра. Никогда не запускать два sync одновременно.
В собственной WebUI новой вкладки шестерёнка → «Создать копию» позволяет выбрать сайты и оформление. Для восстановления выбрать .krboard и ввести пароль. Запись заменяет выбранные части после подтверждения. Сохраните пароль отдельно. Это не копия паролей, cookies или всего профиля.


Для повторной сборки между запусками Siso выполнить pwsh -NoProfile -File native/refresh.ps1, затем node replay-test.cjs и pwsh -NoProfile -File native/compile.ps1. Список файлов и исходная ревизия в native/files.json. Генератор native/assemble.cjs берёт исходные файлы из Git, применяет изменения во временной папке и сверяет контрольные суммы перед записью в native/src. При расхождении ручных правок остановится. Для синтаксической проверки во время сборки использовать node native/assemble.cjs --stage, затем node native/filters/check.cjs syntax имя_файла_без_cc.

Проверка текущего движка после сборки — pwsh -NoProfile -File native/regression.ps1. Архив и профиль каждой версии независимы. Предыдущий профиль 0.1-dev остаётся на месте. Для запуска со старыми данными используйте лаунчер соответствующей версии.
