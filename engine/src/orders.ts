import {
  BUILDING, BUILDINGS, DUNGEON, MISSION, RESOURCES, RESOURCE_NAME, TECH, UNIT, UNITS, type BuildingId, type BuildOption, type Cost, type ErrorCode, type GameState, type KingdomState, type MarchOrder, type Order,
  type RecruitOption, type ResourceId, type Resources, type TechId, type TerritoryState, type UnitCounts, type UnitId,
} from '@throne/shared';
import { describeCost } from './economy';
import { bestLevel, buildingLevel, kingdomEffects, kingdomOf, maxHp, ownedBy } from './effects';
import { hops } from './mapgen';
import { findPath } from './movement';
import { friendly } from './relations';
import { newId } from './rng';
import { addCost, addUnits, canAfford, clamp, countUnits, listUnits, missing, scaleCost, unitEntries } from './util';

export type OrderResult = { ok: true; orderId: string; duplicate?: boolean } | { ok: false; code: ErrorCode; error: string };
const bad = (error: string, code: ErrorCode = 'INVALID_ORDER') => ({ ok: false as const, code, error });
const FREE_SITE: BuildingId[] = BUILDINGS.filter((b) => BUILDING[b].free);

// ---------- custos e disponibilidade: usados na validacao E na projecao enviada ao cliente ----------
export const pendingCost = (s: GameState, kid: string): Resources => (s.orders[kid] ?? []).reduce((c, o) => addCost(c, o.cost), { gold: 0, wood: 0, stone: 0, iron: 0, food: 0, arcane: 0, influence: 0 } as Resources);
export const available = (s: GameState, k: KingdomState): Resources => addCost({ ...k.resources }, pendingCost(s, k.id), -1);
/** tropas da guarnicao ainda nao comprometidas em marchas desta rodada */
export function freeGarrison(s: GameState, t: TerritoryState): UnitCounts {
  const u = { ...t.garrison }; for (const o of s.orders[t.ownerId ?? ''] ?? []) if (o.order.type === 'march' && o.order.fromTerritoryId === t.id && o.order.units) addUnits(u, o.order.units, -1); return u;
}
export const slotsMax = (t: TerritoryState) => (t.capitalOf || buildingLevel(t, 'castle') ? Math.min(t.sites.length, 12 + buildingLevel(t, 'castle') * 2) : Math.min(t.sites.length, 5));
export const slotsUsed = (t: TerritoryState) => t.buildings.filter((b) => !FREE_SITE.includes(b.type)).length;
const pace = (s: GameState, rounds: number) => (rounds <= 0 ? 0 : Math.max(1, Math.round(rounds / s.config.pace)));
const pendingBuilds = (s: GameState, kid: string, tid: number) => (s.orders[kid] ?? []).filter((o) => o.order.type === 'build' && o.order.territoryId === tid).length;

export function buildOption(s: GameState, k: KingdomState, t: TerritoryState, id: BuildingId, have = available(s, k)): BuildOption {
  const d = BUILDING[id], b = t.buildings.find((x) => x.type === id), level = b?.level ?? 0, nextLevel = level + 1;
  const cost = scaleCost(d.cost, Math.pow(d.costGrowth, level)), rounds = pace(s, d.rounds + (level >= 3 ? 1 : 0));
  const reason = ((): string => {
    if (level >= d.maxLevel) return 'Nível máximo atingido';
    if (b?.roundsLeft) return 'Em obras';
    if ((s.orders[k.id] ?? []).some((o) => o.order.type === 'build' && o.order.territoryId === t.id && o.order.building === id)) return 'Já ordenado nesta rodada';
    if (d.capitalOnly && t.capitalOf !== k.id) return 'Somente na capital';
    if (id === 'castle' && !b) return 'Castelos existem apenas em capitais';
    if (d.coastal && !t.coastal) return 'Exige território costeiro';
    const castle = bestLevel(s, k.id, 'castle'); if (id !== 'castle' && castle < d.castleLevel) return `Exige castelo nível ${d.castleLevel}`;
    if (id !== 'castle' && nextLevel > castle + 1) return `Exige castelo nível ${nextLevel - 1}`;
    for (const r of d.requires ?? []) if (buildingLevel(t, r.type) < r.level) return `Exige ${BUILDING[r.type].name} nível ${r.level}`;
    if (d.tech && !k.techs.includes(d.tech)) return `Exige a tecnologia ${TECH[d.tech].name}`;
    if (b && b.hp < maxHp(id, level) * 0.6) return 'Repare a estrutura antes de melhorar';
    if (!b && !d.free && slotsUsed(t) + (s.orders[k.id] ?? []).filter((o) => o.order.type === 'build' && o.order.territoryId === t.id && !BUILDING[o.order.building].free && !t.buildings.some((x) => x.type === (o.order as { building: string }).building)).length >= slotsMax(t)) return 'Sem espaço livre para construir';
    const crews = t.capitalOf === k.id ? 3 : 1, busy = t.buildings.filter((x) => x.roundsLeft).length + pendingBuilds(s, k.id, t.id); if (busy >= crews) return `Construtores ocupados (${busy}/${crews})`;
    const lack = missing(have, cost); if (lack.length) return `Falta ${lack.map((r) => RESOURCE_NAME[r].toLowerCase()).join(', ')}`;
    return '';
  })();
  return { building: id, nextLevel: Math.min(nextLevel, d.maxLevel), cost, rounds, available: !reason, reason, effect: effectText(id, nextLevel) };
}
const EFFECT_NAMES: Record<string, string> = {
  taxMul: 'impostos', storage: 'armazenamento', lootProtect: 'proteção contra saque', popCap: 'capacidade de população', growth: 'crescimento', happiness: 'satisfação', security: 'segurança', research: 'velocidade de pesquisa', prestige: 'prestígio', adminCap: 'limite de territórios', tradeRate: 'taxa de troca', vision: 'visão', spyDef: 'contraespionagem', heal: 'recuperação de feridos', diseaseResist: 'resistência a doenças', recruitSpeed: 'capacidade de recrutamento', trainXp: 'experiência das tropas', siegeDmg: 'dano de cerco', armyMorale: 'moral dos exércitos', armySpeed: 'velocidade de marcha', wallHp: 'resistência da muralha', gateHp: 'resistência do portão', towers: 'torres', moat: 'fosso', traps: 'armadilhas', fortDef: 'defesa do forte', 'atk.all': 'ataque', 'def.all': 'defesa', 'atk.melee': 'ataque da infantaria', 'atk.spear': 'ataque dos lanceiros', 'atk.ranged': 'ataque dos atiradores', 'atk.cavalry': 'ataque da cavalaria',
};
const PERCENT = new Set(['taxMul', 'lootProtect', 'growth', 'research', 'tradeRate', 'spyDef', 'heal', 'diseaseResist', 'recruitSpeed', 'siegeDmg', 'armySpeed', 'fortDef', 'atk.all', 'def.all', 'atk.melee', 'atk.spear', 'atk.ranged', 'atk.cavalry']);
export function effectText(id: BuildingId, level: number): string {
  const lvl = Math.min(level, BUILDING[id].maxLevel), parts = Object.entries(BUILDING[id].effects).map(([key, v]) => { const n = v * lvl, res = key.split('.')[1] as ResourceId; if (key.startsWith('prod.')) return `+${Math.round(n)} ${RESOURCE_NAME[res].toLowerCase()}`; if (key.startsWith('mul.')) return `+${Math.round(n * 100)}% ${RESOURCE_NAME[res].toLowerCase()}`; return `+${PERCENT.has(key) ? `${Math.round(n * 1000) / 10}%` : Math.round(n * 10) / 10} ${EFFECT_NAMES[key] ?? key}`; });
  const unlock = UNITS.filter((u) => UNIT[u].building?.type === id && UNIT[u].building!.level === lvl).map((u) => UNIT[u].plural.toLowerCase()); if (unlock.length) parts.push(`libera ${unlock.join(', ')}`);
  return parts.slice(0, 6).join('; ').replace(/\./g, ',');
}
export function recruitOption(s: GameState, k: KingdomState, t: TerritoryState, id: UnitId, have = available(s, k)): RecruitOption {
  const d = UNIT[id], cost = d.cost, rounds = pace(s, d.rounds), siege = d.category === 'siege';
  const ordered = (s.orders[k.id] ?? []).reduce((n, o) => n + (o.order.type === 'recruit' && o.order.territoryId === t.id ? o.order.count * (UNIT[o.order.unit].category === 'siege' ? 6 : 1) : 0), 0);
  const capacity = Math.floor((25 + t.population * 0.14) * (1 + kingdomRecruit(t)) * clamp(k.morale / 60, 0.4, 1.3) * (0.5 + s.config.pace * 0.5)) - ordered;
  const byMoney = Math.min(...RESOURCES.map((r) => (cost[r] ? Math.floor(have[r] / cost[r]!) : Infinity)));
  const max = Math.max(0, Math.min(siege ? Math.floor(capacity / 6) : capacity, byMoney));
  const reason = !d.recruitable ? 'Não pode ser recrutada' : d.building && buildingLevel(t, d.building.type) < d.building.level && !(d.building.type === 'castle' && t.ownerId === k.id && t.population > 100) ? `Exige ${BUILDING[d.building.type].name} nível ${d.building.level} neste território` : d.tech && !k.techs.includes(d.tech) ? `Exige a tecnologia ${TECH[d.tech].name}` : t.unrest >= 60 ? 'Território em revolta' : byMoney < 1 ? `Falta ${RESOURCES.filter((r) => (cost[r] ?? 0) > have[r]).map((r) => RESOURCE_NAME[r].toLowerCase()).join(', ')}` : max < 1 ? 'Sem voluntários nesta rodada' : '';
  return { unit: id, cost, rounds, max: reason ? 0 : max, available: !reason, reason };
}
const kingdomRecruit = (t: TerritoryState) => 0.1 * buildingLevel(t, 'barracks') + 0.05 * (buildingLevel(t, 'archery_range') + buildingLevel(t, 'stable'));
export function techOption(s: GameState, k: KingdomState, id: TechId, have = available(s, k)) {
  const d = TECH[id], fx = kingdomEffects(s, k), rounds = Math.max(1, Math.round(pace(s, d.rounds) * (1 - Math.min(0.5, fx.research ?? 0)))), need = d.requires.filter((r) => !k.techs.includes(r)), lack = missing(have, d.cost);
  const reason = k.techs.includes(id) ? 'Já dominada' : k.researching ? `Pesquisando ${TECH[k.researching.tech].name}` : need.length ? `Exige ${need.map((r) => TECH[r].name).join(' e ')}` : lack.length && !(s.orders[k.id] ?? []).some((o) => o.order.type === 'research') ? `Falta ${lack.map((r) => RESOURCE_NAME[r].toLowerCase()).join(', ')}` : '';
  return { tech: id, cost: d.cost, rounds, available: !reason, reason };
}
export function generalOption(s: GameState, k: KingdomState, have = available(s, k)) {
  const mine = s.generals.filter((g) => g.ownerId === k.id && g.status !== 'dead').length, limit = 2 + bestLevel(s, k.id, 'castle') + bestLevel(s, k.id, 'military_academy'), cost: Cost = { gold: 120 + mine * 60, influence: 8 };
  const reason = mine >= limit ? `Limite de generais atingido (${limit})` : (s.orders[k.id] ?? []).some((o) => o.order.type === 'hire_general') ? 'Já ordenado nesta rodada' : missing(have, cost).length ? `Falta ${missing(have, cost).map((r) => RESOURCE_NAME[r].toLowerCase()).join(', ')}` : '';
  return { cost, available: !reason, reason };
}
const VALUE: Record<ResourceId, number> = { gold: 1, wood: 0.9, stone: 1.1, iron: 1.9, food: 0.8, arcane: 6, influence: 7 };
export const exchangeRate = (s: GameState, k: KingdomState, give: ResourceId, get: ResourceId) => {
  if (give === get || give === 'influence' || get === 'influence') return 0;
  const skill = 0.55 + Math.min(0.35, kingdomEffects(s, k).tradeRate ?? 0) + (s.activeEvents.some((e) => e.type === 'foreign_merchants' && e.kingdomId === k.id) ? 0.1 : 0);
  return Math.round((VALUE[give] / VALUE[get]) * Math.min(0.92, skill) * 1000) / 1000;
};
export const spyCapacity = (s: GameState, k: KingdomState) => 1 + (bestLevel(s, k.id, 'council_house') > 0 ? 1 : 0) + (k.techs.includes('diplomacy') ? 1 : 0);
export function missionOption(s: GameState, k: KingdomState, id: keyof typeof MISSION, have = available(s, k)) {
  const cost = MISSION[id].cost, used = (s.orders[k.id] ?? []).filter((o) => o.order.type === 'spy').length, lack = missing(have, cost), reason = used >= spyCapacity(s, k) ? 'Todos os espiões já têm missão' : lack.length ? `Falta ${lack.map((r) => RESOURCE_NAME[r].toLowerCase()).join(', ')}` : '';
  return { id, cost, available: !reason, reason };
}
export const maxAdventurers = (s: GameState, k: KingdomState) => 15 + bestLevel(s, k.id, 'tavern') * 15;
export const ADVENTURER_COST: Cost = { gold: 6, food: 4 };
export function dungeonBlock(s: GameState, k: KingdomState, dungeonId: string): string {
  const d = s.dungeons.find((x) => x.id === dungeonId); if (!d || !d.discoveredBy.includes(k.id)) return 'Masmorra desconhecida'; if (d.cleared) return 'Já foi explorada';
  if (d.expeditions.some((e) => e.kingdomId === k.id)) return 'Expedição em andamento'; if ((s.orders[k.id] ?? []).some((o) => o.order.type === 'explore' && o.order.dungeonId === dungeonId)) return 'Expedição já ordenada';
  const o = s.territories[d.territoryId].ownerId; if (o && !friendly(s, o, k.id)) return 'Em território de outro reino'; const dist = hops(s.territories, d.territoryId); if (!ownedBy(s, k.id).some((t) => dist[t.id] <= 3)) return 'Longe demais das suas terras'; return '';
}

// ---------- validacao ----------
function check(s: GameState, k: KingdomState, o: Order): { cost: Cost; summary: string; replaces?: (x: Order) => boolean } | ReturnType<typeof bad> {
  const land = (id: number) => { const t = s.territories[id]; return t && t.ownerId === k.id ? t : null; }, notMine = () => bad('Este território não pertence ao seu reino.', 'FORBIDDEN'), have = available(s, k);
  switch (o.type) {
    case 'build': { const t = land(o.territoryId); if (!t) return notMine(); const opt = buildOption(s, k, t, o.building, have); if (!opt.available) return bad(opt.reason, opt.reason.startsWith('Falta') ? 'INSUFFICIENT_RESOURCES' : 'INVALID_ORDER'); return { cost: opt.cost, summary: `${opt.nextLevel > 1 ? 'Melhorar' : 'Construir'} ${BUILDING[o.building].name}${opt.nextLevel > 1 ? ` (nível ${opt.nextLevel})` : ''} em ${t.name}` }; }
    case 'repair': { const t = land(o.territoryId); if (!t) return notMine(); const b = t.buildings.find((x) => x.type === o.building && x.level > 0); if (!b || b.hp >= maxHp(b.type, b.level)) return bad('Nada a reparar.'); if ((s.orders[k.id] ?? []).some((x) => x.order.type === 'repair' && x.order.territoryId === t.id && x.order.building === o.building)) return bad('Reparo já ordenado.'); return { cost: repairCost(b.type, b.level, b.hp), summary: `Reparar ${BUILDING[o.building].name} em ${t.name}` }; }
    case 'recruit': { const t = land(o.territoryId); if (!t) return notMine(); const opt = recruitOption(s, k, t, o.unit, have); if (!opt.available) return bad(opt.reason, opt.reason.startsWith('Falta') ? 'INSUFFICIENT_RESOURCES' : 'INVALID_ORDER'); if (o.count > opt.max) return bad(`Máximo possível agora: ${opt.max}.`, 'INSUFFICIENT_RESOURCES'); return { cost: scaleCost(opt.cost, o.count), summary: `Recrutar ${o.count} ${(o.count > 1 ? UNIT[o.unit].plural : UNIT[o.unit].name).toLowerCase()} em ${t.name}` }; }
    case 'hire_general': { const opt = generalOption(s, k, have); return opt.available ? { cost: opt.cost, summary: 'Contratar um general' } : bad(opt.reason); }
    case 'march': return checkMarch(s, k, o);
    case 'halt': { const a = s.armies.find((x) => x.id === o.armyId); if (!a || a.ownerId !== k.id) return bad('Exército inexistente.', 'FORBIDDEN'); return { cost: {}, summary: `${a.name} mantém posição`, replaces: (x) => (x.type === 'march' || x.type === 'halt') && x.armyId === a.id }; }
    case 'defense': {
      const t = land(o.territoryId); if (!t) return notMine(); if (o.outer + o.walls + o.keep + o.reserve !== 100) return bad('A distribuição da defesa deve somar 100%.');
      if (o.generalId) { const g = s.generals.find((x) => x.id === o.generalId); if (!g || g.ownerId !== k.id) return bad('General inválido.', 'FORBIDDEN'); if (g.status !== 'ready' || s.armies.some((a) => a.generalId === g.id)) return bad('Este general não está disponível.'); }
      return { cost: {}, summary: `Reorganizar a defesa de ${t.name}`, replaces: (x) => x.type === 'defense' && x.territoryId === t.id };
    }
    case 'tax': return { cost: {}, summary: `Definir impostos em ${o.rate}%`, replaces: (x) => x.type === 'tax' };
    case 'research': {
      const prev = (s.orders[k.id] ?? []).find((x) => x.order.type === 'research'), back = prev ? addCost({ ...have }, prev.cost) : have, opt = techOption(s, k, o.tech, back);
      if (!opt.available) return bad(opt.reason); if (!canAfford(back, opt.cost)) return bad(`Recursos insuficientes: ${describeCost(opt.cost)}.`, 'INSUFFICIENT_RESOURCES'); return { cost: opt.cost, summary: `Pesquisar ${TECH[o.tech].name}`, replaces: (x) => x.type === 'research' };
    }
    case 'explore': { const reason = dungeonBlock(s, k, o.dungeonId); if (reason) return bad(reason); if (o.adventurers > maxAdventurers(s, k)) return bad(`Sua taverna reúne no máximo ${maxAdventurers(s, k)} aventureiros.`); const d = s.dungeons.find((x) => x.id === o.dungeonId)!; return { cost: scaleCost(ADVENTURER_COST, o.adventurers), summary: `Enviar ${o.adventurers} aventureiros: ${DUNGEON[d.type].name}` }; }
    case 'spy': {
      const target = kingdomOf(s, o.targetKingdomId); if (!target || target.id === k.id || !target.alive) return bad('Alvo inválido.'); if (!metKingdom(s, k, target.id)) return bad('Você ainda não encontrou esse reino.');
      const opt = missionOption(s, k, o.mission, have); if (!opt.available) return bad(opt.reason); if (o.territoryId !== undefined && s.territories[o.territoryId]?.ownerId !== target.id && o.mission === 'sabotage') return bad('O território não pertence ao alvo.'); return { cost: opt.cost, summary: `${MISSION[o.mission].name} (${target.name})` };
    }
    case 'exchange': {
      if (!bestLevel(s, k.id, 'market')) return bad('Exige um Mercado.'); const rate = exchangeRate(s, k, o.give, o.get); if (!rate) return bad('Troca impossível.'); if (Math.floor(o.amount * rate) < 1) return bad('Quantidade pequena demais.');
      return { cost: { [o.give]: o.amount }, summary: `Trocar ${o.amount} ${RESOURCE_NAME[o.give].toLowerCase()} por ${Math.floor(o.amount * rate)} ${RESOURCE_NAME[o.get].toLowerCase()}` };
    }
  }
}
/** Custo e bloqueio do reparo, para a tela; null se nao ha o que reparar. */
export function repairOption(s: GameState, k: KingdomState, b: { type: BuildingId; level: number; hp: number; roundsLeft?: number }) {
  if (!b.level || b.roundsLeft || b.hp >= maxHp(b.type, b.level)) return null; const cost = repairCost(b.type, b.level, b.hp), lack = missing(available(s, k), cost);
  return { cost, available: !lack.length, reason: lack.length ? `Falta ${lack.map((r) => RESOURCE_NAME[r].toLowerCase()).join(', ')}` : '' };
}
export const repairCost = (type: BuildingId, level: number, hp: number): Cost => scaleCost(BUILDING[type].cost, Math.pow(BUILDING[type].costGrowth, level - 1) * 0.5 * (1 - hp / maxHp(type, level)));
export const metKingdom = (s: GameState, k: KingdomState, other: string) => !s.config.fog || k.explored.some((t) => s.territories[t].ownerId === other || k.memory[t]?.ownerId === other) || s.treaties.some((t) => [t.a, t.b].includes(k.id) && [t.a, t.b].includes(other)) || s.wars.some((w) => [w.a, w.b].includes(k.id) && [w.a, w.b].includes(other)) || k.explored.some((id) => s.territories[id].capitalOf === other) || s.proposals.some((p) => (p.from === other && p.to === k.id));

export function checkMarch(s: GameState, k: KingdomState, o: MarchOrder): { cost: Cost; summary: string; replaces?: (x: Order) => boolean; path: number[]; from: number; units: UnitCounts } | ReturnType<typeof bad> {
  const target = s.territories[o.toTerritoryId]; if (!target) return bad('Destino inexistente.');
  const known = new Set(s.config.fog ? k.explored.flatMap((t) => [t, ...s.territories[t].neighbors]) : s.territories.map((t) => t.id)); if (!known.has(target.id)) return bad('Você ainda não conhece esse território.');
  let from: number, units: UnitCounts, name: string, replaces: ((x: Order) => boolean) | undefined;
  if (o.armyId) {
    const a = s.armies.find((x) => x.id === o.armyId); if (!a || a.ownerId !== k.id) return bad('Este exército não é seu.', 'FORBIDDEN');
    from = a.territoryId; units = a.units; name = a.name; replaces = (x) => (x.type === 'march' || x.type === 'halt') && x.armyId === a.id;
  } else {
    const t = o.fromTerritoryId === undefined ? undefined : s.territories[o.fromTerritoryId]; if (!t || t.ownerId !== k.id) return bad('Escolha um território seu como origem.', 'FORBIDDEN');
    units = Object.fromEntries(unitEntries(o.units ?? {})) as UnitCounts; if (!countUnits(units)) return bad('Escolha ao menos uma tropa.');
    const free = freeGarrison(s, t); for (const [u, n] of unitEntries(units)) if ((free[u] ?? 0) < n) return bad(`Guarnição insuficiente de ${UNIT[u].plural.toLowerCase()}.`, 'INSUFFICIENT_RESOURCES'); from = t.id; name = 'Novo exército';
  }
  if (o.generalId) {
    const g = s.generals.find((x) => x.id === o.generalId); if (!g || g.ownerId !== k.id) return bad('General inválido.', 'FORBIDDEN'); if (g.status !== 'ready') return bad(`${g.name} não está disponível.`);
    if (s.armies.some((a) => a.generalId === g.id && a.id !== o.armyId) || (s.orders[k.id] ?? []).some((x) => x.order.type === 'march' && x.order.generalId === g.id && x.order.armyId !== o.armyId)) return bad(`${g.name} já comanda outro exército.`);
  }
  if (from === target.id && !(o.mode === 'ambush' || o.mode === 'reinforce' || (o.mode === 'attack' && target.ownerId !== k.id))) return bad('O exército já está nesse território.');
  if (o.mode === 'attack' && target.ownerId === k.id) return bad('Você não pode atacar o próprio território.');
  if (o.mode === 'attack' && target.ownerId && kingdomOf(s, target.ownerId)?.overlordId === k.id) return bad('Este reino é seu vassalo.');
  if (o.mode === 'reinforce' && (!target.ownerId || !friendly(s, target.ownerId, k.id))) return bad('Só é possível reforçar territórios seus ou de aliados.');
  if ((o.mode === 'move' || o.mode === 'ambush') && target.ownerId && !friendly(s, target.ownerId, k.id)) return bad('Território de outro reino: use Atacar ou negocie passagem.');
  const path = findPath(s, k.id, from, target.id, known); if (!path) return bad('Não há caminho livre até lá.');
  const verb = { attack: 'Atacar', move: 'Marchar para', ambush: 'Emboscar em', reinforce: 'Reforçar' }[o.mode];
  return { cost: o.provisions ? { food: o.provisions } : {}, summary: `${verb} ${target.name} (${o.armyId ? name : listUnits(units)})`, replaces, path, from, units };
}

export function submitOrder(s: GameState, kid: string, order: Order, key: string): OrderResult {
  if (s.phase !== 'planning') return bad('As ordens já foram encerradas nesta rodada.', 'WRONG_PHASE');
  const k = kingdomOf(s, kid); if (!k) return bad('Reino inexistente.', 'FORBIDDEN'); if (!k.alive) return bad('Seu reino caiu.', 'FORBIDDEN');
  const list = (s.orders[kid] ??= []), full = `${kid}:${key}`, dup = list.find((o) => o.key === key); if (dup) return { ok: true, orderId: dup.id, duplicate: true };
  if (s.usedOrderKeys.includes(full)) return bad('Esta ordem já foi processada.', 'REPLAY');
  if (list.length >= 120) return bad('Ordens demais nesta rodada.');
  const res = check(s, k, order); if ('ok' in res) return res;
  const old = res.replaces ? list.filter((o) => res.replaces!(o.order)) : [], back = old.reduce((c, o) => addCost(c, o.cost), available(s, k));
  if (!canAfford(back, res.cost)) return bad(`Recursos insuficientes: ${describeCost(res.cost)}.`, 'INSUFFICIENT_RESOURCES');
  s.orders[kid] = list.filter((o) => !old.includes(o));
  const id = newId(s, 'o'); s.orders[kid].push({ id, key, order, cost: res.cost, summary: res.summary }); s.usedOrderKeys.push(full); s.confirmed = s.confirmed.filter((x) => x !== kid); return { ok: true, orderId: id };
}
export function cancelOrder(s: GameState, kid: string, orderId: string): OrderResult {
  if (s.phase !== 'planning') return bad('As ordens já foram encerradas nesta rodada.', 'WRONG_PHASE');
  const list = s.orders[kid] ?? []; if (!list.some((o) => o.id === orderId)) return bad('Ordem não encontrada.', 'NOT_FOUND');
  s.orders[kid] = list.filter((o) => o.id !== orderId); s.confirmed = s.confirmed.filter((x) => x !== kid); return { ok: true, orderId };
}
export function setConfirmed(s: GameState, kid: string, confirmed: boolean) { s.confirmed = s.confirmed.filter((x) => x !== kid); if (confirmed && kingdomOf(s, kid)?.alive) s.confirmed.push(kid); }
/** Revalida na hora de executar: o mundo pode ter mudado por causa da diplomacia. */
export const stillValid = (s: GameState, k: KingdomState, o: Order) => (o.type === 'march' ? !('ok' in checkMarch({ ...s, orders: { ...s.orders, [k.id]: [] } }, k, o)) : true);
