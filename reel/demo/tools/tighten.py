#!/usr/bin/env python3
"""tighten.py — укорачивает паузы между словами в готовой озвучке и сдвигает тайминги слов.

Для темпа «без воздуха», как в разобранном рилсе (средняя пауза 0,27 с, максимум 0,46 с).
Режется середина каждой паузы длиннее --max-gap (с плавной склейкой 12 мс), речь не трогается.

  python3 tighten.py voice_in.wav words_in.json --out voice.wav --words-out words_full.json --max-gap 0.30
"""
import argparse, json, subprocess, wave
import numpy as np

SR = 48000

def read(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()

def write(path, x):
    with wave.open(path, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(np.clip(np.round(x * 32767), -32768, 32767).astype(np.int16).tobytes())

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("wav"); ap.add_argument("words")
    ap.add_argument("--out", required=True); ap.add_argument("--words-out", required=True)
    ap.add_argument("--max-gap", type=float, default=0.30, help="паузы длиннее этого (с) укорачиваются до него")
    ap.add_argument("--xfade", type=float, default=0.012)
    a = ap.parse_args()
    x = read(a.wav)
    j = json.load(open(a.words, encoding="utf-8"))
    W = j["words"]
    cuts = []  # (start_sample, end_sample) to remove, inside pauses
    for p, q in zip(W, W[1:]):
        gap = q["start"] - p["end"]
        if gap > a.max_gap + 0.02:
            remove = gap - a.max_gap
            mid = (p["end"] + q["start"]) / 2
            s0, s1 = mid - remove / 2, mid + remove / 2
            cuts.append((int(round(s0 * SR)), int(round(s1 * SR)), q["i"], remove))
    xf = int(a.xfade * SR)
    out, pos = [], 0
    for s0, s1, _, _ in cuts:
        seg = x[pos:s0].copy()
        out.append(seg)
        pos = s1
    out.append(x[pos:])
    # crossfade the joints (they are inside silence, so this only removes clicks)
    y = out[0]
    for seg in out[1:]:
        if len(y) > xf and len(seg) > xf:
            ramp = np.linspace(0, 1, xf, dtype=np.float32)
            joint = y[-xf:] * (1 - ramp) + seg[:xf] * ramp
            y = np.concatenate([y[:-xf], joint, seg[xf:]])
        else:
            y = np.concatenate([y, seg])
    # shift word timings: every cut before a word moves it earlier by the removed length (+ xfade overlap)
    shift_at = []
    acc = 0.0
    for s0, s1, first_i, remove in cuts:
        acc += remove + a.xfade
        shift_at.append((first_i, acc))
    for w in W:
        sh = 0.0
        for first_i, acc_i in shift_at:
            if w["i"] >= first_i:
                sh = acc_i
        w["start"] = round(w["start"] - sh, 3)
        w["end"] = round(w["end"] - sh, 3)
    write(a.out, y)
    j["duration"] = round(len(y) / SR, 3)
    j["tightened"] = {"max_gap_s": a.max_gap, "cuts": len(cuts), "removed_s": round(sum(c[3] + a.xfade for c in cuts), 3)}
    json.dump(j, open(a.words_out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{a.out}: {len(x)/SR:.2f} -> {len(y)/SR:.2f} s, {len(cuts)} пауз укорочено")

if __name__ == "__main__":
    main()
