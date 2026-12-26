// Mini-linguagem de icones: cada letra e um material; luz e sombra saem automaticamente da borda de cada regiao.
// "=id [rampa dos digitos 1-5] [tamanho]"; "@b" nova camada (contornada sobre a anterior); "@e c cx cy rx ry" elipse; "@l c x0 y0 x1 y1 [esp]" linha;
// "@r c x y w h" retangulo; "@p c x,y x,y ..." poligono; "@m" espelha a metade esquerda; "@t x y" posiciona as linhas seguintes; "@n" camada sem contorno; "@use id [dx dy]" repete outro icone.
// Linhas soltas: desenho centrado. "." vazio, "_" apaga, "o" contorno, "*" branco, maiuscula = um tom mais claro, "-" antes nao existe: use digitos para tons exatos.
import { Canvas, OUTLINE, RAMP } from '../lib.mjs';
export const MAT = {
  g: RAMP.gold, s: RAMP.iron, w: RAMP.wood, l: RAMP.leather, r: ['#3F0F1A', '#74202A', '#B03034', '#DB5344', '#F5946E'], b: ['#1B2650', '#2B4684', '#3F6FB8', '#6C9EDB', '#B4D7F2'],
  e: ['#173322', '#2A5A33', '#448545', '#74B255', '#BADB7C'], k: RAMP.stone, p: RAMP.parchment, n: RAMP.bone, m: RAMP.magic, f: RAMP.fire, a: ['#123B52', '#1D6C86', '#34A3B4', '#78D8D2', '#D8FBEA'],
  h: RAMP.skin, y: RAMP.thatch, c: RAMP.cloth, d: ['#10141F', '#1C2433', '#2C384C', '#41526B', '#61768F'], v: RAMP.goblin, u: RAMP.orc, t: RAMP.stoneWarm, q: RAMP.water, x: RAMP.dragon, z: RAMP.pine, j: RAMP.autumn, i: RAMP.snow, '#': RAMP.TEAM,
};
export function parseSheet(text) { const m = new Map(); let cur = null; for (const raw of text.split('\n')) { const l = raw.trimEnd(); if (!l) continue; if (l[0] === '=') { const [id, dig, size] = l.slice(1).split(/\s+/); if (m.has(id)) throw new Error(`icone repetido: ${id}`); m.set(id, (cur = { id, dig: dig || 'g', size: +size || 0, body: [] })); } else cur.body.push(l); } return m; }
class Grid {
  constructor(n) { this.n = n; this.c = Array.from({ length: n }, () => Array(n).fill('.')); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.n && y < this.n && c !== '.') this.c[y][x] = c === '_' ? '.' : c; }
  get(x, y) { return this.c[y]?.[x] ?? '.'; }
}
function shade(g, dig) {
  const n = g.n, cv = new Canvas(n, n), low = (x, y) => { const c = g.get(x, y); return /[1-5]/.test(c) ? dig : c.toLowerCase(); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const c = g.get(x, y); if (c === '.') continue; if (c === 'o') { cv.set(x, y, OUTLINE); continue; } if (c === '*') { cv.set(x, y, '#FFFFFF'); continue; }
    if (/[1-5]/.test(c)) { cv.set(x, y, MAT[dig][+c - 1]); continue; }
    const k = c.toLowerCase(), R = MAT[k]; if (!R) throw new Error(`material desconhecido "${c}"`);
    const s = (dx, dy) => low(x + dx, y + dy) === k; let t = 2.15 - ((x + y) / (2 * n) - 0.5) * 0.9;
    if (!s(0, -1)) t += 0.9; if (!s(-1, 0)) t += 0.6; if (!s(0, 1)) t -= 0.95; if (!s(1, 0)) t -= 0.65; if (c !== k) t += 1;
    cv.set(x, y, R[Math.max(k === 'd' ? 0 : 1, Math.min(4, Math.round(t)))]);
  }
  return cv;
}
export function drawIcon(sheet, id, n, depth = 0) {
  const def = sheet.get(id); if (!def) throw new Error(`icone sem desenho: ${id}`); if (depth > 4) throw new Error(`ciclo em ${id}`);
  const out = new Canvas(n, n), layers = []; let L = { g: new Grid(n), outline: true, rows: [], at: null, sub: [] }; layers.push(L);
  const flush = () => { if (!L.rows.length) return; const w = Math.max(...L.rows.map((r) => r.length)); const [ox, oy] = L.at ?? [Math.floor((n - w) / 2), Math.floor((n - L.rows.length) / 2)]; L.rows.forEach((r, j) => [...r].forEach((c, i) => L.g.set(ox + i, oy + j, c))); L.rows = []; };
  for (const line of def.body) {
    if (line[0] !== '@') { L.rows.push(line); continue; } flush();
    const [op, ...a] = line.slice(1).split(/\s+/), f = a.slice(1).map(Number), c = a[0], G = L.g;
    if (op === 'b' || op === 'n') { L = { g: new Grid(n), outline: op === 'b', rows: [], at: null, sub: [] }; layers.push(L); } else if (op === 't') L.at = [+a[0], +a[1]];
    else if (op === 'e') { const [cx, cy, rx, ry] = f; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (((x - cx) / (rx + 0.15)) ** 2 + ((y - cy) / (ry + 0.15)) ** 2 <= 1) G.set(x, y, c); } else if (op === 'r') { for (let j = 0; j < f[3]; j++) for (let i = 0; i < f[2]; i++) G.set(f[0] + i, f[1] + j, c); } else if (op === 'l') { const [x0, y0, x1, y1, t = 1] = f; const s = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= s; i++) for (let j = 0; j < t; j++) for (let k = 0; k < t; k++) G.set(Math.round(x0 + ((x1 - x0) * i) / s) + k, Math.round(y0 + ((y1 - y0) * i) / s) + j, c); } else if (op === 'p') { const pts = a.slice(1).map((q) => q.split(',').map(Number)); const tmp = new Canvas(n, n).poly(pts, '#FFFFFF'); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (tmp.alpha(x, y)) G.set(x, y, c); } else if (op === 'm') { for (let y = 0; y < n; y++) for (let x = 0; x < n >> 1; x++) G.c[y][n - 1 - x] = G.c[y][x]; } else if (op === 'use') { L.sub.push([a[0], +a[1] || 0, +a[2] || 0]); } else throw new Error(`${id}: comando ${op}`);
  }
  flush();
  for (const l of layers) { for (const [sid, dx, dy] of l.sub) out.draw(drawIcon(sheet, sid, sheet.get(sid).size || 16, depth + 1), dx, dy); const cv = shade(l.g, def.dig); if (l.outline) { cv.outline(OUTLINE); } out.draw(cv, 0, 0); }
  return out;
}
