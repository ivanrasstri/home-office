/* board — раскадровка из Figma на холсте 3×3; Claude режет её на шоты (пунктир, номера), счётчик шотов.
   params: screen, meta, file, file_sub, items [{image, name}], items_start, stagger, cut_at, cut_stagger, counter_label
   anchors: file, counter, frame0..frame8 */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.board = {
    build(ctx) {
      const p = Object.assign({ screen: 'Раскадровка', meta: 'из Figma', file: 'раскадровка.fig', file_sub: 'Figma · 9 кадров', items: [],
        items_start: 0.12, stagger: 0.07, cut_at: 2.0, cut_stagger: 0.08, counter_label: 'шотов' }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h;
      const anchors = {};

      const chip = R.el('div', '', body);
      chip.style.cssText = 'position:absolute;left:34px;top:30px;height:96px;padding:0 28px 0 20px;border-radius:16px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line);display:flex;align-items:center;gap:18px';
      chip.innerHTML = `${D.FILE}<div><div style="font:700 31px/1.15 var(--f-ui);white-space:nowrap">${R.esc(p.file)}</div><div class="lbl" style="font-size:23px;white-space:nowrap">${R.esc(p.file_sub)}</div></div>`;
      anchors.file = chip;

      const cbox = R.el('div', '', body);
      cbox.style.cssText = 'position:absolute;right:34px;top:12px;text-align:right';
      R.el('div', 'lbl', cbox, R.esc(p.counter_label));
      const cnum = R.el('div', 'num', cbox);
      cnum.style.cssText = 'font-size:104px;line-height:1;margin:4px -4px 0 0;transform-origin:100% 50%';
      anchors.counter = cnum;

      const cv = R.el('div', '', body);
      cv.style.cssText = 'position:absolute;left:24px;right:24px;top:150px;bottom:22px;border-radius:16px;overflow:hidden;' +
        'background-color:#15110E;background-image:radial-gradient(rgba(255,236,224,.12) 1.6px, transparent 1.8px);background-size:28px 28px;box-shadow:inset 0 0 0 1px var(--line)';
      const CW = W - 48, CH = H - 150 - 22, cols = 3, rows = 3, padX = 26, gapX = 24, capH = 36, gapY = 18;
      const fw = (CW - 2 * padX - (cols - 1) * gapX) / cols, fh = (fw * 9) / 16;
      const top0 = (CH - (rows * (capH + fh) + (rows - 1) * gapY)) / 2;
      const n = cols * rows;
      const frames = [];
      for (let k = 0; k < n; k++) {
        const it = p.items[k] || {};
        const c = k % cols, r = Math.floor(k / cols);
        const x = padX + c * (fw + gapX), y = top0 + r * (capH + fh + gapY);
        const cell = R.el('div', '', cv);
        cell.style.cssText = `position:absolute;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${fw.toFixed(1)}px;height:${(capH + fh).toFixed(1)}px;transform-origin:50% 60%`;
        const cap = R.el('div', '', cell);
        cap.style.cssText = `position:absolute;left:2px;top:0;height:${capH}px;font:500 21px/${capH - 6}px var(--f-ui);color:var(--text2);white-space:nowrap`;
        const capA = R.el('span', '', cap, `Кадр ${k + 1}`);
        const capB = R.el('span', '', cap, `<b style="color:var(--accent);font-weight:700">ШОТ ${String(k + 1).padStart(2, '0')}</b>${it.name ? ` · ${R.esc(it.name)}` : ''}`);
        capB.style.display = 'none';
        const fr = D.frame(cell, it.image, 0, capH, +fw.toFixed(1), +fh.toFixed(1), 8);
        fr.style.boxShadow = '0 8px 18px rgba(0,0,0,.45)';
        const cut = R.el('div', '', cell);
        cut.style.cssText = `position:absolute;left:-7px;top:${capH - 7}px;width:${(fw + 14).toFixed(1)}px;height:${(fh + 14).toFixed(1)}px;border:3px dashed var(--accent);border-radius:13px;opacity:0`;
        const num = R.el('div', '', fr, String(k + 1).padStart(2, '0'));
        num.style.cssText = 'position:absolute;left:8px;top:8px;padding:5px 9px;border-radius:7px;background:var(--accent);color:#1C0C05;font:800 20px/1 var(--f-display);display:none';
        anchors['frame' + k] = fr;
        frames.push({ cell, capA, capB, cut, num, t0: p.items_start + k * p.stagger, tc: p.cut_at + k * p.cut_stagger });
      }
      const cutEnd = p.cut_at + (n - 1) * p.cut_stagger + 0.15;
      const tick = R.ui.counter(cnum, { from: 0, to: n, start: p.cut_at, end: cutEnd, ease: 'linear' });

      return {
        update(t) {
          for (const f of frames) {
            const vis = t >= f.t0;
            R.show(f.cell, vis);
            if (!vis) continue;
            const u = R.prog(t, f.t0, 0.42);
            const cu = R.prog(t, f.tc, 0.3);
            R.css(f.cell, 'transform', `translateY(${((1 - E.outQuint(u)) * 40).toFixed(1)}px) scale(${(R.lerp(0.7, 1, E.outBack(u)) * (1 - 0.035 * E.out(cu))).toFixed(4)})`);
            R.css(f.cell, 'opacity', R.clamp(u * 3).toFixed(3));
            const cutOn = t >= f.tc;
            R.css(f.cut, 'opacity', cutOn ? R.clamp(cu * 2).toFixed(3) : '0');
            R.css(f.cut, 'transform', cutOn ? `scale(${R.lerp(1.08, 1, E.out(cu)).toFixed(4)})` : 'none');
            R.show(f.capA, !cutOn); R.show(f.capB, cutOn);
            R.show(f.num, cutOn);
            if (cutOn) R.css(f.num, 'transform', `scale(${R.lerp(0.4, 1, E.outBack(R.prog(t, f.tc, 0.25))).toFixed(4)})`);
          }
          tick(t);
          const acc = t >= cutEnd;
          R.css(cnum, 'color', acc ? 'var(--accent)' : 'var(--text)');
          R.css(cnum, 'transform', `scale(${(1 + (acc ? Math.sin(Math.PI * R.prog(t, cutEnd, 0.3)) * 0.08 : 0)).toFixed(4)})`);
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: Math.min(p.cut_at - 0.3, 0.9), to: 'file', dx: 120, dy: 30 },
            { t: p.cut_at + 0.05, to: 'frame0', dx: 70, dy: 40, click: true },
            { t: Math.min(d - 0.1, cutEnd + 0.15), to: 'frame8', dx: 40, dy: 30 },
          ];
        },
      };
    },
  };
})();
