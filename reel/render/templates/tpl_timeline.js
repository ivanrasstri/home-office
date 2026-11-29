/* timeline — edit screen: scene thumbnails, voice waveform with playhead, word chips ("Монтаж").
   params: screen='Монтаж · этот ролик', meta='{tc}', scenes_label, thumbs ("self" = stills of this very video, default |
           [{image,label}|"path"]), thumb_count=6, thumbs_start=0.15, stagger=0.22,
           voice_label='мой голос', voice_chip='копия', wave_window [t0,t1] (global seconds; default = this scene, >=3 s),
           peaks [0..1] (optional, else the spec audio), subtitles_label='Субтитры', words ('auto' | ["слово", ...] | false)
   anchors: thumb0..N, thumbs, voice, wave, playhead, chips */
(function () {
  'use strict';
  const R = window.R, E = R.ease;

  R.templates.timeline = {
    build(ctx) {
      const p = Object.assign({ screen: 'Монтаж · этот ролик', meta: '{tc}', scenes_label: 'Сцены', thumbs: 'self', thumb_count: 6,
        thumbs_start: 0.15, stagger: 0.22, voice_label: 'мой голос', voice_chip: 'копия', subtitles_label: 'Субтитры', words: 'auto' }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 34, IW = W - 2 * pad;
      const anchors = {};

      /* thumbnails */
      let thumbs = Array.isArray(p.thumbs) ? p.thumbs.map((x) => (typeof x === 'string' ? { image: x } : x)) : [];
      if (!thumbs.length) thumbs = Array.from({ length: p.thumb_count }, () => ({}));
      const N = thumbs.length;
      const hdr = R.el('div', '', body);
      hdr.style.cssText = `position:absolute;left:${pad}px;right:${pad}px;top:16px;height:40px;font:500 30px/40px var(--f-ui)`;
      hdr.innerHTML = `<span>${R.esc(p.scenes_label)}</span>`;
      const cnt = R.el('span', '', hdr); cnt.style.cssText = 'position:absolute;right:0;top:0;font:500 28px/40px var(--f-mono);color:var(--text2)';
      const gap = 12, tw = (IW - gap * (N - 1)) / N, th = Math.min(270, tw / 0.5625);
      const trow = R.el('div', '', body);
      trow.style.cssText = `position:absolute;left:${pad}px;top:66px;width:${IW}px;height:${th + 8}px`;
      anchors.thumbs = trow;
      const tEls = thumbs.map((it, k) => {
        const el = R.el('div', '', trow);
        el.style.cssText = `position:absolute;left:${(k * (tw + gap)).toFixed(1)}px;top:0;width:${tw.toFixed(1)}px;height:${th.toFixed(1)}px;border-radius:12px;overflow:hidden;background:#2A2420;transform-origin:50% 100%`;
        R.thumb(el, R.hash('tl' + ctx.index + k), it.image);
        const bar = R.el('div', '', el); bar.style.cssText = 'position:absolute;left:0;right:0;bottom:0;height:5px;background:var(--accent);display:none';
        anchors['thumb' + k] = el;
        return { el, bar, t0: p.thumbs_start + k * p.stagger };
      });

      /* voice row + waveform */
      let y = 66 + th + 30;
      const vrow = R.el('div', '', body);
      vrow.style.cssText = `position:absolute;left:${pad}px;top:${y}px;height:50px;display:flex;align-items:center;gap:18px;font:500 30px/1 var(--f-ui)`;
      vrow.innerHTML = `<span>${R.esc(p.voice_label)}</span>` + (p.voice_chip ? `<div class="chip chip-accent" style="height:48px;font-size:27px;padding:0 16px 0 14px;gap:10px"><i style="display:block;width:13px;height:13px;border-radius:50%;background:var(--accent)"></i>${R.esc(p.voice_chip)}</div>` : '');
      anchors.voice = vrow;
      y += 64;
      const wh = 118;
      const box = R.el('div', '', body);
      box.style.cssText = `position:absolute;left:${pad}px;top:${y}px;width:${IW}px;height:${wh}px;border-radius:14px;background:#201A16;box-shadow:inset 0 0 0 1px var(--line)`;
      const cv = R.el('canvas', '', box);
      const DPR = 2; cv.width = IW * DPR; cv.height = wh * DPR; cv.style.cssText = `position:absolute;left:0;top:0;width:${IW}px;height:${wh}px`;
      const g = cv.getContext('2d');
      const head = R.el('div', '', box);
      head.style.cssText = `position:absolute;left:0;top:-12px;width:0;height:${wh + 12}px`;
      head.innerHTML = '<div style="position:absolute;left:-1.5px;top:8px;bottom:0;width:3px;background:var(--accent);border-radius:2px"></div><div style="position:absolute;left:-8px;top:0;width:16px;height:16px;border-radius:50%;background:var(--accent)"></div>';
      anchors.wave = box; anchors.playhead = head;
      y += wh + 10;
      const ruler = R.el('div', '', body);
      ruler.style.cssText = `position:absolute;left:${pad}px;top:${y}px;width:${IW}px;height:30px;font:400 24px/30px var(--f-mono);color:var(--text2)`;

      const ws = p.wave_window ? +p.wave_window[0] : ctx.start;
      const span = p.wave_window ? Math.max(0.5, +p.wave_window[1] - ws) : Math.max(3, Math.ceil(ctx.duration));
      for (let s = Math.ceil(ws); s <= ws + span + 1e-6; s++) {
        const x = ((s - ws) / span) * IW;
        const l = R.el('span', '', ruler, R.mmss(s));
        l.style.cssText = `position:absolute;left:${x.toFixed(1)}px;transform:translateX(${x < 30 ? 0 : x > IW - 30 ? -100 : -50}%)`;
      }

      /* peaks: explicit, from the spec audio, or a deterministic fake */
      const NB = Math.floor(IW / 6);
      const amps = new Float32Array(NB);
      const pk = p.peaks ? { rate: NB / span, data: p.peaks, off: 0 } : ctx.peaks ? { rate: ctx.peaks.rate, data: ctx.peaks.data, off: ws } : null;
      const rnd = R.rng(R.hash('wave' + ctx.index));
      for (let b = 0; b < NB; b++) {
        if (pk) {
          const i0 = Math.floor((pk.off + (b / NB) * span) * pk.rate), i1 = Math.max(i0 + 1, Math.floor((pk.off + ((b + 1) / NB) * span) * pk.rate));
          let m = 0; for (let i = i0; i < i1; i++) if (i >= 0 && i < pk.data.length && pk.data[i] > m) m = pk.data[i];
          amps[b] = m;
        } else amps[b] = 0.25 + 0.75 * Math.abs(Math.sin(b * 0.37) * Math.sin(b * 0.11 + 1)) * (0.6 + 0.4 * rnd());
      }

      /* subtitle chips */
      y += 46;
      const slab = R.el('div', '', body, R.esc(p.subtitles_label));
      slab.style.cssText = `position:absolute;left:${pad}px;top:${y}px;font:500 30px/40px var(--f-ui)`;
      y += 52;
      const chipsH = H - y - 22;
      const chipsBox = R.el('div', '', body);
      chipsBox.style.cssText = `position:absolute;left:${pad}px;top:${y}px;width:${IW}px;height:${chipsH}px;overflow:hidden`;
      const flow = R.el('div', '', chipsBox);
      flow.style.cssText = 'display:flex;flex-wrap:wrap;gap:10px';
      anchors.chips = chipsBox;
      let wl = [];
      if (p.words === 'auto') wl = (ctx.words || []).filter((w) => w.start >= ws - 1e-6 && w.start < ws + span).map((w) => ({ text: w.text, t0: w.start }));
      else if (Array.isArray(p.words)) wl = p.words.map((w, k) => (typeof w === 'string' ? { text: w, t0: ctx.start + 0.3 + k * 0.25 } : { text: w.text, t0: ctx.start + (+w.at || 0) }));
      const chips = wl.map((w) => {
        const txt = String(w.text).replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%+]+$/gu, '');
        const el = R.el('div', '', flow, R.esc(txt));
        el.style.cssText = 'height:54px;padding:0 14px;border-radius:9px;font:600 29px/54px var(--f-ui);background:var(--panel2);color:var(--text);white-space:nowrap;transform-origin:50% 60%;display:none';
        return { el, t0: w.t0 };
      });

      return {
        update(t, tg) {
          /* thumbs */
          let shown = 0;
          tEls.forEach((e, k) => {
            const vis = t >= e.t0;
            R.show(e.el, vis);
            if (!vis) return;
            shown = k + 1;
            const u = R.prog(t, e.t0, 0.32);
            R.css(e.el, 'transform', `translateY(${((1 - E.outQuint(u)) * 24).toFixed(1)}px) scale(${R.lerp(0.86, 1, E.outBack(u)).toFixed(4)})`);
            R.css(e.el, 'opacity', R.clamp(u * 2.5).toFixed(3));
          });
          tEls.forEach((e, k) => R.show(e.bar, k === shown - 1));
          const ct = `${shown}/${N}`; if (cnt._txt !== ct) { cnt._txt = ct; cnt.textContent = ct; }

          /* waveform revealed up to the playhead (global time) */
          const ph = R.clamp((tg - ws) / span);
          g.clearRect(0, 0, cv.width, cv.height);
          const mid = (wh / 2) * DPR;
          for (let b = 0; b < NB; b++) {
            const x = (b * 6 + 3) * DPR, hh = (5 + amps[b] * (wh - 26)) * DPR;
            g.fillStyle = (b + 0.5) / NB <= ph ? '#EFE9E6' : 'rgba(239,233,230,0.09)';
            g.fillRect(x, mid - hh / 2, 3 * DPR, hh);
          }
          R.css(head, 'transform', `translateX(${(ph * IW).toFixed(1)}px)`);

          /* chips: appear on their word, the current one is orange */
          let cur = -1;
          chips.forEach((c, k) => { if (tg >= c.t0 - 1e-6) cur = k; });
          chips.forEach((c, k) => {
            const vis = k <= cur;
            R.show(c.el, vis);
            if (!vis) return;
            const u = R.prog(tg, c.t0, 0.2);
            R.css(c.el, 'transform', `scale(${R.lerp(0.6, 1, E.outBack(u)).toFixed(4)})`);
            R.css(c.el, 'background', k === cur ? 'var(--accent)' : 'var(--panel2)');
            R.css(c.el, 'color', k === cur ? '#FFF7F2' : 'var(--text)');
          });
          if (cur >= 0) { /* keep the newest row visible */
            const last = chips[cur].el, bottom = last.offsetTop + last.offsetHeight;
            R.css(flow, 'transform', bottom > chipsH ? `translateY(${chipsH - bottom}px)` : 'none');
          }
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: Math.min(d * 0.32, p.thumbs_start + Math.min(2, N - 1) * p.stagger + 0.3), to: 'thumb' + Math.min(2, N - 1), dx: 26, dy: 60 },
            { t: d * 0.58, to: 'wave', dx: Math.round(IW * 0.18), dy: 18, click: true },
            { t: d * 0.88, to: 'chips', dx: -60, dy: -20 },
          ];
        },
      };
    },
  };
})();
