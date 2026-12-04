/* art — full-bleed museum plate in WebGL: depth parallax, warm grade, depth-matte vitrine light, rays, dust, embers,
   bubbles, per-shot effects (fire, water ripple, living cells, liquid fill) and liquid transitions (pour / flash / ink).
   All scenes share one WebGL2 canvas that is moved into the active scene. Overlays (year counter, place, era rail,
   museum label, list, final title) are DOM on top.
   params: plate, depth (image paths), cam [{t, z, x, y}] (t: seconds | "@word" | "end"; x,y = plate uv of the view centre),
     orbit [ax, ay] (plate uv), focus (0..1), bg (0..1 how much the far background is darkened), grade {warm, sat, exp, con},
     spot [x, y, r, amount] (screen uv), fx {fire, embers, dust, bubbles, rays, ripple, ripple_at, cells:[cx,cy,r,amp],
     sick, fill:{top:[xl,xr,y], bot:[xl,xr,y], from_at, to_at, foam}}, light [x,y],
     trans {type: pour|flash|ink|cut, dur}, label {year, era, place, idx} | null, museum {title, meta} | null,
     list {items:[{text, at, strike_at}]}, title {big, small, at}, scrim (0..1 top darkening)
   gags inside the picture: sprites [{rect, atlas, pivot, keys:[[t, deg, dx, dy, scale, dur, ease]], osc:[[t0, t1, hz, deg, dy, phase]], shadow}]
     with sprite_tex (cut-out atlas; plate = the painted-out plate), fx.fill {keys:[[t, level, dur, ease]], painted},
     fx.bites [{x, y, r, at}], fx.bite_col, fx.pool {ell:[cx, cy, rx, ry], keys, drop}, fx.flood {keys:[[t, y]], mode: water|beer, wave,
     burst {x, y, at, dur}}, fx.key {rect, from_at, to_at} (red flames -> beer)
   VHS: vhs, glitch, rew, blue, drama, flashes, punch, shake, osd, mark, card */
(function () {
  'use strict';
  const R = window.R, E = R.ease;
  E.inQuad = E.inQuad || ((u) => u * u); E.outQuad = E.outQuad || ((u) => 1 - (1 - u) * (1 - u));
  E.inCubic = E.inCubic || E.in; E.inOutCubic = E.inOutCubic || E.inOut;
  R.pending = R.pending || [];
  const SHOTS = (R.artShots = R.artShots || []);
  let G = null;

  const VS = `#version 300 es
in vec2 a; out vec2 vUv;
void main(){ vUv = vec2(a.x * .5 + .5, .5 - a.y * .5); gl_Position = vec4(a, 0., 1.); }`;

  const FS = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D tA, dA, tB, dB;
uniform float uT, uMix, uSeed; uniform int uTrans; uniform vec2 uRes;
uniform vec4 uCam[2], uPar[2], uGrade[2], uSpot[2], uFx1[2], uFx2[2], uCells[2], uFillA[2], uFillB[2], uLoc[2], uFx3[2];
uniform vec4 uVhs, uVhs2; uniform vec2 uMB;
uniform sampler2D sA, sB;                                        /* cut-out atlases */
uniform vec4 uSR[6], uSU[6], uST[6], uSD[6];                     /* sprite k*3+i: plate rect, atlas rect, (pivot, angle, scale), (dx, dy, shadow, on) */
uniform vec4 uBite[4], uBiteC[2], uFlood[2], uFlood2[2], uPool[2], uPool2[2], uKey[2], uKey2[2];
vec2 gCA = vec2(0.);
const vec3 LU = vec3(.2126, .7152, .0722);
float ih(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec4 T(int k, vec2 uv){ return k == 0 ? texture(tA, uv) : texture(tB, uv); }
float D(int k, vec2 uv){ return k == 0 ? texture(dA, uv).r : texture(dB, uv).r; }
/* foam: soft lumps + small dark bubble rims, lit from the top-left */
vec3 foamCol(vec2 q, float lt){
  float v = noise(q * 38.) * .45 + noise(q * 90. + 3.1) * .3 + noise(q * 210. + 7.7) * .25;
  vec2 g = q * 150.; vec2 id = floor(g), f = fract(g) - .5; float h = hash(id + 11.);
  float rim = h > .55 ? smoothstep(.34, .28, length(f - (vec2(hash(id + 2.), hash(id + 5.)) - .5) * .3)) - smoothstep(.26, .18, length(f - (vec2(hash(id + 2.), hash(id + 5.)) - .5) * .3)) : 0.;
  return vec3(1., .965, .9) * (.8 + .32 * v) - rim * .14;
}
/* drips of foam hanging from a rim line y = top(x): a few capsules with round blobs at the ends; returns coverage, shade in .y */
vec2 drips(vec2 uv, float asp, float top, float ov, float seed, float x0, float x1){
  float best = 0., shade = 1.;
  for (int i = 0; i < 6; i++){
    float fi = float(i), h = hash(vec2(fi, seed));
    if (h < .25) continue;
    float cx = mix(x0, x1, (fi + .2 + .6 * hash(vec2(fi, seed + 1.))) / 6.);
    float rw = (.0045 + .005 * hash(vec2(fi, seed + 2.))) * smoothstep(0., .4, ov);
    float len = ov * (.012 + .038 * h);
    float y = uv.y - top;
    float dx = (uv.x - cx) * asp + .0008 * sin(uv.y * 120. + fi * 2.);
    float d = y < 0. ? 1. : (y < len ? abs(dx) - rw * (1. - .25 * y / max(len, 1e-4)) : length(vec2(dx, y - len)) - rw * 1.25);
    float cov = 1. - smoothstep(-.0015, .0005, d);
    if (cov > best){ best = cov; shade = .8 + .25 * (1. - clamp(dx / max(rw, 1e-4), -1., 1.) * .6) - .1 * step(len, y); }
  }
  return vec2(best, shade);
}
vec4 S(int k, vec2 uv, float b){ return k == 0 ? texture(sA, uv, b) : texture(sB, uv, b); }
/* one cut-out: inverse transform around the pivot (isotropic space), alpha from the atlas */
float spr(int k, int i, vec2 uv, float asp, float bias, out vec3 col){
  vec4 R = uSR[k * 3 + i], U = uSU[k * 3 + i], Tr = uST[k * 3 + i], Dd = uSD[k * 3 + i];
  vec2 q = uv - Dd.xy - Tr.xy; q.x *= asp;
  float cs = cos(-Tr.z), sn = sin(-Tr.z);
  q = mat2(cs, sn, -sn, cs) * q / Tr.w;
  q.x /= asp; q += Tr.xy;
  vec2 r = (q - R.xy) / (R.zw - R.xy);
  col = vec3(0.);
  if (r.x < 0. || r.y < 0. || r.x > 1. || r.y > 1.) return 0.;
  vec4 t = S(k, mix(U.xy, U.zw, r), bias);
  col = t.rgb; return t.a;
}
const float FA = 1080. / 1920.;

vec3 shot(int k, vec2 p){
  vec4 cam = uCam[k], par = uPar[k], g = uGrade[k], sp = uSpot[k], f1 = uFx1[k], f2 = uFx2[k], f3 = uFx3[k], L = uLoc[k];
  float lt = L.x, asp = L.y;
  /* water ripple (screen space) */
  float rip = 0.;
  if (f2.x > 0.){
    float rt = lt - f2.y;
    if (rt > 0.){
      vec2 d = (p - vec2(.5, .58)) * vec2(1., 1. / FA); float r = length(d);
      rip = smoothstep(0., .5, rt) * f2.x;
      float w = sin(r * 38. - rt * 7.) * exp(-r * 1.2) * rip;
      p += d / (r + 1e-4) * w * .006 * vec2(FA, 1.) + vec2(sin(p.y * 24. + rt * 3.), 0.) * .002 * rip;
    }
  }
  vec2 base = cam.xy + (p - .5) * cam.zw;
  vec2 uv = base; float d = 0.;
  for (int i = 0; i < 3; i++){ d = D(k, uv); uv = base + par.xy * (d - par.z); }
  /* living cells inside a circle (plate uv, r in plate-height units) */
  vec4 ce = uCells[k];
  if (f2.z > 0.){
    vec2 dd = (uv - ce.xy) * vec2(asp, 1.); float r = length(dd);
    float m = 1. - smoothstep(ce.z * .9, ce.z, r);
    vec2 q = uv * vec2(asp, 1.) * 34.;
    vec2 off = vec2(sin(q.y * 1.3 + lt * 2.3 + 2. * sin(q.x * .7 + lt * 1.1)), cos(q.x * 1.1 - lt * 1.9 + 2. * sin(q.y * .9 - lt * 1.3)));
    uv += off * f2.z * .0022 * m;
  }
  if (f1.x > 0.) uv += vec2(sin(uv.y * 60. + lt * 9.), cos(uv.x * 50. + lt * 7.)) * .0006 * f1.x;  /* heat shimmer */
  vec2 ca = (p - .5) * .0022 + gCA;
  vec2 mb = k == 0 ? uMB : vec2(0.);
  vec3 c;
  if (dot(mb, mb) > 1e-7){
    c = vec3(0.);
    for (int i = 0; i < 5; i++){ vec2 q = uv + mb * (float(i) / 4. - .5); c += vec3(T(k, q + ca).r, T(k, q).g, T(k, q - ca).b); }
    c /= 5.;
  } else c = vec3(T(k, uv + ca).r, T(k, uv).g, T(k, uv - ca).b);
  /* Gilliam cut-outs over the painted-out plate: soft drop shadow, then the paper figure */
  for (int i = 0; i < 3; i++){
    vec4 Dd = uSD[k * 3 + i];
    if (Dd.w <= 0.) continue;
    vec3 sc;
    float sh = spr(k, i, uv - vec2(.006 / asp, .009), asp, 3., sc);
    c *= 1. - Dd.z * sh;
    float a = spr(k, i, uv, asp, 0., sc);
    c = mix(c, sc, a);
  }
  /* bites: scalloped hole showing the backdrop, pale crumb along the edge (only on the bread) */
  for (int i = 0; i < 2; i++){
    vec4 b = uBite[k * 2 + i];
    if (b.w <= 0.) continue;
    vec2 dd = (uv - b.xy) * vec2(asp, 1.); float r = length(dd), an = atan(dd.y, dd.x);
    float re = b.z * (1. + .06 * sin(an * 11. + float(i) * 2.1) + .025 * sin(an * 27. + 1.)) * mix(.4, 1., b.w);
    float bw = b.z * .16, l0 = dot(c, LU), n = noise(uv * vec2(asp, 1.) * 900.);
    float crumb = smoothstep(re - .002, re, r) * (1. - smoothstep(re + bw * .5, re + bw, r)) * smoothstep(.12, .2, l0);
    float hole = 1. - smoothstep(re - .0025, re, r);
    c = mix(c, vec3(.96, .86, .64) * (.72 + .38 * n), crumb * .92);
    c = mix(c, uBiteC[k].rgb * (.85 + .3 * n), hole);
  }
  /* liquid fill (golden lager rising in a glass) */
  vec4 fa = uFillA[k], fb = uFillB[k];
  if (fa.w > 0.){
    float v = (uv.y - fa.z) / (fb.z - fa.z);
    float xl = mix(fa.x, fb.x, v), xr = mix(fa.y, fb.y, v);
    float ins = step(0., v) * step(v, 1.) * smoothstep(xl, xl + .012, uv.x) * (1. - smoothstep(xr - .012, xr, uv.x));
    float lev = mix(fb.z, fa.z, fa.w);
    float painted = f3.w;              /* 1: the painting already has beer in the glass; above the level it is drunk */
    float wob = .006 * sin(uv.x * 30. + lt * 6.) * (1. - fa.w * .7) + .002 * sin(uv.x * 71. - lt * 9.);
    float liq = ins * smoothstep(lev + wob - .003, lev + wob + .003, uv.y);
    float l = dot(c, LU);
    vec3 beer = vec3(1., .6, .13) * (.18 + 1.2 * l) + vec3(1., .92, .62) * pow(l, 3.) * .6;
    float depthFade = smoothstep(fb.z, lev, uv.y);
    beer *= 1. - .25 * depthFade;
    /* rising micro bubbles in the liquid */
    vec2 bq = vec2(uv.x * asp, uv.y) * 160.; bq.y += lt * 22.;
    vec2 bid = floor(bq); vec2 bf = fract(bq) - .5;
    float bh = hash(bid);
    float bub = bh > .93 ? smoothstep(.22, .05, length(bf - vec2(sin(lt * 3. + bh * 40.) * .2, 0.))) : 0.;
    beer += vec3(1., .95, .8) * bub * .5;
    float l0 = dot(c, LU);
    if (painted > .5){
      float emp = ins * (1. - liq) * step(fa.z, uv.y);
      vec3 glass = vec3(l0) * vec3(.55, .6, .6) * .5 + vec3(1., .97, .92) * pow(max(l0 - .25, 0.) / .75, 2.5) * .8;
      c = mix(c, glass, emp * .92);
      c = mix(c, beer, liq * .3);
    } else c = mix(c, beer, liq * .88);
    float fh = fb.w * (painted > .5 ? smoothstep(.9, 1., fa.w) : 1.) * (1. + 1.6 * max(fa.w - 1., 0.) / .15);
    if (fa.w > 1.){                     /* overflow: a foam dome above the rim and streaks down the front */
      float ov = clamp((fa.w - 1.) / .15, 0., 1.);
      float cx = (fa.x + fa.y) * .5, hw = (fa.y - fa.x) * .5 * (1. + .06 * ov);
      float dx = (uv.x - cx) / hw;
      float domeTop = fa.z - ov * .026 * pow(max(0., 1. - dx * dx), .35) - .005 * noise(vec2(uv.x * 80., lt * .5));
      float dome = step(abs(dx), 1.) * smoothstep(domeTop - .002, domeTop + .002, uv.y) * (1. - step(fa.z + .004, uv.y));
      vec3 fc = foamCol(uv * vec2(asp, 1.), lt);
      float dsh = .82 + .22 * smoothstep(fa.z, domeTop, uv.y) - .12 * smoothstep(.6, 1., abs(dx));
      c = mix(c, fc * dsh, dome);
      vec2 dr = drips(uv, asp, fa.z, ov, 5., fa.x + .02, fa.y - .02);
      c = mix(c, fc * dr.y * .95, dr.x);
    }
    float ftop = lev + wob - fh * (.75 + .25 * noise(vec2(uv.x * 60., lt)));
    float foam = ins * smoothstep(ftop - .003, ftop + .003, uv.y) * (1. - smoothstep(lev + wob - .002, lev + wob + .004, uv.y)) * step(.02, fa.w);
    float fn = noise(uv * vec2(asp, 1.) * 420.) * .6 + noise(uv * vec2(asp, 1.) * 160.) * .4;
    c = mix(c, foamCol(uv * vec2(asp, 1.), lt) * (.85 + .15 * smoothstep(lev, ftop, uv.y)), foam);
  }
  /* bowl of brew seen from above: the surface ellipse grows with the level, foam caps and spills over the front */
  vec4 pe = uPool[k], p2 = uPool2[k];
  if (p2.w > 0. && p2.x > 0.){
    float Lv = p2.x, Lc = clamp(Lv, 0., 1.);
    vec2 cen = pe.xy + vec2(0., p2.y * (1. - Lc)), rad = pe.zw * mix(.22, 1., sqrt(Lc));
    float e = length((uv - cen) / rad);
    float ins = 1. - smoothstep(.95, 1., e);
    float n1 = fbm(uv * vec2(asp, 1.) * 18. + vec2(lt * .12, -lt * .08));
    float l0 = dot(c, LU);
    vec3 brew = vec3(.78, .46, .14) * (.62 + .5 * n1);
    vec2 eq = (uv - cen) / rad;
    brew += vec3(1., .8, .45) * smoothstep(.55, .0, length(eq - vec2(-.35, -.3))) * .35;                 /* firelight on the surface */
    brew = mix(brew, vec3(.9, .76, .5), step(.82, noise(uv * vec2(asp, 1.) * 260.)) * .35);                /* husks */
    vec3 foamc = foamCol(uv * vec2(asp, 1.) + vec2(lt * .01, 0.), lt);
    float ring = smoothstep(.62, .95, e) * ins;
    float fn = noise(uv * vec2(asp, 1.) * 120. + lt * .3);
    brew = mix(brew, foamc * .95, ring * smoothstep(.35, .6, fn + .3 * ring));
    vec2 bq = vec2(uv.x * asp, uv.y) * 120.; vec2 bid = floor(bq), bfr = fract(bq) - .5;
    float bh = hash(bid + floor(lt * 3.));
    brew += vec3(1., .9, .7) * (bh > .965 ? smoothstep(.3, .1, length(bfr)) : 0.) * .35;
    c = mix(c, brew, ins);
    float ov = clamp((Lv - 1.) / .25, 0., 1.);
    if (ov > 0.){
      float h = ov * pe.w * .85;
      float ec = length((uv - vec2(pe.x, pe.y - h * .45)) / vec2(pe.z * 1.04, pe.w + h * .55)) + .04 * (noise(vec2(uv.x * asp * 45., 2.)) - .5);
      float cap = 1. - smoothstep(.97, 1., ec);
      float csh = .8 + .28 * smoothstep(pe.y + pe.w, pe.y - pe.w - h, uv.y);
      c = mix(c, foamc * csh, max(cap, ins * ov));
      float dx = (uv.x - pe.x) / (pe.z * 1.04);
      float frontY = pe.y + pe.w * 1.15 * sqrt(max(0., 1. - dx * dx));
      vec2 dr = drips(uv, asp, frontY - .004, ov, 3., pe.x - pe.z * .85, pe.x + pe.z * .85);
      c = mix(c, foamc * dr.y * .92, dr.x);
    }
  }
  /* key: red flames in a rect turn into flowing golden beer, wiping in from the top */
  vec4 kr = uKey[k], k2 = uKey2[k];
  if (k2.y > 0.){
    vec2 r = (uv - kr.xy) / (kr.zw - kr.xy);
    if (r.x > 0. && r.x < 1. && r.y > 0. && r.y < 1.){
      float m = 1. - smoothstep(k2.x - .08, k2.x, r.y);
      float red = smoothstep(.12, .3, c.r - c.g) * smoothstep(.0, .06, min(min(r.x, 1. - r.x), min(r.y, 1. - r.y)));
      float wh = smoothstep(.62, .8, dot(c, LU)) * smoothstep(.0, .08, c.r - c.b) * (1. - red);
      float flow = noise(vec2(uv.x * asp * 50., uv.y * 18. - lt * 4.5)) * .6 + noise(vec2(uv.x * asp * 120., uv.y * 50. - lt * 8.)) * .4;
      vec3 beer = vec3(.86, .42, .07) * (.45 + .8 * flow) + vec3(1., .9, .65) * pow(flow, 4.) * 1.1;
      float head = 1. - smoothstep(.1, .2, r.y + .05 * (noise(vec2(uv.x * asp * 60., lt)) - .5));
      vec3 fo = foamCol(uv * vec2(asp, 1.), lt);
      c = mix(c, mix(beer, fo, head), m * red * k2.y);
      c = mix(c, fo, m * wh * k2.y * .85);
    }
  }
  /* flood: water (or beer) rising over the whole plate, refraction, caustics, bubbles, a burst of 'bool' bubbles */
  vec4 fl = uFlood[k], fq = uFlood2[k];
  if (fl.y > 0.){
    float wv = fl.w * (.006 * sin(uv.x * asp * 24. + lt * 2.6) + .0035 * sin(uv.x * asp * 57. - lt * 4.1));
    float surf = fl.x + wv;
    float under = smoothstep(surf - .0015, surf + .0015, uv.y);
    float dep = clamp((uv.y - surf) * 3.5, 0., 1.);
    vec2 rq = uv + vec2(sin(uv.y * 90. + lt * 3.1), cos(uv.x * asp * 70. + lt * 2.3)) * .0025 * under;
    vec3 c2 = under > 0. ? T(k, rq).rgb : c;
    vec3 wc;
    if (fl.z < .5){
      wc = c2 * vec3(.4, .7, .86) * (1. - .5 * dep) + vec3(.01, .05, .085);
      float ca = pow(abs(sin(uv.x * asp * 38. + sin(uv.y * 28. + lt * 1.7) * 2. + lt) * sin(uv.y * 31. - lt * 1.3 + sin(uv.x * asp * 23.))), 7.);
      wc += vec3(.4, .7, .8) * ca * .3 * (1. - dep);
    } else {
      wc = vec3(1., .6, .13) * (.22 + 1.05 * dot(c2, LU)) * (1. - .4 * dep);
    }
    vec2 bq = vec2(uv.x * asp, uv.y) * 80.; bq.y += lt * 8.;
    vec2 bid = floor(bq), bfr = fract(bq) - .5; float bh = hash(bid + 7.);
    float bub = bh > .955 ? smoothstep(.26, .12, length(bfr - vec2(sin(lt * 4. + bh * 30.) * .2, 0.))) - smoothstep(.12, .0, length(bfr - vec2(sin(lt * 4. + bh * 30.) * .2, 0.))) * .5 : 0.;
    if (fq.z > 0.){                   /* big bubbles rising from a point (the drowned man says 'bool') */
      vec2 bp = (uv - fq.xy) * vec2(asp, 1.);
      vec2 q3 = vec2(bp.x * 34., uv.y * 34. + lt * 11.);
      vec2 i3 = floor(q3), f3b = fract(q3) - .5; float h3 = hash(i3 + 3.);
      float rr = .18 + .2 * h3;
      float big = (abs(bp.x) < .02 && uv.y < fq.y && h3 > .55) ? smoothstep(rr + .06, rr, length(f3b - vec2((h3 - .5) * .3, 0.))) - .6 * smoothstep(rr - .02, rr - .1, length(f3b - vec2((h3 - .5) * .3, 0.))) : 0.;
      bub += big * fq.z * 1.6;
    }
    wc += (fl.z < .5 ? vec3(.75, .92, 1.) : vec3(1., .93, .75)) * bub * .45;
    c = mix(c, wc, under * fl.y);
    float line = exp(-pow((uv.y - surf) * 700., 2.));
    c += (fl.z < .5 ? vec3(.55, .82, 1.) : vec3(1., .92, .8)) * line * .45 * fl.y;
    if (fl.z > .5){
      float ft = surf - .028 * (.6 + .4 * noise(vec2(uv.x * asp * 50., lt)));
      float foam = smoothstep(ft - .002, ft + .002, uv.y) * (1. - smoothstep(surf - .001, surf + .006, uv.y));
      float fn3 = noise(uv * vec2(asp, 1.) * 380.) * .6 + noise(uv * vec2(asp, 1.) * 130.) * .4;
      c = mix(c, vec3(1., .96, .87) * (.76 + .28 * fn3), foam * fl.y);
    }
  }
  /* grade */
  c *= g.z;
  float l = dot(c, LU);
  vec3 cs = mix(vec3(l), c, g.y);
  cs = (cs - .45) * g.w + .45;
  cs *= mix(vec3(1.), vec3(1.12, .97, .76), g.x);
  if (f3.x > 0.) cs = mix(cs, vec3(dot(cs, LU)) * vec3(.78, 1.02, .62), f3.x);           /* sickly */
  if (rip > 0.) cs = mix(cs, vec3(dot(cs, LU)) * vec3(.62, .86, 1.02), rip * .55);         /* cold water */
  /* depth-matte vitrine: far background sinks into warm dark */
  float bgm = 1. - smoothstep(.12, .42, d);
  cs = mix(cs, cs * vec3(.20, .15, .12) + vec3(.012, .008, .005), bgm * par.w);
  /* spotlight */
  if (sp.w > 0.){
    vec2 q = (p - sp.xy) * vec2(1., 1. / FA * FA * 1.7);
    float s = 1. - smoothstep(sp.z * .25, sp.z, length(q));
    cs *= mix(1., .22 + .95 * s, sp.w);
  }
  /* fire light from below-left */
  if (f1.x > 0.){
    float fl = .72 + .18 * sin(lt * 9.1) + .1 * sin(lt * 23.7 + 1.3) + .12 * (noise(vec2(lt * 6., 3.)) - .5) * 2.;
    float fall = smoothstep(1.25, .1, length((p - vec2(.25, 1.05)) * vec2(1., .8)));
    cs = mix(cs, cs * vec3(1.42, .86, .5) * fl * (.5 + .85 * fall), f1.x);
  }
  return max(cs, 0.);
}

vec3 particles(vec2 p, float t, float embers, float dust, vec3 dustCol){
  vec3 acc = vec3(0.);
  for (int l = 0; l < 3; l++){
    float fl = float(l);
    if (embers > 0.){
      float sc = 4. + fl * 4.;
      vec2 q = p * vec2(sc, sc / FA);
      q.y += t * (.55 + .3 * fl) * sc * .3;
      q.x += sin(q.y * .6 + fl * 3. + t * .7) * .35;
      vec2 id = floor(q), f = fract(q) - .5;
      float h = hash(id + fl * 17.);
      if (h > .8){
        vec2 of = vec2(hash(id + 1.3) - .5, hash(id + 2.7) - .5) * .6;
        float sz = (.035 + .06 * hash(id + 5.1)) * (1. + (2. - fl) * .5);
        float flk = .55 + .45 * sin(t * (5. + h * 9.) + h * 40.);
        float r = length(f - of);
        acc += vec3(1., .42, .1) * (smoothstep(sz, 0., r) + .35 * smoothstep(sz * 3., 0., r)) * flk * embers * (1. / (1. + fl * .6));
      }
    }
    if (dust > 0.){
      float sc = 7. + fl * 6.;
      vec2 q = p * vec2(sc, sc / FA);
      q += vec2(t * .12 * (1. + fl), -t * .08 * (1. + fl * .5)) * sc * .3;
      q += vec2(sin(q.y * .5 + t * .4), cos(q.x * .4 + t * .3)) * .3;
      vec2 id = floor(q), f = fract(q) - .5;
      float h = hash(id + 31. + fl * 7.);
      if (h > .86){
        vec2 of = vec2(hash(id + 3.3) - .5, hash(id + 6.1) - .5) * .7;
        float sz = .03 + .05 * hash(id + 8.2);
        float tw = .5 + .5 * sin(t * (1. + h * 3.) + h * 20.);
        acc += dustCol * smoothstep(sz, 0., length(f - of)) * tw * dust * .55;
      }
    }
  }
  return acc;
}

/* bubbles: xy = screen uv lens offset, z = rim, w = specular */
vec4 bubbles(vec2 p, float t, float amt){
  vec4 res = vec4(0.);
  if (amt <= 0.) return res;
  for (int l = 0; l < 3; l++){
    float fl = float(l);
    float sc = 4.5 + fl * 5.5;
    vec2 q = p * vec2(sc, sc / FA);
    q.y += t * (.35 + .22 * fl) * sc * .4;
    vec2 id = floor(q), f = fract(q) - .5;
    float h = hash(id + fl * 31. + 3.);
    if (h < amt * (.42 - .1 * fl)){
      float wob = sin(t * 2.6 + h * 50. + q.y * .8) * .1;
      vec2 of = vec2((hash(id + 4.2) - .5) * .5 + wob, (hash(id + 7.7) - .5) * .4);
      float Rr = (.09 + .2 * hash(id + 9.1)) * (l == 0 ? 1.2 : 1.);
      vec2 dd = f - of; float r = length(dd);
      if (r < Rr){
        float z = r / Rr;
        res.xy += -dd / vec2(sc, sc / FA) * (1. - z * z) * .85;
        res.z += smoothstep(.7, .96, z) * (1. - smoothstep(.96, 1., z)) * (l == 0 ? .6 : 1.);
        res.w += smoothstep(.32, 0., length(dd / Rr - vec2(-.33, -.38)));
      }
    }
  }
  return res;
}

float rays(vec2 p, vec2 Lp, float t){
  vec2 d = (p - Lp) * vec2(1., 1. / FA * FA * 1.6);
  float an = atan(d.y, d.x), r = length(d);
  float n = .5 + .25 * sin(an * 19. + 2. * sin(an * 6. + t * .25) + t * .15) + .25 * sin(an * 37. - t * .21 + 1.7);
  n = pow(clamp(n, 0., 1.), 4.);
  return n * exp(-r * 1.1) * smoothstep(0., .12, r);
}

void main(){
  vec2 p = vUv;
  float e = uMix; bool tr = e < 1.;
  /* VHS: line jitter, tracking band, head switching, glitch blocks, rewind bars */
  float vA = uVhs.x, gl = uVhs.y + (tr && uTrans == 4 ? sin(3.14159 * e) * 1.2 : 0.), rew = uVhs2.x;
  float line = floor(p.y * 360.), tf = floor(uT * 30.), jit = 0.;
  float tb = fract(uT * .11) * 1.6 - .3, band = exp(-pow((p.y - tb) * 22., 2.));
  if (vA > 0.){
    jit += (ih(vec2(line, tf)) - .5) * .0016 * vA;
    jit += band * vA * (ih(vec2(line, tf + 7.)) - .5) * .012;
    jit += smoothstep(.972, .995, p.y) * (.012 + .008 * sin(p.y * 900. + uT * 50.)) * vA;
  }
  if (gl > 0.){
    float blk = floor(p.y * 22. + ih(vec2(tf, 3.)) * 7.);
    if (ih(vec2(blk, tf)) < gl * .45) jit += (ih(vec2(blk, tf + 1.)) - .5) * .16 * gl;
    jit += sin(p.y * 40. + uT * 60.) * .004 * gl;
  }
  if (rew > 0.){
    for (int i = 0; i < 3; i++){ float yb = fract(uT * (1.3 + .4 * float(i)) + float(i) * .37); jit += exp(-pow((p.y - yb) * 40., 2.)) * (ih(vec2(line, tf + float(i))) - .5) * .09 * rew; }
    jit += (ih(vec2(floor(p.y * 90.), tf)) - .5) * .006 * rew;
  }
  p.x += jit;
  gCA = vec2(.0028 * vA + .018 * gl + .006 * rew, 0.);
  float w = tr ? (uTrans == 1 ? smoothstep(.2, .85, e) : uTrans == 2 ? smoothstep(.25, .7, e) : e) : 1.;
  vec4 fA = uFx1[0], fB = uFx1[1];
  vec4 f1 = tr ? mix(fB, fA, w) : fA;
  float rayA = uFx2[0].w, rayB = uFx2[1].w, ray = tr ? mix(rayB, rayA, w) : rayA;
  float bub = f1.w + (tr && uTrans == 1 ? sin(3.14159 * e) * .9 : 0.);
  vec4 bb = bubbles(p, uT, bub);
  vec2 pp = p + bb.xy;
  vec3 A = shot(0, pp), col = A;
  if (tr){
    vec3 Bc = shot(1, pp);
    if (uTrans == 1){            /* pour: the new era rises like beer filling a glass */
      float k = e * e * (3. - 2. * e);
      float lev = mix(1.1, -.12, k);
      float edge = lev + .014 * sin(p.x * 9. + uT * 5.) + .007 * sin(p.x * 23. - uT * 8.) + .004 * sin(p.x * 61. + uT * 11.);
      float m = smoothstep(edge - .002, edge + .002, p.y);
      col = mix(Bc, A, m);
      float under = m * exp(-(p.y - edge) * 9.);
      col = mix(col, col * vec3(1.15, .72, .28) + vec3(.06, .03, 0.), under * .7 * (1. - k * .6));
      float fh = .045;
      float ftop = edge - fh * (.55 + .45 * noise(vec2(p.x * 40., uT * 2.)));
      float foam = smoothstep(ftop - .003, ftop + .004, p.y) * (1. - m);
      float fn = noise(p * vec2(1., 1. / FA) * 260. + vec2(0., uT * 3.)) * .55 + noise(p * vec2(1., 1. / FA) * 90.) * .45;
      vec3 fc = vec3(1., .95, .84) * (.72 + .3 * fn);
      fc *= .85 + .15 * smoothstep(edge, ftop, p.y);
      col = mix(col, fc, foam * .96);
    } else if (uTrans == 2){     /* flash: warm overexposure crossfade */
      col = mix(Bc, A, w);
      float fl = sin(3.14159 * e); fl *= fl;
      col += vec3(1., .74, .42) * fl * .85;
    } else if (uTrans == 3){     /* ink: fbm dissolve with a gold edge */
      float n = fbm(p * vec2(3., 3. / FA) + uSeed);
      float th = e * 1.25 - .12;
      float m = smoothstep(th - .05, th, 1. - n);
      col = mix(Bc, A, m);
      float edgeG = smoothstep(th - .07, th - .02, 1. - n) * (1. - smoothstep(th - .02, th + .02, 1. - n));
      col += vec3(1., .7, .28) * edgeG * 1.1;
    } else if (uTrans == 4){     /* glitch: blocks switch to the new shot at random moments */
      float h = ih(vec2(floor(vUv.y * 16.), floor(uT * 24.)));
      col = e > .15 + .7 * h ? A : Bc;
    } else col = A;
  }
  /* bubbles: dark rim + specular */
  col = col * (1. - .35 * clamp(bb.z, 0., 1.)) + vec3(1., .95, .85) * (bb.z * .22 + bb.w * .55);
  /* light rays + particles */
  vec4 LA = uLoc[0]; vec2 Lp = LA.zw;
  float rr = rays(p, Lp, uT) * ray;
  col += vec3(1., .78, .48) * rr * .38;
  vec3 dc = mix(vec3(1., .86, .6), vec3(.78, .95, .45), uFx3[0].y);
  col += particles(p, uT, f1.y, f1.z * (.6 + 2.2 * rr), dc);
  /* vignette + grain */
  vec2 v = (p - .5) * vec2(1.05, .95);
  col *= 1. - .62 * pow(clamp(length(v) * 1.35, 0., 1.), 2.4);
  float top = uFx3[0].z;
  if (top > 0.) col *= 1. - top * .72 * smoothstep(.42, .0, p.y);
  col = col / (1. + col * .18) * 1.1;  /* soft shoulder */
  float gr = hash(p * uRes + fract(uT * 7.31) * 113.) - .5;
  col += gr * (.05 + .03 * vA) * (.6 + .4 * (1. - dot(col, LU)));
  if (vA > 0.){                 /* tape: milky blacks, softer colour, scanlines, tracking noise, head-switch strip */
    col = mix(col, vec3(dot(col, LU)), .1 * vA);
    col = col * (1. - .1 * vA) + vec3(.04, .035, .05) * vA;
    col *= 1. - .06 * vA * (.5 + .5 * sin(vUv.y * uRes.y * 1.0472));
    col += band * hash(vUv * uRes + uT) * .12 * vA;
    col = mix(col, vec3(hash(vUv * uRes + uT * 3.)) * .8, smoothstep(.972, .995, vUv.y) * .5 * vA);
  }
  float rowN = ih(vec2(floor(vUv.y * uRes.y / 2.), tf + 17.));
  if (rowN < gl * .02 + rew * .03 + vA * .0015) col += step(.45, ih(vec2(floor(vUv.x * 12. + rowN * 50.), tf))) * .45;
  float dr = uVhs.z;
  if (dr > 0.){                 /* drama: desaturate, crush the edges */
    col = mix(col, vec3(dot(col, LU)) * vec3(1.02, .98, .9), dr * .9);
    col *= 1. - dr * .55 * smoothstep(.15, .75, length((vUv - .5) * vec2(1., 1.6)));
    col = (col - .5) * (1. + .25 * dr) + .5;
  }
  col += uVhs2.w;
  if (uVhs.w > 0.) col = mix(col, vec3(.06, .14, .78) + (hash(vUv * uRes + uT) - .5) * .035 + band * .03, uVhs.w);   /* VCR blue screen */
  o = vec4(clamp(col, 0., 1.), 1.);
}`;

  function initGL(W, H) {
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    cv.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px`;
    const gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) throw new Error('art: WebGL2 unavailable');
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('art shader: ' + gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('art link: ' + gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    for (const n of ['tA', 'dA', 'tB', 'dB', 'sA', 'sB', 'uT', 'uMix', 'uSeed', 'uTrans', 'uRes', 'uCam', 'uPar', 'uGrade', 'uSpot', 'uFx1', 'uFx2', 'uFx3', 'uCells', 'uFillA', 'uFillB', 'uLoc', 'uVhs', 'uVhs2', 'uMB',
      'uSR', 'uSU', 'uST', 'uSD', 'uBite', 'uBiteC', 'uFlood', 'uFlood2', 'uPool', 'uPool2', 'uKey', 'uKey2'])
      U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(U.tA, 0); gl.uniform1i(U.dA, 1); gl.uniform1i(U.tB, 2); gl.uniform1i(U.dB, 3); gl.uniform1i(U.sA, 4); gl.uniform1i(U.sB, 5);
    gl.uniform2f(U.uRes, W, H);
    gl.viewport(0, 0, W, H);
    return { cv, gl, U, cache: new Map(), W, H };
  }
  function texOf(img) {
    const key = img.src;
    if (G.cache.has(key)) return G.cache.get(key);
    const gl = G.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    G.cache.set(key, t);
    return t;
  }

  /* ---------- fonts + style (once) ---------- */
  let styled = false;
  function style(p) {
    if (styled) return; styled = true;
    if (p.font) {
      const add = (f) => { document.fonts.add(f); R.pending.push(f.load().catch((e) => console.warn('art font', e))); };
      add(new FontFace('BeerSerif', `url(${p.font})`, { weight: '300 700', style: 'normal' }));
      if (p.font_italic) add(new FontFace('BeerSerif', `url(${p.font_italic})`, { weight: '300 700', style: 'italic' }));
    }
    const css = document.createElement('style');
    css.textContent = `
:root { --cap-text: #F7ECD4; --cap-dim: rgba(247,236,212,.42); --cap-hl: #F4B544; --cap-hl-dim: rgba(244,181,68,.45); }
#captions .cap-pill { font: 700 80px/1 'BeerSerif', Georgia, serif; letter-spacing: 0; text-transform: none; padding: 0 10px; }
#captions .cap-pill.noplate { text-shadow: 0 2px 1px rgba(0,0,0,.55), 0 6px 26px rgba(0,0,0,.9), 0 0 6px rgba(0,0,0,.75); }
.art-ov { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; color: #F4E9D2; }
.art-lab { position: absolute; left: 92px; top: 168px; }
.art-era { font: 600 25px/1 'Onest', sans-serif; letter-spacing: .32em; text-transform: uppercase; color: #E2B25A; height: 26px; position: relative; }
.art-era span { position: absolute; left: 0; top: 0; white-space: nowrap; }
.art-num { font: 500 176px/1 'BeerSerif', Georgia, serif; letter-spacing: -.01em; margin-top: 4px; font-variant-numeric: lining-nums tabular-nums; white-space: nowrap;
  text-shadow: 0 4px 30px rgba(0,0,0,.55); }
.art-rule { height: 2px; background: linear-gradient(90deg, #E2B25A, rgba(226,178,90,0)); margin: 10px 0 18px; transform-origin: 0 50%; }
.art-place { font: italic 500 44px/1.15 'BeerSerif', Georgia, serif; color: #F4E9D2; white-space: nowrap; text-shadow: 0 2px 18px rgba(0,0,0,.7); }
.art-rail { position: absolute; left: 50px; top: 186px; width: 2px; height: 210px; background: rgba(244,233,210,.16); }
.art-rail i { position: absolute; left: -3px; width: 8px; height: 8px; border-radius: 50%; background: rgba(244,233,210,.35); }
.art-rail b { position: absolute; left: -7px; width: 16px; height: 16px; border-radius: 50%; border: 2px solid #E2B25A; box-shadow: 0 0 14px rgba(226,178,90,.8); }
.art-mus { position: absolute; left: 92px; right: 200px; top: 1612px; font: italic 400 31px/1.22 'BeerSerif', Georgia, serif; color: rgba(244,233,210,.82);
  text-shadow: 0 2px 12px rgba(0,0,0,.9); }
.art-mus .m2 { font: 500 19px/1.4 'Onest', sans-serif; letter-spacing: .2em; text-transform: uppercase; color: rgba(226,178,90,.85); margin-top: 8px; font-style: normal; }
.art-mus:before { content: ''; position: absolute; left: -22px; top: 6px; bottom: 6px; width: 2px; background: rgba(226,178,90,.6); }
.art-list { position: absolute; left: 92px; top: 520px; font: italic 500 64px/1.12 'BeerSerif', Georgia, serif; }
.art-list:before { content: ''; position: absolute; left: -140px; top: -90px; width: 560px; height: 480px; background: radial-gradient(closest-side, rgba(12,8,5,.72), rgba(12,8,5,0)); }
.art-list div { position: relative; white-space: nowrap; text-shadow: 0 3px 20px rgba(0,0,0,.85); }
.art-list s { position: absolute; left: -8px; top: 52%; height: 5px; background: #D9452B; border-radius: 3px; transform-origin: 0 50%; text-decoration: none; }
.art-title { position: absolute; left: 0; right: 0; top: 640px; text-align: center; }
.art-title .b { font: 500 250px/1 'BeerSerif', Georgia, serif; font-variant-numeric: lining-nums; white-space: nowrap; text-shadow: 0 6px 40px rgba(0,0,0,.6); }
.art-title .s { font: italic 500 72px/1 'BeerSerif', Georgia, serif; color: #F4C66A; margin-top: 4px; text-shadow: 0 4px 24px rgba(0,0,0,.8); }
`;
    if (p.vhs) css.textContent += `
:root { --cap-text: #FFE94A; --cap-dim: #FFE94A; --cap-hl: #FFE94A; --cap-hl-dim: #FFE94A; }
#captions .cap-pill { font: 800 62px/1.1 'Onest', sans-serif; letter-spacing: .005em; padding: 0 12px; }
#captions .cap-pill.noplate { text-shadow: 3px 0 0 #000, -3px 0 0 #000, 0 3px 0 #000, 0 -3px 0 #000, 2px 2px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000, 0 6px 14px rgba(0,0,0,.7); }
.vhs .art-lab { left: 70px; top: 214px; }
.vhs .art-era { font: 700 30px/1 'JetBrains Mono', monospace; letter-spacing: .06em; color: #fff; text-shadow: 0 0 10px rgba(255,255,255,.55), 3px 3px 0 rgba(0,0,0,.55); }
.vhs .art-num { font: 700 112px/1 'JetBrains Mono', monospace; letter-spacing: -.02em; margin-top: 8px; color: #fff; text-shadow: 0 0 14px rgba(255,255,255,.5), 4px 4px 0 rgba(0,0,0,.6); }
.vhs .art-rule, .vhs .art-rail { display: none; }
.vhs .art-place { font: 700 34px/1.15 'JetBrains Mono', monospace; text-transform: uppercase; color: #fff; margin-top: 10px; text-shadow: 0 0 10px rgba(255,255,255,.45), 3px 3px 0 rgba(0,0,0,.6); }
.vhs .art-mus { top: 1668px; left: 70px; right: 180px; font: 500 21px/1.3 'JetBrains Mono', monospace; color: rgba(255,255,255,.7); text-shadow: 2px 2px 0 rgba(0,0,0,.8); }
.vhs .art-mus .m2 { font: 500 17px/1.4 'JetBrains Mono', monospace; letter-spacing: .08em; color: rgba(255,255,255,.5); margin-top: 4px; }
.vhs .art-mus:before { display: none; }
.vhs .art-list { left: 70px; top: 560px; font: 800 66px/1.18 'Onest', sans-serif; color: #fff; }
.vhs .art-list:before { left: -120px; top: -100px; width: 640px; height: 520px; background: radial-gradient(closest-side, rgba(0,0,0,.7), rgba(0,0,0,0)); }
.vhs .art-list div { text-shadow: 3px 3px 0 #000, 0 0 18px rgba(0,0,0,.9); }
.vhs .art-list s { height: 9px; background: #FF3B2F; top: 50%; box-shadow: 0 2px 0 rgba(0,0,0,.5); }
.vhs .art-list .ck { display: inline-block; margin-left: 18px; color: #4CFF6A; text-shadow: 0 0 16px rgba(76,255,106,.8), 3px 3px 0 #000; }
.osd { position: absolute; left: 70px; top: 140px; font: 700 52px/1 'JetBrains Mono', monospace; color: #fff; letter-spacing: .04em;
  text-shadow: 0 0 12px rgba(255,255,255,.6), 4px 4px 0 rgba(0,0,0,.55); white-space: nowrap; }
.mark { position: absolute; right: 64px; top: 136px; text-align: right; color: #fff; opacity: .58; }
.mark b { display: block; font: italic 900 50px/1 'Montserrat', sans-serif; letter-spacing: .02em; text-shadow: 3px 3px 0 rgba(0,0,0,.5); }
.mark i { display: block; font: 700 17px/1 'JetBrains Mono', monospace; letter-spacing: .22em; margin-top: 6px; font-style: normal; text-shadow: 2px 2px 0 rgba(0,0,0,.5); }
.card { position: absolute; left: 0; right: 0; top: 640px; text-align: center; color: #fff; font: 700 54px/1.3 'JetBrains Mono', monospace; text-shadow: 0 0 14px rgba(255,255,255,.4); }
.card .c1 { font-size: 104px; margin: 14px 0 40px; }
.card .c2 { font-size: 28px; letter-spacing: .06em; color: rgba(255,255,255,.85); }
.card .c3 { font-size: 21px; line-height: 1.55; color: rgba(255,255,255,.65); margin-top: 70px; padding: 0 100px; }
`;
    document.head.appendChild(css);
  }

  const fmt = (n) => { const v = Math.round(Math.abs(n)); return v < 10000 ? String(v) : String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009'); };
  const num = (v, d) => (v == null ? d : +v);

  function camKeys(p, dur) {
    const ks = (p.cam || [{ t: 0, z: 1.06, x: 0.5, y: 0.5 }]).map((k) => ({ t: k.t === 'end' ? dur : num(k.t, 0), z: num(k.z, 1.06), x: num(k.x, 0.5), y: num(k.y, 0.5), ease: k.ease || 'inOutSine' }));
    ks.sort((a, b) => a.t - b.t);
    return ks;
  }
  function camAt(sh, t) {
    const ks = sh.keys;
    let a = ks[0], b = ks[ks.length - 1];
    if (t <= a.t) b = a;
    else if (t >= b.t) a = b;
    else for (let i = 0; i + 1 < ks.length; i++) if (t >= ks[i].t && t <= ks[i + 1].t) { a = ks[i]; b = ks[i + 1]; break; }
    const u = a === b ? 0 : (E[b.ease] || E.inOutSine)(R.clamp((t - a.t) / (b.t - a.t)));
    let z = R.lerp(a.z, b.z, u);
    let x = R.lerp(a.x, b.x, u), y = R.lerp(a.y, b.y, u);
    for (const k of sh.p.punch || []) {          /* punch zooms: snap in, optional focus point, optional release */
      const at = num(k.at, 0); if (t < at) continue;
      let env = (E[k.ease] || E.outQuint || E.out)(R.clamp((t - at) / num(k.dur, 0.12)));
      if (k.hold != null && t > at + k.hold) env *= 1 - E.inOutSine(R.clamp((t - at - k.hold) / num(k.rel, 0.35)));
      z *= 1 + (num(k.z, 1.15) - 1) * env;
      if (k.x != null) { x = R.lerp(x, k.x, env); y = R.lerp(y, k.y, env); }
    }
    const FA = G.W / G.H, PA = sh.aspect;
    let vw, vh;
    if (PA >= FA) { vh = 1 / z; vw = FA / PA / z; } else { vw = 1 / z; vh = PA / FA / z; }
    const o = sh.orbit;
    const mx = Math.abs(o[0]) * 1.1 + 0.002, my = Math.abs(o[1]) * 1.1 + 0.002;
    x = vw / 2 + mx >= 1 - vw / 2 - mx ? 0.5 : R.clamp(x, vw / 2 + mx, 1 - vw / 2 - mx);
    y = vh / 2 + my >= 1 - vh / 2 - my ? 0.5 : R.clamp(y, vh / 2 + my, 1 - vh / 2 - my);
    for (const s of sh.p.shake || []) {          /* hand-held hit: decaying shake in screen fractions */
      const at = num(s.at, 0), d = num(s.dur, 0.4); if (t < at || t > at + d) continue;
      const q = (t - at) / d, amp = num(s.amp, 0.015) * (1 - q) * (1 - q);
      x += amp * vw * Math.sin(t * 71 + at * 13); y += amp * vh * Math.cos(t * 59 + at * 7);
    }
    return [x, y, vw, vh];
  }

  /* scalar keys [[t, value, dur, ease], ...]: from the previous value to the new one over dur */
  function kv(keys, t, d0) {
    let cur = d0;
    for (const k of keys || []) {
      if (t < k[0]) break;
      const u = (E[k[3]] || E.inOutSine)(R.clamp((t - k[0]) / (k[2] || 0.3)));
      cur = R.lerp(cur, k[1], u);
    }
    return cur;
  }
  /* sprite keys [[t, angle_deg, dx, dy, scale, dur, ease], ...] plus oscillations [[t0, t1, hz, angle_deg, dy]] */
  function sprAt(s, t) {
    let cur = [0, 0, 0, 1];
    for (const k of s.keys || []) {
      if (t < k[0]) break;
      const u = (E[k[6]] || E.inOutSine)(R.clamp((t - k[0]) / (k[5] || 0.2)));
      cur = cur.map((v, i) => R.lerp(v, k[i + 1] == null ? v : k[i + 1], u));
    }
    for (const o of s.osc || []) {
      if (t < o[0] || t > o[1]) continue;
      const env = Math.min(1, (t - o[0]) / 0.12, (o[1] - t) / 0.12), ph = Math.sin((t - o[0]) * o[2] * Math.PI * 2 + (o[5] || 0));
      cur[0] += (o[3] || 0) * ph * env; cur[2] += (o[4] || 0) * ph * env;
    }
    return cur;
  }

  function uniformsFor(sh, t) {
    const p = sh.p, fx = p.fx || {}, gr = p.grade || {};
    const k = R.clamp(t / Math.max(0.1, sh.dur));
    const ok = E.inOutSine(k) * 2 - 1;
    const o = sh.orbit;
    let fillLevel = 0;
    if (fx.fill && fx.fill.keys) fillLevel = Math.max(0.0001, kv(fx.fill.keys, t, num(fx.fill.level, 1)));
    else if (fx.fill) {
      const f = fx.fill;
      fillLevel = t < f.from_at ? 0 : t > f.to_at ? 1 : E.inOutSine((t - f.from_at) / (f.to_at - f.from_at));
      fillLevel = Math.max(fillLevel, 0.0001) * (t >= f.from_at ? 1 : 0);
    }
    const SP = p.sprites || [], sr = [], su = [], st = [], sd = [];
    for (let i = 0; i < 3; i++) {
      const s = SP[i];
      if (!s) { sr.push(0, 0, 1, 1); su.push(0, 0, 1, 1); st.push(0, 0, 0, 1); sd.push(0, 0, 0, 0); continue; }
      const v = sprAt(s, t);
      sr.push(...s.rect); su.push(...s.atlas); st.push(s.pivot[0], s.pivot[1], v[0] * Math.PI / 180, v[3]); sd.push(v[1], v[2], num(s.shadow, 0.45), 1);
    }
    const bites = [];
    for (let i = 0; i < 2; i++) {
      const b = (fx.bites || [])[i];
      bites.push(...(b ? [b.x, b.y, b.r, R.clamp((t - b.at) / 0.07)] : [0, 0, 0, 0]));
    }
    const bc = fx.bite_col || [0.03, 0.025, 0.02];
    const FL = fx.flood, PO = fx.pool, KY = fx.key;
    const flood = FL ? [kv(FL.keys, t, 1.05), 1, FL.mode === 'beer' ? 1 : 0, num(FL.wave, 1)] : [0, 0, 0, 0];
    const fb2 = FL && FL.burst ? [FL.burst.x, FL.burst.y, t >= FL.burst.at ? Math.min(1, (t - FL.burst.at) / 0.2) * (1 - R.clamp((t - FL.burst.at - num(FL.burst.dur, 1.6)) / 0.4)) : 0, 0] : [0, 0, 0, 0];
    const pool = PO ? PO.ell : [0, 0, 1, 1], pool2 = PO ? [kv(PO.keys, t, 0), num(PO.drop, 0.03), 0, 1] : [0, 0, 0, 0];
    const key = KY ? KY.rect : [0, 0, 1, 1], key2 = KY ? [E.inOutSine(R.clamp((t - KY.from_at) / (KY.to_at - KY.from_at))) * 1.1, t >= KY.from_at ? 1 : 0, 0, 0] : [0, 0, 0, 0];
    const cells = fx.cells || [0.5, 0.5, 0, 0];
    const light = p.light || [0.18, -0.05];
    const sickAt = fx.sick_at != null ? fx.sick_at : 0;
    const sick = fx.sick ? R.clamp((t - sickAt) / 0.5) * fx.sick : 0;
    const hopAt = fx.hop_at != null ? fx.hop_at : 1e9;
    const hop = fx.hop ? R.clamp((t - hopAt) / 0.8) * fx.hop : 0;
    const emb = fx.embers || 0;
    const dust = (fx.dust != null ? fx.dust : 0.5) + hop * 1.2;
    return {
      cam: camAt(sh, t),
      par: [o[0] * ok, o[1] * ok, num(p.focus, 0.5), num(p.bg, 0)],
      grade: [num(gr.warm, 0.7), num(gr.sat, 0.85), num(gr.exp, 1) * (p.fade_in ? R.clamp(t / p.fade_in) : 1), num(gr.con, 1.08)],
      spot: p.spot || [0.5, 0.5, 1, 0],
      fx1: [fx.fire || 0, emb, dust, (fx.bubbles || 0) + (fx.bubbles_at != null && t > fx.bubbles_at ? (fx.bubbles_more || 0.6) * R.clamp((t - fx.bubbles_at) / 0.6) : 0)],
      fx2: [fx.ripple || 0, num(fx.ripple_at, 1e9), cells[3] || 0, fx.rays != null ? fx.rays : 0.4],
      fx3: [sick, hop, num(p.scrim, 0.35), fx.fill && fx.fill.painted ? 1 : 0],
      sr, su, st, sd, bite: bites, bitec: [...bc, 0], flood, flood2: fb2, pool, pool2, key, key2,
      cells: [cells[0], cells[1], cells[2], 0],
      fillA: fx.fill ? [fx.fill.top[0], fx.fill.top[1], fx.fill.top[2], fillLevel] : [0, 0, 0, 0],
      fillB: fx.fill ? [fx.fill.bot[0], fx.fill.bot[1], fx.fill.bot[2], num(fx.fill.foam, 0.035)] : [0, 0, 0, 0],
      loc: [t, sh.aspect, light[0], light[1]],
    };
  }

  function vhsFor(sh, t) {
    const p = sh.p;
    let gl = 0;
    for (const g of p.glitch || []) { const q = (t - num(g.at, 0)) / num(g.dur, 0.4); if (q >= 0 && q <= 1) gl = Math.max(gl, num(g.amt, 1) * Math.pow(1 - q, 1.5)); }
    let fl = 0;
    for (const a of p.flashes || []) if (t >= a) fl = Math.max(fl, 0.55 * Math.exp(-(t - a) * 12));
    const dr = p.drama ? R.clamp((t - num(p.drama.at, 0)) / num(p.drama.dur, 0.3)) * num(p.drama.amt, 1) : 0;
    const bl = p.blue ? R.clamp((t - num(p.blue.at, 0)) / 0.08) : 0;
    const c1 = camAt(sh, t), c0 = camAt(sh, t - 1 / 30);
    let mb = [(c1[0] - c0[0]) * 0.6, (c1[1] - c0[1]) * 0.6];
    const ml = Math.hypot(mb[0], mb[1]);
    if (ml < 0.004) mb = [0, 0]; else if (ml > 0.08) mb = [mb[0] * 0.08 / ml, mb[1] * 0.08 / ml];
    return { a: [num(p.vhs, 0), gl, dr, bl], b: [p.rew ? 1 : 0, 0, 0, fl], mb };
  }

  function draw(cur, tl, prev, tp, e, ttype, tg) {
    const gl = G.gl, U = G.U;
    if (!cur.ready()) return;
    const a = uniformsFor(cur, tl), b = prev && prev.ready() ? uniformsFor(prev, tp) : a;
    const pack = (n) => new Float32Array([...a[n], ...b[n]]);
    gl.uniform4fv(U.uCam, pack('cam')); gl.uniform4fv(U.uPar, pack('par')); gl.uniform4fv(U.uGrade, pack('grade'));
    gl.uniform4fv(U.uSpot, pack('spot')); gl.uniform4fv(U.uFx1, pack('fx1')); gl.uniform4fv(U.uFx2, pack('fx2'));
    gl.uniform4fv(U.uFx3, pack('fx3')); gl.uniform4fv(U.uCells, pack('cells')); gl.uniform4fv(U.uFillA, pack('fillA'));
    gl.uniform4fv(U.uFillB, pack('fillB')); gl.uniform4fv(U.uLoc, pack('loc'));
    gl.uniform4fv(U.uSR, pack('sr')); gl.uniform4fv(U.uSU, pack('su')); gl.uniform4fv(U.uST, pack('st')); gl.uniform4fv(U.uSD, pack('sd'));
    gl.uniform4fv(U.uBite, pack('bite')); gl.uniform4fv(U.uBiteC, pack('bitec')); gl.uniform4fv(U.uFlood, pack('flood')); gl.uniform4fv(U.uFlood2, pack('flood2'));
    gl.uniform4fv(U.uPool, pack('pool')); gl.uniform4fv(U.uPool2, pack('pool2')); gl.uniform4fv(U.uKey, pack('key')); gl.uniform4fv(U.uKey2, pack('key2'));
    gl.uniform1f(U.uT, tg); gl.uniform1f(U.uMix, prev ? e : 1); gl.uniform1f(U.uSeed, cur.ctx.index * 7.13);
    gl.uniform1i(U.uTrans, { pour: 1, flash: 2, ink: 3, glitch: 4 }[ttype] || 0);
    const v = vhsFor(cur, tl);
    gl.uniform4fv(U.uVhs, new Float32Array(v.a)); gl.uniform4fv(U.uVhs2, new Float32Array(v.b)); gl.uniform2fv(U.uMB, new Float32Array(v.mb));
    const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
    bind(0, texOf(cur.img)); bind(1, texOf(cur.dep));
    const pb = prev && prev.ready() ? prev : cur;
    bind(2, texOf(pb.img)); bind(3, texOf(pb.dep));
    bind(4, texOf(cur.spr || cur.img)); bind(5, texOf(pb.spr || pb.img));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  R.templates.art = {
    build(ctx) {
      const p = ctx.params, root = ctx.root, W = ctx.spec.size[0], H = ctx.spec.size[1];
      style(p);
      if (!G) G = initGL(W, H);
      const img = R.el('img', '', root); img.style.display = 'none'; img.src = p.plate;
      const dep = R.el('img', '', root); dep.style.display = 'none'; dep.src = p.depth || p.plate;
      let spr = null;
      if (p.sprite_tex) { spr = R.el('img', '', root); spr.style.display = 'none'; spr.src = p.sprite_tex; }
      const sh = { ctx, p, img, dep, spr, dur: ctx.duration, orbit: p.orbit || [0.01, 0.004], aspect: 0.5625, keys: camKeys(p, ctx.duration) };
      sh.ready = () => img.complete && img.naturalWidth > 0 && dep.complete && dep.naturalWidth > 0 && (!spr || (spr.complete && spr.naturalWidth > 0)) && (sh.aspect = img.naturalWidth / img.naturalHeight);
      SHOTS[ctx.index] = sh;
      const prevP = ctx.index > 0 && ctx.spec.scenes[ctx.index - 1].template === 'art' ? ctx.spec.scenes[ctx.index - 1].params : null;
      const tr = Object.assign({ type: 'pour', dur: 0.62 }, p.trans || {});

      /* ---------- overlays ---------- */
      const ov = R.el('div', 'art-ov' + (p.vhs ? ' vhs' : ''), root);
      const lab = p.label, plab = prevP && prevP.label;
      let labUpd = null;
      if (lab) {
        const box = R.el('div', 'art-lab', ov);
        const era = R.el('div', 'art-era', box);
        const eraNew = R.el('span', '', era, R.esc(lab.era || ''));
        const eraOld = plab && plab.era !== lab.era ? R.el('span', '', era, R.esc(plab.era || '')) : null;
        const numEl = R.el('div', 'art-num', box, fmt(lab.year));
        const rule = R.el('div', 'art-rule', box); rule.style.width = '150px';
        const place = R.el('div', 'art-place', box, R.esc(lab.place || ''));
        const rail = R.el('div', 'art-rail', ov);
        const NE = 10, idx = num(lab.idx, 0), pidx = plab ? num(plab.idx, idx) : idx;
        for (let k = 0; k < NE; k++) { const d = R.el('i', '', rail); d.style.top = (k / (NE - 1)) * 210 - 3 + 'px'; }
        const mark = R.el('b', '', rail);
        const sameYear = plab && plab.year === lab.year, samePlace = plab && plab.place === lab.place;
        const fresh = !plab;
        labUpd = (t) => {
          const u = R.clamp((t - 0.08) / 0.85), ue = E.inOutCubic ? E.inOutCubic(u) : E.inOut(u);
          if (fresh) {
            const a = R.clamp(t / 0.6);
            box.style.opacity = a; box.style.transform = `translateY(${(1 - E.out(a)) * 24}px)`;
            rule.style.transform = `scaleX(${E.out(R.clamp((t - 0.2) / 0.7))})`;
            numEl.textContent = fmt(lab.year);
          } else {
            box.style.opacity = 1; box.style.transform = 'none'; rule.style.transform = 'none';
            numEl.textContent = sameYear ? fmt(lab.year) : fmt(R.lerp(plab.year, lab.year, ue));
          }
          if (eraOld) { eraOld.style.opacity = 1 - R.clamp(u * 2); eraNew.style.opacity = R.clamp(u * 2 - 1); }
          if (!samePlace || fresh) {
            const pu = R.clamp((t - 0.25) / 0.7);
            place.style.clipPath = `inset(-20% ${(1 - E.out(pu)) * 100}% -20% 0)`;
            place.style.opacity = R.clamp(pu * 3);
          }
          const mi = R.lerp(pidx, idx, E.inOut(R.clamp(t / 0.9)));
          mark.style.top = (mi / (NE - 1)) * 210 - 7 + 'px';
          rail.style.opacity = fresh ? R.clamp(t / 0.6) : 1;
        };
      } else if (plab) {
        /* label disappears */
        const box = R.el('div', 'art-lab', ov);
        R.el('div', 'art-era', box, `<span>${R.esc(plab.era || '')}</span>`);
        R.el('div', 'art-num', box, fmt(plab.year));
        const rule = R.el('div', 'art-rule', box); rule.style.width = '150px';
        R.el('div', 'art-place', box, R.esc(plab.place || ''));
        labUpd = (t) => { box.style.opacity = 1 - R.clamp(t / 0.25); };
      }
      let musUpd = null;
      if (p.museum) {
        const m = R.el('div', 'art-mus', ov, `${R.esc(p.museum.title)}<div class="m2">${R.esc(p.museum.meta || '')}</div>`);
        const same = prevP && prevP.museum && prevP.museum.title === p.museum.title;
        const at = num(p.museum.at, 0.45);
        musUpd = (t) => { const a = same ? 1 : R.clamp((t - at) / 0.5); m.style.opacity = a; m.style.transform = `translateY(${(1 - E.out(a)) * 12}px)`; };
      }
      let listUpd = null;
      if (p.list) {
        const L = R.el('div', 'art-list', ov);
        if (p.list.top) L.style.top = p.list.top + 'px';
        const rows = p.list.items.map((it) => {
          const d = R.el('div', '', L, R.esc(it.text));
          const s = it.strike_at != null ? R.el('s', '', d) : null;
          const ck = it.check_at != null ? R.el('b', 'ck', d, '\u2713') : null;
          return { d, s, it, ck };
        });
        listUpd = (t) => {
          for (const r of rows) {
            const a = R.clamp((t - num(r.it.at, 0)) / 0.35);
            r.d.style.opacity = a; r.d.style.transform = `translateX(${(1 - E.out(a)) * -30}px)`;
            if (r.s) {
              const w = r.d.offsetWidth + 16;
              r.s.style.width = w + 'px';
              const k = R.clamp((t - r.it.strike_at) / 0.3);
              r.s.style.transform = `scaleX(${E.out(k)}) rotate(-2deg)`;
              if (k > 0) r.d.style.color = `rgba(244,233,210,${1 - 0.45 * k})`;
            }
            if (r.ck) { const k = R.clamp((t - r.it.check_at) / 0.3); r.ck.style.opacity = R.clamp(k * 4); r.ck.style.transform = `scale(${R.lerp(2.2, 1, E.outBack(k))})`; }
          }
        };
      }
      let titleUpd = null;
      if (p.title) {
        const T = R.el('div', 'art-title', ov);
        const b = R.el('div', 'b', T, '');
        const s = R.el('div', 's', T, R.esc(p.title.small || ''));
        const at = num(p.title.at, 0), big = +p.title.big;
        titleUpd = (t) => {
          const u = R.clamp((t - at) / 1.0);
          b.textContent = fmt(big * E.out(u));
          T.style.opacity = R.clamp((t - at) / 0.3);
          s.style.opacity = R.clamp((t - at - 0.5) / 0.4);
          s.style.transform = `translateY(${(1 - E.out(R.clamp((t - at - 0.5) / 0.5))) * 20}px)`;
          const sc = 1 + 0.03 * R.clamp((t - at) / 3);
          T.style.transform = `scale(${sc})`;
        };
      }

      /* ---------- VHS overlays: OSD, watermark, end card ---------- */
      const osd = (p.osd || []).map((d) => { const el = R.el('div', 'osd', ov, R.esc(d.text)); el.style.display = 'none'; if (d.top) el.style.top = d.top + 'px'; return { d, el }; });
      const osdUpd = osd.length ? (t) => {
        for (const { d, el } of osd) {
          const vis = t >= num(d.at, 0) && (d.out == null || t < d.out);
          const on = vis && (!d.blink || Math.floor((t - num(d.at, 0)) * 2.2) % 2 === 0);
          el.style.display = on ? 'block' : 'none';
        }
      } : null;
      const mark = p.mark ? R.el('div', 'mark', ov, `<b>${R.esc(p.mark)}</b><i>${R.esc(p.mark_sub || '')}</i>`) : null;
      let cardUpd = null;
      if (p.card) {
        const C = R.el('div', 'card', ov, p.card.lines.map((l, i) => `<div class="c${i}">${R.esc(l)}</div>`).join(''));
        const at = num(p.card.at, 0);
        cardUpd = (t) => { C.style.opacity = t >= at ? 1 : 0; C.style.transform = `translateX(${(t >= at && t < at + 0.12 ? (Math.sin(t * 90) * 8) : 0).toFixed(1)}px)`; };
      }

      return {
        update(tl, tg) {
          if (G.cv.parentNode !== root) root.insertBefore(G.cv, root.firstChild);
          let prev = null, e = 1;
          if (ctx.index > 0 && tr.type !== 'cut' && tl < tr.dur && SHOTS[ctx.index - 1]) { prev = SHOTS[ctx.index - 1]; e = R.clamp(tl / tr.dur); }
          draw(sh, tl, prev, prev ? prev.dur + tl : 0, e, tr.type, tg == null ? ctx.start + tl : tg);
          if (labUpd) labUpd(tl); if (musUpd) musUpd(tl); if (listUpd) listUpd(tl); if (titleUpd) titleUpd(tl);
          if (osdUpd) osdUpd(tl); if (cardUpd) cardUpd(tl);
          if (mark) { const g = tg == null ? ctx.start + tl : tg; mark.style.transform = `translate(${(Math.sin(g * 0.7) * 3).toFixed(1)}px,${(Math.cos(g * 0.5) * 2).toFixed(1)}px)`; }
        },
        anchors: {},
        autoCursor: () => null,
      };
    },
  };
})();
