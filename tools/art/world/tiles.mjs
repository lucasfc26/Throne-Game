// Terreno 16x16: biomas, franjas, margens, agua, rios, estradas, ponte e neblina de pergaminho.
import { save, saveManifest } from '../lib.mjs';
import { Canvas, R, RAMP, rng, h2, vnoise, fbm, tone, clamp, lerp, smooth, mix, seedOf } from './kit.mjs';
const T = 16;
export const BIOME = ['water', 'plains', 'forest', 'mountains', 'swamp', 'desert', 'snow'];
/** rampas de chao: tons proximos entre si para a malha nao aparecer */
export const GROUND = {
  plains: ['#46693E', '#527845', '#5F874A', '#6F9850', '#8DB05F'],
  forest: ['#253F30', '#2F4D37', '#39593B', '#456842', '#5C7F4A'],
  mountains: ['#4B4A50', '#5C5A5C', '#6C6967', '#7E7A74', '#9A958A'],
  swamp: ['#30352F', '#3E4436', '#4C523C', '#5D6345', '#7E8050'],
  desert: ['#B08E5A', '#C6A468', '#D4B577', '#E0C688', '#EFDCA8'],
  snow: ['#AFC0D4', '#C4D2E0', '#D7E2EA', '#E7EFF3', '#FAFDFC'],
  water: ['#25476A', '#2C5377', '#345F85', '#417295', '#6FA3B8'],
  deep: ['#20405F', '#25486B', '#2B5276', '#345F85', '#4B7C9A'],
};
const wrap = (v) => ((v % T) + T) % T;
/** ruido que na borda e igual em todas as variacoes e no centro e proprio de cada uma */
const blendN = (x, y, v, s, cell) => { const d = Math.min(x, y, T - 1 - x, T - 1 - y), t = smooth((d - 0.5) / 4), p = T / cell; return lerp(0.5 + (vnoise(x / cell, y / cell, s, p) - 0.5) * 0.25, vnoise(x / cell, y / cell, s + 91 * (v + 1), p), t); };
/** cor do chao, sem detalhes (tambem usada nas franjas) */
export function groundTone(b, x, y, v, s = seedOf(b)) {
  const n = blendN(x, y, v, s, 4) * 0.65 + blendN(x, y, v, s + 7, 2) * 0.35, g = h2(x + v * 31, y, s + 2); let t = 2;
  if (b === 'desert') { const e = smooth((Math.min(x, y, 15 - x, 15 - y) - 1) / 4), k = blendN(x, y, v, s + 5, 8), w = Math.sin((y * 1.15 + Math.sin(x * 0.55 + v * 1.7) * 1.3 + n * 3 + v * 2) * Math.PI / 2.6); t = 2 + (n - 0.5) * 1.3 + (k > 0.5 ? e * (w > 0.5 ? 0.7 : w < -0.7 ? -0.6 : 0) : 0); if (g > 0.975) t -= 0.8; return t; }
  if (b === 'snow') { t = 2.6 + (n - 0.5) * 1.7; if (g > 0.985) t += 1; return Math.max(1.6, t); }
  if (b === 'mountains') { t = 2 + (n - 0.5) * 2.4; if (g > 0.95) t += 0.8; if (g < 0.04) t -= 0.8; return t; }
  if (b === 'swamp') { t = 2 + (n - 0.5) * 2.6; if (g > 0.95) t += 0.7; return t; }
  t = 2 + (n - 0.5) * (b === 'forest' ? 2.2 : 1.9); if (g > 0.955) t += 0.8; if (g < 0.03) t -= 0.7; return t;
}
const put = (c, rows, map, x, y) => c.sprite(x, y, rows, map);
/** detalhes internos (nunca tocam a borda, para nao serem cortados) */
function details(c, b, v, r) {
  const g = GROUND[b], M = { 0: g[0], 1: g[1], 2: g[2], 3: g[3], 4: g[4] }, at = (w, h) => [r.int(1, T - 1 - w), r.int(1, T - 1 - h)];
  const tuft = [['.4.4', '3.33', '1331'], ['4..', '.34', '.31'], ['.4.', '3.3', '131']];
  if (b === 'plains') { for (let i = 0; i < [2, 1, 3, 1, 2, 2, 1, 0][v]; i++) put(c, r.pick(tuft), M, ...at(4, 3)); if (v === 2 || v === 5) for (let i = 0; i < 3; i++) { const [x, y] = at(2, 2), col = v === 2 ? ['#F0E8D4', '#E3B24A'] : ['#E3B24A', '#C08530']; c.set(x, y, col[0]); c.set(x + 1, y, col[1]); c.set(x, y + 1, g[1]); } if (v === 6) { const [x, y] = at(3, 2); put(c, ['.43', '321'], { 4: R.stone[4], 3: R.stone[3], 2: R.stone[2], 1: g[0] }, x, y); } }
  if (b === 'forest') { for (let i = 0; i < [1, 2, 1, 2, 1, 2, 0, 1][v]; i++) put(c, r.pick([['.4.4.', '43.34', '.131.'], ['4.4', '.3.', '.1.'], ['.4.', '434', '.1.']]), M, ...at(5, 3)); for (let i = 0; i < 2 + (v & 1) * 2; i++) { const [x, y] = at(2, 1); c.set(x, y, r.pick(['#6B4A2C', '#7F5A30', '#94703A'])); if (r.chance(0.5)) c.set(x + 1, y, '#54402C'); } if (v === 3) { const [x, y] = at(4, 3); put(c, ['.rr.', 'rwrr', '.cc.'], { r: '#A8433A', w: '#F0E8D4', c: '#CFC5B4' }, x, y); } }
  if (b === 'mountains') { const S = [['.44.', '4332', '3221', '.00.'], ['.43', '321', '000'], ['43', '21'], ['.443.', '43322', '32211', '.000.']]; const P = { 4: '#B3AEA2', 3: '#928D86', 2: '#75726F', 1: '#585660', 0: g[0] }; for (let i = 0; i < [1, 0, 1, 2, 0, 1, 0, 0][v]; i++) put(c, r.pick(S), P, ...at(5, 4)); if (v === 1 || v === 4 || v === 7) { let [x, y] = [r.int(3, 6), r.int(3, 5)]; for (let i = 0; i < 6; i++) { c.set(x, y, g[0]); c.set(x, y + 1, g[3]); x += 1; y += r.int(0, 1); } } if (v === 5) put(c, tuft[0], { 1: '#4C5A40', 3: '#66774C', 4: '#8A9658' }, ...at(4, 3)); }
  if (b === 'swamp') { if (v % 2 === 1) { const w = r.int(5, 8), x = r.int(3, 12 - w), y = r.int(4, 9); c.ellipse(x + w / 2, y + 1.5, w / 2, 2, (nx, ny) => (ny < -0.45 ? '#1F2E2E' : ny > 0.6 ? '#41574E' : '#2C443F')); c.set(x + 2, y + 1, '#6F9080'); c.set(x + 3, y + 1, '#567569'); } for (let i = 0; i < [2, 1, 2, 0, 1, 1, 3, 0][v]; i++) put(c, r.pick([['4.3', '4.3', '313'], ['.4.', '3.4', '131']]), M, ...at(3, 3)); if (v === 4) { const [x, y] = at(3, 2); put(c, ['.a.', 'aba'], { a: '#8C925C', b: '#B8A868' }, x, y); } }
  if (b === 'desert') { if (v === 1 || v === 6) { const [x, y] = at(4, 3); put(c, ['.43.', '4321', '.00.'], { 4: '#E9D5A6', 3: '#C09A6A', 2: '#9C7650', 1: '#7A583E', 0: g[0] }, x, y); } if (v === 3) put(c, ['4.4.', '.3.4', '.33.', '.1..'], { 4: '#A7A05A', 3: '#7F7A42', 1: g[0] }, ...at(4, 4)); if (v === 5) { const [x, y] = at(4, 2); put(c, ['ww.w', '.ww.'], { w: '#F5F0DC' }, x, y); } }
  if (b === 'snow') { if (v === 1 || v === 4) { const [x, y] = at(5, 2); put(c, ['.444.', '43332', '.111.'], { 4: '#FFFFFF', 3: g[3], 2: g[1], 1: g[0] }, x, y); } if (v === 3) put(c, ['.4.', '3.4', '131'], { 4: '#8C9A78', 3: '#6B7C66', 1: g[0] }, ...at(3, 3)); if (v === 6) { const [x, y] = at(3, 3); put(c, ['.44', '432', '.00'], { 4: '#FFFFFF', 3: '#8A93A4', 2: '#626C80', 0: g[0] }, x, y); } if (v === 2 || v === 7) for (let i = 0; i < 2; i++) { const [x, y] = at(1, 1); c.set(x, y, '#FFFFFF'); } }
}
/** agua: campo periodico em S com ondas que se deslocam em 4 quadros */
export function waterTone(x, y, f, S = T, deep = false) {
  const a = (f / 4) * Math.PI * 2, k = Math.PI * 2 / S; const wx = x + Math.sin(y * k * 2 + a) * 1.3, wy = y + Math.sin(x * k + a) * 0.9;
  const n = Math.sin(wy * k * 3 + Math.sin(wx * k * 2 + 1.3) * 1.4) + Math.sin(wx * k * 2 - wy * k + a) * 0.6 + Math.sin(wx * k + wy * k * 2 - a) * 0.5;
  let t = 2 + (n > 1.15 ? 1 : n < -1.25 ? -0.8 : 0); if (n > 1.72) t = 4; if (deep) t = 2 + (n > 1.5 ? 1 : n < -1.3 ? -0.8 : 0); return t;
}
const largeWater = (x, y, f, deep) => { const S = 64, a = (f / 4) * Math.PI * 2, p = 8; const n1 = vnoise(x / 8 + Math.sin(a) * 0.35, y / 4 + Math.cos(a) * 0.35, 41, p, 16), n2 = vnoise(x / 4 - Math.cos(a) * 0.3, y / 2.66667 + Math.sin(a) * 0.3, 42, 16, 24); const e = Math.abs(n1 - 0.5) * 1.4 + Math.abs(n2 - 0.5) * 0.7, m = vnoise(x / 16, y / 16, 43, 4); let t = 2 + (m > 0.62 ? 0.6 : m < 0.36 ? -0.6 : 0); if (e < (deep ? 0.05 : 0.085)) t = deep ? 3 : 3.4; if (!deep && e < 0.035) t = 4; return t; };

/** profundidade da franja ao longo de um lado; igual nas duas pontas para emendar */
const prof = (i, s, base, amp) => base + Math.sin(i * Math.PI / 15) * (h2(s, 3, 1) - 0.42) * amp * 3.4 + (vnoise(i / 3.2, 0.5, s, 5) - 0.5) * amp * 2.9 * Math.min(1, Math.min(i, T - 1 - i) / 2.4) + (vnoise(i / 1.6, 0.5, s + 1, 10) - 0.5) * amp * 0.8 * (Math.min(i, T - 1 - i) > 0 ? 1 : 0);
/** campo da franja: >0 dentro. col 0-15 mascara, 16-19 cantos NE,SE,SW,NW */
export function fringe(col, x, y, s, base, amp) {
  const d = []; const N = y - prof(x, s, base, amp), S = T - 1 - y - prof(x, s + 3, base, amp), W = x - prof(y, s + 5, base, amp), E = T - 1 - x - prof(y, s + 7, base, amp);
  if (col < 16) { if (col & 1) d.push(N); if (col & 2) d.push(E); if (col & 4) d.push(S); if (col & 8) d.push(W);
    const cn = (cx, cy) => { const R0 = base + 3.2; const ix = cx ? T - 1 - x : x, iy = cy ? T - 1 - y : y; if (ix < R0 && iy < R0) d.push(Math.hypot(R0 - ix, R0 - iy) > 3.6 ? -0.6 - (Math.hypot(R0 - ix, R0 - iy) - 3.6) * 0.6 : 9); };
    if ((col & 3) === 3) cn(1, 0); if ((col & 6) === 6) cn(1, 1); if ((col & 12) === 12) cn(0, 1); if ((col & 9) === 9) cn(0, 0);
  } else { const q = col - 16, ix = q < 2 ? T - 1 - x : x, iy = q === 1 || q === 2 ? T - 1 - y : y; d.push(Math.hypot(ix + 0.5, iy + 0.5) - base - 0.6 - (vnoise(x / 2, y / 2, s + q) - 0.5) * amp * 0.8 * (ix + iy > 4 && ix > 0 && iy > 0 ? 1 : 0)); }
  return d.length ? -Math.min(...d) : -99;
}
function edges(c, row, b, set = '') {
  const g = b === 'water' ? GROUND.water : GROUND[b], s = seedOf('edge' + b + set), amp = { water: 1, plains: 1.7, forest: 1.9, mountains: 1.8, swamp: 1.6, desert: 1.3, snow: 1.4 }[b], base = 3.6;
  const rim = { water: '#8DBCCB', plains: g[3], forest: g[3], mountains: g[4], swamp: g[3], desert: g[4], snow: g[4] }[b], dk = { water: '#1F3D5E', plains: '#34543A', forest: '#1D3329', mountains: '#3C3B45', swamp: '#24312B', desert: '#97744A', snow: '#8CA0BA' }[b];
  for (let col = 1; col < 20; col++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const v = fringe(col, x, y, s, base, amp), ox = col * T + x, oy = row * T + y;
    // tufos soltos a frente da franja
    if (v < 0) { const below = fringe(col, x, y - 1, s, base, amp); if (y > 0 && below >= 0) c.set(ox, oy, [...mix(dk, dk, 0).slice(0, 3), 150]); else if (v > -2.1 && h2(x, y, s + col) > 0.93) c.set(ox, oy, g[2]); continue; }
    let t = b === 'water' ? tone(g, waterTone(x, y, 0)) : tone(g, groundTone(b, x, y, 7)); if (v < 0.9) t = dk; else if (v < 1.9) t = h2(x, y, s) > 0.25 ? rim : t; c.set(ox, oy, t);
  }
}
function shore(c) {
  const sand = ['#8E7350', '#B3935F', '#CDB07A', '#DEC690', '#EBD9AA'], s = seedOf('shore');
  for (let col = 1; col < 20; col++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const v = fringe(col, x, y, s, 6, 1.1), ox = col * T + x; if (v < -3.4) continue; const n = h2(x, y, s);
    if (v < 0) { // agua rasa + espuma
      if (v > -1.1) c.set(ox, y, n > 0.2 ? '#DDEBE6' : '#A9D0D2'); else if (v > -2.3) c.set(ox, y, '#5C97AE'); else if (((x + y) & 1) === 0) c.set(ox, y, '#4B86A3'); continue; }
    c.set(ox, y, v < 1 ? sand[0] : v < 2 ? sand[1] : tone(sand, 2.6 + (vnoise(x / 3, y / 3, s) - 0.5) * 1.6 + (n > 0.95 ? 1 : n < 0.04 ? -1.4 : 0)));
  }
}
/** passagem suave da agua funda sobre a rasa */
function deepEdge(c) { const s = seedOf('deep'); for (let col = 1; col < 20; col++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { const v = fringe(col, x, y, s, 5, 1.6); if (v < -3) continue; const [r, g, b] = mix(GROUND.deep[2], GROUND.deep[2], 0); c.set(col * T + x, y, [r, g, b, v < 0 ? 80 : v < 2.5 ? 150 : 215]); } }
/** distancia ao eixo do caminho que liga os lados da mascara */
function pathDist(mask, x, y, s, wob) {
  const cx = 7.5, cy = 7.5; let d = 99, along = 0; const P = [[1, 7.5, -1], [2, 16, 7.5], [4, 7.5, 16], [8, -1, 7.5]].filter((p) => mask & p[0]);
  if (!P.length) return [Math.hypot(x - cx, (y - cy) * 1.2) - 1.2, 0]; const seg = (ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)); const q = Math.sin(t * Math.PI) * wob * (h2(ax | 0, ay | 0, s) > 0.5 ? 1 : -1); return Math.hypot(x - ax - dx * t - (dy ? Math.sign(dy) * q : 0), y - ay - dy * t - (dx ? Math.sign(dx) * q : 0)); };
  if (P.length === 2 && (mask === 3 || mask === 6 || mask === 12 || mask === 9)) { const kx = mask & 2 ? 15.5 : -0.5, ky = mask & 4 ? 15.5 : -0.5; return [Math.abs(Math.hypot(x - kx, y - ky) - 8), Math.atan2(y - ky, x - kx) * 8]; }
  if (P.length === 2) return [seg(P[0][1], P[0][2], P[1][1], P[1][2]), mask === 5 ? y : x];
  for (const p of P) { const e = seg(p[1], p[2], cx, cy); if (e < d) { d = e; along = p[0] & 5 ? y : x; } } return [d, along];
}
function river(c) {
  const g = GROUND.water, s = 77; for (let f = 0; f < 4; f++) for (let m = 0; m < 16; m++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let [d, al] = pathDist(m, x, y, s, 1.2); const eb = Math.min(x, y, T - 1 - x, T - 1 - y); d += (vnoise(x / 2, y / 2, s + m) - 0.5) * 1.6 * Math.min(1, eb / 2); const ox = m * T + x, oy = f * T + y, w = 3.6;
    if (d > w + 1.8) continue; if (d > w + 0.9) { if (h2(x, y, s) > 0.45) c.set(ox, oy, [58, 52, 44, 120]); continue; }
    if (d > w) { c.set(ox, oy, y < 7.5 && d > w ? '#5A4836' : '#8F7650'); continue; }
    let t = d > w - 1 ? 0.6 : 2; const ph = (al + f * 4 + Math.floor(h2(Math.round(d * 1.3), m & 5 ? 1 : 2, s) * 16)) % 16; if (d < w - 1 && ph < 4) t = ph < 2 ? 4 : 3; else if (d < w - 1.6 && ph > 8 && ph < 11) t = 1.2; c.set(ox, oy, tone(g, t)); }
}
function road(c) {
  const g = ['#5E4833', '#7A6044', '#937654', '#A98B65', '#C2A67C'], s = 55; for (let m = 0; m < 16; m++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    let [d] = pathDist(m, x, y, s, 1); const eb = Math.min(x, y, T - 1 - x, T - 1 - y); d += (vnoise(x / 1.7, y / 1.7, s + m) - 0.5) * 1.9 * Math.min(1, eb / 2); const ox = m * T + x, w = 3; if (d > w + 0.9) { continue; } const n = h2(x, y, s + m);
    if (d > w) { if (n > 0.3) c.set(ox, y, n > 0.75 ? g[1] : g[0]); continue; } let t = 2.5 + (vnoise(x / 3, y / 3, s + m) - 0.5) * 1.6; if (d > 1.1 && d < 2 && m !== 0) t -= 0.9; if (n > 0.95) t = 4; if (n < 0.03) t = 0.4; if (d > w - 0.7) t -= 0.6; c.set(ox, y, tone(g, t)); }
}
function bridge(c) {
  // 0: passagem leste-oeste; 1: passagem norte-sul
  for (let x = 0; x < T; x++) { for (let y = 3; y < 13; y++) { const p = x % 3; c.set(x, y, tone(R.wood, p === 2 ? 1.2 : 3 + (h2((x / 3) | 0, 2, 5) - 0.5) + (p === 0 ? 0.5 : 0) - (y > 10 ? 0.6 : 0))); } c.set(x, 13, R.wood[1]); c.set(x, 14, [11, 15, 24, 120]); c.set(x, 2, R.wood[3]); c.set(x, 1, R.wood[4]); c.set(x, 11, R.wood[4]); c.set(x, 12, R.wood[2]); if (x % 5 === 1) { for (const y of [0, 1, 2, 3]) c.set(x, y, R.wood[y ? 2 : 4]); for (const y of [9, 10, 11, 12, 13]) c.set(x, y, R.wood[y === 9 ? 4 : 1]); } }
  for (let y = 0; y < T; y++) { for (let x = 3; x < 13; x++) { const p = y % 3; c.set(T + x, y, tone(R.wood, p === 2 ? 1.2 : 3 + (h2((y / 3) | 0, 3, 5) - 0.5) + (p === 0 ? 0.5 : 0) - (x > 10 ? 0.5 : 0))); } for (const x of [2, 12]) { c.set(T + x, y, R.wood[x === 2 ? 4 : 3]); c.set(T + x + 1, y, R.wood[x === 2 ? 2 : 1]); } c.set(T + 14, y, [11, 15, 24, 110]); if (y % 5 === 1) for (const x of [2, 12]) { c.set(T + x, y - 1, R.wood[4]); c.set(T + x + 1, y - 1, R.wood[4]); c.set(T + x, y + 1, R.wood[0]); c.set(T + x + 1, y + 1, R.wood[0]); } }
}
const FOG = ['#7E6A50', '#A48C68', '#B9A17A', '#C6AF88', '#D8C5A0'];
const fogTone = (x, y, v) => { const n = blendN(x, y, v, 311, 8) * 0.6 + blendN(x, y, v, 312, 4) * 0.4; return 2.24 + (n - 0.5) * 1.05 + (h2(x + v * 17, y, 9) > 0.965 ? -0.55 : 0); };
function fog(c) {
  const I = { a: '#8E7655', b: '#A08864' }; const D = [null, ['...aaa....', '..a...aa..', 'aaa.....a.', 'a........a', '.bbb..bbb.'], null, ['....a....', '...a.a...', '..a..ba..', '.a...bba.', 'a.....bba'], null, ['.aa...aa..', 'a..a.a..a.', '....a....a'], null, ['..aaa.', '.a...a', 'a..a..', 'a...aa', '.a....']];
  for (let v = 0; v < 8; v++) { for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) c.set(v * T + x, y, tone(FOG, fogTone(x, y, v))); if (D[v]) c.sprite(v * T + [0, 1, 0, 5, 0, 4, 0, 8][v], [0, 9, 0, 1, 0, 11, 0, 4][v], D[v], I); }
}
function fogEdge(c) {
  const s = 901; for (let col = 1; col < 20; col++) for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    // rolos de nuvem: perfil em arcos de 8 px, com contorno a tinta
    const arc = (i) => 3.6 + (i < 10 ? Math.sin((i + 0.5) * Math.PI / 10) * 4.4 : Math.sin((i - 9.5) * Math.PI / 6) * 2.6); const d = []; if (col < 16) { if (col & 1) d.push(y - arc(x)); if (col & 2) d.push(T - 1 - x - arc(y)); if (col & 4) d.push(T - 1 - y - arc(x)); if (col & 8) d.push(x - arc(y)); } else { const q = col - 16, ix = q < 2 ? T - 1 - x : x, iy = q === 1 || q === 2 ? T - 1 - y : y; d.push(Math.hypot(ix + 0.5, iy + 0.5) - 4.6); }
    const v = d.length ? -Math.min(...d) : -99, ox = col * T + x; if (v < -2.6) continue; if (v < 0) { c.set(ox, y, [40, 32, 34, v > -1.2 ? 120 : 55]); continue; }
    c.set(ox, y, v < 0.95 ? '#6B563F' : v < 2.1 ? FOG[4] : v < 3 && h2(x, y, s) > 0.5 ? FOG[3] : tone(FOG, fogTone(x, y, 0))); }
}
export function terrainTile(b, v, f = 0) { const c = new Canvas(T, T); if (b === 'water') { const deep = v > 3; for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) c.set(x, y, tone(deep ? GROUND.deep : GROUND.water, waterTone(x, y, v & 3, T, deep))); return c; } for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) c.set(x, y, tone(GROUND[b], groundTone(b, x, y, v))); details(c, b, v, rng(`det-${b}-${v}`)); return c; }
export const atlas = {};
export function build() {
  const terrain = new Canvas(8 * T, 7 * T); BIOME.forEach((b, r) => { for (let v = 0; v < 8; v++) terrain.draw(terrainTile(b, v), v * T, r * T); });
  const ed = new Canvas(20 * T, 7 * T); BIOME.forEach((b, r) => edges(ed, r, b)); const eb = new Canvas(20 * T, 7 * T); BIOME.forEach((b, r) => edges(eb, r, b, 'b')); const sh = new Canvas(20 * T, T); shore(sh); const de = new Canvas(20 * T, T); deepEdge(de);
  const rv = new Canvas(16 * T, 4 * T); river(rv); const rd = new Canvas(16 * T, T); road(rd); const br = new Canvas(2 * T, T); bridge(br);
  const fg = new Canvas(8 * T, T); fog(fg); const fe = new Canvas(20 * T, T); fogEdge(fe);
  const wl = new Canvas(256, 128); for (let d = 0; d < 2; d++) for (let f = 0; f < 4; f++) for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) wl.set(f * 64 + x, d * 64 + y, tone(d ? GROUND.deep : GROUND.water, largeWater(x, y, f, !!d)));
  Object.assign(atlas, { terrain, edges: ed, edges_b: eb, shore: sh, deep_edge: de, river: rv, road: rd, bridge: br, fog: fg, fog_edge: fe, water_large: wl });
  const man = {}; for (const [k, cv] of Object.entries(atlas)) { const s = k === 'water_large' ? 64 : T; man[k] = { file: save(`tilesets/${k}.png`, cv), w: s, h: s, cols: cv.w / s, rows: cv.h / s }; } saveManifest('terrain', man); return atlas;
}
