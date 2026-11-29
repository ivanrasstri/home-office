"""Back-transcribe TTS samples with faster-whisper (small, ru) and compute a rough WER.

usage: python3 -I eval_asr.py out.json sample1.wav=ref1.txt sample2.wav=ref2.txt ...
WER is computed on normalised words (lower case, ё->е, no punctuation). "brand WER" additionally
treats Claude/Клод/Клауд/Клоуд as the same token, so it measures intelligibility rather than spelling.
"""
import json, os, re, subprocess, sys, time
import numpy as np

os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
from faster_whisper import WhisperModel

BRAND = {"claude": "<claude>", "клод": "<claude>", "клауд": "<claude>", "клоуд": "<claude>", "клот": "<claude>", "клауде": "<claude>"}

def _digits_to_words(s):
    from num2words import num2words
    s = re.sub(r"(?<=\d)[ \u00a0\u202f](?=\d{3}(?!\d))", "", s)
    return re.sub(r"\d+", lambda m: " " + num2words(int(m.group(0)), lang="ru") + " ", s)

LATIN_MAP = {"capcut": "капкат", "кап кат": "капкат", "кэпкат": "капкат"}

def norm_words(s, brand=False):
    s = _digits_to_words(s)
    s = s.lower().replace("ё", "е")
    for k, v in LATIN_MAP.items():
        s = s.replace(k, v)
    s = re.sub(r"[^\w\s-]", " ", s)
    s = s.replace("-", " ")
    w = s.split()
    return [BRAND.get(x, x) for x in w] if brand else w

def wer(ref, hyp):
    d = list(range(len(hyp) + 1))
    for i in range(1, len(ref) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(hyp) + 1):
            cur = d[j]
            d[j] = min(d[j] + 1, d[j - 1] + 1, prev + (ref[i - 1] != hyp[j - 1]))
            prev = cur
    return d[len(hyp)] / max(1, len(ref))

def load_pcm(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"],
                         check=True, capture_output=True).stdout
    pcm = np.frombuffer(raw, dtype=np.float32)
    pad = np.zeros(PAD, dtype=np.float32)  # whisper sometimes skips speech that starts at t=0
    return np.concatenate([pad, pcm, pad])

PAD = 8000  # 0.5 s at 16 kHz

def main():
    out = sys.argv[1]
    pairs = [a.split("=", 1) for a in sys.argv[2:]]
    t0 = time.time()
    model = WhisperModel("small", device="cpu", compute_type="int8", cpu_threads=4)
    print(f"whisper small loaded in {time.time()-t0:.1f}s", flush=True)
    rows = []
    for wav, ref_file in pairs:
        ref = open(ref_file, encoding="utf-8").read().strip()
        pcm = load_pcm(wav)
        t1 = time.time()
        segs, info = model.transcribe(pcm, language="ru", beam_size=5, word_timestamps=True, vad_filter=False,
                                      condition_on_previous_text=False)
        segs = list(segs)
        hyp = " ".join(s.text.strip() for s in segs)
        words = [w for s in segs for w in (s.words or [])]
        dur = (len(pcm) - 2 * PAD) / 16000
        speech = (words[-1].end - words[0].start) if words else 0
        r = {"file": os.path.basename(wav), "ref": ref, "hyp": hyp,
             "wer": round(wer(norm_words(ref), norm_words(hyp)), 3),
             "wer_brand": round(wer(norm_words(ref, True), norm_words(hyp, True)), 3),
             "audio_s": round(dur, 2), "speech_s": round(speech, 2),
             "wpm": round(len(norm_words(ref)) / speech * 60, 1) if speech else None,
             "lead_sil_s": round(words[0].start - PAD / 16000, 2) if words else None,
             "min_word_prob": round(min(w.probability for w in words), 3) if words else None,
             "asr_s": round(time.time() - t1, 1)}
        rows.append(r)
        print(f"{r['file']:32s} WER {r['wer']:.3f} brandWER {r['wer_brand']:.3f} wpm {r['wpm']}  | {hyp}", flush=True)
    json.dump(rows, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

main()
