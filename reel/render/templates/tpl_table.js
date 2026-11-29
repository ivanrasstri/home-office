/* table — list with bars and ×multipliers ("Отбор").
   params: screen, meta, columns ["Автор","Просмотры","Обычно","× к обычному"],
           rows [{name, views, usual, mult}], threshold=3, rows_start=0.15, stagger=0.12, bar_dur=0.55,
           select_at (rows with mult >= threshold get an orange frame, others dim; default after the last bar),
           footer ("отобрано {picked} из {total} · порог ×{threshold}" | false)
   anchors: header, footer, row0..rowN, mult0..multN, top (best row) */
(function () {
  'use strict';
  const R = window.R, E = R.ease;
  const DEMO = [
    { name: '@officialwriteit', views: '6,8 млн', usual: '21,7 тыс.', mult: 315 },
    { name: '@markbrazil', views: '58 тыс.', usual: '20,4 тыс.', mult: 2.9 },
    { name: '@sanji.chien', views: '401 тыс.', usual: '2,1 тыс.', mult: 192 },
    { name: '@thomassmithai', views: '437 тыс.', usual: '5,2 тыс.', mult: 84 },
    { name: '@opusjake', views: '136 тыс.', usual: '70,2 тыс.', mult: 1.9 },
    { name: '@theromanknox', views: '554 тыс.', usual: '4,5 тыс.', mult: 123 },
    { name: '@justyn.ai', views: '2,3 млн', usual: '27,8 тыс.', mult: 81 },
    { name: '@agentpoly', views: '423 тыс.', usual: '236 тыс.', mult: 1.8 },
  ];

  R.templates.table = {
    build(ctx) {
      const p = Object.assign({ screen: 'Отбор', columns: ['Автор', 'Просмотры', 'Обычно', '× к обычному'], rows: DEMO, threshold: 3,
        rows_start: 0.15, stagger: 0.12, bar_dur: 0.55 }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h;
      const rows = p.rows.map((r) => Object.assign({ name: '', views: '', usual: '', mult: 1 }, r));
      const maxM = Math.max(...rows.map((r) => +r.mult || 1));
      const lastBar = p.rows_start + (rows.length - 1) * p.stagger + p.bar_dur;
      const selAt = p.select_at != null ? +p.select_at : Math.min(ctx.duration * 0.8, lastBar + 0.25);
      const picked = rows.filter((r) => r.mult >= p.threshold).length;
      const anchors = {};

      /* column geometry (row-local x) */
      const L = 20, RW = W - 2 * L;
      const col = { name: 16, viewsR: Math.round(RW * 0.54), usualR: Math.round(RW * 0.70), barL: Math.round(RW * 0.715), barW: Math.round(RW * 0.15), multR: RW - 16 };
      const head = R.el('div', '', body);
      head.style.cssText = `position:absolute;left:${L}px;width:${RW}px;top:16px;height:56px;font:500 25px/56px var(--f-ui);color:var(--text2);white-space:nowrap`;
      const hc = p.columns;
      head.innerHTML = `<span style="position:absolute;left:${col.name}px">${R.esc(hc[0] || '')}</span>` +
        `<span style="position:absolute;right:${RW - col.viewsR}px">${R.esc(hc[1] || '')}</span>` +
        `<span style="position:absolute;right:${RW - col.usualR}px">${R.esc(hc[2] || '')}</span>` +
        `<span style="position:absolute;right:${RW - col.multR}px">${R.esc(hc[3] || '')}</span>`;
      anchors.header = head;

      const footH = p.footer === false ? 0 : 70;
      const top0 = 80, rh = Math.min(82, Math.floor((H - top0 - footH - 16) / Math.max(1, rows.length)));
      const fs = Math.min(31, Math.round(rh * 0.39));
      const els = rows.map((r, k) => {
        const row = R.el('div', '', body);
        row.style.cssText = `position:absolute;left:${L}px;width:${RW}px;top:${top0 + k * rh}px;height:${rh - 6}px;border-radius:12px`;
        const sep = R.el('div', '', row); sep.style.cssText = `position:absolute;left:16px;right:16px;bottom:-3px;height:1px;background:var(--line)`;
        const name = R.el('div', '', row, R.esc(r.name));
        name.style.cssText = `position:absolute;left:${col.name}px;top:0;font:600 ${fs}px/${rh - 6}px var(--f-ui);white-space:nowrap;max-width:${col.viewsR - 150}px;overflow:hidden;text-overflow:ellipsis`;
        const views = R.el('div', '', row, R.esc(r.views));
        views.style.cssText = `position:absolute;right:${RW - col.viewsR}px;top:0;font:500 ${fs - 2}px/${rh - 6}px var(--f-mono);white-space:nowrap`;
        const usual = R.el('div', '', row, R.esc(r.usual));
        usual.style.cssText = `position:absolute;right:${RW - col.usualR}px;top:0;font:400 ${fs - 5}px/${rh - 6}px var(--f-mono);color:var(--text2);white-space:nowrap`;
        const track = R.el('div', '', row);
        track.style.cssText = `position:absolute;left:${col.barL}px;width:${col.barW}px;top:${(rh - 6) / 2 - 4}px;height:8px;border-radius:4px;background:#2C2521;overflow:hidden`;
        const bar = R.el('div', '', track); bar.style.cssText = 'height:100%;width:0;border-radius:4px;background:var(--text)';
        const mult = R.el('div', 'num', row);
        mult.style.cssText = `position:absolute;right:${RW - col.multR}px;top:0;line-height:${rh - 6}px;font-size:${fs + 3}px;color:var(--accent)`;
        anchors['row' + k] = row; anchors['mult' + k] = mult;
        const frac = Math.log(1 + Math.max(0, +r.mult)) / Math.log(1 + maxM);
        const tick = R.ui.counter(mult, { from: 1, to: +r.mult, start: p.rows_start + k * p.stagger + 0.08, end: p.rows_start + k * p.stagger + 0.08 + p.bar_dur, format: 'mult', ease: 'out' });
        return { row, bar, frac, tick, pick: +r.mult >= p.threshold, t0: p.rows_start + k * p.stagger };
      });
      let best = 0; rows.forEach((r, k) => { if (+r.mult > +rows[best].mult) best = k; });
      anchors.top = els[best] ? els[best].row : null;

      let foot = null;
      if (p.footer !== false) {
        const txt = (p.footer || 'отобрано {picked} из {total} · порог ×{threshold}')
          .replace('{picked}', `<span class="acc num" style="font-size:30px">${picked}</span>`).replace('{total}', String(rows.length)).replace('{threshold}', R.fmtDec(+p.threshold, 0));
        foot = R.el('div', 'lbl', body, txt);
        foot.style.cssText = `position:absolute;left:${L + 16}px;bottom:24px;font-size:26px;white-space:nowrap`;
        anchors.footer = foot;
      }

      return {
        update(t) {
          for (const e of els) {
            const vis = t >= e.t0;
            R.show(e.row, vis);
            if (!vis) continue;
            const u = R.prog(t, e.t0, 0.35);
            const sel = R.prog(t, selAt, 0.28);
            R.css(e.row, 'transform', `translateX(${((1 - E.outQuint(u)) * -40).toFixed(1)}px)`);
            R.css(e.row, 'opacity', (R.clamp(u * 2.5) * (e.pick ? 1 : 1 - 0.66 * sel)).toFixed(3));
            const g = E.out(R.prog(t, e.t0 + 0.08, p.bar_dur));
            R.css(e.bar, 'width', (g * e.frac * 100).toFixed(2) + '%');
            e.tick(t);
            if (e.pick) {
              R.css(e.row, 'box-shadow', sel > 0 ? `inset 0 0 0 ${(2.5 * sel).toFixed(2)}px rgba(242,100,37,${sel.toFixed(3)})` : 'none');
              R.css(e.row, 'background', sel > 0 ? `rgba(242,100,37,${(0.07 * sel).toFixed(4)})` : 'transparent');
            }
          }
          if (foot) { const u = R.prog(t, selAt, 0.3); R.css(foot, 'opacity', u.toFixed(3)); R.css(foot, 'transform', `translateY(${((1 - E.out(u)) * 12).toFixed(1)}px)`); }
        },
        anchors,
        autoCursor() {
          const n = els.length, w = [];
          w.push({ t: Math.min(selAt - 0.4, p.rows_start + Math.min(2, n - 1) * p.stagger + 0.35), to: 'mult' + Math.min(2, n - 1), dx: -40, dy: 18 });
          w.push({ t: selAt, to: 'top', dx: 120, dy: 10, click: true });
          w.push({ t: Math.min(ctx.duration - 0.05, selAt + 0.7), to: 'mult' + Math.min(n - 1, 5), dx: -30, dy: 22 });
          return w;
        },
      };
    },
  };
})();
