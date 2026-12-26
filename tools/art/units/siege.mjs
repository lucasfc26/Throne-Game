// Maquinas de cerco 64x64: mecanismo real + guarnicao.
import { rng } from '../lib.mjs';
import { R, INT, Layer, figure, sheet, rad } from './rig.mjs';
import * as G from './gear.mjs';
import * as P from './poses.mjs';
import { HUMANS, HEAD } from './humans.mjs';

const W = R.wood, I = R.iron, T = R.TEAM, S = R.stone;
const px = (L, x, y, c) => L.px(x, y, c);
const pol = (c, a, r) => [c[0] + Math.cos(rad(a)) * r, c[1] + Math.sin(rad(a)) * r];
/** viga com veio, topo claro e face escura */
export function beam(L, x0, y0, x1, y1, t = 3, ramp = W, bands = []) {
  const cols = Array.from({ length: t }, (_, k) => (u, i) => INT(ramp[k === 0 ? 4 : k === t - 1 ? 1 : (i * 7 + k * 3) % 11 < 2 ? 1 : (i + k * 5) % 9 < 3 ? 2 : 3])); L.line(x0, y0, x1, y1, cols);
  for (const u of bands) { const hor = Math.abs(x1 - x0) >= Math.abs(y1 - y0), x = Math.round(x0 + (x1 - x0) * u), y = Math.round(y0 + (y1 - y0) * u); for (let k = 0; k < t; k++) for (let j = 0; j < 2; j++) px(L, hor ? x + j : x + k, hor ? y + k : y + j, I[k === 0 ? 4 : k === t - 1 ? 1 : 2]); }
  return L;
}
export function wheel(L, cx, cy, r, a, dark = 0) {
  for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y); if (d > r + 0.3) continue; const li = -(x * 0.7 + y * 0.7) / r; if (d > r - 0.7) px(L, cx + x, cy + y, I[Math.max(0, (li > 0.35 ? 3 : li > -0.4 ? 2 : 1) - dark)]); else if (d > r - 2.2) px(L, cx + x, cy + y, W[Math.max(0, (li > 0.2 ? 4 : li > -0.4 ? 3 : 2) - dark)]); else px(L, cx + x, cy + y, '#1D1418'); }
  for (let k = 0; k < 3; k++) { const p = pol([cx, cy], a + k * 60, r - 2), q = pol([cx, cy], a + k * 60 + 180, r - 2); L.line(p[0], p[1], q[0], q[1], [INT(W[3 - dark])]); }
  L.ball(cx, cy, 1.4, 1.4, I); px(L, cx - 1, cy - 1, I[4]);
}
export function boulder(L, cx, cy, r) { L.ball(cx, cy, r, r, S); px(L, cx + 1, cy, S[1]); px(L, cx - 1, cy + 1, S[1]); }
const planks = (L, x, y, w, h, seed, ramp = W) => { const g = rng(seed); for (let j = 0; j < h; j += 4) { let cut = g.int(4, 12); for (let i = 0; i < w; i++) for (let k = 0; k < 4 && j + k < h; k++) { const edge = k === 3, joint = i === cut; let t = k === 0 ? 4 : edge ? 1 : 3; if (k === 1 || k === 2) t = g() < 0.16 ? 2 : 3; if (joint && k !== 0) t = 1; if (i > w * 0.75 && t > 1) t--; px(L, x + i, y + j + k, ramp[t]); if (joint && k === 3) cut += g.int(8, 14); } px(L, x + 1, y + j + 1, I[3]); px(L, x + w - 2, y + j + 1, I[2]); } };
const flag = (L, x, y, i, len = 9, h = 6) => { for (let u = 0; u < len; u++) { const o = Math.round(Math.sin(u * 0.75 - i * 1.57) * (u / len) * 1.6), hh = h - Math.floor(u / 4); for (let v = 0; v < hh; v++) { if (u > len - 3 && Math.abs(v - (hh - 1) / 2) < 1) continue; px(L, x + u, y + v + o + Math.floor(u / 8), T[v === 0 ? 4 : Math.cos(u * 0.75 - i * 1.57) > 0.3 ? 3 : 2]); } } };
const pole = (L, x, y0, y1) => { L.line(x, y0, x, y1, [INT(W[4])]); px(L, x, y0 - 1, R.gold[4]); };

const crewDef = { ...HUMANS.militia, ramps: { ...HUMANS.militia.ramps, H: R.hairBlack }, head: { rows: HEAD.nasal }, noWeapon: true, pal: null, weapon: null };
const crewB = { ...HUMANS.crossbowman, pal: null, weapon: null };
const push = (i, mv) => { const p = mv ? P.walk(i) : P.idle(i % 4); return { ...p, sh: [p.sh[0] + 3, p.sh[1] + 1], hd: [1, p.hd[1]], hN: [6, -9 + (p.bob ?? p.b ?? 0)], hF: [8, -10 + (p.bob ?? p.b ?? 0)] }; };
const crew = (L, x, p, def = crewDef, y = 0) => { if (!def.pal) delete def.pal; L.stamp(figure(def, p, L.like()).move(x, y), 1); };
const part = (L, fn, occ = 1) => { const q = L.like(); fn(q); L.stamp(q, occ); };

const E = {};
E.ram = (a, i, n) => {
  const L = new Layer(110, 100, 55, 86), mv = a === 'walk', wa = mv ? i * 20 : 0, X = 0, bob = mv && i % 3 === 0 ? 1 : 0;
  const sw = a === 'attack' ? [-3, -8, 0, 5, 3, 0][i] : a === 'idle' ? [0, 1, 0, -1][i] : mv ? [1, 0, -1, -1, 0, 1][i] : a === 'hit' ? [-3, 1][i] : 0, lift = Math.abs(sw) > 4 ? -1 : 0;
  part(L, (q) => { wheel(q, -17, -6, 5, wa + 20, 1); wheel(q, 14, -6, 5, wa + 20, 1); });
  part(L, (q) => { for (let y = -29; y <= -8; y++) for (let x = -23; x <= 19; x++) px(q, x, y + bob, y < -25 ? '#17121B' : '#241A20'); for (const x of [-19, 15]) beam(q, x + 3, -30 + bob, x + 3, -9 + bob, 2, R.brown); }, 0);
  crew(L, -12, push(mv ? i : a === 'attack' ? i : i, mv), crewDef, 1); crew(L, 3, { ...push(mv ? (i + 3) % 6 : i, mv) }, crewB, 1);
  part(L, (q) => { const y = -16 + bob + lift; for (const cx of [-14, 9]) for (let k = 0; k < 11; k++) px(q, cx + Math.round((sw * k) / 11), y - 11 + k, I[k % 2 ? 1 : 3]); q.limb(-24 + sw, y + 1, 18 + sw, y + 1, 2.9, 2.9, W); for (let x = -22; x < 18; x += 5) px(q, x + sw, y + 1 + (x % 2), W[1]); for (const bx of [-14, 9, 16]) for (let k = -2; k <= 4; k++) { px(q, bx + sw, y - 1 + k, I[k < 0 ? 4 : k < 2 ? 3 : 1]); px(q, bx + 1 + sw, y - 1 + k, I[k < 0 ? 3 : k < 2 ? 2 : 0]); }
    q.text(17 + sw, y - 5, ['..3332.....', '.3444332...', '34443332432', '34443334#33', '34433333332', '34433332222', '23322223331', '12222111111', '.12211.....', '..111......'], Q, 0, 0); });
  part(L, (q) => { for (const x of [-24, -5, 17]) beam(q, x, -30 + bob, x, -8 + bob, 3); beam(q, -26, -10 + bob, 21, -10 + bob, 4, W, [0.02, 0.45, 0.93]); });
  part(L, (q) => { // telhado de couro e tabuas
    for (let y = 0; y <= 13; y++) { const t = y / 13, x0 = Math.round(-23 - 4 * t), x1 = Math.round(18 + 4 * t), row = Math.floor(y / 4), k = y % 4; for (let x = x0; x <= x1; x++) { const u = (x - x0 + row * 4) % 9, edge = x === x0 || x === x1; let c = R.leather[k === 0 ? 4 : k === 3 ? 1 : u === 0 ? 1 : u > 6 ? 2 : 3]; if (row === 0 && k > 0) c = R.leather[3]; if (Math.abs(x - (-3)) <= 6) c = T[k === 0 ? 4 : k === 3 ? 1 : u === 0 ? 2 : 3]; if (edge) c = W[1]; if (u === 4 && k === 2) c = I[3]; px(q, x, -41 + y + bob, c); } }
    beam(q, -23, -43 + bob, 18, -43 + bob, 3, W, [0.03, 0.95]); for (let x = -27; x <= 22; x++) px(q, x, -27 + bob, W[(x & 7) === 0 ? 1 : 2]);
    for (const [ex, ey] of [[0, -4], [0, -3], [0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, -1], [-2, -1], [1, -1], [2, -1]]) px(q, -3 + ex, -33 + ey + bob, R.gold[ex < 0 || ey < -1 ? 4 : 3]); });
  part(L, (q) => { wheel(q, -20, -5, 5, wa); wheel(q, 13, -5, 5, wa); });
  const M = L.move(-3, 0); if (a === 'attack' && i === 3) for (const [x, y] of [[28, -23], [30, -20], [30, -12], [28, -9], [31, -16], [27, -25]]) M.fx.push({ x, y, c: [251, 226, 140, 255] });
  return M;
};
const Q = {}; [...'01234'].forEach((c, i) => { Q[c] = INT(I[i]); }); Q['#'] = INT('#1A1420');

E.catapult = (a, i) => {
  const L = new Layer(110, 100, 55, 86), mv = a === 'walk', wa = mv ? i * 24 : 0, bob = mv && i % 3 === 0 ? 1 : 0, y0 = bob;
  const ang = a === 'attack' ? [196, 190, 228, 284, 272, 236][i] : a === 'hit' ? [202, 198][i] : 196 + (a === 'idle' && i > 1 ? 0 : 0), loaded = a === 'attack' ? i < 3 : a !== 'hit' || true;
  part(L, (q) => { wheel(q, -13, -7, 6, wa + 15, 1); wheel(q, 17, -7, 6, wa + 15, 1); });
  part(L, (q) => { beam(q, -20, -14 + y0, 22, -14 + y0, 3, R.brown); });
  part(L, (q) => { beam(q, 4, -13 + y0, 11, -33 + y0, 3, R.brown); }, 0);
  const pv = [0, -13 + y0], tip = pol(pv, ang, 25), n = pol([0, 0], ang + 90, 1);
  part(L, (q) => { beam(q, pv[0], pv[1], tip[0], tip[1], 3, W, [0.3, 0.62]); const e = pol(pv, ang, 27); if (loaded) boulder(q, e[0] - n[0] * -3.4, e[1] - n[1] * -3.4 - 0, 3.4); for (let u = -3.5; u <= 3.5; u += 0.5) { const d = 1.6 - (u * u) * 0.22; q.px(e[0] + Math.cos(rad(ang)) * u - n[0] * d * 0.6, e[1] + Math.sin(rad(ang)) * u - n[1] * d * 0.6, W[4]); q.px(e[0] + Math.cos(rad(ang)) * u - n[0] * (d * 0.6 + 1), e[1] + Math.sin(rad(ang)) * u - n[1] * (d * 0.6 + 1), W[2]); } });
  const rope = a === 'attack' ? i < 2 || i === 5 : true; if (rope) { const r0 = pol(pv, ang, 17); L.line(r0[0], r0[1] + 2, -17, -10 + y0, [(t, k) => INT(R.linen[k % 2 ? 2 : 4])]); }
  part(L, (q) => { // feixe de corda torcida, chassi e travessa acolchoada
    q.ball(0, -12 + y0, 3.4, 4, R.linen); for (let k = -3; k <= 3; k++) px(q, k, -12 + y0 + (k % 2 ? 1 : -1), R.linen[1]);
    beam(q, -23, -11 + y0, 24, -11 + y0, 4, W, [0.04, 0.5, 0.93]); beam(q, 0, -12 + y0, 9, -33 + y0, 3, W, [0.5]); beam(q, 20, -12 + y0, 10, -31 + y0, 3);
    q.limb(6, -35 + y0, 14, -33 + y0, 2.6, 2.6, R.leather); px(q, 8, -36 + y0, R.leather[4]); q.line(9, -37 + y0, 9, -31 + y0, [INT(R.linen[3])]); q.line(12, -36 + y0, 12, -31 + y0, [INT(R.linen[2])]);
    q.text(-12, -13 + y0, ['3333333', '3tsssq1', '3tsxrq1', '3sxyxq1', '3ssxrp1', '.2rrq1.', '..211..'], TPAL, 0, 0); });
  part(L, (q) => { wheel(q, -16, -6, 6, wa); wheel(q, 16, -6, 6, wa); });
  part(L, (q) => { pole(q, 21, -28 + y0, -12 + y0); });
  const f = L.like(); flag(f, 22, -28 + y0, i, 8, 6); L.stamp(f, 0);
  const cp = mv ? push(i, true) : a === 'attack' ? { ...P.idle(0), ...[{ sh: [2, -12], hip: [0, -6], hN: [7, -8], hF: [8, -9] }, { sh: [-2, -13], hN: [3, -12], hF: [6, -11] }, { sh: [-3, -13], hip: [-1, -6], hN: [-6, -14], hF: [2, -14], hd: [-1, 0] }, { sh: [-2, -13], hN: [-6, -18], hF: [5, -18] }, { sh: [-1, -14], hN: [-6, -16], hF: [5, -16] }, { sh: [2, -12], hip: [0, -6], hN: [7, -7], hF: [8, -9] }][i] } : a === 'hit' ? P.hit(i) : { ...P.idle(i), hN: [5, -8 + P.idle(i).b], hF: [7, -9 + P.idle(i).b], sh: [2, -13 + P.idle(i).b] };
  crew(L, 3, cp, crewB, 1);
  if (a === 'attack' && i === 3) for (let k = 0; k < 9; k++) { const p = pol(pv, 225 + k * 6, 29); L.fx.push({ x: p[0], y: p[1], c: [213, 219, 223, 90 + k * 16], under: true }); }
  return L;
};
const TPAL = { ...Q }; [...'pqrst'].forEach((c, i) => { TPAL[c] = INT(T[i]); }); [...'uvwxy'].forEach((c, i) => { TPAL[c] = INT(R.gold[i]); });

E.trebuchet = (a, i) => {
  const L = new Layer(110, 110, 55, 92), mv = a === 'walk', wa = mv ? i * 24 : 0, y0 = mv && i % 3 === 0 ? 1 : 0, pv = [2, -35 + y0];
  const ang = a === 'attack' ? [152, 146, 192, 262, 290, 278][i] : a === 'hit' ? [156, 153][i] : 152 + (a === 'idle' ? [0, 0, 1, 1][i] : 0), len = 23;
  part(L, (q) => { wheel(q, -14, -5, 4, wa + 15, 1); wheel(q, 18, -5, 4, wa + 15, 1); beam(q, -20, -10 + y0, 24, -10 + y0, 3, R.brown); });
  part(L, (q) => { beam(q, -8, -10 + y0, 3, -36 + y0, 3, R.brown); beam(q, 18, -10 + y0, 5, -36 + y0, 3, R.brown); }, 0);
  const tip = pol(pv, ang, len), but = pol(pv, ang + 180, 10), cwS = a === 'attack' ? [0, 0, -3, 3, -2, 1][i] : 0;
  part(L, (q) => { // contrapeso pendurado: sempre na vertical, com atraso
    const c = [but[0] + cwS, but[1] + 4]; q.line(but[0], but[1], c[0], c[1], [INT(I[2])]); for (let y = 0; y < 10; y++) for (let x = -5; x <= 5; x++) { const e = Math.abs(x) === 5 || y === 0 || y === 9; q.px(c[0] + x, c[1] + y, e ? (x === -5 || y === 0 ? I[4] : I[1]) : y < 3 ? S[(x * 5 + y * 3 + 40) % 4 + 1] : T[y === 3 ? 4 : x > 2 ? 2 : 3]); } for (const [x, y] of [[0, 4], [0, 5], [0, 6], [0, 7], [-1, 5], [1, 5]]) q.px(c[0] + x, c[1] + y, R.gold[4]); });
  part(L, (q) => { beam(q, but[0], but[1], tip[0], tip[1], 3, W, [0.12, 0.33, 0.7]); });
  part(L, (q) => { // funda
    const sl = a === 'attack' ? [[-1, 9], [-2, 9], [-7, 7], [-5, -5], [4, 6], [2, 7]][i] : [-1, 9], e = [tip[0] + sl[0], tip[1] + sl[1]], str = INT(R.linen[3]); if (a === 'attack' && i > 2) { q.line(tip[0], tip[1], e[0], e[1], [str]); } else { q.line(tip[0], tip[1], e[0] - 2, e[1], [str]); q.line(tip[0] + 1, tip[1], e[0] + 2, e[1], [INT(R.linen[1])]); boulder(q, e[0], e[1] + 1, 3.2); q.line(e[0] - 3, e[1] + 3, e[0] + 3, e[1] + 3, [INT(R.leather[3])]); } }, 0);
  part(L, (q) => { beam(q, -12, -7 + y0, 1, -38 + y0, 3, W, [0.35, 0.8]); beam(q, 17, -7 + y0, 4, -38 + y0, 3, W, [0.35, 0.8]); beam(q, -6, -20 + y0, 11, -20 + y0, 3); beam(q, -25, -8 + y0, 27, -8 + y0, 4, W, [0.03, 0.5, 0.94]); q.ball(pv[0] + 1, pv[1] + 1, 2.6, 2.6, I); px(q, pv[0], pv[1], I[4]); });
  part(L, (q) => { wheel(q, -17, -4, 4, wa); wheel(q, 19, -4, 4, wa); });
  part(L, (q) => pole(q, 24, -27 + y0, -9 + y0)); const f = L.like(); flag(f, 25, -27 + y0, i, 6, 6); L.stamp(f, 0);
  const id = P.idle(i % 4), cp = mv ? push(i, true) : a === 'attack' ? [{ ...id, sh: [2, -13], hN: [5, -12], hF: [6, -14] }, { ...id, hip: [-1, -6], sh: [-3, -12], hN: [2, -9], hF: [4, -11] }, { ...id, hip: [-1, -6], sh: [-4, -12], hN: [-3, -7], hF: [2, -8], hd: [0, 0] }, { ...id, sh: [-2, -13], hN: [-6, -18], hF: [4, -18] }, { ...id, sh: [-1, -14], hN: [-6, -17], hF: [4, -17] }, { ...id, sh: [0, -14], hN: [-5, -9], hF: [4, -9] }][i] : a === 'hit' ? P.hit(i) : { ...id, hN: [4, -11 + id.b], hF: [6, -13 + id.b] };
  crew(L, -11, cp, crewDef, 1); crew(L, 11, mv ? push((i + 3) % 6, true) : a === 'hit' ? P.hit(i) : a === 'attack' && i > 2 ? { ...id, hN: [-5, -17], hF: [5, -17] } : { ...id, hN: [-5, -8 + id.b], hF: [5, -8 + id.b] }, crewB);
  if (a === 'attack' && i === 3) for (let k = 0; k < 14; k++) { const p = pol(pv, 192 + k * 5, len + 3); L.fx.push({ x: p[0], y: p[1], c: [232, 220, 192, 60 + k * 12], under: true }); }
  return L;
};
E.siege_tower = (a, i) => {
  const L = new Layer(120, 110, 60, 92), mv = a === 'walk', wa = mv ? i * 24 : 0, y0 = mv && i % 3 === 0 ? 1 : 0, X = -8, br = a === 'attack' ? [-90, -78, -40, 8, 2, 4][i] : -90;
  const soldier = HUMANS.infantry, id = P.idle(i % 4);
  part(L, (q) => { wheel(q, X - 9, -5, 5, wa + 15, 1); wheel(q, X + 14, -5, 5, wa + 15, 1); });
  // soldados no topo
  crew(L, X - 1, { ...P.oneHand(0, 9).idle((i + 1) % 4) }, soldier, -32 + y0); if (!(a === 'attack' && i > 3)) crew(L, X + 7, a === 'attack' && i > 1 ? P.oneHand().victory(i % 4) : P.oneHand(0, 9).idle(i % 4), soldier, -32 + y0);
  part(L, (q) => { // corpo que afunila
    for (let y = -36; y <= -8; y++) { const t = (y + 36) / 32, x0 = Math.round(X - 13 - 3 * t), x1 = Math.round(X + 13 + 3 * t), r = (y + 36) % 5; for (let x = x0; x <= x1; x++) { const u = (x - X + Math.floor((y + 36) / 5) * 7 + 70) % 13; let c = W[r === 0 ? 4 : r === 4 ? 1 : u === 0 ? 1 : (x * 5 + y * 3) % 13 === 0 ? 2 : 3]; if (x > X + 6 && r && r < 4) c = u === 0 ? W[1] : W[2]; q.px(x, y + y0, c); if (u === 1 && r === 2) q.px(x, y + y0, I[3]); } }
    for (const yy of [-37, -22, -10]) beam(q, X - 15 - (yy > -30 ? 1 : 0), yy + y0, X + 15 + (yy > -30 ? 1 : 0), yy + y0, 3, W, [0.02, 0.95]);
    for (const [x, y] of [[X - 10, -19], [X + 8, -19], [X - 10, -32]]) { for (let j = 0; j < 5; j++) for (let k = 0; k < 3; k++) q.px(x + k, y + j + y0, '#17121B'); q.px(x, y - 1 + y0, W[4]); q.px(x + 1, y - 1 + y0, W[4]); q.px(x + 2, y - 1 + y0, W[3]); }
    for (let x = 0; x < 6; x++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) q.px(X - 15 + x * 6 - (x > 4 ? 1 : 0) + k, -41 + j + y0, W[j === 0 ? 4 : k === 3 ? 1 : 3]); });
  part(L, (q) => { // estandarte
    const sw = Math.sin(i * 1.5) * 0.6; for (let j = 0; j < 19; j++) for (let x = -5; x <= 5; x++) { if (j > 16 && Math.abs(x) < j - 16) continue; if (j > 18 && Math.abs(x) > 4) continue; const o = j > 10 ? Math.round(sw) : 0, f = Math.sin(x * 0.9 + 0.6); q.px(X + x + o, -33 + j + y0, Math.abs(x) === 5 ? R.gold[x < 0 ? 4 : 2] : T[Math.max(1, Math.min(4, Math.round(2.9 + f * 0.9 - j / 16)))]); } q.text(X, -27 + y0, ['y.y.y', 'xyxyx', 'xxwxv', 'vwwvv'], TPAL, 2, 0); beam(q, X - 6, -34 + y0, X + 6, -34 + y0, 2); });
  const hg = [X + 15, -35 + y0];
  part(L, (q) => { const e = pol(hg, br, 17), n = pol([0, 0], br + 90, 1); for (let u = 0; u <= 17; u += 0.4) { const p = pol(hg, br, u); for (let k = 0; k < 3; k++) q.px(p[0] + n[0] * k * (br < -60 ? 1 : 1), p[1] + n[1] * k, W[Math.floor(u) % 4 === 3 ? 1 : k === 0 ? 4 : k === 1 ? 3 : 2]); } for (const k of [0, 1]) q.px(e[0], e[1] + k, I[4]); if (a === 'attack' && i > 0) q.line(X + 13, -48 + y0, pol(hg, br, 13)[0], pol(hg, br, 13)[1], [(t, k) => INT(I[k % 2 ? 1 : 3])]); });
  part(L, (q) => { beam(q, X + 13, -49 + y0, X + 13, -36 + y0, 2); pole(q, X - 14, -56 + y0, -38 + y0); }); { const f = L.like(); flag(f, X - 13, -56 + y0, i, 8, 7); L.stamp(f, 0); }
  if (a === 'attack' && i > 3) crew(L, X + [0, 0, 0, 0, 13, 19][i], P.oneHand(0, 9).run(i - 3), soldier, hg[1] + 0);
  part(L, (q) => { wheel(q, X - 12, -5, 5, wa); wheel(q, X + 12, -5, 5, wa); });
  if (a === 'attack' && i === 3) for (const [x, y, c] of [[22, -29, 200], [24, -31, 150], [20, -28, 160], [25, -27, 110]]) for (let k = 0; k < 4; k++) L.fx.push({ x: x + (k & 1), y: y + (k >> 1), c: [207, 197, 180, c] });
  return L;
};

function pile(L, seed, w, h) { const g = rng(seed); for (let k = 0; k < 15; k++) { const x = g.int(-w, w), t = 1 - Math.abs(x) / w, y = -2 - g() * h * t, a = g.pick([-28, -14, 8, 18, 35, -50]), len = g.int(8, 18), p = pol([x, y], a, len / 2), q = pol([x, y], a + 180, len / 2); part(L, (z) => beam(z, q[0], Math.min(-2, q[1]), p[0], Math.min(-2, p[1]), g.int(2, 3), g.pick([W, W, R.brown]), g.chance(0.3) ? [0.5] : [])); if (k === 6) part(L, (z) => { for (let u = 0; u < 13; u++) for (let v = 0; v < 6 - (u % 4 === 3 ? 1 : 0); v++) z.px(-7 + u, -h * 0.55 + v + Math.round(Math.sin(u) * 0.6) + u * 0.2, T[v === 0 ? 4 : u % 4 === 2 ? 2 : 3]); }); if (k === 9) part(L, (z) => wheel(z, -w + 5, -5, 5, 25)); if (k === 12) part(L, (z) => { for (let u = 0; u <= 10; u++) for (let v = 0; v < 3; v++) z.px(w - 12 + u, -3 + v - (v === 0 && (u < 2 || u > 8) ? -1 : 0), v === 0 ? I[3] : W[v === 1 ? 4 : 1]); }); } }
const dust = (L, seed, n, w, h, al) => { const g = rng(seed); for (let k = 0; k < n; k++) { const x = g.int(-w, w), y = -g() * h, r = 2 + g() * 4; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r) { const li = -(i + j) / r; L.fx.push({ x: x + i, y: Math.min(1, y + j), c: li > 0.5 ? [225, 214, 190, al] : li > -0.6 ? [190, 176, 152, al] : [146, 132, 116, al] }); } } };
/** desmonte: estilhaca o desenho em blocos que caem e vira monte de destrocos */
function shatter(src, t, seed) {
  const g = rng(seed), o = src.like(), P0 = Array.from({ length: 18 }, () => ({ x: g() * 60 - 32, y: -g() * 58, dx: (g() - 0.5) * 16, r: (g() - 0.5) * 100, k: 0.7 + g() * 0.6 })), parts = P0.map(() => src.like());
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) { const v = src.d[y * src.w + x]; if (!v) continue; const X = x - src.ox, Y = y - src.oy; let b = 0, bd = 1e9; P0.forEach((p, i) => { const d = (p.x - X) ** 2 + (p.y - Y) ** 2; if (d < bd) { bd = d; b = i; } }); parts[b].d[y * src.w + x] = v; }
  parts.forEach((q, i) => { const p = P0[i], f = Math.min(1, t * p.k), drop = -p.y * f * f * 0.92; o.stamp(q.rotate(p.r * f, Math.round(p.x), Math.round(p.y)).move(Math.round(p.dx * f), Math.round(drop)), 1); });
  return o;
}
const ANIMS = { idle: [4, 4, true], walk: [6, 8, true], attack: [6, 9, false], hit: [2, 8, false], death: [6, 9, false] };
const SIZE = { ram: [22, 17], catapult: [20, 15], trebuchet: [20, 18], siege_tower: [20, 22] };
export const SIEGE = Object.keys(E);
export function renderSiege(id) {
  const rows = [], FOOT = [32, 59]; const fr = (L, n, sh = [0, 0, 25, 3]) => L.frame(64, 64, ...FOOT, { name: `${id}/${n}`, shadow: sh });
  for (const a in ANIMS) { const row = []; for (let i = 0; i < ANIMS[a][0]; i++) {
    let L; if (a === 'death') { const base = E[id]('hit', Math.min(i, 1)), [w, h] = SIZE[id]; if (i === 0) { L = base.rotate(-3).move(-1, 0); dust(L, id + 0, 3, 18, 6, 170); } else if (i === 1) { L = shatter(base, 0.25, id); dust(L, id + 1, 6, 22, 12, 180); } else if (i === 2) { L = shatter(base, 0.62, id); dust(L, id + 2, 10, 24, 16, 190); } else { L = base.like(); if (i === 3) { L = shatter(base, 1, id); const q = L.like(); pile(q, id + 'p', w, h); L.stamp(q, 1); } else pile(L, id + 'p', w, h); if (i < 5) dust(L, id + i, i === 3 ? 12 : 6, 24, i === 3 ? 20 : 26, i === 3 ? 190 : 110); } }
    else { L = E[id](a, i); if (a === 'hit') { L = L.move(i ? 1 : -1, 0); const g = rng(id + 'h' + i); for (let k = 0; k < 9 - i * 4; k++) { const x = g.int(2, 22), y = -g.int(14, 38); L.fx.push({ x, y, c: [...[176, 136, 88], 255] }, { x: x + 1, y, c: [138, 98, 64, 255] }, { x, y: y + 1, c: [101, 69, 47, 255] }); } } }
    row.push(fr(L, a + i)); } rows.push(row); }
  return sheet(rows, 64, 64);
}
export const siegeAnims = () => { const o = {}; Object.entries(ANIMS).forEach(([k, [n, fps, loop]], r) => { o[k] = { row: r, frames: n, fps, loop }; }); o.attack.hit = 3; o.run = { ...o.walk, fps: 11 }; o.defend = { ...o.idle }; o.victory = { ...o.idle, fps: 6 }; return o; };
export const DEV = Object.fromEntries(SIEGE.map((k) => [k, () => renderSiege(k)]));
