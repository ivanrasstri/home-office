// print caption plates exactly as the renderer builds them; optional JSON overrides for captions as argv[3]
import { loadWords, buildChunks } from '../../render/lib/spec.mjs';
import fs from 'node:fs';
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const capIn = Object.assign({}, spec.captions || {}, process.argv[3] ? JSON.parse(process.argv[3]) : {});
const co = Object.assign({ max_words: 2, max_chars: 14, lead: 0, hold: 0.6, gap_break: 0.45, highlight: [] }, capIn);
const words = loadWords(capIn.words_file);
const ch = buildChunks(words, co);
const FUNC = new Set(['в','во','на','к','ко','от','и','а','но','или','с','со','о','об','у','по','за','из','над','под','для','до','без','при','про','не','ни','же','ли','бы','что','как']);
let dangling = 0, flash = 0, three = 0;
ch.forEach((c, k) => {
  const txt = c.words.map((w) => (w.hl ? '*' + w.text.toUpperCase() + '*' : w.text.toUpperCase())).join(' ');
  const dur = c.end - c.start, last = c.words[c.words.length - 1].text.toLowerCase();
  const nxt = ch[k + 1];
  const dang = nxt && FUNC.has(last) && !/[.!?…]$/.test(last);
  if (dang) dangling++; if (dur < 0.35) flash++; if (c.words.length > 2) three++;
  const chars = c.words.reduce((s, w) => s + w.text.length, 0) + c.words.length - 1;
  process.stdout.write(`${String(k).padStart(2)} ${c.start.toFixed(2).padStart(6)}-${c.end.toFixed(2).padStart(6)} (${dur.toFixed(2)}) ${String(chars).padStart(2)}ch ${txt}${dang ? '   <- dangling' : ''}${dur < 0.35 ? '   <- flash' : ''}\n`);
});
console.log(`plates: ${ch.length}, words: ${ch.reduce((s, c) => s + c.words.length, 0)}, min dur ${Math.min(...ch.map((c) => c.end - c.start)).toFixed(2)} s, dangling ${dangling}, flash(<0.35s) ${flash}, 3-word ${three}`);
