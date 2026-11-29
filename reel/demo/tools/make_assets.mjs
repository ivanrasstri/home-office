#!/usr/bin/env node
// make_assets.mjs — нейтральные заглушки кадров для демо-рилса (SVG 640×360).
// Никаких настоящих кадров клиента: простые фигуры и градиенты.
//   sb_XX.svg   — «раскадровка»: эскиз на бумаге (9 шотов)
//   rn_XX.svg   — «сгенерированный клип»: тот же кадр в цвете
//   tun_*.svg   — клип «тоннель» по кадрам (с лишним чёрным объектом и исправленный)
//   bag_*.svg   — клип «сумка доставки» по кадрам (крышка улетает и исправленный)
//   wan_*.svg   — переход Wan от первого кадра к последнему
// node make_assets.mjs <out_dir>
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.resolve(process.argv[2] || 'assets');
fs.mkdirSync(OUT, { recursive: true });
const W = 640, H = 360;
const f = (n) => +n.toFixed(1);
const svg = (body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${defs}</defs>${body}</svg>`;
const write = (name, s) => fs.writeFileSync(path.join(OUT, name), s);

/* ---------- palettes ---------- */
const P = { paper: '#ECE6DE', paper2: '#E2DBD1', ink: '#2B2724', ink2: '#5F5852', ink3: '#9C938A', soft: '#CFC7BC' };
const paperBg = () => `<rect width="${W}" height="${H}" fill="${P.paper}"/><rect x="10" y="10" width="${W - 20}" height="${H - 20}" fill="none" stroke="${P.soft}" stroke-width="2"/>`;
const sketchDefs = '';
const stroke = (w = 4, c = P.ink) => `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
const ns = (w, c) => `fill="none" ${stroke(w, c)}`; // unfilled stroke

/* ---------- tunnel (shot 02) ---------- */
function tunnel({ t = 0, style = 'render', blob = null }) {
  const VX = 320, VY = 170;
  const rings = [];
  const travel = t * 1.6;
  for (let i = 0; i < 14; i++) {
    const z = 0.55 + i * 0.62 - (travel % 0.62) - 0.62 * Math.floor(travel / 0.62) * 0; // continuous
    const zz = 0.55 + i * 0.62 - travel;
    if (zz < 0.42) continue;
    const s = 1.05 / zz;
    rings.push({ s, i, zz });
  }
  rings.sort((a, b) => a.s - b.s); // far first
  const arch = (s) => {
    const hw = 340 * s, fy = VY + 200 * s, wy = fy - 150 * s, ry = 175 * s;
    return { hw, fy, wy, ry, d: `M ${f(VX - hw)} ${f(fy)} L ${f(VX - hw)} ${f(wy)} A ${f(hw)} ${f(ry)} 0 0 1 ${f(VX + hw)} ${f(wy)} L ${f(VX + hw)} ${f(fy)}` };
  };
  let body = '', defs = '';
  if (style === 'render') {
    defs = `<radialGradient id="ex" cx="${VX}" cy="${VY - 4}" r="${f(60 + 120 * t)}" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#FFF6E6"/><stop offset=".35" stop-color="#FFD9A0" stop-opacity=".9"/><stop offset="1" stop-color="#FF9A4D" stop-opacity="0"/></radialGradient>
<linearGradient id="road" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1B2230"/><stop offset="1" stop-color="#0B0F16"/></linearGradient>
<linearGradient id="wall" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#16324A"/><stop offset=".5" stop-color="#0E1C2C"/><stop offset="1" stop-color="#16324A"/></linearGradient>`;
    body += `<rect width="${W}" height="${H}" fill="url(#wall)"/>`;
    body += `<polygon points="0,${H} ${W},${H} ${VX + 6},${VY} ${VX - 6},${VY}" fill="url(#road)"/>`;
    body += `<circle cx="${VX}" cy="${VY - 4}" r="${f(60 + 120 * t)}" fill="url(#ex)"/>`;
    for (const r of rings) {
      const a = arch(r.s), k = Math.min(1, r.s * 1.1);
      const shade = Math.round(26 + 40 * Math.min(1, r.s));
      body += `<path d="${a.d}" fill="none" stroke="rgb(${shade},${shade + 34},${shade + 62})" stroke-width="${f(Math.max(1.2, 26 * r.s))}" opacity="${f(0.55 + 0.45 * k)}"/>`;
      // lamps on the ring
      const lamps = [[-0.72, 0], [0.72, 0]];
      for (const [lx] of lamps) {
        const x = VX + lx * a.hw, y = a.wy - 0.55 * a.ry;
        body += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(Math.max(1, 7 * r.s))}" fill="#FFB867" opacity="${f(0.75 * k + 0.2)}"/>`;
      }
      // lane dash
      const y1 = a.fy, y2 = VY + 200 * (r.s * 0.86);
      body += `<line x1="${VX}" y1="${f(y1)}" x2="${VX}" y2="${f(Math.max(VY, y2))}" stroke="#E9C46A" stroke-width="${f(Math.max(1, 9 * r.s))}" opacity=".85"/>`;
    }
  } else {
    body += paperBg();
    body += `<line x1="0" y1="${H}" x2="${VX - 4}" y2="${VY}" ${stroke(3, P.ink2)}/><line x1="${W}" y1="${H}" x2="${VX + 4}" y2="${VY}" ${stroke(3, P.ink2)}/>`;
    body += `<circle cx="${VX}" cy="${VY - 4}" r="${f(16 + 46 * t)}" fill="${P.paper2}" ${stroke(2.5, P.ink3)}/>`;
    for (const r of rings) {
      const a = arch(r.s);
      body += `<path d="${a.d}" ${ns(Math.max(1.2, 6 * r.s), P.ink)} opacity="${f(0.45 + 0.55 * Math.min(1, r.s))}"/>`;
      body += `<line x1="${VX}" y1="${f(a.fy)}" x2="${VX}" y2="${f(VY + 200 * r.s * 0.86)}" ${stroke(Math.max(1, 4 * r.s), P.ink3)}/>`;
    }
  }
  if (blob) { // stray black object
    const { x, y, s } = blob;
    body += `<path d="M ${f(x - 22 * s)} ${f(y + 6 * s)} C ${f(x - 26 * s)} ${f(y - 16 * s)}, ${f(x - 4 * s)} ${f(y - 24 * s)}, ${f(x + 10 * s)} ${f(y - 18 * s)} C ${f(x + 28 * s)} ${f(y - 14 * s)}, ${f(x + 30 * s)} ${f(y + 6 * s)}, ${f(x + 16 * s)} ${f(y + 14 * s)} C ${f(x + 4 * s)} ${f(y + 22 * s)}, ${f(x - 18 * s)} ${f(y + 20 * s)}, ${f(x - 22 * s)} ${f(y + 6 * s)} Z" fill="#050505"/>`;
    body += `<ellipse cx="${f(x)}" cy="${f(y + 18 * s)}" rx="${f(24 * s)}" ry="${f(5 * s)}" fill="#000" opacity=".5"/>`;
  }
  return svg(body, defs);
}

/* ---------- delivery bag (shot 04) ---------- */
function bag({ style = 'render', lid = 0, sway = 0 }) {
  // lid: 0 = closed, 1 = floated high above the bag (glitch)
  const cx = 320 + sway * 6, by = 322;
  const fw = 170, fh = 140, dx = 70, dy = 34; // front width/height, depth offset
  const x0 = cx - fw / 2 - dx / 2, y0 = by - fh;
  const front = `M ${f(x0)} ${f(y0)} h ${fw} v ${fh} h ${-fw} Z`;
  const side = `M ${f(x0 + fw)} ${f(y0)} l ${dx} ${-dy} v ${fh} l ${-dx} ${dy} Z`;
  const lift = lid * 72, rot = lid * -11;
  const lcx = x0 + fw / 2 + dx / 2, lcy = y0 - dy / 2 - lift;
  const top = `M ${f(x0)} ${f(y0 - lift)} h ${fw} l ${dx} ${-dy} h ${-fw} Z`;
  const lidEdge = `M ${f(x0)} ${f(y0 - lift)} h ${fw} l ${dx} ${-dy} v 12 l ${-dx} ${dy} h ${-fw} Z`;
  let body = '', defs = '';
  if (style === 'render') {
    defs = `<radialGradient id="spot" cx="320" cy="150" r="330" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5A4034"/><stop offset=".6" stop-color="#2A1D17"/><stop offset="1" stop-color="#140D0A"/></radialGradient>
<linearGradient id="fr" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3F7A6A"/><stop offset="1" stop-color="#244A40"/></linearGradient>
<linearGradient id="sd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2C5A4E"/><stop offset="1" stop-color="#173229"/></linearGradient>`;
    body += `<rect width="${W}" height="${H}" fill="url(#spot)"/>`;
    body += `<ellipse cx="${f(cx + 20)}" cy="${by + 8}" rx="150" ry="16" fill="#000" opacity=".45"/>`;
    body += `<path d="${side}" fill="url(#sd)"/><path d="${front}" fill="url(#fr)"/>`;
    body += `<rect x="${f(x0)}" y="${f(y0 + 52)}" width="${fw}" height="16" fill="#F26425" opacity=".9"/>`;
    body += `<path d="M ${f(x0 + fw)} ${f(y0 + 52)} l ${dx} ${-dy} v 16 l ${-dx} ${dy} Z" fill="#B44A1B"/>`;
    if (lid > 0.02) body += `<ellipse cx="${f(lcx)}" cy="${f(y0 - dy / 2 + 6)}" rx="${f(110 - 30 * lid)}" ry="${f(14 - 6 * lid)}" fill="#000" opacity="${f(0.25 + 0.2 * (1 - lid))}"/>`;
    body += `<g transform="rotate(${f(rot)} ${f(lcx)} ${f(lcy)})"><path d="${lidEdge}" fill="#1E3C34"/><path d="${top}" fill="#4F9180"/>`;
    body += `<path d="M ${f(x0 + 46)} ${f(y0 - lift - 14)} q ${f(fw / 2 - 10)} -38 ${f(fw - 50)} -20" fill="none" stroke="#152B25" stroke-width="7" stroke-linecap="round"/></g>`;
  } else {
    body += paperBg();
    body += `<line x1="60" y1="${by + 10}" x2="${W - 60}" y2="${by + 10}" ${stroke(2, P.ink3)}/>`;
    body += `<path d="${side}" fill="${P.paper2}" ${stroke(3.5)}/><path d="${front}" fill="${P.paper}" ${stroke(3.5)}/>`;
    body += `<line x1="${f(x0)}" y1="${f(y0 + 60)}" x2="${f(x0 + fw)}" y2="${f(y0 + 60)}" ${stroke(2.5, P.ink2)}/>`;
    body += `<g transform="rotate(${f(rot)} ${f(lcx)} ${f(lcy)})"><path d="${top}" fill="${P.paper2}" ${stroke(3.5)}/>`;
    body += `<path d="M ${f(x0 + 46)} ${f(y0 - lift - 14)} q ${f(fw / 2 - 10)} -38 ${f(fw - 50)} -20" ${ns(4)}/></g>`;
  }
  return svg(body, defs);
}

/* ---------- other shots: simple compositions ---------- */
function city(style) { // 01 wide shot
  const bld = [[40, 170, 70], [118, 120, 56], [182, 190, 80], [270, 140, 64], [342, 205, 92], [442, 130, 58], [508, 175, 84], [590, 150, 50]];
  let body = '', defs = '';
  if (style === 'render') {
    defs = `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0E1A3A"/><stop offset=".7" stop-color="#2B2A5A"/><stop offset="1" stop-color="#5A3A55"/></linearGradient>`;
    body += `<rect width="${W}" height="${H}" fill="url(#sky)"/><circle cx="520" cy="70" r="26" fill="#F2EEE6"/><circle cx="520" cy="70" r="60" fill="#F2EEE6" opacity=".08"/>`;
    for (const [x, h, w] of bld) {
      body += `<rect x="${x}" y="${H - 40 - h}" width="${w}" height="${h + 40}" fill="#0B1022"/>`;
      for (let yy = H - 30 - h; yy < H - 50; yy += 22) for (let xx = x + 10; xx < x + w - 12; xx += 18) if ((xx * 7 + yy * 3) % 5 < 2) body += `<rect x="${xx}" y="${yy}" width="8" height="10" fill="#FFC56B" opacity=".85"/>`;
    }
    body += `<rect y="${H - 34}" width="${W}" height="34" fill="#07090F"/><rect y="${H - 20}" width="${W}" height="4" fill="#F26425" opacity=".55"/>`;
  } else {
    body += paperBg();
    body += `<circle cx="520" cy="72" r="24" ${ns(3)}/>`;
    for (const [x, h, w] of bld) body += `<rect x="${x}" y="${H - 40 - h}" width="${w}" height="${h + 30}" fill="${P.paper2}" ${stroke(3)}/>`;
    body += `<line x1="20" y1="${H - 34}" x2="${W - 20}" y2="${H - 34}" ${stroke(3)}/>`;
  }
  return svg(body, defs);
}
function ride(style) { // 03 a rider passing through
  let body = '', defs = '';
  const gx = 250;
  const rider = (fill, line) => `
    <circle cx="${gx}" cy="282" r="30" fill="${fill}" ${line}/><circle cx="${gx + 160}" cy="282" r="30" fill="${fill}" ${line}/>
    <path d="M ${gx} 282 L ${gx + 60} 232 L ${gx + 130} 232 L ${gx + 160} 282" fill="none" ${line}/>
    <rect x="${gx + 40}" y="150" width="76" height="70" rx="8" fill="${fill}" ${line}/>
    <circle cx="${gx + 132}" cy="132" r="20" fill="${fill}" ${line}/>
    <path d="M ${gx + 120} 156 L ${gx + 100} 230 M ${gx + 126} 160 L ${gx + 160} 210" fill="none" ${line}/>`;
  if (style === 'render') {
    defs = `<linearGradient id="bg3" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#10273A"/><stop offset="1" stop-color="#1F4660"/></linearGradient>`;
    body += `<rect width="${W}" height="${H}" fill="url(#bg3)"/>`;
    for (let i = 0; i < 9; i++) body += `<rect x="${-40 + i * 80}" y="${60 + (i % 3) * 30}" width="${50 + (i % 2) * 40}" height="4" rx="2" fill="#FFC56B" opacity="${0.25 + (i % 3) * 0.2}"/>`;
    body += `<rect y="300" width="${W}" height="60" fill="#0A1520"/>`;
    body += rider('#0A0E14', 'stroke="#0A0E14" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"');
    body += `<rect x="${gx + 46}" y="156" width="64" height="58" rx="6" fill="#3F7A6A"/><rect x="${gx + 46}" y="178" width="64" height="9" fill="#F26425"/>`;
  } else {
    body += paperBg();
    for (let i = 0; i < 5; i++) body += `<line x1="${40 + i * 30}" y1="${170 + i * 22}" x2="${150 + i * 30}" y2="${170 + i * 22}" ${stroke(2.5, P.ink3)}/>`;
    body += `<line x1="20" y1="314" x2="${W - 20}" y2="314" ${stroke(3)}/>`;
    body += rider(P.paper2, stroke(3.5));
  }
  return svg(body, defs);
}
function door(style) { // 05 transition at a door
  let body = '', defs = '';
  if (style === 'render') {
    defs = `<linearGradient id="dl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#FFD9A0"/><stop offset="1" stop-color="#FF9A4D"/></linearGradient>`;
    body += `<rect width="${W}" height="${H}" fill="#1B1420"/><rect x="250" y="40" width="150" height="290" fill="url(#dl)"/>`;
    body += `<polygon points="250,330 400,330 520,${H} 150,${H}" fill="#FFB867" opacity=".25"/>`;
    body += `<polygon points="400,40 470,70 470,316 400,330" fill="#3A2A33"/>`;
    body += `<circle cx="300" cy="150" r="22" fill="#140E14"/><path d="M 270 330 L 274 200 Q 300 176 326 200 L 330 330 Z" fill="#140E14"/>`;
  } else {
    body += paperBg();
    body += `<rect x="250" y="40" width="150" height="290" fill="${P.paper2}" ${stroke(3.5)}/><polygon points="400,40 470,70 470,316 400,330" fill="${P.paper}" ${stroke(3.5)}/>`;
    body += `<circle cx="300" cy="150" r="22" ${ns(3.5)}/><path d="M 270 330 L 274 200 Q 300 176 326 200 L 330 330" ${ns(3.5)}/>`;
  }
  return svg(body, defs);
}
function screen(style) { // 06 UI shot (no generation)
  let body = paperBg();
  body += `<rect x="250" y="34" width="140" height="292" rx="22" fill="${P.paper2}" ${stroke(3.5)}/>`;
  body += `<rect x="268" y="74" width="104" height="60" rx="8" fill="${P.paper}" ${stroke(2.5, P.ink2)}/>`;
  for (let i = 0; i < 4; i++) body += `<rect x="268" y="${154 + i * 30}" width="${104 - (i % 2) * 30}" height="12" rx="6" fill="${P.ink3}"/>`;
  body += `<rect x="268" y="282" width="104" height="24" rx="12" fill="${P.ink2}"/>`;
  return svg(body);
}
function orbit(style) { // 07 orbit around the object
  let body = '', defs = '';
  if (style === 'render') {
    defs = `<radialGradient id="o7" cx="320" cy="170" r="300" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#3B2E5A"/><stop offset="1" stop-color="#120E1E"/></radialGradient>`;
    body += `<rect width="${W}" height="${H}" fill="url(#o7)"/>`;
    body += `<ellipse cx="320" cy="250" rx="200" ry="44" fill="none" stroke="#F26425" stroke-width="4" stroke-dasharray="14 12" opacity=".8"/>`;
    body += `<ellipse cx="320" cy="262" rx="110" ry="18" fill="#000" opacity=".4"/>`;
    body += `<rect x="262" y="132" width="116" height="122" rx="10" fill="#3F7A6A"/><rect x="262" y="176" width="116" height="14" fill="#F26425"/>`;
    body += `<path d="M 512 238 l 18 10 l -20 8" fill="none" stroke="#F26425" stroke-width="4" stroke-linecap="round"/>`;
  } else {
    body += paperBg();
    body += `<ellipse cx="320" cy="250" rx="200" ry="44" ${ns(3, P.ink2)} stroke-dasharray="14 12"/>`;
    body += `<rect x="262" y="132" width="116" height="122" rx="10" fill="${P.paper2}" ${stroke(3.5)}/>`;
    body += `<path d="M 512 238 l 18 10 l -20 8" ${ns(3.5)}/>`;
  }
  return svg(body, defs);
}
function detail(style) { // 08 close detail (no generation)
  let body = paperBg();
  body += `<ellipse cx="320" cy="200" rx="210" ry="96" fill="${P.paper2}" ${stroke(3.5)}/>`;
  body += `<circle cx="250" cy="196" r="44" ${ns(3.5)}/><circle cx="360" cy="214" r="34" ${ns(3.5)}/><circle cx="420" cy="170" r="22" ${ns(3)}/>`;
  return svg(body);
}
function packshot(style) { // 09 end card placeholder (no generation, no brand)
  let body = paperBg();
  body += `<rect x="270" y="80" width="100" height="100" rx="26" fill="${P.ink}"/><circle cx="320" cy="130" r="22" fill="${P.paper}"/>`;
  body += `<rect x="210" y="206" width="220" height="16" rx="8" fill="${P.ink2}"/><rect x="250" y="234" width="140" height="12" rx="6" fill="${P.ink3}"/>`;
  body += `<rect x="262" y="270" width="116" height="34" rx="17" fill="none" stroke="${P.ink}" stroke-width="3"/>`;
  return svg(body);
}

/* ---------- write ---------- */
const shots = [
  (s) => city(s), (s) => tunnel({ t: 0.35, style: s }), (s) => ride(s), (s) => bag({ style: s }), (s) => door(s),
  (s) => screen(s), (s) => orbit(s), (s) => detail(s), (s) => packshot(s),
];
const AI = [true, true, true, true, true, false, true, false, false];
shots.forEach((fn, k) => {
  const n = String(k + 1).padStart(2, '0');
  write(`sb_${n}.svg`, fn('sketch'));
  write(`rn_${n}.svg`, AI[k] ? fn('render') : fn('sketch'));
});

/* tunnel clip frames: a stray black object appears in frames 3–5 */
const manifest = { tunnel: { frames: 6, blob: {} }, bag: { frames: 6, lid: {} } };
for (let k = 0; k < 6; k++) {
  const t = k / 5;
  const bad = k >= 2 && k <= 4 ? { x: 446 - 6 * (k - 2), y: 232 + 8 * (k - 2), s: 1 + 0.25 * (k - 2) } : null;
  write(`tun_${k + 1}.svg`, tunnel({ t, style: 'render', blob: bad }));
  write(`tunfix_${k + 1}.svg`, tunnel({ t, style: 'render' }));
  if (bad) manifest.tunnel.blob[k] = { x: bad.x / W, y: bad.y / H, r: (34 * bad.s) / W };
}
/* bag clip frames: the lid floats off from frame 3 */
for (let k = 0; k < 6; k++) {
  const lid = k < 2 ? 0 : Math.min(1, (k - 1) * 0.27);
  write(`bag_${k + 1}.svg`, bag({ style: 'render', lid, sway: Math.sin(k * 1.3) }));
  write(`bagfix_${k + 1}.svg`, bag({ style: 'render', lid: 0, sway: Math.sin(k * 1.3) }));
  if (lid > 0) manifest.bag.lid[k] = { x: (320 + Math.sin(k * 1.3) * 6) / W, y: (322 - 140 - 17 - lid * 72) / H, r: 120 / W };
}
/* Wan: first storyboard frame -> last storyboard frame, frames in between */
write('wan_first.svg', tunnel({ t: 0, style: 'sketch' }));
write('wan_last.svg', tunnel({ t: 1, style: 'sketch' }));
for (let k = 0; k < 6; k++) write(`wan_${k + 1}.svg`, tunnel({ t: k / 5, style: 'render' }));
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 1));
console.log('assets ->', OUT, fs.readdirSync(OUT).length, 'files');
