#!/usr/bin/env python3
"""onsets.py — for words that follow a pause (gap >= 0.12 s in words.json), find the real speech onset
from the audio energy (10 ms RMS, threshold relative to speech level) and compare with the caption time."""
import json, subprocess, sys
import numpy as np
media, words = sys.argv[1], sys.argv[2]
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", media, "-map", "0:a:0", "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                     check=True, capture_output=True).stdout
x = np.frombuffer(raw, dtype=np.float32)
hop = 160
n = len(x) // hop
rms = np.sqrt(np.mean(x[:n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
db = 20 * np.log10(rms)
speech = np.percentile(db, 90)
thr = speech - 30
W = json.load(open(words, encoding="utf-8"))
print(f"speech level (p90) {speech:.1f} dBFS, onset threshold {thr:.1f} dBFS")
rows = []
for i in range(1, len(W)):
    gap = W[i]["start"] - W[i - 1]["end"]
    if gap < 0.12:
        continue
    a = int((W[i - 1]["end"] - 0.02) * 100); b = int((W[i]["start"] + 0.45) * 100)
    seg = db[a:b]
    # silence floor inside the gap, then first frame that rises above threshold and stays for 30 ms
    on = None
    for k in range(len(seg) - 3):
        if (seg[k:k + 3] > thr).all() and k > 0 and (seg[max(0, k - 5):k] < thr).any():
            # skip the tail of previous word: require we passed through silence
            on = (a + k) / 100.0
            if on > W[i - 1]["end"] + 0.03:
                break
            on = None
    rows.append((W[i]["word"], W[i - 1]["end"], W[i]["start"], on, gap))
for w, pe, s, on, gap in rows:
    d = (s - on) if on is not None else float('nan')
    print(f"  {w:14s} prev.end {pe:6.3f}  caption {s:6.3f}  energy onset {on if on is not None else float('nan'):6.3f}  caption-onset {d:+.3f}  gap {gap:.2f}")
