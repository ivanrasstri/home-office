# «История пива» — рилс из музейных вещей (≈62 с, 1080×1920)

Ролик собран из настоящих артефактов и гравюр открытого доступа. Каждый кадр — музейный снимок, который
оживлён в WebGL: параллакс по карте глубины, тёплая цветокоррекция, «витринный» свет по маске глубины,
лучи, пыль, угли, пузырьки. Переходы между эпохами — «налив пива»: снизу поднимается уровень с пеной.
Сюжетные эффекты: огонь в пещере Ракефет, круги по воде на «бросали в воду», золотистый лагер наливается
в богемский стакан 1840-х, дрожжи Пастера шевелятся под микроскопом, на «микробах» кадр зеленеет.
Счётчик лет крутится от 11 000 до н. э. до 2011 года, финал — «13 000 лет опытов».

## Состав

- `script.txt` — текст озвучки (153 слова), `lexicon_beer.json` — ударения (Хильдега́рда, Пльзэне).
- `tools/compose.py` — кадры: кроп/достройка полей до 9:16 и карта глубины (Depth Anything ViT-S, ONNX, CPU).
- `tools/build_scenes.py` — `scenes.json` из таймингов слов: камера, эффекты, подписи, музейные этикетки.
- `tools/music.py` — подложка (пэд, арфа), звук переходов, огонь, всплеск, налив, щелчки монтажа, звон бокала;
  приглушение под голос.
- `tools/met.py`, `tools/met_prev.py` — поиск и превью в Met Open Access.
- `templates/tpl_art.js` — шаблон сцены для `reel/render` (один общий WebGL2-холст на все сцены).

## Пересборка

Картинки, модель, шрифт и звук в git не лежат: их скачивает и собирает пайплайн. Рабочая папка `B` — любая.

```bash
python3 ../tts/say.py --text-file script.txt --out $B/work/voice.wav --words $B/work/words.json --voice denis --rate +10% --lead 0.3 --lexicon lexicon_beer.json
python3 -I tools/compose.py $B          # нужен $B/img/raw/* (список ниже) и $B/models/da_vits.onnx
python3 -I tools/build_scenes.py $B     # нужен $B/fonts/CormorantGaramond*.ttf
python3 -I tools/music.py $B
node ../render/render.mjs $B/scenes.json -o $B/out/beer.mp4 --sheet $B/out/sheet.png
python3 ../demo/tools/finalize.py $B/out/beer.mp4 $B/out/beer_final.mp4 --lufs -14
```

Модель глубины: `https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v1.0.0/depth_anything_vits14.onnx`.
Шрифт: Cormorant Garamond (OFL) из `google/fonts`. Рендер: ~2,9 к/с на 4 ядрах (SwiftShader), ролик — около 11 минут.

## Версия «пиратская кассета» (VHS-перевод)

Тот же ролик в стиле видеокассеты 90-х с одноголосым закадровым переводом. Это стилизация жанра, а не копия
чьего-то голоса: «переводчик» — синтетический голос Piper (dmitri), сделанный гнусавым эквалайзером и компрессией.
Под ним тихо идёт английский «оригинал» (Piper en_US-ryan-high), он начинается на полсекунды раньше перевода.

- `phrases.json` — 15 фраз: английский «оригинал» и русский перевод с шутками («Приоритеты!», «Профсоюз одобряет»,
  «Совпадение? Не думаю», «Женщина. Спасла. Пиво.»). Финальная плашка: «Перевод — студия „Пенная“».
- `tools/voice_vhs.py` — озвучка по фразам, общий таймлайн → `work/ru.wav`, `work/en.wav`, тайминги слов.
- `tools/build_vhs.py` — `scenes_vhs.json`: глаза-гуглики на артефактах (зрачки болтаются от движения камеры),
  штампы, наклейки, «+100 к уважению», табличка «ВЫХОД», панч-зумы, тряска, драматический зум, вип-пэны,
  перемотка «◀◀ REW» через все эпохи, синий экран «STOP» с титрами. Плюс `work/events.json` — звуковые метки.
- `tools/mix_vhs.py` — гнусавый перевод, английский на −13,5 дБ с реверберацией и «плавающей» плёнкой, музыка
  задом наперёд на перемотке, шипение и фон 50 Гц, звуки: боинг, штамп, вжух, скретч, «дун-дун-дун», бульканье.
- `templates/tpl_art.js` — те же сцены плюс VHS-постобработка в шейдере (дрожание строк, полоса трекинга,
  размытые цвета, молочные чёрные, сканлайны, полоса переключения головок внизу), переход `glitch`, параметры
  `vhs`, `glitch`, `rew`, `blue`, `drama`, `flashes`, `punch`, `shake`, `eyes`, `gags`, `osd`, `mark`, `card`.
  Без `vhs` шаблон рисует музейную версию как раньше.

```bash
python3 -I tools/voice_vhs.py $B            # голоса Piper: dmitri (ru) и work/piper_en/en_US-ryan-high.onnx
python3 -I tools/build_vhs.py $B
python3 -I tools/mix_vhs.py $B
node ../render/render.mjs $B/scenes_vhs.json -o $B/out/beer_vhs.mp4
python3 ../demo/tools/finalize.py $B/out/beer_vhs.mp4 $B/out/beer_vhs_final.mp4 --lufs -14
```

## Источники изображений

| Кадр | Вещь | Откуда, лицензия |
|---|---|---|
| хук, финал | Георг Флегель, «Натюрморт», ок. 1625–30 | The Met, CC0 (436305) |
| Ракефет | Каменная чаша, неолит, VIII тыс. до н. э. | The Met, CC0 (327124) |
| Шумер | Печать: пир, пьют через трубочки, 2600–2350 до н. э. | The Met, CC0 (324572) |
| зарплата | Табличка: пайки пива и хлеба гонцам, ок. 2028 до н. э. | The Met, CC0 (327069) |
| гимн | Табличка: учёт ячменя и полбы, 3100–2900 до н. э. | The Met, CC0 (327384) |
| Египет | Пекари и пивовары, модель Мекетре, ок. 1980 до н. э. | The Met, CC0 (685331) |
| Хаммурапи | Верх стелы, фото из Milkau 1918 | Wikimedia Commons, public domain |
| Рим | Бронзовый рельеф: солдат и варвар, ок. 200 н. э. | The Met, CC0 (248494) |
| монахи | Зимний бревиарий, Констанц, 1476–78 | The Met, CC0 (910582) |
| Хильдегарда | Миниатюра «Scivias» | Wikimedia Commons, public domain |
| 1516 | Йост Амман, «Пивовар», 1568 (факсимиле 1884) | Wellcome Collection / Internet Archive `b24852429`, public domain |
| 1842 | Стакан с видами Мариенбада, Богемия, ок. 1840 | The Met, CC0 (196034) |
| 1876 | Ж. Ренжель д’Ильзак, медаль «Луи Пастер», 1884 | Art Institute of Chicago, CC0 (261685) |
| дрожжи, микробы | Л. Пастер, «Études sur la bière», 1876, табл. VII и «Principaux ferments» | Wellcome / Internet Archive `b21357407`, public domain |
| Патагония | Cyttaria на нотофагусе | iNaturalist: Helen Bovill (CC BY), María Regina Silva (CC BY) — авторы указаны в кадре |

## Факты

- 13 000 лет, пещера Ракефет: [Smithsonian](https://www.smithsonianmag.com/smart-news/traces-13000-year-old-beer-found-israel-180970282/), [Stanford](https://news.stanford.edu/stories/2018/09/crafting-beer-lead-cereal-cultivation).
- Законы Хаммурапи, §108 (трактирщица): [Avalon / Yale](https://avalon.law.yale.edu/ancient/hamcode.asp).
- Хмель и Хильдегарда: [The Met](https://www.metmuseum.org/perspectives/medieval-garden-enclosed-he-hop-she-hop), [Zythophile](https://zythophile.co.uk/2009/11/20/a-short-history-of-hops).
- S. eubayanus в Патагонии, 2011: [Science News](https://www.sciencenews.org/?p=7867), [Wikipedia](https://en.wikipedia.org/wiki/Saccharomyces_eubayanus).
