/* core.js — helpers, shared UI components and the night-room background.
   Everything here is deterministic: no clocks, no Math.random (seeded RNG only). */
(function () {
  'use strict';
  const R = (window.R = window.R || {});
  R.templates = R.templates || {};

  /* ---------- math / easing ---------- */
  R.clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  R.lerp = (a, b, u) => a + (b - a) * u;
  R.prog = (t, t0, d) => (d <= 0 ? (t >= t0 ? 1 : 0) : R.clamp((t - t0) / d));
  const E = (R.ease = {
    linear: (u) => u,
    in: (u) => u * u * u,
    out: (u) => 1 - Math.pow(1 - u, 3),
    inOut: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    outQuint: (u) => 1 - Math.pow(1 - u, 5),
    outBack: (u) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); },
    inOutSine: (u) => -(Math.cos(Math.PI * u) - 1) / 2,
  });
  /* pop-in scale 0..1 with overshoot; 0 before t0 */
  R.pop = (t, t0, d = 0.3) => (t < t0 ? 0 : E.outBack(R.prog(t, t0, d)));

  /* ---------- DOM ---------- */
  R.el = (tag, cls, parent, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  R.esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* set a style property only when it changed */
  R.css = (e, prop, val) => {
    const k = '_s' + prop;
    if (e[k] !== val) { e[k] = val; e.style.setProperty(prop, val); }
  };
  /* show/hide keeping the element's own inline display (e.g. flex) */
  R.show = (e, on) => {
    if (e._disp === undefined) e._disp = e.style.display && e.style.display !== 'none' ? e.style.display : '';
    R.css(e, 'display', on ? e._disp : 'none');
  };
  R.CHECK_SVG = '<svg class="ico-check" viewBox="0 0 24 24"><path d="M4 12.5l5.2 5.2L20 6.8" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  /* escape + **bold** + trailing ✓ as an SVG icon (fonts lack the glyph) + \n as line break */
  R.rich = (s) => {
    let h = R.esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    h = h.replace(/\s*✓/g, R.CHECK_SVG);
    if (h.includes('\n')) h = h.split('\n').map((l) => `<span class="ln">${l}</span>`).join('');
    return h;
  };

  /* ---------- formatting (ru) ---------- */
  R.fmtInt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  R.fmtDec = (n, d = 1) => n.toFixed(d).replace('.', ',');
  R.fmtMult = (m) => '×' + (m >= 10 ? R.fmtInt(m) : R.fmtDec(m, 1));
  R.tc = (t, fps) => {
    const tt = Math.max(0, t), m = Math.floor(tt / 60), s = Math.floor(tt % 60), f = Math.floor((tt * fps) % fps);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}:${String(f).padStart(2, '0')}`;
  };
  R.mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

  /* ---------- seeded randomness ---------- */
  R.rng = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  R.hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

  /* ---------- placeholder reel thumbnail (used when no image is given) ---------- */
  R.thumb = (parent, seed, image) => {
    const e = R.el('div', 'thumb', parent);
    if (image) { const im = R.el('img', 'thumb-img', e); im.src = image; return e; }
    const r = R.rng(seed * 7919 + 17);
    const h = Math.floor(r() * 360), h2 = (h + 25 + r() * 90) % 360;
    e.style.background = `radial-gradient(circle at ${18 + r() * 64}% ${30 + r() * 40}%, hsla(${h2},85%,58%,.55), rgba(0,0,0,0) 58%),` +
      `linear-gradient(${140 + r() * 60}deg, hsl(${h},36%,${15 + r() * 10}%), hsl(${(h + 40) % 360},44%,6%))`;
    const kind = Math.floor(r() * 3);
    if (kind === 0) { /* person silhouette */
      const c = `hsl(${h},25%,${8 + r() * 6}%)`;
      const head = R.el('div', 'ph', e); head.style.cssText = `left:${34 + r() * 14}%;top:44%;width:30%;aspect-ratio:1;border-radius:50%;background:${c}`;
      const bod = R.el('div', 'ph', e); bod.style.cssText = `left:18%;top:62%;width:64%;height:44%;border-radius:40% 40% 0 0;background:${c}`;
    } else if (kind === 1) { /* device / screen */
      const s = R.el('div', 'ph', e);
      s.style.cssText = `left:${16 + r() * 10}%;top:${36 + r() * 8}%;width:62%;height:34%;border-radius:8%;background:linear-gradient(160deg,hsla(${h2},60%,70%,.9),hsla(${h},50%,30%,.9));box-shadow:0 6px 16px rgba(0,0,0,.5)`;
    } else { /* round object */
      const s = R.el('div', 'ph', e);
      s.style.cssText = `left:${22 + r() * 14}%;top:${40 + r() * 10}%;width:50%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle at 35% 30%,hsl(${h2},90%,66%),hsl(${h2},70%,28%))`;
    }
    const lines = 1 + Math.floor(r() * 3);
    for (let i = 0; i < lines; i++) {
      const l = R.el('div', 'tl', e);
      l.style.top = 9 + i * 5.2 + '%';
      l.style.width = 40 + r() * 40 + '%';
      if (i === 0 && r() > 0.6) l.style.background = `hsl(${h2},90%,62%)`;
    }
    R.el('div', 'shade', e);
    return e;
  };

  /* ---------- UI components ---------- */
  R.ui = {};

  /* App window with chrome. Registers itself on ctx.win (runtime updates the meta text, {tc} = timecode). */
  R.ui.window = (ctx, p) => {
    const g = Object.assign({ x: 54, y: 240, w: 972, h: 893 }, p.window || {});
    const w = R.el('div', 'win', ctx.root);
    w.style.cssText = `left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px`;
    const head = R.el('div', 'win-head', w);
    R.el('div', 'dots', head, '<i></i><i></i><i></i>');
    if (p.logo !== false) R.el('div', 'logo', head, R.esc(p.logo == null ? 'К' : p.logo));
    R.el('div', 'title', head, `${R.esc(p.title == null ? 'контент-система' : p.title)}${p.screen ? `<span class="scr"> · ${R.esc(p.screen)}</span>` : ''}`);
    const meta = R.el('div', 'meta', head);
    const fmt = p.meta == null ? '03:55' : String(p.meta);
    meta.textContent = fmt.replace('{tc}', R.tc(ctx.start, ctx.fps));
    const body = R.el('div', 'win-body', w);
    const api = {
      el: w, head, body, g, w: g.w, h: g.h - 69,
      setMeta(tGlobal) { if (fmt.includes('{tc}')) { const s = fmt.replace('{tc}', R.tc(tGlobal, ctx.fps)); if (meta._txt !== s) { meta._txt = s; meta.textContent = s; } } },
    };
    ctx.win = api;
    ctx.origin = [g.x + g.w / 2, g.y + g.h / 2];
    return api;
  };

  /* Sticker: {text, at, x, y, rot=-4, size=44, out}. x/y = centre in frame px. Pops with overshoot. */
  R.ui.sticker = (parent, s) => {
    const e = R.el('div', 'sticker', parent, R.rich(s.text || ''));
    e.style.display = 'none';
    if (s.size) e.style.fontSize = s.size + 'px';
    if (s.color) e.style.background = s.color;
    const rot = s.rot == null ? -4 : s.rot, at = +s.at || 0;
    const x = s.x == null ? 540 : s.x, y = s.y == null ? 300 : s.y;
    return {
      el: e, at,
      update(t) {
        const vis = t >= at && !(s.out != null && t >= s.out + 0.18);
        R.show(e, vis);
        if (!vis) return;
        let k = R.lerp(0.25, 1, E.outBack(R.prog(t, at, 0.32)));
        let o = R.clamp((t - at) / 0.06);
        if (s.out != null && t > s.out) { const u = R.prog(t, s.out, 0.18); k *= 1 - 0.3 * u; o *= 1 - u; }
        R.css(e, 'transform', `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${rot}deg) scale(${k.toFixed(4)})`);
        R.css(e, 'opacity', o.toFixed(3));
      },
    };
  };

  /* Check circle: returns {el, set(t, tTick)} — ring until tTick, then pop-filled orange circle + drawn tick. */
  R.ui.check = (parent, size = 46) => {
    const e = R.el('div', 'ck', parent);
    e.style.width = e.style.height = size + 'px';
    e.innerHTML = '<svg viewBox="0 0 48 48"><circle class="ring" cx="24" cy="24" r="21.5"/><circle class="fill" cx="24" cy="24" r="23"/><path class="tick" d="M14 24.8l6.6 6.6L34.2 17.8"/></svg>';
    const fill = e.querySelector('.fill'), tick = e.querySelector('.tick'), ring = e.querySelector('.ring');
    return {
      el: e,
      set(t, tTick) {
        const on = tTick != null && t >= tTick;
        const k = on ? E.outBack(R.prog(t, tTick, 0.28)) : 0;
        R.css(fill, 'transform', `scale(${k.toFixed(4)})`);
        R.css(ring, 'opacity', on ? '0' : '1');
        const d = on ? 32 * (1 - E.out(R.prog(t, tTick + 0.06, 0.22))) : 32;
        R.css(tick, 'stroke-dashoffset', d.toFixed(2));
      },
    };
  };

  /* Animated counter on an element. c = {from, to, start, end, ease, format: 'int'|'mult'|'dec'} */
  R.ui.counter = (el, c) => {
    const f = c.format === 'mult' ? R.fmtMult : c.format === 'dec' ? (v) => R.fmtDec(v, 1) : R.fmtInt;
    return (t) => {
      const u = (E[c.ease] || E.out)(R.prog(t, c.start || 0, (c.end == null ? (c.start || 0) + 1.5 : c.end) - (c.start || 0)));
      const s = f(R.lerp(+c.from || 0, +c.to || 0, u));
      if (el._txt !== s) { el._txt = s; el.textContent = s; }
      return u;
    };
  };

  /* ---------- night room (vector, baked once into a canvas by the runtime) ---------- */
  R.room = {};
  R.room.svg = (o = {}) => {
    const ring = o.ring_light !== false;
    const moon = o.moon !== false;
    const W = 1080, H = 1920;
    const keys = [];
    /* keyboard: 5 rows in simple perspective + trackpad */
    const xl = (y) => 64 + ((y - 1300) / 200) * -104, xr = (y) => 1016 + ((y - 1300) / 200) * 104;
    for (let r = 0; r < 5; r++) {
      const y0 = 1310 + r * 24, h = 17 + r * 0.8, a = xl(y0) + 46, b = xr(y0) - 46, n = 14, gap = 6, kw = (b - a - gap * (n - 1)) / n;
      for (let k = 0; k < n; k++) {
        if (r === 4 && k > 3 && k < 10) { if (k === 4) keys.push(`<rect x="${(a + 4 * (kw + gap)).toFixed(1)}" y="${y0}" width="${(6 * kw + 5 * gap).toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="#222328"/>`); continue; }
        keys.push(`<rect x="${(a + k * (kw + gap)).toFixed(1)}" y="${y0}" width="${kw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" fill="#222328"/>`);
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
 <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#08090D"/><stop offset=".5" stop-color="#050506"/><stop offset="1" stop-color="#040404"/></linearGradient>
 <linearGradient id="pane" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1A2F66"/><stop offset="1" stop-color="#0F1B3E"/></linearGradient>
 <radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#3355AA" stop-opacity=".32"/><stop offset=".6" stop-color="#22397A" stop-opacity=".10"/><stop offset="1" stop-color="#22397A" stop-opacity="0"/></radialGradient>
 <radialGradient id="moonglow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#DDE6FF" stop-opacity=".42"/><stop offset="1" stop-color="#DDE6FF" stop-opacity="0"/></radialGradient>
 <linearGradient id="lid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3E4046"/><stop offset="1" stop-color="#303237"/></linearGradient>
 <linearGradient id="screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8E877E"/><stop offset=".7" stop-color="#7C756C"/><stop offset="1" stop-color="#6A645C"/></linearGradient>
 <linearGradient id="deck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#46484F"/><stop offset="1" stop-color="#383A40"/></linearGradient>
 <linearGradient id="front" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2E2F34"/><stop offset="1" stop-color="#1E1F23"/></linearGradient>
 <linearGradient id="desk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2A1D17"/><stop offset=".35" stop-color="#1A120E"/><stop offset="1" stop-color="#090605"/></linearGradient>
 <radialGradient id="vig" cx=".5" cy=".42" r=".78"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>
 <filter id="b8" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter>
 <filter id="b30" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#wall)"/>
<ellipse cx="230" cy="210" rx="520" ry="520" fill="url(#glow)"/>
<g>
 <rect x="18" y="-120" width="424" height="652" fill="#04060B"/>
 <rect x="32" y="-106" width="190" height="300" fill="url(#pane)"/>
 <rect x="236" y="-106" width="192" height="300" fill="url(#pane)"/>
 <rect x="32" y="208" width="190" height="310" fill="url(#pane)"/>
 <rect x="236" y="208" width="192" height="310" fill="url(#pane)"/>
 <circle cx="96" cy="300" r="2.2" fill="#C9D6FF" opacity=".8"/><circle cx="380" cy="350" r="1.6" fill="#C9D6FF" opacity=".6"/><circle cx="168" cy="40" r="1.8" fill="#C9D6FF" opacity=".7"/>
 ${moon ? `<circle cx="330" cy="110" r="88" fill="url(#moonglow)"/>
 <path d="M 322 70 A 42 42 0 1 1 322 150 A 50 50 0 0 0 322 70 Z" fill="#E7E5E2"/>` : ''}
</g>
<rect x="18" y="526" width="424" height="16" fill="#0A0C12"/>
<g>
 <rect x="62" y="292" width="1016" height="1052" rx="30" fill="url(#lid)"/>
 <rect x="88" y="318" width="964" height="996" rx="14" fill="url(#screen)"/>
 <rect x="88" y="318" width="964" height="996" rx="14" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="2"/>
</g>
<polygon points="-80,1546 1160,1546 1160,1920 -80,1920" fill="url(#desk)"/>
<polygon points="40,1600 520,1600 640,1760 -40,1760" fill="#FFF3E6" opacity=".05" filter="url(#b30)"/>
<polygon points="64,1300 1016,1300 1120,1500 -40,1500" fill="url(#deck)"/>
<polygon points="-40,1500 1120,1500 1120,1548 -40,1548" fill="url(#front)"/>
<line x1="-40" y1="1500" x2="1120" y2="1500" stroke="#62656D" stroke-width="2" opacity=".6"/>
<line x1="64" y1="1300" x2="1016" y2="1300" stroke="#55585F" stroke-width="2" opacity=".5"/>
${keys.join('')}
<polygon points="372,1437 708,1437 716,1492 364,1492" fill="#3D3F45" stroke="#51545B" stroke-width="1.5"/>
${ring ? `<g>
 <line x1="112" y1="1222" x2="72" y2="1332" stroke="#141416" stroke-width="7" stroke-linecap="round"/>
 <line x1="112" y1="1222" x2="112" y2="1338" stroke="#141416" stroke-width="7" stroke-linecap="round"/>
 <line x1="112" y1="1222" x2="152" y2="1332" stroke="#141416" stroke-width="7" stroke-linecap="round"/>
 <rect x="58" y="1140" width="110" height="84" rx="10" fill="#17171A"/>
 <circle cx="113" cy="1180" r="34" fill="none" stroke="#F4F4F4" stroke-width="10"/>
 <circle cx="113" cy="1180" r="52" fill="#FFFFFF" opacity=".06" filter="url(#b8)"/>
</g>` : ''}
<rect width="${W}" height="${H}" fill="url(#vig)"/>
</svg>`;
  };
})();
