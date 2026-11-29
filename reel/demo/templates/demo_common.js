/* demo_common.js — общие мелочи для шаблонов демо «аниматик-система» (подключается первым через extra_templates). */
(function () {
  'use strict';
  const R = window.R, E = R.ease;
  const D = (R.demo = {});

  D.img = (parent, src, css) => {
    const im = R.el('img', '', parent);
    if (src) im.src = src;
    im.draggable = false;
    im.style.cssText = 'position:absolute;display:block;object-fit:cover;' + (css || '');
    return im;
  };
  /* rounded frame with an image inside */
  D.frame = (parent, src, x, y, w, h, r = 10) => {
    const b = R.el('div', '', parent);
    b.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${r}px;overflow:hidden;background:#2A2420`;
    b._img = src ? D.img(b, src, 'inset:0;width:100%;height:100%') : null;
    return b;
  };
  D.BADGE = {
    wan: ['Wan 2.2', 'background:var(--accent);color:#1C0C05'],
    ltx: ['LTX-2.5', 'background:var(--cream);color:var(--ink)'],
    none: ['без ИИ', 'background:var(--panel3);color:var(--text2)'],
  };
  D.badge = (parent, kind, size = 24) => {
    const [txt, css] = D.BADGE[kind] || [kind, 'background:var(--panel3);color:var(--text)'];
    const b = R.el('div', '', parent, R.esc(txt));
    b.style.cssText = `display:inline-flex;align-items:center;height:${Math.round(size * 1.6)}px;padding:0 ${Math.round(size * 0.6)}px;border-radius:${Math.round(size * 0.42)}px;font:700 ${size}px/1 var(--f-ui);white-space:nowrap;transform-origin:50% 50%;${css}`;
    return b;
  };
  /* pop-in with overshoot; returns progress 0..1 (0 = hidden) */
  D.pop = (el, t, t0, d = 0.3, from = 0.6, base = '') => {
    const vis = t >= t0;
    R.show(el, vis);
    if (!vis) return 0;
    const u = R.prog(t, t0, d);
    R.css(el, 'transform', `${base} scale(${R.lerp(from, 1, E.outBack(u)).toFixed(4)})`.trim());
    R.css(el, 'opacity', R.clamp(u * 3).toFixed(3));
    return u;
  };
  /* typewriter into textContent */
  D.type = (el, text, t, t0, cps) => {
    const n = Math.max(0, Math.min(text.length, Math.floor((t - t0) * cps)));
    const s = text.slice(0, n);
    if (el._txt !== s) { el._txt = s; el.textContent = s; }
    return n >= text.length;
  };
  D.text = (el, s) => { if (el._txt !== s) { el._txt = s; el.textContent = s; } };
  /* "18:40" + minutes -> "HH:MM" (wraps at midnight) */
  D.clock = (from, to, u) => {
    const m = (s) => { const [h, mm] = String(s).split(':').map(Number); return h * 60 + mm; };
    let a = m(from), b = m(to);
    if (b < a) b += 1440;
    const v = Math.round(R.lerp(a, b, R.clamp(u))) % 1440;
    return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
  };
  D.MOON = '<svg viewBox="0 0 24 24" width="1em" height="1em" style="display:inline-block;vertical-align:-.12em"><path d="M15.5 3.2a8.6 8.6 0 1 0 5.3 13.9A7 7 0 0 1 15.5 3.2z" fill="currentColor"/></svg>';
  D.SPIN = '<svg viewBox="0 0 24 24" width="1em" height="1em" style="display:block"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-opacity=".25" stroke-width="3"/><path d="M12 3a9 9 0 0 1 9 9" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>';
  D.PLAY = '<svg viewBox="0 0 24 24" width="1em" height="1em" style="display:block"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg>';
  D.FILE = '<svg viewBox="0 0 40 48" width="40" height="48" style="display:block;flex:none"><path d="M4 4h22l10 10v30H4z" fill="#3A322D"/><path d="M26 4v10h10" fill="#5A4E46"/><rect x="10" y="22" width="20" height="3.5" rx="1.7" fill="#8C8784"/><rect x="10" y="30" width="14" height="3.5" rx="1.7" fill="#8C8784"/></svg>';
  D.RED = '#E0334F';
})();
