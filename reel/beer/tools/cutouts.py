"""Gilliam-style cut-outs: figure masks (colour threshold against the museum backdrop, limited by hand polygons in plate uv),
an RGBA sprite atlas per plate and a 'filled' plate with the figures painted out (inpaint), or a dark hole (mouth).
usage: python3 tools/cutouts.py BEER_DIR  ->  plates/{id}_fill.jpg, plates/{id}_spr.png, plates/cutouts.json"""
import json, sys
from pathlib import Path
import cv2, numpy as np

B = Path(sys.argv[1]); P = B / 'plates'
CUT = {
    'meketre': {'bg': 'grey', 'fill': 'smooth', 'sprites': {
        'kneaders': [(0.03, .43), (.29, .43), (.335, .53), (.34, .565), (.30, .57), (.24, .58), (.235, .60), (.15, .60), (.09, .597), (.09, .645), (.03, .645)],
        'middle': [(.52, .495), (.625, .495), (.655, .58), (.665, .70), (.58, .705), (.52, .672), (.455, .658), (.443, .625), (.48, .60)],
        'right': [(.86, .51), (.965, .51), (.99, .60), (.99, .712), (.85, .712), (.84, .62)]}},
    'bronze': {'bg': 'bronze', 'fill': 'smooth', 'sprites': {
        'soldier': [(.08, .27), (.47, .27), (.47, .42), (.55, .455), (.61, .47), (.615, .505), (.55, .51), (.48, .53), (.47, .575), (.40, .60),
                    (.33, .63), (.30, .66), (.295, .70), (.30, .78), (.19, .78), (.19, .65), (.08, .64)]}},
    'medal': {'bg': None, 'fill': 'hole', 'sprites': {
        'jaw': [(.535, .545), (.60, .553), (.635, .566), (.676, .571), (.678, .596), (.656, .613), (.60, .62), (.55, .614), (.52, .586)]}},
}

def poly_mask(shape, pts):
    h, w = shape
    m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.array([[x * w, y * h] for x, y in pts], np.int32)], 255)
    return m

def fg_mask(img, kind):
    f = img.astype(np.float32) / 255
    h, w = f.shape[:2]
    if kind == 'grey':          # neutral grey sweep: backdrop model from the left/right edge columns, interpolated across x
        L = f[:, : int(w * .022)].mean(1); Rr = f[:, int(w * .985):].mean(1)
        xs = np.linspace(0, 1, w)[None, :, None]
        bg = L[:, None, :] * (1 - xs) + Rr[:, None, :] * xs
        bg = cv2.GaussianBlur(bg, (0, 0), 9)
        d = np.abs(f - bg).max(2)
        sat = f.max(2) - f.min(2)
        m = ((d > .085) | (sat > .11)).astype(np.uint8) * 255
    elif kind == 'bronze':      # dark green-black bronze on a light grey backdrop with a soft cast shadow
        q = cv2.resize(f, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA); l = q.mean(2)
        mu = cv2.blur(l, (5, 5)); sd = np.sqrt(np.maximum(cv2.blur(l * l, (5, 5)) - mu * mu, 0))   # metal is textured, the backdrop smooth
        m = (((l < .5) & (sd > .02)) | (sd > .05) | (l < .3)).astype(np.uint8) * 255
        m = cv2.resize(m, (w, h), interpolation=cv2.INTER_LINEAR)
        m = (cv2.GaussianBlur(m, (0, 0), 2) > 127).astype(np.uint8) * 255
    else:
        return np.full((h, w), 255, np.uint8)
    k = max(3, int(min(h, w) * .004)) | 1
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k, k)))
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k * 3, k * 3)))
    # fill holes: flood the background from the border
    inv = 255 - m; ff = inv.copy(); msk = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, msk, (0, 0), 0)
    return m | ff

def keep_big(m, frac=.02):
    n, lab, st, _ = cv2.connectedComponentsWithStats((m > 127).astype(np.uint8))
    if n <= 1: return m
    big = st[1:, cv2.CC_STAT_AREA].max()
    keep = np.zeros_like(m)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] >= big * frac: keep[lab == i] = 255
    return keep

out = {}
for pid, cfg in CUT.items():
    img = cv2.imread(str(P / f'{pid}.jpg')); h, w = img.shape[:2]
    fg = fg_mask(img, cfg['bg'])
    masks = {}
    for name, pts in cfg['sprites'].items():
        m = poly_mask((h, w), pts) & fg
        masks[name] = keep_big(m)
    # sprite atlas: each sprite cropped to its bbox (+pad), placed side by side
    crops, x = [], 0
    pad = 6
    for name, m in masks.items():
        ys, xs = np.where(m > 0)
        x0, x1 = max(0, xs.min() - pad), min(w, xs.max() + pad + 1); y0, y1 = max(0, ys.min() - pad), min(h, ys.max() + pad + 1)
        a = cv2.GaussianBlur(m[y0:y1, x0:x1], (0, 0), 1.1)
        rgba = np.dstack([img[y0:y1, x0:x1], a])
        crops.append((name, rgba, (x0, y0, x1, y1)))
    AW = sum(c[1].shape[1] for c in crops) + 4 * len(crops); AH = max(c[1].shape[0] for c in crops)
    atlas = np.zeros((AH, AW, 4), np.uint8); spr = []
    for name, rgba, (x0, y0, x1, y1) in crops:
        ch, cw = rgba.shape[:2]
        atlas[:ch, x:x + cw] = rgba
        spr.append({'name': name, 'rect': [x0 / w, y0 / h, x1 / w, y1 / h], 'atlas': [x / AW, 0, (x + cw) / AW, ch / AH]})
        x += cw + 4
    cv2.imwrite(str(P / f'{pid}_spr.png'), atlas)
    union = np.zeros((h, w), np.uint8)
    for m in masks.values(): union |= m
    if cfg['fill'] == 'smooth':  # smooth studio backdrop: normalised convolution of the backdrop pixels only
        s = .25
        sm = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA).astype(np.float32)
        bgm = cv2.resize(255 - cv2.dilate(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))), (sm.shape[1], sm.shape[0])).astype(np.float32)[..., None] / 255
        est = np.zeros_like(sm); wsum = 0
        for sig in (6, 14, 30):               # fine scales win where they have support, coarse ones fill the big gaps
            num = cv2.GaussianBlur(sm * bgm, (0, 0), sig); den = cv2.GaussianBlur(bgm, (0, 0), sig)[..., None]
            ok = np.clip(den * 4, 0, 1)
            cur = num / np.maximum(den, 1e-4)
            est = cur if sig == 6 else est * okprev + cur * (1 - okprev)
            okprev = ok if sig == 6 else np.maximum(okprev, ok)
        est = cv2.GaussianBlur(est, (0, 0), 2)
        up = cv2.resize(est, (w, h), interpolation=cv2.INTER_CUBIC) + np.random.default_rng(3).normal(0, 3.5, (h, w, 1)).astype(np.float32)
        a = cv2.GaussianBlur(cv2.dilate(union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))).astype(np.float32) / 255, (0, 0), 3)[..., None]
        res = img.astype(np.float32) * (1 - a) + up * a
    elif cfg['fill'] == 'inpaint':
        s = .5
        sm = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
        mm = cv2.resize(cv2.dilate(union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (15, 15))), (sm.shape[1], sm.shape[0])) > 0
        filled = cv2.inpaint(sm, mm.astype(np.uint8) * 255, 12, cv2.INPAINT_TELEA)
        filled = cv2.GaussianBlur(filled, (0, 0), 2.5)
        up = cv2.resize(filled, (w, h), interpolation=cv2.INTER_CUBIC).astype(np.float32)
        noise = np.random.default_rng(3).normal(0, 4.5, (h, w, 1)).astype(np.float32)
        up = up + noise
        a = cv2.GaussianBlur(cv2.dilate(union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (11, 11))).astype(np.float32) / 255, (0, 0), 3)[..., None]
        res = img.astype(np.float32) * (1 - a) + up * a
    else:                       # dark mouth hole behind the jaw
        a = cv2.GaussianBlur(union.astype(np.float32) / 255, (0, 0), 2)[..., None]
        hole = np.zeros_like(img, np.float32); hole[:] = (8, 6, 14)
        res = img.astype(np.float32) * (1 - a) + hole * a
    cv2.imwrite(str(P / f'{pid}_fill.jpg'), np.clip(res, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 93])
    if cfg['fill'] == 'smooth':  # the depth map must lose the figures too, or the vitrine matte keeps their bright silhouette
        dep = cv2.imread(str(P / f'{pid}_d.png'), cv2.IMREAD_GRAYSCALE)
        dh, dw = dep.shape
        fgd = cv2.resize(cv2.dilate(fg, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (31, 31))), (dw, dh)) > 0
        un = cv2.resize(cv2.dilate(union, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (21, 21))), (dw, dh)).astype(np.float32) / 255
        dz = dep.astype(np.float32); m = (~fgd).astype(np.float32)
        num = cv2.GaussianBlur(dz * m, (0, 0), dw * .04); den = cv2.GaussianBlur(m, (0, 0), dw * .04)
        est = num / np.maximum(den, 1e-4)
        un = cv2.GaussianBlur(un, (0, 0), 3)
        cv2.imwrite(str(P / f'{pid}_fill_d.png'), np.clip(dz * (1 - un) + est * un, 0, 255).astype(np.uint8))
    out[pid] = {'sprites': spr}
    # preview: mask overlay + filled
    pv = img.copy(); pv[union > 0] = (pv[union > 0] * .4 + np.array([0, 0, 255]) * .6).astype(np.uint8)
    both = np.hstack([cv2.resize(pv, (w * 600 // h, 600)), cv2.resize(res.astype(np.uint8), (w * 600 // h, 600))])
    cv2.imwrite(str(B / f'work/cut/{pid}_prev.jpg'), both)
    print(pid, [(s['name'], [round(v, 3) for v in s['rect']]) for s in spr])
json.dump(out, open(P / 'cutouts.json', 'w'), indent=1)
