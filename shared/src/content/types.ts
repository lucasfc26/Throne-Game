import type { ArtifactId, BiomeId, BuildingId, Cost, DungeonTypeId, EventId, ResourceId, SpyMissionId, TechId, TraitId, UnitId } from '../enums';

/**
 * Efeitos sao pares chave->valor somados pelo motor. Em construcoes o valor e POR NIVEL.
 *  prod.<recurso>  producao fixa no territorio       mul.<recurso>   bonus percentual (0.1 = +10%)
 *  taxMul storage(+capacidade) lootProtect popCap growth happiness security influence research(+conhecimento e -tempo)
 *  prestige adminCap tradeRate vision spyDef spyAtk heal diseaseResist buildSpeed recruitSpeed trainXp
 *  atk.<categoria|all> def.<categoria|all> siegeDmg armyMorale armySpeed upkeepMul foodUseMul
 *  wallHp gateHp towers moat traps fortDef  (valores usados pelo motor de batalha)
 */
export type Effects = Record<string, number>;
export type UnitCategory = 'melee' | 'spear' | 'ranged' | 'cavalry' | 'siege' | 'monster';
export type DamageType = 'slash' | 'pierce' | 'blunt' | 'siege' | 'magic';
export type ArmorType = 'light' | 'medium' | 'heavy' | 'structure' | 'beast';

export interface UnitDef {
  id: UnitId; name: string; plural: string; desc: string; category: UnitCategory;
  hp: number; attack: number; defense: number; speed: number; range: number; morale: number;
  cost: Cost; upkeepGold: number; upkeepFood: number; carry: number; rounds: number;
  damageType: DamageType; armor: ArmorType;
  /** multiplicador de dano contra categorias */ strongVs: Partial<Record<UnitCategory, number>>;
  /** dano por tique contra muralha/portao/castelo */ structure: number;
  building?: { type: BuildingId; level: number }; tech?: TechId; recruitable: boolean;
}
export interface BuildingDef {
  id: BuildingId; name: string; desc: string; category: 'admin' | 'economy' | 'military' | 'defense' | 'social' | 'special';
  maxLevel: number; cost: Cost; costGrowth: number; rounds: number; hp: number;
  castleLevel: number; requires?: { type: BuildingId; level: number }[]; tech?: TechId; biomes?: BiomeId[]; coastal?: boolean;
  capitalOnly: boolean; /** nao ocupa espaco de construcao */ free?: boolean; effects: Effects; levelNames?: string[];
}
export interface TechDef { id: TechId; name: string; desc: string; branch: 'economy' | 'military' | 'defense' | 'knowledge'; tier: number; requires: TechId[]; cost: Cost; rounds: number; effects: Effects; effectText: string }
export interface NamedDef<T extends string> { id: T; name: string; desc: string }
export interface TraitDef extends NamedDef<TraitId> { effects: Effects }
export interface ArtifactDef extends NamedDef<ArtifactId> { effects: Effects; rounds: number | null }
export interface DungeonDef extends NamedDef<DungeonTypeId> { biomes: BiomeId[]; monsters: UnitId[]; boss: UnitId; bossName: string; loot: Partial<Record<ResourceId, number>>; artifacts: ArtifactId[] }
export interface EventDef extends NamedDef<EventId> { scope: 'world' | 'kingdom'; tone: 'good' | 'bad' | 'info'; rounds: number; weight: number }
export interface SpyMissionDef extends NamedDef<SpyMissionId> { cost: Cost; difficulty: number }
export interface BiomeDef { id: BiomeId; name: string; desc: string; moveCost: number; defense: number; ambush: number; cavalry: number; attrition: number; deposits: Partial<Record<ResourceId, number>> }
export interface Catalog {
  units: UnitDef[]; buildings: BuildingDef[]; techs: TechDef[]; traits: TraitDef[]; artifacts: ArtifactDef[]; dungeons: DungeonDef[];
  events: EventDef[]; missions: SpyMissionDef[]; biomes: BiomeDef[];
  resources: { id: ResourceId; name: string; desc: string }[];
  attackStrategies: { id: string; name: string; desc: string }[]; defenseStrategies: { id: string; name: string; desc: string }[];
  treaties: { id: string; name: string; desc: string }[]; victories: { id: string; name: string; desc: string }[];
  weathers: { id: string; name: string }[]; colors: { id: string; name: string; hex: string }[]; emblems: { id: string; name: string }[];
  presets: { id: string; name: string; description: string; config: unknown }[];
}
