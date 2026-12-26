import type { GameState, TreatyState, TreatyType } from '@throne/shared';
const pair = (x: { a: string; b: string }, a: string, b: string) => (x.a === a && x.b === b) || (x.a === b && x.b === a);
export const treatiesBetween = (s: GameState, a: string, b: string): TreatyState[] => s.treaties.filter((t) => pair(t, a, b));
export const hasTreaty = (s: GameState, a: string, b: string, type: TreatyType) => s.treaties.some((t) => t.type === type && pair(t, a, b));
export const atWar = (s: GameState, a: string, b: string) => a !== b && s.wars.some((w) => pair(w, a, b));
export const overlordOf = (s: GameState, a: string) => s.kingdoms.find((k) => k.id === a)?.overlordId ?? null;
export const isVassalPair = (s: GameState, a: string, b: string) => overlordOf(s, a) === b || overlordOf(s, b) === a;
/** aliados no sentido militar: passagem livre, defesa conjunta */
export const friendly = (s: GameState, a: string, b: string) => a === b || hasTreaty(s, a, b, 'alliance') || isVassalPair(s, a, b);
export const allies = (s: GameState, a: string) => s.kingdoms.filter((k) => k.id !== a && k.alive && friendly(s, a, k.id)).map((k) => k.id);
export function relation(s: GameState, a: string, b: string) {
  if (a === b) return 'self' as const; if (atWar(s, a, b)) return 'war' as const;
  if (overlordOf(s, b) === a) return 'vassal' as const; if (overlordOf(s, a) === b) return 'overlord' as const;
  if (hasTreaty(s, a, b, 'alliance')) return 'alliance' as const; if (hasTreaty(s, a, b, 'non_aggression')) return 'non_aggression' as const;
  if (hasTreaty(s, a, b, 'peace')) return 'peace' as const; return 'neutral' as const;
}
export function startWar(s: GameState, a: string, b: string): boolean { if (a === b || atWar(s, a, b)) return false; s.wars.push({ a, b, since: s.round }); reveal(s, a, b); reveal(s, b, a); s.proposals = s.proposals.filter((p) => !(p.treaty !== 'peace' && pair({ a: p.from, b: p.to }, a, b))); return true; }
/** Em guerra, a localizacao da capital inimiga vira conhecimento comum (mas nao suas tropas nem obras). */
function reveal(s: GameState, viewer: string, enemy: string) {
  const v = s.kingdoms.find((k) => k.id === viewer)!, e = s.kingdoms.find((k) => k.id === enemy)!; if (v.explored.includes(e.capitalId)) return;
  v.explored.push(e.capitalId); v.explored.sort((x, y) => x - y); v.memory[e.capitalId] = { ownerId: enemy, round: s.round - 1, buildings: [{ type: 'castle', level: 1 }] };
}
export function endWar(s: GameState, a: string, b: string) { s.wars = s.wars.filter((w) => !pair(w, a, b)); }
