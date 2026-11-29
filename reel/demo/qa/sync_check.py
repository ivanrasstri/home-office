#!/usr/bin/env python3
"""sync_check.py — back-transcribe the audio of a rendered reel with faster-whisper (word timestamps)
and compare each caption word's light-up time (words.json start) with when whisper hears it.

  python3 -I sync_check.py reel.mp4 words.json [--model large-v3-turbo] [--json out.json]
"""
import argparse, difflib, json, os, re, statistics, subprocess, sys
import numpy as np
os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")

def norm(s):
    s = s.lower().replace("ё", "е")
    s = re.sub(r"[^\w\s-]", " ", s).replace("-", " ")
    return " ".join(s.split())

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("media"); ap.add_argument("words")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--json")
    a = ap.parse_args()
    from faster_whisper import WhisperModel
    name = {"large-v3-turbo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo"}.get(a.model, a.model)
    m = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=4)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.media, "-map", "0:a:0", "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    pcm = np.frombuffer(raw, dtype=np.float32)
    segs, _ = m.transcribe(pcm, language="ru", beam_size=5, vad_filter=False, word_timestamps=True,
                           condition_on_previous_text=False)
    hyp = []
    for s in segs:
        for w in s.words:
            for tok in norm(w.word).split():
                hyp.append({"w": tok, "start": w.start, "end": w.end, "p": w.probability})
    W = json.load(open(a.words, encoding="utf-8"))
    ref = []
    for i, w in enumerate(W):
        toks = norm(w.get("spoken") or w["word"]).split()
        for k, tok in enumerate(toks):
            ref.append({"i": i, "k": k, "w": tok, "start": w["start"], "end": w["end"], "display": w["word"]})
    sm = difflib.SequenceMatcher(None, [r["w"] for r in ref], [h["w"] for h in hyp], autojunk=False)
    pairs, mism = [], []
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal":
            for d in range(i2 - i1):
                r, h = ref[i1 + d], hyp[j1 + d]
                if r["k"] == 0:
                    pairs.append((r, h))
        else:
            mism.append((tag, " ".join(r["w"] for r in ref[i1:i2]), " ".join(h["w"] for h in hyp[j1:j2])))
            # replace with same length: still pair first token timings (spelling diffs like digits)
            if tag == "replace" and (i2 - i1) == (j2 - j1):
                for d in range(i2 - i1):
                    r, h = ref[i1 + d], hyp[j1 + d]
                    if r["k"] == 0:
                        pairs.append((r, h))
    deltas = [(r["start"] - h["start"], r, h) for r, h in pairs]
    ds = [d for d, _, _ in deltas]
    n_ref_words = len(W)
    print(f"whisper words: {len(hyp)}  caption words: {n_ref_words}  paired: {len(pairs)}")
    print(f"caption start - whisper start: mean {statistics.mean(ds):+.3f}s  median {statistics.median(ds):+.3f}s  "
          f"stdev {statistics.pstdev(ds):.3f}s  min {min(ds):+.3f}s  max {max(ds):+.3f}s  max|d| {max(abs(x) for x in ds):.3f}s")
    half = max(r["start"] for _, r, _ in deltas) / 2
    h1 = [d for d, r, _ in deltas if r["start"] < half]; h2 = [d for d, r, _ in deltas if r["start"] >= half]
    print(f"first half mean {statistics.mean(h1):+.3f}s (n={len(h1)})  second half mean {statistics.mean(h2):+.3f}s (n={len(h2)})")
    within = sum(1 for x in ds if abs(x) <= 0.1); within2 = sum(1 for x in ds if abs(x) <= 0.2)
    print(f"|d| <= 0.10 s: {within}/{len(ds)}   |d| <= 0.20 s: {within2}/{len(ds)}   frames(1/30s) max {max(abs(x) for x in ds)*30:.1f}")
    print("worst 10:")
    for d, r, h in sorted(deltas, key=lambda x: -abs(x[0]))[:10]:
        print(f"  {r['display']:16s} caption {r['start']:6.3f}  whisper {h['start']:6.3f} ({h['w']}, p={h['p']:.2f})  d={d:+.3f}")
    if mism:
        print("text mismatches (spoken vs heard):")
        for t, x, y in mism:
            print(f"  {t:8s} {x or '—':34s} | {y or '—'}")
    unpaired = sorted(set(range(n_ref_words)) - {r['i'] for r, _ in pairs})
    print(f"caption words without a whisper match: {len(unpaired)} -> {[W[i]['word'] for i in unpaired]}")
    if a.json:
        json.dump({"deltas": [{"word": r["display"], "caption": r["start"], "whisper": h["start"], "d": d} for d, r, h in deltas],
                   "mismatches": mism}, open(a.json, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

if __name__ == "__main__":
    main()
