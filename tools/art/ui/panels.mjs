// Molduras em nove partes. Texturas com periodo 32 alinhado as margens, para ladrilhar sem emenda.
import { Canvas, OUTLINE, RAMP, rng, save, saveManifest } from '../lib.mjs';

const N = RAMP.night, W = RAMP.wood, I = RAMP.iron, G = RAMP.gold, S = RAMP.stone, P = RAMP.parchment, R = RAMP.blood;
const SLATE = ['#111724', '#1A2333', '#202B3D', '#29364A', '#33425A'];
const mod = (a, n) => ((a % n) + n) % n;
export const out = {};
const add = (id, cv, margin, tile = false, extra = {}) => { out[id] = { cv, margin, tile, ...extra }; return cv; };
/** campo periodico de valores 0..1 */
function field(seed, pw = 32, ph = 32) { const r = rng(seed), t = Array.from({ length: pw * ph }, () => r()); return (x, y) => t[mod(y, ph) * pw + mod(x, pw)]; }
/** riscos horizontais periodicos (veios): devolve -1, 0 ou 1 */
function grain(seed, pw, ph, amount) { const r = rng(seed), t = new Int8Array(pw * ph); for (let i = 0; i < amount; i++) { const y = r.int(0, ph - 1), x = r.int(0, pw - 1), l = r.int(4, 13), v = r.chance(0.62) ? -1 : 1; for (let k = 0; k < l; k++) t[y * pw + mod(x + k, pw)] = v; } return (x, y) => t[mod(y, ph) * pw + mod(x, pw)]; }
const cutCorners = (cv, n = 1) => { for (let i = 0; i < n; i++) for (let j = 0; j < n - i; j++) for (const [x, y] of [[i, j], [cv.w - 1 - i, j], [i, cv.h - 1 - j], [cv.w - 1 - i, cv.h - 1 - j]]) cv.set(x, y, [0, 0, 0, 0]); return cv; };
/** espelha um canto desenhado no superior esquerdo para os quatro, mantendo a luz de cima/esquerda via recolor opcional */
const corners = (cv, fn) => { for (const fx of [0, 1]) for (const fy of [0, 1]) fn((x, y, c) => cv.set(fx ? cv.w - 1 - x : x, fy ? cv.h - 1 - y : y, c), fx, fy); };

/** viga de madeira: t = 0..th-1 atravessa a espessura, u corre ao longo */
function beam(cv, th, seed) {
  const g = grain(seed, 32, 16, 26), w = cv.w, h = cv.h, tone = [0, 3, 2, 2, 1, 2, 2, 1, 1, 0];
  const px = (x, y, u, t, lit) => { let k = tone[Math.min(tone.length - 1, Math.round((t / (th - 1)) * (tone.length - 1)))]; if (!lit) k = [0, 1, 2, 2, 1, 2, 2, 3, 1, 0][Math.min(9, Math.round((t / (th - 1)) * 9))]; if (t > 1 && t < th - 2) k = Math.max(0, Math.min(4, k + g(u, t))); cv.set(x, y, W[k]); };
  for (let t = 0; t < th; t++) {
    for (let x = t; x < w - t; x++) { px(x, t, x, t, true); px(x, h - 1 - t, x + 11, t, false); }
    for (let y = t; y < h - t; y++) { px(t, y, y + 5, t, true); px(w - 1 - t, y, y + 21, t, false); }
  }
  cv.frame(0, 0, w, h, OUTLINE);
}
/** cantoneira de ferro rebitada */
function bracket(cv, size, leg, fancy = true) {
  corners(cv, (p, fx, fy) => {
    const lit = (a) => (a ? 3 : 2);
    for (let a = 0; a < size; a++) for (let b = 0; b < leg; b++) {
      const end = a >= size - 2 && (b === 0 || b === leg - 1); if (end) continue;
      const edge = b === 0 || b === leg - 1 || a === size - 1;
      p(a, b, edge ? OUTLINE : I[b === 1 ? lit(!fy) : b === leg - 2 ? 1 : 2]);
      p(b, a, edge ? OUTLINE : I[b === 1 ? lit(!fx) : b === leg - 2 ? 1 : 2]);
    }
    for (let a = 1; a < leg - 1; a++) for (let b = 1; b < leg - 1; b++) p(a, b, I[a + b < leg - 1 ? 3 : 2]);
    p(0, 0, [0, 0, 0, 0]); p(1, 0, OUTLINE); p(0, 1, OUTLINE); p(1, 1, I[3]);
    const rivet = (x, y) => { p(x, y, fx || fy ? I[3] : I[4]); p(x + 1, y, I[3]); p(x, y + 1, I[1]); p(x + 1, y + 1, I[0]); };
    const m = Math.floor(leg / 2) - 1; rivet(m, m); rivet(size - 5, m); rivet(m, size - 5);
    if (fancy) { p(leg - 1, leg - 1, OUTLINE); p(leg, leg, I[1]); p(leg, leg - 1, I[2]); p(leg - 1, leg, I[2]); p(leg + 1, leg - 1, OUTLINE); p(leg - 1, leg + 1, OUTLINE); p(leg + 1, leg, OUTLINE); p(leg, leg + 1, OUTLINE); p(leg - 1, leg - 1, I[2]); }
  });
}
/** losango de ouro com brilho */
function stud(cv, cx, cy, r = 2, ramp = G) { for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.abs(x) + Math.abs(y); if (d === r + 1) cv.set(cx + x, cy + y, OUTLINE); else if (d <= r) cv.set(cx + x, cy + y, ramp[x + y < 0 ? 4 : x + y === 0 ? 3 : 1]); } return cv; }

function slateFill(cv, seed, base = 2) { const f = field(seed), g = grain(`${seed}g`, 32, 32, 9); for (let y = 0; y < cv.h; y++) for (let x = 0; x < cv.w; x++) { const v = f(x, y), k = g(x, y); cv.set(x, y, v < 0.035 ? '#1C2637' : v > 0.975 || k > 0 ? '#243044' : k < 0 ? '#1D2738' : SLATE[base]); } return cv; }

function panelWood() {
  const cv = new Canvas(64, 64), g = grain('pw-c', 32, 16, 9), base = '#2C2127', dark = '#261C22', light = '#33272B', seam = '#1C141B';
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const k = g(x + (mod(y, 32) >> 4) * 13, y), s = mod(y, 16); cv.set(x, y, s === 15 ? seam : s === 0 ? light : k < 0 ? dark : k > 0 ? '#30252A' : base); }
  beam(cv, 10, 'pw');
  // rebaixo: sombra projetada pela viga em cima e a esquerda, filete claro embaixo e a direita
  for (let i = 9; i < 55; i++) { cv.set(i, 9, OUTLINE); cv.set(9, i, OUTLINE); cv.set(i, 54, OUTLINE); cv.set(54, i, OUTLINE); }
  for (let i = 10; i < 54; i++) { cv.set(i, 10, '#1A1319'); cv.set(i, 11, '#211820'); cv.set(10, i, '#1A1319'); if (i > 10) cv.set(11, i, '#241B21'); }
  // sulco entalhado no meio da viga
  for (let i = 12; i < 52; i++) { cv.set(i, 4, W[0]); cv.set(i, 5, W[3]); cv.set(i, 58, W[0]); cv.set(i, 59, W[3]); cv.set(4, i, W[0]); cv.set(5, i, W[3]); cv.set(58, i, W[0]); cv.set(59, i, W[3]); }
  bracket(cv, 16, 9);
  return add('panel_wood', cv, [16, 16, 16, 16], true, { content: [14, 14, 14, 14] });
}
function panelStone() {
  const cv = slateFill(new Canvas(64, 64), 'ps'), f = field('ps-b');
  // moldura cinzelada: 6px em blocos de 16
  for (let t = 0; t < 7; t++) for (let i = t; i < 64 - t; i++) {
    const tone = (lit, u, joint) => { let k = t === 0 ? -1 : t === 1 ? (lit ? 3 : 1) : t === 5 ? (lit ? 1 : 3) : t === 6 ? -1 : 2; if (k > 0 && joint) k = t === 1 && lit ? 2 : 0; else if (k === 2 && f(u, t + (lit ? 0 : 9)) < 0.14) k = 1; else if (k === 2 && f(u, t + 5) > 0.9) k = 3; return k; };
    const c = (k) => (k < 0 ? OUTLINE : ['#262C38', '#3A4250', '#4C5563', '#69727F', '#8E959C'][k]);
    const jx = mod(i, 32) === 0 || mod(i, 32) === 18, jy = mod(i, 32) === 8 || mod(i, 32) === 24;
    cv.set(i, t, c(tone(true, i, jx))); cv.set(i, 63 - t, c(tone(false, i + 7, jx)));
    cv.set(t, i, c(tone(true, i + 13, jy))); cv.set(63 - t, i, c(tone(false, i + 19, jy)));
  }
  for (let i = 7; i < 57; i++) { cv.set(i, 7, '#151C2A'); cv.set(7, i, '#151C2A'); if (i > 7) { cv.set(i, 56, SLATE[3]); cv.set(56, i, SLATE[3]); } }
  // incrustacao de ouro nos cantos
  corners(cv, (p, fx, fy) => {
    for (let i = 2; i < 14; i++) for (let t = 2; t < 5; t++) { const e = i === 13; const k = e ? 1 : t === 2 ? 3 : t === 3 ? 2 : 1; p(i, t, G[k]); p(t, i, G[k]); }
    for (let i = 14; i < 15; i++) for (let t = 2; t < 5; t++) { p(i, t, OUTLINE); p(t, i, OUTLINE); }
    for (let a = 2; a < 7; a++) for (let b = 2; b < 7; b++) p(a, b, a + b > 9 ? G[1] : G[2]);
    for (let a = 2; a < 7; a++) { p(a, 2, G[3]); p(2, a, G[3]); }
    // gema central em losango
    const gem = [[4, 3, 4], [3, 4, 3], [4, 4, 2], [5, 4, 1], [4, 5, 1]]; for (const [x, y, k] of gem) p(x, y, ['#3A0F18', '#651821', '#93262B', '#BF4038', '#F0A080'][k]);
    p(2, 2, G[4]); p(3, 2, G[4]); if (!fx || !fy) p(2, 3, G[4]);
    for (let a = 7; a < 10; a++) { p(a, 7, a === 9 ? OUTLINE : G[1]); p(7, a, a === 9 ? OUTLINE : G[1]); } p(8, 8, OUTLINE); p(7, 7, G[2]);
  });
  cutCorners(cv, 1);
  return add('panel_stone', cv, [16, 16, 16, 16], true, { content: [12, 12, 12, 12] });
}
function panelParchment() {
  const cv = new Canvas(64, 64), f = field('pp'), g = grain('pp-g', 32, 32, 14), r = rng('pp-e');
  // recorte irregular periodico (0..2px) com dentes ocasionais
  const wave = (s) => { const q = rng(s), t = []; let v = 1; for (let i = 0; i < 32; i++) { if (q.chance(0.4)) v = Math.max(0, Math.min(2, v + q.pick([-1, 1]))); t.push(v); } if (Math.abs(t[31] - t[0]) > 1) t[31] = 1; return (i) => t[mod(i, 32)]; };
  const [wt, wb, wl, wr] = ['a', 'b2', 'c', 'd4'].map((s) => wave(`pp${s}`));
  const depth = (x, y) => Math.min(y - 1 - wt(x), 62 - wb(x) - y, x - 1 - wl(y), 62 - wr(y) - x);
  const notch = [[31, 1, 3], [1, 29, 2], [62, 40, 3], [22, 62, 2]];
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    let d = depth(x, y); const cx = Math.min(x, 63 - x), cy = Math.min(y, 63 - y); if (cx + cy < 6) d = Math.min(d, cx + cy - 5);
    for (const [nx, ny, nr] of notch) if (nx !== 31 && ny !== 29) { const q = Math.abs(x - nx) + Math.abs(y - ny); void q; void nr; }
    if (d < 0) continue;
    const v = f(x, y), k = g(x, y); let c;
    if (d === 0) c = P[1]; else if (d === 1) c = '#B8935F'; else if (d === 2) c = v < 0.5 ? P[2] : '#D6B987'; else if (d === 3) c = v < 0.35 ? '#D6B987' : P[3]; else if (d <= 5) c = v < 0.2 ? '#D9C08F' : '#E5D2A6';
    else c = v < 0.02 ? '#DCC696' : k < 0 ? '#E6D5AB' : k > 0 ? '#EFE2C0' : '#EADBB4';
    cv.set(x, y, c);
  }
  // cantos enrolados: dobra superior direita e inferior esquerda
  const curl = (flip) => { const p = (x, y, c) => (flip ? cv.set(63 - x, 63 - y, c) : cv.set(x, y, c)); for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const x = 63 - i, y = j, s = i + j; if (s < 9) p(x, y, [0, 0, 0, 0]); } for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) { const s = i + j, x = 63 - i, y = j; if (s >= 9 && i <= 10 && j <= 10 && s < 15 && i >= 2 && j >= 2) p(x, y, s === 9 ? P[0] : s === 10 ? P[4] : s === 11 ? '#F8F0DA' : s === 12 ? P[3] : s === 13 ? P[2] : P[1]); } };
  curl(false); curl(true); void r;
  const o = new Canvas(64, 64).draw(cv, 0, 0).outline('#3B2820');
  return add('panel_parchment', o, [16, 16, 16, 16], true, { content: [12, 11, 12, 11] });
}
function simple(id, w, h, m, spec) {
  const { outline = OUTLINE, rim, top, left, bottom, right, fill, cut = 1, inner } = spec, cv = new Canvas(w, h).rect(0, 0, w, h, fill).frame(0, 0, w, h, outline);
  if (rim) cv.frame(1, 1, w - 2, h - 2, rim); const o = rim ? 2 : 1;
  if (inner) cv.frame(o, o, w - o * 2, h - o * 2, inner); const q = o + (inner ? 1 : 0);
  for (let x = q; x < w - q; x++) { if (top) cv.set(x, q, top); if (bottom) cv.set(x, h - 1 - q, bottom); }
  for (let y = q; y < h - q; y++) { if (left) cv.set(q, y, left); if (right) cv.set(w - 1 - q, y, right); }
  cutCorners(cv, cut); if (rim && cut) for (const [x, y] of [[1, 1], [w - 2, 1], [1, h - 2], [w - 2, h - 2]]) cv.set(x, y, outline);
  return add(id, cv, m, false, spec.extra);
}

/** placa de botao: aro + corpo abaulado + labio inferior de 2px; pressionado desce 1px e perde o labio */
function button(kind, state) {
  const w = 32, h = 24, cv = new Canvas(w, h);
  const K = {
    normal: { rim: [I[1], I[2], I[3]], body: ['#1C2534', '#2B384C', '#364660', '#44587A', '#5F779C'] },
    primary: { rim: [G[1], G[2], G[4]], body: [G[0], '#A8701F', '#D2973A', '#E8B650', '#FBE28C'] },
    danger: { rim: [G[1], G[2], G[3]], body: ['#3A0F18', '#651821', '#93262B', '#B23A36', '#DF7058'] },
    flat: { rim: [N[2], N[3], N[4]], body: ['#111724', '#1A2333', '#243044', '#2F3E56', '#3E506E'] },
  }[kind];
  if (kind === 'flat' && (state === 'normal' || state === 'disabled')) return add(`button_${kind}_${state}`, cv, [8, 8, 8, 9], false, { content: [8, 4, 8, 5] });
  let { rim, body } = K; const down = state === 'pressed' ? 1 : 0;
  if (state === 'disabled') { rim = ['#2A303B', '#363D49', '#434B57']; body = ['#171D29', '#222A37', '#29323F', '#2F3946', '#38424F']; }
  const b = state === 'hover' ? 1 : state === 'pressed' ? -1 : 0, tone = (k) => body[Math.max(0, Math.min(4, k + b))];
  const y0 = down, y1 = h - 1 - (down ? 0 : 0), lip = down ? 1 : 3; // lip = linhas entre a face e a borda inferior
  cv.rect(0, y0, w, y1 - y0 + 1, OUTLINE);
  // labio
  cv.rect(1, y1 - lip, w - 2, lip, body[0]); if (!down) cv.rect(1, y1 - lip + 0, w - 2, 1, OUTLINE);
  const fy0 = y0 + 1, fy1 = y1 - lip - 1; // face
  cv.rect(1, fy0, w - 2, fy1 - fy0 + 1, rim[1]);
  for (let x = 1; x < w - 1; x++) { cv.set(x, fy0, down ? rim[0] : rim[2]); cv.set(x, fy1, down ? rim[1] : rim[0]); }
  for (let y = fy0; y <= fy1; y++) { cv.set(1, y, down ? rim[0] : rim[1]); cv.set(w - 2, y, rim[0]); }
  cv.set(1, fy0, down ? rim[0] : rim[2]);
  const cx0 = 2, cw = w - 4, cy0 = fy0 + 1, cy1 = fy1 - 1;
  for (let y = cy0; y <= cy1; y++) for (let x = cx0; x < cx0 + cw; x++) { let k = 2; const t = y - cy0, u = cy1 - y; if (down) k = t === 0 ? 0 : t === 1 ? 1 : 2; else k = t === 0 ? 4 : t <= 3 ? 3 : u === 0 ? 1 : 2; if (t === 0 && !down && (x === cx0 || x === cx0 + cw - 1)) k = 3; if ((x === cx0 || x === cx0 + cw - 1) && k === 2) k = down ? 1 : x === cx0 ? 3 : 1; cv.set(x, y, tone(k)); }
  // rebites nos cantos da face
  if (state !== 'disabled') for (const x of [3, w - 5]) { const ry = cy0 + 1; void ry; const yy = Math.round((cy0 + cy1) / 2); cv.set(x, yy, rim[2]); cv.set(x + 1, yy, rim[1]); cv.set(x, yy + 1, rim[1]); cv.set(x + 1, yy + 1, rim[0]); }
  // cantos chanfrados
  for (const [x, y] of [[0, y0], [w - 1, y0], [0, y1], [w - 1, y1]]) cv.set(x, y, [0, 0, 0, 0]);
  for (const [x, y] of [[1, y0 + 1], [w - 2, y0 + 1], [1, y1 - 1], [w - 2, y1 - 1]]) cv.set(x, y, OUTLINE);
  return add(`button_${kind}_${state}`, cv, [8, 9, 8, 9], false, { content: [9, 4 + down, 9, 6 - down] });
}
function ribbon(id, C) {
  // fita com pontas em cauda de andorinha dobradas atras do corpo
  const w = 96, h = 32, cv = new Canvas(w, h), tail = (x, y, c) => { cv.set(x, y, c); cv.set(w - 1 - x, y, c); };
  for (let y = 9; y < 31; y++) { const notch = Math.max(0, 7 - Math.abs(y - 19.5) * 0.75); for (let x = Math.round(notch); x < 20; x++) tail(x, y, y === 9 ? C[2] : y > 28 ? C[0] : x > 15 ? C[0] : y === 12 || y === 27 ? G[1] : C[1]); }
  for (let j = 0; j < 5; j++) for (let x = 14 + j; x < 20; x++) tail(x, 26 + j, j === 4 ? C[0] : '#22101A');
  for (let y = 1; y < 27; y++) for (let x = 14; x < w - 14; x++) { const e = Math.min(x - 14, w - 15 - x), trim = { 3: G[4], 4: G[2], 23: G[3], 24: G[1] }[y]; let c = trim ?? (y === 1 ? C[4] : y > 24 ? C[1] : y > 19 ? C[2] : C[3]); if (e === 0) c = C[4]; else if (e === 1 && !trim) c = y > 19 ? C[2] : C[3]; cv.set(x, y, c); }
  const o = cv.outline(OUTLINE); for (let y = 6; y < 27; y++) { o.set(13, y, OUTLINE); o.set(w - 14, y, OUTLINE); }
  for (let x = 14; x < w - 14; x++) o.set(x, 27, OUTLINE);
  stud(o, 21, 14, 3); stud(o, w - 22, 14, 3);
  return add(id, o, [28, 19, 28, 10], false, { content: [28, 2, 28, 7] });
}
function tab(active) {
  const w = 32, h = 24, cv = new Canvas(w, h), y0 = active ? 0 : 3, F = active ? SLATE[2] : '#182030';
  for (let y = y0; y < h; y++) for (let x = 0; x < w; x++) { const e = Math.min(x, w - 1 - x), t = y - y0; if (e + t < 3) continue; const edge = t === 0 || e === 0 || e + t === 3; cv.set(x, y, edge ? OUTLINE : t === 1 || e + t === 4 ? (active ? G[4] : I[1]) : t === 2 && active ? G[2] : e === 1 ? (active ? (x < 9 ? G[3] : G[1]) : x < 9 ? I[1] : N[2]) : t === (active ? 3 : 2) ? (active ? SLATE[4] : SLATE[2]) : t <= 6 && active ? SLATE[3] : F); }
  if (!active) { cv.rect(0, h - 2, w, 1, '#111724'); cv.rect(0, h - 1, w, 1, OUTLINE); }
  return add(active ? 'tab_active' : 'tab', cv, [8, 9, 8, 4], false, { content: [9, active ? 5 : 7, 9, 4] });
}
function slot(active) {
  const w = 28, cv = new Canvas(w, w).rect(0, 0, w, w, '#141B29'); cv.frame(0, 0, w, w, OUTLINE);
  const rim = active ? [G[4], G[2], G[1]] : [I[2], I[1], I[0]];
  for (let i = 1; i < w - 1; i++) { cv.set(i, 1, rim[0]); cv.set(1, i, rim[0]); cv.set(i, w - 2, rim[2]); cv.set(w - 2, i, rim[2]); }
  for (let i = 2; i < w - 2; i++) { cv.set(i, 2, rim[1]); cv.set(2, i, rim[1]); cv.set(i, w - 3, rim[1]); cv.set(w - 3, i, rim[1]); }
  cv.frame(3, 3, w - 6, w - 6, '#0B0F18'); for (let i = 4; i < w - 4; i++) { cv.set(i, 4, '#0F1521'); cv.set(4, i, '#0F1521'); cv.set(i, w - 5, active ? '#3A3228' : '#1E2838'); cv.set(w - 5, i, active ? '#3A3228' : '#1E2838'); }
  corners(cv, (p) => { p(0, 0, [0, 0, 0, 0]); p(1, 1, OUTLINE); p(2, 2, rim[0]); p(3, 3, rim[1]); if (active) { p(4, 4, G[1]); p(3, 4, G[2]); p(4, 3, G[2]); } });
  return add(active ? 'slot_active' : 'slot', cv, [7, 7, 7, 7], false, { content: [4, 4, 4, 4] });
}
function hud(id, bottom) {
  const w = 64, h = 40, cv = slateFill(new Canvas(w, h), 'hud', 2), y = (v) => (bottom ? h - 1 - v : v);
  for (let x = 0; x < w; x++) {
    cv.set(x, y(0), bottom ? '#111724' : SLATE[4]); cv.set(x, y(1), bottom ? SLATE[1] : SLATE[3]);
    const g = mod(x, 16);
    // friso: madeira entalhada + filete de ouro voltado para o mapa
    const rows = [[h - 1, OUTLINE], [h - 2, bottom ? G[4] : G[1]], [h - 3, bottom ? G[2] : G[3]], [h - 4, OUTLINE], [h - 5, W[1]], [h - 6, g === 0 ? W[0] : W[2]], [h - 7, g === 0 ? W[0] : g < 3 ? W[4] : W[3]], [h - 8, OUTLINE], [h - 9, '#161E2C']];
    for (const [v, c] of rows) cv.set(x, y(v), c);
    if (bottom && g !== 0) { cv.set(x, y(h - 5), W[3]); cv.set(x, y(h - 7), W[1]); }
    if (g === 8) { cv.set(x, y(h - 6), I[3]); cv.set(x, y(h - 5), bottom ? I[4] : I[0]); cv.set(x, y(h - 7), bottom ? I[0] : I[4]); }
  }
  add(id, cv, bottom ? [0, 12, 0, 6] : [0, 6, 0, 12], true, { content: bottom ? [6, 11, 6, 4] : [6, 4, 6, 11] });
}
function hudSide() {
  const w = 40, h = 64, cv = slateFill(new Canvas(w, h), 'hud', 2);
  for (let i = 0; i < h; i++) { const g = mod(i, 16); [[w - 1, OUTLINE], [w - 2, G[1]], [w - 3, G[3]], [w - 4, OUTLINE], [w - 5, W[1]], [w - 6, g === 0 ? W[0] : W[2]], [w - 7, g === 0 ? W[0] : W[3]], [w - 8, OUTLINE], [w - 9, '#161E2C'], [0, SLATE[3]]].forEach(([x, c]) => cv.set(x, i, c)); if (g === 8) { cv.set(w - 6, i, I[3]); cv.set(w - 7, i, I[4]); cv.set(w - 5, i, I[0]); } }
  add('hud_side', cv, [4, 0, 12, 0], true, { content: [4, 6, 11, 6] });
}
function notification() {
  const w = 64, h = 32, cv = new Canvas(w, h), f = field('nt');
  for (let y = 3; y < h - 3; y++) for (let x = 6; x < w - 6; x++) { const t = Math.min(y - 3, h - 4 - y), e = Math.min(x - 6, w - 7 - x); cv.set(x, y, t === 0 ? P[1] : t === 1 ? P[2] : e < 6 ? [P[1], P[1], P[2], P[2], '#D6B987', P[3]][e] : f(x, y) < 0.03 ? '#DCC696' : t === 2 ? P[3] : '#EADBB4'); }
  // rolos verticais com pomos de madeira
  for (const s of [0, 1]) { const p = (x, y, c) => cv.set(s ? w - 9 + x : 2 + x, y, c); const tone = [P[1], P[3], P[4], P[3], P[2], P[1], P[0]]; for (let y = 2; y < h - 2; y++) tone.forEach((c, x) => p(x, y, y === 2 || y === h - 3 ? P[0] : c)); for (const [y, k] of [[0, 3], [1, 2], [h - 2, 2], [h - 1, 1]]) for (let x = 2; x < 5; x++) p(x, y, W[x === 2 ? Math.min(4, k + 1) : x === 4 ? Math.max(0, k - 1) : k]); }
  const o = new Canvas(w + 2, h + 2).draw(cv, 1, 1).outline('#2A1C1C');
  add('notification', o, [14, 8, 14, 8], false, { content: [14, 6, 14, 6] });
}
function small() {
  // rolagem
  const tr = new Canvas(10, 24).rect(0, 0, 10, 24, '#121927').frame(0, 0, 10, 24, OUTLINE); for (let y = 1; y < 23; y++) { tr.set(1, y, '#0B0F18'); tr.set(8, y, SLATE[3]); } cutCorners(tr); add('scrollbar_track', tr, [3, 4, 3, 4]);
  for (const [id, k] of [['scrollbar_grabber', 0], ['scrollbar_grabber_hover', 1]]) { const c = new Canvas(10, 24), T = k ? [G[1], G[2], G[3], G[4]] : [G[0], G[1], G[2], G[3]]; c.rect(0, 0, 10, 24, OUTLINE); for (let y = 1; y < 23; y++) for (let x = 1; x < 9; x++) c.set(x, y, y === 1 || x === 1 ? T[3] : y === 22 || x === 8 ? T[0] : x > 5 ? T[1] : T[2]); cutCorners(c); for (const y of [5, 16]) { c.rect(3, y, 4, 1, T[0]); c.rect(3, y + 1, 4, 1, T[3]); } add(id, c, [4, 9, 4, 9]); }
  // slider
  const st = new Canvas(24, 8).rect(0, 0, 24, 8, '#121927').frame(0, 0, 24, 8, OUTLINE).rect(1, 1, 22, 1, '#0B0F18').rect(1, 6, 22, 1, SLATE[4]); cutCorners(st); add('slider_track', st, [4, 3, 4, 3]);
  const sf = new Canvas(24, 8).rect(0, 0, 24, 8, G[2]).frame(0, 0, 24, 8, OUTLINE).rect(1, 1, 22, 1, G[4]).rect(1, 2, 22, 1, G[3]).rect(1, 6, 22, 1, G[1]); cutCorners(sf); add('slider_fill', sf, [4, 3, 4, 3]);
  for (const [id, T] of [['slider_knob', I], ['slider_knob_hover', G]]) { const c = new Canvas(14, 16); const s = ['....oooooo....', '..oo444433oo..', '.o4433333322o.', '.o4333333221o.', 'o433333332221o', 'o4333ryyr2221o', 'o433ryggor221o', 'o433yggGor221o', 'o333ygGGor221o', 'o333rooorr211o', 'o3332rrrr2111o', '.o3222222211o.', '.o2222222111o.', '..oo221111oo..', '....oooooo....'].map((r) => r); c.sprite(0, 0, s, { o: OUTLINE, 4: T[4], 3: T[3], 2: T[2], 1: T[1], r: T[0], y: '#F0A080', g: '#BF4038', G: '#93262B' }); add(id, c, [0, 0, 0, 0], false, { fixed: true }); }
  // progresso: moldura vazada por cima do trilho escuro; preenchimento claro para receber cor por modulate
  const pf = new Canvas(24, 12).rect(0, 0, 24, 12, '#0F1521').frame(0, 0, 24, 12, OUTLINE); for (let x = 1; x < 23; x++) { pf.set(x, 1, I[2]); pf.set(x, 10, I[1]); pf.set(x, 2, '#0B0F18'); pf.set(x, 9, '#1E2838'); } for (let y = 1; y < 11; y++) { pf.set(1, y, I[2]); pf.set(22, y, I[1]); } for (let y = 2; y < 10; y++) { pf.set(2, y, '#0B0F18'); } cutCorners(pf); corners(pf, (p) => { p(1, 1, I[3]); }); add('progress_frame', pf, [4, 4, 4, 4], false, { content: [2, 2, 2, 2] });
  const fl = new Canvas(12, 8); for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) fl.set(x, y, y === 0 ? '#FFFFFF' : y === 1 ? '#EDEDED' : y < 5 ? '#D4D4D4' : y === 5 ? '#B4B4B8' : y === 6 ? '#8C8C94' : '#686874'); for (let y = 0; y < 8; y++) fl.set(11, y, y < 4 ? '#FFFFFF' : '#C4C4C8'); add('progress_fill', fl, [2, 3, 2, 3]);
  // caixas de marcar
  for (const on of [0, 1]) for (const [suf, rim] of [['', [I[3], I[1]]], ['_hover', [G[4], G[2]]]]) { const c = new Canvas(16, 16).rect(1, 1, 14, 14, '#121927').frame(1, 1, 14, 14, OUTLINE); for (let i = 2; i < 14; i++) { c.set(i, 2, rim[0]); c.set(2, i, rim[0]); c.set(i, 13, rim[1]); c.set(13, i, rim[1]); } c.rect(3, 3, 10, 10, '#0F1521').rect(4, 4, 9, 9, '#19212F'); c.set(1, 1, [0, 0, 0, 0]).set(14, 1, [0, 0, 0, 0]).set(1, 14, [0, 0, 0, 0]).set(14, 14, [0, 0, 0, 0]); if (on) c.sprite(3, 0, ['...........oo', '..........o4o', '.........o43o', '........o432o', '.oo....o432o.', 'o43o..o432o..', 'o343oo432o...', '.o34343 2o...'.replace(' ', '2'), '..o33432o....', '...o332o.....', '....o2o......', '.....o.......'], { o: OUTLINE, 4: G[4], 3: G[3], 2: G[1] }); add(`checkbox_${on ? 'on' : 'off'}${suf}`, c, [0, 0, 0, 0], false, { fixed: true }); }
  // separadores
  const sp = new Canvas(48, 7); sp.rect(8, 3, 32, 1, G[2]).rect(8, 4, 32, 1, G[0]); for (const s of [0, 1]) { const p = (x, y, c) => sp.set(s ? 47 - x : x, y, c); p(1, 3, G[0]); p(2, 3, G[1]); p(3, 3, G[1]); [[5, 1], [4, 2], [6, 2], [3, 3], [7, 3], [4, 4], [6, 4], [5, 5]].forEach(([x, y]) => p(x, y, G[1])); p(5, 2, G[4]); p(4, 3, G[4]); p(5, 3, G[3]); p(6, 3, G[2]); p(5, 4, G[2]); p(4, 4, G[1]); p(8, 3, G[2]); }
  add('separator', sp, [9, 0, 9, 0]);
  const sv = new Canvas(3, 24); for (let y = 0; y < 24; y++) { sv.set(0, y, OUTLINE); sv.set(1, y, y < 2 || y > 21 ? N[2] : I[1]); sv.set(2, y, SLATE[1]); } add('separator_v', sv, [0, 4, 0, 4]);
  // medalhao numerico
  const bd = new Canvas(14, 14).ellipse(6.5, 6.5, 6.5, 6.5, OUTLINE).ellipse(6.5, 6.5, 5.5, 5.5, (nx, ny) => (nx + ny < -0.6 ? R[4] : nx + ny > 0.8 ? R[1] : R[3])).ellipse(6.5, 6.5, 4, 4, R[2]); add('badge', bd, [6, 6, 6, 6]);
}
function frames() {
  const cv = new Canvas(32, 32), T = (lit, t) => [OUTLINE, lit ? G[4] : G[2], lit ? G[2] : G[1], G[0], OUTLINE][t];
  for (let t = 0; t < 5; t++) for (let i = t; i < 32 - t; i++) { cv.set(i, t, T(true, t)); cv.set(t, i, T(true, t)); cv.set(i, 31 - t, T(false, t)); cv.set(31 - t, i, T(false, t)); }
  cutCorners(cv, 1); corners(cv, (p) => { for (let a = 1; a < 7; a++) for (let b = 1; b < 7; b++) if (a + b < 9) p(a, b, a + b === 8 ? OUTLINE : a === 1 || b === 1 ? G[4] : a + b === 7 ? G[1] : G[2]); p(1, 1, OUTLINE); p(3, 3, R[4]); p(4, 3, R[3]); p(3, 4, R[3]); p(4, 4, R[1]); });
  add('frame_gold', cv, [9, 9, 9, 9], false, { content: [5, 5, 5, 5] });
}

/** extra: imagens avulsas (logo, cursores) que entram no manifesto sem margem */
export function buildPanels(extra = {}) {
  panelWood(); panelStone(); panelParchment();
  simple('panel_dark', 24, 24, [6, 6, 6, 6], { fill: '#19212F', outline: '#101623', top: '#131A27', left: '#131A27', bottom: '#2B384C', right: '#232E40', extra: { content: [6, 6, 6, 6] } });
  simple('tooltip', 24, 24, [6, 6, 6, 6], { fill: '#141A27', rim: G[2], inner: '#0B0F18', extra: { content: [8, 6, 8, 6] } });
  corners(out.tooltip.cv, (p) => { p(2, 2, G[3]); p(1, 2, G[4]); p(2, 1, G[4]); p(3, 3, G[1]); });
  for (const [id, rim, b] of [['input_field', '#3E434F', '#29364A'], ['input_focus', G[2], '#4E3A26']]) simple(id, 24, 24, [6, 6, 6, 6], { fill: '#111724', rim, top: '#0B0F18', left: '#0B0F18', bottom: b, extra: { content: [7, 4, 7, 4] } });
  ribbon('title_ribbon', ['#3A0F18', '#5A1720', '#7C2228', '#9A3032', '#C25A48']); ribbon('title_ribbon_team', RAMP.TEAM);
  for (const k of ['normal', 'primary', 'danger', 'flat']) for (const s of ['normal', 'hover', 'pressed', 'disabled']) button(k, s);
  tab(false); tab(true); slot(false); slot(true); hud('hud_top', false); hud('hud_bottom', true); hudSide(); notification(); small(); frames();
  const man = {}; for (const [id, e] of Object.entries(out)) { const file = save(`ui/${id}.png`, e.cv); man[id] = { file, x: 0, y: 0, w: e.cv.w, h: e.cv.h, margin: e.margin, content: e.content ?? e.margin, tile: e.tile }; }
  for (const [id, [cv, info = {}]] of Object.entries(extra)) man[id] = { file: `res://assets/ui/${id}.png`, x: 0, y: 0, w: cv.w, h: cv.h, ...info };
  saveManifest('ui', man); return out;
}
/** desenha a moldura no tamanho pedido, como o StyleBoxTexture do Godot (tile ou stretch) */
export function nine(dst, id, x, y, w, h) {
  const { cv, margin: [l, t, r, b], tile } = out[id], sw = cv.w - l - r, sh = cv.h - t - b;
  const at = (p, len, src, a, z, mid) => (p < a ? p : p >= len - z ? src - (len - p) : a + (tile ? (p - a) % mid : Math.floor(((p - a) * mid) / Math.max(1, len - a - z))));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const c = cv.get(at(i, w, cv.w, l, r, sw), at(j, h, cv.h, t, b, sh)); if (c[3]) dst.blend(x + i, y + j, c); }
  return dst;
}
