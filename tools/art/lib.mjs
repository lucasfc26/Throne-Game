// Biblioteca minima de pixel art: tela RGBA, rampas, formas, sombreamento e gravacao de PNG. Sem dependencias.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const ASSETS = join(ROOT, 'client/assets');

export const hex = (h, a = 255) => { const n = parseInt(h.replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255, a]; };
export const OUTLINE = '#1A1420';
/** rampas escuro -> claro (5 tons) */
export const RAMP = {
  TEAM: ['#330033', '#660066', '#990099', '#CC00CC', '#FF00FF'],
  stone: ['#33363F', '#4F535C', '#6C7077', '#8E9194', '#B4B3AB'],
  stoneWarm: ['#3D3638', '#5C5350', '#7D7268', '#A19482', '#C7BBA0'],
  wood: ['#2B1C1C', '#452D25', '#65452F', '#8A6240', '#B08858'],
  thatch: ['#4A3422', '#74542C', '#A07A38', '#C9A24E', '#E6C978'],
  roofRed: ['#3A1A24', '#5E2529', '#8A3830', '#B0523A', '#D07A4E'],
  roofBlue: ['#1C2238', '#2A3654', '#3D5074', '#577096', '#7F9AB8'],
  iron: ['#23262F', '#3E434F', '#646B78', '#959DA8', '#D5DBDF'],
  gold: ['#4E2E1C', '#8A5524', '#C08530', '#E3B24A', '#FBE28C'],
  leather: ['#2C1B1A', '#4C2F25', '#724A33', '#986A47', '#BD9164'],
  skin: ['#5C3230', '#8E5341', '#BE7E5B', '#E0A97E', '#F4CDA4'],
  skinDark: ['#2E1A1C', '#4C2C28', '#6F4334', '#936047', '#B58261'],
  leaf: ['#16281F', '#24402E', '#386041', '#56834C', '#86A95A'],
  pine: ['#12242A', '#1C3A36', '#2A5546', '#437457', '#6F9A6C'],
  autumn: ['#3C1D1B', '#6B3020', '#9C5226', '#C98032', '#E7B355'],
  grass: ['#2B4430', '#3A5A38', '#4F7543', '#6C9150', '#93B164'],
  dirt: ['#33241F', '#4E382B', '#6E513A', '#8F6E4C', '#B29168'],
  sand: ['#6A4C34', '#94714A', '#BC9A62', '#DABD80', '#F0DBA6'],
  snow: ['#5A6B88', '#8096B0', '#AABDD0', '#D3E0E8', '#F6FAFA'],
  swamp: ['#1E2A26', '#2F3F32', '#48573B', '#667248', '#8C925C'],
  water: ['#1B2F4A', '#274766', '#345D83', '#4B7FA3', '#8DBCCB'],
  cloth: ['#4B4550', '#776E74', '#A59B95', '#CFC5B4', '#F0E8D4'],
  parchment: ['#6B4C32', '#9C774C', '#C9A978', '#E0CB9E', '#F1E5C6'],
  bone: ['#4A4148', '#7C7068', '#AFA38C', '#D9D0B4', '#F5F0DC'],
  fire: ['#5A1420', '#A82A22', '#E05A1E', '#F9A32B', '#FFEB8A'],
  magic: ['#221A4A', '#43308A', '#6E55C8', '#A690EE', '#E4DCFF'],
  blood: ['#3A0F18', '#651821', '#93262B', '#BF4038', '#DF7058'],
  goblin: ['#1D2B1C', '#33491F', '#547028', '#7D9A38', '#AFC45C'],
  orc: ['#1E2A24', '#33473A', '#4E6A50', '#718E68', '#9FB38A'],
  dragon: ['#2E0F1C', '#5A1822', '#8E2A28', '#C24C32', '#EA8A4A'],
  night: ['#0B0F18', '#151C2B', '#202B3D', '#303D50', '#4A5A70'],
};
export const rgb = (c) => (typeof c === 'string' ? hex(c) : c);

/** gerador deterministico: o mesmo nome sempre produz a mesma arte */
export function rng(seedText) {
  let h = 2166136261; for (const ch of String(seedText)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const f = () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1)); f.pick = (l) => l[Math.floor(f() * l.length)]; f.chance = (p) => f() < p;
  return f;
}
export const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]].map((r) => r.map((v) => (v + 0.5) / 16));

export class Canvas {
  constructor(w, h) { this.w = w; this.h = h; this.d = new Uint8ClampedArray(w * h * 4); }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { if (!this.in(x, y)) return [0, 0, 0, 0]; const i = (y * this.w + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2], this.d[i + 3]]; }
  alpha(x, y) { return this.in(x, y) ? this.d[(y * this.w + x) * 4 + 3] : 0; }
  /** substitui o pixel */
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (!this.in(x, y) || c == null) return this; const [r, g, b, a = 255] = rgb(c); const i = (y * this.w + x) * 4; this.d[i] = r; this.d[i + 1] = g; this.d[i + 2] = b; this.d[i + 3] = a; return this; }
  /** mistura com alfa */
  blend(x, y, c) { x = Math.round(x); y = Math.round(y); if (!this.in(x, y)) return this; const [r, g, b, a = 255] = rgb(c); if (a === 255) return this.set(x, y, c); if (!a) return this; const p = this.get(x, y), sa = a / 255, da = p[3] / 255, oa = sa + da * (1 - sa); return this.set(x, y, [(r * sa + p[0] * da * (1 - sa)) / oa, (g * sa + p[1] * da * (1 - sa)) / oa, (b * sa + p[2] * da * (1 - sa)) / oa, oa * 255]); }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); return this; }
  frame(x, y, w, h, c) { for (let i = 0; i < w; i++) { this.set(x + i, y, c); this.set(x + i, y + h - 1, c); } for (let j = 0; j < h; j++) { this.set(x, y + j, c); this.set(x + w - 1, y + j, c); } return this; }
  line(x0, y0, x1, y1, c, t = 1) { x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1); const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy; for (;;) { for (let a = 0; a < t; a++) for (let b = 0; b < t; b++) this.set(x0 + a, y0 + b, c); if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } } return this; }
  /** preenche elipse; fn(nx,ny,x,y) pode devolver a cor (nx,ny em -1..1) */
  ellipse(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) { const nx = (x - cx) / (rx + 0.01), ny = (y - cy) / (ry + 0.01); if (nx * nx + ny * ny <= 1) this.set(x, y, typeof c === 'function' ? c(nx, ny, x, y) : c); } return this; }
  /** esfera/volume sombreado com luz superior esquerda */
  ball(cx, cy, rx, ry, ramp, bias = 0) { return this.ellipse(cx, cy, rx, ry, (nx, ny) => ramp[Math.max(0, Math.min(4, Math.round(2.2 - (nx * 0.8 + ny * 1.1) * 1.7 + bias)))]); }
  poly(pts, c) { const ys = pts.map((p) => p[1]); for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) { const xs = []; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0)); } xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i]); x <= xs[i + 1]; x++) this.set(x, y, typeof c === 'function' ? c(x, y) : c); } return this; }
  /** desenho por texto: linhas de caracteres, mapa caractere -> cor ('.' e ' ' = transparente) */
  sprite(x, y, rows, map) { rows.forEach((r, j) => [...r].forEach((ch, i) => { if (ch !== '.' && ch !== ' ' && map[ch]) this.set(x + i, y + j, map[ch]); })); return this; }
  draw(src, dx, dy, o = {}) { const { sx = 0, sy = 0, w = src.w, h = src.h, flip = false } = o; dx = Math.round(dx); dy = Math.round(dy); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = src.get(sx + (flip ? w - 1 - i : i), sy + j); if (p[3]) this.blend(dx + i, dy + j, p); } return this; }
  /** contorno externo de 1px em volta de tudo que e opaco */
  outline(c = OUTLINE, diagonal = false) { const n = [[1, 0], [-1, 0], [0, 1], [0, -1], ...(diagonal ? [[1, 1], [-1, 1], [1, -1], [-1, -1]] : [])]; const hits = []; for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.alpha(x, y) < 128 && n.some(([a, b]) => this.alpha(x + a, y + b) >= 200)) hits.push([x, y]); for (const [x, y] of hits) this.set(x, y, c); return this; }
  /** sombra de contato desenhada ATRAS do que ja existe */
  shadow(cx, cy, rx, ry, a = 90) { const s = new Canvas(this.w, this.h).ellipse(cx, cy, rx, ry, [11, 15, 24, a]); for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) if (this.alpha(x, y) < 128 && s.alpha(x, y)) this.set(x, y, s.get(x, y)); return this; }
  dither(x, y, w, h, c1, c2, amount) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = typeof amount === 'function' ? amount(i, j) : amount; this.set(x + i, y + j, t > BAYER[(y + j) & 3][(x + i) & 3] ? c2 : c1); } return this; }
  clone() { const c = new Canvas(this.w, this.h); c.d.set(this.d); return c; }
  scale(k) { const c = new Canvas(this.w * k, this.h * k); for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) c.set(x, y, this.get(Math.floor(x / k), Math.floor(y / k))); return c; }
  map(fn) { const c = this.clone(); for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) { const p = this.get(x, y); if (p[3]) c.set(x, y, fn(p, x, y)); } return c; }
  /** substitui a rampa TEAM por uma cor, so para folhas de conferencia */
  tint(color = '#3E6FD9') { const t = hex(color), key = RAMP.TEAM.map((h) => hex(h)), k = [0.35, 0.6, 0.85, 1, 1.25]; return this.map((p) => { const i = key.findIndex((q) => q[0] === p[0] && q[1] === p[1] && q[2] === p[2]); return i < 0 ? p : [t[0] * k[i], t[1] * k[i], t[2] * k[i], p[3]]; }); }
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
export function png(cv) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(cv.w, 0); ihdr.writeUInt32BE(cv.h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((cv.w * 4 + 1) * cv.h); for (let y = 0; y < cv.h; y++) Buffer.from(cv.d.buffer, y * cv.w * 4, cv.w * 4).copy(raw, y * (cv.w * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
/** grava em client/assets/<rel> e devolve o caminho res:// */
export function save(rel, cv) { const f = join(ASSETS, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, png(cv)); return `res://assets/${rel}`; }
export function saveManifest(name, data) { const f = join(ASSETS, 'manifest', `${name}.json`); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, JSON.stringify(data, null, 1) + '\n'); }
/** folha de conferencia ampliada, fora do repositorio do jogo (.tools/preview) */
export function preview(name, cv, k = 4, bg = '#4F7543') { const b = new Canvas(cv.w, cv.h).rect(0, 0, cv.w, cv.h, bg).draw(cv, 0, 0); const f = join(ROOT, '.tools/preview', `${name}.png`); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, png(b.scale(k))); return f; }
