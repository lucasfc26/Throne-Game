import { ARTIFACT, BUILDING, TECH, type BuildingId, type BuildingState, type Effects, type GameState, type KingdomState, type TerritoryState } from '@throne/shared';

export const kingdomOf = (s: GameState, id: string | null | undefined): KingdomState | undefined => (id ? s.kingdoms.find((k) => k.id === id) : undefined);
export const ownedBy = (s: GameState, id: string): TerritoryState[] => s.territories.filter((t) => t.ownerId === id);
export const armiesOf = (s: GameState, id: string) => s.armies.filter((a) => a.ownerId === id);
export const buildingLevel = (t: TerritoryState, type: BuildingId) => { const b = t.buildings.find((x) => x.type === type); return b && b.hp > 0 ? b.level : 0; };
export const maxHp = (type: BuildingId, level: number) => Math.round(BUILDING[type].hp * (0.6 + 0.4 * Math.max(1, level)));
export const efficiency = (b: BuildingState) => (b.level <= 0 ? 0 : Math.max(0, Math.min(1, b.hp / maxHp(b.type, b.level))));
export const bestLevel = (s: GameState, kid: string, type: BuildingId) => Math.max(0, ...ownedBy(s, kid).map((t) => buildingLevel(t, type)));

/** Efeitos de alcance local: valem so no territorio da construcao. O resto vale para o reino (melhor edificio de cada tipo, sem empilhar). */
const LOCAL = new Set(['storage', 'lootProtect', 'popCap', 'growth', 'vision', 'security', 'recruitSpeed', 'trainXp', 'fortDef', 'wallHp', 'gateHp', 'towers', 'moat', 'traps', 'prestige']);
const isLocal = (key: string) => LOCAL.has(key) || key.startsWith('prod.') || key.startsWith('mul.');

const add = (to: Effects, from: Effects, k = 1) => { for (const key in from) to[key] = (to[key] ?? 0) + from[key] * k; return to; };
export function territoryEffects(t: TerritoryState): Effects {
  const out: Effects = {};
  for (const b of t.buildings) { const e = efficiency(b) * b.level; if (e <= 0) continue; const fx = BUILDING[b.type].effects; for (const k in fx) if (isLocal(k)) out[k] = (out[k] ?? 0) + fx[k] * e; }
  return out;
}
export function kingdomEffects(s: GameState, k: KingdomState): Effects {
  const best = new Map<BuildingId, number>();
  for (const t of ownedBy(s, k.id)) for (const b of t.buildings) best.set(b.type, Math.max(best.get(b.type) ?? 0, efficiency(b) * b.level));
  const out: Effects = {};
  for (const [type, lvl] of best) { const fx = BUILDING[type].effects; for (const key in fx) if (!isLocal(key)) out[key] = (out[key] ?? 0) + fx[key] * lvl; }
  for (const id of k.techs) add(out, TECH[id].effects);
  for (const a of k.artifacts) add(out, ARTIFACT[a.id].effects);
  return out;
}
