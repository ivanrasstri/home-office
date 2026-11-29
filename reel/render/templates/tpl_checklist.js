/* checklist — items tick one by one, then a big button is clicked and becomes "Готово ✓" ("Сегодня").
   params: screen='Сегодня', meta, items [..], items_start=0.3, stagger=0.4, times [..] (explicit tick times),
           field {label:'Тема:', value:'выбрал я'} | false, button {label:'Выкладывай', done:'Готово ✓', at},
           note='Опубликовано · сейчас' | false (shown after the click),
           preview ("self" = still of this video (default) | image path | false), preview_progress=0.82, preview_tag='ты здесь'
   anchors: item0..N, field, button, note, preview */
(function () {
  'use strict';
  const R = window.R, E = R.ease;

  R.templates.checklist = {
    build(ctx) {
      const p = Object.assign({ screen: 'Сегодня', items: ['Просмотрел 6 267 роликов', 'Выбрал образец', 'Разобрал по кадрам', 'Написал сценарий', 'Голос, анимация, субтитры'],
        items_start: 0.3, stagger: 0.4, field: { label: 'Тема:', value: 'выбрал я' }, note: 'Опубликовано · сейчас',
        preview: 'self', preview_progress: 0.82, preview_tag: 'ты здесь' }, ctx.params);
      const btn = Object.assign({ label: 'Выкладывай', done: 'Готово ✓' }, p.button || {});
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 36;
      const anchors = {};
      const n = p.items.length;
      const ticks = p.items.map((_, k) => (p.times && p.times[k] != null ? +p.times[k] : p.items_start + k * p.stagger));
      const at = btn.at != null ? +btn.at : Math.min(ctx.duration - 0.35, ticks[n - 1] + 0.5);

      /* left: preview of the reel + "ты здесь" slider */
      let x0 = pad;
      if (p.preview) {
        const pw = 300, ph = Math.round(pw / 0.5625);
        const pv = R.el('div', '', body);
        pv.style.cssText = `position:absolute;left:${pad}px;top:24px;width:${pw}px;height:${ph}px;border-radius:16px;overflow:hidden;background:#100D0B;box-shadow:inset 0 0 0 1px var(--line)`;
        R.thumb(pv, R.hash('pv' + ctx.index), typeof p.preview === 'string' && p.preview.indexOf('self') !== 0 ? p.preview : null);
        anchors.preview = pv;
        const sy = 24 + ph + 30, prog = R.clamp(+p.preview_progress);
        const tr = R.el('div', '', body);
        tr.style.cssText = `position:absolute;left:${pad}px;top:${sy}px;width:${pw}px;height:6px;border-radius:3px;background:#3A322D`;
        R.el('div', '', tr).style.cssText = `position:absolute;left:0;top:0;bottom:0;width:${prog * 100}%;border-radius:3px;background:var(--accent)`;
        R.el('div', '', tr).style.cssText = `position:absolute;left:${prog * pw - 12}px;top:-9px;width:24px;height:24px;border-radius:50%;background:#F4EDE6;box-shadow:0 2px 6px rgba(0,0,0,.5)`;
        if (p.preview_tag) {
          const tag = R.el('div', '', body, R.esc(p.preview_tag));
          tag.style.cssText = `position:absolute;left:${pad + prog * pw}px;top:${sy + 26}px;transform:translateX(-50%);padding:9px 16px;border-radius:10px;background:var(--cream);color:var(--ink);font:600 25px/1 var(--f-ui);white-space:nowrap`;
        }
        x0 = pad + pw + 44;
      }
      const CW = W - x0 - pad;

      /* items */
      const fixedH = 8 + (p.field ? 66 + 18 : 0) + 100 + (p.note ? 60 : 0) + 30;
      const rh = Math.min(88, Math.floor((H - 24 - fixedH) / Math.max(1, n)));
      const items = p.items.map((txt, k) => {
        const row = R.el('div', '', body);
        row.style.cssText = `position:absolute;left:${x0}px;top:${24 + k * rh}px;width:${CW}px;height:${rh}px;display:flex;align-items:center;gap:18px`;
        const ck = R.ui.check(row, Math.min(48, rh - 30));
        const tx = R.el('div', '', row, R.rich(txt));
        tx.style.cssText = `font:500 ${Math.min(32, Math.round(rh * 0.37))}px/1.15 var(--f-ui);color:var(--text2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;
        anchors['item' + k] = row;
        return { row, ck, tx };
      });
      let y = 24 + n * rh + 8;

      /* field */
      if (p.field) {
        const f = R.el('div', '', body, `${R.esc(p.field.label || '')} <b style="font-weight:700">${R.esc(p.field.value || '')}</b>`);
        f.style.cssText = `position:absolute;left:${x0}px;top:${y}px;width:${CW}px;height:66px;border-radius:11px;box-shadow:inset 0 0 0 2.5px var(--accent);background:rgba(242,100,37,.05);font:500 32px/66px var(--f-ui);padding:0 20px;white-space:nowrap;overflow:hidden`;
        anchors.field = f;
        y += 66 + 18;
      }
      /* button */
      const b = R.el('div', '', body);
      b.style.cssText = `position:absolute;left:${x0}px;top:${y}px;width:${CW}px;height:100px;border-radius:14px;background:var(--cream);transform-origin:50% 50%;box-shadow:0 8px 22px rgba(0,0,0,.35)`;
      const la = R.el('div', '', b, R.rich(btn.label));
      const lb = R.el('div', '', b, R.rich(btn.done));
      for (const l of [la, lb]) l.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:800 36px/1 var(--f-display);letter-spacing:.04em;text-transform:uppercase;color:var(--ink);white-space:nowrap';
      anchors.button = b;
      y += 100 + 18;
      let note = null;
      if (p.note) {
        note = R.el('div', 'lbl', body, R.rich(p.note));
        note.style.cssText = `position:absolute;left:${x0}px;top:${y}px;font-size:29px;white-space:nowrap`;
        anchors.note = note;
      }

      const cream = [244, 237, 230], acc = [242, 100, 37];
      return {
        update(t) {
          items.forEach((it, k) => {
            it.ck.set(t, ticks[k]);
            const u = R.prog(t, ticks[k], 0.2);
            R.css(it.tx, 'color', u >= 1 ? 'var(--text)' : u > 0 ? `rgb(${Math.round(R.lerp(140, 239, u))},${Math.round(R.lerp(135, 233, u))},${Math.round(R.lerp(132, 230, u))})` : 'var(--text2)');
          });
          const press = t > at - 0.06 && t < at + 0.16 ? 1 - 0.045 * Math.sin(Math.PI * R.prog(t, at - 0.06, 0.22)) : 1;
          const c = E.out(R.prog(t, at, 0.18));
          R.css(b, 'transform', `scale(${press.toFixed(4)})`);
          R.css(b, 'background', `rgb(${cream.map((v, i) => Math.round(R.lerp(v, acc[i], c))).join(',')})`);
          R.css(la, 'opacity', (1 - R.clamp(c * 2)).toFixed(3));
          const k2 = R.prog(t, at + 0.05, 0.28);
          R.css(lb, 'opacity', R.clamp(k2 * 3).toFixed(3));
          R.css(lb, 'transform', `scale(${(t < at + 0.05 ? 0.7 : R.lerp(0.7, 1, E.outBack(k2))).toFixed(4)})`);
          if (note) { const u = R.prog(t, at + 0.25, 0.3); R.css(note, 'opacity', u.toFixed(3)); R.css(note, 'transform', `translateY(${((1 - E.out(u)) * 10).toFixed(1)}px)`); }
        },
        anchors,
        autoCursor() {
          const m = Math.floor((n - 1) / 2);
          return [
            { t: ticks[m], to: 'item' + m, dx: Math.round(CW * 0.3), dy: 12 },
            { t: at, to: 'button', dx: Math.round(CW * 0.12), dy: 10, click: true },
            { t: Math.min(ctx.duration - 0.05, at + 0.7), to: 'button', dx: Math.round(CW * 0.36), dy: 78 },
          ];
        },
      };
    },
  };
})();
