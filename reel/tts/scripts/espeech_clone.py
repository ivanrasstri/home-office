"""Local zero-shot cloning test with ESpeech-TTS-1 RL-V2 (F5-TTS architecture) on CPU.
Reference = a synthetic Piper voice (no personal voice data)."""
import os, sys, time, json
os.environ.setdefault("HF_HUB_DISABLE_IMPLICIT_TOKEN", "1")
import torch
torch.set_num_threads(os.cpu_count() or 4)
import soundfile as sf
import torchaudio
def _sf_load(path, *a, **k):  # torchaudio 2.11 routes load() through torchcodec, whose wheel here does not match torch
    data, sr = sf.read(path, dtype="float32", always_2d=True)
    return torch.from_numpy(data.T.copy()), sr
torchaudio.load = _sf_load
from f5_tts.infer.utils_infer import infer_process, load_model, load_vocoder, preprocess_ref_audio_text
from f5_tts.model import DiT

ckpt, vocab, ref_wav, ref_text_file, gen_text_file, out_wav = sys.argv[1:7]
nfe = int(sys.argv[7]) if len(sys.argv) > 7 else 32
use_accent = (sys.argv[8] == "accent") if len(sys.argv) > 8 else False
MODEL_CFG = dict(dim=1024, depth=22, heads=16, ff_mult=2, text_dim=512, conv_layers=4)
ref_text = open(ref_text_file, encoding="utf-8").read().strip()
gen_text = open(gen_text_file, encoding="utf-8").read().strip()
t0 = time.time()
model = load_model(DiT, MODEL_CFG, ckpt, vocab_file=vocab, device="cpu")
vocoder = load_vocoder(device="cpu")
t_load = time.time() - t0
if use_accent:
    from ruaccent import RUAccent
    t1 = time.time()
    acc = RUAccent(); acc.load(omograph_model_size="turbo3.1", use_dictionary=True, tiny_mode=False)
    ref_text, gen_text = acc.process_all(ref_text), acc.process_all(gen_text)
    print("accented:", gen_text, f"({time.time()-t1:.1f}s)", flush=True)
ref_audio, ref_text = preprocess_ref_audio_text(ref_wav, ref_text)
t2 = time.time()
wav, sr, _ = infer_process(ref_audio, ref_text, gen_text, model, vocoder, nfe_step=nfe, speed=1.0, device="cpu")
t_inf = time.time() - t2
sf.write(out_wav, wav, sr)
dur = len(wav) / sr
res = {"load_s": round(t_load, 1), "infer_s": round(t_inf, 1), "audio_s": round(dur, 2), "rtf": round(t_inf / dur, 2),
       "nfe": nfe, "accent": use_accent, "gen_text": gen_text}
print(json.dumps(res, ensure_ascii=False), flush=True)
json.dump(res, open(out_wav.replace(".wav", ".json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
