"""scenes.json for the VHS-translation cut of the beer reel (googly eyes, stamps, punch zooms, tape glitches).
Needs work/words.json + work/phrases_t.json from voice_vhs.py.   usage: python3 -I tools/build_vhs.py BEER_DIR
-> scenes.json, work/words_cap.json, work/events.json (sound cues for mix_vhs.py)"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent.parent
def here(name, B):          # project file: next to the tools/ folder if present, else in the work dir
    return HERE / name if (HERE / name).exists() else B / name
B = Path(sys.argv[1])
words = json.load(open(B / 'work/words.json'))['words']
PT = {p['id']: p for p in json.load(open(B / 'work/phrases_t.json')) if 'ru0' in p}
TOTAL = [p for p in json.load(open(B / 'work/phrases_t.json')) if p['id'] == 'end'][0]['total']
plates = json.load(open(B / 'plates/plates.json'))


def norm(s):
    return s.lower().replace('ё', 'е').strip('.,:;!?—–-«»"')


def w(pid, word, n=1, end=False):
    k = 0
    for x in words:
        if x['pid'] == pid and norm(x['word']) == norm(word):
            k += 1
            if k == n:
                return x['end'] if end else x['start']
    raise KeyError((pid, word, n))


def P(pid, u, v):
    m = plates[pid]['map']
    return [round(u * m[0] + m[1], 4), round(v * m[2] + m[3], 4)]


def octagon(pid, src):
    im = np.asarray(Image.open(B / 'img/raw' / src).convert('L').resize((600, 984)))
    ys, xs = np.where(im < 70)
    keep = ys > 984 * 0.12
    ys, xs = ys[keep], xs[keep]
    x0, x1, y0, y1 = np.percentile(xs, 1), np.percentile(xs, 99), np.percentile(ys, 1), np.percentile(ys, 99)
    uv = P(pid, (x0 + x1) / 2 / 600, (y0 + y1) / 2 / 984)
    m = plates[pid]['map']
    ru = (x1 - x0) / 2 / 600 * 0.80 * m[0]
    pw, ph = plates[pid]['size']
    return uv, ru * pw / ph, ru


# scene boundaries: a hair before each Russian line (the English 'original' already runs under the previous shot)
BD = {k: round(v['ru0'] - 0.12, 3) for k, v in PT.items()}
BD['hook'] = 0.0

font = (B / 'fonts/CormorantGaramond.ttf').as_uri()
font_i = (B / 'fonts/CormorantGaramond-Italic.ttf').as_uri()
scenes, EV = [], []          # EV: sound cues (absolute seconds)


def ev(kind, t, **kw):
    EV.append(dict(kind=kind, t=round(t, 3), **kw))


def shot(pid, t0, t1, **kw):
    """t0/t1 absolute; any key ending in _at / 'at' / 't' inside kw is given in ABSOLUTE seconds and converted here."""
    def loc(o):
        if isinstance(o, dict):
            return {k: (round(v - t0, 3) if (k in ('at', 't', 'out', 'from_at', 'to_at') or k.endswith('_at')) and isinstance(v, (int, float)) else loc(v))
                    for k, v in o.items()}
        if isinstance(o, list):
            if o and all(isinstance(x, list) and len(x) >= 3 and isinstance(x[0], (int, float)) for x in o):   # keyframes [[t, a, b], ...]
                return [[round(x[0] - t0, 3)] + x[1:] for x in o]
            return [loc(x) for x in o]
        return o
    params = dict(plate=f'plates/{pid}.jpg', depth=f'plates/{pid}_d.png', font=font, font_italic=font_i, vhs=1, mark='ПЕННАЯ',
                  mark_sub='СТУДИЯ ПЕРЕВОДА', scrim=0.55, trans=dict(type='cut'))
    kw = loc(kw)
    for k in ('boing', 'flashes'):
        if k in kw:
            kw[k] = [round(x - t0, 3) for x in kw[k]]
    if 'cam' in kw:
        for c in kw['cam']:
            if isinstance(c['t'], (int, float)) and c['t'] < 0:
                c['t'] = 0
    params.update(kw)
    scenes.append({'t0': t0, 't1': t1, 'params': params, 'pid': pid})


def cam(t, z, x, y, ease=None):
    k = {'t': t, 'z': z, 'x': x, 'y': y}
    if ease:
        k['ease'] = ease
    return k


def pair(pid, u, v, r, at, gap=1.18, **kw):
    pw, ph = plates[pid]['size']
    du = gap * r * ph / pw
    return [dict(x=round(u - du, 4), y=v, r=r, at=at, **kw), dict(x=round(u + du, 4), y=v, r=r, at=at + 0.05, **kw)]


def look(eyes, keys):
    for e in eyes:
        e['look'] = keys
    return eyes


GL = dict(type='glitch', dur=0.3)
MET = 'The Met · CC0'
L_RAQ = dict(year=-11000, era='ДО Н. Э.', place='пещера Ракефет', idx=0)
L_SUM = dict(year=-2600, era='ДО Н. Э.', place='Шумер', idx=1)
L_EGY = dict(year=-2500, era='ДО Н. Э.', place='Египет', idx=2)
L_BAB = dict(year=-1750, era='ДО Н. Э.', place='Вавилон', idx=3)
L_ROM = dict(year=100, era='Н. Э.', place='Рим', idx=4)
L_MON = dict(year=1150, era='ГОД', place='монастыри Европы', idx=5)
L_HIL = dict(year=1150, era='ГОД', place='Хильдегарда Бингенская', idx=5)
L_BAV = dict(year=1516, era='ГОД', place='Бавария', idx=6)
L_PIL = dict(year=1842, era='ГОД', place='Пльзень', idx=7)
L_PAS = dict(year=1876, era='ГОД', place='Франция', idx=8)
L_PAT = dict(year=2011, era='ГОД', place='Патагония', idx=9)

# ---------------------------------------------------------------- 1 hook: Flegel — the glass and the bread eye each other
t0, t1 = BD['hook'], BD['raq']
glass = look(pair('flegel', 0.34, 0.30, 0.021, w('hook', 'Пиво')), [[w('hook', 'выпили'), 0.85, 0.45], [w('hook', 'потом'), 0.0, 0.7]])
bread = look(pair('flegel', 0.575, 0.56, 0.023, w('hook', 'хлеба') + 0.05), [[w('hook', 'закусывать'), -0.85, -0.5], [w('hook', 'потом'), -0.2, 0.0]])
shot('flegel', t0, t1, cam=[cam(0, 1.8, 0.34, 0.31), cam(w('hook', 'хлеба') - 0.05, 1.8, 0.36, 0.33), cam(w('hook', 'хлеба') + 0.2, 1.75, 0.58, 0.56, 'inOut'),
                            cam(w('hook', 'То'), 1.75, 0.58, 0.56), cam(w('hook', 'То') + 0.45, 1.22, 0.47, 0.44, 'inOut'), cam(t1, 1.18, 0.47, 0.44)],
     orbit=[0.006, 0.003], grade=dict(warm=0.45, sat=1.0, exp=1.25, con=1.12), fx=dict(bubbles=0.3, rays=0.45, dust=0.5), light=[0.15, -0.05],
     eyes=glass + bread, punch=[dict(at=w('hook', 'потом'), z=1.14, x=0.575, y=0.56, dur=0.1)], shake=[dict(at=w('hook', 'потом'), amp=0.012, dur=0.3)],
     osd=[dict(text='PLAY ▶', at=0, out=2.4)], glitch=[dict(at=0, dur=0.7, amt=1.0)])
ev('tape_start', 0); ev('boing', w('hook', 'Пиво')); ev('boing', w('hook', 'хлеба') + 0.05); ev('whoosh', w('hook', 'хлеба') - 0.05)
ev('whoosh', w('hook', 'То')); ev('hit', w('hook', 'потом'))

# ---------------------------------------------------------------- 2 Raqefet — the bowl has a face; priorities list
t0, t1 = BD['raq'], BD['sum']
bowl_eyes = [dict(x=0.463, y=0.567, r=0.019, at=w('raq', 'Ракефет')), dict(x=0.535, y=0.567, r=0.019, at=w('raq', 'Ракефет') + 0.05)]
look(bowl_eyes, [[w('raq', 'Колеса'), -0.7, -0.6], [w('raq', 'брага'), 0.6, -0.5], [w('raq', 'Приоритеты'), 0, 0.2]])
bc = [0.5, 0.53]
shot('bowl', t0, t1, cam=[cam(0, 1.04, bc[0], bc[1]), cam(t1, 1.28, bc[0], bc[1] - 0.01)],
     orbit=[0.012, 0.006], focus=0.55, bg=0.9, spot=[0.5, 0.56, 0.95, 0.55], grade=dict(warm=0.7, sat=0.8, exp=0.62, con=1.1),
     fx=dict(fire=1.0, embers=0.9, dust=0.25, rays=0.12), light=[0.25, 1.0], label=L_RAQ, trans=GL, eyes=bowl_eyes,
     list=dict(top=600, items=[dict(text='колесо', at=w('raq', 'Колеса'), strike_at=w('raq', 'нет')),
                               dict(text='письменность', at=w('raq', 'письменности'), strike_at=w('raq', 'нет', 2)),
                               dict(text='брага', at=w('raq', 'брага'), check_at=w('raq', 'есть'))]),
     gags=[dict(kind='stamp', text='Приоритеты', at=w('raq', 'Приоритеты'), x=560, y=1210, rot=-9)],
     shake=[dict(at=w('raq', 'Приоритеты'), amp=0.02, dur=0.35)], boing=[w('raq', 'Приоритеты')],
     museum=dict(title='Каменная чаша. Неолит, ок. 7000 до н. э.', meta=MET))
ev('glitch', t0); ev('boing', w('raq', 'Ракефет')); ev('fire', t0, end=t1)
ev('strike', w('raq', 'нет')); ev('strike', w('raq', 'нет', 2)); ev('ding', w('raq', 'есть')); ev('stamp', w('raq', 'Приоритеты'))

# ---------------------------------------------------------------- 3 Sumer — straws, then wages in beer; the union approves
t0, t1 = BD['sum'], round(w('sum', 'а') - 0.06, 3)
shot('seal', t0, t1, cam=[cam(0, 1.45, 0.2, 0.33), cam(t1, 1.5, 0.6, 0.36)], orbit=[0.006, 0.003], focus=0.5,
     grade=dict(warm=0.85, sat=0.6, exp=1.12, con=1.15), fx=dict(dust=0.7, rays=0.45), label=L_SUM, trans=GL,
     museum=dict(title='Печать: пир, пьют через трубочки. Шумер, 2600–2350 до н. э.', meta=MET))
ev('glitch', t0)
t0, t1 = t1, BD['nin']
tc = P('tablet', 0.52, 0.5)
tab_eyes = look(pair('tablet', 0.525, 0.42, 0.028, w('sum', 'зарплату')), [[w('sum', 'Профсоюз'), 0.0, -0.75]])
shot('tablet', t0, t1, cam=[cam(0, 1.3, *tc), cam(t1, 1.42, tc[0], tc[1])], orbit=[0.01, 0.005], focus=0.6, bg=0.9, spot=[0.5, 0.52, 0.9, 0.5],
     grade=dict(warm=0.8, sat=0.8, con=1.12), fx=dict(dust=0.5, rays=0.35), label=L_SUM, trans=dict(type='glitch', dur=0.2), eyes=tab_eyes,
     gags=[dict(kind='stamp', text='Одобрено', sub='ПРОФСОЮЗ ШУМЕРА', at=w('sum', 'Профсоюз'), x=560, y=1190, rot=-11)],
     shake=[dict(at=w('sum', 'Профсоюз'), amp=0.02, dur=0.35)], boing=[w('sum', 'Профсоюз')],
     museum=dict(title='Табличка: пайки пива и хлеба для гонцов. Ур, ок. 2028 до н. э.', meta=MET))
ev('glitch', t0, soft=1); ev('boing', w('sum', 'зарплату')); ev('stamp', w('sum', 'Профсоюз'))

# ---------------------------------------------------------------- 4 Ninkasi — the first song you can brew (music-video bounce)
t0, t1 = BD['nin'], BD['egy']
pc = P('proto', 0.5, 0.5)
beats = [w('nin', 'Первая'), w('nin', 'песня'), w('nin', 'которую'), w('nin', 'можно'), w('nin', 'сварить')]
shot('proto', t0, t1, cam=[cam(0, 1.12, *pc), cam(t1, 1.45, pc[0] + 0.03, pc[1])], orbit=[0.012, 0.005], focus=0.6, bg=0.9,
     spot=[0.5, 0.52, 0.95, 0.5], grade=dict(warm=0.8, sat=0.85, con=1.12), fx=dict(dust=0.5, rays=0.4), label=L_SUM, trans=GL,
     punch=[dict(at=b, z=1.05, dur=0.06, hold=0.12, rel=0.2) for b in beats],
     gags=[dict(kind='tape', text='Хит до н. э.', at=w('nin', 'песня'), x=560, y=1200, rot=5)],
     museum=dict(title='Табличка: учёт ячменя и полбы. Шумер, ок. 3000 до н. э.', meta=MET))
ev('glitch', t0); ev('pop', w('nin', 'песня'))
for b in beats:
    ev('kick', b)

# ---------------------------------------------------------------- 5 Egypt — Meketre crew, social package
t0, t1 = BD['egy'], BD['bab']
mk = look(pair('meketre', 0.232, 0.462, 0.013, w('egy', 'Строителям') + 0.1) + pair('meketre', 0.125, 0.482, 0.013, w('egy', 'Строителям') + 0.25) +
          pair('meketre', 0.562, 0.533, 0.013, w('egy', 'пирамид')) + pair('meketre', 0.914, 0.532, 0.013, w('egy', 'выдавали')),
          [[w('egy', 'хлеб'), 0.0, 0.0], [w('egy', 'соцпакет'), 0.0, -0.8]])
shot('meketre', t0, t1, cam=[cam(0, 1.55, 0.34, 0.53), cam(w('egy', 'хлеб'), 1.6, 0.56, 0.54), cam(t1, 1.35, 0.6, 0.53)],
     orbit=[0.016, 0.006], focus=0.55, bg=0.85, spot=[0.5, 0.55, 1.0, 0.45], grade=dict(warm=0.7, sat=0.9, con=1.1), fx=dict(dust=0.6, rays=0.5),
     label=L_EGY, trans=GL, eyes=mk,
     gags=[dict(kind='tape', text='Соцпакет', sub='ХЛЕБ + ПИВО', at=w('egy', 'соцпакет'), x=560, y=1210, rot=-4)],
     boing=[w('egy', 'соцпакет')], shake=[dict(at=w('egy', 'соцпакет'), amp=0.012, dur=0.3)],
     museum=dict(title='Пекари и пивовары. Модель из гробницы Мекетре, ок. 1980 до н. э.', meta=MET))
ev('glitch', t0)
for k in (w('egy', 'Строителям') + 0.1, w('egy', 'пирамид'), w('egy', 'выдавали')):
    ev('boing', k)
ev('pop', w('egy', 'соцпакет'))

# ---------------------------------------------------------------- 6 Babylon — thrown in the water, glug glug
t0, t1 = BD['bab'], BD['rom']
tb, tglug = w('bab', 'бросали'), w('bab', 'Буль-буль')
sink = lambda x, y: [[tglug, x, y + 0.07, 0.6]]
hm = pair('hammurabi', 0.272, 0.327, 0.019, w('bab', 'законам'))
sh_ = pair('hammurabi', 0.695, 0.343, 0.019, w('bab', 'Хаммурапи'))
for e in hm:
    e['look'] = [[w('bab', 'трактирщицу'), 0.9, 0.1], [tb, 0.0, 0.9], [w('bab', 'Без'), 0.0, 0.0], [tglug, 0.0, -0.9]]
    e['path'] = sink(e['x'], e['y'])
for e in sh_:
    e['look'] = [[w('bab', 'трактирщицу'), -0.9, 0.1], [tb, 0.0, 0.9], [w('bab', 'Без'), 0.0, 0.0], [tglug, 0.0, -0.9]]
    e['path'] = sink(e['x'], e['y'])
shot('hammurabi', t0, t1, cam=[cam(0, 1.08, 0.5, 0.42), cam(tb, 1.2, 0.5, 0.4), cam(t1, 1.3, 0.5, 0.44)],
     orbit=[0.01, 0.005], focus=0.55, bg=0.8, spot=[0.5, 0.48, 1.0, 0.45], grade=dict(warm=0.6, sat=0.7, exp=1.15, con=1.15),
     fx=dict(ripple=1.0, ripple_at=tb, bubbles=0.0, bubbles_at=tb, bubbles_more=0.9, dust=0.3, rays=0.3),
     label=L_BAB, trans=GL, eyes=hm + sh_, punch=[dict(at=tb, z=1.12, dur=0.1)], shake=[dict(at=tb, amp=0.02, dur=0.4)],
     gags=[dict(kind='comic', text='БУЛЬ-БУЛЬ!', at=tglug, x=560, y=1180, rot=-7)], boing=[tb],
     museum=dict(title='Стела законов Хаммурапи, ок. 1750 до н. э. Лувр', meta='фото 1918 · public domain'))
ev('glitch', t0); ev('boing', w('bab', 'законам')); ev('splash', tb + 0.12); ev('glug', tglug)

# ---------------------------------------------------------------- 7 Rome — barbarians took Rome. Coincidence? I think not.
t0, t1 = BD['rom'], BD['mon']
tnd = w('rom', 'Не')
sold = pair('bronze', 0.33, 0.30, 0.017, w('rom', 'Римляне') + 0.1)
barb = pair('bronze', 0.61, 0.49, 0.017, w('rom', 'варваров'))
for e in sold:
    e['look'] = [[w('rom', 'варваров'), 0.8, 0.6], [w('rom', 'взяли'), 0.0, -0.9], [w('rom', 'Совпадение'), 0.0, 0.0]]
for e in barb:
    e['look'] = [[w('rom', 'варваров') + 0.1, -0.8, -0.6], [w('rom', 'Совпадение'), 0.0, 0.0], [tnd, 0.15, -0.1]]
shot('bronze', t0, t1, cam=[cam(0, 1.18, 0.5, 0.42), cam(w('rom', 'Варвары'), 1.3, 0.55, 0.45), cam(w('rom', 'Совпадение'), 1.25, 0.5, 0.44)],
     orbit=[0.016, 0.006], focus=0.55, bg=0.9, spot=[0.5, 0.55, 0.95, 0.5], grade=dict(warm=0.55, sat=0.75, exp=1.05, con=1.15),
     fx=dict(dust=0.5, rays=0.5), label=L_ROM, trans=GL, eyes=sold + barb,
     punch=[dict(at=w('rom', 'взяли'), z=1.1, dur=0.08, hold=0.5), dict(at=tnd - 0.05, z=1.85, x=0.61, y=0.49, dur=0.45, ease='inOutSine')],
     shake=[dict(at=w('rom', 'взяли'), amp=0.016, dur=0.35)], drama=dict(at=tnd - 0.05, dur=0.3),
     museum=dict(title='Римский солдат и варвар. Бронза, ок. 200 н. э.', meta=MET))
ev('glitch', t0); ev('boing', w('rom', 'варваров')); ev('hit', w('rom', 'взяли')); ev('scratch', tnd - 0.12); ev('sting', tnd - 0.02)

# ---------------------------------------------------------------- 8 monks — pray, brew, brew, pray (whip-pan ping-pong)
t0 = BD['mon']
tp1, ts1, ts2, tp2 = w('mon', 'помолились'), w('mon', 'сварили'), w('mon', 'сварили', 2), w('mon', 'помолились', 2)
c1 = round(tp1 - 0.1, 3)
shot('breviary', t0, c1, cam=[cam(0, 1.9, 0.30, 0.15), cam(c1, 1.5, 0.38, 0.3)], orbit=[0.006, 0.003], focus=0.5,
     grade=dict(warm=0.7, sat=0.9, exp=1.0, con=1.1), fx=dict(dust=0.8, rays=0.6), light=[0.1, -0.1], label=L_MON, trans=GL,
     museum=dict(title='Зимний бревиарий. Констанц, 1476–1478', meta=MET))
ev('glitch', t0)
WHIP = 0.16
def whip(pid, a, b, x, y, z, dx, **kw):
    shot(pid, a, b, cam=[cam(0, z, x + dx, y), cam(a + WHIP, z, x, y, 'out'), cam(b, z * 1.04, x, y)], orbit=[0.004, 0.002], focus=0.5,
         grade=dict(warm=0.75, sat=0.9, exp=0.95, con=1.15), fx=dict(dust=0.6, rays=0.4), label=L_MON, **kw)
    ev('whoosh', a - 0.05)
c2, c3, c4 = round(ts1 - 0.1, 3), round(ts2 - 0.1, 3), round(tp2 - 0.1, 3)
whip('breviary', c1, c2, 0.22, 0.2, 2.6, 0.25, museum=dict(title='Зимний бревиарий. Констанц, 1476–1478', meta=MET))
whip('amman', c2, c3, 0.42, 0.37, 2.4, -0.25, museum=dict(title='Йост Амман. «Пивовар», гравюра, 1568', meta='факсимиле 1884 · public domain'))
whip('breviary', c3, c4, 0.22, 0.2, 2.6, 0.25, museum=dict(title='Зимний бревиарий. Констанц, 1476–1478', meta=MET))
whip('amman', c4, BD['hil'], 0.42, 0.37, 2.4, -0.25, museum=dict(title='Йост Амман. «Пивовар», гравюра, 1568', meta='факсимиле 1884 · public domain'))

# ---------------------------------------------------------------- 9 Hildegard — Woman. Saved. Beer. (no eyes on her)
t0, t1 = BD['hil'], BD['bav']
tw, tsp, tpv = w('hil', 'Женщина'), w('hil', 'Спасла'), w('hil', 'Пиво')
shot('hildegard', t0, t1, cam=[cam(0, 1.08, 0.5, 0.5), cam(tw, 1.4, 0.42, 0.46), cam(t1, 1.45, 0.42, 0.46)],
     orbit=[0.006, 0.003], focus=0.5, grade=dict(warm=0.45, sat=0.95, exp=0.85, con=1.08), scrim=0.9,
     fx=dict(dust=0.5, rays=0.5, hop=1.0, hop_at=w('hil', 'горечь')), trans=GL, label=L_HIL,
     punch=[dict(at=tw, z=1.14, dur=0.07), dict(at=tsp, z=1.14, dur=0.07), dict(at=tpv, z=1.16, dur=0.07)], flashes=[tw, tsp, tpv],
     shake=[dict(at=tpv, amp=0.018, dur=0.35)],
     gags=[dict(kind='stamp', text='Легенда', at=tpv + 0.1, x=540, y=1200, rot=-8)],
     museum=dict(title='Хильдегарда записывает видение. Миниатюра «Scivias», XII в.', meta='public domain'))
ev('glitch', t0); ev('hit', tw); ev('hit', tsp); ev('hit', tpv); ev('stamp', tpv + 0.1)

# ---------------------------------------------------------------- 10 1516 — the purity list; the yeast was there all along
t0, t1 = BD['bav'], BD['pil']
tz = w('bav', 'А')
yeast_eyes = []
for i, (u, v, r) in enumerate([(0.45, 0.455, 0.011), (0.585, 0.53, 0.013), (0.34, 0.50, 0.010)]):
    at = [w('bav', 'они'), w('bav', 'заразы'), w('bav', 'там')][i]
    yeast_eyes += look(pair('amman', u, v, r, at), [[w('bav', 'были') + 0.2, 0.0, 0.0]])
shot('amman', t0, t1, cam=[cam(0, 1.42, 0.5, 0.48), cam(w('bav', 'Дрожжей'), 1.55, 0.5, 0.45), cam(tz - 0.05, 1.6, 0.5, 0.45),
                          cam(tz + 0.35, 2.1, 0.49, 0.47, 'inOut'), cam(t1, 2.2, 0.49, 0.47)],
     orbit=[0.005, 0.003], focus=0.5, grade=dict(warm=0.85, sat=0.7, exp=0.8, con=1.18), fx=dict(dust=0.6, rays=0.35), scrim=1.0,
     label=L_BAV, trans=GL, eyes=yeast_eyes,
     list=dict(items=[dict(text='вода', at=w('bav', 'вода')), dict(text='ячмень', at=w('bav', 'ячмень')), dict(text='хмель', at=w('bav', 'хмель')),
                      dict(text='дрожжи', at=w('bav', 'Дрожжей'), strike_at=w('bav', 'нет'))]),
     shake=[dict(at=w('bav', 'заразы'), amp=0.014, dur=0.3)],
     museum=dict(title='Йост Амман. «Пивовар», гравюра, 1568', meta='факсимиле 1884 · public domain'))
ev('glitch', t0); ev('strike', w('bav', 'нет'))
for k in ('они', 'заразы', 'там'):
    ev('boing', w('bav', k))
ev('whoosh', tz)

# ---------------------------------------------------------------- 11 1842 — golden lager; respect to the Czechs
t0, t1 = BD['pil'], BD['pas']
gc = P('beaker', 0.5, 0.47)
fill = dict(top=[P('beaker', 0.085, 0.128)[0], P('beaker', 0.915, 0.128)[0], P('beaker', 0.5, 0.128)[1]],
            bot=[P('beaker', 0.15, 0.79)[0], P('beaker', 0.85, 0.79)[0], P('beaker', 0.5, 0.79)[1]],
            from_at=w('pil', 'Первый') - 0.2, to_at=w('pil', 'лагер', end=True) + 0.3, foam=0.03)
shot('beaker', t0, t1, cam=[cam(0, 1.1, *gc), cam(t1, 1.25, gc[0], gc[1] - 0.01)], orbit=[0.008, 0.004], focus=0.55, bg=0.85,
     spot=[0.5, 0.5, 1.0, 0.5], grade=dict(warm=0.5, sat=0.9, exp=1.05, con=1.15), fx=dict(dust=0.4, rays=0.6, fill=fill),
     label=L_PIL, trans=GL, punch=[dict(at=w('pil', 'Чехи'), z=1.1, dur=0.1)],
     gags=[dict(kind='rpg', text='+100 к уважению', at=w('pil', 'уважаю') - 0.1, x=540, y=1230)],
     museum=dict(title='Стакан с видами Мариенбада. Богемия, ок. 1840', meta=MET))
ev('glitch', t0); ev('pour', fill['from_at'], end=fill['to_at']); ev('levelup', w('pil', 'уважаю') - 0.1)

# ---------------------------------------------------------------- 12 1876 — Pasteur; yeast ferments, microbes spoil: exit!
t0, t1 = BD['pas'], round(w('pas', 'пиво') - 0.08, 3)
mc = P('medal', 0.5, 0.5)
shot('medal', t0, t1, cam=[cam(0, 1.12, *mc), cam(t1, 1.3, mc[0] + 0.02, mc[1])], orbit=[0.014, 0.006], focus=0.55, bg=0.9,
     spot=[0.5, 0.5, 0.95, 0.5], grade=dict(warm=0.6, sat=0.9, exp=1.05, con=1.15), fx=dict(dust=0.5, rays=0.5), label=L_PAS, trans=GL,
     eyes=[dict(x=0.575, y=0.455, r=0.03, at=w('pas', 'Пастер') - 0.15, look=[[w('pas', 'Пастер') + 0.15, 0.85, 0.0]])],
     museum=dict(title='Луи Пастер. Медаль Ж. Ренжеля д’Ильзака, 1884', meta='Art Institute of Chicago · CC0'))
ev('glitch', t0); ev('boing', w('pas', 'Пастер') - 0.15)
t0, t1 = t1, round(w('pas', 'а') - 0.06, 3)
yc, yr, yru = octagon('yeast', 'pasteur_n170.jpg')
zy = round(min(3.2, 1 / (2 * yru * 1.12)), 3)
shot('yeast', t0, t1, cam=[cam(0, zy * 0.9, *yc), cam(t1, zy, yc[0], yc[1])], orbit=[0.004, 0.002], focus=0.5,
     grade=dict(warm=0.55, sat=0.9, exp=1.05, con=1.25), fx=dict(dust=0.2, rays=0.2, cells=[yc[0], yc[1], yr, 1.2]), label=L_PAS,
     trans=dict(type='glitch', dur=0.2), museum=dict(title='Л. Пастер, «Этюды о пиве», 1876. Табл. VII: дрожжи', meta='Wellcome Collection · public domain'))
ev('glitch', t0, soft=1)
t0, t1 = t1, BD['pat']
mcx, mr, mru = octagon('microbes', 'pasteur_n20.jpg')
zm = round(min(3.2, 1 / (2 * mru * 1.12)), 3)
tx = w('pas', 'выход')
shot('microbes', t0, t1, cam=[cam(0, zm * 0.9, *mcx), cam(tx, zm, mcx[0], mcx[1]), cam(tx + 0.3, zm, mcx[0] + 0.5, mcx[1], 'in'), cam(t1, zm, mcx[0] + 0.5, mcx[1])],
     orbit=[0.004, 0.002], focus=0.5, grade=dict(warm=0.4, sat=0.9, exp=1.0, con=1.3),
     fx=dict(dust=0.1, rays=0.1, cells=[mcx[0], mcx[1], mr, 1.6], sick=0.85, sick_at=w('pas', 'микробов')), label=L_PAS,
     trans=dict(type='glitch', dur=0.2), glitch=[dict(at=tx + 0.15, dur=0.4, amt=0.8)],
     gags=[dict(kind='exit', text='ВЫХОД →', sub='EXIT', at=w('pas', 'Микробы'), x=560, y=1200, rot=0)],
     museum=dict(title='Там же: «Главные ферменты болезней сусла и пива»', meta='Wellcome Collection · public domain'))
ev('glitch', t0, soft=1); ev('buzz', w('pas', 'микробов')); ev('pop', w('pas', 'Микробы')); ev('whoosh', tx + 0.05)

# ---------------------------------------------------------------- 13 Patagonia — the wild ancestor; half Patagonian
t0, t1 = BD['pat'], round(w('pat', 'Так') - 0.12, 3)
shot('cytbranch', t0, t1, cam=[cam(0, 1.15, 0.47, 0.42), cam(t1, 1.4, 0.47, 0.44)], orbit=[0.014, 0.006], focus=0.6, bg=0.3,
     grade=dict(warm=0.35, sat=1.0, exp=1.05, con=1.1), fx=dict(dust=0.5, rays=0.5), label=L_PAT, trans=GL,
     museum=dict(title='Галлы Cyttaria на буке-нотофагусе. Патагония', meta='фото: María Regina Silva · iNaturalist · CC BY'))
ev('glitch', t0)
t0, t1 = t1, BD['fin']
cc = P('cytmacro', 0.5, 0.48)
cy = look(pair('cytmacro', 0.345, 0.40, 0.036, t0 + 0.1), [[w('pat', 'патагонец'), 0.0, 0.0]])
shot('cytmacro', t0, t1, cam=[cam(0, 1.25, 0.37, 0.42), cam(t1, 1.4, 0.37, 0.42)], orbit=[0.014, 0.006], focus=0.6, bg=0.5,
     spot=[0.5, 0.5, 1.0, 0.4], grade=dict(warm=0.35, sat=1.0, exp=1.05, con=1.1), fx=dict(dust=0.5, rays=0.4), label=L_PAT,
     trans=dict(type='glitch', dur=0.2), eyes=cy,
     gags=[dict(kind='badge', text='50%', sub='ПАТАГОНЕЦ', at=w('pat', 'наполовину'), x=800, y=1180, rot=10)],
     boing=[w('pat', 'наполовину')],
     museum=dict(title='Cyttaria — грибы на нотофагусе. Огненная Земля', meta='фото: Helen Bovill · iNaturalist · CC BY'))
ev('glitch', t0, soft=1); ev('boing', t0 + 0.1); ev('pop', w('pat', 'наполовину'))

# ---------------------------------------------------------------- 14 rewind through 13 000 years, then cheers
t0, tend = BD['fin'], round(w('fin', 'Ваше') - 0.2, 3)
seq = [('cytmacro', [0.37, 0.42], 1.3, L_PAT), ('yeast', yc, zy, L_PAS), ('beaker', gc, 1.2, L_PIL), ('amman', [0.5, 0.42], 1.5, L_BAV),
       ('hildegard', [0.42, 0.46], 1.35, L_HIL), ('bronze', [0.5, 0.44], 1.25, L_ROM), ('hammurabi', [0.5, 0.42], 1.15, L_BAB),
       ('meketre', [0.45, 0.53], 1.5, L_EGY), ('seal', [0.4, 0.34], 1.5, L_SUM), ('bowl', bc, 1.15, L_RAQ)]
n = len(seq)
dt = (tend - t0) / n
for i, (pid, c0, z, lab) in enumerate(seq):
    a, b = round(t0 + i * dt, 3), round(t0 + (i + 1) * dt, 3)
    shot(pid, a, b, cam=[cam(0, z * 1.1, c0[0], c0[1]), cam(b, z, c0[0], c0[1])], orbit=[0.01, 0.004], bg=0.85,
         grade=dict(warm=0.6, sat=0.7, exp=1.1, con=1.12), fx=dict(dust=0.4, rays=0.3), rew=True, label=lab,
         osd=[dict(text='◀◀ REW', at=a, top=140)], trans=GL if i == 0 else dict(type='cut'),
         scrim=0.7)
ev('rewind', t0, end=tend)
t0, t1 = tend, BD['cred']
fe = look(pair('flegel', 0.34, 0.30, 0.021, t0 + 0.05), [[w('fin', 'здоровье'), 0.0, 0.0]])
shot('flegel', t0, t1, cam=[cam(0, 1.6, 0.36, 0.32), cam(t1, 1.75, 0.35, 0.31)], orbit=[0.008, 0.004],
     grade=dict(warm=0.45, sat=1.0, exp=1.0, con=1.1), fx=dict(bubbles=0.9, rays=0.8, dust=0.7), scrim=0.2, trans=GL, eyes=fe,
     punch=[dict(at=w('fin', 'здоровье'), z=1.12, dur=0.1)], flashes=[w('fin', 'здоровье')], boing=[w('fin', 'здоровье')],
     osd=[dict(text='PLAY ▶', at=t0, out=t0 + 1.2)])
ev('glitch', t0); ev('clink', w('fin', 'здоровье'))

# ---------------------------------------------------------------- 15 STOP — VCR blue screen with the dub credit
t0 = BD['cred']
shot('flegel', t0, None, cam=[cam(0, 1.75, 0.35, 0.31)], blue=dict(at=t0 + 0.12), glitch=[dict(at=t0, dur=0.3, amt=1.2)], vhs=1, mark=None,
     osd=[dict(text='STOP ■', at=t0 + 0.12)], trans=dict(type='cut'),
     card=dict(at=t0 + 0.15, lines=['ПЕРЕВОД', '«ПЕННАЯ»', 'ЗАПИСАНО С ЭКРАНА · НЕ ДЛЯ ПРОКАТА',
                                    'кадры: The Met (CC0) · Art Institute of Chicago (CC0) · Wellcome Collection · Wikimedia Commons · '
                                    'iNaturalist: Helen Bovill, María Regina Silva (CC BY)']))
ev('stop', t0)

# ---------------------------------------------------------------- write
out = []
for s in scenes:
    d = 'end' if s['t1'] is None else round(s['t1'] - s['t0'], 4)
    out.append({'template': 'art', 'duration': d, 'transition': {'type': 'cut'}, 'cursor': False, 'params': s['params']})
spec = {
    'fps': 30, 'size': [1080, 1920], 'audio': 'work/mix_vhs.wav', 'background': {'type': 'plain'},
    'captions': {'words_file': 'work/words_cap.json', 'max_words': 4, 'max_chars': 22, 'lead': 0.0, 'chunker': 'smart', 'highlight': [],
                 'style': 'shadow', 'y': 1488, 'font_size': 62, 'karaoke': False, 'pop': False},
    'transition': {'type': 'cut', 'duration': 0}, 'sfx': False, 'extra_templates': ['templates/tpl_art.js'], 'scenes': out,
}
json.dump(spec, open(B / 'scenes_vhs.json', 'w'), ensure_ascii=False, indent=1)
for s in scenes:
    print(f"{s['pid']:10s} {s['t0']:6.2f} -> {s['t1'] if s['t1'] is not None else 'end'}")
print('scenes', len(out))

# captions: numbers as digits; the credit line is on the blue screen, not in subtitles
phr = {p['id']: p['ru'] for p in json.load(open(here('phrases.json', B)))}
ws = [dict(x) for x in words if x['pid'] != 'cred']
for pid in phr:                      # hard subtitle breaks at sentence ends, colons and dashes
    toks = phr[pid].split()
    pw = [x for x in ws if x['pid'] == pid]
    if not pw:
        continue
    marks, k = [], -1
    for tok in toks:
        if tok in ('—', '–'):
            if marks: marks[-1] = True
            continue
        marks.append(tok.rstrip('»"').endswith(('.', '!', '?', ':', '…')))
    assert len(marks) == len(pw), (pid, len(marks), len(pw))
    for x, m in zip(pw, marks):
        if m: x['break'] = True
    pw[-1]['break'] = True
def merge(seq_words, text):
    global ws
    i = 0
    while i <= len(ws) - len(seq_words):
        if [norm(x['word']) for x in ws[i:i + len(seq_words)]] == seq_words:
            m = dict(ws[i]); m['word'] = text; m['display'] = text; m['end'] = ws[i + len(seq_words) - 1]['end']
            m.pop('break', None)
            if ws[i + len(seq_words) - 1].get('break'): m['break'] = True
            ws = ws[:i] + [m] + ws[i + len(seq_words):]
        i += 1
merge(['тринадцать', 'тысяч'], '13 000')
merge(['тысяча', 'пятьсот', 'шестнадцатый'], '1516-й,')
merge(['тысяча', 'восемьсот', 'сорок', 'второй'], '1842-й,')
merge(['тысяча', 'восемьсот', 'семьдесят', 'шестой'], '1876-й.')
merge(['две', 'тысячи', 'одиннадцатом'], '2011-м')
json.dump({'words': ws}, open(B / 'work/words_cap.json', 'w'), ensure_ascii=False, indent=1)
json.dump(sorted(EV, key=lambda e: e['t']), open(B / 'work/events.json', 'w'), ensure_ascii=False, indent=1)
print('caption words', len(ws), 'events', len(EV))
