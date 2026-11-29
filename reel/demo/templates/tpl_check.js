/* check — покадровая проверка клипов: большое превью + ленты кадров, брак обводится красным, потом «перегенерирую» → «исправлено».
   params: screen, meta, clips [{title, kind, frames[6], fixed[6], scan_start, defect:{frames[], show, at, x, y, r, label, side}}],
           regen_at, regen_step, done_at, label_regen, label_done
   x/y/r of a defect are fractions of the frame (r of the width), rx/ry shape factors. side: 'left' | 'right' | 'top' | 'bottom' (where the red label goes).
   anchors: preview, row0, row1, status0, status1, defect0, defect1 */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;
  const XMARK = '<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12" r="11" fill="#E0334F"/><path d="M8 8l8 8M16 8l-8 8" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/></svg>';
  const VMARK = '<svg viewBox="0 0 24 24" width="100%" height="100%"><circle cx="12" cy="12" r="11" fill="#F26425"/><path d="M7 12.4l3.3 3.3L17 9" fill="none" stroke="#1C0C05" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  R.templates.check = {
    build(ctx) {
      const p = Object.assign({ screen: 'Проверка', meta: 'по кадрам', clips: [], regen_at: 6, regen_step: 0.1, done_at: 8,
        label_regen: 'перегенерирую', label_done: 'исправлено ✓' }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 34, IW = W - 2 * pad;
      const anchors = {};
      const RED = D.RED;

      /* preview */
      const pw = IW, ph = Math.round((pw * 9) / 16), py = 18;
      const pv = R.el('div', '', body);
      pv.style.cssText = `position:absolute;left:${pad}px;top:${py}px;width:${pw}px;height:${ph}px;border-radius:14px;overflow:hidden;background:#0E0B09;box-shadow:inset 0 0 0 1px var(--line)`;
      anchors.preview = pv;
      const scan = R.el('div', '', pv);
      scan.style.cssText = 'position:absolute;left:0;right:0;top:0;height:70px;background:linear-gradient(180deg,rgba(242,100,37,0),rgba(242,100,37,.10) 75%,rgba(255,170,120,.45) 97%,rgba(242,100,37,0));z-index:3;display:none';
      const fc = R.el('div', '', pv);
      fc.style.cssText = 'position:absolute;left:14px;top:14px;padding:9px 13px;border-radius:9px;background:rgba(0,0,0,.62);font:600 23px/1 var(--f-mono);color:#fff;z-index:4';
      const ttl = R.el('div', '', pv);
      ttl.style.cssText = 'position:absolute;right:14px;top:14px;display:flex;gap:10px;align-items:center;padding:7px 8px 7px 14px;border-radius:10px;background:rgba(0,0,0,.62);font:600 23px/1 var(--f-ui);color:#fff;z-index:4;white-space:nowrap';
      const ok = R.el('div', '', pv, R.rich('брак исправлен ✓'));
      ok.style.cssText = 'position:absolute;left:14px;bottom:14px;padding:10px 16px;border-radius:10px;background:var(--accent);font:700 25px/1 var(--f-ui);color:#1C0C05;z-index:4;display:none;transform-origin:0 100%';

      const ov = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      ov.setAttribute('viewBox', `0 0 ${pw} ${ph}`);
      ov.style.cssText = `position:absolute;left:0;top:0;width:${pw}px;height:${ph}px;z-index:5;overflow:visible`;
      pv.appendChild(ov);

      /* clips */
      const rowTop = py + ph + 22, rowH = 36 + Math.round(((IW - 50) / 6) * 9 / 16) + 10;
      const clips = p.clips.map((c, ci) => {
        const N = c.frames.length;
        const pimgs = c.frames.map((src) => D.img(pv, src, 'inset:0;width:100%;height:100%;opacity:0'));
        const fimgs = (c.fixed || []).map((src) => D.img(pv, src, 'inset:0;width:100%;height:100%;opacity:0'));
        const y0 = rowTop + ci * rowH;
        const row = R.el('div', '', body);
        row.style.cssText = `position:absolute;left:${pad}px;top:${y0}px;width:${IW}px;height:${rowH - 8}px`;
        anchors['row' + ci] = row;
        const tl = R.el('div', '', row);
        tl.style.cssText = 'position:absolute;left:0;top:0;height:32px;display:flex;align-items:center;gap:12px;font:600 25px/1 var(--f-ui);white-space:nowrap';
        tl.innerHTML = `<span>${R.esc(c.title)}</span>`;
        D.badge(tl, c.kind || 'none', 18);
        const st = R.el('div', '', row);
        st.style.cssText = 'position:absolute;right:0;top:-2px;height:36px;padding:0 14px;border-radius:10px;display:flex;align-items:center;gap:8px;font:700 22px/1 var(--f-ui);white-space:nowrap';
        anchors['status' + ci] = st;
        const sg = 10, sw = (IW - sg * (N - 1)) / N, sh = (sw * 9) / 16;
        const thumbs = c.frames.map((src, k) => {
          const fr = D.frame(row, src, +(k * (sw + sg)).toFixed(1), 38, +sw.toFixed(1), +sh.toFixed(1), 7);
          const fx = c.fixed && c.fixed[k] ? D.img(fr, c.fixed[k], 'inset:0;width:100%;height:100%;opacity:0') : null;
          const box = R.el('div', '', fr); box.style.cssText = 'position:absolute;inset:0;border-radius:7px;box-shadow:inset 0 0 0 4px var(--accent);display:none';
          const bad = R.el('div', '', fr); bad.style.cssText = `position:absolute;inset:0;border-radius:7px;box-shadow:inset 0 0 0 4px ${RED};display:none`;
          const mk = R.el('div', '', fr); mk.style.cssText = 'position:absolute;right:6px;bottom:6px;width:26px;height:26px;display:none';
          const flash = R.el('div', '', fr); flash.style.cssText = 'position:absolute;inset:0;background:#fff;opacity:0';
          return { fr, fx, box, bad, mk, flash };
        });
        const prog = R.el('div', '', row);
        prog.style.cssText = `position:absolute;left:0;top:${38 + sh + 6}px;width:${IW}px;height:5px;border-radius:3px;background:#2C2521;overflow:hidden;opacity:0`;
        const pf = R.el('div', '', prog); pf.style.cssText = 'height:100%;width:0;background:var(--accent)';

        /* defect circle + label on the preview */
        const d = c.defect || null;
        let circ = null, lab = null;
        if (d) {
          const cx = d.x * pw, cy = d.y * ph, rx = Math.max(40, d.r * pw * (d.rx || 1.25)), ry = rx * (d.ry || 0.8);
          circ = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
          circ.setAttribute('cx', cx.toFixed(1)); circ.setAttribute('cy', cy.toFixed(1));
          circ.setAttribute('rx', rx.toFixed(1)); circ.setAttribute('ry', ry.toFixed(1));
          circ.setAttribute('fill', 'none'); circ.setAttribute('stroke', RED); circ.setAttribute('stroke-width', '7');
          circ.setAttribute('stroke-linecap', 'round');
          circ.setAttribute('transform', `rotate(-8 ${cx.toFixed(1)} ${cy.toFixed(1)})`);
          const per = Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry)));
          circ.setAttribute('stroke-dasharray', `${per.toFixed(1)} ${per.toFixed(1)}`);
          circ._per = per;
          circ.style.display = 'none';
          circ.style.filter = 'drop-shadow(0 2px 6px rgba(0,0,0,.6))';
          ov.appendChild(circ);
          lab = R.el('div', '', pv, R.esc(d.label || 'брак'));
          const side = d.side || 'left';
          const lx = side === 'left' ? cx - rx - 14 : side === 'right' ? cx + rx + 14 : cx;
          const ly = side === 'top' ? cy - ry - 14 : side === 'bottom' ? cy + ry + 14 : cy;
          const tr = side === 'left' ? 'translate(-100%,-50%)' : side === 'right' ? 'translate(0,-50%)' : side === 'bottom' ? 'translate(-50%,0)' : 'translate(-50%,-100%)';
          lab.style.cssText = `position:absolute;left:${lx.toFixed(1)}px;top:${ly.toFixed(1)}px;padding:11px 16px;border-radius:11px;background:${RED};color:#fff;font:800 30px/1 var(--f-display);text-transform:uppercase;letter-spacing:.02em;white-space:nowrap;z-index:6;box-shadow:0 8px 20px rgba(0,0,0,.5);display:none`;
          lab._tr = tr;
          const an = R.el('div', '', pv); /* invisible anchor at the circle for the cursor */
          const [ax, ay] = side === 'bottom' ? [cx + rx + 8, cy - ry * 0.25] : [cx + rx * 0.72, cy + ry * 0.72];
          an.style.cssText = `position:absolute;left:${(ax - 1).toFixed(1)}px;top:${(ay - 1).toFixed(1)}px;width:2px;height:2px;visibility:hidden`;
          anchors['defect' + ci] = an;
        }
        const defectSet = new Set(d ? d.frames : []);
        return { c, N, pimgs, fimgs, row, tl, st, thumbs, prog, pf, d, circ, lab, defectSet };
      });

      /* schedule: scan of clip i runs from scan_start until its defect is shown, then the rest is marked fast */
      clips.forEach((k, i) => {
        const s0 = +k.c.scan_start || 0;
        const show = k.d ? k.d.show : k.N - 1;
        const tShow = k.d ? +k.d.at : s0 + (k.c.scan_step || 0.3) * k.N;
        const step = show > 0 ? (tShow - s0) / show : 0.3;
        k.times = []; /* when frame j becomes "inspected" */
        for (let j = 0; j < k.N; j++) k.times.push(j <= show ? s0 + j * step : tShow + 0.25 + (j - show) * 0.12);
        k.tShow = tShow; k.s0 = s0;
        k.until = i + 1 < clips.length ? +clips[i + 1].c.scan_start || Infinity : Infinity;
      });
      const regenAt = +p.regen_at, doneAt = +p.done_at;
      const badOrder = [];
      clips.forEach((k, ci) => k.thumbs.forEach((_, j) => { if (k.defectSet.has(j)) badOrder.push([ci, j]); }));
      const fixT = new Map(badOrder.map(([ci, j], n) => [ci + ':' + j, regenAt + 0.25 + n * p.regen_step]));
      const lastFix = badOrder.length ? regenAt + 0.25 + (badOrder.length - 1) * p.regen_step : regenAt;

      return {
        update(t) {
          /* which clip is on the preview */
          let ai = 0;
          clips.forEach((k, i) => { if (t >= k.s0) ai = i; });
          const A = clips[ai];
          /* current frame of the active clip */
          let cur = 0;
          A.times.forEach((tt, j) => { if (t >= tt && (j <= (A.d ? A.d.show : A.N))) cur = j; });
          if (A.d && t >= A.tShow) cur = A.d.show;
          const fixedNow = (ci, j) => fixT.has(ci + ':' + j) && t >= fixT.get(ci + ':' + j);
          clips.forEach((k, i) => {
            const active = i === ai;
            k.pimgs.forEach((im, j) => R.css(im, 'opacity', active && j === cur ? '1' : '0'));
            k.fimgs.forEach((im, j) => {
              const fv = active && j === cur && fixT.has(i + ':' + j) ? R.prog(t, fixT.get(i + ':' + j), 0.25) : 0;
              R.css(im, 'opacity', fv.toFixed(3));
            });
            /* thumbs */
            k.thumbs.forEach((th, j) => {
              const insp = t >= k.times[j];
              R.show(th.box, active && j === cur && t < regenAt);
              const isBad = k.defectSet.has(j) && t >= k.tShow;
              const fixed = fixedNow(i, j);
              R.show(th.bad, isBad && !fixed);
              R.show(th.mk, insp);
              const html = insp && k.defectSet.has(j) && !fixed && t >= k.tShow ? XMARK : VMARK;
              if (th.mk._h !== html) { th.mk._h = html; th.mk.innerHTML = html; }
              if (th.fx) R.css(th.fx, 'opacity', fixed ? R.prog(t, fixT.get(i + ':' + j), 0.2).toFixed(3) : '0');
              const fl = fixed ? Math.max(0, 1 - R.prog(t, fixT.get(i + ':' + j), 0.22)) * 0.7 : 0;
              R.css(th.flash, 'opacity', fl.toFixed(3));
              R.css(th.fr, 'opacity', insp || active ? '1' : (t < k.s0 ? '0.55' : '1'));
            });
            /* status chip */
            let s = '', bg = 'var(--panel2)', col = 'var(--text2)', spin = false;
            if (t >= doneAt) { s = p.label_done; bg = 'var(--accent)'; col = '#1C0C05'; }
            else if (t >= regenAt && k.d) { s = p.label_regen; bg = 'rgba(242,100,37,.16)'; col = 'var(--accent)'; spin = true; }
            else if (k.d && t >= k.tShow) { s = 'брак найден'; bg = 'rgba(224,51,79,.16)'; col = RED; }
            else if (t >= k.s0) { s = 'проверяю…'; }
            else { s = 'в очереди'; col = 'var(--text3)'; }
            const key = s + spin;
            if (k.st._k !== key) { k.st._k = key; k.st.innerHTML = (spin ? `<span class="sp" style="font-size:22px;display:block">${D.SPIN}</span>` : '') + R.rich(s); k.st._sp = k.st.querySelector('.sp'); }
            if (k.st._sp) R.css(k.st._sp, 'transform', `rotate(${((t * 420) % 360).toFixed(1)}deg)`);
            R.css(k.st, 'background', bg); R.css(k.st, 'color', col);
            /* regeneration progress bar */
            const pr = k.d && t >= regenAt ? R.prog(t, regenAt, Math.max(0.3, doneAt - regenAt - 0.1)) : 0;
            R.css(k.prog, 'opacity', pr > 0 ? '1' : '0');
            R.css(k.pf, 'width', (E.inOut(pr) * 100).toFixed(2) + '%');
            /* circle + label on the preview */
            if (k.circ) {
              const vis = active && t >= k.tShow;
              const fade = t >= regenAt ? 1 - R.prog(t, Math.max(regenAt, lastFix - 0.1), 0.3) : 1;
              R.css(k.circ, 'display', vis && fade > 0 ? 'block' : 'none');
              R.show(k.lab, vis && fade > 0);
              if (vis) {
                const u = R.prog(t, k.tShow, 0.38);
                k.circ.setAttribute('stroke-dashoffset', (k.circ._per * (1 - E.out(u))).toFixed(1));
                R.css(k.circ, 'opacity', fade.toFixed(3));
                const lu = R.prog(t, k.tShow + 0.18, 0.3);
                R.css(k.lab, 'transform', `${k.lab._tr} scale(${R.lerp(0.5, 1, E.outBack(lu)).toFixed(4)})`);
                R.css(k.lab, 'opacity', (R.clamp(lu * 3) * fade).toFixed(3));
              }
            }
          });
          /* preview chrome */
          D.text(fc, `кадр ${cur + 1}/${A.N}`);
          const tk = ai + ':' + A.c.title;
          if (ttl._k !== tk) { ttl._k = tk; ttl.innerHTML = `<span>${R.esc(A.c.title)}</span>`; D.badge(ttl, A.c.kind || 'none', 18); }
          const scanning = t >= A.s0 && t < A.tShow;
          R.show(scan, scanning);
          if (scanning) {
            const step = (A.tShow - A.s0) / Math.max(1, A.d ? A.d.show : A.N);
            const u = ((t - A.s0) % step) / step;
            R.css(scan, 'transform', `translateY(${(-90 + u * (ph + 90)).toFixed(1)}px)`);
          }
          R.show(ok, t >= doneAt);
          if (t >= doneAt) R.css(ok, 'transform', `scale(${R.lerp(0.6, 1, E.outBack(R.prog(t, doneAt, 0.3))).toFixed(4)})`);
        },
        anchors,
        hits: clips.filter((k) => k.d).map((k) => k.tShow).concat([doneAt]),
        autoCursor() {
          const d = ctx.duration, w = [];
          w.push({ t: 0.5, to: 'row0', dx: -300, dy: 30 });
          clips.forEach((k, i) => { if (k.d) w.push({ t: k.tShow + 0.05, to: 'defect' + i, dx: 0, dy: 0, click: true }); });
          w.push({ t: regenAt + 0.1, to: 'status' + Math.max(0, clips.length - 1), dx: -10, dy: 12, click: true });
          w.push({ t: Math.min(d - 0.1, doneAt + 0.3), to: 'status' + Math.max(0, clips.length - 1), dx: -70, dy: 44 });
          return w;
        },
      };
    },
  };
})();
