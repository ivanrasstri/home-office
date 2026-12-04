#!/usr/bin/env node
// render.mjs — scenes.json + voice + word timings -> 1080x1920 30 fps MP4 (H.264 + AAC).
// Deterministic frame-by-frame capture of HTML templates with Playwright/Chromium, piped into ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadWords, buildChunks, makeResolver, isRef, resolveTimes, resolveAssets } from './lib/spec.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const USAGE = `usage: node render.mjs scenes.json [-o out.mp4] [options]
  -o, --out FILE        output mp4 (default: <spec>.mp4 next to the spec)
  -j, --workers N       parallel browser pages (default: ${defaultWorkers()})
  --sheet FILE          also write a contact sheet PNG of the result
  --sheet-every SEC     contact sheet step (default: 0.5)
  --still T[,T...]      only render PNG stills at these times (seconds) next to the output
  --range A:B           render only seconds A..B (draft)
  --scale K             render scale, e.g. 0.5 for a quick 540x960 draft (default 1)
  --crf N               x264 quality (default 18)   --preset P   x264 preset (default veryfast)
  --quality Q           JPEG quality of captured frames (default 93)
  --no-audio            ignore "audio" from the spec
  --anchors             print cursor anchor names per scene and exit
  --check               verify caption sync frame by frame (every word lights exactly on its frame) and exit
  --keep                keep the temporary parts folder`;

function defaultWorkers() { return Math.max(1, Math.min(4, os.cpus().length - 1)); }

function parseArgs(argv) {
  const a = { workers: defaultWorkers(), crf: 18, preset: 'veryfast', quality: 93, scale: 1, sheetEvery: 0.5, stills: [] };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i], v = () => { if (i + 1 >= argv.length) throw new Error(`missing value for ${k}`); return argv[++i]; };
    if (k === '-o' || k === '--out') a.out = v();
    else if (k === '-j' || k === '--workers') a.workers = Math.max(1, parseInt(v(), 10));
    else if (k === '--sheet') a.sheet = v();
    else if (k === '--sheet-every') a.sheetEvery = parseFloat(v());
    else if (k === '--still') a.stills.push(...v().split(',').map(Number));
    else if (k === '--range') { const [x, y] = v().split(':').map(Number); a.range = [x, y]; }
    else if (k === '--scale') a.scale = parseFloat(v());
    else if (k === '--crf') a.crf = parseInt(v(), 10);
    else if (k === '--preset') a.preset = v();
    else if (k === '--quality') a.quality = parseInt(v(), 10);
    else if (k === '--no-audio') a.noAudio = true;
    else if (k === '--anchors') a.anchors = true;
    else if (k === '--check') a.check = true;
    else if (k === '--keep') a.keep = true;
    else if (k === '-h' || k === '--help') { console.log(USAGE); process.exit(0); }
    else if (!a.spec && !k.startsWith('-')) a.spec = k;
    else throw new Error(`unknown argument ${k}\n${USAGE}`);
  }
  if (!a.spec) { console.log(USAGE); process.exit(1); }
  return a;
}

function loadPlaywright() {
  const tryReq = (from) => { try { return createRequire(from)('playwright'); } catch { return null; } };
  let pw = tryReq(import.meta.url);
  if (pw) return pw;
  const roots = [];
  try { roots.push(execFileSync('npm', ['root', '-g'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()); } catch { /* no npm */ }
  roots.push('/opt/node22/lib/node_modules', '/usr/local/lib/node_modules', '/usr/lib/node_modules');
  for (const r of roots) if ((pw = tryReq(path.join(r, 'noop.js')))) return pw;
  throw new Error('playwright not found: run "npm i playwright" in this folder (or install it globally)');
}

const run = (cmd, args, opts = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr || '').slice(-1500)}`);
  return r;
};
const probeDuration = (f) => parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).stdout);

/* waveform peaks of the voice, 100 per second, 0..1 */
function computePeaks(file, rate = 100) {
  const sr = 8000, hop = sr / rate;
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 's16le', '-'], { maxBuffer: 1 << 30 });
  if (r.status !== 0) throw new Error('ffmpeg could not decode audio: ' + r.stderr.toString().slice(-500));
  const b = r.stdout, n = b.length >> 1, out = [];
  let mx = 1;
  for (let i = 0; i * hop < n; i++) {
    let pk = 0;
    for (let j = i * hop; j < Math.min(n, (i + 1) * hop); j++) { const v = Math.abs(b.readInt16LE(j * 2)); if (v > pk) pk = v; }
    out.push(pk); if (pk > mx) mx = pk;
  }
  return { rate, data: out.map((v) => +Math.pow(v / mx, 0.7).toFixed(3)) };
}

/* ---------- spec -> runtime spec ---------- */
function prepare(raw, specPath, args) {
  const base = path.dirname(specPath);
  const warn = (m) => console.warn('! ' + m);
  const fps = raw.fps || 30, size = raw.size || [1080, 1920];
  const capIn = raw.captions || {};
  let audio = null, audioDur = 0;
  if (raw.audio && !args.noAudio) {
    audio = path.resolve(base, raw.audio);
    if (!fs.existsSync(audio)) throw new Error(`audio not found: ${raw.audio}`);
    audioDur = probeDuration(audio);
  }
  let words = [];
  if (capIn.words_file) words = loadWords(path.resolve(base, capIn.words_file));
  else if (Array.isArray(capIn.words)) words = capIn.words.map((w) => ({ text: String(w.word ?? w.text), start: +w.start, end: +w.end }));
  const resolve = makeResolver(words);
  const lastEnd = words.length ? words[words.length - 1].end : 0;
  const scenes = [];
  let t = 0;
  (raw.scenes || []).forEach((sc, i) => {
    if (!sc.template) throw new Error(`scene ${i}: "template" is required`);
    let d = sc.duration ?? sc.until;
    if (isRef(d)) d = resolve(d, t) - t;
    else if (d === 'end' || (d == null && i === raw.scenes.length - 1)) d = Math.max(audioDur, lastEnd + 0.6) - t;
    d = Number(d);
    if (!(d > 0)) throw new Error(`scene ${i} (${sc.template}): bad duration ${JSON.stringify(sc.duration)} -> ${d}`);
    const params = resolveAssets(resolveTimes(sc.params || {}, resolve, t), base, warn);
    const stickers = sc.stickers ? resolveTimes(sc.stickers, resolve, t, 'stickers') : undefined;
    let cursor = sc.cursor;
    if (Array.isArray(cursor)) cursor = cursor.map((w) => (Array.isArray(w) ? [isRef(w[0]) ? resolve(w[0], t) - t : w[0], w[1], w[2], w[3]] : resolveTimes(w, resolve, t)));
    scenes.push({ template: sc.template, start: +t.toFixed(4), duration: +d.toFixed(4), params, stickers, cursor,
      push_in: sc.push_in, transition: sc.transition, avatar: sc.avatar === undefined ? undefined : resolveAssets(sc.avatar, base, warn) });
    t += d;
  });
  if (!scenes.length) throw new Error('spec has no scenes');
  const total = raw.duration ? +raw.duration : t;
  const co = Object.assign({ max_words: 2, max_chars: 14, lead: 0, hold: 0.6, gap_break: 0.45, highlight: [] }, capIn);
  const chunks = words.length && capIn.enabled !== false ? buildChunks(words, co) : [];
  const renderOpts = {};
  for (const k of ['size', 'y', 'margin', 'karaoke', 'pop', 'pop_from', 'pop_dur', 'style']) if (capIn[k] !== undefined) renderOpts[k] = capIn[k];
  if (capIn.font_size !== undefined) renderOpts.size = capIn.font_size;
  const runtime = {
    fps, size, duration: total, scenes, transition: raw.transition,
    words: words.map((w) => ({ text: w.text, start: w.start, end: w.end })),
    peaks: audio ? computePeaks(audio) : null,
    captions: { chunks, render: renderOpts },
    background: resolveAssets(raw.background || {}, base, warn),
    avatar: raw.avatar ? resolveAssets(raw.avatar, base, warn) : null,
  };
  if (audio && Math.abs(audioDur - total) > 0.5) warn(`audio is ${audioDur.toFixed(2)} s, scenes add up to ${total.toFixed(2)} s (audio will be ${audioDur > total ? 'cut' : 'padded with silence'})`);
  const extra = (raw.extra_templates || []).map((f) => path.resolve(base, f));
  return { runtime, total, fps, size, audio, audioDur, words, chunks, sfx: raw.sfx, extra };
}

/* stills of this very video for "self" thumbnails (timeline) and previews (checklist) */
function collectSelf(rt) {
  const req = [], S = rt.scenes, T = rt.duration;
  const avoid = (x) => { const s = S.find((q) => x >= q.start && x < q.start + q.duration); return s && x - s.start < 0.4 ? s.start + Math.min(0.45, s.duration * 0.5) : x; };
  S.forEach((s, i) => {
    if (s.template === 'timeline' && (s.params.thumbs == null || s.params.thumbs === 'self')) {
      const n = Math.max(1, Math.min(8, s.params.thumb_count || 6));
      req.push({ scene: i, key: 'thumbs', times: Array.from({ length: n }, (_, k) => +avoid(((k + 0.7) / n) * T).toFixed(3)) });
    }
    if (s.template === 'checklist') {
      const pv = s.params.preview === undefined ? 'self' : s.params.preview;
      if (typeof pv === 'string' && pv.startsWith('self')) {
        const m = /^self@([\d.]+)$/.exec(pv);
        req.push({ scene: i, key: 'preview', times: [m ? +m[1] : +(S[0].start + S[0].duration * 0.75).toFixed(3)] });
      }
    }
  });
  return req;
}

const CHROME_ARGS = ['--force-color-profile=srgb', '--disable-checker-imaging', '--font-render-hinting=none', '--hide-scrollbars', '--disable-lcd-text', '--mute-audio', '--allow-file-access-from-files'];

function writeStage(work, extra) {
  const tdir = path.join(HERE, 'templates');
  const u = (f) => pathToFileURL(path.isAbsolute(f) ? f : path.join(tdir, f)).href;
  const tpls = fs.readdirSync(tdir).filter((f) => /^tpl_.*\.js$/.test(f)).sort().concat(extra);
  const html = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="${pathToFileURL(path.join(HERE, 'fonts', 'fonts.css')).href}">
<link rel="stylesheet" href="${u('base.css')}">
</head><body><div id="frame"></div>
<script src="${u('core.js')}"></script>
${tpls.map((f) => `<script src="${u(f)}"></script>`).join('\n')}
<script src="${u('runtime.js')}"></script>
</body></html>`;
  const p = path.join(work, 'stage.html');
  fs.writeFileSync(p, html);
  return pathToFileURL(p).href;
}

async function openPage(browser, stageUrl, prep, scale) {
  const ctx = await browser.newContext({ viewport: { width: prep.size[0], height: prep.size[1] }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.warn('[page]', m.text()); });
  await page.goto(stageUrl);
  let info;
  try { info = await page.evaluate((spec) => window.__setup(spec), prep.runtime); }
  catch (e) { throw new Error(`template setup failed: ${e.message}${errors.length ? '\n' + errors.join('\n') : ''}`); }
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp, info, errors };
}

async function setTime(cdp, t) {
  const r = await cdp.send('Runtime.evaluate', { expression: `window.__frame(${t})`, returnByValue: true });
  if (r.exceptionDetails) throw new Error(`frame ${t.toFixed(3)}s: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
}
async function grab(cdp, quality, clip) {
  const o = { format: 'jpeg', quality, optimizeForSpeed: true };
  if (clip) o.clip = clip;
  return Buffer.from((await cdp.send('Page.captureScreenshot', o)).data, 'base64');
}

function encoder(file, fps, w, h, args) {
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-vf', `scale=${w}:${h}:in_color_matrix=bt601:in_range=full:out_color_matrix=bt709:out_range=limited,format=yuv420p`,
    '-c:v', 'libx264', '-preset', args.preset, '-crf', String(args.crf), '-g', String(fps * 2), '-threads', '2',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', file], { stdio: ['pipe', 'ignore', 'pipe'] });
  let err = '';
  ff.stderr.on('data', (d) => (err += d));
  const done = new Promise((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg encode failed: ' + err.slice(-800))))));
  return { ff, done };
}

/* ---------- optional SFX: sub hits on stickers, soft clicks on cursor clicks ---------- */
function synthSfx(events, total, opt, file) {
  const sr = 48000, n = Math.ceil((total + 2) * sr), buf = new Float32Array(n);
  const o = Object.assign({ hits: true, clicks: true, hit_gain: 0.55, click_gain: 0.22 }, opt === true ? {} : opt);
  let seed = 1234567;
  const noise = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296) * 2 - 1;
  if (o.hits) for (const t0 of events.stickers) {
    let ph = 0, lp = 0;
    const i0 = Math.round(t0 * sr), len = Math.round(1.8 * sr);
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / sr, f = 46 + 70 * Math.exp(-t * 9);
      ph += (2 * Math.PI * f) / sr;
      const env = Math.min(1, t / 0.004) * Math.exp(-t * 2.4);
      lp += 0.02 * (noise() - lp);
      buf[i0 + i] += o.hit_gain * env * (Math.sin(ph) + 0.6 * lp * Math.exp(-t * 30));
    }
  }
  if (o.clicks) for (const t0 of events.clicks) {
    const i0 = Math.round(t0 * sr), len = Math.round(0.05 * sr);
    for (let i = 0; i < len && i0 + i < n; i++) {
      const t = i / sr;
      buf[i0 + i] += o.click_gain * Math.exp(-t * 160) * (0.7 * Math.sin(2 * Math.PI * 2300 * t) + 0.5 * noise());
    }
  }
  const out = Buffer.alloc(44 + n * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + n * 2, 4); out.write('WAVE', 8); out.write('fmt ', 12);
  out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(sr, 24); out.writeUInt32LE(sr * 2, 28);
  out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(Math.tanh(buf[i]) * 32767))), 44 + i * 2);
  fs.writeFileSync(file, out);
}

/* contact sheet from the exact captured frames, composed in the browser (precise time labels) */
async function contactSheet(browser, frames, fps, size, out) {
  const cols = Math.min(6, frames.length), tw = 270, th = Math.round((tw * size[1]) / size[0]);
  const cells = frames.map(({ f, file }) => `<div class="c"><img src="${pathToFileURL(file).href}"><b>${(f / fps).toFixed(2)} с</b></div>`).join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${pathToFileURL(path.join(HERE, 'fonts', 'fonts.css')).href}"><style>
body{margin:0;background:#0E0E0E}.g{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:8px;padding:10px;width:max-content}
.c{position:relative;width:${tw}px;height:${th}px}.c img{display:block;width:100%;height:100%}
.c b{position:absolute;left:6px;top:6px;font:500 19px/1 'JetBrains Mono',monospace;color:#fff;background:rgba(0,0,0,.72);padding:5px 7px;border-radius:5px}
</style></head><body><div class="g">${cells}</div></body></html>`;
  const file = out + '.html';
  fs.writeFileSync(file, html);
  const ctx = await browser.newContext({ viewport: { width: cols * (tw + 8) + 12, height: 400 } });
  const page = await ctx.newPage();
  await page.goto(pathToFileURL(file).href);
  await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((i) => i.decode().catch(() => {}))); });
  await page.screenshot({ path: out, fullPage: true });
  await ctx.close();
  fs.rmSync(file, { force: true });
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const specPath = path.resolve(args.spec);
  const raw = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  const t0 = Date.now();
  const prep = prepare(raw, specPath, args);
  const out = path.resolve(args.out || specPath.replace(/\.json$/i, '') + '.mp4');
  const work = out + '.parts';
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const stageUrl = writeStage(work, prep.extra);
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ args: CHROME_ARGS });
  const W = Math.round(prep.size[0] * args.scale / 2) * 2, H = Math.round(prep.size[1] * args.scale / 2) * 2;
  console.log(`spec: ${prep.runtime.scenes.length} scenes, ${prep.total.toFixed(2)} s, ${prep.words.length} words -> ${prep.chunks.length} caption chunks${prep.audio ? `, audio ${prep.audioDur.toFixed(2)} s` : ''}`);
  try {
    /* 1. stills of the video itself for "self" thumbnails */
    const req = collectSelf(prep.runtime);
    if (req.length && !args.anchors && !args.check) {
      const pg = await openPage(browser, stageUrl, prep, 1);
      for (const r of req) {
        const urls = [];
        for (const tt of r.times) {
          await setTime(pg.cdp, tt);
          const f = path.join(work, `self_${r.scene}_${r.key}_${tt.toFixed(2)}.jpg`);
          fs.writeFileSync(f, await grab(pg.cdp, 88, { x: 0, y: 0, width: prep.size[0], height: prep.size[1], scale: 0.36 }));
          urls.push(pathToFileURL(f).href);
        }
        prep.runtime.scenes[r.scene].params[r.key] = r.key === 'preview' ? urls[0] : urls;
      }
      await pg.ctx.close();
    }

    /* 2. anchors / stills modes */
    if (args.check) {
      const pg = await openPage(browser, stageUrl, prep, 0.25);
      const fps = prep.fps, bad = [];
      let n = 0;
      for (const c of prep.chunks) {
        for (let k = 0; k < c.words.length; k++) {
          const w = c.words[k], f = Math.ceil(w.start * fps - 1e-6);
          if (f / fps >= prep.total) continue;
          await setTime(pg.cdp, f / fps);
          const s1 = await pg.page.evaluate(() => window.__capState());
          const okOn = s1 && s1[k] && s1[k].on && s1.map((x) => x.text).join(' ') === c.words.map((x) => x.text).join(' ');
          let okOff = true;
          if (k > 0 && f - 1 >= Math.ceil(c.start * fps - 1e-6)) { /* one frame earlier: same chunk, word still dim */
            await setTime(pg.cdp, (f - 1) / fps);
            const s0 = await pg.page.evaluate(() => window.__capState());
            okOff = !!s0 && s0[k] && !s0[k].on;
          }
          n++;
          if (!okOn || !okOff) bad.push(`${w.text} @${w.start.toFixed(3)}s (frame ${f}): ${!okOn ? 'not lit on its frame' : 'lit too early'}`);
        }
      }
      await pg.ctx.close();
      console.log(bad.length ? `caption check: ${bad.length}/${n} problems\n  ` + bad.join('\n  ') : `caption check: ${n}/${n} words light up exactly on their frame (${fps} fps)`);
      return;
    }
    if (args.anchors || args.stills.length) {
      const pg = await openPage(browser, stageUrl, prep, args.scale);
      if (args.anchors) pg.info.anchors.forEach((a, i) => console.log(`scene ${i} (${prep.runtime.scenes[i].template}): ${a.join(', ')}`));
      for (const tt of args.stills) {
        await setTime(pg.cdp, tt);
        const f = path.join(path.dirname(out), `${path.basename(out, '.mp4')}_still_${tt.toFixed(2)}.png`);
        await pg.page.screenshot({ path: f, type: 'png' });
        console.log('still ->', f);
      }
      await pg.ctx.close();
      return;
    }

    /* 3. frames -> parallel segments */
    const fps = prep.fps;
    const fA = args.range ? Math.max(0, Math.round(args.range[0] * fps)) : 0;
    const fB = args.range ? Math.min(Math.round(prep.total * fps), Math.round(args.range[1] * fps)) : Math.round(prep.total * fps);
    const N = Math.max(1, Math.min(args.workers, Math.ceil((fB - fA) / 30)));
    const sheetAt = new Map();
    if (args.sheet) for (let k = 0; ; k++) { const f = Math.round(args.sheetEvery * (k + 0.5) * fps) + fA; if (f >= fB) break; sheetAt.set(f, path.join(work, `sheet_${f}.jpg`)); }
    let done = 0, lastLog = 0, events = null, failed = false;
    const tR = Date.now();
    const segs = [];
    const results = await Promise.allSettled(Array.from({ length: N }, async (_, k) => {
      const a = fA + Math.floor(((fB - fA) * k) / N), b = fA + Math.floor(((fB - fA) * (k + 1)) / N);
      const seg = path.join(work, `seg${String(k).padStart(2, '0')}.mp4`);
      segs[k] = seg;
      const pg = await openPage(browser, stageUrl, prep, args.scale);
      if (k === 0) events = await pg.page.evaluate(() => window.__events());
      const enc = encoder(seg, fps, W, H, args);
      try {
      for (let f = a; f < b; f++) {
        if (failed) throw new Error('stopped');
        if (pg.errors.length) throw new Error('page error: ' + pg.errors.join('\n'));
        await setTime(pg.cdp, f / fps);
        const jpg = await grab(pg.cdp, args.quality);
        if (sheetAt.has(f)) fs.writeFileSync(sheetAt.get(f), jpg);
        if (!enc.ff.stdin.write(jpg)) await new Promise((r) => enc.ff.stdin.once('drain', r));
        done++;
        const now = Date.now();
        if (now - lastLog > 3000) {
          lastLog = now;
          const sp = done / ((now - tR) / 1000);
          process.stdout.write(`  ${done}/${fB - fA} frames, ${sp.toFixed(1)} fps, eta ${((fB - fA - done) / sp).toFixed(0)} s\n`);
        }
      }
      enc.ff.stdin.end();
      await enc.done;
      } catch (e) { failed = true; enc.ff.kill('SIGKILL'); throw e; }
      await pg.ctx.close();
    }));
    const bad = results.find((r) => r.status === 'rejected' && r.reason.message !== 'stopped') || results.find((r) => r.status === 'rejected');
    if (bad) throw bad.reason;
    const renderS = (Date.now() - tR) / 1000;

    /* 4. concat + audio */
    const list = path.join(work, 'list.txt');
    fs.writeFileSync(list, segs.map((s) => `file '${s.replace(/'/g, "'\\''")}'`).join('\n'));
    const dur = (fB - fA) / fps;
    const ff = ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list];
    let sfx = null;
    if (prep.sfx && events) { sfx = path.join(work, 'sfx.wav'); synthSfx(events, prep.total, prep.sfx, sfx); }
    const offs = String(fA / fps);
    const inputs = [];
    if (prep.audio) inputs.push(prep.audio);
    if (sfx) inputs.push(sfx);
    inputs.forEach((f) => ff.push('-ss', offs, '-i', f));
    if (inputs.length === 2) ff.push('-filter_complex', '[1:a]aresample=48000,apad[v];[2:a]aresample=48000[s];[v][s]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.89:level=false[a]', '-map', '0:v', '-map', '[a]');
    else if (inputs.length === 1) ff.push('-map', '0:v', '-map', '1:a', '-af', 'aresample=48000,apad');
    ff.push('-c:v', 'copy');
    if (inputs.length) ff.push('-c:a', 'aac', '-b:a', '192k', '-ar', '48000');
    ff.push('-t', dur.toFixed(3), '-movflags', '+faststart', out);
    run('ffmpeg', ff);
    if (args.sheet) await contactSheet(browser, [...sheetAt].map(([f, file]) => ({ f, file })), fps, prep.size, path.resolve(args.sheet));
    console.log(`done: ${out}\n  ${fB - fA} frames in ${renderS.toFixed(1)} s (${((fB - fA) / renderS).toFixed(1)} fps, ${N} workers), total ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  } finally {
    await browser.close();
    if (!args.keep) fs.rmSync(work, { recursive: true, force: true });
  }
}

main().catch((e) => { console.error('error:', e.message); process.exit(1); });
