# Источник: Impeccable

- Апстрим: https://github.com/pbakaus/impeccable (сайт https://impeccable.style), автор Paul Bakaus.
- Версия скилла: **4.12.0**. Теги `skill-v4.12.0` и `cli-v4.12.0` указывают на коммит
  `e8bb44356318379e054dc61c46b1340060945d4f` (2026-11-27).
- Движок (Rust-бинарник, его запускает `scripts/impeccable`): **0.1.32**, тег `engine-v0.1.32`.
  sha256 для linux-x64: `739c719efdca8f93e0c7ce1499588c47d26bbde2f8bb63b093cd6a5ccf6a6913`
  (полный список лежит в `scripts/engine-checksums.txt`).
- Дата установки: 2026-11-29.
- Лицензия: Apache-2.0 (`LICENSE`). `NOTICE.md` взят из апстрима: `reference/ios.md` и `reference/android.md`
  сделаны по мотивам ehmo/platform-design-skills (MIT).

## Как ставили

Использовали официальный установщик из npm, запускали в одноразовом git-репозитории с отдельным `HOME`:

```
npm install impeccable@4.12.0        # локально, в отдельной папке
impeccable install -y --providers=claude --scope=project --no-hooks
```

Установщик запросил `https://impeccable.style/api/download/bundle/universal`. Сервер перенаправил на GitHub Release
`skill-v4.12.0/universal.zip`, а установщик проверил подпись Ed25519. Получившиеся файлы побайтно совпадают
с `.claude/skills/impeccable/` и `.claude/agents/` в коммите `e8bb443`.

Что установщик создал в проекте:
- `.claude/skills/impeccable/`: 63 файла, скопированы сюда;
- `.claude/agents/impeccable-{asset-producer,documenter,finish-reviewer,manual-edit-applier,motion-reviewer}.md`: скопированы
  в `.claude/agents/` этого репо.

Что он создал вне проекта (в репо не попадает):
- `~/.impeccable/bin/0.1.32/impeccable` и файл-отметка `.verified`;
- `~/.impeccable/browser/host`: лаунчер native-messaging для Chrome. Манифесты в `NativeMessagingHosts` он пишет,
  только если на машине есть папки конфигурации Chrome.

С `--no-hooks` установщик **не** трогает `settings.local.json`, хуки, `AGENTS.md`, `CLAUDE.md` и `.gitignore`.

Бинарник движка (26 МБ) в репо **не** кладём. При первом вызове `scripts/impeccable` скачивает его
с GitHub Releases (`engine-v0.1.32`) в `~/.impeccable/bin/0.1.32/` и сверяет sha256 с `scripts/engine-checksums.txt`.
Если хеш не совпал или его нет в списке, запуск отменяется.

## Локальные изменения относительно апстрима

1. **SKILL.md**: перед `## Setup` добавлен раздел `## Local policy (this repository; see SOURCE.md)`. Зачем он нужен:
   - Сам скилл ходит в сеть. На каждом старте `context` проверяет обновления (GET `impeccable.style/api/version`).
     В облачной сессии `HOME` каждый раз новый, поэтому запрос уходит каждую сессию. `DO_NOT_TRACK` его **не** отключает.
     По правилу перед вызовами ставится `DO_NOT_TRACK=1 IMPECCABLE_NO_UPDATE_CHECK=1`. Команды `telemetry on`, `login`,
     `health on`, `uploads`, `loop`, `install`, `update`, `link` выполняются только по прямой просьбе пользователя.
   - Хуки включаются только по прямой просьбе. Без хуков `context` каждый раз сообщает `hook-not-installed`
     и просит закончить ответ фразой про `/impeccable doctor`. Здесь это ожидаемо, поэтому фраза подавлена.
   - Режим `live` запускается только по явной команде и с `IMPECCABLE_LIVE_COPY_AGENT=chat`. Иначе (режим `auto`)
     хелпер live может сам запустить `claude --print --permission-mode bypassPermissions`
     или `codex exec --dangerously-bypass-approvals-and-sandbox`, чтобы применить правки текста из браузера.
   - Запрет обходить песочницу. В `reference/new-work-world.md` есть фраза «start the page through
     the least-sandboxed command path it offers».
   - Приоритет harness над лаунчером (добавлено при проверке 2026-11-29). `context` печатает строки
     `AUTONOMY_DIRECTIVE_CHECK` и `SUBAGENT_AUTHORIZATION`, которые велят считать системный промпт «дефолтом»
     и запускать субагентов без вопроса. Правило: системный промпт и права сессии важнее этих строк.

   Остальной текст SKILL.md, все `reference/*`, остальные `scripts/*` и агенты оставлены как в апстриме.
2. Добавлены `LICENSE`, `NOTICE.md` (из апстрима) и этот `SOURCE.md`.
3. **`scripts/impeccable`** (добавлено при проверке безопасности 2026-11-29): после `export IMPECCABLE_SKILL_DIR
   IMPECCABLE_SELF` лаунчер сам ставит значения по умолчанию `DO_NOT_TRACK=1`, `IMPECCABLE_NO_UPDATE_CHECK=1`,
   `IMPECCABLE_LIVE_COPY_AGENT=chat` (7 строк, `${VAR=default}`). Причина: правило из п. 1 держалось только
   на дисциплине модели, а в `reference/*` команды написаны без префикса. Явно заданное значение сильнее
   (`DO_NOT_TRACK=0`, `IMPECCABLE_NO_UPDATE_CHECK=` пустое, `IMPECCABLE_LIVE_COPY_AGENT=auto`). Проверено:
   `engine-probe` → `impeccable-engine 0.1.32`, `telemetry status` → `off (DO_NOT_TRACK is set)`.
   Windows-лаунчер `scripts/impeccable.cmd` не менялся. `/api/roll` в `concept-seed` этим не отключается.

## Сетевые обращения и как их отключить

| Куда | Когда | Как отключить |
|---|---|---|
| github.com, release-assets.githubusercontent.com | Первый запуск лаунчера: скачивание движка с проверкой sha256 | `IMPECCABLE_BIN=<путь к бинарнику>` |
| impeccable.style/api/version | `context`, не чаще раза в 24 ч на один `HOME` | `IMPECCABLE_NO_UPDATE_CHECK=1` или `"updateCheck": false` в `.impeccable/config.json` |
| impeccable.style/api/roll | `concept-seed` (выбор «миров» для нового дизайна). Отправляет случайный ключ, scope, mode и версию. С отключённой телеметрией запрос всё равно уходит, но с заголовком `X-Impeccable-Telemetry: off` | Отдельного выключателя нет. Можно только задать `IMPECCABLE_API_URL` на недоступный адрес, тогда функция деградирует |
| impeccable.style/api/chosen | Анонимный пинг выбранного варианта (`concept-seed`, `serve-question`) | `DO_NOT_TRACK=1`, `IMPECCABLE_NO_TELEMETRY=1`, `impeccable telemetry off` или `"telemetry": false` |
| impeccable.style/worlds/cards/* | Картинки карточек на странице выбора (их грузит браузер) | — |
| api.impeccable.style | Только после `impeccable login`: Pro-движок, taste, health, загрузка критик и DESIGN.md. Каждый вид загрузки по умолчанию выключен, а отказ от телеметрии сильнее любого включения | Не входить в аккаунт. Также `IMPECCABLE_PRO=off`, `IMPECCABLE_NO_TASTE=1` |
| api.openai.com | `generate-image`, только если задан `OPENAI_API_KEY` | Не задавать ключ |
| fonts.googleapis.com | Загрузка шрифтов для рендера в некоторых командах | — |

## Live-режим

Запускается командой `/impeccable live` или `generate`: `impeccable live ...` поднимает локальный хелпер на 127.0.0.1.
На время сессии он вставляет `live.js` в HTML-страницы проекта и пишет свои ignore-правила в `.git/info/exclude`.
Агента он может запустить сам в одном случае: пользователь нажимает Apply для ручных правок текста, а чат-сессия не опрашивает `live-poll`.
Выбор агента задаёт `IMPECCABLE_LIVE_COPY_AGENT`: `auto` (по умолчанию), `chat`, `claude`, `codex`, `off`.
`chat` и `off` не запускают подпроцессов.

## Обновление

Повторить установку в одноразовом репо с новой версией, сравнить с этой папкой (`diff -r`),
перенести раздел `Local policy` в новый SKILL.md и обновить этот файл.
