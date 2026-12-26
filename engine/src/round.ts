import {
  ARTIFACT, BUILDING, DUNGEON, EVENT, EVENT_DEFS, MISSION, RESOURCES, RESOURCE_NAME, TECH, UNIT, type ArmyState, type BattleRecord, type DungeonState, type EventId, type GameState, type KingdomState, type MarchVisual, type Order, type UnitCounts, type UnitId, type WeatherId,
} from '@throne/shared';
import { simulateBattle } from './battle';
import { computeIncome, describeCost, growthRate, kingdomPopulation, moraleFactors, storageOf, totalTroops } from './economy';
import { armiesOf, buildingLevel, kingdomEffects, kingdomOf, maxHp, ownedBy, territoryEffects } from './effects';
import { ambushChance, armySpeed, canPass, findPath, isSupplied, stepCost } from './movement';
import { buildOption, checkMarch, exchangeRate, recruitOption, stillValid, techOption } from './orders';
import { atWar } from './relations';
import { makeReport, type FullReport } from './report';
import { newId, nextRng, nextSeed, type Rng } from './rng';
import { addDungeon, freeSite, makeGeneral } from './setup';
import { addCost, addUnits, clamp, countUnits, leadUnit, listUnits, unitEntries, ofKingdom } from './util';
import { checkVictory } from './victory';
import { updateExploration, visibleTo } from './vision';
import { eliminate, fight, resolveTerritories, type WarContext } from './warfare';

export interface RoundResolution { report: FullReport; battles: BattleRecord[] }
export interface ResolveOptions { discardUnconfirmed?: string[]; defensiveUnconfirmed?: string[] }

/** Processa a rodada inteira. Mesma entrada = mesmo resultado. */
export function resolveRound(s: GameState, opt: ResolveOptions = {}): RoundResolution {
  if (s.phase === 'finished') throw new Error('A partida já terminou.');
  s.phase = 'resolving'; const { report, note } = makeReport(s.round, s.weather);
  const ctx: WarContext = { s, report, note, battles: [], sight: new Map(s.kingdoms.map((k) => [k.id, visibleTo(s, k.id)])), victories: new Set() };
  for (const id of opt.discardUnconfirmed ?? []) s.orders[id] = [];
  for (const id of opt.defensiveUnconfirmed ?? []) defensive(s, id);
  const alive = () => s.kingdoms.filter((k) => k.alive);
  // 1. economia: paga as ordens e recebe exatamente o que a previsao mostrava
  const income = new Map(alive().map((k) => [k.id, computeIncome(s, k)]));
  for (const k of alive()) { const inc = income.get(k.id)!.net; for (const o of s.orders[k.id] ?? []) addCost(k.resources, o.cost, -1); addCost(k.resources, inc); k.stats.goldEarned += Math.max(0, inc.gold); report.income[k.id] = inc; settleDebt(ctx, k); }
  for (const k of alive()) execute(ctx, k);
  // 2. espionagem antes da marcha: planos ainda podem ser descobertos
  for (const k of alive()) for (const o of s.orders[k.id] ?? []) if (o.order.type === 'spy') spy(ctx, k, o.order);
  // 3. movimento e combates
  march(ctx); resolveTerritories(ctx);
  for (const k of s.kingdoms) for (const a of armiesOf(s, k.id)) merge(ctx, a);
  // 4. masmorras, eventos
  for (const d of s.dungeons) expedition(ctx, d); events(ctx);
  // 5. consequencias
  for (const k of alive()) consequences(ctx, k); diplomacyTick(ctx);
  s.orders = Object.fromEntries(s.kingdoms.map((k) => [k.id, []])); s.usedOrderKeys = []; s.confirmed = [];
  for (const k of alive()) { updateExploration(s, k); k.history.push({ round: s.round, gold: Math.round(k.resources.gold), population: kingdomPopulation(s, k.id), morale: Math.round(k.morale), army: totalTroops(s, k.id), territories: ownedBy(s, k.id).length, prestige: Math.round(k.prestige) }); }
  for (const b of report.battles) b.seenBy = [...new Set([...b.seenBy, ...s.kingdoms.filter((k) => ctx.sight.get(k.id)?.has(b.territoryId)).map((k) => k.id)])];
  s.winner = checkVictory(s); if (s.winner) { s.phase = 'finished'; note('consequences', 'all', 'crown', 'good', s.winner.text); return { report, battles: ctx.battles }; }
  s.round++; s.weather = nextWeather(s); s.phase = 'planning'; return { report, battles: ctx.battles };
}

function defensive(s: GameState, kid: string) { const k = kingdomOf(s, kid); if (!k?.alive) return; for (const t of ownedBy(s, kid)) if (!(s.orders[kid] ?? []).some((o) => o.order.type === 'defense' && o.order.territoryId === t.id)) t.defense = { ...t.defense, outer: 15, walls: 50, keep: buildingLevel(t, 'castle') ? 20 : 0, reserve: buildingLevel(t, 'castle') ? 15 : 35, strategy: 'hold' }; }
function nextWeather(s: GameState): WeatherId { const rng = nextRng(s), winter = s.activeEvents.some((e) => e.type === 'harsh_winter'); return rng.weighted([['clear', 6], ['rain', 2], ['storm', 0.8], ['fog', 1.2], ['snow', winter ? 6 : 0.4]] as [WeatherId, number][], (x) => x[1])![0]; }

function settleDebt(ctx: WarContext, k: KingdomState) {
  const { s, note } = ctx, cap = storageOf(s, k);
  if (k.resources.gold < 0) { k.debtRounds = Math.min(5, k.debtRounds + 1); k.resources.gold = 0; note('economy', k.id, 'gold', 'bad', 'Os cofres estão vazios: soldos atrasados e tropas insatisfeitas.'); } else k.debtRounds = Math.max(0, k.debtRounds - 1);
  if (k.resources.food < 0) { k.hungerRounds = Math.min(5, k.hungerRounds + 1); k.resources.food = 0; note('economy', k.id, 'food', 'bad', 'Falta comida! A fome se espalha pelo reino.'); } else k.hungerRounds = Math.max(0, k.hungerRounds - 1);
  for (const r of RESOURCES) if (k.resources[r] > cap[r]) { if (k.resources[r] > cap[r] * 1.02) note('economy', k.id, 'storage', 'info', `Armazéns cheios: ${Math.round(k.resources[r] - cap[r])} de ${RESOURCE_NAME[r].toLowerCase()} se perderam.`); k.resources[r] = cap[r]; }
  const strain = Math.max(k.debtRounds, k.hungerRounds); if (strain >= 2) { let gone = 0; const cut = (u: UnitCounts) => { for (const [id, n] of unitEntries(u)) { const d = Math.ceil(n * 0.04 * (strain - 1)); addUnits(u, { [id]: d }, -1); gone += d; } }; for (const t of ownedBy(s, k.id)) cut(t.garrison); for (const a of armiesOf(s, k.id)) { cut(a.units); a.morale = clamp(a.morale - 8, 5, 100); } s.armies = s.armies.filter((a) => countUnits(a.units)); if (gone) note('economy', k.id, 'skull', 'bad', `${gone} soldados desertaram.`); }
}

function execute(ctx: WarContext, k: KingdomState) {
  const { s, note } = ctx, orders = (s.orders[k.id] ?? []).map((o) => o.order), done = s.orders[k.id]; s.orders[k.id] = []; const have = { gold: 1e9, wood: 1e9, stone: 1e9, iron: 1e9, food: 1e9, arcane: 1e9, influence: 1e9 };
  for (const o of orders) switch (o.type) {
    case 'tax': k.taxRate = o.rate; break;
    case 'build': { const t = s.territories[o.territoryId], opt = buildOption(s, k, t, o.building, have), b = t.buildings.find((x) => x.type === o.building); if (t.ownerId !== k.id) break; if (b) { b.targetLevel = opt.nextLevel; b.roundsLeft = opt.rounds; } else t.buildings.push({ type: o.building, level: 0, hp: 1, site: freeSite(t, o.building), targetLevel: 1, roundsLeft: opt.rounds }); break; }
    case 'repair': { const t = s.territories[o.territoryId], b = t.buildings.find((x) => x.type === o.building); if (b && t.ownerId === k.id) { b.hp = maxHp(b.type, b.level); note('economy', k.id, 'construction', 'good', `Reparos concluídos em ${t.name}: ${BUILDING[b.type].name}.`, t.id); } break; }
    case 'recruit': { const t = s.territories[o.territoryId]; if (t.ownerId !== k.id) break; const r = recruitOption(s, k, t, o.unit, have); t.population = Math.max(50, t.population - o.count * (UNIT[o.unit].category === 'siege' ? 4 : 1)); t.training.push({ unit: o.unit, count: o.count, roundsLeft: r.rounds }); break; }
    case 'hire_general': { const g = makeGeneral(s, k.id, nextRng(s), 1 + (ownedBy(s, k.id).some((t) => buildingLevel(t, 'military_academy')) ? 1 : 0)); s.generals.push(g); note('economy', k.id, 'general', 'good', `${g.name} entra para o serviço do reino.`); break; }
    case 'research': k.researching = { tech: o.tech, roundsLeft: techOption(s, { ...k, researching: null }, o.tech, have).rounds }; break;
    case 'exchange': k.resources[o.get] += Math.floor(o.amount * exchangeRate(s, k, o.give, o.get)); break;
    case 'defense': { const t = s.territories[o.territoryId]; if (t.ownerId === k.id) { for (const x of s.territories) if (o.generalId && x.defense.generalId === o.generalId) delete x.defense.generalId; t.defense = { outer: o.outer, walls: o.walls, keep: o.keep, reserve: o.reserve, strategy: o.strategy, ...(o.generalId ? { generalId: o.generalId } : {}) }; } break; }
    case 'explore': { const d = s.dungeons.find((x) => x.id === o.dungeonId)!; d.expeditions.push({ kingdomId: k.id, adventurers: o.adventurers, caution: o.caution, roundsLeft: 1 }); break; }
    case 'halt': { const a = s.armies.find((x) => x.id === o.armyId); if (a) { a.path = []; a.mode = 'hold'; a.siegeRounds = 0; } break; }
    case 'march': startMarch(ctx, k, o); break;
    case 'spy': break;
  }
  s.orders[k.id] = done;
}
function startMarch(ctx: WarContext, k: KingdomState, o: Extract<Order, { type: 'march' }>) {
  const { s, note } = ctx; if (!stillValid(s, k, o)) { if (o.provisions) k.resources.food += o.provisions; note('movement', k.id, 'army', 'bad', `A marcha para ${s.territories[o.toTerritoryId].name} foi cancelada: ${(checkMarch(s, k, o) as { error?: string }).error ?? 'rota bloqueada'}`, o.toTerritoryId); return; }
  const plan = checkMarch(s, k, o) as { path: number[]; from: number; units: UnitCounts }; let a = s.armies.find((x) => x.id === o.armyId);
  if (!a) {
    const t = s.territories[plan.from]; addUnits(t.garrison, plan.units, -1); const n = armiesOf(s, k.id).length + 1, fx = territoryEffects(t);
    a = { id: newId(s, 'a'), name: `${n}ª Hoste ${ofKingdom(k.name)}`, ownerId: k.id, units: { ...plan.units }, generalId: null, territoryId: t.id, previousTerritoryId: t.id, path: [], progress: 0, mode: 'hold', strategy: o.strategy, onConquest: o.onConquest, provisions: 0, morale: 70, experience: Math.min(60, (fx.trainXp ?? 0) * 2), supplied: true, siegeRounds: 0 }; s.armies.push(a);
  }
  if (o.generalId) { a.generalId = o.generalId; for (const t of s.territories) if (t.defense.generalId === o.generalId) delete t.defense.generalId; const g = s.generals.find((x) => x.id === o.generalId)!; a.name = `Hoste de ${g.name.split(' ')[0]}`; }
  a.path = plan.path; a.mode = o.mode; a.strategy = o.strategy; a.onConquest = o.onConquest; a.provisions += o.provisions; if (plan.path.length) a.siegeRounds = 0;
}

function march(ctx: WarContext) {
  const { s, note, report } = ctx, visual = new Map<string, MarchVisual & { seenBy: string[] }>();
  for (const a of s.armies) { a.supplied = isSupplied(s, a); a.progress = a.path.length ? a.progress + armySpeed(s, a.ownerId, a.units, a.supplied) : 0; if (a.path.length) { const k = kingdomOf(s, a.ownerId)!; visual.set(a.id, { armyId: a.id, name: a.name, ownerId: a.ownerId, color: k.color, lead: leadUnit(a.units), size: countUnits(a.units), path: [a.territoryId], outcome: 'marching', seenBy: [] }); } }
  report.marches = [...visual.values()]; const stopped = new Set<string>();
  for (let step = 0; step < 14; step++) {
    const moving = s.armies.filter((a) => a.path.length && !stopped.has(a.id) && a.progress + 1e-9 >= stepCost(s, a.ownerId, a.territoryId, a.path[0])); if (!moving.length) break;
    // interceptacao: inimigos que trocariam de lugar se encontram na estrada
    for (const a of moving) for (const b of moving) if (a.id < b.id && a.path[0] === b.territoryId && b.path[0] === a.territoryId && atWar(s, a.ownerId, b.ownerId) && !stopped.has(a.id) && !stopped.has(b.id)) { stopped.add(a.id); stopped.add(b.id); note('movement', [a.ownerId, b.ownerId], 'war', 'war', `${a.name} e ${b.name} se encontram na estrada!`, b.territoryId); for (const x of [a, b]) visual.get(x.id)!.outcome = 'battle'; fight(ctx, { territory: s.territories[b.territoryId], attackers: [a], defenders: [b], garrison: false, kind: 'interception' }); }
    for (const a of moving) {
      if (stopped.has(a.id) || !s.armies.includes(a) || !a.path.length) continue; const to = a.path[0], last = a.path.length === 1;
      if (!canPass(s, a.ownerId, to) && !(last && a.mode === 'attack')) { const dest = a.path[a.path.length - 1], again = findPath(s, a.ownerId, a.territoryId, dest); if (again && again[0] !== to) { a.path = again; continue; } a.path = []; a.mode = 'hold'; stopped.add(a.id); note('movement', a.ownerId, 'army', 'bad', `${a.name} parou: a passagem por ${s.territories[to].name} está fechada.`, a.territoryId); continue; }
      a.progress -= stepCost(s, a.ownerId, a.territoryId, to); a.previousTerritoryId = a.territoryId; a.territoryId = to; a.path.shift(); const v = visual.get(a.id)!; v.path.push(to); if (!a.path.length) { a.progress = 0; v.outcome = a.mode === 'attack' ? 'battle' : 'arrived'; }
      const foe = s.armies.find((x) => x.territoryId === to && atWar(s, x.ownerId, a.ownerId) && countUnits(x.units)); if (foe && !(last && a.mode === 'attack' && s.territories[to].ownerId && atWar(s, a.ownerId, s.territories[to].ownerId!))) { // passagem disputada
        stopped.add(a.id); stopped.add(foe.id); v.outcome = 'battle'; if (foe.mode === 'ambush') { const seen = nextRng(s).chance(0.25 + (kingdomEffects(s, kingdomOf(s, a.ownerId)!).vision ?? 0) * 0.15); const kind = !seen && nextRng(s).chance(0.45 + ambushChance(s, to)) ? 'ambush' : 'field'; note('movement', [a.ownerId, foe.ownerId], 'war', 'war', kind === 'ambush' ? `${a.name} caiu em uma emboscada em ${s.territories[to].name}!` : `${a.name} descobriu a emboscada em ${s.territories[to].name}.`, to); fight(ctx, { territory: s.territories[to], attackers: [a], defenders: [foe], garrison: false, kind }); }
      }
    }
  }
  for (const v of report.marches) v.seenBy = s.kingdoms.filter((k) => k.id === v.ownerId || v.path.some((p) => ctx.sight.get(k.id)?.has(p))).map((k) => k.id);
  for (const [id, v] of visual) if (!s.armies.some((a) => a.id === id)) v.outcome = 'destroyed';
  // logistica: provisoes e atrito
  for (const a of s.armies) { a.supplied = isSupplied(s, a); const t = s.territories[a.territoryId], eat = Math.ceil(unitEntries(a.units).reduce((n, [u, c]) => n + UNIT[u].upkeepFood * c, 0)); if (a.supplied) { a.morale = clamp(a.morale + 4, 0, 85); continue; } if (a.provisions >= eat) { a.provisions -= eat; continue; } a.provisions = 0; const rate = 0.05 + (t.biome === 'desert' || t.biome === 'swamp' || t.biome === 'snow' ? 0.04 : 0); let lost = 0; for (const [u, n] of unitEntries(a.units)) { const d = Math.ceil(n * rate); addUnits(a.units, { [u]: d }, -1); lost += d; } a.morale = clamp(a.morale - 10, 0, 100); note('movement', a.ownerId, 'food', 'bad', `${a.name} está sem suprimentos: ${lost} homens perdidos.`, t.id); }
  s.armies = s.armies.filter((a) => countUnits(a.units));
}
/** reforco que chegou ao destino junta-se a guarnicao */
function merge(ctx: WarContext, a: ArmyState) { const { s } = ctx; if (a.mode !== 'reinforce' || a.path.length) return; const t = s.territories[a.territoryId]; if (t.ownerId !== a.ownerId) { a.mode = 'hold'; return; } addUnits(t.garrison, a.units); kingdomOf(s, a.ownerId)!.resources.food += a.provisions; s.armies = s.armies.filter((x) => x !== a); ctx.note('movement', a.ownerId, 'shield_defense', 'good', `${listUnits(a.units)} reforçam ${t.name}.`, t.id); }

function spy(ctx: WarContext, k: KingdomState, o: Extract<Order, { type: 'spy' }>) {
  const { s, note } = ctx, T = kingdomOf(s, o.targetKingdomId)!; if (!T.alive) return; const rng = nextRng(s), def = MISSION[o.mission], capital = s.territories[T.capitalId], fx = kingdomEffects(s, k), tfx = kingdomEffects(s, T);
  const p = clamp(0.88 - def.difficulty * 0.8 + (fx.spyAtk ?? 0) - (tfx.spyDef ?? 0) - T.security / 500, 0.12, 0.95), success = rng.chance(p), caught = rng.chance(success ? 0.1 + def.difficulty * 0.2 : 0.35 + def.difficulty * 0.4), lines: string[] = [], fake = k.falseIntelAgainst.length && T.falseIntelAgainst.some((x) => x.kingdomId === k.id);
  if (success) switch (o.mission) {
    case 'scout_armies': { const m = fake ? 1.8 : 1; for (const t of ownedBy(s, T.id)) if (countUnits(t.garrison)) lines.push(`${t.name}: ${listUnits(scaled(t.garrison, m))}`); for (const a of armiesOf(s, T.id)) lines.push(`${a.name}, em ${s.territories[a.territoryId].name}: ${listUnits(scaled(a.units, m))}`); break; }
    case 'scout_resources': lines.push(describeCost(Object.fromEntries(RESOURCES.map((r) => [r, Math.round(T.resources[r])]))), `Moral ${Math.round(T.morale)}, impostos em ${T.taxRate}%.`); break;
    case 'scout_buildings': for (const t of ownedBy(s, T.id).slice(0, 12)) lines.push(`${t.name}: ${t.buildings.filter((b) => b.level).map((b) => `${BUILDING[b.type].name} ${b.level}`).join(', ') || 'nada construído'}`); break;
    case 'uncover_treaties': for (const t of s.treaties) if (t.a === T.id || t.b === T.id) lines.push(`${NAMES[t.type]} com ${kingdomOf(s, t.a === T.id ? t.b : t.a)!.name}`); if (!lines.length) lines.push('Nenhum tratado em vigor.'); break;
    case 'sabotage': { const t = o.territoryId !== undefined && s.territories[o.territoryId].ownerId === T.id ? s.territories[o.territoryId] : capital, b = rng.weighted(t.buildings.filter((x) => x.level > 0 && x.type !== 'castle'), (x) => x.level); if (b) { b.hp = Math.max(1, Math.round(b.hp - maxHp(b.type, b.level) * rng.range(0.4, 0.75))); lines.push(`${BUILDING[b.type].name} de ${t.name} foi sabotado.`); note('espionage', T.id, 'fire', 'bad', `Incêndio suspeito danificou ${BUILDING[b.type].name} em ${t.name}.`, t.id); } break; }
    case 'steal': { const r = rng.pick(['gold', 'iron', 'food'] as const), n = Math.round(Math.min(T.resources[r] * 0.12, 180)); T.resources[r] -= n; k.resources[r] += n; lines.push(`${n} de ${RESOURCE_NAME[r].toLowerCase()} desviados.`); note('espionage', T.id, 'loot', 'bad', `Sumiram ${n} de ${RESOURCE_NAME[r].toLowerCase()} do tesouro.`); break; }
    case 'false_intel': k.falseIntelAgainst = [...k.falseIntelAgainst.filter((x) => x.kingdomId !== T.id), { kingdomId: T.id, roundsLeft: 3 }]; lines.push('Boatos sobre um grande exército circulam na corte inimiga.'); break;
    case 'detect_plans': { for (const a of armiesOf(s, T.id)) if (a.path.length) lines.push(`${a.name} (${countUnits(a.units)} homens) ${a.mode === 'attack' ? 'vai atacar' : 'marcha para'} ${s.territories[a.path[a.path.length - 1]].name}`); if (!lines.length) lines.push('Nenhuma marcha em preparação.'); break; }
  } else lines.push('O espião não conseguiu informações.');
  if (caught) { lines.push('Seu espião foi capturado!'); s.prisoners.push({ id: newId(s, 'pr'), kind: 'spy', name: `Espião ${ofKingdom(k.name)}`, generalId: null, ownerId: k.id, heldBy: T.id, round: s.round }); k.reputation = clamp(k.reputation - 3, 0, 100); note('espionage', T.id, 'spy', 'war', `Um espião ${ofKingdom(k.name)} foi capturado (${def.name.toLowerCase()}).`); }
  k.intel.unshift({ id: newId(s, 'i'), round: s.round, mission: o.mission, targetId: T.id, success, caught, title: `${def.name}: ${T.name}`, lines }); k.intel = k.intel.slice(0, 20); note('espionage', k.id, 'espionage', success ? 'good' : 'bad', `${def.name} em ${T.name}: ${success ? 'sucesso' : 'fracasso'}${caught ? ', espião capturado' : ''}.`);
}
const scaled = (u: UnitCounts, m: number): UnitCounts => Object.fromEntries(unitEntries(u).map(([id, n]) => [id, Math.round(n * m)]));
const NAMES: Record<string, string> = { peace: 'Paz', non_aggression: 'Não agressão', alliance: 'Aliança', trade: 'Comércio', military_support: 'Apoio militar', vassalage: 'Vassalagem', territory_cession: 'Cessão', prisoner_ransom: 'Resgate' };

/** Composicao dos monstros; tambem usada para estimar chances. */
export function dungeonMonsters(d: DungeonState): UnitCounts { const def = DUNGEON[d.type], u: UnitCounts = {}; for (const m of def.monsters) u[m] = (u[m] ?? 0) + Math.round(((m === 'orc' ? 4 : 9) * (0.7 + d.difficulty * 0.45)) / def.monsters.length); u[def.boss] = (u[def.boss] ?? 0) + (def.boss === 'troll' ? Math.max(1, Math.round(d.difficulty / 2)) : def.boss === 'orc' ? d.difficulty + 1 : 1); return u; }
export const dungeonBattle = (s: GameState, d: DungeonState, k: KingdomState, men: number, seed: number, id = 'x', prepared = 0) => simulateBattle({
  id, round: s.round, seed, kind: 'dungeon', territory: { id: d.territoryId, name: d.name, biome: s.territories[d.territoryId].biome }, weather: 'clear', attackers: [{ key: 'party', kingdomId: k.id, name: k.name, color: k.color, units: { adventurer: men }, effects: kingdomEffects(s, k), experience: 20 + prepared, morale: 70 }],
  defenders: [{ key: 'monsters', kingdomId: null, name: DUNGEON[d.type].bossName, color: null, units: dungeonMonsters(d), effects: {}, experience: 0, morale: 70 }], attackStrategy: 'balanced', defenseStrategy: 'skirmish', attackGeneral: null, defenseGeneral: null, fort: null,
});
function expedition(ctx: WarContext, d: DungeonState) {
  const { s, note } = ctx, def = DUNGEON[d.type]; if (d.cleared) { if (d.respawnRounds > 0 && --d.respawnRounds === 0) { d.cleared = false; } return; }
  const rng = nextRng(s), list = rng.shuffle(d.expeditions.splice(0)); // disputa: quem chega primeiro e sorteado
  for (const e of list) {
    const k = kingdomOf(s, e.kingdomId)!; if (!k.alive) continue; if (d.cleared) { k.resources.gold += e.adventurers * 3; note('resolution', k.id, 'exploration', 'info', `${d.name}: outro grupo chegou antes. Metade do pagamento foi devolvida.`, d.territoryId); continue; }
    let men = e.adventurers, found = 0, ready = 0; const risk = { careful: 0.55, normal: 1, greedy: 1.6 }[e.caution], log: string[] = [];
    for (let room = 0; room < 3; room++) {
      const roll = rng.next(); if (roll < 0.36) { const n = Math.min(men - 1, Math.round(men * rng.range(0.03, 0.1) * risk * (0.6 + d.difficulty * 0.15))); men -= n; log.push(n ? `uma armadilha feriu ${n}` : 'uma armadilha foi desarmada'); }
      else if (roll < 0.72) { const g = Math.round(rng.range(15, 40) * d.difficulty * (0.6 + risk * 0.4)); found += g; log.push(`um baú com ${g} de ouro`); } else { ready += 12; log.push('inscrições que revelam fraquezas do guardião'); }
    }
    const out = dungeonBattle(s, d, k, Math.max(1, men), nextSeed(s), newId(s, 'b'), ready), won = out.record.result.winner === 'a', r = out.record; k.resources.gold += found;
    ctx.battles.push(r); ctx.report.battles.push({ id: r.id, round: s.round, kind: 'dungeon', territoryId: d.territoryId, territoryName: d.name, attacker: k.name, defender: def.bossName, attackerId: k.id, defenderId: null, attackerColor: k.color, defenderColor: null, winner: r.result.winner, losses: { a: e.adventurers - countUnits(out.survivors.party), d: 0 }, captured: won, participants: [k.id], seenBy: [k.id] });
    if (!won) { note('resolution', k.id, 'exploration', 'bad', `${d.name}: ${log.join(', ')}. ${def.bossName} rechaçou o grupo.`, d.territoryId); continue; }
    const mul = (0.6 + d.difficulty * 0.3) * (0.8 + risk * 0.2); for (const res of RESOURCES) if (def.loot[res]) { const n = Math.round(def.loot[res]! * mul); k.resources[res] += n; r.result.loot[res] = n; } r.result.loot.gold += found;
    d.cleared = true; d.respawnRounds = 8; k.stats.dungeonsCleared++; k.prestige += 6 + d.difficulty * 4; let relic = ''; const free = def.artifacts.filter((a) => !s.kingdoms.some((x) => x.artifacts.some((y) => y.id === a))); if (free.length && rng.chance(0.35 + d.difficulty * 0.1)) { const id = rng.pick(free); k.artifacts.push({ id, roundsLeft: ARTIFACT[id].rounds }); relic = ` Relíquia encontrada: ${ARTIFACT[id].name}!`; }
    note('resolution', k.id, relic ? 'crown' : 'loot', 'good', `${d.name}: ${log.join(', ')}. ${def.bossName} foi derrotado. Espólio: ${describeCost(r.result.loot)}.${relic}`, d.territoryId); if (relic) note('resolution', s.kingdoms.filter((x) => x.id !== k.id).map((x) => x.id), 'exploration', 'info', `Aventureiros ${ofKingdom(k.name)} saquearam ${d.name}.`);
  }
}

function events(ctx: WarContext) {
  const { s, note } = ctx, rng = nextRng(s); s.activeEvents = s.activeEvents.filter((e) => --e.roundsLeft > 0);
  const power = { mild: 0.6, normal: 1, severe: 1.45 }[s.config.eventIntensity], freq = { off: 0, low: 0.12, normal: 0.24, high: 0.42 }[s.config.eventFrequency]; if (!freq) return;
  if (s.round > 2 && rng.chance(freq * 0.55)) { const e = rng.weighted(EVENT_DEFS.filter((x) => x.scope === 'world' && !s.activeEvents.some((a) => a.type === x.id)), (x) => x.weight); if (e) start(e.id, null); }
  for (const k of s.kingdoms.filter((x) => x.alive)) if (s.round > 1 && rng.chance(freq)) { const e = rng.weighted(EVENT_DEFS.filter((x) => x.scope === 'kingdom' && !s.activeEvents.some((a) => a.type === x.id && a.kingdomId === k.id)), (x) => x.weight * (x.tone === 'bad' && s.round < 5 ? 0.3 : 1)); if (e) start(e.id, k); }
  function start(id: EventId, k: KingdomState | null) {
    const e = EVENT[id], lands = k ? ownedBy(s, k.id) : [], t = lands.length ? rng.pick(lands) : null, to = k ? k.id : 'all'; let text = `${e.name}: ${e.desc}`;
    if (e.rounds) s.activeEvents.push({ id: newId(s, 'e'), type: id, kingdomId: k?.id ?? null, territoryId: null, roundsLeft: e.rounds + 1, intensity: power });
    if (k && t) switch (id) {
      case 'epidemic': { const guard = clamp(1 - (kingdomEffects(s, k).diseaseResist ?? 0), 0.15, 1); let dead = 0; for (const x of lands) { const n = Math.round(x.population * 0.07 * power * guard); x.population -= n; dead += n; } text = `Epidemia: ${dead} mortos. Hospitais e medicina reduzem o contágio.`; break; }
      case 'ore_discovery': { const r = rng.pick(['iron', 'stone', 'gold'] as const); t.deposits[r] = Math.round(((t.deposits[r] ?? 1) + 0.5) * 20) / 20; text = `Um novo veio de ${RESOURCE_NAME[r].toLowerCase()} foi descoberto em ${t.name}.`; break; }
      case 'migration': { const n = Math.round(60 * power + k.morale); t.population += n; text = `${n} migrantes se instalam em ${t.name}.`; break; }
      case 'noble_wedding': k.resources.influence += 15; k.morale = clamp(k.morale + 5, 0, 100); k.prestige += 8; text = 'Um casamento entre famílias nobres enche o reino de festa: +15 influência e +8 prestígio.'; break;
      case 'foreign_merchants': k.resources.gold += 60; break;
      case 'monster_attack': { const x = [...lands].sort((a, b) => countUnits(a.garrison) - countUnits(b.garrison))[0], n = Math.round((8 + s.round * 1.2) * power), guard = countUnits(x.garrison); if (guard >= n * 2) { addUnits(x.garrison, { militia: Math.min(x.garrison.militia ?? 0, Math.round(n * 0.2)) }, -1); k.prestige += 3; text = `Monstros atacaram ${x.name}, mas a guarnição os expulsou.`; } else { const dead = Math.round(x.population * 0.1); x.population -= dead; x.unrest = clamp(x.unrest + 15, 0, 100); const b = rng.pick(x.buildings.filter((y) => y.level && y.type !== 'castle')); if (b) b.hp = Math.max(1, Math.round(b.hp * 0.5)); text = `Monstros devastaram ${x.name}, mal guarnecido: ${dead} mortos${b ? ` e ${BUILDING[b.type].name} danificado` : ''}.`; } note('resolution', to, `event_${id}`, e.tone, text, x.id); return; }
    }
    if (id === 'ruins_discovered') { const x = rng.pick(s.territories.filter((y) => !y.capitalOf && !s.dungeons.some((d) => d.territoryId === y.id))); const d = x && addDungeon(s, x, rng); if (!d) return; for (const o of s.kingdoms) d.discoveredBy.push(o.id); text = `Ruínas foram descobertas em ${x.name}: ${d.name}.`; note('resolution', 'all', `event_${id}`, e.tone, text, x.id); return; }
    note('resolution', to, `event_${id}`, e.tone === 'info' ? 'info' : e.tone, text, k && t && ['ore_discovery', 'migration'].includes(id) ? t.id : undefined);
  }
}

function consequences(ctx: WarContext, k: KingdomState) {
  const { s, note } = ctx, rng = nextRng(s), fx = kingdomEffects(s, k), mine = (t: EventId, rounds = 2) => { if (!s.activeEvents.some((e) => e.type === t && e.kingdomId === k.id)) s.activeEvents.push({ id: newId(s, 'e'), type: t, kingdomId: k.id, territoryId: null, roundsLeft: rounds, intensity: 1 }); };
  if (ctx.victories.has(k.id)) { mine('victory_celebration'); note('consequences', k.id, 'event_victory_celebration', 'good', 'O povo celebra a vitória nas ruas.'); }
  if (k.researching && --k.researching.roundsLeft <= 0) { k.techs.push(k.researching.tech); k.prestige += 5 * TECH[k.researching.tech].tier; note('economy', k.id, `tech_${k.researching.tech}`, 'good', `Pesquisa concluída: ${TECH[k.researching.tech].name}. ${TECH[k.researching.tech].effectText}.`); k.researching = null; }
  k.artifacts = k.artifacts.filter((a) => a.roundsLeft === null || --a.roundsLeft > 0); k.falseIntelAgainst = k.falseIntelAgainst.filter((f) => --f.roundsLeft > 0);
  for (const g of s.generals) if (g.ownerId === k.id && g.status === 'wounded' && --g.recoverRounds <= 0) { g.status = 'ready'; note('consequences', k.id, 'general', 'good', `${g.name} se recuperou.`); }
  let prestige = 0, security = 35 + Math.min(20, k.morale / 5);
  for (const t of ownedBy(s, k.id)) {
    const local = territoryEffects(t), enemies = s.armies.some((a) => a.territoryId === t.id && atWar(s, a.ownerId, k.id));
    for (const b of t.buildings) if (b.roundsLeft && !enemies && --b.roundsLeft <= 0) { b.level = b.targetLevel!; b.hp = maxHp(b.type, b.level); delete b.roundsLeft; delete b.targetLevel; k.stats.built++; k.prestige += b.type === 'wonder' ? 150 : b.level; note('economy', b.type === 'wonder' ? 'all' : k.id, 'construction', 'good', b.type === 'wonder' ? `${k.name} concluiu a Maravilha do Reino!` : `Obra concluída em ${t.name}: ${BUILDING[b.type].name}${b.level > 1 ? `, nível ${b.level}` : ''}.`, t.id); } else if (!b.roundsLeft && b.level && b.hp < maxHp(b.type, b.level) && !enemies) b.hp = Math.min(maxHp(b.type, b.level), Math.round(b.hp + maxHp(b.type, b.level) * 0.06));
    for (const q of t.training) if (--q.roundsLeft <= 0) addUnits(t.garrison, { [q.unit as UnitId]: q.count }); t.training = t.training.filter((q) => q.roundsLeft > 0);
    const heal = clamp(0.3 + (fx.heal ?? 0), 0, 0.9); for (const [u, n] of unitEntries(t.wounded)) { const back = Math.ceil(n * heal), die = Math.floor((n - back) * 0.08); addUnits(t.garrison, { [u]: back }); addUnits(t.wounded, { [u]: back + die }, -1); }
    t.population = Math.round(clamp(t.population * (1 + growthRate(s, k, t)), 50, 99999)); if (k.hungerRounds >= 2) { const dead = Math.round(t.population * 0.03 * (k.hungerRounds - 1)); t.population -= dead; }
    if (t.recentlyConquered > 0) t.recentlyConquered--; const watch = countUnits(t.garrison) + s.armies.filter((a) => a.ownerId === k.id && a.territoryId === t.id).reduce((n, a) => n + countUnits(a.units), 0), guard = Math.min(1, watch / Math.max(20, t.population * 0.08)); t.unrest = clamp(t.unrest - 4 - guard * 7 - (local.security ?? 0) * 0.4 - (k.morale - 50) * 0.12 + (k.morale < 30 ? (30 - k.morale) * 0.6 : 0), 0, 100); prestige += (local.prestige ?? 0) * 0.08; security += (local.security ?? 0) / Math.max(1, ownedBy(s, k.id).length);
    if (t.unrest >= 55 && guard < 1 && t.recentlyConquered < 3 && rng.chance(((t.unrest - 45) / 90) * (1.15 - guard))) rebellion(ctx, k, t.id, rng);
  }
  k.security = Math.round(clamp(security, 0, 100)); k.prestige = Math.round((k.prestige + prestige) * 10) / 10;
  const target = clamp(moraleFactors(s, k).reduce((n, f) => n + f.amount, 0), 0, 100), before = k.morale; k.morale = Math.round(clamp(k.morale + (target - k.morale) * 0.35, 0, 100) * 10) / 10; k.reputation = clamp(k.reputation + (k.reputation < 60 ? 0.6 : 0), 0, 100);
  if (k.morale < 30 && before >= 30) { mine('protests'); note('consequences', k.id, 'event_protests', 'bad', 'Protestos tomam as ruas. O povo exige mudanças.'); }
  if (k.hungerRounds >= 2) note('consequences', k.id, 'event_famine', 'bad', 'A fome cobra vidas em todo o reino.');
  if (s.round % 6 === 0 && k.resources.food > 400 && k.morale >= 60) { mine('harvest_festival'); note('consequences', k.id, 'event_harvest_festival', 'good', 'Celeiros cheios: o reino celebra a Festa da Colheita.'); }
  if (!ownedBy(s, k.id).length) eliminate(ctx, k, null);
}
function rebellion(ctx: WarContext, k: KingdomState, tid: number, rng: Rng) {
  const { s, note } = ctx, t = s.territories[tid], n = Math.round(t.population * rng.range(0.08, 0.16)), fake: ArmyState = { id: newId(s, 'a'), name: 'Rebeldes', ownerId: k.id, units: { militia: n }, generalId: null, territoryId: tid, previousTerritoryId: tid, path: [], progress: 0, mode: 'attack', strategy: 'assault', onConquest: 'annex', provisions: 0, morale: 60, experience: 0, supplied: true, siegeRounds: 0 };
  const out = simulateBattle({ id: newId(s, 'b'), round: s.round, seed: nextSeed(s), kind: 'rebellion', territory: { id: tid, name: t.name, biome: t.biome }, weather: s.weather, attackers: [{ key: fake.id, kingdomId: null, name: 'Rebeldes', color: null, units: fake.units, effects: {}, experience: 5, morale: 65 }], defenders: [{ key: 'garrison', kingdomId: k.id, name: k.name, color: k.color, units: t.garrison, effects: kingdomEffects(s, k), experience: 0, morale: k.morale }], attackStrategy: 'assault', defenseStrategy: 'hold', attackGeneral: null, defenseGeneral: null, fort: null }), won = out.record.result.winner === 'a' || !countUnits(t.garrison);
  if (won) out.record.result.winner = 'a'; t.garrison = out.survivors.garrison ?? {}; addUnits(t.wounded, out.wounded.garrison ?? {}); t.population = Math.max(50, t.population - Math.round(n * 0.5)); t.unrest = 25; ctx.battles.push(out.record); const lost = { a: 0, d: 0 }; for (const g of out.record.groups) lost[g.side] += out.record.result.groups[g.id].start - out.record.result.groups[g.id].survived;
  ctx.report.battles.push({ id: out.record.id, round: s.round, kind: 'rebellion', territoryId: tid, territoryName: t.name, attacker: 'Rebeldes', defender: k.name, attackerId: null, defenderId: k.id, attackerColor: null, defenderColor: k.color, winner: won ? 'a' : 'd', losses: lost, captured: won && !t.capitalOf, participants: [k.id], seenBy: [k.id] });
  if (!won) { note('consequences', k.id, 'event_rebellion', 'war', `Uma rebelião em ${t.name} foi esmagada.`, tid); return; }
  if (t.capitalOf) { k.morale = clamp(k.morale + 12, 0, 100); k.resources.gold = Math.round(k.resources.gold * 0.6); k.taxRate = Math.min(k.taxRate, 15); k.prestige = Math.max(0, k.prestige - 25); note('consequences', 'all', 'event_rebellion', 'war', `O povo ${ofKingdom(k.name)} se levantou contra ${k.rulerName}: tesouro saqueado e impostos cortados à força.`, tid); }
  else { t.ownerId = null; t.garrison = countUnits(out.survivors[fake.id] ?? {}) ? out.survivors[fake.id] : { militia: 20 }; t.training = []; out.record.result.territoryCaptured = true; t.defense = { outer: 70, walls: 0, keep: 0, reserve: 30, strategy: 'hold' }; note('consequences', k.id, 'event_rebellion', 'bad', `${t.name} se rebelou e declarou independência!`, tid); }
}
function diplomacyTick(ctx: WarContext) {
  const { s, note } = ctx; for (const t of [...s.treaties]) if (t.roundsLeft !== null && --t.roundsLeft <= 0) { s.treaties = s.treaties.filter((x) => x !== t); note('consequences', [t.a, t.b], 'treaty', 'diplomacy', `Expirou o tratado de ${NAMES[t.type].toLowerCase()} entre ${kingdomOf(s, t.a)!.name} e ${kingdomOf(s, t.b)!.name}.`); }
  s.proposals = s.proposals.filter((p) => s.round - p.round < 2);
}
