"""Score + sound design for the beer reel: ambient pad, harp arpeggio, pour/fizz on liquid transitions, fire, splash,
glass filling, projector clicks in the montage, a glass clink at the end. Mixed under the voice with ducking.
usage: python3 -I tools/music.py BEER_DIR   -> work/music.wav, work/mix.wav"""
import json, sys
from pathlib import Path
import numpy as np
import soundfile as sf
from scipy import signal

B = Path(sys.argv[1])
SR = 48000
voice, vsr = sf.read(B / 'work/voice.wav', dtype='float32')
if voice.ndim > 1: voice = voice.mean(1)
if vsr != SR:
    voice = signal.resample_poly(voice, SR, vsr).astype(np.float32)
TAIL = 1.6
N = len(voice) + int(TAIL * SR)
DUR = N / SR
rng = np.random.default_rng(11)
t = np.arange(N) / SR

spec = json.load(open(B / 'scenes.json'))
words = json.load(open(B / 'work/words.json'))['words']
def W(word, n=1):
    k = 0
    for w in words:
        if w['word'].lower().replace('ё', 'е') == word.lower():
            k += 1
            if k == n: return w['start']
    raise KeyError(word)
starts, tt = [], 0.0
for s in spec['scenes']:
    starts.append((tt, s['params'].get('trans', {}).get('type', 'pour'), s['params']))
    if s['duration'] != 'end': tt += s['duration']

def nf(f):  # note name -> Hz
    names = {'C': -9, 'C#': -8, 'Db': -8, 'D': -7, 'Eb': -6, 'E': -5, 'F': -4, 'F#': -3, 'G': -2, 'Ab': -1, 'A': 0, 'Bb': 1, 'B': 2}
    n, o = f[:-1], int(f[-1])
    return 440.0 * 2 ** ((names[n] + 12 * (o - 4)) / 12)

def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype='band', fs=SR, output='sos'); return signal.sosfilt(sos, x)
def lp(x, f, order=2):
    sos = signal.butter(order, f, btype='low', fs=SR, output='sos'); return signal.sosfilt(sos, x)
def hp(x, f, order=2):
    sos = signal.butter(order, f, btype='high', fs=SR, output='sos'); return signal.sosfilt(sos, x)

def add(buf, x, at):
    i = int(at * SR)
    if i >= len(buf): return
    j = min(len(buf), i + len(x))
    if i < 0: x = x[-i:]; i = 0
    buf[i:j] += x[:j - i]

# ---------------- pad ----------------
CH = [(0.0, ['D3', 'A3', 'E4', 'F4']), (2.07, ['D2', 'D3', 'F3', 'A3']), (10.63, ['Bb2', 'F3', 'D4']), (14.43, ['G2', 'D3', 'Bb3']),
      (17.30, ['F2', 'C3', 'A3']), (20.0, ['A2', 'D3', 'E3', 'A3']), (24.33, ['D3', 'F3', 'A3']), (26.87, ['Bb2', 'D3', 'F3']),
      (28.89, ['A2', 'F3', 'C4']), (33.59, ['G2', 'Bb3', 'D4']), (37.6, ['C3', 'G3', 'E4']), (41.18, ['F2', 'A3', 'C4', 'E4']),
      (45.38, ['D3', 'A3', 'F4']), (48.32, ['Bb2', 'F3', 'D4']), (50.10, ['G2', 'D3', 'Bb3']), (51.80, ['C3', 'G3', 'E4']),
      (55.55, ['A2', 'E3', 'C#4']), (56.97, ['A2', 'E3', 'G3', 'C#4']), (58.28, ['D3', 'F#3', 'A3', 'D4', 'F#4'])]
pad = np.zeros(N, np.float32)
bass = np.zeros(N, np.float32)
for ci, (t0, notes) in enumerate(CH):
    t1 = CH[ci + 1][0] if ci + 1 < len(CH) else DUR
    a0, a1 = max(0, t0 - 0.6), min(DUR, t1 + 1.0)
    i0, i1 = int(a0 * SR), int(a1 * SR)
    tt_ = t[i0:i1] - a0
    L = a1 - a0
    env = np.clip(tt_ / 1.0, 0, 1) * np.clip((L - tt_) / 1.2, 0, 1)
    env = env ** 1.5
    seg = np.zeros(i1 - i0, np.float32)
    for nn in notes:
        f = nf(nn)
        for det in (-0.004, 0.0, 0.004):
            ff = f * (1 + det)
            vib = 1 + 0.002 * np.sin(2 * np.pi * (0.2 + det * 30) * tt_)
            ph = 2 * np.pi * ff * np.cumsum(vib) / SR + rng.uniform(0, 6.28)
            for h in range(1, 9):
                if ff * h > 4000: break
                seg += (np.sin(h * ph) / h ** 1.8).astype(np.float32)
    seg /= max(1, len(notes)) * 3
    pad[i0:i1] += seg * env
    root = nf(notes[0]) / 2 if nf(notes[0]) > 70 else nf(notes[0])
    bass[i0:i1] += (np.sin(2 * np.pi * root * tt_) * 0.6 + np.sin(4 * np.pi * root * tt_) * 0.15).astype(np.float32) * env
pad = lp(pad, 2600)
# slow breathing
pad *= (0.85 + 0.15 * np.sin(2 * np.pi * t / 7.3)).astype(np.float32)

# ---------------- harp arpeggio ----------------
def pluck(f, dur=1.6, vel=1.0):
    n = int(dur * SR); x = np.arange(n) / SR
    s = np.zeros(n, np.float32)
    for h in range(1, 7):
        s += (np.sin(2 * np.pi * f * h * x) * np.exp(-x * (2.2 + 1.8 * h)) / h ** 1.2).astype(np.float32)
    s *= np.clip(x / 0.004, 0, 1)
    return s * vel
arp = np.zeros(N, np.float32)
BEAT = 60 / 96
def chord_at(tm):
    c = CH[0][1]
    for t0, notes in CH:
        if tm >= t0: c = notes
    return c
tm = 10.63
k = 0
while tm < 56.9:
    dens = 2 if tm < 33.6 else 1          # quarter notes early, eighths from 1516
    notes = chord_at(tm)
    pool = [nf(n) * 2 for n in notes] + [nf(n) * 4 for n in notes[1:]]
    pool = sorted(pool)
    f = pool[(k * 2 + (k // 4)) % len(pool)]
    vel = 0.55 + 0.25 * rng.random() + (0.2 if k % 4 == 0 else 0)
    if not (17.0 < tm < 17.5):
        add(arp, pluck(f, vel=vel), tm)
    tm += BEAT / 2 * dens
    k += 1
# final shimmer arpeggio
for i, nn in enumerate(['D4', 'F#4', 'A4', 'D5', 'F#5', 'A5']):
    add(arp, pluck(nf(nn), dur=2.5, vel=0.7), 58.3 + i * 0.09)
arp = lp(arp, 5000)

# ---------------- sfx ----------------
sfx = np.zeros(N, np.float32)
def noise(n): return rng.standard_normal(n).astype(np.float32)
def env_ad(n, a, d):
    x = np.arange(n) / SR
    return (np.clip(x / a, 0, 1) * np.exp(-np.maximum(0, x - a) / d)).astype(np.float32)
def pop(f0, f1, dur=0.03, vel=1.0):
    n = int(dur * SR); x = np.arange(n) / SR
    f = np.geomspace(f0, f1, n)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / (dur / 3)) * vel).astype(np.float32)

for (ts, ty, p) in starts:
    if ts <= 0.01: continue
    if ty == 'pour':
        n = int(1.1 * SR); x = np.arange(n) / SR
        e = np.sin(np.pi * np.clip(x / 1.1, 0, 1)) ** 1.5
        fizz = hp(bp(noise(n), 2500, 9000), 2000) * e * 0.10
        glug = np.sin(2 * np.pi * np.cumsum(np.linspace(150, 95, n)) / SR) * (0.5 + 0.5 * np.sin(2 * np.pi * 11 * x)) * e * 0.10
        s = (fizz + glug).astype(np.float32)
        for _ in range(26):
            at = rng.uniform(0.05, 1.0)
            f0 = rng.uniform(700, 2400)
            pp = pop(f0, f0 * rng.uniform(1.3, 1.9), rng.uniform(0.012, 0.035), rng.uniform(0.04, 0.12))
            i = int(at * SR); s[i:i + len(pp)] += pp[:max(0, n - i)]
        add(sfx, s, ts - 0.12)
    elif ty == 'flash':
        n = int(0.5 * SR); x = np.arange(n) / SR
        e = (np.clip(x / 0.28, 0, 1) ** 2) * np.exp(-np.maximum(0, x - 0.28) / 0.06)
        s = hp(noise(n), 3500) * e * 0.07
        add(sfx, s.astype(np.float32), ts - 0.26)
    elif ty == 'ink':
        n = int(0.9 * SR); x = np.arange(n) / SR
        e = np.sin(np.pi * x / 0.9) ** 2
        s = lp(noise(n), 900) * e * 0.12
        add(sfx, s.astype(np.float32), ts - 0.2)

# fire crackle in the cave
fs0, fs1 = starts[1][0], starts[3][0]
nfire = int((fs1 - fs0 + 0.5) * SR)
fire = lp(noise(nfire), 300) * 0.05
for _ in range(int((fs1 - fs0) * 16)):
    at = rng.uniform(0, fs1 - fs0)
    n = int(rng.uniform(0.002, 0.01) * SR)
    c = hp(noise(n), 1500) * np.exp(-np.arange(n) / (n / 4)) * rng.uniform(0.05, 0.25)
    i = int(at * SR); fire[i:i + n] += c[:max(0, nfire - i)]
fe = np.clip(np.arange(nfire) / SR / 0.6, 0, 1) * np.clip((nfire / SR - np.arange(nfire) / SR) / 0.6, 0, 1)
add(sfx, (fire * fe).astype(np.float32), fs0)

# splash + sinking bubbles at «бросали в воду»
ts = W('бросали') + 0.15
n = int(1.8 * SR); x = np.arange(n) / SR
sp = lp(noise(n), 2200) * env_ad(n, 0.01, 0.35) * 0.35 + lp(noise(n), 400) * env_ad(n, 0.02, 0.6) * 0.3
sp = sp.astype(np.float32)
for _ in range(18):
    at = rng.uniform(0.2, 1.6); f0 = rng.uniform(300, 900)
    pp = pop(f0, f0 * 1.6, 0.05, rng.uniform(0.05, 0.12)); i = int(at * SR); sp[i:i + len(pp)] += pp[:max(0, n - i)]
add(sfx, sp, ts)

# lager pouring into the glass: resonance rises as it fills
t_from, t_to = W('сварили'), W('лагер') + 0.9
n = int((t_to - t_from + 0.6) * SR)
nz = noise(n)
f_, t_, Z = signal.stft(nz, SR, nperseg=1024)
prog = np.clip(t_ / (t_to - t_from), 0, 1)
fc = 380 * (1 + 3.2 * prog)
G = np.exp(-0.5 * ((f_[:, None] - fc[None, :]) / (fc[None, :] * 0.18)) ** 2) + 0.15 * (f_[:, None] > 3000)
_, pour = signal.istft(Z * G, SR, nperseg=1024)
pour = pour[:n].astype(np.float32)
pe = np.clip(np.arange(n) / SR / 0.15, 0, 1) * np.clip(((n / SR) - np.arange(n) / SR) / 0.5, 0, 1)
add(sfx, pour * pe * 0.22, t_from)

# projector clicks in the montage
mont = [s for s in starts if s[1] == 'cut' and s[0] > 50]
for (ts, _, _) in mont:
    n = int(0.012 * SR)
    c = hp(noise(n), 2500) * np.exp(-np.arange(n) / (n / 5)) * 0.16
    add(sfx, c.astype(np.float32), ts)

# glass clink on the final title
tc = W('тринадцать') + 0.02
for k2, dt in enumerate((0.0, 0.035)):
    n = int(2.6 * SR); x = np.arange(n) / SR
    s = np.zeros(n, np.float32)
    for f, a, d in ((2240, 1.0, 1.4), (3390, 0.6, 0.9), (5030, 0.4, 0.5), (6210, 0.25, 0.35), (1180, 0.2, 1.0)):
        ff = f * (1 + 0.006 * k2)
        s += (np.sin(2 * np.pi * ff * x) * a * np.exp(-x / d)).astype(np.float32)
    s *= np.clip(x / 0.0015, 0, 1) * (0.11 if k2 == 0 else 0.07)
    add(sfx, s, tc + dt)

# ---------------- mix ----------------
music = pad * 0.55 + bass * 0.22 + arp * 0.16
# arrival: lift at the montage, bloom at the end
lift = np.ones(N, np.float32)
m0 = starts[[i for i, s in enumerate(starts) if s[1] == 'cut' and s[0] > 50][0]][0] if mont else 57
lift *= 1 + 0.5 * np.clip((t - m0 + 0.5) / 1.5, 0, 1)
music *= lift
# fade in/out
music *= np.clip(t / 0.8, 0, 1) * np.clip((DUR - t) / 1.2, 0, 1)

# duck under the voice
vpad = np.zeros(N, np.float32); vpad[:len(voice)] = voice
envv = np.sqrt(lp(vpad ** 2, 8) .clip(0))
envv = envv / (envv.max() + 1e-9)
duck = 1 - 0.45 * np.clip(envv * 4, 0, 1)
music *= duck

def rms_db(x): return 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-12)
# music ~18 dB under the voice (RMS over the voiced part)
target = rms_db(voice) - 16.5
music *= 10 ** ((target - rms_db(music)) / 20)
bed = music + sfx * (10 ** ((rms_db(voice) - 10 - rms_db(sfx[np.abs(sfx) > 1e-4] if np.any(np.abs(sfx) > 1e-4) else sfx)) / 20) * 0.6)
sf.write(B / 'work/music.wav', bed.astype(np.float32), SR)
mix = vpad + bed
pk = np.abs(mix).max()
if pk > 0.98: mix *= 0.98 / pk
sf.write(B / 'work/mix.wav', mix.astype(np.float32), SR, subtype='PCM_16')
print(f'mix {DUR:.2f}s voice {rms_db(voice):.1f} dBFS music {rms_db(music):.1f} dBFS peak {20*np.log10(np.abs(mix).max()):.1f} dBFS')
