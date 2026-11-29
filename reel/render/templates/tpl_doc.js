/* doc — a document being written: typewriter text blocks + skeleton blocks ("сценарий.md", "правила.md").
   params: screen='сценарий.md', meta='пишет…', blocks [{tag, badge, text, accent, lines, at, show}], type_start=0.2, cps=34,
           side {label, value, from, start, end, items [..]} | false (right column with a counter and a list)
   A block with "text" is typed at "at" (default: after the previous one); a block with "lines" grows skeleton bars at "at".
   Blocks cascade in at the start ("show" overrides when a block appears).
   anchors: block0..N, caret, side, counter */
(function () {
  'use strict';
  const R = window.R, E = R.ease;

  R.templates.doc = {
    build(ctx) {
      const p = Object.assign({ screen: 'сценарий.md', meta: 'пишет…', type_start: 0.2, cps: 34, blocks: [
        { tag: 'Хук', badge: 'новый', accent: true, text: 'Мой Claude просыпается каждую ночь и работает в моём Instagram, пока я сплю.' },
        { tag: 'Структура', lines: 3 }, { tag: 'Текст', lines: 2 }, { tag: 'Призыв', lines: 2 },
      ] }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, pad = 34;
      const anchors = {};
      const side = p.side ? Object.assign({ label: 'база разборов', value: 668, from: 0, start: 0.3, end: 1.8, sub: 'хитов разобрано', items: [] }, p.side) : null;
      const colW = side ? Math.round((W - 2 * pad) * 0.58) : W - 2 * pad;
      const col = R.el('div', '', body);
      col.style.cssText = `position:absolute;left:${pad}px;top:26px;width:${colW}px`;
      const caret = R.el('span', '', null);
      caret.style.cssText = 'display:inline-block;width:3px;height:1.05em;background:var(--accent);vertical-align:-.15em;margin-left:2px';
      anchors.caret = caret;
      let tcur = p.type_start;
      const blocks = p.blocks.map((b, k) => {
        const el = R.el('div', '', col);
        el.style.cssText = 'margin-bottom:24px';
        const head = R.el('div', '', el, `<span style="color:${b.accent ? 'var(--accent)' : 'var(--text2)'}">${R.esc(String(b.tag || '').toUpperCase())}</span>` +
          (b.badge ? `<span style="margin-left:12px;padding:3px 9px;border-radius:7px;background:var(--panel3);color:var(--text);font-size:19px">${R.esc(b.badge)}</span>` : ''));
        head.style.cssText = 'font:700 21px/1 var(--f-ui);letter-spacing:.08em;margin-bottom:12px';
        anchors['block' + k] = el;
        if (b.text) {
          const box = R.el('div', '', el);
          box.style.cssText = `padding:18px 22px;border-radius:12px;font:500 31px/1.38 var(--f-ui);min-height:84px;${b.accent ? 'box-shadow:inset 0 0 0 2.5px var(--accent);background:rgba(242,100,37,.05)' : 'background:var(--panel)'}`;
          const txt = R.el('span', '', box);
          const t0 = b.at != null ? +b.at : tcur, dur = b.text.length / p.cps;
          tcur = t0 + dur + 0.15;
          return { el, box, txt, text: b.text, t0, dur, show: b.show != null ? +b.show : Math.min(t0 - 0.2, 0.08 + 0.12 * k) };
        }
        const lines = [];
        for (let i = 0; i < (b.lines || 2); i++) {
          const ln = R.el('div', '', el);
          const w = 55 + ((R.hash(ctx.index + ':' + k + ':' + i) % 40));
          ln.style.cssText = `height:14px;border-radius:7px;background:#3A322D;margin:0 0 12px;width:0`;
          lines.push({ ln, w });
        }
        const t0 = b.at != null ? +b.at : p.type_start + 0.25 * k;
        return { el, lines, t0, show: b.show != null ? +b.show : Math.min(t0 - 0.2, 0.08 + 0.12 * k) };
      });

      let counter = null, items = [];
      if (side) {
        const sb = R.el('div', '', body);
        sb.style.cssText = `position:absolute;left:${pad + colW + 30}px;right:${pad}px;top:26px;padding:22px 24px;border-radius:14px;background:var(--panel);box-shadow:inset 0 0 0 1px var(--line)`;
        R.el('div', 'lbl', sb, R.esc(side.label)).style.fontSize = '24px';
        const num = R.el('div', 'num', sb); num.style.cssText = 'font-size:84px;line-height:1.05;color:var(--accent)';
        if (side.sub) R.el('div', 'lbl', sb, R.esc(side.sub)).style.fontSize = '22px';
        counter = R.ui.counter(num, { from: side.from, to: side.value, start: side.start, end: side.end });
        anchors.side = sb; anchors.counter = num;
        const list = R.el('div', '', sb); list.style.cssText = 'margin-top:16px;font:500 22px/1.6 var(--f-mono);color:var(--text2)';
        items = side.items.map((s, k) => { const it = R.el('div', '', list, R.rich('✓ ' + s).replace('<svg class="ico-check"', '<svg class="ico-check" style="color:var(--accent);margin:0 6px 0 0"')); it.style.whiteSpace = 'nowrap'; return { it, t0: side.start + 0.35 * (k + 1) }; });
      }

      return {
        update(t) {
          let caretHost = null;
          for (const b of blocks) {
            R.css(b.el, 'opacity', R.clamp((t - b.show) / 0.2).toFixed(3)); /* blocks cascade in, hidden ones keep their place */
            if (t < b.show) continue;
            if (b.txt) {
              const n = Math.max(0, Math.min(b.text.length, Math.floor((t - b.t0) * p.cps)));
              const s = b.text.slice(0, n);
              if (b.txt._txt !== s) { b.txt._txt = s; b.txt.textContent = s; }
              if (t >= b.t0 || !caretHost) caretHost = b.box; /* caret waits in the first box until typing starts */
            } else {
              b.lines.forEach((l, i) => R.css(l.ln, 'width', (E.out(R.prog(t, b.t0 + i * 0.12, 0.45)) * l.w).toFixed(1) + '%'));
            }
          }
          if (caretHost && caret.parentNode !== caretHost) caretHost.appendChild(caret);
          R.css(caret, 'opacity', Math.floor(t * 2.4) % 2 === 0 ? '1' : '0.15');
          if (counter) counter(t);
          for (const it of items) { R.show(it.it, t >= it.t0); R.css(it.it, 'opacity', R.clamp((t - it.t0) / 0.2).toFixed(3)); }
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [{ t: d * 0.25, to: 'block0', dx: 120, dy: 50 }, { t: d * 0.7, to: side ? 'counter' : 'block1', dx: 40, dy: 30, click: true }];
        },
      };
    },
  };
})();
