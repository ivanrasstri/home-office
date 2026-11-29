/* cta — телефон с комментариями: кодовое слово печатается в такт голосу, комментарий уходит, сверху падает карточка-ответ.
   params: word ('аниматик'), type_start, type_end, send_at, card_at, card {chip, l1, l2, l3, from, msg}, phone {x,y,w,h}, dim
   anchors: input, send, card, comment */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;
  const ROWS = ['йцукенгшщзх', 'фывапролджэ', 'ячсмитьбю'];

  R.templates.cta = {
    build(ctx) {
      const p = Object.assign({ word: 'аниматик', type_start: 1.2, type_end: 1.7, send_at: 1.85, card_at: 1.95, dim: 0.42,
        phone: { x: 250, y: 150, w: 580, h: 1150 }, time: '08:02',
        card: { chip: 'АНИМАТИК →', l1: 'КАК ЭТО', l2: 'УСТРОЕНО', l3: 'за одну ночь', from: 'Автор', msg: 'Лови, как и обещал' } }, ctx.params);
      const anchors = {};
      const dim = R.el('div', '', ctx.root);
      dim.style.cssText = `position:absolute;inset:0;background:radial-gradient(70% 55% at 50% 42%,rgba(0,0,0,${(p.dim * 0.5).toFixed(2)}),rgba(0,0,0,${p.dim}))`;
      const g = p.phone;
      const ph = R.el('div', '', ctx.root);
      ph.style.cssText = `position:absolute;left:${g.x}px;top:${g.y}px;width:${g.w}px;height:${g.h}px;border-radius:72px;background:#0A0909;box-shadow:inset 0 0 0 3px #3A3532,0 40px 90px rgba(0,0,0,.7)`;
      const scr = R.el('div', '', ph);
      const SW = g.w - 28, SH = g.h - 28;
      scr.style.cssText = `position:absolute;left:14px;top:14px;width:${SW}px;height:${SH}px;border-radius:60px;overflow:hidden;background:#141210`;
      const isl = R.el('div', '', scr); isl.style.cssText = 'position:absolute;left:50%;top:18px;width:120px;height:34px;border-radius:18px;background:#000;transform:translateX(-50%);z-index:9';
      const sb = R.el('div', '', scr, `<span>${R.esc(p.time)}</span><span style="letter-spacing:2px">▪▪▪</span>`);
      sb.style.cssText = 'position:absolute;left:44px;right:44px;top:24px;display:flex;justify-content:space-between;font:700 24px/1 var(--f-ui);color:#EEE9E6';
      const hd = R.el('div', '', scr, 'Комментарии');
      hd.style.cssText = 'position:absolute;left:0;right:0;top:88px;text-align:center;font:700 32px/1 var(--f-ui);color:#F2EEEA';
      const hr = R.el('div', '', scr); hr.style.cssText = 'position:absolute;left:0;right:0;top:142px;height:1px;background:rgba(255,236,224,.1)';
      const empty = R.el('div', '', scr, '<div style="font:700 30px/1.2 var(--f-ui);color:#EEE9E6">Пока нет комментариев</div><div style="font:500 24px/1.4 var(--f-ui);color:var(--text2);margin-top:8px">Напишите первым</div>');
      empty.style.cssText = 'position:absolute;left:0;right:0;top:300px;text-align:center';

      /* keyboard */
      const kbH = 372, kbY = SH - kbH;
      const kb = R.el('div', '', scr);
      kb.style.cssText = `position:absolute;left:0;right:0;top:${kbY}px;height:${kbH}px;background:#1E1B19`;
      const kg = 7, kw = (SW - 12 - kg * 10) / 11, kh = 64;
      const keys = new Map();
      ROWS.forEach((row, r) => {
        const off = r === 2 ? (SW - (row.length * kw + (row.length - 1) * kg)) / 2 : 6;
        [...row].forEach((ch, k) => {
          const key = R.el('div', '', kb, ch);
          key.style.cssText = `position:absolute;left:${(off + k * (kw + kg)).toFixed(1)}px;top:${18 + r * (kh + 12)}px;width:${kw.toFixed(1)}px;height:${kh}px;border-radius:9px;background:#3A3532;color:#F2EEEA;font:500 29px/${kh}px var(--f-ui);text-align:center;transform-origin:50% 100%`;
          keys.set(ch, key);
        });
      });
      const br = 18 + 3 * (kh + 12);
      const k123 = R.el('div', '', kb, '123'); k123.style.cssText = `position:absolute;left:6px;top:${br}px;width:${(kw * 2 + kg).toFixed(1)}px;height:${kh}px;border-radius:9px;background:#2B2725;color:#CFC9C5;font:600 24px/${kh}px var(--f-ui);text-align:center`;
      const kSp = R.el('div', '', kb, 'пробел'); kSp.style.cssText = `position:absolute;left:${(6 + 2 * (kw + kg)).toFixed(1)}px;top:${br}px;width:${(kw * 6 + kg * 5).toFixed(1)}px;height:${kh}px;border-radius:9px;background:#3A3532;color:#CFC9C5;font:500 24px/${kh}px var(--f-ui);text-align:center`;
      const kEn = R.el('div', '', kb, 'ввод'); kEn.style.cssText = `position:absolute;right:6px;top:${br}px;width:${(kw * 3 + kg * 2).toFixed(1)}px;height:${kh}px;border-radius:9px;background:#2B2725;color:#CFC9C5;font:600 24px/${kh}px var(--f-ui);text-align:center`;

      /* input */
      const inY = kbY - 104;
      const av = R.el('div', '', scr); av.style.cssText = `position:absolute;left:28px;top:${inY + 16}px;width:58px;height:58px;border-radius:50%;background:linear-gradient(135deg,#5A4E46,#3A322D)`;
      const inp = R.el('div', '', scr);
      inp.style.cssText = `position:absolute;left:100px;right:26px;top:${inY + 10}px;height:70px;border-radius:35px;box-shadow:inset 0 0 0 2px rgba(255,236,224,.16);display:flex;align-items:center;padding:0 22px;font:500 28px/1 var(--f-ui);color:#F2EEEA`;
      const ph0 = R.el('span', '', inp, 'Добавьте комментарий…'); ph0.style.color = 'var(--text2)';
      const typed = R.el('span', '', inp); typed.style.cssText = 'font-weight:700;letter-spacing:.01em';
      const car = R.el('span', '', inp); car.style.cssText = 'display:inline-block;width:3px;height:34px;background:var(--accent);margin-left:2px';
      const send = R.el('span', '', inp, 'Отпр.'); send.style.cssText = 'margin-left:auto;font:700 27px/1 var(--f-ui);color:var(--accent);transform-origin:50% 50%';
      anchors.input = inp; anchors.send = send;

      /* posted comment */
      const cm = R.el('div', '', scr);
      cm.style.cssText = `position:absolute;left:28px;right:28px;top:${inY - 150}px;display:flex;gap:18px;align-items:flex-start;transform-origin:0 50%`;
      cm.innerHTML = `<div style="flex:none;width:58px;height:58px;border-radius:50%;background:linear-gradient(135deg,#5A4E46,#3A322D)"></div><div><div style="font:500 22px/1.2 var(--f-ui);color:var(--text2)">ты · сейчас</div><div style="font:800 40px/1.15 var(--f-display);color:#F2EEEA;text-transform:uppercase;letter-spacing:.02em">${R.esc(p.word)}</div></div>`;
      anchors.comment = cm;

      /* reply card dropping from the top */
      const c = p.card;
      const card = R.el('div', '', scr);
      card.style.cssText = 'position:absolute;left:18px;right:18px;top:64px;border-radius:30px;background:#282320;padding:18px 18px 20px;box-shadow:0 24px 50px rgba(0,0,0,.6);z-index:8';
      card.innerHTML = `<div style="display:flex;gap:14px;align-items:center;margin-bottom:16px"><div style="flex:none;width:52px;height:52px;border-radius:14px;background:var(--accent);color:#2A0F04;font:800 28px/52px var(--f-display);text-align:center">${R.esc(p.logo || 'А')}</div><div style="flex:1;min-width:0"><div style="display:flex;justify-content:space-between;font:700 25px/1.2 var(--f-ui);color:#F4EFEB"><span>${R.esc(c.from)}</span><span style="font-weight:500;font-size:20px;color:var(--text2)">сейчас</span></div><div style="font:500 23px/1.25 var(--f-ui);color:rgba(239,233,230,.85)">${R.esc(c.msg)}</div></div></div>` +
        `<div style="border-radius:20px;background:#F6EEE7;padding:24px 26px 26px">` +
        `<div style="display:inline-block;padding:9px 14px 8px;border-radius:10px;background:var(--accent);color:#1C0C05;font:900 30px/1 var(--f-display);letter-spacing:.01em">${R.esc(c.chip)}</div>` +
        `<div style="font:900 70px/1 var(--f-display);color:#130D0B;margin-top:16px;letter-spacing:-.01em;white-space:nowrap">${R.esc(c.l1)}</div>` +
        `<div style="font:900 70px/1 var(--f-display);color:var(--accent);letter-spacing:-.01em;white-space:nowrap">${R.esc(c.l2)}</div>` +
        `<div style="font:italic 400 46px/1.15 'DejaVu Serif','FreeSerif',serif;color:#130D0B;margin-top:10px">${R.esc(c.l3)}</div></div>`;
      anchors.card = card;

      const word = [...p.word];
      const per = (p.type_end - p.type_start) / Math.max(1, word.length);
      return {
        update(t) {
          const n = t < p.type_start ? 0 : Math.min(word.length, Math.floor((t - p.type_start) / per) + 1);
          const sent = t >= p.send_at;
          D.text(typed, sent ? '' : word.slice(0, n).join(''));
          R.show(ph0, (n === 0 || sent));
          R.css(car, 'opacity', Math.floor(t * 2.6) % 2 === 0 ? '1' : '0.15');
          /* key presses */
          keys.forEach((k) => { R.css(k, 'background', '#3A3532'); R.css(k, 'transform', 'none'); });
          if (n > 0 && !sent) {
            const kt = p.type_start + (n - 1) * per, u = R.prog(t, kt, 0.12);
            const key = keys.get(word[n - 1]);
            if (key && u < 1) { R.css(key, 'background', '#F26425'); R.css(key, 'transform', `scale(${(1.12 - 0.12 * u).toFixed(3)}) translateY(${(-6 * (1 - u)).toFixed(1)}px)`); }
          }
          const sp = t > p.send_at - 0.06 && t < p.send_at + 0.16 ? 1 + 0.25 * Math.sin(Math.PI * R.prog(t, p.send_at - 0.06, 0.22)) : 1;
          R.css(send, 'transform', `scale(${sp.toFixed(3)})`);
          /* comment appears */
          const cv = t >= p.send_at + 0.05;
          R.show(cm, cv); R.show(empty, !cv);
          if (cv) { const u = R.prog(t, p.send_at + 0.05, 0.3); R.css(cm, 'transform', `translateY(${((1 - E.outQuint(u)) * 40).toFixed(1)}px)`); R.css(cm, 'opacity', R.clamp(u * 3).toFixed(3)); }
          /* card drops */
          const kv = t >= p.card_at;
          R.show(card, kv);
          if (kv) {
            const u = R.prog(t, p.card_at, 0.5);
            R.css(card, 'transform', `translateY(${((1 - E.outQuint(u)) * -520).toFixed(1)}px) scale(${R.lerp(0.92, 1, E.outBack(u)).toFixed(4)})`);
            R.css(card, 'opacity', R.clamp(u * 4).toFixed(3));
          }
        },
        anchors,
        hits: [p.card_at],
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: Math.max(0.5, p.type_start - 0.35), to: 'input', dx: 40, dy: 24 },
            { t: p.send_at, to: 'send', dx: 6, dy: 10, click: true },
            { t: Math.min(d - 0.1, p.card_at + 0.8), to: 'card', dx: 170, dy: 150 },
          ];
        },
      };
    },
  };
})();
