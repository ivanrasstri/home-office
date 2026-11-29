// spec.mjs — turns scenes.json + words file into the runtime spec the page renders.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const normWord = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
const stripPunct = (s) => String(s).trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%+]+$/gu, '');

/* Accepts: [{word|text, start|t0, end|t1}], {words:[...]}, {segments:[{words:[...]}]} (faster-whisper / whisperx). */
export function loadWords(file) {
  const j = JSON.parse(fs.readFileSync(file, 'utf8'));
  const out = [];
  const take = (w) => {
    const text = String(w.word ?? w.text ?? w.w ?? '').trim();
    const start = Number(w.start ?? w.t0 ?? w.s);
    let end = Number(w.end ?? w.t1 ?? w.e);
    if (!text || !Number.isFinite(start)) return;
    if (!Number.isFinite(end) || end < start) end = start + 0.2;
    const o = { text, start, end };
    if (w.hl != null) o.hl = !!w.hl;
    if (w.break) o.brk = true;
    out.push(o);
  };
  const walk = (x) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === 'object') {
      if (Array.isArray(x.words)) walk(x.words);
      else if (Array.isArray(x.segments)) walk(x.segments);
      else if ('start' in x || 't0' in x || 's' in x) take(x);
    }
  };
  walk(j);
  out.sort((a, b) => a.start - b.start);
  return out;
}

/* Opt-in "smart" plates (captions.chunker = "smart"): sentence ends, pauses > gap_break and `break` flags
   are hard breaks; inside a sentence the split is chosen by a small cost model instead of greedily:
   a plate may take one word / 3 chars more than max_words / max_chars at a price, breaking after a comma
   or dash is preferred, a plate should not end on a preposition or conjunction («В», «НА», «И»), should not
   flash for less than ~0.4 s, and phrases listed in captions.keep («Hugging Face») are never split. */
const SENT_END = /[.!?…]["»”)]?$/;
const SOFT_END = /[;:,—–]["»”)]?$/;
const FUNC_WORDS = new Set(['в', 'во', 'на', 'к', 'ко', 'от', 'и', 'а', 'но', 'или', 'с', 'со', 'о', 'об', 'у', 'по', 'за', 'из', 'над', 'под', 'для', 'до', 'без', 'при', 'про', 'не', 'ни', 'же', 'ли', 'бы', 'что', 'как']);
function smartGroups(W, o) {
  const nobrk = new Array(W.length).fill(false);
  for (const ph of o.keep || []) {
    const toks = String(ph).trim().split(/\s+/).map(normWord).filter(Boolean);
    for (let i = 0; i + toks.length <= W.length; i++) {
      if (toks.every((tok, k) => normWord(W[i + k].text) === tok)) for (let k = 0; k < toks.length - 1; k++) nobrk[i + k] = true;
    }
  }
  const maxW = o.max_words + 1, maxC = o.max_chars + 3;
  const cost = (j, i, segEnd) => {
    const n = i - j, chars = W.slice(j, i).reduce((s, w) => s + w.disp.length, 0) + n - 1;
    if (n > 1 && (n > maxW || chars > maxC)) return Infinity;
    let c = 1;
    if (n > o.max_words) c += 1.3 * (n - o.max_words);
    if (chars > o.max_chars) c += 0.35 * (chars - o.max_chars);
    for (let k = j; k < i - 1; k++) if (SOFT_END.test(W[k].text.trim())) c += 3;
    if (i < segEnd) {
      if (FUNC_WORDS.has(normWord(W[i - 1].text))) c += 2;
      if (nobrk[i - 1]) c += 100;
    }
    const next = i < W.length ? W[i].start : W[i - 1].end + o.hold;
    const dur = next - W[j].start;
    if (dur < 0.3) c += 3; else if (dur < 0.42) c += 1;
    if (n === 1 && W[j].disp.length <= 2) c += 1.5;
    return c;
  };
  const groups = [];
  let s = 0;
  for (let e = 1; e <= W.length; e++) {
    const last = W[e - 1];
    const hard = e === W.length || SENT_END.test(last.text.trim()) || last.brk || W[e].start - last.end > o.gap_break;
    if (!hard) continue;
    const best = [0], back = [s];
    for (let i = s + 1; i <= e; i++) {
      best[i - s] = Infinity;
      for (let j = Math.max(s, i - maxW); j < i; j++) {
        const v = best[j - s] + cost(j, i, e);
        if (v < best[i - s]) { best[i - s] = v; back[i - s] = j; }
      }
    }
    const cuts = [];
    for (let i = e; i > s; i = back[i - s]) cuts.unshift([back[i - s], i]);
    for (const [a, b] of cuts) groups.push(W.slice(a, b));
    s = e;
  }
  return groups;
}

/* Caption chunks: greedy, max_words / max_chars, break after punctuation or a pause. */
export function buildChunks(words, o) {
  const W = words.map((w) => ({ ...w, disp: stripPunct(w.text), hl: !!w.hl })).filter((w) => w.disp);
  const pats = (o.highlight || []).map((s) => String(s).trim().split(/\s+/).map((tok) => ({ pre: tok.endsWith('*'), v: normWord(tok.replace(/\*$/, '')) })));
  for (const pat of pats) {
    if (!pat.length || !pat[0].v) continue;
    for (let i = 0; i + pat.length <= W.length; i++) {
      const ok = pat.every((tok, k) => { const nw = normWord(W[i + k].text); return tok.pre ? nw.startsWith(tok.v) : nw === tok.v; });
      if (ok) for (let k = 0; k < pat.length; k++) W[i + k].hl = true;
    }
  }
  const groups = o.chunker === 'smart' ? smartGroups(W, o) : [];
  let cur = [];
  if (o.chunker !== 'smart') for (const w of W) {
    if (cur.length) {
      const prev = cur[cur.length - 1];
      const len = cur.reduce((s, x) => s + x.disp.length + 1, 0) + w.disp.length;
      if (cur.length >= o.max_words || len > o.max_chars || /[.!?…;:,—–]["»”)]?$/.test(prev.text.trim()) || w.start - prev.end > o.gap_break || prev.brk) {
        groups.push(cur); cur = [];
      }
    }
    cur.push(w);
  }
  if (cur.length) groups.push(cur);
  /* a plate may appear `lead` s early, but never before the previous plate's last word has been lit for ~2 frames */
  const startOf = (k) => {
    const g = groups[k], prevLast = k > 0 ? groups[k - 1][groups[k - 1].length - 1].start : -Infinity;
    return Math.min(g[0].start, Math.max(0, g[0].start - o.lead, prevLast + 0.07));
  };
  return groups.map((g, k) => {
    const start = startOf(k);
    const next = k + 1 < groups.length ? startOf(k + 1) : Infinity;
    const end = Math.max(start + 0.05, Math.min(next, g[g.length - 1].end + o.hold));
    return { i: k, start: +start.toFixed(4), end: +end.toFixed(4), words: g.map((w) => ({ text: w.disp, start: w.start, end: w.end, hl: w.hl })) };
  });
}

/* "@слово", "@слово#2" (2nd occurrence in the whole text), "@слово.end", "@слово+0.2" -> global seconds */
const REF = /^@([^#+\-\s.]+)(?:#(\d+))?(?:\.(start|end))?([+-]\d*\.?\d+)?$/;
export function makeResolver(words) {
  const norm = words.map((w) => normWord(w.text));
  return (ref, after = -Infinity) => {
    const m = REF.exec(String(ref).trim());
    if (!m) throw new Error(`bad time reference "${ref}" (use "@слово", "@слово#2", "@слово.end", "@слово+0.2")`);
    const key = normWord(m[1]);
    let idx = -1;
    if (m[2]) { let c = 0; for (let i = 0; i < norm.length; i++) if (norm[i] === key && ++c === +m[2]) { idx = i; break; } }
    else { idx = norm.findIndex((x, i) => x === key && words[i].start >= after - 0.35); if (idx < 0) idx = norm.indexOf(key); }
    if (idx < 0) throw new Error(`time reference "${ref}": word not found in the words file`);
    return words[idx][m[3] || 'start'] + (m[4] ? +m[4] : 0);
  };
}
export const isRef = (v) => typeof v === 'string' && v.trim().startsWith('@') && REF.test(v.trim());
const TIME_KEY = /^(at|t|time|times|start|end|out|until)$|_(at|start|end|time|times)$/;

/* Deep-copy params; time-like keys holding "@word" refs become scene-local seconds. */
export function resolveTimes(obj, resolve, sceneStart, key = '') {
  if (Array.isArray(obj)) return obj.map((v) => (TIME_KEY.test(key) && isRef(v) ? +(resolve(v, sceneStart) - sceneStart).toFixed(4) : resolveTimes(v, resolve, sceneStart, key)));
  if (obj && typeof obj === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(obj)) o[k] = TIME_KEY.test(k) && isRef(v) ? +(resolve(v, sceneStart) - sceneStart).toFixed(4) : resolveTimes(v, resolve, sceneStart, k);
    return o;
  }
  return obj;
}

/* Strings that look like image paths become file:// URLs (relative to the spec). Missing files -> null + warning. */
const IMG = /\.(png|jpe?g|webp|gif|svg|avif)$/i;
export function resolveAssets(obj, baseDir, warn) {
  if (Array.isArray(obj)) return obj.map((v) => resolveAssets(v, baseDir, warn));
  if (obj && typeof obj === 'object') { const o = {}; for (const [k, v] of Object.entries(obj)) o[k] = resolveAssets(v, baseDir, warn); return o; }
  if (typeof obj === 'string' && IMG.test(obj) && !/^(data:|https?:|file:)/.test(obj)) {
    const abs = path.resolve(baseDir, obj);
    if (fs.existsSync(abs)) return pathToFileURL(abs).href;
    warn(`image not found: ${obj}`);
    return null;
  }
  return obj;
}
