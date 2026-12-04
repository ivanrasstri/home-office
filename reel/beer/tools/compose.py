"""Plates for the beer reel: crop/extend each source to a vertical-friendly plate + depth map.
usage: python3 -I tools/compose.py BEER_DIR [id ...]
Writes BEER_DIR/plates/<id>.jpg, BEER_DIR/plates/<id>_d.png and BEER_DIR/plates/plates.json
(per plate: size and the affine map from source-normalized coords to plate uv)."""
import json, sys, os
import numpy as np
from PIL import Image, ImageFilter

B = sys.argv[1]
ONLY = set(sys.argv[2:])
RAW = os.path.join(B, 'img', 'raw')
OUT = os.path.join(B, 'plates')
os.makedirs(OUT, exist_ok=True)
AR = 9 / 16

# crop = [x0,y0,x1,y1] in source-normalized coords; pad = extend canvas to 9:16 (align = where the crop sits, 0..1)
SHOTS = {
    'flegel':   dict(src='met436305.jpg', crop=[0.30, 0.0, 0.92, 1.0]),
    'bowl':     dict(src='met327124.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.56),
    'seal':     dict(src='met324572.jpg', crop=[0.415, 0.20, 0.99, 0.77]),
    'sealfull': dict(src='met324572.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.52),
    'tablet':   dict(src='met327069.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.52),
    'proto':    dict(src='met327384.jpg', crop=[0.0, 0.08, 1.0, 0.92], pad=True, align=0.52),
    'meketre':  dict(src='met685331.jpg', crop=[0.04, 0.10, 0.93, 0.92], pad=True, align=0.55),
    'hammurabi': dict(src='hammurabi.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.50),
    'bronze':   dict(src='met248494.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.55),
    'breviary': dict(src='met910582.jpg', crop=[0.035, 0.0, 0.485, 1.0]),
    'hildegard': dict(src='hildegard.jpg', crop=[0.02, 0.0, 0.98, 1.0]),
    'amman':    dict(src='amman.jpg', crop=[0.05, 0.035, 0.95, 0.965], pad=True, align=0.5),
    'beaker':   dict(src='met196034.jpg', crop=[0.0, 0.03, 1.0, 0.925], pad=True, align=0.56),
    'medal':    dict(src='aic261685.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.52),
    'yeast':    dict(src='pasteur_n170.jpg', crop=[0.02, 0.06, 0.98, 0.72], pad=True, align=0.48),
    'microbes': dict(src='pasteur_n20.jpg', crop=[0.0, 0.07, 1.0, 0.70], pad=True, align=0.48),
    'cytmacro': dict(src='cyttaria2.jpg', crop=[0.0, 0.0, 1.0, 1.0], pad=True, align=0.5, mode='mirror'),
    'cytbranch': dict(src='cyttaria.jpg', crop=[0.26, 0.0, 0.72, 1.0]),
}


def extend(img, W, H, ox, oy):
    """Place img at (ox,oy) on a WxH canvas; fill the rest by stretching blurred edge strips, darkened outward."""
    w, h = img.size
    a = np.asarray(img).astype(np.float32)
    canvas = np.zeros((H, W, 3), np.float32)
    # vertical extension
    if oy > 0 or oy + h < H:
        k = max(4, h // 60)
        top = a[:k].mean(0, keepdims=True); bot = a[-k:].mean(0, keepdims=True)
        rowt = np.asarray(Image.fromarray(top.astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 40))).astype(np.float32)
        rowb = np.asarray(Image.fromarray(bot.astype(np.uint8)).filter(ImageFilter.GaussianBlur(w / 40))).astype(np.float32)
        full = np.zeros((H, w, 3), np.float32)
        for y in range(H):
            if y < oy:
                d = (oy - y) / max(1, oy); f = 1 - 0.55 * d ** 1.4
                full[y] = rowt[0] * f
            elif y >= oy + h:
                d = (y - oy - h + 1) / max(1, H - oy - h); f = 1 - 0.55 * d ** 1.4
                full[y] = rowb[0] * f
        full[oy:oy + h] = a
        a2, ox2 = full, ox
    else:
        a2, ox2 = a, ox
    hh = a2.shape[0]
    if ox2 > 0 or ox2 + w < W:
        k = max(4, w // 60)
        lef = a2[:, :k].mean(1, keepdims=True); rig = a2[:, -k:].mean(1, keepdims=True)
        canvas[:hh, :] = 0
        for x in range(W):
            if x < ox2:
                d = (ox2 - x) / max(1, ox2); canvas[:hh, x] = lef[:, 0] * (1 - 0.55 * d ** 1.4)
            elif x >= ox2 + w:
                d = (x - ox2 - w + 1) / max(1, W - ox2 - w); canvas[:hh, x] = rig[:, 0] * (1 - 0.55 * d ** 1.4)
        canvas[:, ox2:ox2 + w] = a2
    else:
        canvas = a2
    out = Image.fromarray(np.clip(canvas, 0, 255).astype(np.uint8))
    # soften extension, keep the original sharp with a feathered seam
    blur = out.filter(ImageFilter.GaussianBlur(max(W, H) / 90))
    mask = Image.new('L', (W, H), 0)
    m = np.zeros((H, W), np.float32)
    fe = max(12, min(w, h) // 25)
    yy = np.arange(H)[:, None]; xx = np.arange(W)[None, :]
    my = np.clip(np.minimum(yy - oy, oy + h - 1 - yy) / fe, 0, 1) if (oy > 0 or oy + h < H) else np.ones((H, 1))
    mx = np.clip(np.minimum(xx - ox, ox + w - 1 - xx) / fe, 0, 1) if (ox > 0 or ox + w < W) else np.ones((1, W))
    m = np.clip(my * mx, 0, 1)
    mask = Image.fromarray((m * 255).astype(np.uint8))
    res = Image.composite(out, blur, mask)
    # light grain in the extension so it doesn't look like a flat gradient
    g = np.random.default_rng(7).normal(0, 3.0, (H, W, 1)).astype(np.float32)
    r = np.asarray(res).astype(np.float32) + g * (1 - m[..., None])
    return Image.fromarray(np.clip(r, 0, 255).astype(np.uint8)), m


def mirror(img, W, H, ox, oy):
    """Fill by reflecting the image outward, heavily blurred and darkened (for textured backgrounds)."""
    w, h = img.size
    a = np.asarray(img).astype(np.float32)
    pt, pb, pl, pr = oy, H - oy - h, ox, W - ox - w
    full = np.pad(a, ((pt, pb), (pl, pr), (0, 0)), mode='symmetric')
    out = Image.fromarray(full.astype(np.uint8))
    blur = out.filter(ImageFilter.GaussianBlur(max(W, H) / 60))
    yy = np.arange(H)[:, None]; xx = np.arange(W)[None, :]
    fe = max(12, min(w, h) // 20)
    my = np.clip(np.minimum(yy - oy, oy + h - 1 - yy) / fe, 0, 1)
    mx = np.clip(np.minimum(xx - ox, ox + w - 1 - xx) / fe, 0, 1)
    m = np.clip(my * mx, 0, 1)
    dy = np.clip(np.maximum(oy - yy, yy - (oy + h - 1)) / max(1, max(pt, pb)), 0, 1)
    dx = np.clip(np.maximum(ox - xx, xx - (ox + w - 1)) / max(1, max(pl, pr, 1)), 0, 1)
    dark = 1 - 0.6 * np.maximum(dy, dx) ** 1.2
    b = np.asarray(blur).astype(np.float32) * dark[..., None]
    r = np.asarray(out).astype(np.float32) * m[..., None] + b * (1 - m[..., None])
    return Image.fromarray(np.clip(r, 0, 255).astype(np.uint8)), m


_sess = None
def depth_of(img):
    global _sess
    import onnxruntime as ort
    if _sess is None:
        _sess = ort.InferenceSession(os.path.join(B, 'models', 'da_vits.onnx'), providers=['CPUExecutionProvider'])
    W, H = img.size
    s = 700 / max(W, H)
    w14, h14 = max(14, round(W * s / 14) * 14), max(14, round(H * s / 14) * 14)
    x = np.asarray(img.resize((w14, h14), Image.BICUBIC)).astype(np.float32) / 255
    x = (x - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]
    x = x.transpose(2, 0, 1)[None].astype(np.float32)
    d = _sess.run(None, {'image': x})[0][0, 0]
    lo, hi = np.percentile(d, 2), np.percentile(d, 98)
    d = np.clip((d - lo) / max(1e-6, hi - lo), 0, 1)
    return d


meta = {}
pj = os.path.join(OUT, 'plates.json')
if os.path.exists(pj):
    meta = json.load(open(pj))
for pid, s in SHOTS.items():
    if ONLY and pid not in ONLY:
        continue
    im = Image.open(os.path.join(RAW, s['src'])).convert('RGB')
    SW, SH = im.size
    x0, y0, x1, y1 = s['crop']
    c = im.crop((round(x0 * SW), round(y0 * SH), round(x1 * SW), round(y1 * SH)))
    cw, ch = c.size
    ar = cw / ch
    if s.get('pad'):
        if ar > AR:   # too wide -> extend vertically
            W = cw; H = round(cw / AR); ox = 0; oy = round((H - ch) * s.get('align', 0.5))
        else:         # too tall -> extend horizontally
            H = ch; W = round(ch * AR); oy = 0; ox = round((W - cw) * 0.5)
        plate, m = (mirror if s.get('mode') == 'mirror' else extend)(c, W, H, ox, oy)
    else:
        plate, W, H, ox, oy = c, cw, ch, 0, 0
        m = np.ones((H, W), np.float32)
    # output size: cover-fit 1080x1920 with ~1.15x headroom
    par = W / H
    if par >= AR:
        OH = round(2208 * min(1.6, max(1.0, H / 2208))); OW = min(4096, round(OH * par))
    else:
        OW = round(1242 * min(1.6, max(1.0, W / 1242))); OH = min(4096, round(OW / par))
    plate_o = plate.resize((OW, OH), Image.LANCZOS)
    if max(cw / OW * W / cw, 1) and (cw * OW / W) < OW * 0.5:
        pass
    plate_o.save(os.path.join(OUT, pid + '.jpg'), quality=92)
    d = depth_of(plate_o)
    dm = Image.fromarray((d * 255).astype(np.uint8)).resize((OW // 2, OH // 2), Image.BICUBIC)
    mm = Image.fromarray((m * 255).astype(np.uint8)).resize((OW // 2, OH // 2), Image.BILINEAR)
    da = np.asarray(dm).astype(np.float32) * (0.15 + 0.85 * np.asarray(mm).astype(np.float32) / 255)
    dimg = Image.fromarray(np.clip(da, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.5))
    dimg.save(os.path.join(OUT, pid + '_d.png'))
    # source-normalized (u,v) -> plate uv: u_p = (ox + (u - x0) * SW) / W
    meta[pid] = dict(src=s['src'], size=[OW, OH], map=[SW / W, (ox - x0 * SW) / W, SH / H, (oy - y0 * SH) / H])
    print(pid, (OW, OH), 'src', (SW, SH), 'crop', (cw, ch), 'pad' if s.get('pad') else '')
json.dump(meta, open(pj, 'w'), indent=1)
