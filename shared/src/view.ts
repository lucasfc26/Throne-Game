import type { BattleSummary } from './battle';
import type {
  ArtifactId, BiomeId, BuildingId, DungeonTypeId, EmblemId, GamePhase, KingdomColor, ReportPhase, ResourceId, Resources, TechId,
  UnitCounts, UnitId, VictoryType, WeatherId,
} from './enums';
import type { GameConfig } from './config';
import type { DefensePlan, GameOutcome, GeneralState, IntelReport, MapLink, PendingOrder, PrisonerState, ProposalState, TreatyState } from './state';

/** Tudo que UM jogador pode ver. Montado pelo motor (projectView). O cliente so apresenta: custos, bloqueios e previsoes ja vem calculados. */
export interface KingdomView {
  gameId?: string;
  round: number; phase: GamePhase; weather: WeatherId; config: GameConfig;
  me: MyKingdomView;
  kingdoms: OtherKingdomView[];
  territories: TerritoryView[];
  armies: ArmyView[];
  generals: GeneralState[];
  dungeons: DungeonView[];
  treaties: TreatyState[]; proposals: ProposalState[];
  prisoners: PrisonerState[];
  events: { type: string; name: string; text: string; roundsLeft: number; territoryId: number | null; mine: boolean }[];
  orders: PendingOrder[];
  confirmed: boolean;
  victory: { type: VictoryType; name: string; progress: number; goal: number; leader: string | null; text: string }[];
  outcome: GameOutcome | null;
}

export interface MyKingdomView {
  id: string; name: string; rulerName: string; color: KingdomColor; emblem: EmblemId; alive: boolean; capitalId: number;
  /** estoque atual, ja descontadas as ordens pendentes em 'available' */
  resources: Resources; available: Resources; storage: Resources;
  /** previsao liquida para a proxima rodada */
  forecast: Resources; breakdown: { label: string; resource: ResourceId; amount: number }[];
  taxRate: number; morale: number; moraleLabel: string; moraleFactors: { label: string; amount: number }[];
  security: number; reputation: number; prestige: number;
  population: number; populationCap: number; populationGrowth: number; unemployment: number;
  techs: TechId[]; researching: { tech: TechId; roundsLeft: number } | null;
  techOptions: { tech: TechId; cost: Partial<Resources>; rounds: number; available: boolean; reason: string }[];
  artifacts: { id: ArtifactId; roundsLeft: number | null }[];
  overlordId: string | null; tributePercent: number; vassals: string[];
  territoryCount: number; territoryLimit: number; armySize: number;
  hireGeneral: { cost: Partial<Resources>; available: boolean; reason: string };
  exchangeRates: { available: boolean; reason: string; /** quanto se recebe de 'get' por 1 'give' */ rates: Record<ResourceId, Record<ResourceId, number>> };
  spy: { missions: { id: string; cost: Partial<Resources>; available: boolean; reason: string }[]; capacity: number };
  maxAdventurers: number; adventurerCost: Partial<Resources>;
  history: { round: number; gold: number; population: number; morale: number; army: number; territories: number; prestige: number }[];
  stats: Record<string, number>;
  intel: IntelReport[];
}

export interface OtherKingdomView {
  id: string; name: string; rulerName: string; color: KingdomColor; emblem: EmblemId; isBot: boolean; alive: boolean; online?: boolean;
  /** null enquanto nao encontrado (nevoa) */
  met: boolean; relation: 'self' | 'neutral' | 'war' | 'peace' | 'non_aggression' | 'alliance' | 'vassal' | 'overlord';
  reputation: number; prestige: number; overlordId: string | null;
  /** faixa publica aproximada: 'fraco' | 'mediano' | 'forte' | 'temivel' | '?' */
  militaryHint: string; territoryCount: number | null;
}

export interface BuildingView { type: BuildingId; level: number; hp: number; maxHp: number; site: number; targetLevel?: number; roundsLeft?: number; /** so em predios meus danificados */ repair?: { cost: Partial<Resources>; available: boolean; reason: string } }
export interface BuildOption {
  building: BuildingId; nextLevel: number; cost: Partial<Resources>; rounds: number; available: boolean; reason: string;
  /** beneficio do proximo nivel, em texto */ effect: string;
}
export interface RecruitOption { unit: UnitId; cost: Partial<Resources>; rounds: number; max: number; available: boolean; reason: string }

export interface TerritoryView {
  id: number;
  /** unknown = so o contorno e conhecido (vizinho de area explorada) */
  vis: 'unknown' | 'explored' | 'visible';
  name: string; center: [number, number]; neighbors: number[];
  biome: BiomeId | null; ownerId: string | null; capitalOf: string | null;
  sites: [number, number][]; coastal: boolean; strategicValue: number; deposits: Partial<Record<ResourceId, number>>;
  buildings: BuildingView[];
  population: number | null; unrest: number | null;
  /** rodada da informacao quando 'explored' */ asOf: number | null;
  /** exata se for meu/aliado; senao estimativa textual */
  garrison: UnitCounts | null; garrisonHint: string;
  /** apenas territorios meus */
  own?: {
    production: Partial<Resources>; wounded: UnitCounts; training: { unit: string; count: number; roundsLeft: number }[]; defense: DefensePlan;
    buildOptions: BuildOption[]; recruitOptions: RecruitOption[]; slotsUsed: number; slotsMax: number; defensePower: number;
  };
}

export interface ArmyView {
  id: string; name: string; ownerId: string; color: KingdomColor; mine: boolean;
  territoryId: number; previousTerritoryId: number;
  /** so para exercitos meus/aliados */ path: number[] | null; mode: string | null; eta: number | null;
  /** exata se meu/aliado; null caso contrario */ units: UnitCounts | null; size: number; sizeHint: string;
  /** unidade mais numerosa, para o sprite no mapa */ lead: UnitId;
  generalId: string | null; morale: number | null; supplied: boolean | null; provisions: number | null; strategy: string | null; siegeRounds: number;
  /** consumo de alimento por rodada */ foodPerRound: number | null;
}

export interface DungeonView {
  id: string; type: DungeonTypeId; name: string; territoryId: number; difficulty: number; cleared: boolean; respawnRounds: number;
  expedition: { adventurers: number; roundsLeft: number } | null; available: boolean; reason: string;
  /** chance estimada para 10/20/30 aventureiros */ odds: { adventurers: number; chance: number }[];
}

/** Enviado ao entrar e apos cada rodada. Ladrilhos desconhecidos: biome -1; territory permanece se o contorno e conhecido, senao -1. */
export interface MapView { width: number; height: number; biome: number[]; territory: number[]; rivers: number[]; links: MapLink[] }

export interface MarchVisual {
  armyId: string; name: string; ownerId: string | null; color: KingdomColor | null; lead: UnitId; size: number;
  /** territorios percorridos nesta rodada, incluindo o inicial */ path: number[];
  outcome: 'arrived' | 'marching' | 'battle' | 'retreated' | 'destroyed';
}
export interface ReportItem { icon: string; text: string; tone: 'good' | 'bad' | 'info' | 'war' | 'diplomacy'; territoryId?: number }
export interface RoundReport {
  round: number; weather: WeatherId;
  phases: { phase: ReportPhase; items: ReportItem[] }[];
  income: Resources;
  marches: MarchVisual[];
  battles: BattleSummary[];
}

/** Resposta de preview.march */
export interface MarchPreview {
  ok: boolean; error?: string; path: number[]; rounds: number; foodPerRound: number; foodTotal: number; speed: number;
  terrain: string[]; risks: string[];
  /** so em attack: estimativa com o que se sabe do alvo */
  estimate: { chance: number; confidence: 'baixa' | 'media' | 'alta'; myPower: number; enemyPower: number; notes: string[] } | null;
}
