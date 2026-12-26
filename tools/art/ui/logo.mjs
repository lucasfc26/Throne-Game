// Logotipo, cursores e icone da janela.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BAYER, Canvas, OUTLINE, RAMP, ROOT, png, rng, save } from '../lib.mjs';
import { drawIcon, parseSheet } from './glyphs.mjs';

const GOLD = ['#3A1E18', '#6B3B1E', '#9C6424', '#C98A32', '#E8B64A', '#F8DC7C', '#FFF6C8'];
const SHEET = parseSheet(`
=crown g 72
@p r 10,40 14,24 24,16 36,13 47,16 57,24 61,40
@n
@l 1 24 17 22 40
@l 1 47 17 49 40
@b
@p g 3,14 14,32 21,9 29,30 35,3 36,3 42,30 50,9 57,32 68,14 62,42 9,42
@n
@l 5 4 18 12 38
@l 5 21 13 18 36
@l 5 36 8 36 32
@l 5 50 13 47 34
@b
@e g 3.5 12 3 3
@b
@e g 21 7 3 3
@b
@e g 50 7 3 3
@b
@e g 67.5 12 3 3
@b
@r g 34 0 4 9
@r g 31 2 10 4
@b
@e e 23 29 2.4 3.4
@b
@e e 48 29 2.4 3.4
@b
@e r 35.5 27 3 4.4
@b
@p g 8,40 63,40 61,50 10,50
@n
@l 5 9 41 62 41
@l 1 10 48 61 48
@l 1 10 49 61 49
@b
@e b 35.5 45 4.4 2.6
@b
@e r 23 45 3 2.2
@b
@e r 48 45 3 2.2
@b
@e e 14 45 1.8 1.8
@b
@e e 57 45 1.8 1.8
@n
@t 34 43
*
=app g 64
@p k 6,63 10,56 53,56 57,63
@n
@l 5 11 56 52 56
@b
@p k 11,57 15,51 48,51 52,57
@n
@l 5 16 51 47 51
@b
@p g 17,50 17,16 21,10 42,10 46,16 46,50
@b
@p r 21,48 21,18 24,14 39,14 42,18 42,48
@n
@p R 25,30 25,19 27,17 36,17 38,19 38,30
@r g 27 21 1 1
@r g 31 24 2 2
@r g 36 21 1 1
@r g 27 28 1 1
@r g 36 28 1 1
@b
@e g 17 12 3 3
@b
@e g 46 12 3 3
@b
@p r 15,40 48,40 50,46 13,46
@n
@l 5 16 40 46 40
@b
@p g 13,46 50,46 50,51 13,51
@n
@l 5 14 46 49 46
@r r 30 48 4 2
@b
@r g 9 32 7 20
@e g 12 31 4.4 3.4
@b
@r g 48 32 7 20
@e g 51 31 4.4 3.4
@n
@r o 12 38 1 10
@r o 51 38 1 10
@r r 11 30 3 2
@r r 50 30 3 2
@b
@p g 19,0 24,7 31,0 32,0 39,7 44,0 43,12 20,12
@n
@r 5 21 9 22 1
@r r 31 6 2 3
@r e 25 8 2 2
@r e 37 8 2 2
=cursor s 24
@p s 1,1 1,17 5,14 8,20 11,19 8,13 13,13
@n
@l 5 1 2 1 15
@p g 3,6 3,12 5,11 8,11
@l l 7 16 9 19 2
=cursor_attack s 24
@p s 1,1 5,1 16,12 12,16 1,5
@n
@l 5 2 2 13 13
@l 5 3 2 14 13
@b
@l g 9 18 17 10 2
@b
@l l 15 15 19 19 2
@b
@e r 20.5 20.5 1.7 1.7
=cursor_move e 24
@p e 1,1 1,14 4,11 7,17 10,16 7,10 11,10
@n
@l 5 1 2 1 12
@b
@t 11 10
.lllll....
.lllll....
.lllll....
.lllll....
.llllll...
.llllllll.
.lllllllll
.wwwwwwwww
.ww....www
@n
@t 12 11
ggggg
`);

/** letras prismaticas: poligonos em caixa 60x58 */
function letterMask() {
  const m = new Canvas(420, 122), ink = '#FFFFFF', cut = [0, 0, 0, 0]; let ox = 0; const oy = 36;
  const P = (pts, c = ink) => m.poly(pts.map(([x, y]) => [x + ox, y + oy]), c), E = (cx, cy, rx, ry, c = ink) => m.ellipse(cx + ox, cy + oy, rx, ry, c);
  const stem = (x, w, l = 5, r = 5) => P([[x - l, 0], [x + w + r, 0], [x + w + r, 3], [x + w, 9], [x + w - 1, 29], [x + w, 49], [x + w + r, 55], [x + w + r, 58], [x - l, 58], [x - l, 55], [x, 49], [x + 1, 29], [x, 9], [x - l, 3]]);
  const L = {
    T: [58, () => { P([[0, -2], [4, 0], [54, 0], [58, -2], [58, 20], [54, 18], [47, 11], [11, 11], [4, 18], [0, 20]]); P([[22, 6], [36, 6], [35, 29], [36, 49], [42, 55], [42, 58], [16, 58], [16, 55], [22, 49], [23, 29]]); }],
    H: [62, () => { stem(5, 13); stem(44, 13); P([[17, 24], [27, 25], [31, 21], [35, 25], [45, 24], [45, 34], [35, 33], [31, 37], [27, 33], [17, 34]]); }],
    R: [62, () => { E(29, 16, 23, 16); P([[29, 8], [29, 24], [18, 24], [18, 8]], cut); E(29, 16, 9.5, 8, cut); P([[10, 0], [30, 0], [30, 8], [10, 8]]); P([[10, 24], [30, 24], [30, 32], [10, 32]]); P([[10, 8], [18, 8], [18, 24], [10, 24]]); P([[0, 0], [10, 0], [10, 60], [0, 60]], cut); stem(5, 13); P([[24, 30], [37, 29], [51, 49], [62, 55], [62, 58], [45, 58]]); }],
    O: [62, () => { E(31, 29, 30.5, 30.5); E(31, 29, 15, 20.5, cut); }],
    N: [66, () => { stem(5, 11, 5, 2); stem(50, 11, 5, 5); P([[1, 0], [19, 0], [61, 50], [61, 62], [56, 62], [8, 7]]); }],
    E: [52, () => { stem(5, 14, 5, 0); P([[5, 0], [48, -1], [48, 17], [44, 17], [37, 10], [5, 10]]); P([[18, 24], [32, 24], [37, 18], [40, 18], [40, 40], [37, 40], [32, 34], [18, 34]]); P([[5, 48], [39, 48], [47, 39], [51, 39], [51, 59], [5, 58]]); }],
  };
  const gap = 5, total = [...'THRONE'].reduce((a, c) => a + L[c][0] + gap, -gap); ox = Math.round((420 - total) / 2);
  for (const c of 'THRONE') { L[c][1](); ox += L[c][0] + gap; }
  return m;
}
function sword(cv, y) {
  const x0 = 26, guard = 78, tip = 404, S = ['#23262F', '#3E434F', '#646B78', '#959DA8', '#D5DBDF', '#FFFFFF'];
  const s = new Canvas(cv.w, cv.h);
  for (let x = guard; x < tip; x++) { const h = Math.min(6, Math.floor((tip - x) / 3.2)); for (let d = -h; d <= h; d++) s.set(x, y + d, d === -h ? S[4] : d < -1 ? S[3] : d === -1 || d === 0 ? (x < tip - 60 ? S[1] : S[4]) : d === 1 && x < tip - 60 ? S[4] : d === h ? S[1] : S[2]); }
  for (let x = guard + 14; x < tip - 70; x += 14) { s.set(x, y - 1, '#78D8D2'); s.set(x + 1, y - 1, '#34A3B4'); s.set(x + 1, y, '#78D8D2'); s.set(x + 3, y, '#34A3B4'); }
  for (const gx of [guard + 60, guard + 190]) for (let k = 0; k < 7; k++) { s.set(gx + k, y - 5 + 0, '#FFFFFF'); }
  for (let x = x0 + 10; x < guard - 4; x++) for (let d = -4; d <= 4; d++) { const w = (x + d) % 6; s.set(x, y + d, w === 0 ? GOLD[4] : w === 1 ? OUTLINE : RAMP.leather[d < -2 ? 3 : d < 1 ? 2 : 1]); }
  s.outline(OUTLINE);
  const g = new Canvas(cv.w, cv.h);
  // guarda curva
  for (let d = -14; d <= 14; d++) { const bend = Math.round((d * d) / 34); for (let k = 0; k < 7; k++) g.set(guard - 5 + bend + k, y + d, k === 0 ? GOLD[5] : k === 6 ? GOLD[1] : d < -9 ? GOLD[5] : d < 0 ? GOLD[4] : d < 9 ? GOLD[3] : GOLD[2]); }
  g.ball(guard + 3, y - 15, 3.5, 3.5, GOLD.slice(1, 6)); g.ball(guard + 3, y + 15, 3.5, 3.5, GOLD.slice(0, 5));
  g.ball(x0 + 3, y, 8, 8, GOLD.slice(1, 6)); g.outline(OUTLINE); g.ball(x0 + 3, y, 4, 4, RAMP.blood, 0.6); g.ball(guard - 1, y, 3, 3, RAMP.blood, 0.6); g.set(x0 + 2, y - 2, '#FFFFFF').set(guard - 2, y - 1, '#FFFFFF');
  cv.draw(s, 0, 0).draw(g, 0, 0);
}
export function buildLogo() {
  const W = 420, H = 124, mask = letterMask(), on = (x, y) => mask.alpha(x, y) > 0, cv = new Canvas(W, H), r = rng('logo');
  // lamina atras das letras, na base
  const under = new Canvas(W, H); sword(under, 108); cv.draw(under, 0, 0);
  // bloco de pedra extrudado
  const DEPTH = 7, body = new Canvas(W, H);
  for (let k = DEPTH; k >= 1; k--) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y - k) && !on(x, y)) { const lit = !on(x - 1, y - k); body.set(x, y, k === DEPTH ? '#33363F' : (x * 7 + 3) % 23 === 0 ? '#2A2C36' : r.chance(0.07) ? '#7C8087' : k <= 2 ? '#8E9194' : k <= 4 ? (lit ? '#7C8087' : '#6C7077') : '#4F535C'); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (on(x, y)) body.set(x, y, GOLD[3]);
  const full = new Canvas(W, H).draw(body, 0, 0).outline(OUTLINE, true).outline(OUTLINE); cv.draw(full, 0, 0);
  // facetas: direcao ate a borda mais proxima contra a luz superior esquerda
  const R = 10, off = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const d = Math.hypot(i, j); if (d && d <= R) off.push([i, j, d]); } off.sort((a, b) => a[2] - b[2]);
  const nrm = new Map(), id = (x, y) => y * W + x;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!on(x, y)) continue; const near = off.find(([i, j]) => !on(x + i, y + j)); if (!near) { nrm.set(id(x, y), [0, 0, R]); continue; }
    let ex = 0, ey = 0; for (const [i, j, d] of off) { if (d > near[2] + 1.6) break; if (!on(x + i, y + j)) { ex += i / d; ey += j / d; } } const n = Math.hypot(ex, ey) || 1; nrm.set(id(x, y), [ex / n, ey / n, near[2]]);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = nrm.get(id(x, y)); if (!c) continue; let ex = 0, ey = 0;
    // media so com vizinhos da mesma faceta: limpa as diagonais sem arredondar as arestas
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const q = nrm.get(id(x + i, y + j)); if (q && q[0] * c[0] + q[1] * c[1] > 0.72) { ex += q[0]; ey += q[1]; } }
    const n = Math.hypot(ex, ey), s = n < 0.4 ? 0.25 : -(ex * 0.6 + ey * 0.8) / n, v = (1 - (y - 36) / 58) * 0.7; let t = 2.9 + s * 2.3 + (v - 0.35); if (c[2] < 1.5) t += s > 0.2 ? 1 : s < -0.2 ? -0.7 : 0;
    cv.set(x, y, GOLD[Math.max(1, Math.min(6, Math.floor(t + (BAYER[y & 3][x & 3] - 0.5) * 0.45 + 0.5)))]);
  }
  // lascas e brilhos
  for (const [x, y, n] of [[34, 40, 3], [236, 44, 3], [354, 41, 2], [172, 41, 2]]) for (let k = -n; k <= n; k++) { cv.set(x + k, y, Math.abs(k) === n ? GOLD[5] : '#FFFFFF'); cv.set(x, y + k, Math.abs(k) === n ? GOLD[5] : '#FFFFFF'); }
  // coroa com arabescos
  const crown = drawIcon(SHEET, 'crown', 72);
  const o = new Canvas(W, H); for (const s of [-1, 1]) { for (let i = 0; i < 96; i++) { const x = 210 + s * (40 + i), y = Math.round(23 + Math.sin(i / 13) * 3.2 * (1 - i / 130)); o.set(x, y, GOLD[5]); o.set(x, y + 1, GOLD[3]); if (i < 60) o.set(x, y + 2, GOLD[2]); } for (const [i, up] of [[14, -1], [30, 1], [46, -1], [62, 1], [78, -1]]) for (let a = 0; a < 6; a++) for (let t = 0; t < (a < 1 || a > 4 ? 1 : 2); t++) o.set(210 + s * (40 + i + a), 23 + Math.round(Math.sin(i / 13) * 3) + up * (a + t) + (up > 0 ? 2 : -1), GOLD[t ? 3 : up > 0 ? 4 : 5]); for (let d = -3; d <= 3; d++) for (let e = -3; e <= 3; e++) if (Math.abs(d) + Math.abs(e) <= 3) o.set(210 + s * 138 + d, 22 + e, d + e < 0 ? GOLD[5] : GOLD[2]); }
  o.outline(OUTLINE); const top = new Canvas(W, H).draw(o, 0, 0).draw(crown, 174, 0);
  // a coroa fica acima das letras: comprime so a area livre
  const out = new Canvas(W, 144); out.draw(cv, 0, 20); out.draw(top, 0, 0); save('ui/logo.png', out); return out;
}
export function buildCursors() { const res = {}; for (const id of ['cursor', 'cursor_attack', 'cursor_move']) { res[id] = drawIcon(SHEET, id, 24); save(`ui/${id}.png`, res[id].scale(2)); } return res; }

function plate(n, art, dx, dy) {
  const c = new Canvas(n, n), cut = Math.round(n / 10);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const a = Math.min(x, n - 1 - x), b = Math.min(y, n - 1 - y); if (a + b < cut) continue; const e = Math.min(a, b, Math.floor((a + b - cut) * 0.75)), k = x + y < n; c.set(x, y, e < 1 ? OUTLINE : n > 40 ? (e < 2 ? (k ? RAMP.gold[4] : RAMP.gold[2]) : e < 3 ? (k ? RAMP.gold[3] : RAMP.gold[1]) : e < 4 ? OUTLINE : null) : e < 2 ? (k ? RAMP.gold[3] : RAMP.gold[1]) : '#202B3D'); if (n > 40 && e >= 4) { const d = Math.hypot(x - n / 2, y - n * 0.42) / n, ray = Math.abs(Math.sin(Math.atan2(y - n * 0.42, x - n / 2) * 8)) > 0.6 ? 0.1 : 0, t = 1 - d * 1.7 + ray + (BAYER[y & 3][x & 3] - 0.5) * 0.18; c.set(x, y, t > 0.75 ? '#4A6488' : t > 0.55 ? '#38507A' : t > 0.35 ? '#2A3B5A' : t > 0.15 ? '#1F2B44' : '#172033'); } }
  return c.draw(art, dx, dy);
}
export function buildWindowIcon(crown16) {
  const art = drawIcon(SHEET, 'app', 64);
  const big = plate(64, art, 0, 0), small = plate(16, new Canvas(1, 1), 0, 0); small.draw(crown16, 0, 0);
  const icon = big.scale(4), dir = join(ROOT, 'client'); writeFileSync(join(dir, 'icon.png'), png(icon));
  const imgs = [small, small.scale(2), small.scale(3), big, big.scale(2), icon].map((c) => [c.w, png(c)]);
  const head = Buffer.alloc(6 + 16 * imgs.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(imgs.length, 4); let off = head.length;
  imgs.forEach(([n, b], i) => { const p = 6 + i * 16; head[p] = n & 255; head[p + 1] = n & 255; head.writeUInt16LE(1, p + 4); head.writeUInt16LE(32, p + 6); head.writeUInt32LE(b.length, p + 8); head.writeUInt32LE(off, p + 12); off += b.length; });
  writeFileSync(join(dir, 'icon.ico'), Buffer.concat([head, ...imgs.map((x) => x[1])])); return { big, small };
}
