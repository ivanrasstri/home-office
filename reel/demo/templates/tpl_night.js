/* night — хук: ночная комната, ноутбук просыпается, окно «аниматик-система» с логом, телефон с пушем, заголовок печатается.
   params: headline, headline_at, headline_cps, headline_out_at, headline_y, headline_size, ring_light, time, day, phone_at, notif_at, notif_title, notif_text,
           screen_at, lines [{text, accent, ok}], lines_start, cps, line_gap, window {x,y,w,h}, phone {x,y,w,h}
   anchors: notif, phone, term, window */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.night = {
    build(ctx) {
      const p = Object.assign({
        screen: 'ночная смена', meta: '01:12', headline: 'АНИМАТИК ЗА НОЧЬ', headline_at: 0.12, headline_cps: 20, headline_out_at: null, headline_y: 150, headline_size: 76,
        time: '01:12', day: 'ночная смена', phone_at: 0.25, notif_at: 0.75, notif_title: 'Claude', notif_text: 'Ночная смена: собираю аниматик',
        screen_at: 1.35, lines: [], lines_start: 1.65, cps: 34, line_gap: 0.1,
        window: { x: 70, y: 600, w: 624, h: 420 }, phone: { x: 718, y: 560, w: 326, h: 690 },
      }, ctx.params);
      const anchors = {};

      /* laptop screen is dark until it wakes up */
      const cover = R.el('div', '', ctx.root);
      cover.style.cssText = 'position:absolute;left:88px;top:318px;width:964px;height:996px;border-radius:14px;background:radial-gradient(120% 80% at 30% 20%,#121214,#050506)';
      /* the room's ring light stands in front of the screen: redraw it above the dark cover (fades with it) */
      const ring = p.ring_light === false ? null : R.el('div', '', ctx.root);
      if (ring) {
        ring.style.cssText = 'position:absolute;left:24px;top:1090px;width:176px;height:270px;pointer-events:none';
        ring.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" width="176" height="270" viewBox="24 1090 176 270"><defs><filter id="nightRingBlur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="8"/></filter></defs>' +
          '<line x1="112" y1="1222" x2="72" y2="1332" stroke="#141416" stroke-width="7" stroke-linecap="round"/>' +
          '<line x1="112" y1="1222" x2="112" y2="1338" stroke="#141416" stroke-width="7" stroke-linecap="round"/>' +
          '<line x1="112" y1="1222" x2="152" y2="1332" stroke="#141416" stroke-width="7" stroke-linecap="round"/>' +
          '<rect x="58" y="1140" width="110" height="84" rx="10" fill="#17171A"/>' +
          '<circle cx="113" cy="1180" r="34" fill="none" stroke="#F4F4F4" stroke-width="10"/>' +
          '<circle cx="113" cy="1180" r="52" fill="#FFFFFF" opacity=".06" filter="url(#nightRingBlur)"/></svg>';
      }

      const win = R.ui.window(ctx, p);
      anchors.window = win.el;
      const term = R.el('div', '', win.body);
      term.style.cssText = 'position:absolute;left:30px;right:22px;top:24px;font:500 26px/1.62 var(--f-mono);color:var(--text)';
      anchors.term = term;
      let tc = p.lines_start;
      const lines = p.lines.map((ln) => {
        const o = typeof ln === 'string' ? { text: ln } : ln;
        const row = R.el('div', '', term);
        row.style.cssText = 'white-space:nowrap;display:flex;align-items:center;height:1.62em';
        const pre = R.el('span', '', row, '›&nbsp;'); pre.style.color = 'var(--text3)';
        const tx = R.el('span', '', row); if (o.accent) tx.style.color = 'var(--accent)';
        const ok = o.ok ? R.el('span', '', row, R.CHECK_SVG) : null;
        if (ok) ok.style.cssText = 'color:var(--accent);display:none;margin-left:2px';
        const l = { row, tx, ok, text: o.text, t0: tc };
        tc += o.text.length / p.cps + p.line_gap;
        return l;
      });
      /* optional row of storyboard thumbnails at the bottom of the terminal */
      const th = (p.thumbs || []).map((src, k, arr) => {
        const n = arr.length, gap = 8, w = (p.window.w - 60 - gap * (n - 1)) / n, h = (w * 9) / 16;
        const f = D.frame(win.body, src, +(30 + k * (w + gap)).toFixed(1), +(p.window.h - 69 - 26 - h).toFixed(1), +w.toFixed(1), +h.toFixed(1), 5);
        f.style.transformOrigin = '50% 100%';
        return { f, t0: (+p.thumbs_at || 0) + k * 0.05 };
      });
      const caret = R.el('span', '', null);
      caret.style.cssText = 'display:inline-block;width:13px;height:1.05em;background:var(--accent);margin-left:3px';

      /* phone on the right */
      const g = p.phone;
      const ph = R.el('div', '', ctx.root);
      ph.style.cssText = `position:absolute;left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px;border-radius:54px;background:#0A0909;box-shadow:inset 0 0 0 3px #36312E,0 30px 60px rgba(0,0,0,.65);transform-origin:50% 100%`;
      anchors.phone = ph;
      const scr = R.el('div', '', ph);
      scr.style.cssText = 'position:absolute;inset:11px;border-radius:44px;overflow:hidden;background:#040404';
      const lit = R.el('div', '', scr);
      lit.style.cssText = 'position:absolute;inset:0;background:linear-gradient(180deg,#1C1E2C 0%,#121219 55%,#0B0A0D 100%);opacity:0';
      const isl = R.el('div', '', scr);
      isl.style.cssText = 'position:absolute;left:50%;top:16px;width:96px;height:28px;border-radius:15px;background:#000;transform:translateX(-50%)';
      const day = R.el('div', '', lit, `${D.MOON}&nbsp;${R.esc(p.day)}`);
      day.style.cssText = 'position:absolute;left:0;right:0;top:94px;text-align:center;font:500 24px/1 var(--f-ui);color:rgba(239,233,230,.72)';
      const tm = R.el('div', 'num', lit, R.esc(p.time));
      tm.style.cssText = 'position:absolute;left:0;right:0;top:128px;text-align:center;font-size:100px;line-height:1;color:#F2EEEA;letter-spacing:.01em';
      const nf = R.el('div', '', lit);
      nf.style.cssText = 'position:absolute;left:12px;right:12px;top:272px;padding:14px;border-radius:24px;background:rgba(255,255,255,.13);display:flex;gap:14px;align-items:center;transform-origin:50% 0';
      nf.innerHTML = `<div style="flex:none;width:46px;height:46px;border-radius:12px;background:var(--accent);color:#2A0F04;font:800 26px/46px var(--f-display);text-align:center">${R.esc(p.logo || 'А')}</div>` +
        `<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:baseline;font:700 24px/1.25 var(--f-ui);color:#F4EFEB"><span>${R.esc(p.notif_title)}</span><span style="font-weight:500;color:rgba(239,233,230,.6);font-size:19px">сейчас</span></div>` +
        `<div style="font:500 20px/1.28 var(--f-ui);color:rgba(239,233,230,.86)">${R.esc(p.notif_text)}</div></div>`;
      anchors.notif = nf;
      const bar = R.el('div', '', scr);
      bar.style.cssText = 'position:absolute;left:50%;bottom:16px;width:120px;height:5px;border-radius:3px;background:rgba(255,255,255,.55);transform:translateX(-50%);opacity:0';

      /* headline typed at the top */
      const hl = R.el('div', '', ctx.root);
      hl.style.cssText = `position:absolute;left:0;width:1080px;top:${+p.headline_y}px;text-align:center;font:900 ${+p.headline_size}px/1 var(--f-display);letter-spacing:.03em;color:#F4EFEB;text-shadow:0 4px 22px rgba(0,0,0,.7);white-space:nowrap`;
      const hlOut = p.headline_out_at != null ? +p.headline_out_at : Infinity;

      return {
        update(t) {
          /* headline */
          D.type(hl, p.headline, t, p.headline_at, p.headline_cps);
          R.css(hl, 'opacity', (1 - R.prog(t, hlOut, 0.25)).toFixed(3));
          /* phone wakes up, push arrives */
          const on = R.prog(t, p.phone_at, 0.18);
          R.css(lit, 'opacity', on.toFixed(3)); R.css(bar, 'opacity', on.toFixed(3));
          const nv = t >= p.notif_at;
          R.show(nf, nv);
          if (nv) {
            const u = R.prog(t, p.notif_at, 0.35);
            R.css(nf, 'transform', `translateY(${((1 - E.outQuint(u)) * -46).toFixed(1)}px) scale(${R.lerp(0.9, 1, E.outBack(u)).toFixed(4)})`);
            R.css(nf, 'opacity', R.clamp(u * 3).toFixed(3));
          }
          const nudge = nv ? Math.sin(Math.PI * R.prog(t, p.notif_at, 0.3)) * 0.02 : 0; /* tiny buzz */
          R.css(ph, 'transform', `rotate(${(nudge * 40).toFixed(3)}deg)`);
          /* laptop screen + window */
          const sOn = R.prog(t, p.screen_at, 0.3);
          R.css(cover, 'opacity', (1 - sOn).toFixed(3));
          if (ring) R.css(ring, 'opacity', (1 - sOn).toFixed(3));
          const wv = t >= p.screen_at + 0.1;
          R.show(win.el, wv);
          if (wv) {
            const u = R.prog(t, p.screen_at + 0.1, 0.38);
            R.css(win.el, 'transform', `translateY(${((1 - E.outQuint(u)) * 60).toFixed(1)}px) scale(${R.lerp(0.9, 1, E.outBack(u)).toFixed(4)})`);
            R.css(win.el, 'opacity', R.clamp(u * 3).toFixed(3));
          }
          for (const x of th) D.pop(x.f, t, x.t0, 0.3, 0.5);
          /* terminal lines */
          let host = null;
          for (const l of lines) {
            const vis = t >= l.t0;
            R.css(l.row, 'visibility', vis ? 'visible' : 'hidden');
            if (!vis) continue;
            const done = D.type(l.tx, l.text, t, l.t0, p.cps);
            if (l.ok) R.show(l.ok, done && t >= l.t0 + l.text.length / p.cps + 0.05);
            host = l.row;
          }
          if (host && caret.parentNode !== host) host.appendChild(caret);
          R.css(caret, 'opacity', Math.floor(t * 2.6) % 2 === 0 ? '1' : '0.2');
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: p.notif_at + 0.4, to: 'notif', dx: -70, dy: 66 },
            { t: Math.min(d - 1.2, p.screen_at + 0.9), to: 'term', dx: 40, dy: 70 },
            { t: d - 0.55, to: 'term', dx: 150, dy: 120, click: true },
          ];
        },
      };
    },
  };
})();
