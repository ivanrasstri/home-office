/* versions — монтаж двух версий: клипы влетают на две дорожки, плейхед проходит, превью показывает кадр под ним.
   params: screen, meta, tracks [{label, sub, clips [{image, n, w}]}], clips_start, stagger, sweep [t0, t1], done_at, done_label
   anchors: preview, track0, track1, head */
(function () {
  'use strict';
  const R = window.R, E = R.ease, D = R.demo;

  R.templates.versions = {
    build(ctx) {
      const p = Object.assign({ screen: 'Монтаж', meta: '{tc}', tracks: [], clips_start: 0.05, stagger: 0.03, sweep: [0.45, 1.8], done_at: 1.3, done_label: 'собрана ✓' }, ctx.params);
      const win = R.ui.window(ctx, p);
      const body = win.body, W = win.w, H = win.h, pad = 34, IW = W - 2 * pad;
      const anchors = {};

      const pw = 600, ph = Math.round((pw * 9) / 16), py = 20;
      const pv = R.el('div', '', body);
      pv.style.cssText = `position:absolute;left:${(W - pw) / 2}px;top:${py}px;width:${pw}px;height:${ph}px;border-radius:14px;overflow:hidden;background:#0E0B09;box-shadow:inset 0 0 0 1px var(--line),0 14px 30px rgba(0,0,0,.45)`;
      anchors.preview = pv;
      const pvTag = R.el('div', '', pv);
      pvTag.style.cssText = 'position:absolute;left:12px;top:12px;padding:8px 12px;border-radius:9px;background:rgba(0,0,0,.62);font:600 21px/1 var(--f-mono);color:#fff;z-index:3';

      const laneH = 118, t0y = py + ph + 34, trackGap = 34;
      const allImgs = new Map();
      const tracks = p.tracks.map((tr, ti) => {
        const y = t0y + ti * (44 + laneH + trackGap);
        const lab = R.el('div', '', body, `<span>${R.esc(tr.label)}</span><span style="color:var(--text2);font-weight:500;margin-left:12px">${R.esc(tr.sub || '')}</span>`);
        lab.style.cssText = `position:absolute;left:${pad}px;top:${y}px;font:700 28px/36px var(--f-ui);white-space:nowrap`;
        const done = R.el('div', '', body, R.rich(p.done_label));
        done.style.cssText = `position:absolute;right:${pad}px;top:${y - 2}px;height:38px;padding:0 14px;border-radius:10px;background:var(--accent);color:#1C0C05;font:700 22px/38px var(--f-ui);white-space:nowrap;display:none;transform-origin:100% 50%`;
        const lane = R.el('div', '', body);
        lane.style.cssText = `position:absolute;left:${pad}px;top:${y + 44}px;width:${IW}px;height:${laneH}px;border-radius:12px;background:#1F1915;box-shadow:inset 0 0 0 1px var(--line)`;
        anchors['track' + ti] = lane;
        const tot = tr.clips.reduce((s, c) => s + (+c.w || 1), 0), g = 6, inner = IW - 12 - g * (tr.clips.length - 1);
        let x = 6;
        const clips = tr.clips.map((c, k) => {
          const w = (inner * (+c.w || 1)) / tot;
          const el = R.el('div', '', lane);
          el.style.cssText = `position:absolute;left:${x.toFixed(1)}px;top:8px;width:${w.toFixed(1)}px;height:${laneH - 16}px;border-radius:8px;overflow:hidden;background:#2A2420;box-shadow:0 0 0 1px rgba(0,0,0,.4)`;
          D.img(el, c.image, 'inset:0;width:100%;height:100%');
          const n = R.el('div', '', el, R.esc(c.n || ''));
          n.style.cssText = 'position:absolute;left:6px;bottom:6px;padding:3px 6px;border-radius:5px;background:rgba(0,0,0,.6);font:700 16px/1 var(--f-mono);color:#fff';
          const o = { el, x0: x, x1: x + w, image: c.image, n: c.n, t0: p.clips_start + (k + ti * 2) * p.stagger };
          x += w + g;
          if (!allImgs.has(c.image)) allImgs.set(c.image, D.img(pv, c.image, 'inset:0;width:100%;height:100%;opacity:0'));
          return o;
        });
        return { lab, done, lane, clips, y };
      });
      /* playhead across both lanes */
      const top = t0y + 44 - 10, bottom = tracks.length ? tracks[tracks.length - 1].y + 44 + laneH + 10 : top + 100;
      const head = R.el('div', '', body);
      head.style.cssText = `position:absolute;left:${pad}px;top:${top}px;width:0;height:${bottom - top}px;z-index:3`;
      head.innerHTML = '<div style="position:absolute;left:-2px;top:12px;bottom:0;width:4px;border-radius:2px;background:var(--accent);box-shadow:0 0 12px rgba(242,100,37,.6)"></div><div style="position:absolute;left:-10px;top:0;width:20px;height:20px;border-radius:50%;background:var(--accent)"></div>';
      anchors.head = head;

      return {
        update(t) {
          tracks.forEach((tr) => {
            tr.clips.forEach((c) => {
              const vis = t >= c.t0;
              R.show(c.el, vis);
              if (!vis) return;
              const u = R.prog(t, c.t0, 0.3);
              R.css(c.el, 'transform', `translateY(${((1 - E.outQuint(u)) * -70).toFixed(1)}px) scale(${R.lerp(0.8, 1, E.outBack(u)).toFixed(4)})`);
              R.css(c.el, 'opacity', R.clamp(u * 3).toFixed(3));
            });
            D.pop(tr.done, t, p.done_at + (tr === tracks[1] ? 0.12 : 0), 0.3, 0.5);
          });
          const u = E.inOut(R.prog(t, p.sweep[0], p.sweep[1] - p.sweep[0]));
          const hx = 6 + u * (IW - 12);
          R.css(head, 'transform', `translateX(${hx.toFixed(1)}px)`);
          R.css(head, 'opacity', t >= p.sweep[0] - 0.1 ? '1' : '0');
          /* preview = clip under the playhead on version 1 (falls back to the first clip) */
          const tr0 = tracks[0];
          let cur = tr0 && tr0.clips[0];
          if (tr0) for (const c of tr0.clips) if (hx >= c.x0 - 3) cur = c;
          allImgs.forEach((im, src) => R.css(im, 'opacity', cur && src === cur.image ? '1' : '0'));
          D.text(pvTag, cur ? `версия 1 · шот ${cur.n}` : '');
        },
        anchors,
        autoCursor() {
          const d = ctx.duration;
          return [
            { t: Math.min(0.5, d * 0.3), to: 'track0', dx: -200, dy: 20 },
            { t: Math.min(d - 0.2, p.done_at), to: 'track1', dx: 120, dy: 10, click: true },
          ];
        },
      };
    },
  };
})();
