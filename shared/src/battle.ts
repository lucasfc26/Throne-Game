import { BiomeId, BuildingId, KingdomColor, Resources, TraitId, UnitId, WeatherId } from './enums';

export type BattleKind = 'field' | 'siege' | 'interception' | 'ambush' | 'dungeon' | 'rebellion';
export const BATTLE_STAGES = ['march', 'recon', 'clash', 'siege', 'invasion', 'inner', 'keep', 'result'] as const;
export type BattleStage = (typeof BATTLE_STAGES)[number];
export type SideId = 'a' | 'd';
/** Onde o grupo esta posicionado. Atacantes sempre 'field'. */
export type BattlePost = 'field' | 'walls' | 'keep' | 'reserve';

export interface BattleGroup {
  /** Ex.: "a0", "d3". Estavel durante toda a batalha. */
  id: string; side: SideId; kingdomId: string | null; color: KingdomColor | null;
  unit: UnitId; post: BattlePost; count: number;
}

export type BattleActionKind =
  | 'shoot' | 'melee' | 'charge' | 'bombard' | 'ram' | 'tower_shot' | 'trap' | 'fire'
  | 'gate_broken' | 'wall_broken' | 'climb' | 'enter' | 'reserve_joins' | 'castle_hit' | 'castle_falls'
  | 'general_wounded' | 'general_killed' | 'morale_break' | 'rout' | 'rally' | 'surrender';

export interface BattleAction {
  k: BattleActionKind;
  /** id de grupo, ou estrutura ('wall' | 'gate' | 'castle' | 'tower') */
  from?: string; to?: string;
  /** baixas causadas (homens) ou dano estrutural */
  n?: number;
}

/** Um quadro = um tique do motor. O visualizador interpola entre quadros (~1,1 s cada em 1x). */
export interface BattleFrame {
  t: number; stage: BattleStage;
  /** homens vivos em campo por grupo, AO FINAL do tique */
  counts: Record<string, number>;
  morale: { a: number; d: number };
  /** pontos de vida restantes; 0 quando inexistente/destruido */
  wall: number; gate: number; castle: number;
  actions: BattleAction[];
}

export interface BattleGeneral { id: string; name: string; trait: TraitId; level: number; portrait: number }

export interface BattleSide {
  /** Primeiro = lider do lado; demais = aliados. id null = neutros/monstros. */
  kingdoms: { id: string | null; name: string; color: KingdomColor | null }[];
  general: BattleGeneral | null;
  strategy: string;
  /** poder estimado no inicio, para a barra comparativa */
  power: number;
}

export interface BattleFort {
  wallLevel: number; wallMax: number; gateMax: number; towers: number; moat: number; traps: number;
  castleLevel: number; castleMax: number;
  /** construcoes para compor o fundo da cidade */
  buildings: { type: BuildingId; level: number }[];
}

export interface GroupResult { start: number; dead: number; wounded: number; survived: number }

export interface BattleResult {
  winner: SideId; reason: string;
  castleDamage: number; territoryCaptured: boolean; kingdomFallen: string | null;
  loot: Resources; destroyed: BuildingId[];
  groups: Record<string, GroupResult>;
  generals: { side: SideId; id: string; name: string; xpGained: number; level: number; fate: 'ok' | 'wounded' | 'killed' | 'captured' }[];
}

export interface BattleRecord {
  id: string; round: number; seed: number; kind: BattleKind;
  territoryId: number; territoryName: string; biome: BiomeId; weather: WeatherId;
  sides: { a: BattleSide; d: BattleSide };
  fort: BattleFort | null;
  groups: BattleGroup[];
  frames: BattleFrame[];
  /** narracao em portugues; t = indice do quadro */
  timeline: { t: number; stage: BattleStage; text: string }[];
  result: BattleResult;
}

export interface BattleSummary {
  id: string; round: number; kind: BattleKind; territoryId: number; territoryName: string;
  attacker: string; defender: string; attackerId: string | null; defenderId: string | null;
  attackerColor: KingdomColor | null; defenderColor: KingdomColor | null;
  winner: SideId; losses: { a: number; d: number }; captured: boolean;
  /** true se o jogador participou (assistir automaticamente) */
  involved: boolean;
}
