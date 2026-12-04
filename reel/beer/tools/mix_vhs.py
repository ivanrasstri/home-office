"""Sound for the VHS-translation cut: hoarse, nasal single-voice 'translator' over a quiet English 'original', a lo-fi score
with tape wow/flutter and hiss, and SFX for the gags inside the pictures from work/events.json (slurp, bite, brew, foam,
water and bubbles, a bronze statue falling, a choir, a talking jaw, VCR clunks).
usage: python3 -I tools/mix_vhs.py BEER_DIR   -> work/mix_vhs.wav"""
import json, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

B = Path(sys.argv[1])
SR = 48000
ru, _ = sf.read(B / 'work/ru.wav', dtype='float32')
en, _ = sf.read(B / 'work/en.wav', dtype='float32')
PT = json.load(open(B / 'work/phrases_t.json'))
PH = {p['id']: p for p in PT if 'ru0' in p}
TOTAL = [p for p in PT if p['id'] == 'end'][0]['total']
EV = json.load(open(B / 'work/events.json'))
N = int(TOTAL * SR)
ru = np.pad(ru, (0, max(0, N - len(ru))))[:N]
en = np.pad(en, (0, max(0, N - len(en))))[:N]
t = np.arange(N) / SR
rng = np.random.default_rng(7)
T_STOP = [e['t'] for e in EV if e['kind'] == 'stop'][0]


def sos(kind, f, order=2, q=None):
    return signal.butter(order, f, btype=kind, fs=SR, output='sos')
def lp(x, f, o=2): return signal.sosfilt(sos('low', f, o), x).astype(np.float32)
def hp(x, f, o=2): return signal.sosfilt(sos('high', f, o), x).astype(np.float32)
def bp(x, a, b, o=2): return signal.sosfilt(sos('band', [a, b], o), x).astype(np.float32)
def peq(x, f, gain_db, q=1.0):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return signal.lfilter(b, a, x).astype(np.float32)
def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(x.astype(np.float64) ** 2)) + 1e-12)
def noise(n): return rng.standard_normal(n).astype(np.float32)
def add(buf, x, at, g=1.0):
    i = int(round(at * SR))
    if i >= len(buf): return
    if i < 0: x = x[-i:]; i = 0
    j = min(len(buf), i + len(x)); buf[i:j] += (x[:j - i] * g).astype(np.float32)
def env_ad(n, a, d):
    x = np.arange(n) / SR
    return (np.clip(x / max(a, 1e-4), 0, 1) * np.exp(-np.maximum(0, x - a) / d)).astype(np.float32)
def sweep(f0, f1, dur, shape='geom'):
    n = int(dur * SR); f = np.geomspace(f0, f1, n) if shape == 'geom' else np.linspace(f0, f1, n)
    return np.sin(2 * np.pi * np.cumsum(f) / SR).astype(np.float32)
def compress(x, thr_db=-24, ratio=4.0, att=0.004, rel=0.08, makeup=0.0):
    e = np.abs(x).astype(np.float64); out = np.empty_like(e); a1, r1 = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)); v = 0.0
    for i in range(len(e)):                      # simple peak follower (fast enough at 48 kHz for ~85 s)
        c = e[i]; v = a1 * v + (1 - a1) * c if c > v else r1 * v + (1 - r1) * c; out[i] = v
    lv = 20 * np.log10(out + 1e-9); g = np.where(lv > thr_db, (thr_db - lv) * (1 - 1 / ratio), 0.0) + makeup
    return (x * 10 ** (g / 20)).astype(np.float32)
def wow(x, depth=1.0):
    d = 0.0022 + depth * (0.0011 * np.sin(2 * np.pi * 0.55 * t[:len(x)]) + 0.00022 * np.sin(2 * np.pi * 6.3 * t[:len(x)] + 1.0))
    pos = np.arange(len(x)) - d * SR
    return np.interp(pos, np.arange(len(x)), x).astype(np.float32)

# ---------------------------------------------------------------- voices
# translator: dry, nasal (clothespin-on-the-nose), squashed
v = hp(ru, 170, 3); v = lp(v, 5000, 3)
v = peq(v, 330, -4.5, 0.9); v = peq(v, 1050, 6.5, 1.2); v = peq(v, 2600, 2.5, 1.6)
# hoarse: a little creak (sub-harmonic roughness) and breath that follows the voice
envv = lp(np.abs(ru), 25)
v = v * (1 + 0.13 * np.sin(2 * np.pi * np.cumsum(46 + 6 * lp(noise(N), 3)) / SR)).astype(np.float32)
v = v + bp(noise(N), 2200, 6500) * envv * 0.55
v = np.tanh(v * 2.6) / np.tanh(2.6)
v = compress(v, -26, 4.5, makeup=6.5)
# the 'original': distant, a bit roomy, on worn tape
ir_n = int(0.38 * SR); ir = noise(ir_n) * np.exp(-np.arange(ir_n) / SR / 0.09); ir[0] = 6.0; ir /= np.abs(ir).sum() / 4
o = hp(en, 140); o = lp(o, 6200)
o = signal.fftconvolve(o, ir)[:N].astype(np.float32)
o = wow(o, 1.0)

# ---------------------------------------------------------------- score: lo-fi pad + music-box arpeggio, chord per phrase
NT = {'C': -9, 'C#': -8, 'D': -7, 'Eb': -6, 'E': -5, 'F': -4, 'F#': -3, 'G': -2, 'Ab': -1, 'A': 0, 'Bb': 1, 'B': 2}
def nf(n): return 440.0 * 2 ** ((NT[n[:-1]] + 12 * (int(n[-1]) - 4)) / 12)
CH = {'Dm': ['D3', 'A3', 'F4'], 'Bb': ['Bb2', 'F3', 'D4'], 'F': ['F2', 'C3', 'A3'], 'C': ['C3', 'G3', 'E4'], 'Gm': ['G2', 'D3', 'Bb3'],
      'A': ['A2', 'E3', 'C#4'], 'D': ['D3', 'F#3', 'A3', 'D4']}
PROG = dict(hook='Dm', raq='Bb', sum='F', egy='Gm', bab='A', rom='Dm', hil='Bb', pas='Gm', fin='D')
ids = [k for k in PROG]
starts = [0.0] + [PH[k]['ru0'] - 0.12 for k in ids[1:]]
ends = starts[1:] + [T_STOP]
pad = np.zeros(N, np.float32); bass = np.zeros(N, np.float32); arp = np.zeros(N, np.float32)
for k, a, b in zip(ids, starts, ends):
    notes = CH[PROG[k]]
    a0, a1 = max(0.0, a - 0.3), min(TOTAL, b + 0.6)
    i0, i1 = int(a0 * SR), int(a1 * SR); tt = t[i0:i1] - a0; L = a1 - a0
    env = (np.clip(tt / 0.5, 0, 1) * np.clip((L - tt) / 0.6, 0, 1)) ** 1.4
    seg = np.zeros(i1 - i0, np.float32)
    for nn in notes:
        f = nf(nn)
        for det in (-0.005, 0.0, 0.005):
            ph = 2 * np.pi * f * (1 + det) * tt + rng.uniform(0, 6.28)
            for h in range(1, 7):
                if f * h > 3500: break
                seg += (np.sin(h * ph) / h ** 1.7).astype(np.float32)
    pad[i0:i1] += seg / (len(notes) * 3) * env
    r = nf(notes[0]); r = r / 2 if r > 90 else r
    bass[i0:i1] += (np.sin(2 * np.pi * r * tt) * 0.7).astype(np.float32) * env
def pluck(f, dur=0.9, vel=1.0):
    n = int(dur * SR); x = np.arange(n) / SR
    s = sum(np.sin(2 * np.pi * f * h * x) * np.exp(-x * (3.0 + 2.2 * h)) / h ** 1.1 for h in (1, 2, 3, 4))
    return (s * np.clip(x / 0.003, 0, 1) * vel).astype(np.float32)
BEAT = 60 / 100
tm, kk = starts[1], 0
while tm < ends[-2]:
    k = ids[max(i for i, s in enumerate(starts) if s <= tm)]
    pool = sorted([nf(n) * 2 for n in CH[PROG[k]]] + [nf(n) * 4 for n in CH[PROG[k]][1:]])
    add(arp, pluck(pool[(kk * 2 + kk // 4) % len(pool)], vel=0.6 + 0.3 * rng.random() + (0.2 if kk % 4 == 0 else 0)), tm)
    tm += BEAT / 2; kk += 1
music = lp(pad, 3000) * 0.55 + lp(bass, 400) * 0.25 + lp(arp, 4500) * 0.2
music *= np.clip(t / 0.6, 0, 1) * np.clip((T_STOP - t) / 0.05, 0, 1)
# rewind: the score plays backwards and fast
for rw in [e for e in EV if e['kind'] == 'rewind']:
    ra, rb = int(rw['t'] * SR), int(rw['end'] * SR)
    src = music[max(0, ra - int((rb - ra) * 2.2)):ra][::-1]
    fast = signal.resample(src, rb - ra).astype(np.float32) if len(src) > 10 else np.zeros(rb - ra, np.float32)
    music[ra:rb] = fast * 0.9
music = wow(music, 1.6)
music = lp(music, 5000)

# ---------------------------------------------------------------- sfx
sfx = np.zeros(N, np.float32)
G = dict(boing=0.30, whoosh=0.30, hit=0.55, stamp=0.7, strike=0.18, ding=0.22, pop=0.35, kick=0.5, splash=0.45, glug=0.4,
         scratch=0.45, sting=0.32, buzz=0.16, levelup=0.2, glitch=0.22, tape_start=0.5, clink=0.3, stop=0.6, fire=0.06, pour=0.25, rewind=0.22,
         slurp=0.45, crunch=0.6, brew=0.22, foam=0.3, kaching=0.32, knead=0.3, sigh=0.22, water=0.22, bubbles=0.5, creak=0.3, thud=0.75,
         choir=0.32, clack=0.14)
def s_boing(d=0.5):
    n = int(d * SR); x = np.arange(n) / SR
    f = 210 * (1 + 0.35 * np.sin(2 * np.pi * 13 * x) * np.exp(-x * 4)) * (1 + 0.6 * np.exp(-x * 9))
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(n, 0.004, 0.16)).astype(np.float32)
def s_whoosh(d=0.32):
    n = int(d * SR); x = np.arange(n) / SR; e = np.sin(np.pi * x / d) ** 2
    nz = noise(n); out = np.zeros(n, np.float32)
    for k0 in range(0, n, 512):                                    # band sweeps up then down
        fc = 400 + 2600 * np.sin(np.pi * min(1, k0 / n))
        out[k0:k0 + 512] = bp(nz[k0:k0 + 1024], fc * 0.7, fc * 1.3)[:len(out[k0:k0 + 512])]
    return (out * e * 2.2).astype(np.float32)
def s_kick(d=0.32):
    n = int(d * SR); return (sweep(140, 42, d) * env_ad(n, 0.002, 0.11)).astype(np.float32)
def s_hit():
    n = int(0.4 * SR); return s_kick(0.4) * 0.9 + lp(noise(n), 4000) * env_ad(n, 0.001, 0.05) * 0.6
def s_stamp():
    n = int(0.45 * SR)
    return (sweep(95, 50, 0.45) * env_ad(n, 0.002, 0.09) + lp(noise(n), 2500) * env_ad(n, 0.001, 0.035) * 0.9 +
            bp(noise(n), 900, 2200) * env_ad(n, 0.02, 0.06) * 0.25)
def s_strike():
    n = int(0.28 * SR); x = np.arange(n) / SR
    return bp(noise(n), 1800, 4200) * (0.6 + 0.4 * np.sin(2 * np.pi * 38 * x)) * np.sin(np.pi * x / 0.28) * 2
def s_ding():
    n = int(0.9 * SR); x = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * f * x) * a * np.exp(-x / d) for f, a, d in ((1568, 1, .5), (3951, .4, .25), (2349, .3, .35))).astype(np.float32) * np.clip(x / .002, 0, 1)
def s_pop():
    n = int(0.08 * SR); return sweep(500, 1400, 0.08) * env_ad(n, 0.001, 0.02)
def s_glug():
    out = np.zeros(int(1.0 * SR), np.float32)
    for i, at in enumerate((0.0, 0.16, 0.42, 0.58, 0.75)):
        f0 = 260 + 70 * (i % 2); n = int(0.12 * SR); p = sweep(f0, f0 * 2.1, 0.12) * env_ad(n, 0.003, 0.04)
        j = int(at * SR); out[j:j + n] += p[:len(out) - j]
    return out + lp(noise(len(out)), 600) * env_ad(len(out), 0.01, 0.3) * 0.3
def s_splash():
    n = int(1.6 * SR)
    sp = lp(noise(n), 2200) * env_ad(n, 0.01, 0.3) * 0.8 + lp(noise(n), 400) * env_ad(n, 0.02, 0.5) * 0.6
    for _ in range(14):
        at = rng.uniform(0.2, 1.4); f0 = rng.uniform(300, 900); m = int(0.05 * SR)
        p = sweep(f0, f0 * 1.6, 0.05) * env_ad(m, 0.001, 0.015) * rng.uniform(0.15, 0.35); j = int(at * SR); sp[j:j + m] += p[:n - j]
    return sp
def s_scratch():
    d = 0.42; n = int(d * SR); x = np.arange(n) / SR
    rate = np.sin(2 * np.pi * 7 * x) * (1 - x / d)                      # platter back and forth
    nz = noise(n); out = np.zeros(n, np.float32)
    for k0 in range(0, n, 256):
        fc = 600 + 2400 * abs(rate[k0]); out[k0:k0 + 256] = bp(nz[k0:k0 + 512], fc * 0.6, fc * 1.5)[:len(out[k0:k0 + 256])]
    tone = np.sin(2 * np.pi * np.cumsum(300 + 900 * np.abs(rate)) / SR) * 0.35
    return ((out * 2 + tone) * np.clip(x / 0.01, 0, 1) * np.exp(-x * 2.5)).astype(np.float32)
def saw(f, d):
    n = int(d * SR); x = np.arange(n) / SR
    return sum(np.sin(2 * np.pi * f * h * x) / h for h in range(1, 14) if f * h < 6000).astype(np.float32)
def s_sting():
    out = np.zeros(int(2.4 * SR), np.float32)
    for at, notes, d in ((0.0, ['D3', 'F3', 'A3'], 0.2), (0.24, ['D3', 'F3', 'A3'], 0.2), (0.52, ['C#3', 'E3', 'Bb3'], 1.6)):
        n = int(d * SR); s = sum(saw(nf(m), d) for m in notes) / 3
        s = lp(s, 2400) * env_ad(n, 0.01, d * (0.35 if d < 0.5 else 0.6))
        j = int(at * SR); out[j:j + n] += s[:len(out) - j]
    return out
def s_buzz():
    n = int(0.9 * SR); x = np.arange(n) / SR
    return lp(saw(118, 0.9), 2500) * (0.6 + 0.4 * np.sin(2 * np.pi * 23 * x)) * np.sin(np.pi * x / 0.9) * 0.6
def s_levelup():
    out = np.zeros(int(0.9 * SR), np.float32)
    for i, m in enumerate(['C5', 'E5', 'G5', 'C6']):
        n = int(0.16 * SR); x = np.arange(n) / SR; sq = np.sign(np.sin(2 * np.pi * nf(m) * x)) * env_ad(n, 0.002, 0.07) * 0.5
        j = int(i * 0.08 * SR); out[j:j + n] += sq[:len(out) - j]
    return lp(out, 6000)
def s_glitch(soft=False):
    d = 0.18 if soft else 0.3; n = int(d * SR); x = np.arange(n) / SR
    buzz = np.sign(np.sin(2 * np.pi * 60 * x)) * 0.3 + bp(noise(n), 1500, 7000) * 1.2
    gate = (np.floor(x * 40) % 3 != 0).astype(np.float32)
    return (buzz * gate * np.sin(np.pi * x / d) * (0.55 if soft else 1)).astype(np.float32)
def s_tape_start():
    n = int(1.0 * SR); x = np.arange(n) / SR
    clunk = sweep(120, 55, 0.2) * env_ad(int(0.2 * SR), 0.002, 0.05)
    out = np.zeros(n, np.float32); out[:len(clunk)] += clunk
    out += lp(noise(n), 900) * env_ad(n, 0.05, 0.3) * 0.25
    out += np.sin(2 * np.pi * np.cumsum(np.linspace(180, 420, n)) / SR) * np.sin(np.pi * x / 1.0) * 0.08
    return out
def s_clink():
    out = np.zeros(int(2.4 * SR), np.float32)
    for k, dt in enumerate((0.0, 0.035)):
        n = len(out) - int(dt * SR); x = np.arange(n) / SR
        s = sum(np.sin(2 * np.pi * f * (1 + 0.006 * k) * x) * a * np.exp(-x / d) for f, a, d in ((2240, 1, 1.3), (3390, .6, .8), (5030, .4, .45), (1180, .2, .9)))
        out[int(dt * SR):] += (s * np.clip(x / .0015, 0, 1) * (1 if k == 0 else .6)).astype(np.float32)
    return out
def s_stop():
    n = int(0.5 * SR); return sweep(110, 60, 0.5) * env_ad(n, 0.002, 0.06) + lp(noise(n), 1800) * env_ad(n, 0.001, 0.04)
def s_fire(d):
    n = int(d * SR); f = lp(noise(n), 300) * 0.6
    for _ in range(int(d * 16)):
        j = int(rng.uniform(0, d) * SR); m = int(rng.uniform(0.002, 0.01) * SR)
        c = hp(noise(m), 1500) * np.exp(-np.arange(m) / (m / 4)) * rng.uniform(0.6, 2.5); f[j:j + m] += c[:n - j]
    return f * np.clip(np.arange(n) / SR / 0.4, 0, 1) * np.clip((d - np.arange(n) / SR) / 0.4, 0, 1)
def s_pour(d):
    n = int(d * SR); f_, t_, Z = signal.stft(noise(n), SR, nperseg=1024)
    fc = 380 * (1 + 3.2 * np.clip(t_ / max(0.1, d - 0.4), 0, 1))
    Gm = np.exp(-0.5 * ((f_[:, None] - fc[None, :]) / (fc[None, :] * 0.18)) ** 2) + 0.15 * (f_[:, None] > 3000)
    _, y = signal.istft(Z * Gm, SR, nperseg=1024); y = y[:n].astype(np.float32)
    return y * np.clip(np.arange(n) / SR / 0.15, 0, 1) * np.clip((d - np.arange(n) / SR) / 0.4, 0, 1) * 3
def s_rewind(d):
    n = int(d * SR); x = np.arange(n) / SR
    whine = np.sin(2 * np.pi * np.cumsum(900 + 1800 * x / d + 80 * np.sin(2 * np.pi * 9 * x)) / SR) * 0.35
    chatter = bp(noise(n), 2000, 6000) * (0.5 + 0.5 * (np.sin(2 * np.pi * 31 * x) > 0)) * 0.6
    return ((whine + chatter) * np.clip(x / 0.08, 0, 1) * np.clip((d - x) / 0.05, 0, 1)).astype(np.float32)

def bloop(f0, d=0.07, up=2.2):
    n = int(d * SR); return sweep(f0, f0 * up, d) * env_ad(n, 0.002, d * 0.35)
def s_slurp(d):                    # through a straw: gurgling band of noise that climbs, then the empty-straw rattle
    n = int(d * SR); x = np.arange(n) / SR; nz = noise(n); out = np.zeros(n, np.float32)
    for k0 in range(0, n, 384):
        fc = 350 + 1700 * (k0 / n) ** 1.5; out[k0:k0 + 384] = bp(nz[k0:k0 + 768], fc * 0.6, fc * 1.6)[:len(out[k0:k0 + 384])]
    gate = 0.5 + 0.5 * np.sign(np.sin(2 * np.pi * np.cumsum(17 + 9 * rng.random(n)) / SR))
    out = out * (0.4 + 0.6 * gate) * np.clip(x / 0.04, 0, 1) * np.clip((d - x) / 0.05, 0, 1) * 2.5
    tail = np.zeros(int(0.35 * SR), np.float32)
    for i in range(5): add(tail, bloop(rng.uniform(500, 900), 0.05, 1.6) * 0.5, i * 0.06)
    return np.concatenate([out, tail + bp(noise(len(tail)), 2500, 6000) * env_ad(len(tail), 0.005, 0.08) * 0.6])
def s_crunch():                    # crust breaking: dense crackles + a soft jaw thump
    n = int(0.32 * SR); out = lp(noise(n), 300) * env_ad(n, 0.002, 0.04) * 0.6
    for _ in range(26):
        j = int(rng.uniform(0, 0.22) * SR); m = int(rng.uniform(0.002, 0.012) * SR)
        out[j:j + m] += (hp(noise(m), 1400) * np.exp(-np.arange(m) / (m / 3)) * rng.uniform(0.4, 1.4))[:n - j]
    return out
def s_brew(d):                     # porridge-like bubbling
    n = int(d * SR); out = lp(noise(n), 250) * 0.25
    for _ in range(int(d * 14)): add(out, bloop(rng.uniform(140, 420), rng.uniform(0.04, 0.09)) * rng.uniform(0.3, 0.9), rng.uniform(0, d - 0.1))
    return out * np.clip(np.arange(n) / SR / 0.4, 0, 1)
def s_foam():                      # fizz of a rising head
    n = int(1.4 * SR); out = hp(noise(n), 3500) * 0.3
    for _ in range(220):
        j = int(rng.uniform(0, 1.3) * SR); m = int(0.0015 * SR); out[j:j + m] += hp(noise(m), 5000) * rng.uniform(0.3, 1.0)
    return out * env_ad(n, 0.04, 0.5)
def s_kaching():
    n = int(1.0 * SR); x = np.arange(n) / SR
    bell = sum(np.sin(2 * np.pi * f * x) * a * np.exp(-x / dd) for f, a, dd in ((2093, 1, .35), (2637, .8, .3), (4186, .3, .2)))
    bell = np.where(x > 0.09, np.roll(bell, int(0.09 * SR)), bell * (x < 0.09))
    clunk = np.zeros(n); m = int(0.08 * SR); clunk[:m] = (lp(noise(m), 1500) * env_ad(m, 0.001, 0.02))
    return (bell * 0.6 + clunk).astype(np.float32)
def s_knead(d, hz):                # sped-up work: thumps of dough on stone
    n = int(d * SR); out = np.zeros(n, np.float32); k = 0; tt = 0.0
    while tt < d - 0.05:
        m = int(0.09 * SR); th = sweep(110, 60, 0.09) * env_ad(m, 0.001, 0.025) + lp(noise(m), 900) * env_ad(m, 0.001, 0.02) * 0.6
        add(out, th * (1.0 if k % 2 == 0 else 0.7), tt); tt += 1 / hz / 2; k += 1
    return out
def s_sigh():                      # three tired men exhale
    n = int(0.8 * SR); x = np.arange(n) / SR
    br = bp(noise(n), 500, 1800) * np.sin(np.pi * np.clip(x / 0.8, 0, 1)) ** 1.5
    return br.astype(np.float32)
def s_water(d):                    # rising river: low rush + sparse bubbles
    n = int(d * SR); x = np.arange(n) / SR
    out = lp(noise(n), 500) * (0.3 + 0.7 * np.clip(x / max(d * 0.6, 0.1), 0, 1)) * 0.6
    for _ in range(int(d * 6)): add(out, bloop(rng.uniform(180, 380), 0.08) * 0.5, rng.uniform(0, d - 0.1))
    return out * np.clip((d - x) / 0.3, 0, 1)
def s_bubbles(d):                  # the drowned man says 'bool'
    out = np.zeros(int((d + 0.3) * SR), np.float32)
    for i, at in enumerate(np.arange(0, d, 0.16)):
        add(out, bloop(150 + 30 * (i % 3) + rng.uniform(-10, 10), 0.11, 2.6) * (1 - 0.5 * at / d), at)
    return lp(out, 2500)
def s_creak():
    d = 0.45; n = int(d * SR); x = np.arange(n) / SR
    f = 80 + 30 * np.sin(2 * np.pi * 3 * x) + 8 * lp(noise(n), 40)
    return (bp(saw(1, d) * 0 + np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)), 500, 2200) * np.sin(np.pi * x / d)).astype(np.float32)
def s_thud():                      # a bronze soldier hits the floor
    n = int(1.6 * SR); x = np.arange(n) / SR
    boom = sweep(90, 38, 0.5)
    boom = np.pad(boom, (0, n - len(boom))) * env_ad(n, 0.002, 0.18)
    clang = sum(np.sin(2 * np.pi * f * x) * a * np.exp(-x / dd) for f, a, dd in ((310, .5, .5), (873, .35, .35), (1460, .25, .22), (2210, .15, .15)))
    rattle = np.zeros(n, np.float32)
    for at in (0.16, 0.27, 0.34):
        m = int(0.06 * SR); add(rattle, bp(noise(m), 800, 3000) * env_ad(m, 0.001, 0.015) * 0.5, at)
    return (boom * 1.2 + clang * 0.5 + rattle + lp(noise(n), 1200) * env_ad(n, 0.001, 0.05) * 0.5).astype(np.float32)
def s_choir():                     # 'aaah' — divine revelation
    d = 1.6; n = int(d * SR); x = np.arange(n) / SR; out = np.zeros(n, np.float32)
    for m in ('D4', 'F#4', 'A4', 'D5'):
        for det in (-0.004, 0.004):
            f = nf(m) * (1 + det) * (1 + 0.006 * np.sin(2 * np.pi * 5.2 * x + rng.uniform(0, 6)))
            out += sum(np.sin(2 * np.pi * np.cumsum(f * h) / SR) / h for h in range(1, 12) if nf(m) * h < 7000).astype(np.float32)
    out = bp(out, 600, 1400) + bp(out, 2300, 3200) * 0.4
    return (out * np.clip(x / 0.15, 0, 1) * np.exp(-np.maximum(0, x - 0.5) / 0.5)).astype(np.float32)
def s_clack():                     # the cut-out jaw shuts
    n = int(0.03 * SR); return bp(noise(n), 1800, 4200) * env_ad(n, 0.0005, 0.006) + sweep(900, 600, 0.03) * env_ad(n, 0.0005, 0.008) * 0.4

for e in EV:
    k, at = e['kind'], e['t']
    if k == 'boing': x = s_boing()
    elif k == 'whoosh': x = s_whoosh()
    elif k == 'hit': x = s_hit()
    elif k == 'stamp': x = s_stamp()
    elif k == 'strike': x = s_strike()
    elif k == 'ding': x = s_ding()
    elif k == 'pop': x = s_pop()
    elif k == 'kick': x = s_kick()
    elif k == 'splash': x = s_splash()
    elif k == 'glug': x = s_glug()
    elif k == 'scratch': x = s_scratch()
    elif k == 'sting': x = s_sting()
    elif k == 'buzz': x = s_buzz()
    elif k == 'levelup': x = s_levelup()
    elif k == 'glitch': x = s_glitch(bool(e.get('soft')))
    elif k == 'tape_start': x = s_tape_start()
    elif k == 'clink': x = s_clink()
    elif k == 'stop': x = s_stop()
    elif k == 'fire': x = s_fire(e['end'] - at)
    elif k == 'pour': x = s_pour(e['end'] - at + 0.5)
    elif k == 'rewind': x = s_rewind(e['end'] - at)
    elif k == 'slurp': x = s_slurp(e.get('dur', 0.5))
    elif k == 'crunch': x = s_crunch()
    elif k == 'brew': x = s_brew(e['end'] - at + 0.6)
    elif k == 'foam': x = s_foam()
    elif k == 'kaching': x = s_kaching()
    elif k == 'knead': x = s_knead(e['end'] - at, e.get('hz', 3))
    elif k == 'sigh': x = s_sigh()
    elif k == 'water': x = s_water(e['end'] - at)
    elif k == 'bubbles': x = s_bubbles(e.get('dur', 1.2))
    elif k == 'creak': x = s_creak()
    elif k == 'thud': x = s_thud()
    elif k == 'choir': x = s_choir()
    elif k == 'clack': x = s_clack()
    else: print('unknown event', k); continue
    x = x / (np.abs(x).max() + 1e-9)
    add(sfx, x, at, G[k])

# ---------------------------------------------------------------- tape bed: hiss + hum, gone on STOP (blue screen hum only)
hiss = hp(lp(noise(N), 9000), 1800) * 0.5 + lp(noise(N), 300) * 0.15
hum = (np.sin(2 * np.pi * 50 * t) + 0.3 * np.sin(2 * np.pi * 150 * t)).astype(np.float32)
on = (t < T_STOP).astype(np.float32); on = lp(on, 30)

# ---------------------------------------------------------------- levels (relative to the translator)
ref = rms_db(v[np.abs(v) > 1e-3])
def at_level(x, rel_db):
    m = np.abs(x) > 1e-4
    return x * 10 ** ((ref + rel_db - rms_db(x[m] if m.any() else x)) / 20)
o_l = at_level(o, -13.5)
mu = at_level(music, -19.0)
hiss_l = hiss / (np.sqrt(np.mean(hiss ** 2)) + 1e-9) * 10 ** ((ref - 36) / 20) * on
hum_l = hum / np.sqrt(np.mean(hum ** 2)) * 10 ** ((ref - 44) / 20)
sfx_l = sfx * 10 ** ((ref + 2 - rms_db(v)) / 20) * 0.5
mix = v + o_l + mu + hiss_l + hum_l + sfx_l
pk = np.abs(mix).max()
if pk > 0.97: mix *= 0.97 / pk
sf.write(B / 'work/mix_vhs.wav', mix.astype(np.float32), SR, subtype='PCM_16')
print(f'mix {TOTAL:.2f}s  ru {ref:.1f} dB  en {rms_db(o_l[np.abs(o_l) > 1e-4]):.1f}  music {rms_db(mu):.1f}  peak {20 * np.log10(np.abs(mix).max()):.1f} dBFS')
