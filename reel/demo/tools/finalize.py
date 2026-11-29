#!/usr/bin/env python3
"""finalize.py — приводит звук готового ролика к целевой громкости (двухпроходный loudnorm), видео не перекодируется.

  python3 finalize.py in.mp4 out.mp4 [--lufs -16] [--tp -1.5]
"""
import argparse, json, re, subprocess


def ebur(path):
    e = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True, check=True).stderr
    s = e[e.rfind("Summary:"):]
    i = float(re.search(r"I:\s+(-?[\d.]+) LUFS", s).group(1))
    lra = float(re.search(r"LRA:\s+(-?[\d.]+) LU", s).group(1))
    tp = re.search(r"Peak:\s+(-?[\d.]+) dBFS", s)
    return i, lra, float(tp.group(1)) if tp else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("inp"); ap.add_argument("out")
    ap.add_argument("--lufs", type=float, default=-16.0); ap.add_argument("--tp", type=float, default=-1.5)
    a = ap.parse_args()
    base = f"loudnorm=I={a.lufs}:TP={a.tp}:LRA=11"
    p1 = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", a.inp, "-vn", "-af", base + ":print_format=json", "-f", "null", "-"],
                        capture_output=True, text=True, check=True)
    m = json.loads(re.findall(r"\{[^{}]*\}", p1.stderr)[-1])
    af = (f"{base}:measured_I={m['input_i']}:measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:"
          f"measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true,aresample=48000")
    vdur = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration", "-of", "csv=p=0", a.inp],
                          capture_output=True, text=True, check=True).stdout.strip()
    subprocess.run(["ffmpeg", "-hide_banner", "-v", "error", "-y", "-i", a.inp, "-map", "0:v", "-map", "0:a", "-c:v", "copy",
                    "-af", af, "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-t", vdur, "-movflags", "+faststart", a.out], check=True)
    i0 = ebur(a.inp); i1 = ebur(a.out)
    print(f"{a.inp}: {i0[0]} LUFS, LRA {i0[1]}, peak {i0[2]} dBFS -> {a.out}: {i1[0]} LUFS, LRA {i1[1]}, peak {i1[2]} dBFS")


if __name__ == "__main__":
    main()
