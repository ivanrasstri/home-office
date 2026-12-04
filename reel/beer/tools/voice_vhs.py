"""VHS-translation voice tracks: Russian 'translator' (Piper, per phrase, word timings) over a quiet English 'original'.
The English line starts ~0.5 s before its Russian translation, like single-voice VHS dubs.
usage: python3 -I tools/voice_vhs.py BEER_DIR [--voice dmitri] [--rate +10%]
-> work/ru.wav, work/en.wav (48 kHz mono, dry), work/words.json (global timings, phrase index), work/phrases_t.json"""
import argparse, json, os, subprocess, sys
from pathlib import Path
import numpy as np
import soundfile as sf

ap = argparse.ArgumentParser()
ap.add_argument('B'); ap.add_argument('--voice', default='dmitri'); ap.add_argument('--rate', default='+4%')
ap.add_argument('--en-voice', default='work/piper_en/en_US-ryan-high.onnx')
ap.add_argument('--lead-en', type=float, default=0.5); ap.add_argument('--gap', type=float, default=0.22)
ap.add_argument('--pitch', type=float, default=-1.2, help='semitones; the voice is synthesised faster and slowed down by resampling, so timbre drops and tempo stays at --rate')
a = ap.parse_args()
HERE = Path(__file__).resolve().parent.parent
def here(name, B):          # project file: next to the tools/ folder if present, else in the work dir
    return HERE / name if (HERE / name).exists() else B / name
B = Path(a.B)
SAY = '/home/user/home-office/reel/tts/say.py'
SR = 48000
phr = json.load(open(here('phrases.json', B)))
tmp = B / 'work/ph'; tmp.mkdir(parents=True, exist_ok=True)

import hashlib
LEXH = hashlib.md5(here('lexicon_beer.json', B).read_bytes()).hexdigest()[:8]
STRETCH = 2 ** (-a.pitch / 12)                     # >1 when the pitch goes down
SYN_RATE = f"{((1 + float(a.rate.strip('%')) / 100) * STRETCH - 1) * 100:+.0f}%"
ru_parts = []
for i, p in enumerate(phr):
    tf = tmp / f'{i:02d}.txt'; tf.write_text(p['ru'], encoding='utf-8')
    wv, wj = tmp / f'{i:02d}.wav', tmp / f'{i:02d}.json'
    if not wv.exists() or json.loads(wj.read_text()).get('_text') != p['ru'] + a.voice + SYN_RATE + LEXH:
        r = subprocess.run([sys.executable, SAY, '--text-file', str(tf), '--out', str(wv), '--words', str(wj), '--voice', a.voice,
                            '--rate', SYN_RATE, '--lead', '0.05', '--lexicon', str(here('lexicon_beer.json', B)), '--models-dir', str(B / 'work/piper'),
                            '--timing', 'engine'], capture_output=True, text=True, env=dict(os.environ, HF_HUB_OFFLINE='1'))
        if r.returncode:
            print(r.stderr[-2000:]); raise SystemExit(f'say.py failed on phrase {i}')
        j = json.loads(wj.read_text()); j['_text'] = p['ru'] + a.voice + SYN_RATE + LEXH; wj.write_text(json.dumps(j, ensure_ascii=False))
    x, sr = sf.read(wv, dtype='float32'); assert sr == SR
    ws = json.loads(wj.read_text())['words']
    if abs(STRETCH - 1) > 1e-3:                      # slow down by resampling: lower pitch and formants, timings scale
        from scipy.signal import resample_poly
        up = int(round(STRETCH * 1000)); x = resample_poly(x, up, 1000).astype(np.float32)
        ws = [dict(w, start=round(w['start'] * STRETCH, 3), end=round(w['end'] * STRETCH, 3)) for w in ws]
    ru_parts.append((x, ws))

from piper import PiperVoice
from piper.config import SynthesisConfig
ev = PiperVoice.load(str(B / a.en_voice))
def en_tts(text):
    if not text: return np.zeros(0, np.float32)
    parts = [c.audio_int16_array for c in ev.synthesize(text, syn_config=SynthesisConfig(length_scale=1.0))]
    sr = ev.config.sample_rate
    y = np.concatenate(parts).astype(np.float32) / 32768
    from scipy.signal import resample_poly
    y = resample_poly(y, SR, sr).astype(np.float32)
    nz = np.where(np.abs(y) > 0.01)[0]
    return y[nz[0]:nz[-1] + 1] if len(nz) else y

timeline, words = [], []
t = 0.55   # first Russian line; English starts before it
for i, (p, (x, ws)) in enumerate(zip(phr, ru_parts)):
    ru0 = t
    en = en_tts(p['en'])
    en0 = max(0.0, ru0 - a.lead_en)
    ru1 = ru0 + len(x) / SR
    timeline.append(dict(id=p['id'], ru0=round(ru0, 3), ru1=round(ru1, 3), en0=round(en0, 3), en1=round(en0 + len(en) / SR, 3), x=x, en=en))
    for w in ws:
        w2 = dict(w); w2['start'] = round(w['start'] + ru0, 3); w2['end'] = round(w['end'] + ru0, 3); w2['phrase'] = i; w2['pid'] = p['id']
        words.append(w2)
    t = ru1 + max(a.gap, float(p.get('pause', a.gap)))
total = t + 1.6
N = int(total * SR)
ru, en = np.zeros(N, np.float32), np.zeros(N, np.float32)
for tl in timeline:
    i0 = int(tl['ru0'] * SR); ru[i0:i0 + len(tl['x'])] += tl['x']
    j0 = int(tl['en0'] * SR); en[j0:j0 + len(tl['en'])] += tl['en'][:max(0, N - j0)]
sf.write(B / 'work/ru.wav', ru, SR); sf.write(B / 'work/en.wav', en, SR)
for i, w in enumerate(words): w['i'] = i
json.dump({'words': words}, open(B / 'work/words.json', 'w'), ensure_ascii=False, indent=1)
json.dump([{k: v for k, v in tl.items() if k not in ('x', 'en')} for tl in timeline] + [{'id': 'end', 'total': round(total, 3)}],
          open(B / 'work/phrases_t.json', 'w'), ensure_ascii=False, indent=1)
for tl in timeline: print(f"{tl['id']:5s} en {tl['en0']:6.2f}-{tl['en1']:6.2f}  ru {tl['ru0']:6.2f}-{tl['ru1']:6.2f}")
print(f'total {total:.2f} s, {len(words)} words')
