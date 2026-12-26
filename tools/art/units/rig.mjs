// Figura articulada: camadas indexadas, membros com IK, pecas em texto e composicao com oclusao entre partes.
import { Canvas, OUTLINE, RAMP } from '../lib.mjs';

export const R = {
  ...RAMP,
  hairBrown: ['#23161A', '#3F2621', '#61392A', '#865236', '#AD7648'],
  hairBlack: ['#14121C', '#221F2C', '#343244', '#4D4D62', '#70738A'],
  hairBlond: ['#54361F', '#8A5E2B', '#BD8B3E', '#E0B95C', '#F6DF95'],
  hairRed: ['#3B1518', '#6B261C', '#9E4222', '#C9652F', '#E8954E'],
  hairGrey: ['#3A3C48', '#5E616D', '#878A93', '#B3B5B7', '#DEDDD6'],
  hairWhite: ['#5C6070', '#8C90A0', '#B9BCC4', '#DEDFDF', '#F8F6EE'],
  skinPale: ['#6B3E3C', '#A5685A', '#D49A7E', '#F0C6A4', '#FBE3C8'],
  skinOlive: ['#46292A', '#744634', '#A26C48', '#C99767', '#E6BD8C'],
  steelBlue: ['#1B2233', '#334058', '#566883', '#8AA0B5', '#D2E2E8'],
  steelDark: ['#17171F', '#2A2C38', '#444855', '#6B707C', '#A5ABB1'],
  green: ['#17261E', '#27422C', '#3E6340', '#5E8650', '#8CAD68'],
  greenDark: ['#121E1E', '#1D322C', '#2D4A3A', '#456650', '#6C8A68'],
  burgundy: ['#260F1C', '#451A29', '#6B2734', '#923F41', '#B9665A'],
  navy: ['#131828', '#1F2A44', '#304163', '#4B6187', '#7B93B0'],
  purple: ['#211430', '#38224F', '#553674', '#7A549A', '#A985C0'],
  ochre: ['#3F2A1E', '#6B4726', '#9A6C32', '#C29447', '#E2BE72'],
  linen: ['#4F433F', '#7F6F61', '#AF9D84', '#D3C3A5', '#EEE4CB'],
  brown: ['#241819', '#3D2823', '#5B3D2F', '#7C5740', '#A27A58'],
  rust: ['#2E1A1B', '#50291F', '#7A3E26', '#A15A33', '#C5804D'],
  troll: ['#1F2733', '#33434A', '#50665F', '#758C74', '#A6B48C'],
  horseBay: ['#221416', '#3E211C', '#643626', '#8B5234', '#B4774B'],
  horseGrey: ['#34343F', '#565863', '#83868C', '#B0B2B0', '#DBD9CE'],
  horseBlack: ['#12111A', '#201E2A', '#33313F', '#4C4C5B', '#74778A'],
  horseWhite: ['#57586A', '#888A98', '#B9B9BD', '#DEDCD3', '#F7F3E6'],
};
export const INT = (h) => parseInt(h.slice(1), 16) + 0x1000000;
const LOOK = new Map();
for (const r of Object.values(R)) r.forEach((h, i) => { const k = INT(h); if (!LOOK.has(k)) LOOK.set(k, [r, i]); });
/** escurece n tons dentro da propria rampa */
const darkMemo = new Map();
export function darker(k, n = 1) { const m = k * 8 + n; let v = darkMemo.get(m); if (v === undefined) { const e = LOOK.get(k); v = e ? INT(e[0][Math.max(0, Math.min(4, e[1] - n))]) : k; darkMemo.set(m, v); } return v; }

/** letras -> tom. Rampas configuraveis por figura: S pele, A, B, C, H cabelo */
export const LETTERS = { S: 'abcde', I: '01234', T: 'pqrst', A: 'fghij', B: 'klmno', G: 'uvwxy', H: 'ABCDE', C: 'FGHIJ' };
export const palette = (ramps = {}) => {
  const src = { S: R.skin, I: R.iron, T: R.TEAM, A: R.leather, B: R.brown, G: R.gold, H: R.hairBrown, C: R.linen, ...ramps };
  const m = { '#': INT(OUTLINE), '@': INT('#241824'), '*': INT('#F8F6EE'), '!': INT('#C23A34'), '%': INT('#8C2A30') };
  for (const [k, l] of Object.entries(LETTERS)) [...l].forEach((ch, i) => { m[ch] = INT(src[k][i]); });
  return m;
};

export class Layer {
  constructor(w = 72, h = 72, ox = 36, oy = 58) { this.w = w; this.h = h; this.ox = ox; this.oy = oy; this.d = new Uint32Array(w * h); this.fx = []; this.bounds = null; }
  like() { const l = new Layer(this.w, this.h, this.ox, this.oy); l.bounds = this.bounds; return l; }
  px(x, y, c) { x = Math.round(x) + this.ox; y = Math.round(y) + this.oy; if (c && x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = typeof c === 'string' ? INT(c) : c; return this; }
  at(x, y) { x = Math.round(x) + this.ox; y = Math.round(y) + this.oy; return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; }
  erase(x, y) { x = Math.round(x) + this.ox; y = Math.round(y) + this.oy; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = 0; }
  /** compoe a parte por cima, escurecendo o entorno coberto (separa bracos, cabeca e tronco sem linha preta) */
  stamp(p, occ = 1) {
    const { w, h, d } = this, s = p.d;
    if (occ) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!d[i] || s[i]) continue;
      if ((x && s[i - 1]) || (y && s[i - w])) d[i] = darker(d[i], occ + 1);
      else if ((x < w - 1 && s[i + 1]) || (y < h - 1 && s[i + w])) d[i] = darker(d[i], occ);
    }
    for (let i = 0; i < d.length; i++) if (s[i]) d[i] = s[i];
    this.fx.push(...p.fx); return this;
  }
  /** linha limpa; uma cor por fileira ao longo do eixo menor */
  line(x0, y0, x1, y1, cols) {
    if (!Array.isArray(cols)) cols = [cols];
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), hor = Math.abs(x1 - x0) >= Math.abs(y1 - y0);
    for (let i = 0; i <= n; i++) { const t = n ? i / n : 0, x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t); cols.forEach((c, k) => { const cc = typeof c === 'function' ? c(t, i) : c; if (cc) this.px(hor ? x : x + k, hor ? y + k : y, cc); }); }
    return this;
  }
  /** capsula sombreada como cilindro/esfera; r pode variar (r0->r1) */
  limb(x0, y0, x1, y1, r0, r1, ramp, o = {}) {
    const { bias = 0, from = null } = o, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-6, m = Math.max(r0, r1) + 1;
    for (let y = Math.floor(Math.min(y0, y1) - m); y <= Math.max(y0, y1) + m; y++) for (let x = Math.floor(Math.min(x0, x1) - m); x <= Math.max(x0, x1) + m; x++) {
      const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / L2)), qx = x - (x0 + dx * t), qy = y - (y0 + dy * t), r = r0 + (r1 - r0) * t, dd = Math.hypot(qx, qy);
      if (dd > r) continue;
      const li = -(qx * 0.75 + qy * 0.65) / Math.max(r, 0.8), i = Math.max(0, Math.min(4, Math.round(2.15 + li * 1.5 + bias)));
      const rr = typeof ramp === 'function' ? ramp(t) : ramp; if (from !== null && t < from) continue; this.px(x, y, rr[i]);
    }
    return this;
  }
  /** tubo ao longo de uma polilinha [x,y,r]: pescocos, caudas e corpos; ventre em outra rampa e textura de escamas */
  tube(pts, ramp, o = {}) {
    const { belly = null, scales = 0, bias = 0, bellyAt = 0.35 } = o, seg = []; let acc = 0; for (let i = 0; i + 1 < pts.length; i++) { const [ax, ay, ar] = pts[i], [bx, by, br] = pts[i + 1], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 0.01; seg.push({ ax, ay, ar, br, dx, dy, l, s: acc }); acc += l; }
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), m = Math.max(...pts.map((p) => p[2])) + 1;
    for (let y = Math.floor(Math.min(...ys) - m); y <= Math.max(...ys) + m; y++) for (let x = Math.floor(Math.min(...xs) - m); x <= Math.max(...xs) + m; x++) {
      let best = 9, b = null; for (const g of seg) { const t = Math.max(0, Math.min(1, ((x - g.ax) * g.dx + (y - g.ay) * g.dy) / (g.l * g.l))), qx = x - g.ax - g.dx * t, qy = y - g.ay - g.dy * t, r = g.ar + (g.br - g.ar) * t, d = Math.hypot(qx, qy) / r; if (d < best) { best = d; b = [qx, qy, r, g.s + t * g.l, (g.dx * qy - g.dy * qx) / g.l / r]; } }
      if (best > 1) continue; const [qx, qy, r, s, sd] = b, li = -(qx * 0.55 + qy * 0.85) / r; let i = 2.1 + li * 1.6 + bias, rr = ramp;
      if (belly && sd > bellyAt) { rr = belly; i = 2.9 + li * 1.1 + bias - (Math.floor(s) % 3 === 0 ? 1.2 : 0) - (sd < bellyAt + 0.12 ? 0.8 : 0); } else if (scales && r > 2.5) { const u = Math.floor(s / 1.5), v = Math.floor((sd * r + 40) / 2 + (u % 2) * 0.5); if ((Math.floor(s) + Math.floor(sd * r + 40)) % 4 === 0 && (u + v) % 2 === 0) i -= scales; }
      this.px(x, y, rr[Math.max(0, Math.min(4, Math.round(i)))]);
    }
    return this;
  }
  ball(cx, cy, rx, ry, ramp, bias = 0) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const nx = (x - cx) / rx, ny = (y - cy) / ry; if (nx * nx + ny * ny <= 1.02) this.px(x, y, ramp[Math.max(0, Math.min(4, Math.round(2.1 - (nx * 0.75 + ny * 1.05) * 1.6 + bias)))]); } return this; }
  poly(pts, c) { const ys = pts.map((p) => p[1]); for (let y = Math.ceil(Math.min(...ys)); y <= Math.max(...ys); y++) { const xs = []; for (let i = 0; i < pts.length; i++) { const [xa, ya] = pts[i], [xb, yb] = pts[(i + 1) % pts.length]; if ((ya <= y && yb > y) || (yb <= y && ya > y)) xs.push(xa + ((y - ya) / (yb - ya)) * (xb - xa)); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.round(xs[i]); x <= Math.round(xs[i + 1]); x++) this.px(x, y, typeof c === 'function' ? c(x, y, (x - xs[i]) / Math.max(1, xs[i + 1] - xs[i])) : c); } return this; }
  /** peca em texto; ancora (ax,ay) cai em (x,y) */
  text(x, y, rows, pal, ax = 0, ay = 0, flip = false) { rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const c = pal[r[i]]; if (c) this.px(Math.round(x) + (flip ? ax - i : i - ax), Math.round(y) + j - ay, c); } }); return this; }
  move(dx, dy) { const o = this.like(); o.fx = this.fx.map((f) => ({ ...f, x: f.x + dx, y: f.y + dy })); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const v = this.d[y * this.w + x], a = x + dx, b = y + dy; if (v && a >= 0 && b >= 0 && a < this.w && b < this.h) o.d[b * this.w + a] = v; } return o; }
  /** rotacao estilo RotSprite (Scale2x x3 e reamostragem) em torno de (cx,cy) */
  rotate(deg, cx = 0, cy = 0) {
    if (!deg) return this; let s = this.d, w = this.w, h = this.h;
    for (let k = 0; k < 3; k++) { const n = new Uint32Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, P = s[i], A = y ? s[i - w] : 0, D = y < h - 1 ? s[i + w] : 0, C = x ? s[i - 1] : 0, B = x < w - 1 ? s[i + 1] : 0, j = y * 2 * w * 2 + x * 2; n[j] = C === A && C !== D && A !== B ? A : P; n[j + 1] = A === B && A !== C && B !== D ? B : P; n[j + w * 2] = D === C && D !== B && C !== A ? C : P; n[j + w * 2 + 1] = B === D && B !== A && D !== C ? D : P; } s = n; w *= 2; h *= 2; }
    const o = this.like(), a = (deg * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), X = cx + this.ox + 0.5, Y = cy + this.oy + 0.5;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const dx = x + 0.5 - X, dy = y + 0.5 - Y, sx = Math.floor((X + dx * co + dy * si) * 8), sy = Math.floor((Y - dx * si + dy * co) * 8); if (sx >= 0 && sy >= 0 && sx < w && sy < h) o.d[y * this.w + x] = s[sy * w + sx]; }
    return o;
  }
  /** converte em quadro final: contorno, efeitos sem contorno, sombra, recorte */
  frame(fw, fh, fx, fy, o = {}) {
    const { shadow = [1, 0, 8, 2], ground = 0, name = '', outline = true } = o, c = new Canvas(this.w, this.h);
    for (let i = 0; i < this.d.length; i++) if (this.d[i]) { const v = this.d[i]; c.d[i * 4] = (v >> 16) & 255; c.d[i * 4 + 1] = (v >> 8) & 255; c.d[i * 4 + 2] = v & 255; c.d[i * 4 + 3] = 255; }
    if (outline) c.outline();
    for (const f of this.fx) { const X = Math.round(f.x) + this.ox, Y = Math.round(f.y) + this.oy; if (c.alpha(X, Y) < 128) c.blend(X, Y, f.c); else if (!f.under && (f.c[3] ?? 255) >= 128) c.set(X, Y, [f.c[0], f.c[1], f.c[2], 255]); }
    if (shadow) c.shadow(this.ox + shadow[0], this.oy + shadow[1] + ground, shadow[2], shadow[3]);
    const out = new Canvas(fw, fh); let lost = 0;
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const X = x - this.ox + fx, Y = y - this.oy + fy, p = c.get(x, y); if (!p[3]) continue; if (out.in(X, Y)) out.set(X, Y, p); else if (p[3] === 255) lost++; }
    out.lost = lost; if (lost && process.env.ART_CLIP) console.log(`  corte ${name}: ${lost}px`);
    return out;
  }
}

export const rad = (d) => (d * Math.PI) / 180;
export const lerp = (a, b, t) => a + (b - a) * t;
/** articulacao intermediaria de dois ossos iguais; sinal define o lado da dobra */
export function ik(a, b, len, sign) { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 0.01, h = len / 2, k = Math.min(d / 2, h), o = Math.sqrt(Math.max(0, h * h - k * k)) * sign; return [a[0] + dx / 2 - (dy / d) * o, a[1] + dy / 2 + (dx / d) * o]; }

const REST = { hip: [0, -7], sh: [0, -14], hd: [0, 0], hN: [-5, -7], hF: [5, -8], wa: -80, fN: [-3, 0], fF: [2, 0], toeN: 0, toeF: 0, skirt: 0, cape: 0, rot: 0, dy: 0 };
export const pose = (o = {}) => ({ ...REST, ...o });

function leg(L, hip, foot, def, toe, far) {
  const { ramp = R.brown, boot = R.leather, r = 1.5, len = 7.4, bootFrom = 0.45, footLen = 2, knee = null } = def.leg ?? {}, b = far ? -1 : 0;
  const an = [foot[0], foot[1] - 1.2], k = ik(hip, an, len, -1);
  L.limb(hip[0], hip[1], k[0], k[1], r, r, ramp, { bias: b });
  L.limb(k[0], k[1], an[0], an[1], r, r * 0.92, (t) => (t > bootFrom ? boot : ramp), { bias: b });
  if (knee) L.px(k[0], k[1], knee[3 + b]);
  const fy = Math.round(foot[1]), x0 = Math.round(foot[0]) - 1;
  // pe: sola escura e peito iluminado; toe>0 levanta o calcanhar, toe<0 levanta a ponta
  for (let i = 0; i <= footLen + 1; i++) { const up = toe > 0 && i === 0 ? 1 : toe < 0 && i === footLen + 1 ? 1 : 0; L.px(x0 + i, fy - up, boot[Math.max(0, 1 + b)]); if (i <= footLen) L.px(x0 + i, fy - 1 - up, boot[(i < 2 ? 3 : 2) + b]); }
  return L;
}
function arm(L, s, h, def, far) {
  const a = { ramp: R.linen, fore: null, glove: R.skin, r: 1.45, len: 7.2, ...(def.arm ?? {}), ...((far ? def.armF : def.armN) ?? {}) }, b = far ? -0.7 : 0;
  const e = ik(s, h, a.len, a.bend ?? 1);
  L.limb(s[0], s[1], e[0], e[1], a.r + (a.puff ?? 0.1), a.r, a.ramp, { bias: b });
  L.limb(e[0], e[1], h[0], h[1], a.r, a.r * 0.85, a.fore ?? a.ramp, { bias: b });
  if (a.pauldron) L.ball(s[0], s[1], a.pauldronR ?? 2, (a.pauldronR ?? 2) * 0.95, a.pauldron, b + 0.3);
  const g = a.glove, hx = Math.round(h[0]), hy = Math.round(h[1]), t = far ? 2 : 3;
  L.px(hx, hy, g[t]); L.px(hx + 1, hy, g[t - 1]); L.px(hx, hy + 1, g[t - 1]); L.px(hx + 1, hy + 1, g[t - 2]); if (!far) L.px(hx, hy, g[t]);
  return L;
}
/** tronco em texto cisalhado entre ombro e quadril; a saia balanca */
function torso(L, def, p, pal) {
  if (def.torso.draw) return def.torso.draw(L, p, pal);
  const { rows, ax = 4, hipRow = 7 } = def.torso, dist = Math.max(3, Math.round(p.hip[1]) - Math.round(p.sh[1])), y0 = Math.round(p.sh[1]), tail = rows.length - 1 - hipRow;
  for (let j = 0; j <= dist + tail; j++) {
    const src = j <= dist ? Math.round((j / dist) * hipRow) : hipRow + j - dist, t = Math.min(1, j / dist), sway = j > dist ? ((j - dist) / Math.max(1, tail)) * p.skirt : 0;
    const x = Math.round(lerp(p.sh[0], p.hip[0], t) + sway), row = rows[src]; for (let i = 0; i < row.length; i++) { const c = pal[row[i]]; if (c) L.px(x + i - ax, y0 + j, c); }
  }
  return L;
}
export function cape(L, p, ramp, o = {}) {
  const { len = 13, w = 7, back = -1 } = o, sx = p.sh[0], sy = p.sh[1], sw = p.cape;
  for (let j = 0; j <= len; j++) { const t = j / len, off = back * (1 + t * 2.5) - sw * t * t * 1.0 + (p.hip[0] - sx) * Math.min(1, t * 1.6) * 0.6, ww = w * (0.75 + 0.45 * t), lift = Math.abs(sw) * t * t * 0.35, y = sy + j - lift; for (let i = 0; i <= ww; i++) { const u = i / ww, x = sx - ww * 0.62 + off + i, f = Math.sin(u * 7 + t * 2.2 + sw * 0.35); L.px(x, y, ramp[Math.max(0, Math.min(4, Math.round(1.9 + f * 0.9 - (u > 0.7 ? 0.7 : 0) + (t < 0.15 ? 0.6 : 0) - (j === len ? 1 : 0))))]); } }
  return L;
}
/** monta a figura inteira em uma camada (sem contorno) */
export function figure(def, p0, L = new Layer()) {
  const p = pose(p0), pal = def.pal ?? (def.pal = palette(def.ramps)), part = (fn, occ = 1) => { const q = L.like(); fn(q); L.stamp(q, occ); };
  const sw = def.shoulder ?? 3.2, hw = def.hipW ?? 1.6;
  const sN = [p.sh[0] - sw, p.sh[1] + 1.6], sF = [p.sh[0] + sw, p.sh[1] + 1.6], O = def.order ?? {};
  if (def.back) part((q) => def.back(q, p, pal), 0);
  if (def.cape && !p.noCape) part((q) => cape(q, p, def.cape.ramp, def.cape), 0);
  if (def.weapon && p.wBack && !p.noWeapon) part((q) => def.weapon(q, p.hN, p.wa, p), 0);
  if (!def.noLegs) { part((q) => leg(q, [p.hip[0] + hw, p.hip[1]], p.fF, def, p.toeF, true)); part((q) => leg(q, [p.hip[0] - hw, p.hip[1]], p.fN, def, p.toeN, false)); }
  if (p.farBack) part((q) => arm(q, sF, p.hF, def, true));
  part((q) => torso(q, def, p, pal));
  if (def.chest) part((q) => def.chest(q, p, pal), 0);
  if (!def.noHead && !p.headLast) head();
  if (p.nearFirst && !p.farBack) nearArm();
  if (!p.farBack) { if (def.off && p.offBack !== false) part((q) => def.off(q, p.hF, p, pal)); part((q) => arm(q, sF, p.hF, def, true)); }
  if (def.shield && !p.noShield) part((q) => def.shield(q, p.hF, p, pal));
  if (!p.nearFirst || p.farBack) nearArm();
  if (!def.noHead && p.headLast) head();
  if (def.front) part((q) => def.front(q, p, pal));
  function nearArm() { if (def.weapon && !p.wBack && !p.noWeapon) part((q) => def.weapon(q, p.hN, p.wa, p)); part((q) => arm(q, sN, p.hN, def, false)); }
  function head() { const h = def.head; part((q) => { const x = p.sh[0] + 0.5 + p.hd[0] + (h.dx ?? 0), y = p.sh[1] + p.hd[1] + (h.dy ?? 0); const rows = p.blink && h.blink ? h.blink : h.rows; q.text(x, y, rows, pal, h.ax ?? 4, rows.length - 1); if (h.extra) h.extra(q, x, y, p, pal); }, 1); }
  let out = L; if (p.rot) out = L.rotate(p.rot, p.pivot?.[0] ?? 0, p.pivot?.[1] ?? -1); if (p.dx || p.dy) out = out.move(Math.round(p.dx ?? 0), Math.round(p.dy ?? 0));
  return out;
}

/** rastro de golpe: varre da ponta anterior ate a atual em torno do ombro, afinando para tras */
export function trail(c, from, to, o = {}) {
  const { w = 4, cols = ['#F8F6EE', '#D5DBDF', '#AEB9C4'], cw = true, keep = 0.75 } = o, A = Math.atan2(from[1] - c[1], from[0] - c[0]), r0 = Math.hypot(from[0] - c[0], from[1] - c[1]), r1 = Math.hypot(to[0] - c[0], to[1] - c[1]);
  let B = Math.atan2(to[1] - c[1], to[0] - c[0]); if (cw) while (B < A) B += Math.PI * 2; else while (B > A) B -= Math.PI * 2;
  const f = new Map(), n = Math.ceil(Math.abs(B - A) * Math.max(r0, r1) * 2);
  for (let i = Math.floor(n * (1 - keep)); i <= n; i++) { const t = i / n, u = (t - (1 - keep)) / keep, a = lerp(A, B, t), r = lerp(r0, r1, t), th = Math.max(1, w * u); for (let k = 0; k < th; k += 0.6) { const x = Math.round(c[0] + Math.cos(a) * (r - k)), y = Math.round(c[1] + Math.sin(a) * (r - k)); f.set(x + ',' + y, { x, y, c: cols[Math.min(cols.length - 1, Math.floor((k / th) * 2) + (u < 0.35 ? 1 : 0))], under: true }); } }
  return [...f.values()];
}

export function sheet(frames, fw, fh) { const cols = Math.max(...frames.map((r) => r.length)), c = new Canvas(cols * fw, frames.length * fh); frames.forEach((r, j) => r.forEach((f, i) => c.draw(f, i * fw, j * fh))); return c; }
