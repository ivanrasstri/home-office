"""scenes.json for the beer reel from words.json + plates.json.  usage: python3 -I tools/build_scenes.py BEER_DIR"""
import json, os, sys, random
from pathlib import Path
import numpy as np
from PIL import Image

B = Path(sys.argv[1])
words = json.load(open(B / 'work/words.json'))['words']
plates = json.load(open(B / 'plates/plates.json'))


def norm(s):
    return s.lower().replace('ё', 'е').strip('.,:;!?—–-«»"')


def W(word, n=1, end=False):
    k = 0
    for w in words:
        if norm(w['word']) == norm(word):
            k += 1
            if k == n:
                return w['end'] if end else w['start']
    raise KeyError(word)


def P(pid, u, v):
    """source-normalized -> plate uv"""
    m = plates[pid]['map']
    return [round(u * m[0] + m[1], 4), round(v * m[2] + m[3], 4)]


def cam(pid, t, z, u, v, ease=None, plate_uv=False):
    x, y = (u, v) if plate_uv else P(pid, u, v)
    k = {'t': t, 'z': z, 'x': x, 'y': y}
    if ease: k['ease'] = ease
    return k


def octagon(pid, src):
    """circle (plate uv centre, radius in plate-height units) of Pasteur's microscope field"""
    im = np.asarray(Image.open(B / 'img/raw' / src).convert('L').resize((600, 984)))
    ys, xs = np.where(im < 70)
    keep = (ys > 984 * 0.12)
    ys, xs = ys[keep], xs[keep]
    x0, x1, y0, y1 = np.percentile(xs, 1), np.percentile(xs, 99), np.percentile(ys, 1), np.percentile(ys, 99)
    cu, cv = (x0 + x1) / 2 / 600, (y0 + y1) / 2 / 984
    rw = (x1 - x0) / 2 / 600 * 0.80           # inner circle ~80% of octagon half-width
    sw, sh = Image.open(B / 'img/raw' / src).size
    uv = P(pid, cu, cv)
    m = plates[pid]['map']
    r_plate_u = rw * m[0]                       # radius in plate-u units
    pw, ph = plates[pid]['size']
    r_h = r_plate_u * pw / ph                   # -> plate-height units
    return uv, r_h, r_plate_u


font = (B / 'fonts/CormorantGaramond.ttf').as_uri()
font_i = (B / 'fonts/CormorantGaramond-Italic.ttf').as_uri()

scenes = []
def shot(pid, t0, t1, **kw):
    params = dict(plate=f'plates/{pid}.jpg', depth=f'plates/{pid}_d.png', font=font, font_italic=font_i)
    params.update(kw)
    scenes.append({'template': 'art', 't0': t0, 't1': t1, 'params': params})

MET = 'The Met · CC0'
L_RAQ = dict(year=-11000, era='до н. э.', place='пещера Ракефет · Израиль', idx=0)
L_SUM = dict(year=-2600, era='до н. э.', place='Шумер', idx=1)
L_EGY = dict(year=-2500, era='до н. э.', place='Египет', idx=2)
L_BAB = dict(year=-1750, era='до н. э.', place='Вавилон', idx=3)
L_ROM = dict(year=100, era='н. э.', place='Рим', idx=4)
L_MON = dict(year=1150, era='год', place='монастыри Европы', idx=5)
L_HIL = dict(year=1150, era='год', place='Хильдегарда Бингенская', idx=5)
L_BAV = dict(year=1516, era='год', place='Бавария', idx=6)
L_PIL = dict(year=1842, era='год', place='Пльзень', idx=7)
L_PAS = dict(year=1876, era='год', place='Франция', idx=8)
L_PAT = dict(year=2011, era='год', place='Патагония', idx=9)

# boundaries (a cut lands a hair before the first word of the next phrase)
b = lambda word, n=1: round(W(word, n) - 0.12, 3)
T_RAQ, T_ETO, T_SUM, T_ZAR, T_GIMN = b('Около'), b('Это'), b('В', 2), b('им'), b('а', 1)
T_EGY, T_BAB, T_ROM, T_MON, T_HIL = b('Строителям'), b('По', 2), b('Римляне'), b('В', 4), b('а', 2)
T_BAV, T_PIL, T_PAS, T_YEA, T_MIC = b('В', 5), b('В', 8), b('В', 10), b('пиво', 5), b('а', 3)
T_PAT, T_BUK, T_MON2, T_FIN = b('а', 4), b('на', 3), b('Так'), b('тринадцать')
# sanity: print boundaries
for n, v in [('raq', T_RAQ), ('eto', T_ETO), ('sum', T_SUM), ('zar', T_ZAR), ('gimn', T_GIMN), ('egy', T_EGY), ('bab', T_BAB), ('rom', T_ROM),
             ('mon', T_MON), ('hil', T_HIL), ('bav', T_BAV), ('pil', T_PIL), ('pas', T_PAS), ('yea', T_YEA), ('mic', T_MIC), ('pat', T_PAT),
             ('buk', T_BUK), ('mon2', T_MON2), ('fin', T_FIN)]:
    print(f'{n:5s} {v:6.2f}')

# 1 hook — Flegel: glass of beer, then the bread
d = T_RAQ
shot('flegel', 0, T_RAQ, cam=[cam('flegel', 0, 1.8, 0.465, 0.32), cam('flegel', 1.2, 1.65, 0.47, 0.34), cam('flegel', d, 1.08, 0.6, 0.5)],
     orbit=[0.007, 0.003], grade=dict(warm=0.4, sat=1.0, exp=1.3, con=1.12), fx=dict(bubbles=0.35, rays=0.55, dust=0.6), scrim=0.15,
     trans=dict(type='cut'), light=[0.15, -0.05])
# 2 Raqefet — stone bowl in firelight
d = T_ETO - T_RAQ
bowl_c = P('bowl', 0.5, 0.52)
shot('bowl', T_RAQ, T_ETO, cam=[cam('bowl', 0, 1.02, *bowl_c, plate_uv=True), cam('bowl', d, 1.32, bowl_c[0], bowl_c[1] - 0.01, plate_uv=True)],
     orbit=[0.012, 0.006], focus=0.55, bg=0.9, spot=[0.5, 0.56, 0.95, 0.55], grade=dict(warm=0.7, sat=0.8, exp=0.6, con=1.1),
     fx=dict(fire=1.0, embers=0.9, dust=0.25, rays=0.12), label=L_RAQ, light=[0.25, 1.0],
     museum=dict(title='Каменная чаша. Неолит, ок. 7000 до н. э.', meta=MET))
# 3 bowl macro — "the oldest traces"
d = T_SUM - T_ETO
shot('bowl', T_ETO, T_SUM, cam=[cam('bowl', 0, 2.5, 0.40, 0.40), cam('bowl', d, 2.9, 0.47, 0.43)],
     orbit=[0.008, 0.004], focus=0.6, bg=0.9, grade=dict(warm=0.7, sat=0.8, exp=0.62, con=1.12), spot=[0.5, 0.55, 1.1, 0.4],
     fx=dict(fire=1.0, embers=1.0, dust=0.2, rays=0.1), label=L_RAQ, trans=dict(type='flash', dur=0.35), light=[0.25, 1.0],
     museum=dict(title='Каменная чаша. Неолит, ок. 7000 до н. э.', meta=MET))
# 4 Sumer — banquet seal: drinking through straws (roll across the impression)
d = T_ZAR - T_SUM
shot('seal', T_SUM, T_ZAR, cam=[cam('seal', 0, 1.45, 0.2, 0.33, plate_uv=True), cam('seal', d, 1.5, 0.62, 0.36, plate_uv=True)],
     orbit=[0.006, 0.003], focus=0.5, grade=dict(warm=0.85, sat=0.6, exp=1.12, con=1.15), fx=dict(dust=0.7, rays=0.45),
     label=L_SUM, museum=dict(title='Печать: пир, пьют через трубочки. Шумер, 2600–2350 до н. э.', meta=MET))
# 5 ration tablet — paid in beer
d = T_GIMN - T_ZAR
tc = P('tablet', 0.52, 0.5)
shot('tablet', T_ZAR, T_GIMN, cam=[cam('tablet', 0, 1.3, *tc, plate_uv=True), cam('tablet', d, 1.42, tc[0], tc[1], plate_uv=True)],
     orbit=[0.01, 0.005], focus=0.6, bg=0.9, spot=[0.5, 0.52, 0.9, 0.5], grade=dict(warm=0.8, sat=0.8, con=1.12), fx=dict(dust=0.5, rays=0.35),
     label=L_SUM, trans=dict(type='flash', dur=0.32), museum=dict(title='Табличка: пайки пива и хлеба для гонцов. Ур, ок. 2028 до н. э.', meta=MET))
# 6 proto-cuneiform — the hymn is a recipe
d = T_EGY - T_GIMN
pc = P('proto', 0.5, 0.5)
shot('proto', T_GIMN, T_EGY, cam=[cam('proto', 0, 1.12, *pc, plate_uv=True), cam('proto', d, 1.5, pc[0] + 0.03, pc[1], plate_uv=True)],
     orbit=[0.012, 0.005], focus=0.6, bg=0.9, spot=[0.5, 0.52, 0.95, 0.5], grade=dict(warm=0.8, sat=0.85, con=1.12), fx=dict(dust=0.5, rays=0.4),
     label=L_SUM, trans=dict(type='ink', dur=0.6), museum=dict(title='Табличка: учёт ячменя и полбы. Шумер, ок. 3000 до н. э.', meta=MET))
# 7 Egypt — Meketre bakers and brewers
d = T_BAB - T_EGY
shot('meketre', T_EGY, T_BAB, cam=[cam('meketre', 0, 1.55, 0.36, 0.55), cam('meketre', d, 1.75, 0.55, 0.55)],
     orbit=[0.016, 0.006], focus=0.55, bg=0.85, spot=[0.5, 0.55, 1.0, 0.45], grade=dict(warm=0.7, sat=0.9, con=1.1), fx=dict(dust=0.6, rays=0.5),
     label=L_EGY, museum=dict(title='Пекари и пивовары. Модель из гробницы Мекетре, ок. 1980 до н. э.', meta=MET))
# 8 Babylon — Hammurabi stele, then the water
d = T_ROM - T_BAB
ripple_at = round(W('бросали') - T_BAB, 3)
shot('hammurabi', T_BAB, T_ROM, cam=[cam('hammurabi', 0, 1.06, 0.5, 0.45), cam('hammurabi', ripple_at, 1.22, 0.5, 0.42), cam('hammurabi', d, 1.3, 0.5, 0.45)],
     orbit=[0.01, 0.005], focus=0.55, bg=0.8, spot=[0.5, 0.48, 1.0, 0.45], grade=dict(warm=0.6, sat=0.7, exp=1.15, con=1.15),
     fx=dict(ripple=1.0, ripple_at=ripple_at, bubbles=0.0, bubbles_at=ripple_at, bubbles_more=0.9, dust=0.3, rays=0.3),
     label=L_BAB, museum=dict(title='Стела законов Хаммурапи, ок. 1750 до н. э. Лувр', meta='фото 1918 · public domain'))
# 9 Rome — soldier and barbarian
d = T_MON - T_ROM
shot('bronze', T_ROM, T_MON, cam=[cam('bronze', 0, 1.18, 0.52, 0.48), cam('bronze', d, 1.38, 0.55, 0.5)],
     orbit=[0.02, 0.006], focus=0.55, bg=0.9, spot=[0.5, 0.55, 0.95, 0.5], grade=dict(warm=0.55, sat=0.75, exp=1.05, con=1.15), fx=dict(dust=0.5, rays=0.5),
     label=L_ROM, museum=dict(title='Римский солдат и варвар. Бронза, ок. 200 н. э.', meta=MET))
# 10 monks — Winter Breviary
d = T_HIL - T_MON
shot('breviary', T_MON, T_HIL, cam=[cam('breviary', 0, 1.9, 0.30, 0.15), cam('breviary', d, 1.45, 0.38, 0.32)],
     orbit=[0.006, 0.003], focus=0.5, grade=dict(warm=0.7, sat=0.9, exp=1.0, con=1.1), fx=dict(dust=0.8, rays=0.6), light=[0.1, -0.1],
     label=L_MON, museum=dict(title='Зимний бревиарий. Констанц, 1476–1478', meta=MET))
# 11 Hildegard — hops keep it from spoiling
d = T_BAV - T_HIL
shot('hildegard', T_HIL, T_BAV, cam=[cam('hildegard', 0, 1.08, 0.5, 0.5), cam('hildegard', d, 1.55, 0.40, 0.45)],
     orbit=[0.006, 0.003], focus=0.5, grade=dict(warm=0.45, sat=0.95, exp=0.85, con=1.08), scrim=0.9,
     fx=dict(dust=0.5, rays=0.5, hop=1.0, hop_at=round(W('горечь') - T_HIL, 3)), trans=dict(type='ink', dur=0.6),
     label=L_HIL, museum=dict(title='Хильдегарда записывает видение. Миниатюра «Scivias», XII в.', meta='public domain'))
# 12 1516 — Amman's brewer + the list
d = T_PIL - T_BAV
dz = round(W('Дрожжей') - T_BAV, 3)
rel = lambda w, n=1: round(W(w, n) - T_BAV, 3)
shot('amman', T_BAV, T_PIL, cam=[cam('amman', 0, 1.42, 0.5, 0.48), cam('amman', dz, 1.55, 0.5, 0.45), cam('amman', d, 2.15, 0.56, 0.40)],
     orbit=[0.005, 0.003], focus=0.5, grade=dict(warm=0.85, sat=0.7, exp=0.78, con=1.18), fx=dict(dust=0.6, rays=0.35), scrim=1.0,
     label=L_BAV, list=dict(items=[dict(text='вода', at=rel('воду', 2)), dict(text='ячмень', at=rel('ячмень')), dict(text='хмель', at=rel('хмель')),
                                   dict(text='дрожжи', at=dz, strike_at=rel('нет'))]),
     museum=dict(title='Йост Амман. «Пивовар», гравюра, 1568', meta='факсимиле 1884 · public domain'))
# 13 1842 — the glass fills with golden lager
d = T_PAS - T_PIL
gc = P('beaker', 0.5, 0.47)
fill = dict(top=[*[P('beaker', 0.085, 0.128)[0], P('beaker', 0.915, 0.128)[0]], P('beaker', 0.5, 0.128)[1]],
            bot=[*[P('beaker', 0.15, 0.79)[0], P('beaker', 0.85, 0.79)[0]], P('beaker', 0.5, 0.79)[1]],
            from_at=round(W('сварили') - T_PIL, 3), to_at=round(W('лагер', end=True) - T_PIL + 0.3, 3), foam=0.03)
shot('beaker', T_PIL, T_PAS, cam=[cam('beaker', 0, 1.1, *gc, plate_uv=True), cam('beaker', d, 1.25, gc[0], gc[1] - 0.01, plate_uv=True)],
     orbit=[0.008, 0.004], focus=0.55, bg=0.85, spot=[0.5, 0.5, 1.0, 0.5], grade=dict(warm=0.5, sat=0.9, exp=1.05, con=1.15),
     fx=dict(dust=0.4, rays=0.6, fill=fill), label=L_PIL, museum=dict(title='Стакан с видами Мариенбада. Богемия, ок. 1840', meta=MET))
# 14 1876 — Pasteur medal
d = T_YEA - T_PAS
mc = P('medal', 0.5, 0.5)
shot('medal', T_PAS, T_YEA, cam=[cam('medal', 0, 1.12, *mc, plate_uv=True), cam('medal', d, 1.3, mc[0] + 0.02, mc[1], plate_uv=True)],
     orbit=[0.014, 0.006], focus=0.55, bg=0.9, spot=[0.5, 0.5, 0.95, 0.5], grade=dict(warm=0.6, sat=0.9, exp=1.05, con=1.15), fx=dict(dust=0.5, rays=0.5),
     label=L_PAS, museum=dict(title='Луи Пастер. Медаль Ж. Ренжеля д’Ильзака, 1884', meta='Art Institute of Chicago · CC0'))
# 15 living yeast
d = T_MIC - T_YEA
yc, yr, yru = octagon('yeast', 'pasteur_n170.jpg')
zy = round(min(3.2, 1 / (2 * yru * 1.12)), 3)
shot('yeast', T_YEA, T_MIC, cam=[cam('yeast', 0, zy * 0.86, *yc, plate_uv=True), cam('yeast', d, zy, yc[0], yc[1], plate_uv=True)],
     orbit=[0.004, 0.002], focus=0.5, grade=dict(warm=0.55, sat=0.9, exp=1.05, con=1.25), fx=dict(dust=0.2, rays=0.2, cells=[yc[0], yc[1], yr, 1.0]),
     label=L_PAS, trans=dict(type='ink', dur=0.55),
     museum=dict(title='Л. Пастер, «Этюды о пиве», 1876. Табл. VII: дрожжи', meta='Wellcome Collection · public domain'))
# 16 microbes — the beer spoils
d = T_PAT - T_MIC
mcx, mr, mru = octagon('microbes', 'pasteur_n20.jpg')
zm = round(min(3.2, 1 / (2 * mru * 1.12)), 3)
shot('microbes', T_MIC, T_PAT, cam=[cam('microbes', 0, zm * 0.9, *mcx, plate_uv=True), cam('microbes', d, zm * 1.06, mcx[0], mcx[1], plate_uv=True)],
     orbit=[0.004, 0.002], focus=0.5, grade=dict(warm=0.4, sat=0.9, exp=1.0, con=1.3), fx=dict(dust=0.1, rays=0.1, cells=[mcx[0], mcx[1], mr, 1.4], sick=0.85),
     label=L_PAS, trans=dict(type='flash', dur=0.3),
     museum=dict(title='Там же: «Главные ферменты болезней сусла и пива»', meta='Wellcome Collection · public domain'))
# 17 Patagonia — Cyttaria, wild ancestor of lager yeast
d = T_BUK - T_PAT
cc = P('cytmacro', 0.5, 0.48)
shot('cytmacro', T_PAT, T_BUK, cam=[cam('cytmacro', 0, 1.2, *cc, plate_uv=True), cam('cytmacro', d, 1.6, cc[0], cc[1], plate_uv=True)],
     orbit=[0.014, 0.006], focus=0.6, bg=0.5, spot=[0.5, 0.5, 1.0, 0.4], grade=dict(warm=0.35, sat=1.0, exp=1.05, con=1.1), fx=dict(dust=0.5, rays=0.4),
     label=L_PAT, museum=dict(title='Cyttaria — грибы на нотофагусе. Огненная Земля', meta='фото: Helen Bovill · iNaturalist · CC BY'))
d = T_MON2 - T_BUK
shot('cytbranch', T_BUK, T_MON2, cam=[cam('cytbranch', 0, 1.15, 0.47, 0.42), cam('cytbranch', d, 1.32, 0.47, 0.44)],
     orbit=[0.014, 0.006], focus=0.6, bg=0.3, grade=dict(warm=0.35, sat=1.0, exp=1.05, con=1.1), fx=dict(dust=0.5, rays=0.5),
     label=L_PAT, trans=dict(type='flash', dur=0.3),
     museum=dict(title='Галлы Cyttaria на буке-нотофагусе. Патагония', meta='фото: María Regina Silva · iNaturalist · CC BY'))
# 18 montage — 13 000 years in a blink
seq = ['bowl', 'seal', 'meketre', 'hammurabi', 'bronze', 'hildegard', 'amman', 'beaker', 'yeast', 'cytmacro']
n = len(seq); dt = (T_FIN - T_MON2) / n
rnd = random.Random(5)
for i, pid in enumerate(seq):
    t0 = T_MON2 + i * dt; t1 = T_MON2 + (i + 1) * dt
    c0 = {'bowl': bowl_c, 'seal': [0.4, 0.34], 'meketre': P('meketre', 0.45, 0.55), 'hammurabi': [0.5, 0.42], 'bronze': [0.52, 0.48],
          'hildegard': [0.42, 0.45], 'amman': [0.5, 0.36], 'beaker': gc, 'yeast': yc, 'cytmacro': cc}[pid]
    z = {'yeast': zy, 'seal': 1.5}.get(pid, 1.35)
    shot(pid, t0, t1, cam=[cam(pid, 0, z, *c0, plate_uv=True), cam(pid, dt, z * 1.08, *c0, plate_uv=True)],
         orbit=[0.01, 0.004], bg=0.85, grade=dict(warm=0.75, sat=0.85, exp=1.1, con=1.12), fx=dict(dust=0.4, rays=0.4, bubbles=0.4),
         trans=dict(type='flash', dur=0.12) if i == 0 else dict(type='cut'), label=None)
# 19 final — back to the glass
shot('flegel', T_FIN, None, cam=[cam('flegel', 0, 2.15, 0.465, 0.31), cam('flegel', 'end', 1.9, 0.47, 0.33)],
     orbit=[0.008, 0.004], grade=dict(warm=0.45, sat=1.0, exp=0.95, con=1.1), fx=dict(bubbles=0.9, rays=0.8, dust=0.7), scrim=0,
     trans=dict(type='flash', dur=0.3), title=dict(big=13000, small='лет опытов', at=round(W('тринадцать') - T_FIN, 3)))

out_scenes = []
for s in scenes:
    o = {'template': 'art', 'duration': 'end' if s['t1'] is None else round(s['t1'] - s['t0'], 4), 'transition': {'type': 'cut'}, 'cursor': False,
         'params': s['params']}
    out_scenes.append(o)

spec = {
    'fps': 30, 'size': [1080, 1920], 'audio': 'work/mix.wav',
    'background': {'type': 'plain'},
    'captions': {'words_file': 'work/words_cap.json', 'max_words': 2, 'max_chars': 16, 'lead': 0.0, 'chunker': 'smart',
                 'highlight': ['Ракефет', 'трубочки', 'зарплату', 'рецепт', 'хлеб', 'воду', 'варваров', 'хмеля', 'Дрожжей', 'золотистый', 'микробов',
                               'Патагонии', 'опытов', '1516-м', '1842-м', '1876-м', '2011-м', '13 000'],
                 'style': 'shadow', 'y': 1452, 'font_size': 84, 'karaoke': True, 'pop_from': 0.92},
    'transition': {'type': 'cut', 'duration': 0},
    'sfx': False,
    'extra_templates': ['templates/tpl_art.js'],
    'scenes': out_scenes,
}
json.dump(spec, open(B / 'scenes.json', 'w'), ensure_ascii=False, indent=1)
print('scenes', len(out_scenes), 'last start', round(scenes[-1]['t0'], 2))

# captions: numbers as digits
ws = [dict(w) for w in words]
def merge(seq_words, text):
    global ws
    i = 0
    while i <= len(ws) - len(seq_words):
        if [norm(x['word']) for x in ws[i:i + len(seq_words)]] == seq_words:
            m = dict(ws[i]); m['word'] = text; m['display'] = text; m['end'] = ws[i + len(seq_words) - 1]['end']
            ws = ws[:i] + [m] + ws[i + len(seq_words):]
        i += 1
merge(['тысяча', 'пятьсот', 'шестнадцатом'], '1516-м')
merge(['тысяча', 'восемьсот', 'сорок', 'втором'], '1842-м')
merge(['тысяча', 'восемьсот', 'семьдесят', 'шестом'], '1876-м')
merge(['две', 'тысячи', 'одиннадцатом'], '2011-м')
merge(['тринадцати', 'тысяч'], '13 000')
merge(['тринадцать', 'тысяч'], '13 000')
ws = ws[:-3] if [w['word'] for w in ws[-3:]] == ['13 000', 'лет', 'опытов'] else ws   # the final title says it
json.dump({'words': ws}, open(B / 'work/words_cap.json', 'w'), ensure_ascii=False, indent=1)
print('caption words', len(ws))
