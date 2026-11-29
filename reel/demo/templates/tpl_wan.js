/* wan — переход Wan 2.2 от первого кадра раскадровки к последнему: два эскиза, стрелка, кадры клипа рождаются по прогрессу, превью играет.
   params: screen, meta, first, last, frames [..], first_at, last_at, gen_start, gen_end, label_first, label_last, play_fps
   anchors: first, last, strip, preview, progress */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.wan = {
    build(ctx) {
      const p = Object.assign({ screen: 'Wan 2.2 · шот 02', meta: 'первый → последний', first: '', last: '', frames: [], first_at: 0.3, last_at: 2.4,
        gen_start: 0.45, gen_end: 2.6, label_first: 'первый кадр', label_last: 'последний кадр', play_fps: 7 }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 34, IW = W - 2 * pad;
      const anchors = {};

      /* first / last storyboard frames */
      const gapMid = 96, fw = (IW - gapMid) / 2, fh = (fw * 9) / 16, fy = 62;
      const mk = (x, src, label) => {
        const l = R.el('div', 'lbl', body, `${R.esc(label)} <span style="color:var(--text3)">· раскадровка</span>`);
        l.style.cssText += `;position:absolute;left:${x}px;top:18px;font-size:23px;white-space:nowrap`;
        const fr = D.frame(body, src, x, fy, +fw.toFixed(1), +fh.toFixed(1), 10);
        const ring = R.el('div', '', body);
        ring.style.cssText = `position:absolute;left:${x - 6}px;top:${fy - 6}px;width:${(fw + 12).toFixed(1)}px;height:${(fh + 12).toFixed(1)}px;border-radius:15px;box-shadow:inset 0 0 0 4px var(--accent);opacity:0`;
        return { fr, ring, l };
      };
      const A = mk(pad, p.first, p.label_first), B = mk(pad + fw + gapMid, p.last, p.label_last);
      anchors.first = A.fr; anchors.last = B.fr;
      const arrow = R.el('div', '', body);
      arrow.style.cssText = `position:absolute;left:${(pad + fw + 8).toFixed(1)}px;top:${(fy + fh / 2 - 40).toFixed(1)}px;width:${gapMid - 16}px;height:80px`;
      arrow.innerHTML = `<svg viewBox="0 0 80 80" width="100%" height="100%"><path d="M8 40 H64" stroke="#F26425" stroke-width="7" stroke-linecap="round"/><path d="M50 24 L68 40 L50 56" fill="none" stroke="#F26425" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      const wl = D.badge(body, 'wan', 20);
      wl.style.position = 'absolute'; wl.style.left = `${(pad + fw + gapMid / 2).toFixed(1)}px`; wl.style.top = `${(fy + fh / 2 + 44).toFixed(1)}px`;
      wl.style.transform = 'translateX(-50%)';

      /* generated strip */
      const sy = fy + fh + 40;
      const sl = R.el('div', 'lbl', body, 'клип · кадры между ними');
      sl.style.cssText += `;position:absolute;left:${pad}px;top:${sy}px;font-size:23px`;
      const pctEl = R.el('div', '', body);
      pctEl.style.cssText = `position:absolute;right:${pad}px;top:${sy - 2}px;font:600 24px/1 var(--f-mono);color:var(--text2)`;
      const N = p.frames.length || 6, sg = 10, sw = (IW - sg * (N - 1)) / N, shh = (sw * 9) / 16, sty = sy + 38;
      const cells = p.frames.map((src, k) => {
        const c = D.frame(body, src, +(pad + k * (sw + sg)).toFixed(1), sty, +sw.toFixed(1), +shh.toFixed(1), 7);
        c.style.transformOrigin = '50% 50%';
        return c;
      });
      anchors.strip = cells[Math.floor(N / 2)] || body;
      const pb = R.el('div', '', body);
      pb.style.cssText = `position:absolute;left:${pad}px;top:${sty + shh + 14}px;width:${IW}px;height:8px;border-radius:4px;background:#2C2521;overflow:hidden`;
      const pf = R.el('div', '', pb); pf.style.cssText = 'height:100%;width:0;background:var(--accent)';
      anchors.progress = pb;

      /* preview player */
      const py = sty + shh + 44, ph = H - py - 22, pw = Math.min(IW, (ph * 16) / 9);
      const pv = R.el('div', '', body);
      pv.style.cssText = `position:absolute;left:${((W - pw) / 2).toFixed(1)}px;top:${py}px;width:${pw.toFixed(1)}px;height:${ph}px;border-radius:14px;overflow:hidden;background:#0E0B09;box-shadow:inset 0 0 0 1px var(--line),0 14px 30px rgba(0,0,0,.45)`;
      const base = p.first ? D.img(pv, p.first, 'inset:0;width:100%;height:100%;opacity:.28;filter:grayscale(1)') : null;
      const wait = R.el('div', '', pv, `<span class="sp" style="font-size:30px;display:block;color:var(--accent)">${D.SPIN}</span><span>генерирую клип…</span>`);
      wait.style.cssText = 'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;align-items:center;gap:14px;padding:14px 20px;border-radius:12px;background:rgba(0,0,0,.66);font:600 26px/1 var(--f-ui);color:#fff;white-space:nowrap';
      const waitSp = wait.querySelector('.sp');
      const pimgs = p.frames.map((src) => D.img(pv, src, 'inset:0;width:100%;height:100%;opacity:0'));
      const tag = R.el('div', '', pv, `${D.PLAY}<span>превью</span>`);
      tag.style.cssText = 'position:absolute;left:14px;bottom:12px;display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:9px;background:rgba(0,0,0,.6);font:600 21px/1 var(--f-ui);color:#fff';
      anchors.preview = pv;

      return {
        update(t) {
          const ra = R.prog(t, p.first_at, 0.3), rb = R.prog(t, p.last_at, 0.3);
          R.css(A.ring, 'opacity', t >= p.first_at ? (0.35 + 0.65 * Math.abs(Math.cos((t - p.first_at) * 3))).toFixed(3) : '0');
          R.css(B.ring, 'opacity', t >= p.last_at ? (0.35 + 0.65 * Math.abs(Math.cos((t - p.last_at) * 3))).toFixed(3) : '0');
          R.css(A.fr, 'transform', `scale(${(1 + 0.03 * Math.sin(Math.PI * ra)).toFixed(4)})`);
          R.css(B.fr, 'transform', `scale(${(1 + 0.03 * Math.sin(Math.PI * rb)).toFixed(4)})`);
          const g = R.prog(t, p.gen_start, p.gen_end - p.gen_start);
          R.css(pf, 'width', (g * 100).toFixed(2) + '%');
          D.text(pctEl, g >= 1 ? 'готово · 100%' : `генерация ${Math.round(g * 100)}%`);
          R.css(pctEl, 'color', g >= 1 ? 'var(--accent)' : 'var(--text2)');
          let last = -1;
          cells.forEach((c, k) => {
            const tk = p.gen_start + ((k + 0.6) / N) * (p.gen_end - p.gen_start);
            const vis = t >= tk;
            if (vis) last = k;
            R.css(c, 'opacity', vis ? R.clamp((t - tk) / 0.15).toFixed(3) : '0.12');
            R.css(c, 'filter', vis ? `blur(${(Math.max(0, 1 - (t - tk) / 0.25) * 6).toFixed(2)}px)` : 'blur(6px) grayscale(1)');
          });
          /* preview: newest frame while generating, then loops the clip */
          let idx = last;
          if (g >= 1) idx = Math.floor((t - p.gen_end) * p.play_fps) % N;
          pimgs.forEach((im, k) => R.css(im, 'opacity', k === idx ? '1' : '0'));
          R.show(wait, idx < 0);
          if (idx < 0) R.css(waitSp, 'transform', `rotate(${((t * 420) % 360).toFixed(1)}deg)`);
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: p.first_at, to: 'first', dx: 60, dy: 50, click: true },
            { t: (p.first_at + p.last_at) / 2, to: 'strip', dx: 20, dy: 26 },
            { t: p.last_at, to: 'last', dx: 60, dy: 50, click: true },
            { t: Math.min(d - 0.1, p.last_at + 0.7), to: 'preview', dx: 90, dy: 40 },
          ];
        },
      };
    },
  };
})();
