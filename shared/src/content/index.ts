import { COLOR_HEX, KINGDOM_COLORS, ResourceId, UnitId, BuildingId, TechId, BiomeId, TraitId, ArtifactId, DungeonTypeId, EventId, SpyMissionId } from '../enums';
import { PRESETS } from '../config';
import { BUILDING_DEFS } from './buildings';
import { TECH_DEFS } from './techs';
import { UNIT_DEFS } from './units';
import type { ArtifactDef, BiomeDef, BuildingDef, Catalog, DungeonDef, EventDef, SpyMissionDef, TechDef, TraitDef, UnitDef } from './types';
export * from './types';
export { BUILDING_DEFS, TECH_DEFS, UNIT_DEFS };

export const BIOME_DEFS: BiomeDef[] = [
  { id: 'water', name: 'Água', desc: 'Lagos e mares. Intransponível sem porto.', moveCost: 99, defense: 0, ambush: 0, cavalry: 1, attrition: 0, deposits: {} },
  { id: 'plains', name: 'Planície', desc: 'Campos abertos, boas colheitas e terreno ideal para cavalaria.', moveCost: 1, defense: 0, ambush: 0, cavalry: 1.2, attrition: 0, deposits: { food: 1.4, wood: 0.7, stone: 0.7, iron: 0.6, gold: 1.1 } },
  { id: 'forest', name: 'Floresta', desc: 'Madeira em abundância e esconderijos para emboscadas.', moveCost: 1.5, defense: 0.1, ambush: 0.35, cavalry: 0.8, attrition: 0, deposits: { wood: 1.6, food: 0.9, stone: 0.7, iron: 0.7 } },
  { id: 'mountains', name: 'Montanha', desc: 'Passagens estreitas, defesa natural e minério.', moveCost: 2, defense: 0.25, ambush: 0.25, cavalry: 0.65, attrition: 0.01, deposits: { stone: 1.6, iron: 1.7, food: 0.5, wood: 0.7 } },
  { id: 'swamp', name: 'Pântano', desc: 'Marcha lenta, criaturas e doenças.', moveCost: 2, defense: 0.08, ambush: 0.2, cavalry: 0.6, attrition: 0.03, deposits: { arcane: 1.5, food: 0.7, wood: 1, iron: 0.8, stone: 0.5 } },
  { id: 'desert', name: 'Deserto', desc: 'Recursos escassos, oásis e ruínas antigas.', moveCost: 1.5, defense: 0, ambush: 0.05, cavalry: 1, attrition: 0.03, deposits: { gold: 1.3, food: 0.4, wood: 0.3, stone: 1.1, iron: 1, arcane: 1.4 } },
  { id: 'snow', name: 'Terras nevadas', desc: 'Nevascas e marcha penosa, com recursos raros.', moveCost: 1.8, defense: 0.12, ambush: 0.1, cavalry: 0.75, attrition: 0.03, deposits: { iron: 1.4, arcane: 1.4, food: 0.5, wood: 1.1, stone: 1.1 } },
];
export const TRAIT_DEFS: TraitDef[] = [
  { id: 'strategist', name: 'Estrategista', desc: 'Lê o campo de batalha antes de todos.', effects: { 'atk.all': 0.06, 'def.all': 0.06 } },
  { id: 'aggressive', name: 'Agressivo', desc: 'Investidas devastadoras, menos cautela.', effects: { 'atk.all': 0.14, 'def.all': -0.05 } },
  { id: 'defensive', name: 'Defensivo', desc: 'Cede terreno a preço de sangue.', effects: { 'def.all': 0.15 } },
  { id: 'inspiring', name: 'Inspirador', desc: 'As tropas lutam até o fim ao seu lado.', effects: { armyMorale: 15 } },
  { id: 'ruthless', name: 'Impiedoso', desc: 'Persegue quem foge e não faz prisioneiros.', effects: { 'atk.all': 0.06, pursuit: 0.5, armyMorale: -4 } },
  { id: 'siege_master', name: 'Especialista em cerco', desc: 'Nenhuma muralha resiste por muito tempo.', effects: { siegeDmg: 0.35 } },
];
export const ARTIFACT_DEFS: ArtifactDef[] = [
  { id: 'crown_of_prosperity', name: 'Coroa da prosperidade', desc: '+15% ouro e povo mais feliz.', effects: { 'mul.gold': 0.15, happiness: 5 }, rounds: null },
  { id: 'sword_of_old_kings', name: 'Espada dos antigos reis', desc: '+10% ataque de todas as tropas.', effects: { 'atk.all': 0.1 }, rounds: null },
  { id: 'ancestral_shield', name: 'Escudo ancestral', desc: '+10% defesa de todas as tropas.', effects: { 'def.all': 0.1 }, rounds: null },
  { id: 'relic_of_protection', name: 'Relíquia de proteção', desc: '+30% resistência das muralhas por 10 rodadas.', effects: { wallMul: 0.3 }, rounds: 10 },
  { id: 'arcane_tome', name: 'Tomo arcano', desc: '+8 conhecimento por rodada e pesquisa mais rápida.', effects: { 'prod.arcane': 8, research: 0.1 }, rounds: null },
  { id: 'dragon_heart', name: 'Coração de dragão', desc: 'Exércitos sem medo: +15 de moral e +8% ataque.', effects: { armyMorale: 15, 'atk.all': 0.08, prestige: 10 }, rounds: null },
  { id: 'elven_compass', name: 'Bússola élfica', desc: 'Marcha 20% mais rápida e enxerga mais longe.', effects: { armySpeed: 0.2, vision: 1 }, rounds: null },
  { id: 'chalice_of_harvest', name: 'Cálice da colheita', desc: '+25% alimentos por 12 rodadas.', effects: { 'mul.food': 0.25 }, rounds: 12 },
];
export const DUNGEON_DEFS: DungeonDef[] = [
  { id: 'forgotten_crypt', name: 'Cripta esquecida', desc: 'Lápides sem nome e passos no escuro.', biomes: ['plains', 'forest', 'swamp'], monsters: ['skeleton'], boss: 'troll', bossName: 'Guardião da Cripta', loot: { gold: 180, arcane: 20 }, artifacts: ['relic_of_protection', 'arcane_tome'] },
  { id: 'abandoned_mine', name: 'Mina abandonada', desc: 'Os goblins chegaram depois que o ouro acabou.', biomes: ['mountains', 'snow'], monsters: ['goblin'], boss: 'orc', bossName: 'Chefe Mastiga-Pedra', loot: { iron: 150, stone: 180, gold: 90 }, artifacts: ['ancestral_shield'] },
  { id: 'cursed_fortress', name: 'Fortaleza amaldiçoada', desc: 'A guarnição nunca abandonou seus postos.', biomes: ['plains', 'mountains', 'snow'], monsters: ['skeleton', 'orc'], boss: 'troll', bossName: 'Castelão Maldito', loot: { gold: 300, iron: 80 }, artifacts: ['sword_of_old_kings', 'ancestral_shield'] },
  { id: 'dragon_cave', name: 'Caverna de dragões', desc: 'Ossos chamuscados cobrem a entrada.', biomes: ['mountains', 'desert', 'snow'], monsters: ['goblin', 'orc'], boss: 'dragon', bossName: 'Vharok, o Rubro', loot: { gold: 700, arcane: 60 }, artifacts: ['dragon_heart', 'crown_of_prosperity'] },
  { id: 'ancient_temple_ruins', name: 'Templo antigo', desc: 'Um culto esquecido ainda acende as velas.', biomes: ['desert', 'swamp'], monsters: ['skeleton', 'goblin'], boss: 'troll', bossName: 'Ídolo Desperto', loot: { arcane: 60, gold: 160, influence: 25 }, artifacts: ['chalice_of_harvest', 'arcane_tome'] },
  { id: 'elven_ruins', name: 'Ruínas élficas', desc: 'Torres brancas engolidas por raízes.', biomes: ['forest', 'plains'], monsters: ['goblin', 'orc'], boss: 'troll', bossName: 'Guardião de Raízes', loot: { arcane: 40, wood: 200, influence: 20 }, artifacts: ['elven_compass', 'chalice_of_harvest'] },
  { id: 'catacombs', name: 'Catacumbas subterrâneas', desc: 'Quilômetros de túneis sob terras sem dono.', biomes: ['plains', 'desert', 'swamp', 'forest'], monsters: ['skeleton', 'goblin'], boss: 'orc', bossName: 'Rei dos Ossos', loot: { gold: 240, stone: 100, arcane: 20 }, artifacts: ['crown_of_prosperity', 'sword_of_old_kings'] },
];
export const EVENT_DEFS: EventDef[] = [
  { id: 'harsh_winter', name: 'Inverno rigoroso', desc: 'Neve cobre as estradas: -30% alimentos e marcha mais lenta.', scope: 'world', tone: 'bad', rounds: 3, weight: 3 },
  { id: 'drought', name: 'Seca', desc: 'Os rios minguam: -25% alimentos.', scope: 'world', tone: 'bad', rounds: 2, weight: 3 },
  { id: 'epidemic', name: 'Epidemia', desc: 'A peste se espalha e leva parte da população.', scope: 'kingdom', tone: 'bad', rounds: 2, weight: 3 },
  { id: 'crop_blight', name: 'Praga agrícola', desc: 'As lavouras apodrecem: -40% alimentos.', scope: 'kingdom', tone: 'bad', rounds: 2, weight: 3 },
  { id: 'rebellion', name: 'Rebelião', desc: 'Rebeldes tomam em armas um dos seus territórios.', scope: 'kingdom', tone: 'bad', rounds: 0, weight: 0 },
  { id: 'ore_discovery', name: 'Descoberta de minério', desc: 'Um novo veio enriquece as minas de um território.', scope: 'kingdom', tone: 'good', rounds: 0, weight: 4 },
  { id: 'monster_attack', name: 'Ataque de monstros', desc: 'Criaturas atacam um território desprotegido.', scope: 'kingdom', tone: 'bad', rounds: 0, weight: 3 },
  { id: 'foreign_merchants', name: 'Mercadores estrangeiros', desc: 'Caravanas exóticas: ouro extra e trocas melhores.', scope: 'kingdom', tone: 'good', rounds: 2, weight: 4 },
  { id: 'migration', name: 'Migração populacional', desc: 'Famílias inteiras chegam em busca de vida nova.', scope: 'kingdom', tone: 'good', rounds: 0, weight: 4 },
  { id: 'dragon_flyover', name: 'Dragão nos céus', desc: 'Uma sombra cruza os territórios e o povo treme.', scope: 'world', tone: 'bad', rounds: 1, weight: 2 },
  { id: 'ruins_discovered', name: 'Descoberta de ruínas', desc: 'Uma nova masmorra foi encontrada.', scope: 'world', tone: 'info', rounds: 0, weight: 2 },
  { id: 'noble_wedding', name: 'Casamento entre nobres', desc: 'Festa real: influência, moral e prestígio.', scope: 'kingdom', tone: 'good', rounds: 0, weight: 3 },
  { id: 'harvest_festival', name: 'Festa da colheita', desc: 'Celeiros cheios e povo em festa.', scope: 'kingdom', tone: 'good', rounds: 1, weight: 0 },
  { id: 'famine', name: 'Fome', desc: 'Sem alimentos, o povo morre ou parte.', scope: 'kingdom', tone: 'bad', rounds: 0, weight: 0 },
  { id: 'protests', name: 'Protestos', desc: 'O povo toma as ruas contra os impostos.', scope: 'kingdom', tone: 'bad', rounds: 1, weight: 0 },
  { id: 'refugees', name: 'Chegada de refugiados', desc: 'Gente que foge da guerra busca abrigo no seu reino.', scope: 'kingdom', tone: 'info', rounds: 0, weight: 0 },
  { id: 'victory_celebration', name: 'Celebração de vitória', desc: 'O reino comemora o triunfo do exército.', scope: 'kingdom', tone: 'good', rounds: 1, weight: 0 },
];
export const MISSION_DEFS: SpyMissionDef[] = [
  { id: 'scout_armies', name: 'Investigar exércitos', desc: 'Revela tropas e posições.', cost: { gold: 40, influence: 6 }, difficulty: 0.25 },
  { id: 'scout_resources', name: 'Descobrir recursos', desc: 'Revela o tesouro inimigo.', cost: { gold: 30, influence: 5 }, difficulty: 0.2 },
  { id: 'scout_buildings', name: 'Identificar construções', desc: 'Mapeia as construções da capital.', cost: { gold: 30, influence: 5 }, difficulty: 0.2 },
  { id: 'uncover_treaties', name: 'Descobrir alianças', desc: 'Expõe tratados secretos.', cost: { gold: 50, influence: 8 }, difficulty: 0.3 },
  { id: 'sabotage', name: 'Sabotar estrutura', desc: 'Danifica uma construção inimiga.', cost: { gold: 90, influence: 15 }, difficulty: 0.45 },
  { id: 'steal', name: 'Roubar recursos', desc: 'Desvia parte do tesouro.', cost: { gold: 60, influence: 15 }, difficulty: 0.45 },
  { id: 'false_intel', name: 'Plantar informação falsa', desc: 'O alvo verá suas forças maiores do que são por 3 rodadas.', cost: { gold: 60, influence: 10 }, difficulty: 0.3 },
  { id: 'detect_plans', name: 'Detectar planos', desc: 'Descobre para onde marcham os exércitos do alvo.', cost: { gold: 70, influence: 12 }, difficulty: 0.4 },
];
const RESOURCE_INFO: Catalog['resources'] = [
  { id: 'gold', name: 'Ouro', desc: 'Move tudo: obras, tropas, diplomacia e comércio.' },
  { id: 'wood', name: 'Madeira', desc: 'Construções, máquinas de cerco e navios.' },
  { id: 'stone', name: 'Pedra', desc: 'Castelos, torres e muralhas.' },
  { id: 'iron', name: 'Ferro', desc: 'Armas, armaduras e tropas de elite.' },
  { id: 'food', name: 'Alimentos', desc: 'Sustentam o povo e os exércitos.' },
  { id: 'arcane', name: 'Conhecimento arcano', desc: 'Pesquisa e estruturas mágicas.' },
  { id: 'influence', name: 'Influência', desc: 'Diplomacia, acordos e espionagem.' },
];
export const ATTACK_STRATEGY_INFO = [
  { id: 'balanced', name: 'Equilibrado', desc: 'Sem riscos nem vantagens especiais.' },
  { id: 'assault', name: 'Assalto total', desc: '+15% ataque, -10% defesa. Forte contra Escaramuça.' },
  { id: 'flanking', name: 'Flanqueamento', desc: 'Cavalaria +25% no campo. Forte contra Surtida.' },
  { id: 'cautious', name: 'Avanço cauteloso', desc: '+12% defesa, -8% ataque; recua antes do desastre.' },
  { id: 'prolonged_siege', name: 'Cerco prolongado', desc: 'Bombardeia e cerca sem assaltar até romper a muralha. Pode levar várias rodadas.' },
];
export const DEFENSE_STRATEGY_INFO = [
  { id: 'hold', name: 'Manter posição', desc: '+10% defesa nas muralhas.' },
  { id: 'sally', name: 'Surtida', desc: 'Ataca as máquinas de cerco no campo. Forte contra Cerco prolongado.' },
  { id: 'skirmish', name: 'Escaramuça', desc: 'Atiradores +15%. Forte contra Avanço cauteloso.' },
  { id: 'last_stand', name: 'Resistência final', desc: 'Ninguém foge: moral não quebra, mas as perdas são maiores.' },
];
const RESOURCE_COLOR_NAMES: Record<string, string> = { blue: 'Azul real', crimson: 'Carmesim', emerald: 'Esmeralda', purple: 'Roxo imperial', gold: 'Dourado', cyan: 'Ciano', orange: 'Laranja', silver: 'Prata' };
export const CATALOG: Catalog = {
  units: UNIT_DEFS, buildings: BUILDING_DEFS, techs: TECH_DEFS, traits: TRAIT_DEFS, artifacts: ARTIFACT_DEFS, dungeons: DUNGEON_DEFS,
  events: EVENT_DEFS, missions: MISSION_DEFS, biomes: BIOME_DEFS, resources: RESOURCE_INFO,
  attackStrategies: ATTACK_STRATEGY_INFO, defenseStrategies: DEFENSE_STRATEGY_INFO,
  treaties: [
    { id: 'peace', name: 'Paz', desc: 'Encerra a guerra entre os reinos.' },
    { id: 'non_aggression', name: 'Não agressão', desc: 'Ninguém ataca durante o prazo combinado.' },
    { id: 'alliance', name: 'Aliança', desc: 'Defesa mútua, passagem livre e visão compartilhada.' },
    { id: 'trade', name: 'Comércio', desc: 'Troca de recursos a cada rodada pelo prazo combinado.' },
    { id: 'military_support', name: 'Apoio militar', desc: 'Ambos entram em guerra contra um alvo comum.' },
    { id: 'territory_cession', name: 'Cessão territorial', desc: 'Entrega um território em troca de recursos.' },
    { id: 'vassalage', name: 'Vassalagem', desc: 'O vassalo paga tributo e recebe proteção.' },
    { id: 'prisoner_ransom', name: 'Resgate', desc: 'Liberta um prisioneiro mediante pagamento.' },
  ],
  victories: [
    { id: 'military', name: 'Dominação militar', desc: 'Elimine ou submeta todos os rivais.' },
    { id: 'territorial', name: 'Dominação territorial', desc: 'Controle a porcentagem definida do mapa.' },
    { id: 'economic', name: 'Vitória econômica', desc: 'Acumule a riqueza definida.' },
    { id: 'diplomatic', name: 'Vitória diplomática', desc: 'Alcance a influência definida com pactos com metade dos reinos.' },
    { id: 'prestige', name: 'Prestígio', desc: 'Acumule prestígio com obras, conquistas e feitos.' },
    { id: 'wonder', name: 'Maravilhas', desc: 'Conclua as maravilhas exigidas.' },
    { id: 'survival', name: 'Sobrevivência', desc: 'Seja o último reino independente.' },
  ],
  weathers: [{ id: 'clear', name: 'Céu limpo' }, { id: 'rain', name: 'Chuva' }, { id: 'storm', name: 'Tempestade' }, { id: 'fog', name: 'Neblina' }, { id: 'snow', name: 'Nevasca' }],
  colors: KINGDOM_COLORS.map((id) => ({ id, name: RESOURCE_COLOR_NAMES[id], hex: COLOR_HEX[id] })),
  emblems: [['lion', 'Leão'], ['eagle', 'Águia'], ['wolf', 'Lobo'], ['tower', 'Torre'], ['sword', 'Espada'], ['tree', 'Árvore'], ['crown', 'Coroa'], ['dragon', 'Dragão']].map(([id, name]) => ({ id, name })),
  presets: Object.entries(PRESETS).map(([id, p]) => ({ id, ...p })),
};
const index = <K extends string, T extends { id: K }>(list: T[]) => Object.fromEntries(list.map((x) => [x.id, x])) as Record<K, T>;
export const UNIT = index<UnitId, UnitDef>(UNIT_DEFS);
export const BUILDING = index<BuildingId, BuildingDef>(BUILDING_DEFS);
export const TECH = index<TechId, TechDef>(TECH_DEFS);
export const BIOME = index<BiomeId, BiomeDef>(BIOME_DEFS);
export const TRAIT = index<TraitId, TraitDef>(TRAIT_DEFS);
export const ARTIFACT = index<ArtifactId, ArtifactDef>(ARTIFACT_DEFS);
export const DUNGEON = index<DungeonTypeId, DungeonDef>(DUNGEON_DEFS);
export const EVENT = index<EventId, EventDef>(EVENT_DEFS);
export const MISSION = index<SpyMissionId, SpyMissionDef>(MISSION_DEFS);
export const RESOURCE_NAME = Object.fromEntries(RESOURCE_INFO.map((r) => [r.id, r.name])) as Record<ResourceId, string>;
