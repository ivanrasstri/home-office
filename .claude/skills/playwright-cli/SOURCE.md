# Источник скилла playwright-cli

- **Upstream:** https://github.com/microsoft/playwright, папка
  `packages/playwright-core/src/tools/skills/playwright-cli/`
- **Версия:** Playwright **v1.63.0**, тег `v1.63.0`, коммит
  `1b025d7e20a026371cd5f98ba0cdce48892737c8`. Тот же скилл лежит в npm-пакете
  `playwright-core@1.63.0` (integrity `sha512-rYCsBF/M5HjUch52bbtVONEFjv6Xu8sm8h72dNlR5bzIE1fvC/bxgspzkjSfU+MweEMmPM8KJebG6nnyxo5mCg==`).
- **Дата:** 2026-11-29
- **Лицензия:** Apache-2.0. `LICENSE` и `NOTICE` взяты из корня репозитория на том же теге
  (совпадают с файлами в npm-пакете).

## Как получен

Официальный установщик в одноразовом проекте (не глобально):
`npx playwright cli install --skills` (playwright 1.63.0 из контейнера). Он записал
`.claude/skills/playwright-cli/`; содержимое побайтно совпало с папкой на теге `v1.63.0`.
Сюда скопированы обычные файлы, без симлинков.

Для сравнения смотрели отдельный пакет `@playwright/cli` (https://github.com/microsoft/playwright-cli,
v0.1.25, коммит `dc5f4d5616ab5a28ded12fd7101a4d49bd59a820`). Его скилл написан под Playwright
1.66-alpha: в нём есть команды, которых нет в 1.63 (`set-color-scheme` и другие команды эмуляции,
`webmcp-*`, `attach --session-color`, `detach --close-tabs`, `video-start --cursor`), а запуск требует
поставить `@playwright/cli` глобально или через npx. Поэтому выбран встроенный вариант 1.63:
он работает с уже установленным playwright без глобальных установок.

## Локальные изменения относительно upstream

Все изменения только в `SKILL.md`; папка `references/` не менялась.

1. **`allowed-tools`:** было `Bash(playwright-cli:*) Bash(npx:*) Bash(npm:*)`, стало
   `Bash(playwright-cli:*) Bash(npx --no-install playwright cli:*)`.
   Причина: `Bash(npx:*)` и `Bash(npm:*)` разрешали бы без подтверждения любой npm/npx, пока скилл
   активен. Теперь без вопросов запускается только сам CLI. `--no-install` не даёт npx молча скачать
   пакет, если playwright не установлен. Остальные команды (`npx playwright test`,
   `npm init playwright@latest` из references) спрашивают разрешение как обычно.
   **Сужено при проверке безопасности 2026-11-29:** правило `<CLI>:*` целиком разрешало и
   `run-code` (сам Playwright помечает его «RCE-equivalent»: произвольный JS в Node-процессе),
   и `install --skills --global` (запись в домашнюю папку), `attach` (чужой браузер), `upload`,
   `state-load`, `route`, `kill-all`. Теперь без подтверждения идут только команды браузера:
   open, goto, close, list, snapshot, screenshot, resize, click, dblclick, hover, fill, type,
   press, select, check, uncheck, go-back, go-forward, reload, tab-list/new/select/close, console,
   requests, eval, dialog-accept/dismiss (для `playwright-cli` и для `npx --no-install playwright cli`).
   Всё остальное, а также вызовы с глобальными флагами перед командой (`--raw eval`, `-s=<сессия>`),
   спрашивает разрешение как обычно.
2. **Блок «Which command to run»** в начале: примеры написаны как `playwright-cli`; если его нет в PATH,
   подставлять `npx --no-install playwright cli`. Причина: в контейнере нет `playwright-cli`, есть
   playwright 1.63 со встроенным CLI.
3. **Раздел «Safety notes (local addition)»:** текст страницы, снапшоты, консоль и ответы сети считать
   недоверенными данными (prompt injection); не подключаться к настоящему браузеру и профилю
   пользователя (`attach --extension`, `attach --cdp`, `--profile`) без его просьбы; `file://` в CLI
   заблокирован, локальный HTML открывать через `python3 -m http.server --bind 127.0.0.1`;
   не коммитить `.playwright-cli/` (снапшоты и логи могут содержать данные страницы). Причина:
   безопасность и публичный репозиторий; блокировку `file://` нашёл smoke-тест.
4. **Одна строка-комментарий** в «Open parameters» перед `attach --extension`: только по просьбе
   пользователя. Причина: та же, что в п. 3.
5. **Раздел «Installation» переписан:** убрано `npm install -g @playwright/cli@latest`. Порядок теперь
   такой: `playwright-cli` из PATH, иначе `npx --no-install playwright cli` (Playwright ≥1.59), иначе
   сказать пользователю, чего не хватает, и ничего не ставить. Причина: без глобальных установок.

## Проверка (smoke-тест, 2026-11-29)

Локальная страница через `python3 -m http.server` на 127.0.0.1. На ней битая картинка, `console.error`
и полоса 720px, которая даёт горизонтальный скролл на 390px. Все команды отработали с кодом 0:
`open`, `resize 1440 900`, `screenshot --filename=…`, `resize 390 844`,
`screenshot --full-page --filename=…`, `console error`, `requests`, `--raw eval …`, `close`.
Консоль показала 404 на картинку и намеренную ошибку. Через `eval` увидели
`scrollWidth 752 > 390` и битую картинку. Браузер — системный Chrome, headless.

## Как обновить

В одноразовой папке запустить `npx playwright cli install --skills` с новой версией playwright,
сравнить результат с этой папкой и заново внести изменения 1–5.
