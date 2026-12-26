/** Identificadores canonicos usados por servidor, motor, cliente e ferramentas de arte. */
export const RESOURCES = ['gold', 'wood', 'stone', 'iron', 'food', 'arcane', 'influence'] as const;
export type ResourceId = (typeof RESOURCES)[number];
export type Resources = Record<ResourceId, number>;
export type Cost = Partial<Resources>;

/** O indice no array e o valor enviado nas matrizes do mapa. -1 = desconhecido. */
export const BIOMES = ['water', 'plains', 'forest', 'mountains', 'swamp', 'desert', 'snow'] as const;
export type BiomeId = (typeof BIOMES)[number];

export const UNITS = [
  'militia', 'infantry', 'spearman', 'archer', 'crossbowman', 'light_cavalry', 'heavy_cavalry', 'knight',
  'mercenary', 'ram', 'catapult', 'trebuchet', 'siege_tower',
  'adventurer', 'bandit', 'goblin', 'skeleton', 'orc', 'troll', 'dragon',
] as const;
export type UnitId = (typeof UNITS)[number];
export type UnitCounts = Partial<Record<UnitId, number>>;

export const BUILDINGS = [
  'castle', 'town_hall', 'market', 'warehouse', 'council_house',
  'farm', 'mill', 'sawmill', 'quarry', 'mine', 'smithy', 'workshop', 'port',
  'barracks', 'archery_range', 'stable', 'military_academy', 'arsenal', 'training_ground', 'watchtower', 'headquarters',
  'walls', 'archer_tower', 'gatehouse', 'moat', 'traps', 'bastion',
  'tavern', 'church', 'hospital', 'plaza', 'housing', 'library',
  'arcane_tower', 'magic_academy', 'ancient_temple', 'royal_monument', 'wonder',
] as const;
export type BuildingId = (typeof BUILDINGS)[number];

export const TECHS = [
  'agriculture', 'commerce', 'mining', 'administration', 'logistics',
  'metallurgy', 'armor', 'advanced_weapons', 'heavy_cavalry_doctrine', 'siege_engineering',
  'reinforced_walls', 'advanced_towers', 'trapcraft', 'fortifications', 'counter_siege',
  'medicine', 'cartography', 'diplomacy', 'alchemy', 'magic',
] as const;
export type TechId = (typeof TECHS)[number];

export const TRAITS = ['strategist', 'aggressive', 'defensive', 'inspiring', 'ruthless', 'siege_master'] as const;
export type TraitId = (typeof TRAITS)[number];

export const ATTACK_STRATEGIES = ['balanced', 'assault', 'flanking', 'cautious', 'prolonged_siege'] as const;
export type AttackStrategy = (typeof ATTACK_STRATEGIES)[number];
export const DEFENSE_STRATEGIES = ['hold', 'sally', 'skirmish', 'last_stand'] as const;
export type DefenseStrategy = (typeof DEFENSE_STRATEGIES)[number];

export const DUNGEONS = [
  'forgotten_crypt', 'abandoned_mine', 'cursed_fortress', 'dragon_cave', 'ancient_temple_ruins', 'elven_ruins', 'catacombs',
] as const;
export type DungeonTypeId = (typeof DUNGEONS)[number];

export const ARTIFACTS = [
  'crown_of_prosperity', 'sword_of_old_kings', 'ancestral_shield', 'relic_of_protection', 'arcane_tome',
  'dragon_heart', 'elven_compass', 'chalice_of_harvest',
] as const;
export type ArtifactId = (typeof ARTIFACTS)[number];

export const EVENTS = [
  'harsh_winter', 'drought', 'epidemic', 'crop_blight', 'rebellion', 'ore_discovery', 'monster_attack',
  'foreign_merchants', 'migration', 'dragon_flyover', 'ruins_discovered', 'noble_wedding',
  'harvest_festival', 'famine', 'protests', 'refugees', 'victory_celebration',
] as const;
export type EventId = (typeof EVENTS)[number];

export const SPY_MISSIONS = [
  'scout_armies', 'scout_resources', 'scout_buildings', 'uncover_treaties', 'sabotage', 'steal', 'false_intel', 'detect_plans',
] as const;
export type SpyMissionId = (typeof SPY_MISSIONS)[number];

export const TREATY_TYPES = [
  'peace', 'non_aggression', 'alliance', 'trade', 'military_support', 'territory_cession', 'vassalage', 'prisoner_ransom',
] as const;
export type TreatyType = (typeof TREATY_TYPES)[number];

export const WEATHERS = ['clear', 'rain', 'storm', 'fog', 'snow'] as const;
export type WeatherId = (typeof WEATHERS)[number];

export const KINGDOM_COLORS = ['blue', 'crimson', 'emerald', 'purple', 'gold', 'cyan', 'orange', 'silver'] as const;
export type KingdomColor = (typeof KINGDOM_COLORS)[number];
export const COLOR_HEX: Record<KingdomColor, string> = {
  blue: '#3E6FD9', crimson: '#C8323C', emerald: '#2FA866', purple: '#8E4FC2',
  gold: '#E8C02E', cyan: '#3CC4D6', orange: '#E87A2A', silver: '#D8DEE6',
};
export const EMBLEMS = ['lion', 'eagle', 'wolf', 'tower', 'sword', 'tree', 'crown', 'dragon'] as const;
export type EmblemId = (typeof EMBLEMS)[number];

export const VICTORY_TYPES = ['military', 'territorial', 'economic', 'diplomatic', 'prestige', 'wonder', 'survival'] as const;
export type VictoryType = (typeof VICTORY_TYPES)[number];

export const PHASES = ['planning', 'diplomacy', 'resolving', 'finished'] as const;
/** Fases visiveis da partida. Economia/movimento/resolucao/consequencias ocorrem dentro de 'resolving' e aparecem no relatorio. */
export type GamePhase = (typeof PHASES)[number];
export const REPORT_PHASES = ['economy', 'espionage', 'movement', 'resolution', 'consequences'] as const;
export type ReportPhase = (typeof REPORT_PHASES)[number];
