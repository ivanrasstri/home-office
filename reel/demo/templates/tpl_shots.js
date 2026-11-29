/* shots — список шотов: эскиз, название, промпт движения печатается, бейджи моделей Wan 2.2 / LTX-2.5 / без ИИ.
   params: screen, meta, rows [{n, name, kind:'wan'|'ltx'|'none', prompt, thumb}], rows_start, stagger,
           type_at, type_stagger, cps, wan_at, ltx_at, none_at, footer, footer_at, meta_after
   anchors: row0..N, badge0..N, prompt0..N, footer */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.shots = {
    build(ctx) {
      const p = Object.assign({ screen: 'Шоты', meta: 'пишет промпты…', rows: [], rows_start: 0.04, stagger: 0.04, type_at: 0.15, type_stagger: 0.2,
        cps: 62, wan_at: 1, ltx_at: 1.4, none_at: 0, footer: '', footer_at: null, meta_after: null }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 26;
      const anchors = {};
      const metaEl = win.head.querySelector('.meta');

      const head = R.el('div', '', body);
      head.style.cssText = `position:absolute;left:${pad + 8}px;right:${pad + 8}px;top:12px;height:40px;font:500 23px/40px var(--f-ui);color:var(--text2);white-space:nowrap`;
      head.innerHTML = '<span>шот · промпт движения</span><span style="position:absolute;right:0">модель</span>';

      const footH = p.footer ? 56 : 0;
      const top0 = 58, rh = Math.floor((H - top0 - footH - 8) / Math.max(1, p.rows.length));
      const tw = Math.round((rh - 16) * 16 / 9), th = rh - 16;
      const rows = p.rows.map((r, k) => {
        const row = R.el('div', '', body);
        row.style.cssText = `position:absolute;left:${pad}px;right:${pad}px;top:${top0 + k * rh}px;height:${rh - 6}px;border-radius:12px`;
        const fr = D.frame(row, r.thumb, 8, (rh - 6 - th) / 2, tw, th, 7);
        const x1 = 8 + tw + 18;
        const l1 = R.el('div', '', row, `<span style="font:600 21px/1 var(--f-mono);color:var(--text3);margin-right:12px">${R.esc(r.n || String(k + 1).padStart(2, '0'))}</span>${R.esc(r.name || '')}`);
        l1.style.cssText = `position:absolute;left:${x1}px;top:${Math.round(rh * 0.13)}px;font:600 27px/1.1 var(--f-ui);white-space:nowrap`;
        const pr = R.el('div', '', row);
        pr.style.cssText = `position:absolute;left:${x1}px;right:12px;top:${Math.round(rh * 0.55)}px;font:400 21px/1.15 var(--f-mono);color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;
        const tx = R.el('span', '', pr);
        const bwrap = R.el('div', '', row);
        bwrap.style.cssText = `position:absolute;right:10px;top:${Math.round(rh * 0.1)}px`;
        const bd = D.badge(bwrap, r.kind || 'none', 21);
        const glow = R.el('div', '', row);
        glow.style.cssText = 'position:absolute;inset:0;border-radius:12px;box-shadow:inset 0 0 0 2.5px var(--accent);background:rgba(242,100,37,.07);opacity:0;pointer-events:none';
        anchors['row' + k] = row; anchors['badge' + k] = bd; anchors['prompt' + k] = pr;
        const bAt = r.kind === 'wan' ? p.wan_at : r.kind === 'ltx' ? p.ltx_at : p.none_at;
        const prompt = r.prompt || '';
        return { row, tx, bd, glow, prompt, t0: p.rows_start + k * p.stagger, ty: p.type_at + k * p.type_stagger, bAt: bAt == null ? 0 : +bAt, ai: r.kind === 'wan' || r.kind === 'ltx' };
      });

      let foot = null;
      if (p.footer) {
        foot = R.el('div', '', body, R.rich(p.footer));
        foot.style.cssText = `position:absolute;left:${pad}px;right:${pad}px;bottom:14px;height:48px;border-radius:12px;background:var(--panel2);display:flex;align-items:center;gap:12px;padding:0 18px;font:600 24px/1 var(--f-ui);white-space:nowrap;overflow:hidden`;
        foot.insertAdjacentHTML('afterbegin', `<span style="color:var(--accent);font-size:26px">${D.MOON}</span>`);
        anchors.footer = foot;
      }
      const lastType = rows.length ? Math.max(...rows.map((r) => r.ty + r.prompt.length / p.cps)) : 0;

      return {
        update(t) {
          for (const r of rows) {
            const vis = t >= r.t0;
            R.show(r.row, vis);
            if (!vis) continue;
            const u = R.prog(t, r.t0, 0.32);
            R.css(r.row, 'transform', `translateX(${((1 - E.outQuint(u)) * -36).toFixed(1)}px)`);
            R.css(r.row, 'opacity', R.clamp(u * 2.5).toFixed(3));
            D.type(r.tx, r.prompt, t, r.ty, p.cps);
            D.pop(r.bd, t, r.bAt, 0.3, 0.4);
            const gl = r.ai && t >= r.bAt ? Math.max(0, 1 - R.prog(t, r.bAt + 0.15, 0.7)) : 0;
            R.css(r.glow, 'opacity', gl.toFixed(3));
          }
          if (foot) {
            const fu = p.footer_at == null ? 1 : R.prog(t, p.footer_at, 0.3);
            R.css(foot, 'opacity', fu.toFixed(3));
            R.css(foot, 'transform', `translateY(${((1 - E.out(fu)) * 16).toFixed(1)}px)`);
          }
          if (metaEl && p.meta_after) D.text(metaEl, t >= (p.footer_at != null ? p.footer_at : lastType) ? p.meta_after : p.meta);
        },
        anchors,
        autoCursor() {
          const d = ctx.duration, n = rows.length, w = [];
          const wi = rows.findIndex((r) => p.rows[rows.indexOf(r)].kind === 'wan');
          const li = rows.findIndex((r) => p.rows[rows.indexOf(r)].kind === 'ltx');
          w.push({ t: Math.min(d * 0.25, p.type_at + 0.6), to: 'prompt1', dx: 120, dy: 14 });
          w.push({ t: Math.min(d * 0.45, p.type_at + 1.6), to: 'prompt' + Math.min(n - 1, 5), dx: 160, dy: 16 });
          if (wi >= 0) w.push({ t: p.wan_at + 0.05, to: 'badge' + wi, dx: 10, dy: 14, click: true });
          if (li >= 0) w.push({ t: Math.max(p.wan_at + 0.4, p.ltx_at + 0.05), to: 'badge' + li, dx: 10, dy: 14, click: true });
          if (foot) w.push({ t: Math.min(d - 0.1, (p.footer_at || d - 0.6) + 0.35), to: 'footer', dx: 120, dy: 6 });
          return w;
        },
      };
    },
  };
})();
