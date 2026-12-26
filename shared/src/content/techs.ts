import type { TechDef } from './types';
const t = (id: TechDef['id'], name: string, branch: TechDef['branch'], tier: number, requires: TechDef['requires'], desc: string, effectText: string, effects: TechDef['effects']): TechDef =>
  ({ id, name, branch, tier, requires, desc, effectText, effects, rounds: tier + 1, cost: { gold: [100, 200, 350, 550][tier - 1], arcane: [15, 40, 80, 140][tier - 1] } });
export const TECH_DEFS: TechDef[] = [
  t('agriculture', 'Agricultura avançada', 'economy', 1, [], 'Rotação de culturas e arados pesados.', '+20% alimentos', { 'mul.food': 0.2 }),
  t('mining', 'Mineração', 'economy', 1, [], 'Escoras e galerias profundas.', '+20% pedra e ferro', { 'mul.stone': 0.2, 'mul.iron': 0.2 }),
  t('commerce', 'Comércio', 'economy', 2, ['agriculture'], 'Cartas de crédito e feiras regionais.', '+15% ouro e trocas melhores', { 'mul.gold': 0.15, tradeRate: 0.08 }),
  t('administration', 'Administração', 'economy', 2, ['mining'], 'Escribas, censos e leis escritas.', '+15% impostos, +4 territórios', { taxMul: 0.15, adminCap: 4 }),
  t('logistics', 'Logística', 'economy', 3, ['commerce', 'administration'], 'Comboios e depósitos de campanha.', '+15% velocidade, -20% consumo dos exércitos', { armySpeed: 0.15, foodUseMul: -0.2 }),
  t('metallurgy', 'Metalurgia', 'military', 1, [], 'Aços melhores. Libera besteiros.', '+6% ataque; besteiros', { 'atk.all': 0.06 }),
  t('armor', 'Armaduras', 'military', 2, ['metallurgy'], 'Cotas de malha e placas articuladas.', '+10% defesa', { 'def.all': 0.1 }),
  t('advanced_weapons', 'Armas avançadas', 'military', 3, ['armor'], 'Alabardas, montantes e arcos compostos.', '+12% ataque', { 'atk.all': 0.12 }),
  t('heavy_cavalry_doctrine', 'Cavalaria pesada', 'military', 2, ['metallurgy'], 'Montarias de guerra e lanças de justa.', '+10% cavalaria; cavalaria pesada e elite', { 'atk.cavalry': 0.1 }),
  t('siege_engineering', 'Engenharia de cerco', 'military', 2, ['metallurgy'], 'Contrapesos e balística.', '+20% dano de cerco; catapultas e trabucos', { siegeDmg: 0.2 }),
  t('reinforced_walls', 'Muralhas reforçadas', 'defense', 1, [], 'Núcleo de entulho e argamassa de cal.', '+25% resistência de muralhas e portões', { wallMul: 0.25 }),
  t('trapcraft', 'Armadilhas', 'defense', 1, [], 'Estacas, abrolhos e fossos ocultos.', 'Libera armadilhas; +1 nível efetivo', { traps: 1 }),
  t('advanced_towers', 'Torres avançadas', 'defense', 2, ['reinforced_walls'], 'Ameias, seteiras e balistas.', '+30% dano das torres', { towerMul: 0.3 }),
  t('fortifications', 'Fortificações', 'defense', 3, ['advanced_towers'], 'Baluartes angulares. Libera o Baluarte.', '+10% defesa em fortificações', { fortDef: 0.1 }),
  t('counter_siege', 'Defesa contra cerco', 'defense', 3, ['advanced_towers', 'trapcraft'], 'Óleo fervente e contra-minas.', '-25% dano de cerco sofrido', { siegeResist: 0.25 }),
  t('cartography', 'Cartografia', 'knowledge', 1, [], 'Mapas confiáveis de terras distantes.', '+1 visão e -15% custo de terreno', { vision: 1, terrainMul: -0.15 }),
  t('medicine', 'Medicina', 'knowledge', 1, [], 'Ervas, suturas e higiene.', '+20% feridos recuperados, menos epidemias', { heal: 0.2, diseaseResist: 0.3, growth: 0.002 }),
  t('diplomacy', 'Diplomacia', 'knowledge', 2, ['cartography'], 'Embaixadas permanentes e protocolo.', '+6 influência por rodada, espiões melhores', { 'prod.influence': 6, spyAtk: 0.1 }),
  t('alchemy', 'Alquimia', 'knowledge', 2, ['medicine'], 'Fogo grego e elixires. Libera o Templo antigo.', '+10% ouro, +10% dano de cerco', { 'mul.gold': 0.1, siegeDmg: 0.1 }),
  t('magic', 'Magia', 'knowledge', 4, ['diplomacy', 'alchemy'], 'O véu entre os mundos se abre.', '+30% conhecimento, +8% ataque e defesa', { 'mul.arcane': 0.3, 'atk.all': 0.08, 'def.all': 0.08 }),
];
