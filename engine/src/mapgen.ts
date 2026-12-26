import { BIOMES, BIOME, RESOURCES, type BiomeId, type GameConfig, type MapLink, type TerritoryState, type WorldMap } from '@throne/shared';
import { mix, noise2D, Rng } from './rng';

const PER_PLAYER = { small: 7, medium: 9, large: 12 } as const;
const TILES_PER_TERRITORY = 115;
const D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** Fila de prioridade minima (heap binario) para Dijkstra/A*. */
export class MinHeap<T> {
  private a: { k: number; v: T }[] = [];
  get size() { return this.a.length; }
  push(k: number, v: T) { const a = this.a; a.push({ k, v }); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (a[p].k <= a[i].k) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } }
  pop(): T { const a = this.a, top = a[0].v, last = a.pop()!; if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].k < a[m].k) m = l; if (r < a.length && a[r].k < a[m].k) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; }
}

export interface GeneratedWorld { map: WorldMap; territories: TerritoryState[]; capitals: number[] }

/** Tenta varias sementes derivadas e fica com o mundo de largadas mais equilibradas. */
export function generateWorld(config: GameConfig, players: number, seed: number): GeneratedWorld {
  let best: { world: GeneratedWorld; score: number } | null = null;
  for (let i = 0; i < 12; i++) {
    const world = attempt(config, players, mix(seed, i + 1));
    if (!world) continue;
    const score = fairness(world);
    if (!best || score > best.score) best = { world, score };
    if (i >= 3 && best.score > -1) break;
  }
  if (!best) throw new Error('Falha ao gerar o mapa');
  return best.world;
}

/** Maior e melhor: capitais distantes e com quantidade parecida de vizinhos livres. */
function fairness(w: GeneratedWorld): number {
  const free = w.capitals.map((c) => reach(w.territories, c, 2));
  let minDist = 99;
  for (const a of w.capitals) for (const b of w.capitals) if (a !== b) minDist = Math.min(minDist, hops(w.territories, a)[b] ?? 99);
  return Math.min(minDist, 4) * 2 - (Math.max(...free) - Math.min(...free)) * 0.6 - (minDist < 3 ? 6 : 0);
}
const reach = (t: TerritoryState[], from: number, d: number) => hops(t, from).filter((h) => h > 0 && h <= d).length;
export function hops(territories: { neighbors: number[] }[], from: number): number[] {
  const dist = territories.map(() => 99); dist[from] = 0; const q = [from];
  for (let i = 0; i < q.length; i++) for (const n of territories[q[i]].neighbors) if (dist[n] === 99) { dist[n] = dist[q[i]] + 1; q.push(n); }
  return dist;
}

function attempt(config: GameConfig, players: number, seed: number): GeneratedWorld | null {
  const rng = new Rng(seed);
  const count = Math.max(16, players * PER_PLAYER[config.mapSize]);
  const area = (count * TILES_PER_TERRITORY) / 0.74;
  const width = Math.round(Math.sqrt(area * 1.5)), height = Math.round(width / 1.5), size = width * height;
  const xy = (i: number): [number, number] => [i % width, Math.floor(i / width)];
  const neighbors = (i: number): number[] => { const [x, y] = xy(i), out: number[] = []; for (const [dx, dy] of D4) { const a = x + dx, b = y + dy; if (a >= 0 && b >= 0 && a < width && b < height) out.push(b * width + a); } return out; };

  // 1. terra e agua
  const land = noise2D(seed + 1, 15, 4), lake = noise2D(seed + 2, 9, 2);
  const water = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const [x, y] = xy(i), ex = Math.min(x, width - 1 - x) / width, ey = Math.min(y, height - 1 - y) / height;
    const edge = Math.min(1, Math.min(ex, ey) * 11);
    water[i] = land(x, y) * 0.55 + edge * 0.62 < 0.42 || x < 2 || y < 2 || x >= width - 2 || y >= height - 2 || lake(x, y) > 0.83 ? 1 : 0;
  }
  // mantem so o maior continente
  const comp = new Int32Array(size).fill(-1); let main = -1, mainSize = 0;
  for (let i = 0; i < size; i++) if (!water[i] && comp[i] < 0) {
    const q = [i]; comp[i] = i;
    for (let k = 0; k < q.length; k++) for (const n of neighbors(q[k])) if (!water[n] && comp[n] < 0) { comp[n] = i; q.push(n); }
    if (q.length > mainSize) { mainSize = q.length; main = i; }
  }
  const landTiles: number[] = [];
  for (let i = 0; i < size; i++) { if (comp[i] !== main) water[i] = 1; else landTiles.push(i); }
  if (landTiles.length < count * 70) return null;

  // 2. biomas: campos de ruido concorrentes, com frio ao norte e calor ao sul
  const LAND = BIOMES.slice(1) as Exclude<BiomeId, 'water'>[];
  const fields = LAND.map((_, k) => noise2D(seed + 100 + k * 17, 13, 2));
  const biome = new Array<number>(size).fill(0);
  for (const i of landTiles) {
    const [x, y] = xy(i), lat = y / height; let bestScore = -1;
    LAND.forEach((b, k) => {
      const w = config.biomes[b]; if (w <= 0) return;
      const climate = b === 'snow' ? 1.6 - lat * 1.5 : b === 'desert' ? 0.35 + lat * 1.15 : b === 'swamp' ? 1.12 : 1;
      const s = (fields[k](x, y) + 0.25) * Math.pow(w, 0.16) * Math.max(0.05, climate);
      if (s > bestScore) { bestScore = s; biome[i] = k + 1; }
    });
    if (bestScore < 0) biome[i] = 1;
  }
  for (let pass = 0; pass < 2; pass++) for (const i of landTiles) {
    const c = new Map<number, number>(); for (const n of neighbors(i)) if (!water[n]) c.set(biome[n], (c.get(biome[n]) ?? 0) + 1);
    for (const [b, n] of c) if (n >= 3) biome[i] = b;
  }

  // 3. centros espacados e regioes organicas por Dijkstra multi-origem
  const inland = landTiles.filter((i) => { const [x, y] = xy(i); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = (y + dy) * width + x + dx; if (j < 0 || j >= size || water[j]) return false; } return true; });
  if (inland.length < count * 10) return null;
  let centers: number[] = [];
  for (let gap = Math.sqrt(TILES_PER_TERRITORY) * 1.05; gap > 4 && centers.length < count; gap -= 0.6) {
    centers = [];
    for (const i of rng.shuffle([...inland])) { const [x, y] = xy(i); if (centers.every((c) => { const [a, b] = xy(c); return Math.hypot(a - x, b - y) >= gap; })) centers.push(i); if (centers.length === count) break; }
  }
  if (centers.length < count) return null;
  centers.sort((a, b) => a - b);
  const rough = noise2D(seed + 7, 3, 1), territory = new Array<number>(size).fill(-1), dist = new Float64Array(size).fill(Infinity), heap = new MinHeap<number>();
  centers.forEach((c, id) => { territory[c] = id; dist[c] = 0; heap.push(0, c); });
  while (heap.size) { const i = heap.pop(); for (const n of neighbors(i)) if (!water[n]) { const [x, y] = xy(n), d = dist[i] + 0.5 + rough(x, y) * 1.6; if (d < dist[n] - 1e-9) { dist[n] = d; territory[n] = territory[i]; heap.push(d, n); } } }
  // remove ilhas de territorio criadas por empates
  const border = new Map<string, number>(); const coastal = centers.map(() => false); const tiles: number[][] = centers.map(() => []);
  for (const i of landTiles) {
    tiles[territory[i]].push(i);
    for (const n of neighbors(i)) { if (water[n]) coastal[territory[i]] = true; else if (territory[n] > territory[i]) { const k = `${territory[i]}-${territory[n]}`; border.set(k, (border.get(k) ?? 0) + 1); } }
  }
  if (tiles.some((t) => t.length < 40)) return null;

  // 4. territorios vizinhos
  const adj: number[][] = centers.map(() => []);
  for (const [k, n] of border) if (n >= 3) { const [a, b] = k.split('-').map(Number); adj[a].push(b); adj[b].push(a); }
  if (hops(adj.map((neighbors) => ({ neighbors })), 0).some((h) => h === 99)) return null;

  // 5. rios das terras altas ate a agua, contornando centros
  const centerSet = new Set<number>(); for (const c of centers) { const [x, y] = xy(c); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) centerSet.add((y + dy) * width + x + dx); }
  const rivers = new Set<number>(), wiggle = noise2D(seed + 31, 5, 2);
  const sources = rng.shuffle(inland.filter((i) => { const [x, y] = xy(i); return !centerSet.has(i) && Math.min(x, width - x, y, height - y) > 8; })).sort((a, b) => Number(biome[b] === 3 || biome[b] === 6) - Number(biome[a] === 3 || biome[a] === 6));
  for (let r = 0, made = 0; made < Math.max(2, Math.round(count / 8)) && r < 80 && sources.length; r++) {
    const from = sources.shift()!; if (rivers.has(from)) continue;
    const path = search(from, (i) => water[i] === 1 || (rivers.has(i) && i !== from), (i) => { const [x, y] = xy(i); return centerSet.has(i) ? 60 : 0.2 + wiggle(x, y) ** 2 * 6; }, neighbors);
    if (path && path.length > 9) { made++; for (const i of path) if (!water[i]) rivers.add(i); }
  }

  // 6. estradas entre centros; preferem ladrilhos ja usados para formar uma malha
  const bend = noise2D(seed + 43, 3.5, 2), used = new Set<number>(), links: MapLink[] = [];
  for (let a = 0; a < centers.length; a++) for (const b of adj[a]) if (b > a) {
    const path = search(centers[a], (i) => i === centers[b], (i) => {
      const t = territory[i]; if (water[i] || (t !== a && t !== b)) return Infinity;
      const [x, y] = xy(i); return (used.has(i) ? 0.35 : 0.5 + bend(x, y) * bend(x, y) * 5) + (rivers.has(i) ? 3 : 0) + (biome[i] === 3 ? 0.6 : 0);
    }, neighbors);
    if (!path) { adj[a] = adj[a].filter((n) => n !== b); adj[b] = adj[b].filter((n) => n !== a); continue; }
    path.forEach((i) => used.add(i)); links.push({ a, b, path, river: path.some((i) => rivers.has(i)) });
  }
  if (hops(adj.map((neighbors) => ({ neighbors })), 0).some((h) => h === 99)) return null;

  // 7. capitais: pontos mais distantes entre si, com boa vizinhanca
  const graph = adj.map((neighbors) => ({ neighbors }));
  const eligible = adj.map((n, i) => ({ i, n: n.length })).filter((x) => x.n >= 3 && tiles[x.i].length >= 70).map((x) => x.i);
  if (eligible.length < players) return null;
  let capitals: number[] = [], bestSpread = -1;
  for (let t = 0; t < 24; t++) {
    const pick = [rng.pick(eligible)];
    while (pick.length < players) { const d = pick.map((p) => hops(graph, p)); const next = eligible.filter((e) => !pick.includes(e)).sort((a, b) => Math.min(...d.map((x) => x[b])) - Math.min(...d.map((x) => x[a])) || adj[b].length - adj[a].length)[0]; pick.push(next); }
    let spread = 99; for (const p of pick) { const d = hops(graph, p); for (const q of pick) if (q !== p) spread = Math.min(spread, d[q]); }
    if (spread > bestSpread) { bestSpread = spread; capitals = pick; }
  }

  // capital sempre em terra fertil, para uma largada justa
  for (const c of capitals) for (const i of tiles[c]) biome[i] = dist[i] < 5.5 ? 1 : biome[i] === 5 || biome[i] === 6 || biome[i] === 4 ? 2 : biome[i];

  const names = new Set<string>();
  const territories: TerritoryState[] = centers.map((c, id) => {
    const tally = new Map<number, number>(); for (const i of tiles[id]) tally.set(biome[i], (tally.get(biome[i]) ?? 0) + 1);
    const b = capitals.includes(id) ? 'plains' : BIOMES[[...tally].sort((x, y) => y[1] - x[1])[0][0]];
    const deposits: TerritoryState['deposits'] = {};
    for (const r of RESOURCES) if (r !== 'influence') { const base = BIOME[b].deposits[r] ?? (r === 'arcane' ? 0.8 : 1); deposits[r] = capitals.includes(id) ? 1 : Math.round(base * rng.range(0.85, 1.2) * 20) / 20; }
    const isCapital = capitals.includes(id);
    return {
      id, name: placeName(rng, b, names), biome: b, ownerId: null, center: xy(c), sites: buildSites(tiles[id], c, used, rivers, width, isCapital ? 24 : 10, isCapital ? 4 : 3),
      neighbors: adj[id].sort((x, y) => x - y), coastal: coastal[id], strategicValue: Math.min(5, 1 + Math.floor(adj[id].length / 3) + (coastal[id] ? 1 : 0) + (b === 'mountains' ? 1 : 0)),
      deposits, population: isCapital ? 900 : rng.int(120, 320), unrest: 0, buildings: [], garrison: {}, wounded: {}, training: [],
      defense: { outer: 30, walls: 40, keep: 10, reserve: 20, strategy: 'hold' }, capitalOf: null, recentlyConquered: 0,
    };
  });
  return { map: { width, height, biome, territory, rivers: [...rivers].sort((a, b) => a - b), links }, territories, capitals };

  function search(from: number, goal: (i: number) => boolean, cost: (i: number) => number, next: (i: number) => number[]): number[] | null {
    const best = new Map<number, number>([[from, 0]]), prev = new Map<number, number>(), h = new MinHeap<number>(); h.push(0, from);
    while (h.size) {
      const i = h.pop();
      if (i !== from && goal(i)) { const path = [i]; let p = i; while (prev.has(p)) { p = prev.get(p)!; path.push(p); } return path.reverse(); }
      for (const n of next(i)) { const step = goal(n) ? 0.5 : cost(n); if (step === Infinity) continue; const d = best.get(i)! + step; if (d < (best.get(n) ?? Infinity)) { best.set(n, d); prev.set(n, i); h.push(d, n); } }
    }
    return null;
  }
}

/** Terrenos de obra: perto do centro, sem cobrir estradas nem rios; o espacamento relaxa se faltar lugar. */
function buildSites(tiles: number[], center: number, roads: Set<number>, rivers: Set<number>, width: number, want: number, clear: number): [number, number][] {
  const cx = center % width, cy = Math.floor(center / width);
  const pool = tiles.map((i) => [i % width, Math.floor(i / width), i] as const).filter(([x, y]) => Math.abs(x - cx) >= clear || Math.abs(y - cy) >= clear)
    .sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
  const out: [number, number][] = [];
  for (const [gx, gy, strict] of [[3, 3, true], [3, 2, true], [2, 2, true], [2, 2, false], [1, 1, false]] as const) {
    for (const [x, y, i] of pool) { if (out.length >= want) return out; if (strict && (roads.has(i) || rivers.has(i))) continue; if (out.every(([a, b]) => Math.abs(a - x) >= gx || Math.abs(b - y) >= gy)) out.push([x, y]); }
  }
  while (out.length < want) out.push([cx, cy]);
  return out;
}

const PLACE: Record<BiomeId, string[]> = {
  water: [], plains: ['Campos de', 'Planície de', 'Prados de', 'Vale de'], forest: ['Bosque de', 'Mata de', 'Floresta de', 'Clareira de'],
  mountains: ['Serra de', 'Picos de', 'Passo de', 'Monte'], swamp: ['Brejo de', 'Charco de', 'Pântano de', 'Lodaçal de'],
  desert: ['Dunas de', 'Areias de', 'Oásis de', 'Ermo de'], snow: ['Geleira de', 'Colinas de', 'Tundra de', 'Gelo de'],
};
const A = ['Al', 'Bel', 'Cor', 'Dor', 'Er', 'Fal', 'Gar', 'Hal', 'Ist', 'Lor', 'Mon', 'Nor', 'Or', 'Pal', 'Ros', 'Sar', 'Tor', 'Ul', 'Val', 'Vir', 'Zar', 'Bran', 'Cas', 'Mir'];
const B = ['ba', 'da', 'de', 'ga', 'la', 'le', 'li', 'ma', 'na', 'ne', 'ra', 're', 'ri', 'sa', 'ta', 'te', 'va', ''];
const C = ['dor', 'dria', 'gard', 'lanor', 'mar', 'mora', 'nia', 'nhos', 'rante', 'ria', 'rim', 'ros', 'tela', 'ven', 'vedra', 'zelo'];
export function placeName(rng: Rng, biome: BiomeId, taken: Set<string>): string {
  for (;;) { const core = rng.pick(A) + rng.pick(B) + rng.pick(C); const name = rng.chance(0.45) ? core : `${rng.pick(PLACE[biome])} ${core}`; if (!taken.has(name) && name.length <= 24) { taken.add(name); return name; } }
}
