#!/usr/bin/env python3
"""say.py — бесплатная русская озвучка (Piper, локально, без интернета после загрузки голоса)
с таймингами слов для субтитров и нормализацией громкости до -16 LUFS.

Примеры:
  python3 say.py --text-file in.txt --out out.wav --words out_words.json
  python3 say.py --text-file in.txt --out out.wav --words out_words.json --voice dmitri --rate +10%
  python3 say.py --text-file in.txt --out out.wav --words out_words.json --srt out.srt
  # готовая озвучка из другого сервиса (клон голоса, ElevenLabs и т. п.): только тайминги + громкость
  python3 say.py --text-file in.txt --audio-in clone.wav --out out.wav --words out_words.json

Тайминги слов:
  engine  — из выравнивания фонем самого Piper (точно, без распознавания речи);
  whisper — faster-whisper word_timestamps, сопоставленные с исходными словами (для любой чужой озвучки);
  auto    — engine, а если сопоставление не сошлось — whisper.

Голоса Piper: denis (по умолчанию), dmitri, ruslan, irina — или путь к .onnx.
Латиница и бренды читаются по словарю lexicon_ru.json (Claude → «Клод»); в субтитрах остаётся исходное написание.
Числа раскрываются в слова (98 → «девяносто восемь», 2 061 873 → «два миллиона …»).
"""
from __future__ import annotations

import argparse
import difflib
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import unicodedata
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_MODELS = os.environ.get("SAY_PIPER_MODELS", os.path.join(HERE, "models", "piper"))
DEFAULT_LEXICON = os.path.join(HERE, "lexicon_ru.json")
VOICES = {
    "denis": "ru/ru_RU/denis/medium/ru_RU-denis-medium",
    "dmitri": "ru/ru_RU/dmitri/medium/ru_RU-dmitri-medium",
    "ruslan": "ru/ru_RU/ruslan/medium/ru_RU-ruslan-medium",
    "irina": "ru/ru_RU/irina/medium/ru_RU-irina-medium",
}
DEFAULT_VOICE = "denis"

# phoneme symbols that are pauses/punctuation, not speech
PAUSE_PHONEMES = set(',.!?;:"…—–-()«»\'') | {"^", "$", "_"}
EDGE_PUNCT = "\"'«»„“”‘’()[]{}.,!?;:…—–-*_/\\"
NUM_SEP = re.compile(r"(?<=\d)[    ](?=\d{3}(?!\d))")
NUM_RE = re.compile(r"^([+\-−]?)(\d+(?: \d{3})*)(?:([.,])(\d+))?(%?)$")
LATIN = re.compile(r"[A-Za-z]")


def log(*a):
    print("[say]", *a, file=sys.stderr, flush=True)


# ----------------------------------------------------------------------------- text

def plural_ru(n: int, forms):
    n = abs(int(n)) % 100
    if 11 <= n <= 19:
        return forms[2]
    n %= 10
    return forms[0] if n == 1 else forms[1] if 2 <= n <= 4 else forms[2]


def number_words(core: str):
    m = NUM_RE.match(core)
    if not m:
        return None
    from num2words import num2words

    sign, intpart, _sep, frac, pct = m.groups()
    ip = int(intpart.replace(" ", ""))
    words = num2words(float(f"{ip}.{frac}"), lang="ru") if frac else num2words(ip, lang="ru")
    if sign in ("-", "−"):
        words = "минус " + words
    elif sign == "+":
        words = "плюс " + words
    if pct:
        words += " " + ("процента" if frac else plural_ru(ip, ("процент", "процента", "процентов")))
    return words


_TRANSLIT = [("sch", "ш"), ("sh", "ш"), ("ch", "ч"), ("zh", "ж"), ("th", "т"), ("ph", "ф"), ("kh", "х"),
             ("ck", "к"), ("qu", "кв"), ("oo", "у"), ("ee", "и"), ("ea", "и"), ("ai", "эй"), ("ay", "эй"),
             ("ey", "эй"), ("oa", "оу"), ("ou", "ау"), ("a", "а"), ("b", "б"), ("c", "к"), ("d", "д"),
             ("e", "е"), ("f", "ф"), ("g", "г"), ("h", "х"), ("i", "и"), ("j", "дж"), ("k", "к"), ("l", "л"),
             ("m", "м"), ("n", "н"), ("o", "о"), ("p", "п"), ("q", "к"), ("r", "р"), ("s", "с"), ("t", "т"),
             ("u", "а"), ("v", "в"), ("w", "у"), ("x", "кс"), ("y", "и"), ("z", "з")]


def translit(word: str) -> str:
    """Very rough Latin -> Cyrillic so a Russian voice does not switch to English phonemes."""
    w = re.sub(r"c(?=[eiy])", "s", word.lower())
    out, i = [], 0
    while i < len(w):
        for src, dst in _TRANSLIT:
            if w.startswith(src, i):
                out.append(dst)
                i += len(src)
                break
        else:
            out.append(w[i])
            i += 1
    return "".join(out)


def load_lexicon(path):
    if not path or not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        lex = json.load(f)
    return {k.lower(): v for k, v in lex.items() if not k.startswith("_")}


def split_edges(tok: str):
    i, j = 0, len(tok)
    while i < j and tok[i] in EDGE_PUNCT:
        i += 1
    while j > i and tok[j - 1] in EDGE_PUNCT:
        j -= 1
    return tok[:i], tok[i:j], tok[j:]


def prepare_tokens(text: str, lexicon: dict):
    """Split display text into tokens and derive what the voice should actually say for each."""
    text = unicodedata.normalize("NFC", text)
    text = NUM_SEP.sub(" ", text)  # keep "2 061 873" as one token
    raw = [t for t in re.split(r"[ \t\r\n]+", text.strip()) if t]
    toks, unknown = [], []
    for t in raw:
        pre, core, post = split_edges(t)
        spoken = core
        if core:
            key = core.lower()
            if key in lexicon:
                spoken = lexicon[key]
            elif (nw := number_words(core)) is not None:
                spoken = nw
            elif LATIN.search(core):
                parts = re.split(r"([A-Za-z]+)", core)
                unknown += [p for p in parts if LATIN.match(p) and p.lower() not in lexicon]
                spoken = "".join(lexicon.get(p.lower(), translit(p)) if LATIN.match(p) else p for p in parts)
        toks.append({"display": t, "word": core.replace(" ", " "), "spoken_core": spoken,
                     "spoken": pre + spoken + post})
    if unknown:
        log("латиница без словаря, прочитана транслитом (добавьте в lexicon_ru.json):", ", ".join(sorted(set(unknown))))
    spoken_text = " ".join(t["spoken"] for t in toks)
    return toks, spoken_text


def parse_rate(rate: str) -> float:
    r = rate.strip()
    if r.endswith("%"):
        return 1.0 + float(r[:-1]) / 100.0
    return float(r)


# ----------------------------------------------------------------------------- piper

def resolve_voice(voice: str, models_dir: str) -> str:
    if voice.endswith(".onnx") and os.path.exists(voice):
        return voice
    if voice not in VOICES:
        raise SystemExit(f"unknown voice {voice!r}; choose one of {sorted(VOICES)} or pass a path to .onnx")
    base = os.path.join(models_dir, VOICES[voice])
    if not (os.path.exists(base + ".onnx") and os.path.exists(base + ".onnx.json")):
        log(f"скачиваю голос {voice} из rhasspy/piper-voices …")
        os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
        from huggingface_hub import hf_hub_download

        for ext in (".onnx", ".onnx.json"):
            hf_hub_download("rhasspy/piper-voices", VOICES[voice] + ext, local_dir=models_dir, token=False)
    return base + ".onnx"


def phoneme_words(chunks_alignments, sr):
    """Turn per-sentence phoneme alignments into a list of [start_s, end_s, phonemes] per spoken word."""
    words, offset = [], 0
    for aligns, n_samples in chunks_alignments:
        pos, cur = offset, None
        for al in aligns:
            p, n = al.phoneme, int(al.num_samples)
            if p == " " or p in PAUSE_PHONEMES:
                if cur is not None:
                    words.append(cur)
                    cur = None
            elif cur is None:
                cur = [pos, pos + n, p]
            else:
                cur[1] = pos + n
                cur[2] += p
            pos += n
        if cur is not None:
            words.append(cur)
        offset += n_samples
    return [[s / sr, e / sr, ph] for s, e, ph in words]


def count_words_in_phonemes(sentences) -> int:
    n = 0
    for s in sentences:
        cur = False
        for p in s:
            if p == " " or p in PAUSE_PHONEMES:
                n += cur
                cur = False
            else:
                cur = True
        n += cur
    return n


def piper_tts(spoken_text: str, toks: list, voice_path: str, speed: float):
    from piper import PiperVoice
    from piper.config import SynthesisConfig

    t0 = time.time()
    try:
        pv = PiperVoice.load(voice_path, include_alignments=True)
        aligned = True
    except Exception as e:  # onnx package missing etc.
        log("выравнивание фонем недоступно:", repr(e)[:200])
        pv = PiperVoice.load(voice_path)
        aligned = False
    load_s = time.time() - t0
    t1 = time.time()
    base_ls = pv.config.length_scale or 1.0
    ls = base_ls / speed
    if abs(speed - 1.0) > 0.01:
        # Piper's length_scale is sub-linear (1/1.1 gives only ~5 % shorter audio), so calibrate it with a couple of
        # secant steps to make --rate mean "this much faster overall". Piper is ~25x real time, so it is cheap.
        def total_samples(x):
            return sum(len(c.audio_int16_array) for c in pv.synthesize(spoken_text, syn_config=SynthesisConfig(length_scale=x)))

        d1 = total_samples(base_ls)
        target = d1 / speed
        pts = [(base_ls, d1), (ls, total_samples(ls))]
        for _ in range(2):  # two secant steps: within ~1-2 % of the requested duration (Piper is slightly random)
            (xa, ya), (xb, yb) = pts[-2], pts[-1]
            if yb == ya:
                break
            x = min(3.0, max(0.3, xb + (target - yb) * (xb - xa) / (yb - ya)))
            pts.append((x, total_samples(x)) if _ == 0 else (x, None))
        ls = pts[-1][0]
    cfg = SynthesisConfig(length_scale=ls)
    parts, chunk_al = [], []
    for ch in pv.synthesize(spoken_text, syn_config=cfg, include_alignments=aligned):
        a = ch.audio_int16_array
        parts.append(a)
        chunk_al.append((ch.phoneme_alignments or [], len(a)))
        sr = ch.sample_rate
    synth_s = time.time() - t1
    audio = np.concatenate(parts) if parts else np.zeros(0, np.int16)

    timings = None
    if aligned and all(al for al, _ in chunk_al):
        pw = phoneme_words(chunk_al, sr)
        counts = [count_words_in_phonemes(pv.phonemize(t["spoken_core"])) if t["spoken_core"] else 0 for t in toks]
        if sum(counts) == len(pw):
            timings, k = [], 0
            for t, c in zip(toks, counts):
                if c == 0:
                    timings.append(None)
                else:
                    timings.append((pw[k][0], pw[k + c - 1][1]))
                    k += c
        else:
            log(f"фонемные слова не сошлись с текстом ({len(pw)} против {sum(counts)}), беру тайминги из whisper")
    return audio, sr, timings, {"load_s": round(load_s, 2), "synth_s": round(synth_s, 3), "length_scale": round(ls, 3)}


# ----------------------------------------------------------------------------- audio helpers

def read_audio_f32(path: str, sr: int) -> np.ndarray:
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                         check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).copy()


def write_wav_int16(path: str, audio: np.ndarray, sr: int):
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(audio.astype(np.int16).tobytes())


def speech_bounds(x: np.ndarray, sr: int, thresh_db: float = -45.0):
    """First/last 10 ms frame whose RMS exceeds thresh_db (relative to full scale)."""
    hop = max(1, sr // 100)
    n = len(x) // hop
    if n == 0:
        return 0.0, len(x) / sr
    fr = x[: n * hop].reshape(n, hop).astype(np.float64)
    rms_db = 20 * np.log10(np.sqrt((fr ** 2).mean(axis=1)) + 1e-9)
    idx = np.where(rms_db > thresh_db)[0]
    if len(idx) == 0:
        return 0.0, len(x) / sr
    return idx[0] * hop / sr, (idx[-1] + 1) * hop / sr


def ebur128(path: str):
    """Integrated loudness (LUFS) and true peak (dBTP) measured by ffmpeg's ebur128 filter."""
    e = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, check=True).stderr
    summ = e[e.rfind("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+|-inf) LUFS", summ).group(1))
    tp = re.search(r"Peak:\s+(-?[\d.]+|-inf) dBFS", summ)
    return i, (float(tp.group(1)) if tp else None)


def _loudnorm_pass(in_wav: str, out_wav: str, target: float, tp: float, lra: float, sr: int):
    def last_json(stderr):
        return json.loads(re.findall(r"\{[^{}]*\}", stderr)[-1])

    base = f"loudnorm=I={target}:TP={tp}:LRA={lra}"
    p1 = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", in_wav, "-af", base + ":print_format=json",
                         "-f", "null", "-"], capture_output=True, text=True, check=True)
    m = last_json(p1.stderr)
    af = (f"{base}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true:print_format=json")
    p2 = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", "-i", in_wav, "-af", af, "-ar", str(sr), "-ac", "1",
                         "-c:a", "pcm_s16le", out_wav], capture_output=True, text=True, check=True)
    return last_json(p2.stderr).get("normalization_type")


def loudnorm(in_wav: str, out_wav: str, target: float, tp: float = -1.5, lra: float = 11.0, sr: int = 48000):
    """Two-pass EBU R128 loudnorm; repeated once if the result is more than 0.3 LU off target
    (dynamic mode on short clips tends to undershoot by ~0.5 LU). Timing is not changed."""
    in_i, _ = ebur128(in_wav)
    src, modes = in_wav, []
    for k in range(2):
        dst = out_wav if k == 1 else out_wav + ".pass1.wav"
        modes.append(_loudnorm_pass(src, dst, target, tp, lra, sr))
        out_i, out_tp = ebur128(dst)
        src = dst
        if abs(out_i - target) <= 0.3:
            break
    if src != out_wav:
        os.replace(src, out_wav)
    if os.path.exists(out_wav + ".pass1.wav"):
        os.remove(out_wav + ".pass1.wav")
    return {"target_lufs": target, "input_lufs": in_i, "output_lufs": out_i, "output_true_peak_db": out_tp,
            "passes": len(modes), "mode": "/".join(m or "?" for m in modes)}


# ----------------------------------------------------------------------------- whisper alignment

_WHISPER = {}


def whisper_model(name: str):
    if name not in _WHISPER:
        os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
        from faster_whisper import WhisperModel

        try:
            _WHISPER[name] = WhisperModel(name, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
        except Exception as e:
            log("загрузка whisper не удалась, пробую без токена:", repr(e)[:200])
            from huggingface_hub import snapshot_download

            path = snapshot_download(f"Systran/faster-whisper-{name}", token=False)
            _WHISPER[name] = WhisperModel(path, device="cpu", compute_type="int8", cpu_threads=os.cpu_count() or 4)
    return _WHISPER[name]


def _norm(w: str) -> str:
    return re.sub(r"[^\w]", "", w.lower().replace("ё", "е"))


def whisper_timings(wav_path: str, toks: list, spoken_text: str, model_name: str):
    pcm = read_audio_f32(wav_path, 16000)
    pad = np.zeros(8000, np.float32)  # whisper sometimes skips speech that starts right at t=0
    model = whisper_model(model_name)
    segs, _ = model.transcribe(np.concatenate([pad, pcm, pad]), language="ru", word_timestamps=True, beam_size=5,
                               vad_filter=False, condition_on_previous_text=False, initial_prompt=spoken_text[:600])
    hw = [(w.word.strip(), w.start - 0.5, w.end - 0.5) for s in segs for w in (s.words or []) if _norm(w.word)]
    ref = [(i, _norm(sw)) for i, t in enumerate(toks) for sw in t["spoken_core"].split() if _norm(sw)]
    sub = {}
    sm = difflib.SequenceMatcher(None, [r[1] for r in ref], [_norm(h[0]) for h in hw], autojunk=False)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
            for k in range(i2 - i1):
                sub[i1 + k] = (hw[j1 + k][1], hw[j1 + k][2])
        elif tag == "replace":
            a, b = hw[j1][1], hw[j2 - 1][2]
            tot = sum(len(ref[k][1]) for k in range(i1, i2)) or 1
            acc = a
            for k in range(i1, i2):
                d = (b - a) * len(ref[k][1]) / tot
                sub[k] = (acc, acc + d)
                acc += d
    timings = [None] * len(toks)
    for k, (i, _w) in enumerate(ref):
        if k in sub:
            s, e = sub[k]
            timings[i] = (s, e) if timings[i] is None else (min(timings[i][0], s), max(timings[i][1], e))
    matched = sum(1 for k in range(len(ref)) if k in sub)
    return timings, {"asr_words": len(hw), "matched_subwords": matched, "ref_subwords": len(ref),
                     "asr_text": " ".join(h[0] for h in hw)}


# ----------------------------------------------------------------------------- timings post-processing

def finalize(toks, timings, duration):
    """Fill gaps by interpolation, keep words monotonic and non-overlapping, attach bare punctuation."""
    spoken_idx = [i for i, t in enumerate(toks) if t["spoken_core"]]
    known = [i for i in spoken_idx if timings[i] is not None]
    if not known:
        raise SystemExit("не удалось получить ни одного тайминга слова")
    tm = list(timings)
    k = 0
    while k < len(spoken_idx):  # interpolate runs of unknown words by their length in letters
        i = spoken_idx[k]
        if tm[i] is not None:
            k += 1
            continue
        run = []
        while k < len(spoken_idx) and tm[spoken_idx[k]] is None:
            run.append(spoken_idx[k])
            k += 1
        prev_end = max([tm[j][1] for j in spoken_idx if j < run[0] and tm[j] is not None] or [0.0])
        nxt = [tm[j][0] for j in spoken_idx if j > run[-1] and tm[j] is not None]
        next_start = nxt[0] if nxt else duration
        tot = sum(len(toks[j]["spoken_core"]) for j in run) or 1
        acc = prev_end
        for j in run:
            d = (next_start - prev_end) * len(toks[j]["spoken_core"]) / tot
            tm[j] = (acc, acc + d)
            acc += d
    words, last_end = [], 0.0
    for i in spoken_idx:
        s, e = tm[i]
        s = max(s, last_end, 0.0)
        e = min(max(e, s + 0.05), duration)
        words.append({"i": len(words), "word": toks[i]["word"], "display": toks[i]["display"],
                      "spoken": toks[i]["spoken_core"], "start": round(s, 3), "end": round(e, 3)})
        last_end = e
    # bare punctuation tokens (e.g. "—") are glued to the previous word's display text
    for i, t in enumerate(toks):
        if not t["spoken_core"]:
            prev = [w for w, j in zip(words, spoken_idx) if j < i]
            if prev:
                prev[-1]["display"] += " " + t["display"]
    return words


def write_srt(words, path, max_words=2, max_chars=16):
    def ts(x):
        ms = int(round(x * 1000))
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"

    groups, cur = [], []
    for w in words:
        if cur and (len(cur) >= max_words or len(" ".join(x["word"] for x in cur + [w])) > max_chars
                    or re.search(r"[.!?…:;,—]$", cur[-1]["display"])):
            groups.append(cur)
            cur = []
        cur.append(w)
    if cur:
        groups.append(cur)
    with open(path, "w", encoding="utf-8") as f:
        for n, g in enumerate(groups, 1):
            end = g[-1]["end"]
            if n < len(groups):
                end = max(end, min(groups[n][0]["start"], end + 0.3))
            f.write(f"{n}\n{ts(g[0]['start'])} --> {ts(end)}\n{' '.join(x['word'] for x in g)}\n\n")


# ----------------------------------------------------------------------------- main

def main(argv=None):
    ap = argparse.ArgumentParser(description="Русская озвучка (Piper) + тайминги слов + -16 LUFS")
    ap.add_argument("--text-file", required=True)
    ap.add_argument("--out", required=True, help="итоговый WAV (48 кГц, моно, 16 бит)")
    ap.add_argument("--words", required=True, help="JSON с таймингами слов")
    ap.add_argument("--voice", default=DEFAULT_VOICE, help=f"{', '.join(VOICES)} или путь к .onnx")
    ap.add_argument("--rate", default="+0%", help="темп: +10%%, -5%% или множитель 1.1")
    ap.add_argument("--timing", choices=["auto", "engine", "whisper"], default="auto")
    ap.add_argument("--audio-in", help="не синтезировать, а взять готовую озвучку (клон, ElevenLabs …)")
    ap.add_argument("--lufs", type=float, default=-16.0)
    ap.add_argument("--no-loudnorm", action="store_true")
    ap.add_argument("--no-trim", action="store_true", help="не обрезать тишину по краям")
    ap.add_argument("--lead", type=float, default=0.10, help="тишина до первого слова после обрезки, с")
    ap.add_argument("--tail", type=float, default=0.30, help="тишина после последнего слова, с")
    ap.add_argument("--lexicon", default=DEFAULT_LEXICON)
    ap.add_argument("--models-dir", default=DEFAULT_MODELS)
    ap.add_argument("--whisper-model", default="small")
    ap.add_argument("--srt", help="дополнительно SRT по 1–2 слова (для быстрой проверки в плеере)")
    argv = list(sys.argv[1:] if argv is None else argv)
    for k in range(len(argv) - 1):  # allow "--rate -10%" (argparse would take -10% for an option)
        if argv[k] == "--rate" and argv[k + 1].startswith("-"):
            argv[k:k + 2] = [f"--rate={argv[k + 1]}", ""]
    a = ap.parse_args([x for x in argv if x != ""])

    t_start = time.time()
    text = open(a.text_file, encoding="utf-8").read()
    toks, spoken_text = prepare_tokens(text, load_lexicon(a.lexicon))
    if not any(t["spoken_core"] for t in toks):
        raise SystemExit("пустой текст")
    speed = parse_rate(a.rate)
    meta = {"text": text.strip(), "spoken_text": spoken_text, "rate": a.rate, "speed": round(speed, 3)}

    with tempfile.TemporaryDirectory() as td:
        raw_wav = os.path.join(td, "raw.wav")
        timings = None
        if a.audio_in:
            x = read_audio_f32(a.audio_in, 48000)
            write_wav_int16(raw_wav, np.clip(x * 32767, -32768, 32767), 48000)
            meta.update(engine="external", voice=os.path.basename(a.audio_in))
        else:
            voice_path = resolve_voice(a.voice, a.models_dir)
            audio, sr, eng_t, perf = piper_tts(spoken_text, toks, voice_path, speed)
            write_wav_int16(raw_wav, audio, sr)
            meta.update(engine="piper", voice=a.voice, piper_sample_rate=sr, **perf,
                        rtf=round(perf["synth_s"] / max(1e-6, len(audio) / sr), 4))
            if a.timing in ("auto", "engine") and eng_t is not None:
                timings, meta["timing"] = eng_t, "engine"
            elif a.timing == "engine":
                log("тайминги движка недоступны, беру whisper")

        if timings is None:
            timings, info = whisper_timings(raw_wav, toks, spoken_text, a.whisper_model)
            meta["timing"], meta["whisper"] = "whisper", info

        # trim leading/trailing silence and shift the timings with it
        x = read_audio_f32(raw_wav, 48000)
        dur = len(x) / 48000
        cut0, cut1 = 0.0, dur
        if not a.no_trim:
            s0, s1 = speech_bounds(x, 48000)
            cut0, cut1 = max(0.0, s0 - a.lead), min(dur, s1 + a.tail)
        y = x[int(round(cut0 * 48000)): int(round(cut1 * 48000))]
        trimmed = os.path.join(td, "trim.wav")
        write_wav_int16(trimmed, np.clip(y * 32767, -32768, 32767), 48000)
        timings = [None if t is None else (t[0] - cut0, t[1] - cut0) for t in timings]
        duration = len(y) / 48000

        if a.no_loudnorm:
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", trimmed, "-c:a", "pcm_s16le", a.out], check=True)
            meta["loudness"] = None
        else:
            meta["loudness"] = loudnorm(trimmed, a.out, a.lufs)

    words = finalize(toks, timings, duration)
    meta.update(duration=round(duration, 3), sample_rate=48000, trimmed={"start_s": round(cut0, 3), "end_s": round(cut1, 3)},
                n_words=len(words), total_s=round(time.time() - t_start, 2))
    out = {**meta, "words": words}
    os.makedirs(os.path.dirname(os.path.abspath(a.words)), exist_ok=True)
    with open(a.words, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)
    if a.srt:
        write_srt(words, a.srt)
    lo = meta["loudness"] or {}
    log(f"{a.out}: {duration:.2f} с, {len(words)} слов, тайминги={meta['timing']}, "
        f"громкость={lo.get('output_lufs', '—')} LUFS, всего {meta['total_s']} с")


if __name__ == "__main__":
    main()
