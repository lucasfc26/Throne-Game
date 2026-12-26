import { BIOME, UNIT, type ArmyState, type GameState, type UnitCounts } from '@throne/shared';
import { buildingLevel, kingdomEffects, kingdomOf } from './effects';
import { MinHeap } from './mapgen';
import { atWar, friendly } from './relations';
import { clamp, unitEntries } from './util';

/** Pontos de marcha por rodada: a unidade mais lenta dita o ritmo. */
export function armySpeed(s: GameState, ownerId: string, units: UnitCounts, supplied = true): number {
  const k = kingdomOf(s, ownerId)!, slowest = Math.min(...unitEntries(units).map(([id]) => UNIT[id].speed), 6);
  const weather = s.weather === 'storm' || s.weather === 'snow' ? 0.8 : s.weather === 'rain' ? 0.92 : 1, winter = s.activeEvents.some((e) => e.type === 'harsh_winter') ? 0.85 : 1;
  return Math.max(0.6, slowest * 0.72 * (1 + (kingdomEffects(s, k).armySpeed ?? 0)) * (0.7 + s.config.pace * 0.3) * weather * winter * (supplied ? 1 : 0.75));
}
export function stepCost(s: GameState, ownerId: string, from: number, to: number): number {
  const t = s.territories[to], fx = kingdomEffects(s, kingdomOf(s, ownerId)!), link = s.map.links.find((l) => (l.a === from && l.b === to) || (l.a === to && l.b === from));
  if (!link) return 2.2; // travessia maritima entre portos
  const terrain = 1 + (BIOME[t.biome].moveCost - 1) * (1 + (fx.terrainMul ?? 0) * 2), home = t.ownerId && friendly(s, t.ownerId, ownerId) ? 0.8 : t.ownerId ? 1.25 : 1;
  return terrain * home + (link.river ? 0.4 : 0);
}
/**
 * Pode ATRAVESSAR? Terras de quem esta em paz com voce sao fechadas (negocie passagem). Em guerra, so fortificacoes e exercitos bloqueiam.
 * planning = usa o que o reino sabe (memoria), para que a rota sugerida nao revele muralhas ou tropas nunca vistas.
 */
export function canPass(s: GameState, kid: string, id: number, planning = false): boolean {
  const t = s.territories[id], mem = planning ? kingdomOf(s, kid)?.memory[id] : undefined, stale = !!mem && mem.round < s.round, o = stale ? mem.ownerId : t.ownerId;
  if (!o || friendly(s, o, kid)) return true; if (!atWar(s, o, kid)) return false;
  if (stale) return !mem.buildings.some((b) => b.type === 'walls' || b.type === 'castle');
  return !buildingLevel(t, 'walls') && !buildingLevel(t, 'castle') && !s.armies.some((a) => a.territoryId === id && atWar(s, a.ownerId, kid) && a.mode !== 'ambush');
}
export const exits = (s: GameState, kid: string, id: number): number[] => {
  const t = s.territories[id]; if (!buildingLevel(t, 'port') || !t.ownerId || !friendly(s, t.ownerId, kid)) return t.neighbors;
  return [...t.neighbors, ...s.territories.filter((o) => o.id !== id && !t.neighbors.includes(o.id) && o.ownerId && friendly(s, o.ownerId, kid) && buildingLevel(o, 'port') > 0).map((o) => o.id)];
};
/** Caminho mais rapido (sem a origem). known limita a rota ao que o reino conhece. */
export function findPath(s: GameState, kid: string, from: number, to: number, known?: Set<number>): number[] | null {
  if (from === to) return [];
  const dist = new Map<number, number>([[from, 0]]), prev = new Map<number, number>(), heap = new MinHeap<number>(); heap.push(0, from);
  while (heap.size) {
    const i = heap.pop(); if (i === to) { const p: number[] = []; for (let x = to; x !== from; x = prev.get(x)!) p.push(x); return p.reverse(); }
    if (i !== from && !canPass(s, kid, i, !!known)) continue;
    if (known && i !== from && !known.has(i)) continue;
    for (const n of exits(s, kid, i)) { if (n !== to && !canPass(s, kid, n, !!known)) continue; const d = dist.get(i)! + stepCost(s, kid, i, n); if (d < (dist.get(n) ?? Infinity) - 1e-9) { dist.set(n, d); prev.set(n, i); heap.push(d, n); } }
  }
  return null;
}
export function roundsFor(s: GameState, kid: string, units: UnitCounts, from: number, path: number[], progress = 0): number {
  const speed = armySpeed(s, kid, units); let rounds = 0, points = progress, at = from, i = 0;
  while (i < path.length && rounds < 60) { rounds++; points += speed; while (i < path.length) { const c = stepCost(s, kid, at, path[i]); if (points + 1e-9 < c) break; points -= c; at = path[i++]; } }
  return Math.max(1, rounds);
}
/** Ha caminho amigo/livre ate um territorio proprio em ate 4 passos? */
export function isSupplied(s: GameState, a: ArmyState): boolean {
  let frontier = [a.territoryId]; const seen = new Set(frontier);
  for (let d = 0; d <= 3; d++) {
    if (frontier.some((f) => { const o = s.territories[f].ownerId; return o && friendly(s, o, a.ownerId); })) return true;
    const next: number[] = []; for (const f of frontier) for (const n of s.territories[f].neighbors) if (!seen.has(n)) { seen.add(n); const o = s.territories[n].ownerId; if (!o || friendly(s, o, a.ownerId)) if (!s.armies.some((x) => x.territoryId === n && atWar(s, x.ownerId, a.ownerId))) next.push(n); }
    frontier = next;
  }
  return false;
}
export const ambushChance = (s: GameState, territory: number) => clamp(BIOME[s.territories[territory].biome].ambush + (s.weather === 'fog' ? 0.15 : 0), 0, 0.6);
