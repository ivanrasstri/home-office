#!/usr/bin/env python3
"""grid.py — tile frames (with Instagram Reels UI zones drawn) into one image for review.
  python3 -I grid.py out.png scale cols frame1.png frame2.png ...   (label = time from name f_NNN at 0.5 s)"""
import sys, re
from PIL import Image, ImageDraw, ImageFont
out, scale, cols, files = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
W, H = int(1080 * scale), int(1920 * scale)
rows = (len(files) + cols - 1) // cols
sheet = Image.new("RGB", (cols * W + (cols - 1) * 6, rows * H + (rows - 1) * 6), (255, 255, 255))
try:
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf", max(14, int(44 * scale)))
except Exception:
    font = ImageFont.load_default()
for i, f in enumerate(files):
    im = Image.open(f).convert("RGB")
    d = ImageDraw.Draw(im, "RGBA")
    # IG zones: top header, bottom 15 %, right action column
    d.rectangle([0, 0, 1079, 200], outline=(0, 255, 255, 255), width=4)
    d.rectangle([0, 1632, 1079, 1919], fill=(255, 0, 0, 40), outline=(255, 0, 0, 255), width=4)
    d.rectangle([950, 1060, 1079, 1919], fill=(255, 0, 255, 40), outline=(255, 0, 255, 255), width=4)
    im = im.resize((W, H), Image.LANCZOS)
    x, y = (i % cols) * (W + 6), (i // cols) * (H + 6)
    sheet.paste(im, (x, y))
    m = re.search(r"f_(\d+)", f)
    lab = f"{int(m.group(1)) * 0.5:.1f}s" if m else f
    dd = ImageDraw.Draw(sheet)
    dd.rectangle([x, y, x + int(len(lab) * 30 * scale) + 16, y + int(52 * scale) + 6], fill=(255, 255, 0))
    dd.text((x + 6, y + 2), lab, fill=(0, 0, 0), font=font)
sheet.save(out)
print(out, sheet.size)
