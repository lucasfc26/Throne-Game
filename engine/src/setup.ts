import { DUNGEON_DEFS, TRAITS, type GameConfig, type GameState, type GeneralState, type KingdomColor, type EmblemId, type KingdomState, type Resources, type TerritoryState, type BuildingId, type UnitCounts } from '@throne/shared';
import { maxHp } from './effects';
import { generateWorld } from './mapgen';
import { newId, nextRng, Rng } from './rng';
import { updateExploration } from './vision';

export interface PlayerSetup { id: string; name: string; kingdomName: string; color: KingdomColor; emblem: EmblemId; isBot: boolean; difficulty?: 'easy' | 'normal' | 'hard' }
const START: Record<GameConfig['startResources'], Resources> = {
  low: { gold: 350, wood: 300, stone: 220, iron: 80, food: 400, arcane: 10, influence: 30 },
  normal: { gold: 600, wood: 500, stone: 380, iron: 150, food: 600, arcane: 25, influence: 45 },
  high: { gold: 1000, wood: 800, stone: 650, iron: 260, food: 900, arcane: 50, influence: 70 },
};
const NEUTRAL = { none: 0, weak: 0.55, normal: 1, strong: 1.7 } as const;

export function createGame(config: GameConfig, players: PlayerSetup[], seed: number): GameState {
  if (players.length < 2 || players.length > 8) throw new Error('Uma partida exige de 2 a 8 reinos.');
  const world = generateWorld(config, players.length, seed);
  const s: GameState = {
    version: 1, seed: seed >>> 0, rngCounter: 0, idCounter: 0, config, round: 1, phase: 'planning', weather: 'clear', map: world.map, territories: world.territories,
    kingdoms: [], armies: [], generals: [], dungeons: [], treaties: [], proposals: [], wars: [], prisoners: [], orders: {}, usedOrderKeys: [], confirmed: [], activeEvents: [], winner: null,
  };
  const rng = nextRng(s), capitals = rng.shuffle([...world.capitals]);
  players.forEach((p, i) => {
    const t = s.territories[capitals[i]];
    const k: KingdomState = {
      id: p.id, name: p.kingdomName, rulerName: p.name, color: p.color, emblem: p.emblem, isBot: p.isBot, botDifficulty: p.difficulty ?? 'normal', abandoned: false,
      alive: true, eliminatedRound: null, capitalId: t.id, resources: { ...START[config.startResources] }, taxRate: 20, morale: 65, security: 50, reputation: 60, prestige: 0,
      techs: [], researching: null, artifacts: [], overlordId: null, tributePercent: 0, explored: [], memory: {}, debtRounds: 0, hungerRounds: 0,
      stats: { battlesWon: 0, battlesLost: 0, kills: 0, losses: 0, built: 0, betrayals: 0, dungeonsCleared: 0, goldEarned: 0 }, history: [], intel: [], falseIntelAgainst: [],
    };
    s.kingdoms.push(k); s.orders[k.id] = [];
    t.ownerId = k.id; t.capitalOf = k.id;
    for (const [type, level] of [['castle', 1], ['walls', 1], ['farm', 1], ['sawmill', 1], ['barracks', 1], ['housing', 1]] as [BuildingId, number][]) placeBuilding(t, type, level);
    t.garrison = { infantry: 50, spearman: 30, archer: 30, militia: 40 };
    s.generals.push(makeGeneral(s, k.id, rng));
  });
  // terras vizinhas mais fracas, terras centrais mais ricas e bem guardadas
  const strength = NEUTRAL[config.neutrals];
  for (const t of s.territories) if (!t.ownerId) {
    const nearCapital = t.neighbors.some((n) => s.territories[n].capitalOf), v = t.strategicValue;
    const men = Math.round((nearCapital ? rng.range(22, 40) : rng.range(45, 95)) * (0.7 + v * 0.15) * strength);
    const g: UnitCounts = {};
    if (men > 0) { g.militia = Math.round(men * 0.55); g.bandit = Math.round(men * 0.3); g.archer = Math.round(men * 0.15); }
    t.garrison = g; t.defense = { outer: 70, walls: 0, keep: 0, reserve: 30, strategy: 'hold' };
    if (rng.chance(0.75)) placeBuilding(t, t.biome === 'forest' ? 'sawmill' : t.biome === 'mountains' || t.biome === 'snow' ? rng.pick(['mine', 'quarry'] as const) : t.biome === 'desert' ? 'quarry' : 'farm', 1);
    if (!nearCapital && v >= 4 && strength > 0) placeBuilding(t, 'walls', 1);
  }
  const spots = rng.shuffle(s.territories.filter((t) => !t.ownerId));
  for (const t of spots.slice(0, Math.max(4, Math.round(s.territories.length * 0.24)))) addDungeon(s, t, rng);
  for (const k of s.kingdoms) updateExploration(s, k);
  return s;
}

export function placeBuilding(t: TerritoryState, type: BuildingId, level: number) {
  t.buildings.push({ type, level, hp: maxHp(type, level), site: freeSite(t, type) });
}
/** castelo e defesas ficam no centro (site -1) */
export function freeSite(t: TerritoryState, type: BuildingId): number {
  if (['castle', 'walls', 'archer_tower', 'gatehouse', 'moat', 'traps', 'bastion'].includes(type)) return -1;
  const taken = new Set(t.buildings.map((b) => b.site)); for (let i = 0; i < t.sites.length; i++) if (!taken.has(i)) return i;
  return 0;
}
export function addDungeon(s: GameState, t: TerritoryState, rng: Rng) {
  if (s.dungeons.some((d) => d.territoryId === t.id)) return null;
  const def = rng.pick(DUNGEON_DEFS.filter((d) => d.biomes.includes(t.biome)).length ? DUNGEON_DEFS.filter((d) => d.biomes.includes(t.biome)) : DUNGEON_DEFS);
  const d = { id: newId(s, 'dg'), type: def.id, name: `${def.name} de ${t.name.split(' ').pop()}`, territoryId: t.id, difficulty: def.id === 'dragon_cave' ? 5 : rng.int(1, 4), cleared: false, discoveredBy: [] as string[], respawnRounds: 0, expeditions: [] };
  s.dungeons.push(d); return d;
}
const FIRST = ['Aldric', 'Beatriz', 'Conrado', 'Duarte', 'Elvira', 'Fernão', 'Godofredo', 'Helena', 'Isolda', 'Joaquim', 'Leonor', 'Martim', 'Nuno', 'Otávia', 'Pedro', 'Rodrigo', 'Sancha', 'Tristão', 'Urraca', 'Vasco', 'Afonso', 'Branca', 'Gonçalo', 'Inês'];
const LAST = ['da Rocha', 'de Avelar', 'Punho de Ferro', 'o Velho', 'de Montalvo', 'Lança Longa', 'Corvo Negro', 'de Valverde', 'Coração de Lobo', 'da Torre', 'Mão Firme', 'de Alencastro', 'Espada Clara', 'do Norte', 'Escudo Partido', 'de Aragunde'];
export function makeGeneral(s: GameState, ownerId: string, rng: Rng, level = 1): GeneralState {
  const used = new Set(s.generals.map((g) => g.portrait)); const free = [...Array(24).keys()].filter((i) => !used.has(i));
  const portrait = free.length ? rng.pick(free) : rng.int(0, 23);
  return { id: newId(s, 'gen'), name: `${FIRST[portrait % FIRST.length]} ${rng.pick(LAST)}`, ownerId, trait: rng.pick(TRAITS), portrait, level, xp: 0, status: 'ready', recoverRounds: 0, history: [{ round: s.round, text: 'Jurou lealdade à coroa.' }] };
}
export function abandonKingdom(s: GameState, kid: string, becomeBot: boolean) { const k = s.kingdoms.find((x) => x.id === kid); if (!k) return; k.abandoned = true; if (becomeBot) k.isBot = true; }
export function restoreKingdom(s: GameState, kid: string) { const k = s.kingdoms.find((x) => x.id === kid); if (!k || !k.abandoned || !k.alive) return; k.abandoned = false; k.isBot = false; s.confirmed = s.confirmed.filter((x) => x !== kid); }
