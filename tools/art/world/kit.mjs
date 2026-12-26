// Kit de construcao do mundo: ruido, materiais (pedra, madeira, telha...), volumes (paredes, telhados, torres) e adereços.
import { Canvas, RAMP, OUTLINE, rng, hex } from '../lib.mjs';
export { Canvas, RAMP, OUTLINE, rng, hex };

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
export const mix = (c1, c2, t) => { const a = typeof c1 === 'string' ? hex(c1) : c1, b = typeof c2 === 'string' ? hex(c2) : c2; return [0, 1, 2].map((i) => Math.round(lerp(a[i], b[i], t))).concat(255); };
/** rampa misturada com uma cor (perspectiva atmosferica, luz noturna...) */
export const tintRamp = (r, c, t) => r.map((x) => mix(x, c, t));
export const seedOf = (s) => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
/** hash 2D estavel em 0..1 */
export const h2 = (x, y, s = 0) => { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2654435769); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
/** ruido de valor; px/py = periodo em celulas (0 = sem repeticao) */
export function vnoise(x, y, s = 0, px = 0, py = px) {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0), w = (v, p) => (p ? ((v % p) + p) % p : v);
  const a = h2(w(x0, px), w(y0, py), s), b = h2(w(x0 + 1, px), w(y0, py), s), c = h2(w(x0, px), w(y0 + 1, py), s), d = h2(w(x0 + 1, px), w(y0 + 1, py), s);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}
export const fbm = (x, y, s = 0, oct = 4, px = 0, py = px) => { let v = 0, a = 0.5, n = 0; for (let i = 0; i < oct; i++) { v += a * vnoise(x, y, s + i * 17, px, py); n += a; a *= 0.5; x *= 2; y *= 2; px *= 2; py *= 2; } return v / n; };
export const tone = (ramp, v) => ramp[v < 0 ? 0 : v > ramp.length - 1 ? ramp.length - 1 : Math.round(v)];

export const R = {
  ...RAMP,
  plaster: ['#5A4A4A', '#8C7766', '#BCA688', '#DCCBA8', '#F2E6C8'],
  brick: ['#3A1E22', '#5F3130', '#834638', '#A56247', '#C4835E'],
  marble: ['#5B5B70', '#8A8B9C', '#B6B7BF', '#DAD8D2', '#F8F3E4'],
  slate: ['#1D2030', '#2D3347', '#434B62', '#616B82', '#8791A3'],
  roofPurple: ['#22183E', '#382760', '#523C88', '#7359AE', '#9F87D2'],
  roofTeal: ['#12282E', '#1D4247', '#2E6260', '#4B867A', '#7FB296'],
  copper: ['#1C3634', '#2C5A52', '#43806F', '#6BA88D', '#A5D2AE'],
  rock: ['#2E2F3B', '#474A55', '#666A72', '#8A8D90', '#B3B2AA'],
  rockWarm: ['#33292D', '#524340', '#756256', '#9B8671', '#C2AE90'],
  darkstone: ['#1E1F2B', '#303340', '#474B57', '#636872', '#858A90'],
  glass: ['#2B1D2E', '#8E4A24', '#E08A2C', '#FFC850', '#FFEFA8'],
};

// ---------------------------------------------------------------- materiais
const rowCache = new Map();
/** alvenaria: devolve o desvio de tom do pixel */
export function masonry(x, y, s, bw = 5, bh = 3) {
  const r = Math.floor(y / bh), k = `${s}|${r}|${bw}`; let e = rowCache.get(k);
  if (!e) { e = []; let p = -24 - Math.floor(h2(r, 1, s) * bw), i = 0; while (p < 220) { e.push(p); p += Math.max(3, bw - 1 + Math.floor(h2(r, 7 + i++, s) * 3)); } rowCache.set(k, e); }
  let i = 0; while (i + 1 < e.length && e[i + 1] <= x) i++;
  const t = h2(i, r, s + 5), mort = x === e[i] || ((y % bh) + bh) % bh === bh - 1;
  if (mort) return h2(x, y, s + 9) < 0.8 ? -1 : -0.4;
  let d = t < 0.18 ? -0.7 : t > 0.8 ? 0.8 : 0; if (((y % bh) + bh) % bh === 0 && t > 0.45) d += 0.45; return d;
}
export const MAT = {
  stone: { ramp: R.stone, f: (x, y, s) => masonry(x, y, s) },
  stoneWarm: { ramp: R.stoneWarm, f: (x, y, s) => masonry(x, y, s) },
  bigstone: { ramp: R.stone, f: (x, y, s) => masonry(x, y, s, 7, 4) },
  marble: { ramp: R.marble, f: (x, y, s) => masonry(x, y, s, 7, 4) * 0.55 + 0.4 },
  darkstone: { ramp: R.darkstone, f: (x, y, s) => masonry(x, y, s) },
  brick: { ramp: R.brick, f: (x, y, s) => masonry(x, y, s, 4, 2) * 0.8 },
  plaster: { ramp: R.plaster, f: (x, y, s) => 0.45 + (vnoise(x / 4, y / 3, s) > 0.72 ? -0.7 : 0) },
  planks: { ramp: R.wood, f: (x, y, s) => { const b = Math.floor(x / 3), m = ((x % 3) + 3) % 3; if (m === 2) return -1.1; const g = h2(b, 3, s); return (g < 0.3 ? -0.5 : g > 0.75 ? 0.6 : 0) + (m === 0 ? 0.35 : 0) + (h2(b, Math.floor(y / 3), s + 2) > 0.86 ? -0.8 : 0); } },
  logs: { ramp: R.wood, f: (x, y, s) => { const m = ((y % 4) + 4) % 4; return [0.9, 0.2, -0.4, -1.4][m] + (h2(Math.floor(x / 4), Math.floor(y / 4), s) > 0.8 ? -0.6 : 0); } },
  thatch: { ramp: R.thatch, f: (x, y, s) => h2(x, Math.floor((y + h2(x, 0, s) * 3) / 3), s) * 1.6 - 0.8 },
};
const mat = (m) => (typeof m === 'string' ? MAT[m] : m);

/** pinta um retangulo de parede com luz da esquerda e sombra do beiral */
export function wall(c, x, y, w, h, m = 'stone', o = {}) {
  const { ramp, f } = mat(m), { seed = 1, base = 2.5, eave = 2, side = 0.9, foot = true, inside = null } = o, R0 = o.ramp || ramp;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (inside && !inside(x + i, y + j)) continue;
    let v = base + f(x + i, y + j, seed); if (j < eave) v -= 1.2 - j * 0.3; if (i === 0) v += 0.7; const q = i / w; v += 0.25 - q * side; if (i === w - 1) v -= 0.7; if (foot && j >= h - 1) v -= 0.8;
    c.set(x + i, y + j, tone(R0, v));
  }
  return c;
}
/** enxaimel: vigas sobre o reboco */
export function timber(c, x, y, w, h, o = {}) {
  const d = o.dark || R.wood[1], l = o.light || R.wood[2]; const V = (vx) => { for (let j = 0; j < h; j++) c.set(vx, y + j, j < 2 ? R.wood[0] : d); }, H = (hy) => { for (let i = 0; i < w; i++) c.set(x + i, hy, i < w * 0.5 ? l : d); };
  H(y + h - 1); if (o.mid) H(y + o.mid); H(y); V(x); V(x + w - 1); (o.posts || []).forEach((p) => V(x + p));
  (o.brace || []).forEach(([x0, y0, x1, y1]) => c.line(x + x0, y + y0, x + x1, y + y1, d)); return c;
}
const tileTone = (row, k, bright, s) => { const g = h2(k, row, s); return (g < 0.16 ? -0.7 : g > 0.84 ? 0.7 : 0) + bright; };
/** agua do telhado voltada para a frente, com fiadas de telhas. inset = quanto a cumeeira e mais estreita de cada lado */
export function roof(c, x, y, w, h, ramp = R.roofRed, o = {}) {
  const { inset = 0, rh = 3, tw = 3, seed = 3, thatch = false, base = 2.6, curve = 0 } = o; const inR = o.insetR ?? inset;
  for (let j = 0; j < h; j++) {
    const t = j / Math.max(1, h - 1), k = curve ? Math.pow(1 - t, 1 + curve) : 1 - t, xa = Math.round(x + inset * k), xb = Math.round(x + w - inR * k), row = Math.floor((h - 1 - j) / rh), m = (h - 1 - j) % rh;
    for (let i = xa; i < xb; i++) {
      const q = (i - xa) / Math.max(1, xb - xa); let v = base + 0.55 - q * 1.15 + (1 - t) * 0.5;
      if (thatch) v += MAT.thatch.f(i, j, seed) * 0.8 - (m === 0 && h2(i, row, seed) > 0.35 ? 0.8 : 0);
      else { const off = (row & 1) * Math.floor(tw / 2), mm = (((i + off) % tw) + tw) % tw; v += tileTone(row, Math.floor((i + off) / tw), 0, seed); if (m === 0) v -= 1.05; else if (mm === 0) v -= 0.55; else if (m === rh - 1) v += 0.35; }
      if (j === 0) v += 1.1; if (i === xa) v += 0.5; if (i === xb - 1) v -= 0.8; if (j === h - 1) v -= 0.7;
      c.set(i, y + j, tone(ramp, v));
    }
  }
  return c;
}
/** casa de empena frontal: duas aguas subindo para o fundo + fachada pentagonal. (x,by)=canto inferior esquerdo da fachada */
export function gable(c, x, by, w, wh, rh, depth, m = 'plaster', ramp = R.roofRed, o = {}) {
  const { over = 2, seed = 4, thatch = false } = o, cx = x + (w - 1) / 2, ye = by - wh, slope = (px) => ye - rh * (1 - Math.abs(px - cx) / (w / 2 + 0.01));
  wall(c, x, Math.floor(ye - rh), w, wh + rh + 1, m, { seed, eave: 0, ...o.wall, inside: (px, py) => py >= slope(px) - 0.2 && py <= by });
  for (let i = x; i < x + w; i++) for (let j = 0; j < 2; j++) c.set(i, Math.round(slope(i)) + j + 1, tone((o.wall?.ramp) || mat(m).ramp, 1.2 + j * 0.4));
  if (o.timber) { const T = o.timber === true ? {} : o.timber; timber(c, x, by - wh, w, wh + 1, { posts: [Math.floor(w / 2)], ...T }); }
  for (let i = x - over; i < x + w + over; i++) {
    const left = i < cx, y0 = Math.round(slope(i)), u = left ? i - (x - over) : x + w + over - 1 - i;
    for (let d = 0; d < depth; d++) {
      const row = Math.floor(u / 3), mm = u % 3, k = Math.floor((d + (row & 1)) / 3), g = tileTone(row, k + (left ? 0 : 50), 0, seed);
      let v = (left ? 3.1 : 1.6) + g; if (thatch) v = (left ? 3 : 1.7) + (h2(i, Math.floor(d / 2), seed) - 0.5) * 1.5 - (mm === 0 ? 0.5 : 0); else { if (mm === 0) v -= 0.95; else if ((d + (row & 1)) % 3 === 0) v -= 0.5; }
      if (d === depth - 1) v += 0.5; if (Math.abs(i - cx) < 1) v += 1; if (u === 0) v -= 0.6;
      c.set(i, y0 - d, tone(ramp, v));
    }
    const bb = o.barge || (thatch ? R.thatch : R.wood); c.set(i, y0, tone(bb, left ? 3.4 : 2.3)); c.set(i, y0 + 1, tone(bb, left ? 1.6 : 0.8));
  }
  return c;
}
const cyl = (nx) => 3.35 - 2.3 * Math.pow(Math.abs(nx + 0.38) / 1.38, 1.5) - (nx < -0.86 ? 0.9 : 0);
/** torre cilindrica; by = y da base no centro. topo: 'cren' | 'cone' | 'none' | 'dome' */
export function tower(c, cx, by, r, h, m = 'stone', o = {}) {
  const { ramp, f } = mat(m), { seed = 5, top = 'cren', roof: rr = R.roofBlue, roofH = r * 2.2, flare = 0, bias = 0 } = o, rp = o.ramp || ramp, sq = 0.3; const ty = by - h;
  for (let x = -Math.ceil(r + flare); x <= r + flare; x++) for (let j = 0; j <= h + r * sq; j++) {
    const rj = r + flare * Math.pow(clamp(j / h), 3); if (Math.abs(x) > rj) continue; const nx = x / (rj + 0.3), cv = Math.sqrt(Math.max(0, 1 - nx * nx)) * r * sq; if (j > h + cv) continue;
    let v = cyl(nx) - 0.5 + bias + f(Math.round(Math.asin(clamp(nx, -1, 1)) * r * 1.05) + 40, Math.round(ty + j - cv), seed) * 0.85; if (j < cv + 2) v -= 1.1; if (j > h + cv - 1.2) v -= 0.7; c.set(cx + x, ty + j, tone(rp, v));
  }
  if (o.bands) for (const b of o.bands) for (let x = -r; x <= r; x++) { const nx = x / (r + 0.3), cv = Math.sqrt(1 - nx * nx) * r * sq; c.set(cx + x, ty + b + cv, tone(rp, cyl(nx) + 0.6)); c.set(cx + x, ty + b + 1 + cv, tone(rp, cyl(nx) - 1.4)); }
  if (top === 'cren') crenRound(c, cx, ty, r + (o.lip ?? 1), rp, o);
  if (top === 'cone') cone(c, cx, ty + 1, r + (o.over ?? 2), roofH, rr, { seed, ...o.cone });
  if (top === 'dome') dome(c, cx, ty + 1, r + 1, o.domeH ?? r, rr);
  return c;
}
/** coroa de ameias redonda: piso visivel, parapeito frontal com merloes */
export function crenRound(c, cx, y, r, rp, o = {}) {
  const sq = 0.3, ph = o.ph ?? 3, mh = o.mh ?? 2, step = o.step ?? 3;
  for (let x = -r; x <= r; x++) { const nx = x / (r + 0.3), cv = Math.sqrt(1 - nx * nx) * r * sq; const back = Math.round(y - ph - cv), fr = Math.round(y - ph + cv);
    for (let j = back; j <= fr; j++) c.set(cx + x, j, tone(rp, nx < -0.3 ? 1.2 : 2));
    const mb = ((x + 60) % (step + 2)) < step - 1; if (mb) for (let j = 1; j <= mh; j++) c.set(cx + x, back - j, tone(rp, 1.7 - nx * 0.6)); c.set(cx + x, back, tone(rp, 2.6));
    for (let j = 0; j < ph + 1; j++) c.set(cx + x, fr + j, tone(rp, cyl(nx) + (j === 0 ? 0.7 : 0) - (j === ph ? 1.8 : 0)));
    const mf = ((x + 61) % (step + 1)) < step - 1; if (mf) for (let j = 1; j <= mh; j++) c.set(cx + x, fr - j, tone(rp, cyl(nx) + (j === mh ? 0.9 : 0.1))); }
  return c;
}
export function cone(c, cx, by, r, h, ramp, o = {}) {
  const { seed = 3, bend = 0.12, finial = true } = o; const rh = o.rh ?? 3;
  for (let j = 0; j <= h; j++) { const t = j / h, rr = r * (t - bend * Math.sin(t * Math.PI)), y = by - h + j; for (let x = -Math.floor(rr); x <= rr; x++) { const nx = x / (rr + 0.4), cv = Math.sqrt(Math.max(0, 1 - nx * nx)) * r * 0.26 * t, row = Math.floor((h - j) / rh), m = Math.floor(h - j) % rh, a = Math.floor(Math.asin(clamp(nx, -1, 1)) * r / 1.6 + (row & 1) * 0.5 + 20);
    let v = cyl(nx) - 0.35 + tileTone(row, a, 0, seed) * 0.8 - (m === 0 ? 0.95 : 0) + (m === rh - 1 ? 0.25 : 0); if (j > h - 1) v -= 0.6; c.set(cx + x, y + cv, tone(ramp, v)); } 
  }
  // fecha a barra curva inferior
  for (let x = -Math.floor(r); x <= r; x++) { const nx = x / (r + 0.4), cv = Math.sqrt(1 - nx * nx) * r * 0.26; for (let j = 0; j <= cv; j++) if (!c.alpha(cx + x, Math.round(by + j)) || j > 0) c.set(cx + x, by + j, tone(ramp, cyl(nx) - 0.9 - (j > cv - 1 ? 0.6 : 0))); }
  if (finial) { c.set(cx, by - h - 1, R.gold[3]); c.set(cx, by - h - 2, R.gold[4]); } return c;
}
export function dome(c, cx, by, r, h, ramp, o = {}) {
  for (let j = 0; j <= h; j++) { const t = 1 - j / h, rr = r * Math.sqrt(1 - t * t); for (let x = -Math.floor(rr); x <= rr; x++) { const nx = x / (rr + 0.4); let v = cyl(nx) + 0.4 - (j / h) * 0.9; const seg = Math.abs(((Math.asin(clamp(nx, -1, 1)) * 4 / Math.PI * 1.5) % 1)); if (seg < 0.16) v -= 0.8; if (nx > -0.55 && nx < -0.2 && t > 0.45 && t < 0.8) v += 0.9; c.set(cx + x, by - h + j, tone(ramp, v)); } }
  for (let x = -r; x <= r; x++) c.set(cx + x, by + 1, tone(R.gold, cyl(x / r) - 0.4)); if (o.finial !== false) { c.set(cx, by - h - 1, R.gold[3]); c.set(cx, by - h - 2, R.gold[3]); c.set(cx, by - h - 3, R.gold[4]); } return c;
}
/** parapeito reto com ameias, piso e merloes de tras. y = topo da parede */
export function cren(c, x, y, w, rp = R.stone, o = {}) {
  const { step = 3, gap = 2, mh = 2, ph = 2, floor = 3, lip = 1 } = o, a = x - lip, W = w + lip * 2; 
  if (floor) { for (let i = 0; i < W; i++) { for (let j = 0; j < floor; j++) c.set(a + i, y - ph - floor + j, tone(rp, 2.4 - (i < 3 ? 1.2 : 0) - (j === 0 ? 0.9 : 0))); if (i % (step + gap) < step) for (let j = 1; j <= mh; j++) c.set(a + i, y - ph - floor - j, tone(rp, 1.6)); } }
  for (let i = 0; i < W; i++) { for (let j = 0; j < ph + 1; j++) c.set(a + i, y - ph + j, tone(rp, 3 - (i / W) * 0.9 + (j === 0 ? 0.8 : 0) - (j === ph ? 1.6 : 0))); const k = i % (step + gap); if (k < step && a + i < x + w + lip) for (let j = 1; j <= mh; j++) c.set(a + i, y - ph - j, tone(rp, 3 - (i / W) * 0.9 + (j === mh ? 0.9 : 0) + (k === 0 ? 0.4 : 0) - (k === step - 1 ? 0.9 : 0))); }
  return c;
}
/** torre quadrada com face lateral escura */
export function sqTower(c, x, by, w, h, m = 'stone', o = {}) {
  const { side = 3, top = 'cren', seed = 6 } = o, rp = o.ramp || mat(m).ramp; wall(c, x, by - h, w - side, h, m, { seed, ramp: rp, eave: 2, ...o.wall }); wall(c, x + w - side, by - h, side, h, m, { seed: seed + 1, ramp: rp, base: 1.3, eave: 2 });
  if (top === 'cren') cren(c, x, by - h, w, rp, o.cren); if (top === 'pyr') roof(c, x - 2, by - h - (o.roofH ?? w), w + 4, (o.roofH ?? w) + 1, o.roof || R.roofBlue, { inset: Math.floor(w / 2) + 1, seed, curve: o.curve ?? 0.25 }); return c;
}

// ---------------------------------------------------------------- detalhes
export function door(c, x, by, w, h, o = {}) {
  const rp = o.ramp || R.wood, fr = o.frame || R.stoneWarm; for (let i = -1; i <= w; i++) for (let j = 0; j <= h; j++) { const top = j === h, sd = i < 0 || i === w; if (o.arch !== false && top && (i < 0 || i === w || (w > 3 && (i === 0 || i === w - 1) && false))) continue; if (top || sd) c.set(x + i, by - j, tone(fr, top ? 3.4 : i < 0 ? 3 : 1.6)); }
  for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) { if (o.arch !== false && j === h - 1 && w > 3 && (i === 0 || i === w - 1)) { c.set(x + i, by - j, tone(fr, 2.8)); continue; } c.set(x + i, by - j, o.open ? (o.glow ? tone(R.glass, 1 + (h - j) / h * 2.4) : '#1E1420') : tone(rp, (i % 2 ? 1.4 : 2.3) - (j === h - 1 ? 0.8 : 0) + (i === 0 ? 0.4 : 0))); }
  if (!o.open) { c.set(x + w - 2, by - Math.floor(h / 2), R.gold[3]); if (o.iron) for (let i = 0; i < w; i++) { c.set(x + i, by - 1, R.iron[2]); c.set(x + i, by - h + 2, R.iron[2]); } } return c;
}
/** janela com luz quente; o.arch arredonda o topo */
export function win(c, x, y, w = 2, h = 3, o = {}) {
  const fr = o.frame || R.wood[0], g = o.glass || R.glass; for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) c.set(x + i, y + j, o.dark ? tone(R.slate, 1 + (i === 0 && j === 0 ? 2 : 0)) : tone(g, 3.4 - j * (2 / h) + (i === 0 ? 0.3 : -0.2)));
  for (let i = -1; i <= w; i++) { if (!(o.arch && (i < 0 || i === w))) c.set(x + i, y - 1, fr); c.set(x + i, y + h, o.sill || R.wood[3]); } for (let j = 0; j < h; j++) { c.set(x - 1, y + j, fr); c.set(x + w, y + j, fr); }
  if (o.bar && w >= 3) for (let j = 0; j < h; j++) c.set(x + (w >> 1), y + j, fr); if (o.bar && h >= 4) for (let i = 0; i < w; i++) c.set(x + i, y + (h >> 1), fr); return c;
}
export const slit = (c, x, y, h = 3) => { for (let j = 0; j < h; j++) c.set(x, y + j, '#17131F'); c.set(x + 1, y + 1, R.stone[4]); return c; };
const WAVE = [[0, 0, 1, 1, 0, -1], [0, 1, 1, 0, -1, 0], [0, 1, 0, -1, 0, 1], [0, 0, -1, 0, 1, 1]];
/** bandeira ao vento presa no topo do mastro (x,y). len para a direita */
export function flag(c, x, y, f, o = {}) {
  const { len = 7, h = 4, pole = 6, swallow = true, dir = 1 } = o; y = Math.max(2, y); for (let j = -1; j < pole; j++) c.set(x, y + j, j < 1 ? R.gold[3] : R.wood[2]); 
  for (let i = 1; i <= len; i++) { const w = WAVE[f & 3][i % 6], dy = i < 2 ? 0 : w; for (let j = 0; j < h; j++) { if (swallow && i > len - 2 && j > 0 && j < h - 1) continue; const s = WAVE[f & 3][(i + 1) % 6] - w; c.set(x + i * dir, y + j + dy, RAMP.TEAM[clamp(3 - (j === h - 1 ? 1 : 0) + (s < 0 ? -1 : s > 0 ? 1 : 0) + (j === 0 ? 0 : 0), 0, 4)]); } } return c;
}
/** estandarte pendurado */
export function banner(c, x, y, w = 4, h = 8, f = 0, o = {}) {
  for (let i = -1; i <= w; i++) c.set(x + i, y - 1, R.gold[i < w / 2 ? 3 : 2]); for (let i = 0; i < w; i++) { const e = o.point === false ? 0 : Math.abs(i - (w - 1) / 2) < 1 ? 1 : i === 0 || i === w - 1 ? -1 : 0; for (let j = 0; j < h + e; j++) c.set(x + i, y + j, RAMP.TEAM[clamp((i === 0 ? 4 : i === w - 1 ? 1 : (i + (j >> 2) + f) % 3 === 0 ? 2 : 3) - (j === 0 ? 1 : 0), 0, 4)]); }
  if (o.mark !== false && w >= 4) { const mx = x + (w >> 1), my = y + Math.floor(h * 0.4); c.set(mx - 1, my, R.gold[4]); c.set(mx, my, R.gold[3]); c.set(mx - 1, my + 1, R.gold[3]); c.set(mx, my + 1, R.gold[2]); } return c;
}
/** coluna de fumaca em laco de 4 quadros */
export function smoke(c, x, y, f, o = {}) {
  const { n = 3, col = [200, 196, 200], drift = 1.6, rise = 5, a = 150, size = 1 } = o; for (let i = n * 4 - 1; i >= 0; i--) { if (i % 4 !== f % 4) continue; const t = (i + 0.5) / (n * 4), px = x + t * n * drift + Math.sin(i * 1.1) * 0.9, py = y - t * n * rise, r = (0.9 + t * 2.1) * size, al = a * (1 - t * 0.85); c.ellipse(px, py, r, r * 0.85, (nx, ny) => [...col.map((v) => clamp(v * (nx + ny < 0.2 ? 1 : 0.78), 0, 255)), al]); } return c;
}
export function flame(c, x, y, f, h = 5, w = 3) {
  for (let j = 0; j < h; j++) { const t = j / h, rr = (w / 2) * Math.pow(1 - t, 0.8) + 0.2, dx = Math.sin(f * 1.57 + j * 0.9) * t * 1.4; for (let i = -Math.ceil(rr); i <= rr; i++) if (Math.abs(i) <= rr) c.set(x + i + dx, y - j, tone(R.fire, 4.4 - Math.abs(i) / (rr + 0.2) * 1.5 - t * 2)); } return c;
}
/** halo de luz em degraus */
export function glow(c, x, y, r, col = [255, 176, 64], a = 70) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const d = Math.hypot(i, j * 1.15) / r; if (d < 1) { const k = d < 0.35 ? 1 : d < 0.65 ? 0.6 : 0.28; c.blend(x + i, y + j, [...col, a * k]); } } return c; }
export function barrel(c, x, by, o = {}) { const rp = R.wood; for (let j = 0; j < 5; j++) for (let i = 0; i < 4; i++) c.set(x + i, by - j, j === 1 || j === 3 ? tone(R.iron, i === 0 ? 3 : i === 3 ? 1 : 2) : tone(rp, i === 0 ? 3 : i === 1 ? 4 : i === 2 ? 2.4 : 1)); c.set(x + 1, by - 4, rp[1]); c.set(x + 2, by - 4, rp[1]); c.set(x, by - 4, rp[3]); c.set(x + 3, by - 4, rp[2]); return c; }
export function crate(c, x, by, s = 5) { for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const e = i === 0 || j === 0 || i === s - 1 || j === s - 1; c.set(x + i, by - j, tone(R.wood, e ? (i === 0 || j === s - 1 ? 4 : 2) : i + j === s - 1 ? 3 : 1.4)); } return c; }
export function sack(c, x, by, rp = R.parchment) { c.sprite(x, by - 3, ['.cd.', 'bcdb', 'cdcb', 'bccb'], { b: rp[1], c: rp[2], d: rp[3] }); return c; }
export function bush(c, cx, cy, rx, ry, rp = R.leaf, s = 1) { c.ellipse(cx, cy, rx, ry, (nx, ny, x, y) => tone(rp, 2.3 - nx * 0.8 - ny * 1.4 + (h2(x, y, s) - 0.5) * 1.6)); return c; }
export function logsPile(c, x, by, n = 3, len = 7) { for (let k = 0; k < n; k++) for (let i = 0; i < n - k; i++) { const lx = x + i * 4 + k * 2, ly = by - 1 - k * 3; for (let j = 0; j < 3; j++) for (let q = 0; q < 4; q++) c.set(lx + q, ly - j + 1, tone(R.wood, q === 3 ? 0.6 : 1.4)); c.set(lx, ly, R.wood[4]); c.set(lx + 1, ly, R.wood[3]); c.set(lx + 1, ly - 1, R.wood[4]); c.set(lx + 2, ly, R.wood[4]); c.set(lx + 1, ly + 1, R.wood[2]); c.set(lx, ly - 1, R.wood[3]); c.set(lx + 2, ly - 1, R.wood[3]); c.set(lx, ly + 1, R.wood[2]); c.set(lx + 2, ly + 1, R.wood[2]); } return c; }
export function hay(c, x, by, w = 7, h = 5) { c.ellipse(x + w / 2, by - h * 0.4 + 0.5, w / 2, h * 0.62, (nx, ny, px, py) => (py > by ? null : tone(R.thatch, 2.8 - nx - ny * 1.2 + (h2(px, py, 3) - 0.5) * 1.6))); return c; }
export function fence(c, x, by, w, o = {}) { const rp = R.wood, st = o.step ?? 5; for (let i = 0; i < w; i++) { c.set(x + i, by - 1, rp[2]); c.set(x + i, by - 3, rp[3]); if (i % st === 0 || i === w - 1) for (let j = 0; j < 5; j++) c.set(x + i, by - j, tone(rp, j === 4 ? 4 : 2.4)); } return c; }
export function rubble(c, x, by, w, n, rp = R.stone, s = 1) { const r = rng('rub' + s + x); for (let i = 0; i < n; i++) { const rx = x + r() * w, rr = 0.8 + r() * 1.7; c.ellipse(rx, by - rr * 0.6 - r() * 1.5, rr, rr * 0.75, (nx, ny) => tone(rp, 2.4 - nx - ny * 1.4)); } return c; }

// ---------------------------------------------------------------- composicao
/** desenha um volume com contorno interno so onde ha algo atras (o contorno externo vem no final) */
export function vol(c, fn, col = '#2A2130') { const t = new Canvas(c.w, c.h); fn(t); const o = t.clone().outline(col); for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) if (t.alpha(x, y) < 128 && o.alpha(x, y) >= 200 && c.alpha(x, y) >= 200) c.set(x, y, col); return c.draw(t, 0, 0); }
/** sombra projetada para tras e para a direita a partir da silhueta */
export function castShadow(dst, src, by, o = {}) {
  const { kx = 0.42, ky = 0.16, max = 9, a = 90 } = o, s = new Canvas(src.w, src.h);
  for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) if (src.alpha(x, y) > 200) { const h = Math.max(0, by - y), d = Math.min(max, h * kx); for (const e of [0, 0.5]) s.set(Math.floor(x + d + e), Math.round(by - Math.min(h * ky, max * 0.5) + 0.6), [11, 15, 24, a]); if (h < 2) s.set(x, y + 1, [11, 15, 24, a]); }
  // fecha furos horizontais
  for (let y = 0; y < s.h; y++) for (let x = 1; x < s.w - 1; x++) if (!s.alpha(x, y) && s.alpha(x - 1, y) && s.alpha(x + 1, y)) s.set(x, y, [11, 15, 24, a]);
  return dst.draw(s, 0, 0);
}
/** mancha de chao irregular sob a construcao */
export function pad(c, cx, cy, rx, ry, rp = R.dirt, s = 1, o = {}) {
  for (let y = Math.floor(cy - ry - 1); y <= cy + ry + 1; y++) for (let x = Math.floor(cx - rx - 1); x <= cx + rx + 1; x++) { const d = Math.hypot((x - cx) / rx, (y - cy) / ry) + (vnoise(x / 2.2, y / 1.6, s) - 0.5) * 0.4; if (d > 1) continue; const n = vnoise(x / 3, y / 2, s + 3); let v = 2.4 + (n - 0.5) * 1.6 + (h2(x, y, s) > 0.93 ? 1 : 0); if (d > 0.88) v -= 0.8; if (o.cobble) v = 2.5 + masonry(x + (y >> 1), y, s, 3, 2) * 0.8; c.set(x, y, tone(rp, v)); } return c;
}
