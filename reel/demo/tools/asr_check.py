#!/usr/bin/env python3
"""asr_check.py — распознаёт озвучку заново (faster-whisper, без подсказки) и сравнивает с произносимым текстом.
Показывает слова, которые модель услышала иначе: так видно, где синтез говорит неразборчиво.

  python3 asr_check.py voice.wav words_full.json [--model large-v3-turbo]
"""
import argparse, difflib, json, os, re, subprocess
import numpy as np
os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")

def norm(s):
    s = s.lower().replace("ё", "е")
    s = re.sub(r"[^\w\s-]", " ", s).replace("-", " ")
    return s.split()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("wav"); ap.add_argument("words")
    ap.add_argument("--model", default="large-v3-turbo")
    a = ap.parse_args()
    from faster_whisper import WhisperModel
    name = {"large-v3-turbo": "mobiuslabsgmbh/faster-whisper-large-v3-turbo"}.get(a.model, a.model)
    m = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=4)
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", a.wav, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    pcm = np.frombuffer(raw, dtype=np.float32)
    pad = np.zeros(8000, np.float32)
    segs, _ = m.transcribe(np.concatenate([pad, pcm, pad]), language="ru", beam_size=5, vad_filter=False,
                           condition_on_previous_text=False)
    hyp_text = " ".join(s.text.strip() for s in segs)
    ref_text = json.load(open(a.words, encoding="utf-8"))["spoken_text"]
    ref, hyp = norm(ref_text), norm(hyp_text)
    sm = difflib.SequenceMatcher(None, ref, hyp, autojunk=False)
    errs = 0
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag != "equal":
            errs += max(i2 - i1, j2 - j1)
            print(f"  {tag:8s} сказано: {' '.join(ref[i1:i2]) or '—':40s} услышано: {' '.join(hyp[j1:j2]) or '—'}")
    print("распознано:", hyp_text)
    print(f"расхождений: {errs} на {len(ref)} слов (~{100*errs/max(1,len(ref)):.1f}%)")

if __name__ == "__main__":
    main()
