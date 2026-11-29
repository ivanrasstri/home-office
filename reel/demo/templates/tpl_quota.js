/* quota — бесплатная квота GPU: часы идут к ночи, вечером полоска заполняется до 100 %, очередь шотов уходит в работу.
   params: screen, label, clock_from, clock_to, refill_at, refill_dur, queue [{n, kind}], queue_start, stagger,
           axis [labels], night [from,to] (0..1 of the axis), refill_mark (0..1), status_empty, status_full
   anchors: bar, percent, status, queue, q0..N */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.quota = {
    build(ctx) {
      const p = Object.assign({ screen: 'GPU', meta: '18:40', label: 'Hugging Face · бесплатная квота GPU', clock_from: '18:40', clock_to: '23:55',
        refill_at: 1.2, refill_dur: 0.8, queue: [], queue_start: null, stagger: 0.16, axis: ['18:00', '21:00', '00:00', '03:00', '06:00'],
        night: [0.25, 1], refill_mark: 0.12, status_empty: 'квота исчерпана', status_full: 'квота обновлена ✓' }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, pad = 34, IW = W - 2 * pad;
      const anchors = {};
      const metaEl = win.head.querySelector('.meta');

      const lab = R.el('div', 'lbl', body, R.esc(p.label));
      lab.style.cssText += `;position:absolute;left:${pad}px;top:26px;font-size:28px;white-space:nowrap`;
      const pct = R.el('div', 'num', body);
      pct.style.cssText = `position:absolute;left:${pad - 4}px;top:70px;font-size:150px;line-height:1;letter-spacing:-.01em`;
      anchors.percent = pct;
      const st = R.el('div', '', body);
      st.style.cssText = `position:absolute;right:${pad}px;top:118px;height:62px;padding:0 22px;border-radius:14px;display:flex;align-items:center;font:700 28px/1 var(--f-ui);white-space:nowrap`;
      anchors.status = st;

      /* bar */
      const by = 250, bh = 62;
      const track = R.el('div', '', body);
      track.style.cssText = `position:absolute;left:${pad}px;top:${by}px;width:${IW}px;height:${bh}px;border-radius:${bh / 2}px;background:#2B2420;overflow:hidden;box-shadow:inset 0 0 0 1px var(--line)`;
      const fill = R.el('div', '', track);
      fill.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:0;border-radius:inherit;background:linear-gradient(90deg,#C94A16,#F26425 60%,#FF8A4F)';
      const ticks = R.el('div', '', track);
      ticks.style.cssText = `position:absolute;inset:0;background-image:repeating-linear-gradient(90deg,transparent 0 ${IW / 20 - 3}px,rgba(0,0,0,.28) ${IW / 20 - 3}px ${IW / 20}px)`;
      anchors.bar = track;

      /* night axis */
      const ay = by + bh + 58;
      const axis = R.el('div', '', body);
      axis.style.cssText = `position:absolute;left:${pad}px;top:${ay}px;width:${IW}px;height:74px`;
      const band = R.el('div', '', axis);
      band.style.cssText = `position:absolute;left:${(p.night[0] * 100).toFixed(1)}%;width:${((p.night[1] - p.night[0]) * 100).toFixed(1)}%;top:0;height:14px;border-radius:7px;background:linear-gradient(90deg,#1E2F5E,#122145)`;
      const moon = R.el('div', '', axis, D.MOON);
      moon.style.cssText = `position:absolute;left:calc(${(((p.night[0] + p.night[1]) / 2) * 100).toFixed(1)}% - 14px);top:-36px;font-size:28px;color:#C9D6FF`;
      const mark = R.el('div', '', axis);
      mark.style.cssText = `position:absolute;left:${(p.refill_mark * 100).toFixed(1)}%;top:-6px;width:4px;height:26px;border-radius:2px;background:var(--accent);transform:translateX(-50%)`;
      const markL = R.el('div', '', axis, 'обновление');
      markL.style.cssText = `position:absolute;left:${(p.refill_mark * 100).toFixed(1)}%;top:-40px;transform:translateX(-50%);font:600 21px/1 var(--f-ui);color:var(--accent);white-space:nowrap`;
      p.axis.forEach((s, k) => {
        const x = (k / (p.axis.length - 1)) * IW;
        const l = R.el('span', '', axis, R.esc(s));
        l.style.cssText = `position:absolute;left:${x.toFixed(1)}px;top:30px;font:500 22px/1 var(--f-mono);color:var(--text2);transform:translateX(${k === 0 ? 0 : k === p.axis.length - 1 ? -100 : -50}%)`;
      });
      const now = R.el('div', '', axis);
      now.style.cssText = 'position:absolute;top:-3px;width:20px;height:20px;border-radius:50%;background:#F4EDE6;box-shadow:0 0 0 4px rgba(244,237,230,.18);transform:translateX(-50%)';

      /* queue */
      const qy = ay + 92;
      const qh = R.el('div', 'lbl', body, 'очередь на ночь');
      qh.style.cssText += `;position:absolute;left:${pad}px;top:${qy}px;font-size:25px`;
      const qbox = R.el('div', '', body);
      qbox.style.cssText = `position:absolute;left:${pad}px;top:${qy + 42}px;width:${IW}px`;
      anchors.queue = qbox;
      const rowH = 56, colW = (IW - 20) / 2;
      const qStart = p.queue_start != null ? +p.queue_start : p.refill_at + p.refill_dur + 0.1;
      const qs = p.queue.map((q, k) => {
        const c = k % 2, r = Math.floor(k / 2);
        const row = R.el('div', '', qbox);
        row.style.cssText = `position:absolute;left:${(c * (colW + 20)).toFixed(1)}px;top:${r * (rowH + 10)}px;width:${colW.toFixed(1)}px;height:${rowH}px;border-radius:12px;background:var(--panel);display:flex;align-items:center;gap:12px;padding:0 14px;font:600 25px/1 var(--f-ui);white-space:nowrap`;
        R.el('span', '', row, `шот ${R.esc(q.n)}`);
        D.badge(row, q.kind, 19);
        const s = R.el('span', '', row);
        s.style.cssText = 'margin-left:auto;display:flex;align-items:center;gap:8px;font:600 21px/1 var(--f-ui);color:var(--text2)';
        const spin = R.el('span', '', s, D.SPIN); spin.style.cssText = 'font-size:22px;color:var(--accent);display:none';
        const sl = R.el('span', '', s, 'ждёт');
        anchors['q' + k] = row;
        return { row, s, sl, spin, t0: qStart + k * p.stagger };
      });

      const refillEnd = p.refill_at + p.refill_dur;
      return {
        update(t) {
          const u = ctx.duration > 0 ? t / ctx.duration : 0;
          if (metaEl) D.text(metaEl, D.clock(p.clock_from, p.clock_to, u));
          const pos = R.lerp(0.02, 0.62, u); /* "now" marker drifts along the night axis */
          R.css(now, 'left', (pos * 100).toFixed(2) + '%');
          const f = E.inOut(R.prog(t, p.refill_at, p.refill_dur));
          R.css(fill, 'width', (f * 100).toFixed(2) + '%');
          const val = Math.round(f * 100);
          D.text(pct, `${val}%`);
          const full = t >= refillEnd;
          R.css(pct, 'color', full ? 'var(--accent)' : val > 0 ? 'var(--text)' : 'var(--text3)');
          R.css(pct, 'transform', `scale(${(1 + (full ? Math.sin(Math.PI * R.prog(t, refillEnd, 0.3)) * 0.06 : 0)).toFixed(4)})`);
          R.css(pct, 'transform-origin', '0 60%');
          const sNew = full ? p.status_full : p.status_empty;
          if (st._s !== sNew) { st._s = sNew; st.innerHTML = R.rich(sNew); }
          R.css(st, 'background', full ? 'var(--accent)' : 'var(--panel2)');
          R.css(st, 'color', full ? '#1C0C05' : 'var(--text2)');
          if (full) R.css(st, 'transform', `scale(${R.lerp(0.7, 1, E.outBack(R.prog(t, refillEnd, 0.3))).toFixed(4)})`);
          else R.css(st, 'transform', 'none');
          for (const q of qs) {
            const on = t >= q.t0;
            R.show(q.spin, on);
            D.text(q.sl, on ? 'в работе' : 'ждёт');
            R.css(q.sl, 'color', on ? 'var(--text)' : 'var(--text2)');
            R.css(q.row, 'box-shadow', on ? `inset 0 0 0 ${(2 * R.prog(t, q.t0, 0.2)).toFixed(2)}px rgba(242,100,37,.75)` : 'none');
            if (on) R.css(q.spin, 'transform', `rotate(${((t - q.t0) * 420) % 360}deg)`);
          }
        },
        anchors,
        hits: p.hit === false ? [] : [refillEnd],
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: Math.max(0.4, p.refill_at - 0.3), to: 'bar', dx: -300, dy: 20 },
            { t: refillEnd, to: 'status', dx: -40, dy: 26, click: true },
            { t: Math.min(d - 0.1, qStart + 0.6), to: 'q3', dx: 60, dy: 12 },
          ];
        },
      };
    },
  };
})();
