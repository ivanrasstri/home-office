"""scenes for the VHS-translation cut of the beer reel, v3: the jokes live inside the artworks.
Cut-outs move (Gilliam-style collage), liquids drain, fill, flood and overflow; no stickers on top.
Needs work/words.json + work/phrases_t.json (voice_vhs.py) and plates/cutouts.json (cutouts.py).
usage: python3 -I tools/build_vhs.py BEER_DIR  ->  scenes_vhs.json, work/words_cap.json, work/events.json (sound cues for mix_vhs.py)"""
import json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
def here(name, B):          # project file: next to the tools/ folder if present, else in the work dir
    return HERE / name if (HERE / name).exists() else B / name
B = Path(sys.argv[1]).resolve()
words = json.load(open(B / 'work/words.json'))['words']
PT = {p['id']: p for p in json.load(open(B / 'work/phrases_t.json')) if 'ru0' in p}
CUT = json.load(open(B / 'plates/cutouts.json'))


def norm(s):
    return s.lower().replace('ё', 'е').strip('.,:;!?—–-«»"')


def W(pid, word, n=1):
    """the word object (start, end) of the n-th occurrence of `word` in phrase `pid`"""
    k = 0
    for x in words:
        if x['pid'] == pid and norm(x['word']) == norm(word):
            k += 1
            if k == n:
                return x
    raise KeyError((pid, word, n))


def w(pid, word, n=1, end=False):
    x = W(pid, word, n)
    return x['end'] if end else x['start']


# scene boundaries: a hair before each Russian line (the English 'original' already runs under the previous shot)
BD = {k: round(v['ru0'] - 0.12, 3) for k, v in PT.items()}
BD['hook'] = 0.0
font = (B / 'fonts/CormorantGaramond.ttf').as_uri()
font_i = (B / 'fonts/CormorantGaramond-Italic.ttf').as_uri()
scenes, EV = [], []          # EV: sound cues (absolute seconds)


def ev(kind, t, **kw):
    EV.append(dict(kind=kind, t=round(t, 3), **kw))


TIME_KEYS = ('at', 't', 'out', 'from_at', 'to_at')


def shot(pid, t0, t1, cut=False, **kw):
    """All times in kw are ABSOLUTE seconds and are made local here: keys named at/t/out/*_at, keyframe lists [[t, ...], ...]
    and oscillations osc [[t0, t1, ...]]."""
    def loc(o, key=None):
        if isinstance(o, dict):
            return {k: (round(v - t0, 3) if (k in TIME_KEYS or k.endswith('_at')) and isinstance(v, (int, float)) else loc(v, k)) for k, v in o.items()}
        if isinstance(o, list):
            if key == 'osc':
                return [[round(x[0] - t0, 3), round(x[1] - t0, 3)] + x[2:] for x in o]
            if o and all(isinstance(x, list) and len(x) >= 3 and isinstance(x[0], (int, float)) for x in o):
                return [[round(x[0] - t0, 3)] + x[1:] for x in o]
            return [loc(x, key) for x in o]
        return o
    params = dict(plate=f'plates/{pid}.jpg', depth=f'plates/{pid}_d.png', font=font, font_italic=font_i, vhs=1, mark='ПЕННАЯ',
                  mark_sub='СТУДИЯ ПЕРЕВОДА', scrim=0.55, trans=dict(type='cut'))
    if cut:                  # painted-out plate + the cut-out atlas
        params.update(plate=f'plates/{pid}_fill.jpg', sprite_tex=f'plates/{pid}_spr.png')
        if (B / f'plates/{pid}_fill_d.png').exists():
            params['depth'] = f'plates/{pid}_fill_d.png'
    kw = loc(kw)
    if 'flashes' in kw:
        kw['flashes'] = [round(x - t0, 3) for x in kw['flashes']]
    for c in kw.get('cam', []):
        if isinstance(c['t'], (int, float)) and c['t'] < 0:
            c['t'] = 0
    params.update(kw)
    scenes.append({'t0': t0, 't1': t1, 'params': params, 'pid': pid})


def cam(t, z, x, y, ease=None):
    k = {'t': t, 'z': z, 'x': x, 'y': y}
    if ease:
        k['ease'] = ease
    return k


def sprite(pid, name, pivot, keys=None, osc=None, shadow=0.45):
    s = next(s for s in CUT[pid]['sprites'] if s['name'] == name)
    return dict(rect=s['rect'], atlas=s['atlas'], pivot=pivot, keys=keys or [], osc=osc or [], shadow=shadow)


def syllables(x):
    return max(1, len(re.findall('[аеёиоуыэюяАЕЁИОУЫЭЮЯ]', x['word'])))


GL = dict(type='glitch', dur=0.3)
MET = 'The Met · CC0'
L_RAQ = dict(year=-11000, era='ДО Н. Э.', place='пещера Ракефет', idx=0)
L_SUM = dict(year=-2600, era='ДО Н. Э.', place='Шумер', idx=1)
L_EGY = dict(year=-2500, era='ДО Н. Э.', place='Египет', idx=2)
L_BAB = dict(year=-1750, era='ДО Н. Э.', place='Вавилон', idx=3)
L_ROM = dict(year=100, era='Н. Э.', place='Рим', idx=4)
L_HIL = dict(year=1150, era='ГОД', place='Хильдегарда Бингенская', idx=5)
L_PAS = dict(year=1876, era='ГОД', place='Франция', idx=8)
M_FLEGEL = dict(title='Георг Флегель. Натюрморт, ок. 1625–1630', meta=MET)

# glass on the Flegel still life (plate uv): trapezoid of the bowl; the painting already holds beer up to ~0.235
GLASS = dict(top=[0.212, 0.478, 0.214], bot=[0.258, 0.438, 0.362], painted=1, foam=0.03)
BITES = [dict(x=0.835, y=0.468, r=0.036), dict(x=0.897, y=0.498, r=0.03)]

# ---------------------------------------------------------------- 1 hook: «Пиво старше хлеба. Сначала выпили — потом закусили.»
t0, t1 = BD['hook'], BD['raq']
tv, tz = w('hook', 'выпили') - 0.12, w('hook', 'закусили')
b1, b2 = tz + 0.02, tz + 0.42
shot('flegel', t0, t1,
     cam=[cam(0, 1.95, 0.345, 0.285), cam(tv, 1.88, 0.345, 0.30), cam(w('hook', 'потом') - 0.06, 1.85, 0.35, 0.30),
          cam(tz - 0.04, 1.8, 0.83, 0.49, 'inOutCubic'), cam(b2 + 0.35, 1.8, 0.83, 0.49), cam(t1, 1.12, 0.56, 0.42, 'inOutCubic')],
     orbit=[0.004, 0.002], grade=dict(warm=0.45, sat=1.0, exp=1.25, con=1.12), fx=dict(bubbles=0.15, rays=0.4, dust=0.4,
     fill=dict(GLASS, keys=[[0, 0.87, 0.1], [tv, 0.0, 0.62, 'inQuad']]), bites=[dict(BITES[0], at=b1), dict(BITES[1], at=b2)],
     bite_col=[0.10, 0.11, 0.05]), light=[0.15, -0.05],
     punch=[dict(at=b1, z=1.07, dur=0.06, hold=0.1, rel=0.2), dict(at=b2, z=1.07, dur=0.06, hold=0.1, rel=0.2)],
     shake=[dict(at=b1, amp=0.01, dur=0.25), dict(at=b2, amp=0.01, dur=0.25)],
     osd=[dict(text='PLAY ▶', at=0, out=2.2)], glitch=[dict(at=0, dur=0.7, amt=1.0)], museum=M_FLEGEL)
ev('tape_start', 0); ev('slurp', tv, dur=0.62); ev('whoosh', w('hook', 'потом') - 0.06); ev('crunch', b1); ev('crunch', b2)

# ---------------------------------------------------------------- 2 Raqefet: «…Колеса нет. Письменности нет. А брага — есть.»
t0, t1 = BD['raq'], BD['sum']
te = w('raq', 'есть')
shot('bowl', t0, t1, cam=[cam(0, 1.05, 0.48, 0.53), cam(te, 1.32, 0.48, 0.52), cam(t1, 1.36, 0.48, 0.51)],
     orbit=[0.01, 0.005], focus=0.55, bg=0.9, spot=[0.5, 0.56, 0.95, 0.5], grade=dict(warm=0.7, sat=0.85, exp=0.66, con=1.1),
     fx=dict(fire=1.0, embers=0.8, dust=0.25, rays=0.1,
             pool=dict(ell=[0.478, 0.508, 0.222, 0.071], drop=0.035,
                       keys=[[0, 0.0, 0.1], [w('raq', 'Колеса'), 0.3, 0.7], [w('raq', 'Письменности'), 0.62, 0.8], [w('raq', 'брага'), 0.97, 0.45],
                             [te, 1.25, 0.5, 'outQuad']])),
     light=[0.25, 1.0], label=L_RAQ, trans=GL, punch=[dict(at=te, z=1.12, dur=0.08, hold=0.5, rel=0.4)], shake=[dict(at=te, amp=0.012, dur=0.3)],
     museum=dict(title='Каменная чаша. Неолит, ок. 7000 до н. э.', meta=MET))
ev('glitch', t0); ev('fire', t0, end=t1); ev('brew', w('raq', 'Колеса'), end=te); ev('foam', te); ev('hit', te)

# ---------------------------------------------------------------- 3 Sumer: «Шумеры пили пиво через трубочку. И получали им зарплату.»
t0, t1 = BD['sum'], BD['egy']
ts, tp = w('sum', 'трубочку'), w('sum', 'зарплату')
shot('seal', t0, t1, cam=[cam(0, 1.0, 0.27, 0.45), cam(t1, 1.06, 0.6, 0.45)], orbit=[0.006, 0.003], focus=0.5,
     grade=dict(warm=0.85, sat=0.6, exp=1.12, con=1.15),
     fx=dict(dust=0.5, rays=0.4, flood=dict(mode='beer', wave=0.8,
             keys=[[0, 1.05, 0.1], [w('sum', 'Шумеры'), 0.56, 1.0], [ts + 0.1, 1.06, 0.45, 'inQuad'], [w('sum', 'получали'), 0.6, 0.5],
                   [tp, 0.16, 0.45, 'outQuad']])),
     label=L_SUM, trans=GL, punch=[dict(at=tp + 0.2, z=1.1, dur=0.08, hold=0.4, rel=0.3)],
     museum=dict(title='Печать: пир, пьют через трубочки. Шумер, 2600–2350 до н. э.', meta=MET))
ev('glitch', t0); ev('pour', w('sum', 'Шумеры'), end=ts); ev('slurp', ts + 0.1, dur=0.45); ev('pour', w('sum', 'получали'), end=tp + 0.4)
ev('kaching', tp + 0.2)

# ---------------------------------------------------------------- 4 Egypt: «Египет. Строителям пирамид — хлеб и пиво. Соцпакет.»
t0, t1 = BD['egy'], BD['bab']
tw, tc = w('egy', 'Строителям'), w('egy', 'Соцпакет')
sp = [sprite('meketre', 'kneaders', [0.18, 0.60], osc=[[tw, tc, 3.3, 3.2, 0.006]], keys=[[tc + 0.05, -6, 0, -0.004, 1, 0.3, 'outBack']]),
      sprite('meketre', 'middle', [0.60, 0.695], osc=[[tw + 0.1, tc, 2.7, 5.0, 0, 1.3]], keys=[[tc + 0.1, -7, 0, 0, 1, 0.3, 'outBack']]),
      sprite('meketre', 'right', [0.92, 0.70], osc=[[tw + 0.2, tc, 3.8, 4.0, 0.003, 2.1]], keys=[[tc + 0.15, -6, 0, 0, 1, 0.3, 'outBack']])]
shot('meketre', t0, t1, cut=True, cam=[cam(0, 1.7, 0.2, 0.54), cam(tw - 0.05, 1.62, 0.22, 0.55), cam(tw + 0.45, 1.13, 0.5, 0.57, 'inOutCubic'),
                                       cam(t1, 1.18, 0.5, 0.575)],
     orbit=[0.004, 0.002], focus=0.6, bg=0.5, grade=dict(warm=0.6, sat=0.95, exp=1.1, con=1.1), fx=dict(dust=0.6, rays=0.3),
     sprites=sp, label=L_EGY, trans=GL, punch=[dict(at=tc, z=1.08, dur=0.08, hold=0.5, rel=0.3)],
     museum=dict(title='Пекари и пивовары. Модель из гробницы Мекетре, ок. 1980 до н. э.', meta=MET))
ev('glitch', t0); ev('knead', tw, end=tc, hz=3.3); ev('sigh', tc + 0.1)

# ---------------------------------------------------------------- 5 Babylon: «Законы Хаммурапи: обманул с пивом — в реку. Буль.»
t0, t1 = BD['bab'], BD['rom']
tr, tb = w('bab', 'реку'), w('bab', 'Буль')
shot('hammurabi', t0, t1, cam=[cam(0, 1.12, 0.5, 0.42), cam(tr - 0.05, 1.25, 0.42, 0.40), cam(tr + 0.3, 1.75, 0.29, 0.34, 'inOutCubic'), cam(t1, 1.85, 0.29, 0.33)],
     orbit=[0.006, 0.003], focus=0.5, bg=0.2, grade=dict(warm=0.5, sat=0.7, exp=1.15, con=1.15),
     fx=dict(dust=0.3, rays=0.3, flood=dict(mode='water', wave=1.0, burst=dict(x=0.285, y=0.335, at=tb - 0.05, dur=1.3),
             keys=[[0, 1.05, 0.1], [w('bab', 'обманул'), 0.74, 0.9], [tr, 0.37, 0.45, 'outQuad'], [tb, 0.24, 0.5]])),
     label=L_BAB, trans=GL, shake=[dict(at=tr, amp=0.014, dur=0.35)],
     museum=dict(title='Стела законов Хаммурапи, ок. 1750 до н. э. Лувр', meta='фото 1918 · public domain'))
ev('glitch', t0); ev('water', w('bab', 'обманул'), end=t1); ev('splash', tr); ev('bubbles', tb - 0.05, dur=1.3)

# ---------------------------------------------------------------- 6 Rome: «Римляне звали пиво пойлом варваров. Потом варвары взяли Рим.»
t0, t1 = BD['rom'], BD['hil']
tq, tf = w('rom', 'Потом'), w('rom', 'взяли') - 0.15
land = tf + 0.55
shot('bronze', t0, t1, cut=True, cam=[cam(0, 1.35, 0.4, 0.48), cam(tq, 1.42, 0.4, 0.5), cam(land, 1.42, 0.42, 0.52), cam(t1, 1.62, 0.6, 0.6, 'inOutCubic')],
     orbit=[0.004, 0.002], focus=0.55, bg=0.6, grade=dict(warm=0.4, sat=0.8, exp=1.05, con=1.15), fx=dict(dust=0.4, rays=0.3),
     sprites=[sprite('bronze', 'soldier', [0.255, 0.772], shadow=0.5,
                     keys=[[tq, -3, 0, 0, 1, 0.12], [tq + 0.14, 2.5, 0, 0, 1, 0.14], [tq + 0.3, -1.5, 0, 0, 1, 0.14], [tf, -84, 0, 0, 1, 0.55, 'inCubic'],
                           [land, -76, 0, 0, 1, 0.1, 'outQuad'], [land + 0.1, -84, 0, 0, 1, 0.14, 'inQuad']])],
     label=L_ROM, trans=GL, shake=[dict(at=land, amp=0.02, dur=0.4)], punch=[dict(at=w('rom', 'Рим'), z=1.08, dur=0.08)],
     museum=dict(title='Римский солдат и варвар. Бронза, ок. 200 н. э.', meta=MET))
ev('glitch', t0); ev('creak', tq); ev('whoosh', tf + 0.15); ev('thud', land)

# ---------------------------------------------------------------- 7 Hildegard: «…хмель спасает пиво от порчи. Озарение!»
t0, t1 = BD['hil'], BD['pas']
to = w('hil', 'Озарение')
shot('hildegard', t0, t1, cam=[cam(0, 1.22, 0.5, 0.46), cam(to - 0.1, 1.52, 0.47, 0.41), cam(t1, 1.6, 0.47, 0.40)],
     orbit=[0.004, 0.002], focus=0.5, bg=0.1, grade=dict(warm=0.4, sat=1.0, exp=1.08, con=1.08),
     fx=dict(dust=0.5, rays=0.5, key=dict(rect=[0.39, 0.285, 0.565, 0.445], from_at=to - 0.08, to_at=to + 0.55)),
     label=L_HIL, trans=GL, flashes=[to], punch=[dict(at=to, z=1.1, dur=0.08, hold=0.6, rel=0.3)],
     museum=dict(title='Хильдегарда записывает видение. Миниатюра «Scivias», XII в.', meta='public domain'))
ev('glitch', t0); ev('choir', to - 0.05); ev('pour', to, end=to + 0.9)

# ---------------------------------------------------------------- 8 Pasteur: the medal's jaw talks along with the translator
t0, t1 = BD['pas'], BD['fin']
jk, clacks = [], []
for x in [x for x in words if x['pid'] == 'pas']:
    n = syllables(x); d = (x['end'] - x['start']) / n
    big = norm(x['word']) in ('выход',) or x['start'] >= w('pas', 'Микробы', 2)
    for i in range(n):
        ts_ = x['start'] + i * d
        jk += [[round(ts_, 3), 17 if big else 9, 0, 0, 1, 0.05, 'outQuad'], [round(ts_ + d * 0.62, 3), 0, 0, 0, 1, 0.06, 'inQuad']]
        clacks.append(ts_ + d * 0.62 + 0.06)
tm = w('pas', 'Микробы', 2)
shot('medal', t0, t1, cut=True, cam=[cam(0, 1.55, 0.58, 0.5), cam(tm - 0.1, 1.8, 0.6, 0.53), cam(t1, 1.85, 0.6, 0.535)],
     orbit=[0.003, 0.0015], focus=0.6, bg=0.4, grade=dict(warm=0.5, sat=0.9, exp=1.12, con=1.12), fx=dict(dust=0.4, rays=0.35),
     sprites=[sprite('medal', 'jaw', [0.532, 0.55], keys=jk, shadow=0.55)],
     label=L_PAS, trans=GL, shake=[dict(at=w('pas', 'выход'), amp=0.015, dur=0.35)],
     museum=dict(title='Луи Пастер. Медаль Ж. Ренжеля д’Ильзака, 1884', meta='Art Institute of Chicago · CC0'))
ev('glitch', t0)
for c in clacks:
    ev('clack', c)

# ---------------------------------------------------------------- 9 finale: «Тринадцать тысяч лет опытов. Ваше здоровье!»
t0, t1 = BD['fin'], BD['cred']
tzd = w('fin', 'здоровье')
shot('flegel', t0, t1, cam=[cam(0, 1.75, 0.345, 0.30), cam(w('fin', 'опытов', end=True), 1.55, 0.37, 0.31), cam(tzd - 0.1, 1.12, 0.56, 0.42, 'inOutCubic'),
                            cam(t1, 1.16, 0.56, 0.42)],
     orbit=[0.006, 0.003], grade=dict(warm=0.45, sat=1.0, exp=1.1, con=1.1), scrim=0.2, trans=GL,
     fx=dict(bubbles=0.5, rays=0.8, dust=0.6, fill=dict(GLASS, keys=[[0, 0.0, 0.1], [t0 + 0.15, 1.15, 1.7, 'inOutSine']]),
             bites=[dict(BITES[0], at=t0 - 1), dict(BITES[1], at=t0 - 1)], bite_col=[0.10, 0.11, 0.05]),
     punch=[dict(at=tzd, z=1.1, dur=0.08, hold=0.5, rel=0.3)], flashes=[tzd], museum=M_FLEGEL)
ev('glitch', t0); ev('pour', t0 + 0.15, end=t0 + 1.9); ev('foam', t0 + 1.5); ev('clink', tzd)

# ---------------------------------------------------------------- 10 STOP — VCR blue screen with the dub credit
t0 = BD['cred']
shot('flegel', t0, None, cam=[cam(0, 1.16, 0.56, 0.42)], blue=dict(at=t0 + 0.12), glitch=[dict(at=t0, dur=0.3, amt=1.2)], vhs=1, mark=None,
     osd=[dict(text='STOP ■', at=t0 + 0.12)], trans=dict(type='cut'),
     card=dict(at=t0 + 0.15, lines=['ПЕРЕВОД', '«ПЕННАЯ»', 'ЗАПИСАНО С ЭКРАНА · НЕ ДЛЯ ПРОКАТА',
                                    'кадры: The Met (CC0) · Art Institute of Chicago (CC0) · Wikimedia Commons (public domain)']))
ev('stop', t0)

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

# captions: numbers as digits, hard breaks at sentence ends, colons and dashes; the credit is on the blue screen
phr = {p['id']: p['ru'] for p in json.load(open(here('phrases.json', B)))}
ws = [dict(x) for x in words if x['pid'] != 'cred']
for pid in phr:
    toks = phr[pid].split()
    pw = [x for x in ws if x['pid'] == pid]
    if not pw:
        continue
    marks = []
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
json.dump({'words': ws}, open(B / 'work/words_cap.json', 'w'), ensure_ascii=False, indent=1)
json.dump(sorted(EV, key=lambda e: e['t']), open(B / 'work/events.json', 'w'), ensure_ascii=False, indent=1)
print('scenes', len(out), 'caption words', len(ws), 'events', len(EV))
