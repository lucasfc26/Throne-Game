import { defaultConfig, EMBLEMS, KINGDOM_COLORS, type GameConfig, type GameState, type Order } from '@throne/shared';
import { createGame, submitOrder } from '../src';
export const game = (players = 2, over: Partial<GameConfig> = {}, seed = 98): GameState => createGame(defaultConfig({ eventFrequency: 'off', maxPlayers: players, ...over }), Array.from({ length: players }, (_, i) => ({ id: `k${i}`, name: `Rei ${i}`, kingdomName: `Reino ${i}`, color: KINGDOM_COLORS[i], emblem: EMBLEMS[i], isBot: false })), seed);
let n = 0; export const order = (s: GameState, k: string, o: Order, key = `key-${++n}`) => submitOrder(s, k, o, key);
export const capital = (s: GameState, k: string) => s.territories[s.kingdoms.find((x) => x.id === k)!.capitalId];
export const march = (from: number, to: number, units: Record<string, number>, mode: 'move' | 'attack' | 'ambush' | 'reinforce' = 'attack', extra = {}): Order => ({ type: 'march', fromTerritoryId: from, toTerritoryId: to, units, mode, strategy: 'balanced', onConquest: 'annex', provisions: 0, ...extra });
export const rich = (s: GameState, k: string) => { const x = s.kingdoms.find((y) => y.id === k)!; for (const r in x.resources) x.resources[r as 'gold'] = 5000; return x; };
/** coloca dois reinos como vizinhos para testar guerra sem depender do mapa */
export const adjacent = (s: GameState, a = 'k0', b = 'k1') => { const A = capital(s, a), B = capital(s, b), t = s.territories[A.neighbors.find((x) => x !== B.id && !s.territories[x].ownerId)!]; t.ownerId = b; t.garrison = { infantry: 40, archer: 20 }; t.buildings = []; return t; };
