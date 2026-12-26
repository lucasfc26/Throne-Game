import {
  BUILDINGS, EVENT, MISSION, RESOURCES, TECHS, UNITS, UNIT, type ArmyView, type BuildingView, type DungeonView, type GameState, type KingdomView, type MapView, type OtherKingdomView, type ResourceId, type RoundReport,
  type TerritoryState, type TerritoryView, type UnitCounts,
} from '@throne/shared';
import { computeIncome, eventsFor, growthRate, kingdomPopulation, moraleFactors, moraleLabel, populationCap, storageOf, territoryLimit, totalTroops, unemployment } from './economy';
import { bestLevel, buildingLevel, kingdomEffects, kingdomOf, maxHp, ownedBy } from './effects';
import { ambushChance, roundsFor } from './movement';
import { ADVENTURER_COST, available, buildOption, dungeonBlock, exchangeRate, generalOption, maxAdventurers, metKingdom, missionOption, recruitOption, slotsMax, slotsUsed, spyCapacity, techOption, repairOption } from './orders';
import { friendly, relation } from './relations';
import type { FullReport } from './report';
import { mix, stableNoise } from './rng';
import { dungeonMonsters } from './round';
import { clamp, countUnits, leadUnit, power, unitEntries } from './util';
import { militaryPower, victoryProgress } from './victory';
import { visibleTo } from './vision';
import { fortOf } from './warfare';

const bands = [[0, 'sem defesa'], [25, 'um punhado de homens'], [60, 'algumas dezenas'], [120, 'cerca de cem homens'], [220, 'algumas centenas'], [450, 'um grande exército'], [Infinity, 'uma força colossal']] as const;
export const sizeHint = (n: number) => (n <= 0 ? bands[0][1] : bands.find(([max], i) => i > 0 && n <= max)![1]);
/** Boatos plantados inflam o que o observador enxerga. */
const rumor = (s: GameState, viewer: string, owner: string | null) => (owner && kingdomOf(s, owner)?.falseIntelAgainst.some((f) => f.kingdomId === viewer) ? 1.8 : 1);
/** O que o observador ACREDITA haver na guarnicao: exata se amiga, com erro se avistada, palpite generico se nunca vista. */
export function perceived(s: GameState, viewer: string, t: TerritoryState, seen: boolean): { units: UnitCounts; confidence: 'baixa' | 'media' | 'alta' } {
  if (t.ownerId && friendly(s, t.ownerId, viewer)) return { units: t.garrison, confidence: 'alta' };
  const err = (i: number, spread: number) => 1 + (stableNoise(s, s.round, t.id, i, mix(7, viewer.length)) - 0.5) * 2 * spread, m = rumor(s, viewer, t.ownerId);
  if (seen) return { units: Object.fromEntries(unitEntries(t.garrison).map(([u, n], i) => [u, Math.max(1, Math.round(n * err(i, 0.22) * m))])), confidence: 'media' };
  const n = (t.capitalOf ? 95 + s.round * 5 : 45 + t.strategicValue * 9) * err(9, 0.35) * m; return { units: t.ownerId ? { infantry: Math.round(n * 0.4), spearman: Math.round(n * 0.25), archer: Math.round(n * 0.35) } : { militia: Math.round(n * 0.55), bandit: Math.round(n * 0.3), archer: Math.round(n * 0.15) }, confidence: 'baixa' };
}

export function projectView(s: GameState, kid: string): KingdomView {
  const k = kingdomOf(s, kid); if (!k) throw new Error('Reino inexistente'); const sight = visibleTo(s, kid), known = new Set(s.config.fog && s.phase !== 'finished' ? [...k.explored, ...sight] : s.territories.map((t) => t.id)), rim = new Set<number>();
  for (const id of known) for (const n of s.territories[id].neighbors) if (!known.has(n)) rim.add(n);
  const have = available(s, k), inc = computeIncome(s, k), planning = s.phase === 'planning' && k.alive;
  const territories = s.territories.filter((t) => known.has(t.id) || rim.has(t.id)).map((t): TerritoryView => {
    const base = { id: t.id, center: t.center, neighbors: t.neighbors.filter((n) => known.has(n) || rim.has(n) || known.has(t.id)) };
    if (!known.has(t.id)) return { ...base, vis: 'unknown', name: 'Terras desconhecidas', neighbors: t.neighbors.filter((n) => known.has(n)), biome: null, ownerId: null, capitalOf: null, sites: [], coastal: false, strategicValue: 0, deposits: {}, buildings: [], population: null, unrest: null, asOf: null, garrison: null, garrisonHint: 'desconhecida' };
    const seen = sight.has(t.id), mine = t.ownerId === kid, ally = !!t.ownerId && friendly(s, t.ownerId, kid), mem = k.memory[t.id];
    const buildings: BuildingView[] = seen ? t.buildings.map((b) => ({ type: b.type, level: b.level, hp: Math.round(b.hp), maxHp: maxHp(b.type, Math.max(1, b.level)), site: b.site, ...(b.roundsLeft ? { targetLevel: b.targetLevel, roundsLeft: b.roundsLeft } : {}), ...(mine ? repairView(s, k, b) : {}) })) : (mem?.buildings ?? []).map((b) => ({ ...b, hp: maxHp(b.type, b.level), maxHp: maxHp(b.type, b.level), site: t.buildings.find((x) => x.type === b.type)?.site ?? -1 }));
    const view: TerritoryView = {
      ...base, vis: seen ? 'visible' : 'explored', name: t.name, biome: t.biome, ownerId: seen ? t.ownerId : mem?.ownerId ?? null, capitalOf: seen ? t.capitalOf : t.capitalOf && mem?.ownerId === t.capitalOf ? t.capitalOf : null, sites: t.sites, coastal: t.coastal, strategicValue: t.strategicValue, deposits: t.deposits, buildings,
      population: mine || ally ? t.population : seen ? Math.round(t.population / 50) * 50 : null, unrest: mine ? Math.round(t.unrest) : null, asOf: seen ? s.round : mem?.round ?? null, garrison: mine || ally ? t.garrison : null, garrisonHint: mine || ally ? `${countUnits(t.garrison)} homens` : seen ? sizeHint(countUnits(perceived(s, kid, t, true).units)) : 'desconhecida',
    };
    if (mine) { const fort = fortOf(s, t); view.own = { production: inc.perTerritory.get(t.id) ?? {}, wounded: t.wounded, training: t.training, defense: t.defense, buildOptions: planning ? BUILDINGS.map((b) => buildOption(s, k, t, b, have)) : [], recruitOptions: planning ? UNITS.filter((u) => UNIT[u].recruitable).map((u) => recruitOption(s, k, t, u, have)) : [], slotsUsed: slotsUsed(t), slotsMax: slotsMax(t), defensePower: Math.round(power(t.garrison) * (1 + (fort ? fort.fortDef + fort.wallLevel * 0.25 : 0))) }; }
    return view;
  });
  const armies = s.armies.filter((a) => a.ownerId === kid || friendly(s, a.ownerId, kid) || (sight.has(a.territoryId) && !(a.mode === 'ambush' && !a.path.length && ambushChance(s, a.territoryId) > 0 && !(s.territories[a.territoryId].ownerId === kid && buildingLevel(s.territories[a.territoryId], 'watchtower') > 0) && s.phase !== 'finished'))).map((a): ArmyView => {
    const mine = a.ownerId === kid, ally = friendly(s, a.ownerId, kid), n = countUnits(a.units), shown = ally ? n : Math.max(1, Math.round((n * rumor(s, kid, a.ownerId) * (0.8 + stableNoise(s, s.round, Number(a.id.slice(1)) || 0, 3) * 0.4)) / 10) * 10);
    return { id: a.id, name: a.name, ownerId: a.ownerId, color: kingdomOf(s, a.ownerId)!.color, mine, territoryId: a.territoryId, previousTerritoryId: a.previousTerritoryId, path: ally ? a.path : null, mode: ally ? a.mode : null, eta: ally && a.path.length ? roundsFor(s, a.ownerId, a.units, a.territoryId, a.path, a.progress) : null, units: ally ? a.units : null, size: shown, sizeHint: ally ? `${n} homens` : sizeHint(shown), lead: leadUnit(a.units), generalId: ally ? a.generalId : null, morale: ally ? Math.round(a.morale) : null, supplied: ally ? a.supplied : null, provisions: mine ? a.provisions : null, strategy: ally ? a.strategy : null, siegeRounds: a.siegeRounds, foodPerRound: mine ? Math.ceil(unitEntries(a.units).reduce((m, [u, c]) => m + UNIT[u].upkeepFood * c, 0)) : null };
  });
  const myPower = Math.max(1, militaryPower(s, kid)), kingdoms = s.kingdoms.map((o): OtherKingdomView => {
    const met = o.id === kid || metKingdom(s, k, o.id) || s.phase === 'finished' || !o.alive, ratio = militaryPower(s, o.id) * rumor(s, kid, o.id) / myPower;
    return { id: o.id, name: o.name, rulerName: o.rulerName, color: o.color, emblem: o.emblem, isBot: o.isBot, alive: o.alive, met, relation: relation(s, kid, o.id), reputation: Math.round(o.reputation), prestige: Math.round(o.prestige), overlordId: met ? o.overlordId : null, militaryHint: !met ? '?' : o.id === kid ? 'seu reino' : ratio < 0.6 ? 'fraco' : ratio < 1.15 ? 'mediano' : ratio < 1.9 ? 'forte' : 'temível', territoryCount: met ? ownedBy(s, o.id).length : null };
  });
  const dungeons = s.dungeons.filter((d) => d.discoveredBy.includes(kid)).map((d): DungeonView => { const e = d.expeditions.find((x) => x.kingdomId === kid), reason = dungeonBlock(s, k, d.id), mob = power(dungeonMonsters(d)); return { id: d.id, type: d.type, name: d.name, territoryId: d.territoryId, difficulty: d.difficulty, cleared: d.cleared, respawnRounds: d.respawnRounds, expedition: e ? { adventurers: e.adventurers, roundsLeft: e.roundsLeft } : null, available: !reason && planning, reason, odds: [10, 20, 30, 45, 60].map((n) => ({ adventurers: n, chance: Math.round(clamp(1 / (1 + Math.pow(mob / Math.max(1, power({ adventurer: n * 0.93 })), 3.2)), 0.02, 0.97) * 100) / 100 })) }; });
  const fx = kingdomEffects(s, k), pop = kingdomPopulation(s, kid), lands = ownedBy(s, kid), pops = lands.reduce((n, t) => n + t.population * growthRate(s, k, t), 0);
  const rates = Object.fromEntries(RESOURCES.map((a) => [a, Object.fromEntries(RESOURCES.map((b) => [b, exchangeRate(s, k, a, b)]))])) as Record<ResourceId, Record<ResourceId, number>>;
  return {
    round: s.round, phase: s.phase, weather: s.weather, config: s.config,
    me: {
      id: k.id, name: k.name, rulerName: k.rulerName, color: k.color, emblem: k.emblem, alive: k.alive, capitalId: k.capitalId, resources: floor(k.resources), available: floor(have), storage: storageOf(s, k), forecast: inc.net, breakdown: inc.lines, taxRate: k.taxRate, morale: Math.round(k.morale), moraleLabel: moraleLabel(k.morale), moraleFactors: moraleFactors(s, k), security: k.security, reputation: Math.round(k.reputation), prestige: Math.round(k.prestige),
      population: pop, populationCap: lands.reduce((n, t) => n + populationCap(s, t), 0), populationGrowth: Math.round(pops), unemployment: unemployment(s, k), techs: k.techs, researching: k.researching, techOptions: TECHS.map((t) => techOption(s, k, t, have)), artifacts: k.artifacts, overlordId: k.overlordId, tributePercent: k.tributePercent, vassals: s.kingdoms.filter((o) => o.overlordId === kid && o.alive).map((o) => o.id),
      territoryCount: lands.length, territoryLimit: territoryLimit(fx), armySize: totalTroops(s, kid), hireGeneral: generalOption(s, k, have), exchangeRates: { available: bestLevel(s, kid, 'market') > 0, reason: bestLevel(s, kid, 'market') > 0 ? '' : 'Exige um Mercado', rates }, spy: { missions: (Object.keys(MISSION) as (keyof typeof MISSION)[]).map((m) => missionOption(s, k, m, have)), capacity: spyCapacity(s, k) }, maxAdventurers: maxAdventurers(s, k), adventurerCost: ADVENTURER_COST, history: k.history, stats: k.stats, intel: k.intel,
    },
    kingdoms, territories, armies, generals: s.generals.filter((g) => g.ownerId === kid), dungeons, treaties: s.treaties.filter((t) => t.a === kid || t.b === kid), proposals: s.proposals.filter((p) => p.from === kid || p.to === kid), prisoners: s.prisoners.filter((p) => p.ownerId === kid || p.heldBy === kid),
    events: eventsFor(s, kid).map((e) => ({ type: e.type, name: EVENT[e.type].name, text: EVENT[e.type].desc, roundsLeft: e.roundsLeft, territoryId: e.territoryId, mine: e.kingdomId === kid })), orders: s.orders[kid] ?? [], confirmed: s.confirmed.includes(kid),
    victory: victoryProgress(s).map((v) => { const best = s.kingdoms.filter((o) => o.alive).sort((a, b) => v.progress(b) - v.progress(a))[0]; return { type: v.type, name: v.name, goal: v.goal, progress: Math.max(0, v.progress(k)), leader: best && v.progress(best) > 0 ? best.id : null, text: v.text }; }), outcome: s.winner,
  };
}
const floor = <T extends Record<string, number>>(r: T): T => Object.fromEntries(Object.entries(r).map(([a, b]) => [a, Math.floor(b + 1e-6)])) as T;

export function projectMap(s: GameState, kid: string): MapView {
  const { map } = s, k = kingdomOf(s, kid)!; if (!s.config.fog || s.phase === 'finished') return map; const known = new Set([...k.explored, ...visibleTo(s, kid)]), rim = new Set<number>(); for (const id of known) for (const n of s.territories[id].neighbors) rim.add(n);
  const show = map.biome.map((_, i) => known.has(map.territory[i])), { width: w } = map;
  // agua e vista quando toca terra conhecida (ate 2 ladrilhos)
  const near = (i: number) => { const x = i % w; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (x + dx >= 0 && x + dx < w && show[i + dy * w + dx]) return true; return false; };
  return { width: w, height: map.height, biome: map.biome.map((b, i) => (show[i] || (map.territory[i] < 0 && near(i)) ? b : -1)), territory: map.territory.map((t) => (known.has(t) || rim.has(t) ? t : -1)), rivers: map.rivers.filter((i) => show[i]), links: map.links.filter((l) => known.has(l.a) && known.has(l.b)) };
}
export function projectReport(s: GameState, r: FullReport, kid: string): RoundReport {
  const all = s.phase === 'finished';
  return { round: r.round, weather: r.weather, income: r.income[kid] ?? { gold: 0, wood: 0, stone: 0, iron: 0, food: 0, arcane: 0, influence: 0 }, phases: (['economy', 'espionage', 'movement', 'resolution', 'consequences'] as const).map((phase) => ({ phase, items: r.items.filter((i) => i.phase === phase && (i.audience === 'all' || i.audience.includes(kid))).map(({ icon, text, tone, territoryId }) => ({ icon, text, tone, ...(territoryId === undefined ? {} : { territoryId }) })) })).filter((p) => p.items.length), marches: r.marches.filter((m) => all || m.seenBy.includes(kid)).map(({ seenBy: _, ...m }) => (m.ownerId === kid ? m : { ...m, size: Math.max(1, Math.round(m.size / 10) * 10) })), battles: r.battles.filter((b) => all || b.seenBy.includes(kid)).map(({ participants, seenBy: _, ...b }) => ({ ...b, involved: participants.includes(kid) })) };
}
export const canSeeBattle = (s: GameState, r: FullReport, battleId: string, kid: string) => r.battles.some((b) => b.id === battleId && (s.phase === 'finished' || b.seenBy.includes(kid)));

const repairView = (s: GameState, k: Parameters<typeof repairOption>[1], b: Parameters<typeof repairOption>[2]) => { const repair = repairOption(s, k, b); return repair ? { repair } : {}; };
