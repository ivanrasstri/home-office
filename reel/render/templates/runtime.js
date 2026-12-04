/* runtime.js — deterministic timeline. window.__setup(spec) once, then window.__frame(t) per frame.
   The whole picture is a pure function of t: scenes + transitions + camera + cursor + captions. */
(function () {
  'use strict';
  const R = window.R, E = R.ease;
  const S = (R.S = { scenes: [], fps: 30, W: 1080, H: 1920, total: 0, chunks: [], words: [], capIdx: -1, cap: {} });
  let frame, camera, roomCv, scenesEl, avatarEl, cursor, arrow, ringEl, capWrap, pill;

  const CURSOR_SVG = '<svg class="arrow" viewBox="0 0 50 58"><path d="M5 4 L5 44 L15.5 34.5 L22.5 51 L30 47.8 L23.2 31.6 L37.5 31.6 Z" fill="#F26425" stroke="#FFF4EC" stroke-width="3" stroke-linejoin="round"/></svg>';

  function skeleton() {
    frame = document.getElementById('frame');
    frame.innerHTML = '';
    camera = R.el('div', '', frame); camera.id = 'camera';
    roomCv = R.el('canvas', '', camera); roomCv.id = 'room';
    scenesEl = R.el('div', '', camera); scenesEl.id = 'scenes';
    avatarEl = R.el('img', 'avatar', camera); avatarEl.style.display = 'none';
    cursor = R.el('div', '', camera); cursor.id = 'cursor';
    cursor.innerHTML = CURSOR_SVG + '<div class="ring"></div>';
    arrow = cursor.querySelector('.arrow'); ringEl = cursor.querySelector('.ring');
    capWrap = R.el('div', '', frame); capWrap.id = 'captions';
    pill = R.el('div', 'cap-pill', capWrap);
  }

  async function loadFonts() {
    const f = ['400 20px Onest', '500 20px Onest', '600 20px Onest', '700 20px Onest', '800 20px Onest',
      '600 20px Montserrat', '700 20px Montserrat', '800 20px Montserrat', '900 20px Montserrat',
      '400 20px "JetBrains Mono"', '500 20px "JetBrains Mono"', '700 20px "JetBrains Mono"'];
    await Promise.all(f.flatMap((x) => [document.fonts.load(x, 'АБВабвЁё'), document.fonts.load(x, 'ABCabc0123×')]).map((p) => p.catch(() => {})));
    await document.fonts.ready;
  }

  async function bakeRoom(bg) {
    const k = bg.scale || 1.5;
    roomCv.width = Math.round(S.W * k); roomCv.height = Math.round(S.H * k);
    const g = roomCv.getContext('2d');
    g.fillStyle = bg.color || '#040404';
    g.fillRect(0, 0, roomCv.width, roomCv.height);
    if (bg.type === 'plain' || bg.type === 'none') return;
    const img = new Image();
    img.src = bg.image || 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(R.room.svg(bg));
    await img.decode();
    if (bg.image) { /* cover-fit a user image */
      const s = Math.max(roomCv.width / img.naturalWidth, roomCv.height / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      g.drawImage(img, (roomCv.width - w) / 2, (roomCv.height - h) / 2, w, h);
      if (bg.dim) { g.fillStyle = `rgba(0,0,0,${bg.dim})`; g.fillRect(0, 0, roomCv.width, roomCv.height); }
    } else g.drawImage(img, 0, 0, roomCv.width, roomCv.height);
  }

  function buildScenes(spec) {
    spec.scenes.forEach((sc, i) => {
      const root = R.el('div', 'scene', scenesEl);
      root.dataset.i = i;
      const tpl = R.templates[sc.template];
      if (!tpl) throw new Error(`Unknown template "${sc.template}". Known: ${Object.keys(R.templates).join(', ')}`);
      const ctx = { root, params: sc.params || {}, scene: sc, index: i, start: sc.start, duration: sc.duration, fps: S.fps,
        words: S.words, peaks: S.peaks, spec, origin: [S.W / 2, S.H / 2] };
      const api = tpl.build(ctx) || {};
      const st = [].concat(sc.stickers || [], sc.params && sc.params.sticker ? [sc.params.sticker] : [], (sc.params && sc.params.stickers) || []);
      const stickers = st.map((s) => R.ui.sticker(root, s));
      root.style.transformOrigin = `${ctx.origin[0]}px ${ctx.origin[1]}px`;
      S.scenes.push({ i, sc, root, api, ctx, stickers, start: sc.start, dur: sc.duration, path: null, clicks: [], anchors: {},
        trans: Object.assign({ type: 'card', duration: 0.3 }, spec.transition || {}, sc.transition || {}) });
    });
  }

  async function waitImages() {
    await Promise.all([...document.images].map((im) => (im.complete ? Promise.resolve() : new Promise((r) => { im.onload = im.onerror = r; }))
      .then(() => (im.naturalWidth ? im.decode().catch(() => {}) : null))));
  }

  function updateScene(s, tl, tg) {
    if (s.api.update) s.api.update(tl, tg == null ? s.start + tl : tg);
    for (const st of s.stickers) st.update(tl);
    if (s.ctx.win) s.ctx.win.setMeta(tg == null ? s.start + tl : tg);
  }

  /* ---------- cursor ---------- */
  function pointOf(v) {
    if (!v) return null;
    if (Array.isArray(v)) return { x: +v[0], y: +v[1] };
    if (v.getBoundingClientRect) { const r = v.getBoundingClientRect(); if (!r.width && !r.height) return null; return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
    if (typeof v === 'object' && 'x' in v) return { x: +v.x, y: +v.y };
    return null;
  }
  /* anchors are measured once, at each scene's end state, with camera and transitions off */
  function measureAnchors() {
    R.css(camera, 'transform', 'none');
    for (const s of S.scenes) {
      R.css(s.root, 'display', 'block'); R.css(s.root, 'transform', 'none'); R.css(s.root, 'opacity', '1'); R.css(s.root, 'filter', 'none');
      updateScene(s, Math.max(0, s.dur - 1e-3));
      const A = typeof s.api.anchors === 'function' ? s.api.anchors() : s.api.anchors || {};
      for (const k of Object.keys(A)) { const p = pointOf(A[k]); if (p) s.anchors[k] = p; }
      for (const w of Array.isArray(s.sc.cursor) ? s.sc.cursor : []) { /* CSS selectors as targets */
        const to = w && !Array.isArray(w) ? w.to : null;
        if (to && !s.anchors[to]) { let el = null; try { el = s.root.querySelector(to); } catch (e) { /* not a selector */ } const p = pointOf(el); if (p) s.anchors[to] = p; }
      }
      R.css(s.root, 'display', 'none');
    }
  }
  function buildPaths() {
    let prevEnd = null;
    for (const s of S.scenes) {
      let w = s.sc.cursor;
      if (w == null || w === 'auto') w = typeof s.api.autoCursor === 'function' ? s.api.autoCursor(s.anchors) : null;
      if (w === false || w === 'none' || !Array.isArray(w) || !w.length) { s.path = null; prevEnd = null; continue; }
      const pts = [];
      for (const raw of w) {
        const p = Array.isArray(raw) ? { t: raw[0], x: raw[1], y: raw[2], click: !!raw[3] } : Object.assign({}, raw);
        if (p.to != null) {
          const a = s.anchors[p.to];
          if (!a) { console.warn(`cursor target "${p.to}" not found in scene ${s.i} (${s.sc.template}); anchors: ${Object.keys(s.anchors).join(', ')}`); continue; }
          p.x = a.x + (+p.dx || 0); p.y = a.y + (+p.dy || 0);
        }
        if (p.x == null || p.y == null || !isFinite(p.x) || !isFinite(p.y)) continue;
        p.t = +p.t || 0; pts.push(p);
      }
      pts.sort((a, b) => a.t - b.t);
      if (!pts.length) { s.path = null; prevEnd = null; continue; }
      if (prevEnd && pts[0].t > 0.05) pts.unshift({ t: 0, x: prevEnd.x, y: prevEnd.y });
      s.path = pts; s.clicks = pts.filter((p) => p.click).map((p) => p.t);
      prevEnd = pts[pts.length - 1];
    }
  }
  function cursorAt(pts, t) {
    if (t <= pts[0].t) return pts[0];
    for (let k = 1; k < pts.length; k++) {
      const a = pts[k - 1], b = pts[k];
      if (t < b.t) {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        const md = Math.min(b.t - a.t, b.move != null ? +b.move : R.clamp(0.28 + d / 1500, 0.3, 0.8));
        const t0 = b.t - md;
        if (t <= t0) return a;
        const u = E.inOut((t - t0) / md), arc = Math.sin(Math.PI * u) * Math.min(36, d * 0.07);
        return { x: a.x + dx * u - (dy / (d || 1)) * arc, y: a.y + dy * u + (dx / (d || 1)) * arc };
      }
    }
    return pts[pts.length - 1];
  }
  function renderCursor(s, tl) {
    if (!s || !s.path) { R.css(cursor, 'display', 'none'); return; }
    R.css(cursor, 'display', 'block');
    const p = cursorAt(s.path, tl);
    const x = p.x + Math.sin(tl * 1.7 + s.i) * 1.5, y = p.y + Math.cos(tl * 1.3 + s.i) * 1.5;
    R.css(cursor, 'transform', `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)`);
    let press = 1, ring = -1;
    for (const c of s.clicks) {
      const u = tl - c;
      if (u > -0.07 && u < 0.16) press = Math.min(press, 0.82 + 0.18 * (u < 0 ? -u / 0.07 : u / 0.16));
      if (u >= 0 && u < 0.45) ring = u / 0.45;
    }
    R.css(arrow, 'transform', `scale(${press.toFixed(3)})`);
    if (ring >= 0) {
      const r = 8 + 36 * E.out(ring);
      R.css(ringEl, 'display', 'block');
      R.css(ringEl, 'width', (2 * r).toFixed(1) + 'px'); R.css(ringEl, 'height', (2 * r).toFixed(1) + 'px');
      R.css(ringEl, 'transform', `translate(${(-r).toFixed(1)}px,${(-r).toFixed(1)}px)`);
      R.css(ringEl, 'opacity', (1 - ring).toFixed(3));
    } else R.css(ringEl, 'display', 'none');
  }

  /* ---------- avatar (optional sprite, per-scene image override) ---------- */
  function renderAvatar(s) {
    const g = S.avatar, sc = s.sc.avatar;
    const src = sc === false ? null : typeof sc === 'string' ? sc : sc && sc.image ? sc.image : g && g.image;
    if (!src) { R.css(avatarEl, 'display', 'none'); return; }
    const o = Object.assign({ x: 270, y: 1350, h: 230 }, g || {}, typeof sc === 'object' ? sc : {});
    if (avatarEl._src !== src) { avatarEl._src = src; avatarEl.src = src; }
    avatarEl.className = 'avatar' + (o.pixel ? ' pixel' : '');
    R.css(avatarEl, 'display', 'block');
    R.css(avatarEl, 'height', o.h + 'px');
    R.css(avatarEl, 'transform', `translate(${o.x}px,${o.y}px) translate(-50%,-100%)`);
  }

  /* ---------- transitions & camera ---------- */
  function applyTrans(s, mode, e, type) {
    let tf = 'none', op = 1, fl = 'none', b = 0, dk = 0;
    if (mode === 'in') {
      if (type === 'card') { const u = E.outQuint(e); tf = `translateY(${((1 - u) * 520).toFixed(1)}px) scale(${(0.96 + 0.04 * u).toFixed(4)})`; op = R.clamp(e * 6); b = (1 - u) * 10; }
      else if (type === 'fade') op = e;
      else if (type === 'blur') { op = e; b = (1 - e) * 18; }
      else if (type === 'slide') tf = `translateX(${((1 - E.outQuint(e)) * S.W).toFixed(1)}px)`;
    } else if (mode === 'out') {
      if (type === 'card') { const u = E.out(e); tf = `translateY(${(-40 * u).toFixed(1)}px) scale(${(1 - 0.1 * u).toFixed(4)})`; op = 1 - u; b = u * 12; dk = 0.55 * u; }
      else if (type === 'fade') op = 1 - e;
      else if (type === 'blur') { op = 1 - e; b = e * 18; }
      else if (type === 'slide') tf = `translateX(${(-E.outQuint(e) * S.W).toFixed(1)}px)`;
    }
    if (b > 0.3 || dk > 0.01) fl = `${b > 0.3 ? `blur(${b.toFixed(1)}px)` : ''}${dk > 0.01 ? ` brightness(${(1 - dk).toFixed(3)})` : ''}`.trim();
    R.css(s.root, 'transform', tf); R.css(s.root, 'opacity', op.toFixed(3)); R.css(s.root, 'filter', fl);
  }
  function camState(s, tl) {
    const p = s.sc.push_in;
    let z0 = 1, z1 = 1, o = s.ctx.origin, ease = 'inOutSine';
    if (typeof p === 'number') z1 = 1 + p;
    else if (p && typeof p === 'object') {
      z0 = p.from != null ? +p.from : 1;
      z1 = p.to != null ? +p.to : z0 + (p.amount != null ? +p.amount : 0.05);
      if (Array.isArray(p.origin)) o = p.origin;
      if (p.ease && E[p.ease]) ease = p.ease;
    }
    const z = R.lerp(z0, z1, E[ease](R.clamp(tl / s.dur)));
    return { z, tx: o[0] * (1 - z), ty: o[1] * (1 - z) };
  }
  function applyCamera(i, tl, e) {
    const cur = S.scenes[i];
    let c = camState(cur, tl);
    if (e < 1 && i > 0) {
      const pv = S.scenes[i - 1], a = camState(pv, pv.dur), k = E.inOut(e);
      c = { z: R.lerp(a.z, c.z, k), tx: R.lerp(a.tx, c.tx, k), ty: R.lerp(a.ty, c.ty, k) };
    }
    R.css(camera, 'transform', c.z === 1 && !c.tx && !c.ty ? 'none' : `translate(${c.tx.toFixed(2)}px,${c.ty.toFixed(2)}px) scale(${c.z.toFixed(5)})`);
  }

  /* ---------- captions: chunk shows at its start, each word lights exactly at its own start ---------- */
  function findChunk(t) {
    const C = S.chunks;
    let lo = 0, hi = C.length - 1, ans = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (C[m].start <= t + 1e-6) { ans = m; lo = m + 1; } else hi = m - 1; }
    return ans >= 0 && t < C[ans].end - 1e-6 ? C[ans] : null;
  }
  function renderCaptions(t) {
    const c = findChunk(t);
    if (!c) { R.css(capWrap, 'display', 'none'); return; }
    R.css(capWrap, 'display', 'block');
    const cap = S.cap;
    if (S.capIdx !== c.i) {
      S.capIdx = c.i;
      pill.innerHTML = c.words.map((w) => `<span class="w${w.hl ? ' hl' : ''}">${R.esc(w.text)}</span>`).join(' ');
      pill.style.fontSize = cap.size + 'px';
      pill.style.transform = 'translate(-50%,-50%)'; pill._stransform = undefined;
      const maxW = S.W - 2 * cap.margin, w = pill.offsetWidth;
      if (w > maxW) pill.style.fontSize = ((cap.size * maxW) / w).toFixed(2) + 'px';
      c._spans = [...pill.children];
    }
    for (let k = 0; k < c._spans.length; k++) {
      const sp = c._spans[k], on = !cap.karaoke || t >= c.words[k].start - 1e-6;
      if (sp._on !== on) { sp._on = on; sp.classList.toggle('on', on); }
    }
    const u = t - c.start;
    const k = cap.pop ? R.lerp(cap.pop_from, 1, E.outBack(R.clamp(u / cap.pop_dur))) : 1;
    R.css(pill, 'transform', `translate(-50%,-50%) scale(${k.toFixed(4)})`);
    R.css(pill, 'opacity', cap.pop ? (0.55 + 0.45 * R.clamp(u / 0.05)).toFixed(3) : '1');
  }

  /* ---------- frame ---------- */
  function render(t) {
    const N = S.scenes.length;
    if (!N) return;
    let i = 0;
    while (i + 1 < N && t >= S.scenes[i + 1].start - 1e-9) i++;
    const cur = S.scenes[i], tl = t - cur.start, prev = i > 0 ? S.scenes[i - 1] : null;
    const tr = cur.trans, inTr = !!prev && tr.type !== 'cut' && tl < tr.duration;
    for (const s of S.scenes) if (s !== cur && !(inTr && s === prev)) R.css(s.root, 'display', 'none');
    R.css(cur.root, 'display', 'block'); R.css(cur.root, 'z-index', '2');
    updateScene(cur, tl, t);
    let e = 1;
    if (inTr) {
      e = R.clamp(tl / tr.duration);
      R.css(prev.root, 'display', 'block'); R.css(prev.root, 'z-index', '1');
      updateScene(prev, t - prev.start, t);
      applyTrans(prev, 'out', e, tr.type);
      applyTrans(cur, 'in', e, tr.type);
    } else applyTrans(cur, 'none', 1, tr.type);
    applyCamera(i, tl, inTr ? e : 1);
    renderAvatar(cur);
    renderCursor(cur, tl);
    renderCaptions(t);
  }

  window.__setup = async function (spec) {
    S.spec = spec; S.fps = spec.fps; S.W = spec.size[0]; S.H = spec.size[1];
    S.words = spec.words || []; S.peaks = spec.peaks || null; S.avatar = spec.avatar || null;
    const c = (spec.captions && spec.captions.render) || {};
    S.cap = Object.assign({ size: 54, y: 1402, margin: 56, karaoke: true, pop: true, pop_from: 0.86, pop_dur: 0.16, style: 'pill' }, c);
    S.chunks = (spec.captions && spec.captions.chunks) || [];
    document.documentElement.style.setProperty('--W', S.W + 'px');
    document.documentElement.style.setProperty('--H', S.H + 'px');
    skeleton();
    capWrap.style.top = S.cap.y + 'px';
    pill.style.left = S.W / 2 + 'px';
    if (S.cap.style === 'shadow') pill.classList.add('noplate');
    await loadFonts();
    await bakeRoom(spec.background || {});
    buildScenes(spec);
    if (R.pending && R.pending.length) await Promise.all(R.pending);  /* async template setup (fonts etc.) */
    await waitImages();
    measureAnchors();
    buildPaths();
    S.total = spec.duration;
    return { scenes: S.scenes.length, total: S.total, anchors: S.scenes.map((s) => Object.keys(s.anchors)) };
  };
  window.__frame = function (t) { render(t); return true; };
  /* caption state after the last __frame (used by --check) */
  window.__capState = function () {
    if (capWrap.style.display === 'none') return null;
    return [...pill.children].map((sp) => ({ text: sp.textContent, on: sp.classList.contains('on') }));
  };
  /* global times of stickers and cursor clicks (used for optional SFX) */
  window.__events = function () {
    const st = [], cl = [];
    for (const s of S.scenes) {
      for (const k of s.stickers) if (k.at >= 0 && k.at < s.dur) st.push(+(s.start + k.at).toFixed(4));
      for (const c of s.clicks) if (c >= 0 && c < s.dur) cl.push(+(s.start + c).toFixed(4));
      for (const h of (s.api && s.api.hits) || []) if (h >= 0 && h < s.dur) st.push(+(s.start + h).toFixed(4)); /* optional template accents */
    }
    return { stickers: st, clicks: cl };
  };
})();
