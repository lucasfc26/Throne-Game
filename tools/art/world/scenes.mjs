// Cenas de conferencia (so gravam em .tools/preview): mapa e batalha simulados.
import { preview } from '../lib.mjs';
import { Canvas, rng, h2, vnoise, fbm } from './kit.mjs';
const PR = [0, 2, 3, 4, 1, 5, 6]; // prioridade de sobreposicao por indice de bioma (agua sempre embaixo)
export function mapScene(A, W, H, biomeAt, o = {}) {
  const T = 16, c = new Canvas(W * T, H * T), B = (x, y) => biomeAt(Math.max(0, Math.min(W - 1, x)), Math.max(0, Math.min(H - 1, y)));
  const maskOf = (x, y, t) => { const n = t(x, y - 1), e = t(x + 1, y), s = t(x, y + 1), w = t(x - 1, y); const cs = []; if (!n && !e && t(x + 1, y - 1)) cs.push(16); if (!s && !e && t(x + 1, y + 1)) cs.push(17); if (!s && !w && t(x - 1, y + 1)) cs.push(18); if (!n && !w && t(x - 1, y - 1)) cs.push(19); return [(n ? 1 : 0) | (e ? 2 : 0) | (s ? 4 : 0) | (w ? 8 : 0), cs]; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const b = B(x, y); if (b === 0) { const isDeep = (x, y) => [[0, 1], [1, 0], [-1, 0], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]].every(([i, j]) => B(x + i, y + j) === 0), deep = isDeep(x, y); c.draw(A.water_large, x * T, y * T, { sx: (x % 4) * T, sy: (y % 4) * T + (deep ? 64 : 0), w: T, h: T }); if (!deep) { const [m, cs] = maskOf(x, y, isDeep); for (const k of [m, ...cs]) if (k) c.draw(A.deep_edge, x * T, y * T, { sx: k * T, w: T, h: T }); } } else c.draw(A.terrain, x * T, y * T, { sx: Math.floor(h2(x, y, 3) * 8) * T, sy: b * T, w: T, h: T });
    if (b === 0) { const [m, cs] = maskOf(x, y, (i, j) => B(i, j) !== 0); for (const k of [m, ...cs]) if (k) c.draw(A.shore, x * T, y * T, { sx: k * T, w: T, h: T }); }
    for (const nb of [1, 2, 3, 4, 5, 6].sort((p, q) => PR[p] - PR[q])) { if (nb === b || (b !== 0 && PR[nb] < PR[b])) continue; const [m, cs] = maskOf(x, y, (i, j) => B(i, j) === nb); for (const k of [m, ...cs]) if (k) c.draw(h2(x, y, 6) > 0.5 ? A.edges : A.edges_b, x * T, y * T, { sx: k * T, sy: nb * T, w: T, h: T }); }
    const net = (set, at, f = 0) => { const has = (i, j) => set.has(`${i},${j}`); if (!has(x, y)) return; const m = (has(x, y - 1) ? 1 : 0) | (has(x + 1, y) ? 2 : 0) | (has(x, y + 1) ? 4 : 0) | (has(x - 1, y) ? 8 : 0); c.draw(at, x * T, y * T, { sx: m * T, sy: f, w: T, h: T }); };
    if (o.river) net(o.river, A.river); if (o.road) { if (o.river?.has(`${x},${y}`) && o.road.has(`${x},${y}`)) c.draw(A.bridge, x * T, y * T, { sx: o.road.has(`${x - 1},${y}`) ? 0 : T, w: T, h: T }); else net(o.road, A.road); }
  }
  const F = o.fog; if (F) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { if (F(x, y)) c.draw(A.fog, x * T, y * T, { sx: Math.floor(h2(x, y, 8) * 8) * T, w: T, h: T }); else { const [m, cs] = maskOf(x, y, F); for (const k of [m, ...cs]) if (k) c.draw(A.fog_edge, x * T, y * T, { sx: k * T, w: T, h: T }); } }
  return c;
}
export function terrainPreview(A) {
  preview('world_terrain', A.terrain, 6); const W = 30, H = 20; const at = (x, y) => { const n = fbm(x / 9, y / 9, 5, 3), m = fbm(x / 8 + 40, y / 8, 9, 3); if (n < 0.4) return 0; if (y < 5 && m > 0.35) return 6; if (m < 0.42) return 5; if (m < 0.5) return 1; if (m < 0.58) return 2; if (m < 0.66) return 4; return 3; };
  const river = new Set(), road = new Set(); for (let y = 6; y < 17; y++) river.add(`${y < 11 ? 22 : 23},${y}`); river.add('23,10'); for (let x = 12; x < 28; x++) road.add(`${x},13`); for (let y = 13; y < 19; y++) road.add(`18,${y}`);
  preview('world_scene_terrain', mapScene(A, W, H, at, { river, road, fog: (x, y) => x > 25 - Math.floor(h2(1, y >> 1, 4) * 3) && y < 9 }), 3);
}

export function buildingPreview(S) {
  const ids = Object.keys(S).filter((k) => !S[k].extra && k !== 'castle'); const per = 10;
  for (let p = 0; p * per < ids.length; p++) { const g = ids.slice(p * per, p * per + per), c = new Canvas(48 * 8, 48 * Math.ceil(g.length / 2)); g.forEach((id, i) => { const s = S[id]; for (let l = 0; l < s.n; l++) c.draw(s.cv, (i % 2) * 192 + l * 48, (i >> 1) * 48, { sx: l * 48, sy: 0, w: 48, h: 48 }); }); preview(`world_buildings_${p}`, c.tint(), 4, '#5F874A'); }
  if (S.castle) preview('world_castle', (() => { const c = new Canvas(480, 288); c.draw(S.castle.cv, 0, 0, { w: 480, h: 96 }); c.draw(S.castle.cv, 0, 96, { sy: 384, w: 480, h: 192 }); return c.tint('#C8323C'); })(), 3, '#5F874A');
  if (S.construction) { const c = new Canvas(192, 170); c.draw(S.construction.cv, 0, 0); c.draw(S.village.cv, 0, 48); c.draw(S.camp.cv, 0, 96); c.draw(S.tent.cv, 0, 146); preview('world_extras', c.tint(), 5, '#5F874A'); }
  const d = new Canvas(48 * 10, 48 * 8); ids.forEach((id, i) => { const s = S[id], l = s.n - 1; d.draw(s.cv, (i % 10) * 48, Math.floor(i / 10) * 96, { sx: l * 48, sy: 192, w: 48, h: 48 }); d.draw(s.cv, (i % 10) * 48, Math.floor(i / 10) * 96 + 48, { sx: l * 48, sy: 240, w: 48, h: 48 }); }); preview('world_damage', d.tint(), 3, '#5F874A');
}

export function fortPreview(P) { const c = new Canvas(470, 500); for (let d = 0; d < 3; d++) for (let l = 0; l < 4; l++) { for (let k = 0; k < 3; k++) c.draw(P.wall, l * 100 + k * 32, d * 52, { sx: l * 32, sy: (k === 1 ? d : 0) * 48, w: 32, h: 48 }); } c.draw(P.wall_front, 402, 0, { w: 64, h: 48 }); c.draw(P.stairs, 420, 100); c.draw(P.tower, 0, 160); c.draw(P.gate, 150, 160); c.draw(P.moat, 150, 356); let x = 350; for (const k of ['stakes', 'barricade', 'ladder', 'brazier', 'war_banner']) { c.draw(P[k], x, 160 + (x % 3) * 10); x += P[k].w + 2; } c.draw(P.town, 0, 384); c.draw(P.tree_line, 200, 430); preview('world_fort', c.tint(), 3, '#8FA5B5'); preview('world_castle_battle', P.castle_battle.tint('#C8323C'), 2, '#8FA5B5'); }

export function bgPreview(S) { for (const [k, L] of Object.entries(S)) { const c = new Canvas(960, 540); L.forEach((l, i) => { if (l.w === 128) { for (let y = 420; y < 540; y += 128) for (let x = 0; x < 960; x += 128) c.draw(l, x, y); } else c.draw(l, 0, 0); }); preview(`world_bg_${k}`, c, 1); } }
export async function previews(out) { if (out.tiles) terrainPreview(out.tiles); if (out.decor) preview('world_decor', out.decor.atlas, 3, '#5F874A'); if (out.buildings) buildingPreview(out.buildings); if (out.fort) fortPreview(out.fort); if (out.dungeons) { const c = new Canvas(192, 96); Object.values(out.dungeons).forEach((d, i) => c.draw(d, (i % 4) * 48, (i >> 2) * 48, { w: 48, h: 48 })); preview('world_dungeons', c.tint(), 7, '#5F874A'); } if (out.backgrounds) bgPreview(out.backgrounds); }
