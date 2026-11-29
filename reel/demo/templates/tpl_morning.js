/* morning — утро: превью готового аниматика, чек-лист отмечается, кнопка → «Готово ✓», сверху пуш из чата.
   params: screen, meta, player {image, title, sub}, items [..], items_start, stagger, button {label, done, at},
           push {title, text, at, y} | false   (y — top of the banner in frame px; keep it below Instagram's top bar)
   anchors: player, item0..N, button, push */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.morning = {
    build(ctx) {
      const p = Object.assign({ screen: 'Утро', meta: 'утро', player: {}, items: [], items_start: 0.12, stagger: 0.16, push: false }, ctx.params);
      const btn = Object.assign({ label: 'Отправить в чат', done: 'Готово ✓', at: 1 }, p.button || {});
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 34, IW = W - 2 * pad;
      const anchors = {};

      /* player + versions */
      const pw = 470, ph = Math.round((pw * 9) / 16);
      const pl = R.el('div', '', body);
      pl.style.cssText = `position:absolute;left:${pad}px;top:26px;width:${pw}px;height:${ph}px;border-radius:14px;overflow:hidden;background:#0E0B09;box-shadow:inset 0 0 0 1px var(--line),0 12px 26px rgba(0,0,0,.45)`;
      if (p.player.image) D.img(pl, p.player.image, 'inset:0;width:100%;height:100%');
      const play = R.el('div', '', pl, D.PLAY);
      play.style.cssText = 'position:absolute;left:50%;top:50%;width:84px;height:84px;margin:-42px 0 0 -42px;border-radius:50%;background:rgba(0,0,0,.55);color:#fff;font-size:40px;display:flex;align-items:center;justify-content:center;padding-left:6px';
      const pb = R.el('div', '', pl); pb.style.cssText = 'position:absolute;left:16px;right:16px;bottom:14px;height:6px;border-radius:3px;background:rgba(255,255,255,.25)';
      const pbf = R.el('div', '', pb); pbf.style.cssText = 'height:100%;width:0;border-radius:3px;background:var(--accent)';
      anchors.player = pl;
      const info = R.el('div', '', body);
      info.style.cssText = `position:absolute;left:${pad + pw + 30}px;right:${pad}px;top:34px`;
      info.innerHTML = `<div class="lbl" style="font-size:24px">${R.esc(p.player.kicker || 'готово к утру')}</div>` +
        `<div style="font:800 46px/1.05 var(--f-display);margin:10px 0 14px">${R.esc(p.player.title || 'Аниматик')}</div>` +
        `<div class="lbl" style="font-size:25px;line-height:1.35">${R.rich(p.player.sub || '')}</div>`;
      const vchips = R.el('div', '', info);
      vchips.style.cssText = 'display:flex;gap:10px;margin-top:18px';
      const chips = (p.player.versions || ['версия 1', 'версия 2']).map((v) => {
        const c = R.el('div', '', vchips, R.esc(v));
        c.style.cssText = 'height:46px;padding:0 16px;border-radius:11px;background:var(--panel2);font:700 23px/46px var(--f-ui);white-space:nowrap';
        return c;
      });

      /* checklist */
      const y0 = 26 + ph + 30, n = p.items.length;
      const rh = Math.min(66, Math.floor((H - y0 - 100 - 40) / Math.max(1, n)));
      const ticks = p.items.map((_, k) => p.items_start + k * p.stagger);
      const items = p.items.map((txt, k) => {
        const row = R.el('div', '', body);
        row.style.cssText = `position:absolute;left:${pad}px;top:${y0 + k * rh}px;width:${IW}px;height:${rh}px;display:flex;align-items:center;gap:18px`;
        const ck = R.ui.check(row, Math.min(44, rh - 18));
        const tx = R.el('div', '', row, R.rich(txt));
        tx.style.cssText = `font:500 ${Math.min(30, Math.round(rh * 0.46))}px/1.1 var(--f-ui);color:var(--text2);white-space:nowrap`;
        anchors['item' + k] = row;
        return { ck, tx };
      });
      const by = y0 + n * rh + 18;
      const b = R.el('div', '', body);
      b.style.cssText = `position:absolute;left:${pad}px;top:${by}px;width:${IW}px;height:96px;border-radius:14px;background:var(--cream);transform-origin:50% 50%;box-shadow:0 8px 22px rgba(0,0,0,.35)`;
      const la = R.el('div', '', b, R.rich(btn.label)), lb = R.el('div', '', b, R.rich(btn.done));
      for (const l of [la, lb]) l.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 36px/1 var(--f-display);letter-spacing:.04em;text-transform:uppercase;color:var(--ink);white-space:nowrap';
      anchors.button = b;

      /* push notification over the scene (frame coordinates) */
      let push = null;
      if (p.push) {
        push = R.el('div', '', ctx.root);
        push.style.cssText = `position:absolute;left:120px;width:840px;top:${p.push.y != null ? +p.push.y : 96}px;padding:20px 24px;border-radius:28px;background:#24201D;box-shadow:0 20px 50px rgba(0,0,0,.6),inset 0 0 0 1px rgba(255,236,224,.1);display:flex;gap:18px;align-items:center;z-index:5`;
        push.innerHTML = `<div style="flex:none;width:68px;height:68px;border-radius:17px;background:var(--accent);color:#2A0F04;font:800 38px/68px var(--f-display);text-align:center">${R.esc(p.logo || 'А')}</div>` +
          `<div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;align-items:baseline;font:700 29px/1.2 var(--f-ui);color:#F4EFEB"><span>${R.esc(p.push.title || 'Claude')}</span><span style="font-weight:500;font-size:22px;color:var(--text2)">сейчас</span></div>` +
          `<div style="font:500 28px/1.3 var(--f-ui);color:rgba(239,233,230,.9)">${R.rich(p.push.text || '')}</div></div>`;
        anchors.push = push;
      }
      const cream = [244, 237, 230], acc = [242, 100, 37];
      const at = +btn.at;

      return {
        update(t) {
          items.forEach((it, k) => {
            it.ck.set(t, ticks[k]);
            const u = R.prog(t, ticks[k], 0.2);
            R.css(it.tx, 'color', u >= 1 ? 'var(--text)' : u > 0 ? `rgb(${Math.round(R.lerp(140, 239, u))},${Math.round(R.lerp(135, 233, u))},${Math.round(R.lerp(132, 230, u))})` : 'var(--text2)');
          });
          R.css(pbf, 'width', (R.clamp(t / Math.max(0.5, ctx.duration)) * 100).toFixed(2) + '%');
          const press = t > at - 0.06 && t < at + 0.16 ? 1 - 0.045 * Math.sin(Math.PI * R.prog(t, at - 0.06, 0.22)) : 1;
          const c = E.out(R.prog(t, at, 0.18));
          R.css(b, 'transform', `scale(${press.toFixed(4)})`);
          R.css(b, 'background', `rgb(${cream.map((v, i) => Math.round(R.lerp(v, acc[i], c))).join(',')})`);
          R.css(la, 'opacity', (1 - R.clamp(c * 2)).toFixed(3));
          const k2 = R.prog(t, at + 0.05, 0.28);
          R.css(lb, 'opacity', R.clamp(k2 * 3).toFixed(3));
          R.css(lb, 'transform', `scale(${(t < at + 0.05 ? 0.7 : R.lerp(0.7, 1, E.outBack(k2))).toFixed(4)})`);
          chips.forEach((ch, k) => { const on = t >= at + 0.1 + k * 0.08; R.css(ch, 'background', on ? 'var(--accent)' : 'var(--panel2)'); R.css(ch, 'color', on ? '#1C0C05' : 'var(--text)'); });
          if (push) {
            const pa = +p.push.at, vis = t >= pa;
            R.show(push, vis);
            if (vis) {
              const u = R.prog(t, pa, 0.42);
              R.css(push, 'transform', `translateY(${((1 - E.outQuint(u)) * -170).toFixed(1)}px) scale(${R.lerp(0.94, 1, E.outBack(u)).toFixed(4)})`);
              R.css(push, 'opacity', R.clamp(u * 3).toFixed(3));
            }
          }
        },
        anchors,
        hits: [at],
        autoCursor() {
          const d = ctx.duration, w = [];
          w.push({ t: Math.min(at - 0.25, ticks[Math.floor(n / 2)] || 0.4), to: 'item' + Math.floor(n / 2), dx: 260, dy: 10 });
          w.push({ t: at, to: 'button', dx: 140, dy: 8, click: true });
          if (push) w.push({ t: Math.min(d - 0.1, +p.push.at + 0.45), to: 'push', dx: 200, dy: 30 });
          return w;
        },
      };
    },
  };
})();
