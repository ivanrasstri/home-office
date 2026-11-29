/* stats — big proof numbers over the room + a sliding strip of published reels ("98 роликов / 2 061 873 просмотра").
   params: lines [{value, from=0, label, size=180, accent=false, start, end} | {text, size=50}], x=80, y=280,
           strip {items [{image, label}|"path"], count=8, y=690, h=330, speed=70 (px/s), start=0.5, stagger=0.08, label='вышел', check=true} | false,
           window (object => draw the app chrome around it; default none)
   anchors: line0..N, strip, card0..N */
(function () {
  'use strict';
  const R = window.R, E = R.ease;

  R.templates.stats = {
    build(ctx) {
      const p = Object.assign({ x: 80, y: 280, lines: [
        { value: 98, from: 16, label: 'роликов', size: 190, start: 0.1, end: 0.9 },
        { value: 2061873, from: 0, label: 'просмотра', size: 118, accent: true, start: 0.35, end: 1.6 },
        { text: 'за 30 дней · Instagram', size: 50 },
      ] }, ctx.params);
      const anchors = {};
      if (p.window) R.ui.window(ctx, p);
      const box = R.el('div', '', ctx.root);
      box.style.cssText = `position:absolute;left:${p.x}px;top:${p.y}px;text-shadow:0 4px 24px rgba(0,0,0,.55),0 2px 4px rgba(0,0,0,.4)`;
      const lines = p.lines.map((l, k) => {
        const row = R.el('div', '', box);
        row.style.cssText = `display:flex;align-items:baseline;gap:${Math.round((l.size || 50) * 0.1)}px;white-space:nowrap;margin-bottom:6px`;
        anchors['line' + k] = row;
        if (l.value != null) {
          const num = R.el('div', 'num', row);
          num.style.cssText = `font-size:${l.size || 180}px;line-height:.95;color:${l.accent ? 'var(--accent)' : 'var(--text)'};letter-spacing:-.01em`;
          const lab = l.label ? R.el('div', '', row, R.esc(l.label)) : null;
          if (lab) lab.style.cssText = `font:800 ${Math.round((l.size || 180) * 0.36)}px/1 var(--f-display);color:var(--text)`;
          const st = l.start != null ? +l.start : 0.1 + k * 0.25;
          const tick = R.ui.counter(num, { from: l.from || 0, to: l.value, start: st, end: l.end != null ? +l.end : st + 1.2, ease: 'out' });
          return { row, t0: st, tick };
        }
        row.innerHTML = R.rich(l.text || '');
        row.style.font = `600 ${l.size || 50}px/1.15 var(--f-ui)`;
        return { row, t0: l.start != null ? +l.start : 0.2 + k * 0.25 };
      });

      let cards = [], strip = null, s = null;
      if (p.strip !== false) {
        s = Object.assign({ count: 8, y: 690, h: 330, speed: 70, start: 0.5, stagger: 0.08, label: 'вышел', check: true }, p.strip || {});
        let items = (s.items || []).map((x) => (typeof x === 'string' ? { image: x } : x));
        while (items.length < s.count) items.push({});
        strip = R.el('div', '', ctx.root);
        strip.style.cssText = `position:absolute;left:0;top:${s.y}px;width:100%;height:${s.h}px`;
        anchors.strip = strip;
        const cw = Math.round(s.h * (+s.aspect || 0.5625)), gap = 18; /* aspect: card width / height (default 9:16) */
        cards = items.map((it, k) => {
          const el = R.el('div', '', strip);
          el.style.cssText = `position:absolute;left:${p.x + k * (cw + gap)}px;top:0;width:${cw}px;height:${s.h}px;border-radius:14px;overflow:hidden;background:#2A2420;box-shadow:0 14px 30px rgba(0,0,0,.5)`;
          R.thumb(el, R.hash('st' + ctx.index + k), it.image);
          if (it.image) R.el('div', 'shade', el);
          const lab = it.label || s.label;
          if (lab) { const l = R.el('div', '', el, R.esc(lab)); l.style.cssText = 'position:absolute;left:14px;bottom:12px;font:700 30px/1 var(--f-ui);color:#fff;text-shadow:0 2px 6px rgba(0,0,0,.7)'; }
          if (s.check) { const c = R.el('div', '', el, '<svg viewBox="0 0 48 48" width="100%" height="100%"><circle cx="24" cy="24" r="23" fill="#F26425"/><path d="M14 24.8l6.6 6.6L34.2 17.8" fill="none" stroke="#1C0C05" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round"/></svg>'); c.style.cssText = 'position:absolute;right:10px;top:10px;width:42px;height:42px'; }
          anchors['card' + k] = el;
          return { el, t0: s.start + k * s.stagger };
        });
      }

      return {
        update(t) {
          for (const l of lines) {
            if (t < l.t0) { R.css(l.row, 'opacity', '0'); continue; } /* keep layout stable */
            const u = R.prog(t, l.t0, 0.35);
            R.css(l.row, 'transform', `translateY(${((1 - E.outQuint(u)) * 30).toFixed(1)}px)`);
            R.css(l.row, 'opacity', R.clamp(u * 2.5).toFixed(3));
            if (l.tick) l.tick(t);
          }
          if (strip) {
            R.css(strip, 'transform', `translateX(${(-s.speed * Math.max(0, t - s.start)).toFixed(1)}px)`);
            for (const c of cards) {
              const vis = t >= c.t0;
              R.show(c.el, vis);
              if (!vis) continue;
              const u = R.prog(t, c.t0, 0.4);
              R.css(c.el, 'transform', `translateX(${((1 - E.outQuint(u)) * 260).toFixed(1)}px) scale(${R.lerp(0.9, 1, E.outBack(u)).toFixed(4)})`);
              R.css(c.el, 'opacity', R.clamp(u * 3).toFixed(3));
            }
          }
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [{ t: d * 0.3, x: 880, y: 560 }, { t: d * 0.75, to: cards.length ? 'card2' : 'line1', dx: 30, dy: -40, click: true }];
        },
      };
    },
  };
})();
