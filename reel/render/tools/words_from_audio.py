#!/usr/bin/env python3
"""Word timings for captions from a voice file — locally, with faster-whisper.

    python3 tools/words_from_audio.py voice.wav -o words.json [--script script.txt] [--model small]

--script keeps the exact spelling of your script (Claude, Instagram, numbers) and only takes the timings
from recognition; words that were not recognised get timings spread over the matching gap.
Output: [{"word": "...", "start": 0.12, "end": 0.48}, ...] — the format render.mjs reads.
"""
import argparse
import difflib
import json
import re
import sys


def norm(s):
    return re.sub(r"[^\w]+", "", s.lower().replace("ё", "е"))


def align(script_tokens, rec):
    a = [norm(t) for t in script_tokens]
    b = [norm(w["word"]) for w in rec]
    out = []
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=a, b=b, autojunk=False).get_opcodes():
        if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
            for k in range(i2 - i1):
                out.append({"word": script_tokens[i1 + k], "start": rec[j1 + k]["start"], "end": rec[j1 + k]["end"]})
        elif i2 > i1:  # script words without a 1:1 match: spread them over the recognised span / the gap
            if j2 > j1:
                t0, t1 = rec[j1]["start"], rec[j2 - 1]["end"]
            else:
                t0 = out[-1]["end"] if out else (rec[0]["start"] if rec else 0.0)
                t1 = rec[j1]["start"] if j1 < len(rec) else t0 + 0.3 * (i2 - i1)
                if t1 <= t0:
                    t1 = t0 + 0.25 * (i2 - i1)
            lens = [max(1, len(norm(t))) for t in script_tokens[i1:i2]]
            acc = t0
            for k, n in enumerate(lens):
                d = (t1 - t0) * n / sum(lens)
                out.append({"word": script_tokens[i1 + k], "start": round(acc, 3), "end": round(acc + d, 3)})
                acc += d
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("audio")
    ap.add_argument("-o", "--out", required=True)
    ap.add_argument("--script", help="text file with the exact script (optional)")
    ap.add_argument("--model", default="small", help="faster-whisper model: small | medium | large-v3-turbo (default small)")
    ap.add_argument("--lang", default="ru")
    a = ap.parse_args()

    import subprocess
    import numpy as np
    from faster_whisper import WhisperModel

    # decode with ffmpeg (any format) -> 16 kHz mono float32; avoids PyAV version issues
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", a.audio, "-ac", "1", "-ar", "16000", "-f", "s16le", "-"],
                         check=True, capture_output=True).stdout
    audio = np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
    script = open(a.script, encoding="utf-8").read().split() if a.script else None
    model = WhisperModel(a.model, device="cpu", compute_type="int8")
    segs, _ = model.transcribe(audio, language=a.lang, word_timestamps=True, beam_size=5,
                               initial_prompt=" ".join(script) if script else None)
    rec = [{"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)} for s in segs for w in (s.words or [])]
    words = align(script, rec) if script else rec
    with open(a.out, "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False, indent=1)
    print(f"{len(rec)} recognised, {len(words)} written -> {a.out}", file=sys.stderr)


if __name__ == "__main__":
    main()
