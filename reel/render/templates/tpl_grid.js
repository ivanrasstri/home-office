/* grid — reel thumbnails flying into a grid + a big ticking counter ("Идеи").
   params: screen, meta, search (string|false), counter {label, from, to, start, end, sub, accent_at} | false,
           columns=5, rows=2, aspect=0.6, gap=14, items [{label, image, title} | "label"], items_start=0.3, stagger=0.08,
           scroll (px/s, slow upward feed drift), phone (true | {images:[...], every:0.9})
   anchors: counter, search, phone, card0..cardN */
(function () {
  'use strict';
  const R = window.R, E = R.ease;
  const SEARCH = '<svg class="ico" viewBox="0 0 24 24" width="34" height="34"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="#B9B2AE" stroke-width="2.2"/><path d="M15.5 15.5L21 21" stroke="#B9B2AE" stroke-width="2.4" stroke-linecap="round"/></svg>';
  const PLAY = '<svg viewBox="0 0 10 12" width="9" height="11"><path d="M0 0L10 6L0 12Z" fill="#fff"/></svg>';

  function viewsLabel(r) {
    const v = r();
    if (v < 0.25) return R.fmtDec(1 + r() * 5, 1) + ' млн';
    return Math.round(60 + r() * 900) + ' тыс.';
  }

  R.templates.grid = {
    build(ctx) {
      const p = Object.assign({ screen: 'Идеи', search: 'ниша: ИИ · контент', columns: 5, rows: 2, aspect: 0.6, gap: 14,
        items_start: 0.3, stagger: 0.08, scroll: 0, phone: false }, ctx.params);
      const c = p.counter === false ? null : Object.assign({ label: 'роликов просмотрено', from: 0, to: 6267, start: 0.2, end: 2.0, sub: 'от 75 авторов' }, p.counter || {});
      if (c && c.accent_at == null) c.accent_at = c.end;
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 34;
      const anchors = {};

      /* top bar: search + counter */
      let topH = 0, tick = null, cnum = null;
      if (p.search !== false || c) {
        topH = 200;
        const top = R.el('div', '', body);
        top.style.cssText = `position:absolute;left:${pad}px;right:${pad}px;top:22px;height:170px`;
        if (p.search !== false) {
          const sb = R.el('div', '', top);
          sb.style.cssText = `position:absolute;left:0;top:44px;width:${c ? 520 : W - 2 * pad}px;height:86px;border-radius:16px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line);display:flex;align-items:center;gap:16px;padding:0 16px 0 22px`;
          sb.innerHTML = SEARCH;
          const chip = R.el('div', 'chip chip-accent', sb, `<div class="ig"></div><span>${R.esc(p.search)}</span>`);
          anchors.search = chip;
        }
        if (c) {
          const box = R.el('div', '', top);
          box.style.cssText = 'position:absolute;right:0;top:-4px;text-align:right';
          R.el('div', 'lbl', box, R.esc(c.label));
          cnum = R.el('div', 'num', box);
          cnum.style.cssText = 'font-size:106px;line-height:1;margin:6px -4px 2px 0;letter-spacing:.005em;transform-origin:100% 50%';
          if (c.sub) R.el('div', 'lbl', box, R.esc(c.sub));
          tick = R.ui.counter(cnum, c);
          anchors.counter = cnum;
        }
      }

      /* grid area */
      const area = R.el('div', '', body);
      area.style.cssText = `position:absolute;left:${pad}px;right:${pad}px;top:${topH + 8}px;bottom:28px;overflow:hidden`;
      const availW = W - 2 * pad, availH = H - topH - 8 - 28;
      let gx = 0;
      let phone = null;
      if (p.phone) {
        const pw = 250, ph = Math.min(availH, Math.round(pw / 0.5));
        phone = R.el('div', '', area);
        phone.style.cssText = `position:absolute;left:0;top:${Math.max(0, (availH - ph) / 2)}px;width:${pw}px;height:${ph}px;border-radius:40px;background:#0B0A0A;box-shadow:inset 0 0 0 2px #3A3532,0 18px 40px rgba(0,0,0,.6);overflow:hidden`;
        anchors.phone = phone;
        gx = pw + 22;
      }
      const cols = Math.max(1, p.columns | 0), rows = Math.max(1, p.rows | 0), gap = +p.gap;
      const cw = (availW - gx - gap * (cols - 1)) / cols, ch = cw / p.aspect;
      const n = cols * rows;
      const rnd = R.rng(R.hash('grid' + ctx.index));
      const items = [];
      for (let k = 0; k < n; k++) {
        let it = (p.items || [])[k];
        if (typeof it === 'string') it = { label: it };
        items.push(Object.assign({ label: viewsLabel(rnd) }, it || {}));
      }
      const cards = items.map((it, k) => {
        const col = k % cols, row = Math.floor(k / cols);
        const el = R.el('div', '', area);
        el.style.cssText = `position:absolute;left:${(gx + col * (cw + gap)).toFixed(1)}px;top:${(row * (ch + gap)).toFixed(1)}px;width:${cw.toFixed(1)}px;height:${ch.toFixed(1)}px;border-radius:12px;overflow:hidden;background:#2A2420;transform-origin:50% 60%`;
        R.thumb(el, R.hash(ctx.index + ':' + k), it.image);
        if (it.image) R.el('div', 'shade', el).style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:40%;background:linear-gradient(rgba(0,0,0,0),rgba(0,0,0,.7))';
        if (it.label) {
          const lab = R.el('div', '', el, PLAY + `<span>${R.esc(it.label)}</span>`);
          lab.style.cssText = `position:absolute;left:12px;bottom:11px;display:flex;align-items:center;gap:7px;font:700 ${Math.round(Math.min(26, cw * 0.15))}px/1 var(--f-ui);color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.75);white-space:nowrap`;
        }
        anchors['card' + k] = el;
        return el;
      });

      /* phone preview cycles through item images */
      let screens = [];
      if (phone) {
        const imgs = (p.phone.images || items.map((it) => it.image)).slice(0, 8);
        screens = imgs.map((src, k) => { const s = R.el('div', '', phone); s.style.cssText = 'position:absolute;inset:7px;border-radius:34px;overflow:hidden'; R.thumb(s, R.hash('ph' + ctx.index + k), src); return s; });
        const isl = R.el('div', '', phone); isl.style.cssText = 'position:absolute;left:50%;top:18px;width:74px;height:22px;border-radius:12px;background:#000;transform:translateX(-50%)';
        const bar = R.el('div', '', phone); bar.style.cssText = 'position:absolute;left:26px;right:26px;bottom:26px;height:5px;border-radius:3px;background:rgba(255,255,255,.25);overflow:hidden';
        phone._bar = R.el('div', '', bar); phone._bar.style.cssText = 'height:100%;width:0;background:var(--accent)';
      }
      const every = (p.phone && p.phone.every) || 0.9;

      return {
        update(t) {
          if (tick) {
            tick(t);
            const acc = t >= c.accent_at;
            R.css(cnum, 'color', acc ? 'var(--accent)' : 'var(--text)');
            const b = acc ? Math.sin(Math.PI * R.prog(t, c.accent_at, 0.3)) * 0.07 : 0;
            R.css(cnum, 'transform', `scale(${(1 + b).toFixed(4)})`);
          }
          const sc = p.scroll ? -p.scroll * t : 0;
          cards.forEach((el, k) => {
            const t0 = p.items_start + k * p.stagger;
            const vis = t >= t0;
            R.show(el, vis);
            if (!vis) return;
            const u = R.prog(t, t0, 0.42);
            const s = R.lerp(0.62, 1, E.outBack(u)), dy = (1 - E.outQuint(u)) * 46;
            R.css(el, 'transform', `translateY(${(dy + sc).toFixed(1)}px) scale(${s.toFixed(4)})`);
            R.css(el, 'opacity', R.clamp(u * 3).toFixed(3));
          });
          if (phone && screens.length) {
            const idx = Math.floor(t / every) % screens.length, f = (t % every) / every;
            screens.forEach((s, k) => R.show(s, k === idx));
            R.css(phone._bar, 'width', (f * 100).toFixed(1) + '%');
          }
        },
        anchors,
        autoCursor() {
          const d = ctx.duration, last = n - 1, w = [];
          w.push({ t: Math.min(d * 0.3, p.items_start + 4 * p.stagger + 0.25), to: 'card' + Math.min(last, cols + 1), dx: 18, dy: -10 });
          w.push({ t: d * 0.58, to: 'card' + Math.min(last, 2), dx: 10, dy: 20, click: true });
          if (c) w.push({ t: d * 0.86, to: 'counter', dx: -70, dy: 64 });
          return w;
        },
      };
    },
  };
})();
