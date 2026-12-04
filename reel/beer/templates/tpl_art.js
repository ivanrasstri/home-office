/* art — full-bleed museum plate in WebGL: depth parallax, warm grade, depth-matte vitrine light, rays, dust, embers,
   bubbles, per-shot effects (fire, water ripple, living cells, liquid fill) and liquid transitions (pour / flash / ink).
   All scenes share one WebGL2 canvas that is moved into the active scene. Overlays (year counter, place, era rail,
   museum label, list, final title) are DOM on top.
   params: plate, depth (image paths), cam [{t, z, x, y}] (t: seconds | "@word" | "end"; x,y = plate uv of the view centre),
     orbit [ax, ay] (plate uv), focus (0..1), bg (0..1 how much the far background is darkened), grade {warm, sat, exp, con},
     spot [x, y, r, amount] (screen uv), fx {fire, embers, dust, bubbles, rays, ripple, ripple_at, cells:[cx,cy,r,amp],
     sick, fill:{top:[xl,xr,y], bot:[xl,xr,y], from_at, to_at, foam}}, light [x,y],
     trans {type: pour|flash|ink|cut, dur}, label {year, era, place, idx} | null, museum {title, meta} | null,
     list {items:[{text, at, strike_at}]}, title {big, small, at}, scrim (0..1 top darkening) */
(function () {
  'use strict';
  const R = window.R, E = R.ease;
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
const vec3 LU = vec3(.2126, .7152, .0722);
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++){ s += a * noise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec4 T(int k, vec2 uv){ return k == 0 ? texture(tA, uv) : texture(tB, uv); }
float D(int k, vec2 uv){ return k == 0 ? texture(dA, uv).r : texture(dB, uv).r; }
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
  vec2 ca = (p - .5) * .0022;
  vec3 c = vec3(T(k, uv + ca).r, T(k, uv).g, T(k, uv - ca).b);
  /* liquid fill (golden lager rising in a glass) */
  vec4 fa = uFillA[k], fb = uFillB[k];
  if (fa.w > 0.){
    float v = (uv.y - fa.z) / (fb.z - fa.z);
    float xl = mix(fa.x, fb.x, v), xr = mix(fa.y, fb.y, v);
    float ins = step(0., v) * step(v, 1.) * smoothstep(xl, xl + .012, uv.x) * (1. - smoothstep(xr - .012, xr, uv.x));
    float lev = mix(fb.z, fa.z, fa.w);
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
    c = mix(c, beer, liq * .88);
    float fh = fb.w;
    float ftop = lev + wob - fh * (.75 + .25 * noise(vec2(uv.x * 60., lt)));
    float foam = ins * smoothstep(ftop - .003, ftop + .003, uv.y) * (1. - smoothstep(lev + wob - .002, lev + wob + .004, uv.y)) * step(.02, fa.w);
    float fn = noise(uv * vec2(asp, 1.) * 420.) * .6 + noise(uv * vec2(asp, 1.) * 160.) * .4;
    c = mix(c, vec3(1., .96, .87) * (.78 + .26 * fn), foam);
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
  col += gr * .05 * (.6 + .4 * (1. - dot(col, LU)));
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
    for (const n of ['tA', 'dA', 'tB', 'dB', 'uT', 'uMix', 'uSeed', 'uTrans', 'uRes', 'uCam', 'uPar', 'uGrade', 'uSpot', 'uFx1', 'uFx2', 'uFx3', 'uCells', 'uFillA', 'uFillB', 'uLoc'])
      U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(U.tA, 0); gl.uniform1i(U.dA, 1); gl.uniform1i(U.tB, 2); gl.uniform1i(U.dB, 3);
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
    const z = R.lerp(a.z, b.z, u);
    let x = R.lerp(a.x, b.x, u), y = R.lerp(a.y, b.y, u);
    const FA = G.W / G.H, PA = sh.aspect;
    let vw, vh;
    if (PA >= FA) { vh = 1 / z; vw = FA / PA / z; } else { vw = 1 / z; vh = PA / FA / z; }
    const o = sh.orbit;
    const mx = Math.abs(o[0]) * 1.1 + 0.002, my = Math.abs(o[1]) * 1.1 + 0.002;
    x = vw / 2 + mx >= 1 - vw / 2 - mx ? 0.5 : R.clamp(x, vw / 2 + mx, 1 - vw / 2 - mx);
    y = vh / 2 + my >= 1 - vh / 2 - my ? 0.5 : R.clamp(y, vh / 2 + my, 1 - vh / 2 - my);
    return [x, y, vw, vh];
  }

  function uniformsFor(sh, t) {
    const p = sh.p, fx = p.fx || {}, gr = p.grade || {};
    const k = R.clamp(t / Math.max(0.1, sh.dur));
    const ok = E.inOutSine(k) * 2 - 1;
    const o = sh.orbit;
    let fillLevel = 0;
    if (fx.fill) {
      const f = fx.fill;
      fillLevel = t < f.from_at ? 0 : t > f.to_at ? 1 : E.inOutSine((t - f.from_at) / (f.to_at - f.from_at));
      fillLevel = Math.max(fillLevel, 0.0001) * (t >= f.from_at ? 1 : 0);
    }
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
      fx3: [sick, hop, num(p.scrim, 0.35), 0],
      cells: [cells[0], cells[1], cells[2], 0],
      fillA: fx.fill ? [fx.fill.top[0], fx.fill.top[1], fx.fill.top[2], fillLevel] : [0, 0, 0, 0],
      fillB: fx.fill ? [fx.fill.bot[0], fx.fill.bot[1], fx.fill.bot[2], num(fx.fill.foam, 0.035)] : [0, 0, 0, 0],
      loc: [t, sh.aspect, light[0], light[1]],
    };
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
    gl.uniform1f(U.uT, tg); gl.uniform1f(U.uMix, prev ? e : 1); gl.uniform1f(U.uSeed, cur.ctx.index * 7.13);
    gl.uniform1i(U.uTrans, { pour: 1, flash: 2, ink: 3 }[ttype] || 0);
    const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
    bind(0, texOf(cur.img)); bind(1, texOf(cur.dep));
    const pb = prev && prev.ready() ? prev : cur;
    bind(2, texOf(pb.img)); bind(3, texOf(pb.dep));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  R.templates.art = {
    build(ctx) {
      const p = ctx.params, root = ctx.root, W = ctx.spec.size[0], H = ctx.spec.size[1];
      style(p);
      if (!G) G = initGL(W, H);
      const img = R.el('img', '', root); img.style.display = 'none'; img.src = p.plate;
      const dep = R.el('img', '', root); dep.style.display = 'none'; dep.src = p.depth || p.plate;
      const sh = { ctx, p, img, dep, dur: ctx.duration, orbit: p.orbit || [0.01, 0.004], aspect: 0.5625, keys: camKeys(p, ctx.duration) };
      sh.ready = () => img.complete && img.naturalWidth > 0 && dep.complete && dep.naturalWidth > 0 && (sh.aspect = img.naturalWidth / img.naturalHeight);
      SHOTS[ctx.index] = sh;
      const prevP = ctx.index > 0 && ctx.spec.scenes[ctx.index - 1].template === 'art' ? ctx.spec.scenes[ctx.index - 1].params : null;
      const tr = Object.assign({ type: 'pour', dur: 0.62 }, p.trans || {});

      /* ---------- overlays ---------- */
      const ov = R.el('div', 'art-ov', root);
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
          return { d, s, it };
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

      return {
        update(tl, tg) {
          if (G.cv.parentNode !== root) root.insertBefore(G.cv, root.firstChild);
          let prev = null, e = 1;
          if (ctx.index > 0 && tr.type !== 'cut' && tl < tr.dur && SHOTS[ctx.index - 1]) { prev = SHOTS[ctx.index - 1]; e = R.clamp(tl / tr.dur); }
          draw(sh, tl, prev, prev ? prev.dur + tl : 0, e, tr.type, tg == null ? ctx.start + tl : tg);
          if (labUpd) labUpd(tl); if (musUpd) musUpd(tl); if (listUpd) listUpd(tl); if (titleUpd) titleUpd(tl);
        },
        anchors: {},
        autoCursor: () => null,
      };
    },
  };
})();
