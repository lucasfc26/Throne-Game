import type { GameState, KingdomState } from '@throne/shared';
import { kingdomEffects, ownedBy, territoryEffects } from './effects';
import { hasTreaty, isVassalPair } from './relations';

function spread(s: GameState, out: Set<number>, from: number, range: number) {
  let frontier = [from]; out.add(from);
  for (let d = 0; d < range; d++) { const next: number[] = []; for (const f of frontier) for (const n of s.territories[f].neighbors) if (!out.has(n)) { out.add(n); next.push(n); } else next.push(n); frontier = next; }
}
function ownVision(s: GameState, k: KingdomState, out: Set<number>) {
  const bonus = kingdomEffects(s, k).vision ?? 0;
  for (const t of ownedBy(s, k.id)) spread(s, out, t.id, 1 + Math.floor((territoryEffects(t).vision ?? 0) + bonus * 0.5 + 0.01));
  for (const a of s.armies) if (a.ownerId === k.id) spread(s, out, a.territoryId, (a.units.light_cavalry ?? 0) >= 5 ? 2 : 1);
}
/** Territorios com informacao atual: posses, exercitos, aliados com visao compartilhada e suserania. */
export function visibleTo(s: GameState, kid: string): Set<number> {
  if (!s.config.fog || s.phase === 'finished') return new Set(s.territories.map((t) => t.id));
  const out = new Set<number>(), k = s.kingdoms.find((x) => x.id === kid)!; ownVision(s, k, out);
  for (const o of s.kingdoms) if (o.id !== kid && o.alive && ((hasTreaty(s, kid, o.id, 'alliance') && s.treaties.some((t) => t.type === 'alliance' && t.terms.sharedVision && [t.a, t.b].includes(kid) && [t.a, t.b].includes(o.id))) || isVassalPair(s, kid, o.id))) ownVision(s, o, out);
  return out;
}
export function updateExploration(s: GameState, k: KingdomState): number[] {
  const seen = visibleTo(s, k.id), known = new Set(k.explored), fresh = [...seen].filter((t) => !known.has(t));
  k.explored.push(...fresh); k.explored.sort((a, b) => a - b);
  for (const id of seen) { const t = s.territories[id]; k.memory[id] = { ownerId: t.ownerId, round: s.round, buildings: t.buildings.filter((b) => b.level > 0).map((b) => ({ type: b.type, level: b.level })) }; }
  for (const d of s.dungeons) if (seen.has(d.territoryId) && !d.discoveredBy.includes(k.id)) d.discoveredBy.push(k.id);
  return fresh;
}
