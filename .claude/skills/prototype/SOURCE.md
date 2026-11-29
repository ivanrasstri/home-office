# Источник

- Upstream: https://github.com/emilkowalski/skills (автор — Emil Kowalski)
- Закреплённый коммит: `3fea8f7b56ded89a8bd61c0b3942e6a2844e64ad` (2026-11-29, «Recommend Base UI's Drawer for drawers and bottom sheets (#55)»)
- Дата добавления в репозиторий: 2026-11-29
- Лицензия: MIT (текст — в файле `LICENSE` рядом, скопирован из корня upstream без изменений)

Этот файл одинаковый во всех 20 папках набора: animate, animate-expo, animation-performance,
animation-vocabulary, apple-design, ask-emil, ask-sonner, break-ui, choreograph, emil-design-eng,
find-animation-opportunities, gestures, improve-animations, learn-taste, mobile-native,
pick-ui-library, prototype, remove-animations, review-animations, write-swift.

## Локальные изменения относительно upstream

1. Папка навыка скопирована из `skills/<имя>/` upstream как есть, байт в байт: SKILL.md и
   вспомогательные .md без правок, фронтматтер (включая `disable-model-invocation: true`) сохранён.
2. Добавлен `LICENSE` — копия корневого LICENSE upstream (MIT требует сохранять уведомление в копиях).
3. Добавлен этот `SOURCE.md` — происхождение и список изменений.
4. Не скопированы корневые файлы upstream, не входящие в навыки: `README.md`, `ui-cheatsheet.md`,
   `performance-cheatsheet.md`, `.gitattributes`, `.gitignore`, пустой `.pl` (навыки на них не ссылаются).
5. Невидимые символы НЕ удалялись: U+200B в `improve-animations/PLAN-TEMPLATE.md` (перед ``` внутри
   вложенного блока — не даёт внутренним code fence закрыть внешний) и U+200D в
   `break-ui/CATALOG.md` (часть ZWJ-эмодзи в тестовых данных) — оба функциональные.

Скриптов, хуков и исполняемых файлов в наборе нет — только Markdown.
