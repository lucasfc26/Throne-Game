import type { GameConfig } from './config';
import type {
  ArtifactId, AttackStrategy, BiomeId, BuildingId, DefenseStrategy, DungeonTypeId, EmblemId, EventId, GamePhase, KingdomColor,
  ResourceId, Resources, SpyMissionId, TechId, TraitId, TreatyType, UnitCounts, VictoryType, WeatherId,
} from './enums';
import type { Order, TreatyTerms } from './orders';

/** Estado autoritativo COMPLETO. Nunca sai do servidor: clientes recebem KingdomView (view.ts). 100% serializavel em JSON. */
export interface GameState {
  version: 1; seed: number; rngCounter: number; idCounter: number;
  config: GameConfig; round: number; phase: GamePhase; weather: WeatherId;
  map: WorldMap;
  territories: TerritoryState[];
  kingdoms: KingdomState[];
  armies: ArmyState[];
  generals: GeneralState[];
  dungeons: DungeonState[];
  treaties: TreatyState[]; proposals: ProposalState[]; wars: WarState[]; prisoners: PrisonerState[];
  /** ordens secretas por reino, da rodada corrente */
  orders: Record<string, PendingOrder[]>;
  /** historico de clientOrderId aceitos nesta rodada (anti-replay) */
  usedOrderKeys: string[];
  confirmed: string[];
  activeEvents: ActiveEvent[];
  winner: GameOutcome | null;
}

export interface WorldMap {
  width: number; height: number;
  /** indice em BIOMES por ladrilho (linha a linha) */
  biome: number[];
  /** id do territorio por ladrilho; -1 = agua */
  territory: number[];
  /** ladrilhos com rio (sobreposto ao bioma) */
  rivers: number[];
  links: MapLink[];
}
export interface MapLink { a: number; b: number; river: boolean; /** ladrilhos do centro de a ate o centro de b */ path: number[] }

export interface BuildingState { type: BuildingId; level: number; hp: number; /** posicao fixa de construcao (indice em sites) */ site: number; /** em obra: nivel alvo e rodadas restantes */ targetLevel?: number; roundsLeft?: number }
export interface DefensePlan { outer: number; walls: number; keep: number; reserve: number; strategy: DefenseStrategy; generalId?: string }

export interface TerritoryState {
  id: number; name: string; biome: BiomeId; ownerId: string | null;
  /** ladrilho central [x,y] (castelo/vila) e locais de construcao */
  center: [number, number]; sites: [number, number][];
  neighbors: number[]; coastal: boolean; strategicValue: number;
  /** riqueza natural: multiplicador por recurso */
  deposits: Partial<Record<ResourceId, number>>;
  population: number; unrest: number;
  buildings: BuildingState[];
  garrison: UnitCounts; wounded: UnitCounts;
  /** tropas em treinamento */
  training: { unit: string; count: number; roundsLeft: number }[];
  defense: DefensePlan;
  /** reino cuja capital fica aqui */
  capitalOf: string | null;
  recentlyConquered: number;
}

export interface KingdomState {
  id: string; name: string; rulerName: string; color: KingdomColor; emblem: EmblemId;
  isBot: boolean; botDifficulty: 'easy' | 'normal' | 'hard'; abandoned: boolean;
  alive: boolean; eliminatedRound: number | null; capitalId: number;
  resources: Resources; taxRate: number; morale: number; security: number;
  /** 0-100; cai com traicoes */
  reputation: number; prestige: number;
  techs: TechId[]; researching: { tech: TechId; roundsLeft: number } | null;
  artifacts: { id: ArtifactId; roundsLeft: number | null }[];
  overlordId: string | null; tributePercent: number;
  explored: number[];
  /** ultimo retrato conhecido de territorios explorados fora de visao */
  memory: Record<number, { ownerId: string | null; round: number; buildings: { type: BuildingId; level: number }[] }>;
  debtRounds: number; hungerRounds: number;
  stats: { battlesWon: number; battlesLost: number; kills: number; losses: number; built: number; betrayals: number; dungeonsCleared: number; goldEarned: number };
  history: { round: number; gold: number; population: number; morale: number; army: number; territories: number; prestige: number }[];
  /** relatorios de espionagem recentes (so o dono ve) */
  intel: IntelReport[];
  falseIntelAgainst: { kingdomId: string; roundsLeft: number }[];
}

export interface ArmyState {
  id: string; name: string; ownerId: string; units: UnitCounts; generalId: string | null;
  territoryId: number; previousTerritoryId: number;
  /** proximos territorios (sem o atual) */
  path: number[]; progress: number;
  mode: 'hold' | 'move' | 'attack' | 'ambush' | 'reinforce'; strategy: AttackStrategy; onConquest: 'annex' | 'vassalize';
  provisions: number; morale: number; experience: number; supplied: boolean;
  /** rodadas de cerco acumuladas no territorio atual */
  siegeRounds: number;
}

export interface GeneralState {
  id: string; name: string; ownerId: string; trait: TraitId; portrait: number; level: number; xp: number;
  status: 'ready' | 'wounded' | 'captured' | 'dead'; recoverRounds: number;
  history: { round: number; text: string }[];
}
export interface DungeonState {
  id: string; type: DungeonTypeId; name: string; territoryId: number; difficulty: number; cleared: boolean; discoveredBy: string[]; respawnRounds: number;
  expeditions: { kingdomId: string; adventurers: number; caution: 'careful' | 'normal' | 'greedy'; roundsLeft: number }[];
}
export interface TreatyState { id: string; type: TreatyType; a: string; b: string; terms: TreatyTerms; startedRound: number; /** null = permanente */ roundsLeft: number | null }
export interface ProposalState { id: string; from: string; to: string; treaty: TreatyType; terms: TreatyTerms; message: string; round: number }
export interface WarState { a: string; b: string; since: number }
export interface PrisonerState { id: string; kind: 'general' | 'spy'; name: string; generalId: string | null; ownerId: string; heldBy: string; round: number }
export interface IntelReport { id: string; round: number; mission: SpyMissionId; targetId: string; success: boolean; caught: boolean; title: string; lines: string[] }
export interface ActiveEvent { id: string; type: EventId; kingdomId: string | null; territoryId: number | null; roundsLeft: number; intensity: number }
export interface PendingOrder { id: string; key: string; order: Order; cost: Partial<Resources>; summary: string }
export interface ScoreRow { kingdomId: string; name: string; color: KingdomColor; alive: boolean; total: number; territories: number; prestige: number; wealth: number; military: number; diplomacy: number }
export interface GameOutcome { winnerIds: string[]; type: VictoryType | 'score' | 'draw'; text: string; scores: ScoreRow[] }
