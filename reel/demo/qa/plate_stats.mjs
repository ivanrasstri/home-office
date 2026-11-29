import { loadWords, buildChunks } from '../../render/lib/spec.mjs';
import fs from 'node:fs';
const spec = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const capIn = Object.assign({}, spec.captions || {}, process.argv[3] ? JSON.parse(process.argv[3]) : {});
const co = Object.assign({ max_words: 2, max_chars: 14, lead: 0, hold: 0.6, gap_break: 0.45, highlight: [] }, capIn);
const ch = buildChunks(loadWords(capIn.words_file), co);
const d = ch.map((c) => c.end - c.start), w = ch.map((c) => c.words.length);
const hl = ch.filter((c) => c.words.some((x) => x.hl)).length;
console.log(`${ch.length} plates, avg ${(w.reduce((a, b) => a + b) / w.length).toFixed(2)} words, avg ${(d.reduce((a, b) => a + b) / d.length).toFixed(2)} s on screen, min ${Math.min(...d).toFixed(2)} s, highlighted plates ${hl}, 3-word ${w.filter((x) => x === 3).length}`);
