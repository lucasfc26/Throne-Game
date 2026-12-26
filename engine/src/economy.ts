import {
  BUILDING, RESOURCES, RESOURCE_NAME, UNIT, type ActiveEvent, type Cost, type Effects, type GameState, type KingdomState, type ResourceId, type Resources, type TerritoryState,
} from '@throne/shared';
import { armiesOf, kingdomEffects, ownedBy, territoryEffects } from './effects';
import { allies, atWar } from './relations';
import { addCost, clamp, countUnits, emptyResources, unitEntries, ofKingdom } from './util';

const BASE: Partial<Resources> = { gold: 5, wood: 9, stone: 6, iron: 3, food: 14, arcane: 0.6 };
const TAX_PER_HEAD = 0.75, FOOD_PER_HEAD = 0.035;
export const moraleLabel = (m: number) => (m >= 90 ? 'Excepcional' : m >= 70 ? 'Satisfeita' : m >= 50 ? 'Estável' : m >= 30 ? 'Insatisfeita' : m >= 10 ? 'Revoltosa' : 'Colapso social');
export const moraleFactor = (m: number) => clamp(0.55 + m / 130, 0.55, 1.25);
export const eventsFor = (s: GameState, kid: string): ActiveEvent[] => s.activeEvents.filter((e) => e.kingdomId === kid || (e.kingdomId === null && (e.territoryId === null || s.territories[e.territoryId].ownerId === kid)));
export const territoryLimit = (fx: Effects) => 3 + Math.floor(fx.adminCap ?? 0);
export const populationCap = (s: GameState, t: TerritoryState) => Math.round((t.capitalOf ? 900 : 260) + (territoryEffects(t).popCap ?? 0));
export const kingdomPopulation = (s: GameState, kid: string) => ownedBy(s, kid).reduce((n, t) => n + t.population, 0);

function eventFactor(s: GameState, k: KingdomState, r: ResourceId): number {
  let f = 1;
  for (const e of eventsFor(s, k.id)) {
    if (r === 'food') f *= e.type === 'harsh_winter' ? 1 - 0.3 * e.intensity : e.type === 'drought' ? 1 - 0.25 * e.intensity : e.type === 'crop_blight' ? 1 - 0.4 * e.intensity : e.type === 'harvest_festival' ? 1.15 : 1;
    if (r === 'gold') f *= e.type === 'foreign_merchants' ? 1.25 : e.type === 'protests' ? 0.75 : 1;
  }
  return Math.max(0.2, f);
}
/** Producao de um territorio ja com deposito natural, bonus e moral. */
export function territoryProduction(s: GameState, k: KingdomState, t: TerritoryState, global: Effects = kingdomEffects(s, k)): Partial<Resources> {
  const local = territoryEffects(t), out: Partial<Resources> = {}, calm = clamp(1 - t.unrest / 120, 0.2, 1), mood = moraleFactor(k.morale);
  for (const r of RESOURCES) {
    const deposit = r === 'influence' ? 1 : t.deposits[r] ?? 1, raw = (BASE[r] ?? 0) * deposit + (local[`prod.${r}`] ?? 0) * (r === 'gold' ? 1 : deposit);
    const v = raw * (1 + (local[`mul.${r}`] ?? 0) + (global[`mul.${r}`] ?? 0)) * calm * mood * eventFactor(s, k, r) * (0.75 + s.config.pace * 0.25);
    if (v > 0.05) out[r] = Math.round(v * 10) / 10;
  }
  return out;
}
export const troopUpkeep = (units: Parameters<typeof unitEntries>[0], k = 1) => unitEntries(units).reduce((c, [id, n]) => ({ gold: c.gold + UNIT[id].upkeepGold * n * k, food: c.food + UNIT[id].upkeepFood * n * k }), { gold: 0, food: 0 });

export interface Income { net: Resources; lines: { label: string; resource: ResourceId; amount: number }[]; perTerritory: Map<number, Partial<Resources>> }
/** Fonte unica da economia: usada na previsao mostrada ao jogador e na rodada de verdade. */
export function computeIncome(s: GameState, k: KingdomState): Income {
  const fx = kingdomEffects(s, k), net = emptyResources(), lines: Income['lines'] = [], perTerritory = new Map<number, Partial<Resources>>(), lands = ownedBy(s, k.id);
  const line = (label: string, c: Cost) => { for (const r of RESOURCES) { const v = Math.round((c[r] ?? 0) * 10) / 10; if (v) { net[r] += v; lines.push({ label, resource: r, amount: v }); } } };
  const produced = emptyResources();
  for (const t of lands) { const p = territoryProduction(s, k, t, fx); perTerritory.set(t.id, p); addCost(produced, p); }
  line('Produção dos territórios', produced);
  line('Reino (tecnologias, artefatos e corte)', Object.fromEntries(RESOURCES.map((r) => [r, fx[`prod.${r}`] ?? 0])) as Cost);
  const overload = Math.max(0, lands.length - territoryLimit(fx)), admin = clamp(1 - overload * 0.07, 0.4, 1), base = kingdomPopulation(s, k.id) * (k.taxRate / 100) * TAX_PER_HEAD * moraleFactor(k.morale) * eventFactor(s, k, 'gold');
  line('Impostos', { gold: base * (1 + (fx.taxMul ?? 0)) * admin });
  // pedagio: comercio que cruza terras costeiras/estrategicas
  line('Pedágios', { gold: lands.reduce((n, t) => n + Math.max(0, t.strategicValue - 2) * 2.5, 0) });
  for (const t of s.treaties) if (t.type === 'trade' && (t.a === k.id || t.b === k.id)) { const mine = t.a === k.id; const other = s.kingdoms.find((x) => x.id === (mine ? t.b : t.a))!; line(`Comércio com ${other.name}`, combine(mine ? t.terms.receive : t.terms.give, mine ? t.terms.give : t.terms.receive)); }
  for (const v of s.kingdoms) if (v.overlordId === k.id && v.alive) line(`Tributo ${ofKingdom(v.name)}`, { gold: tributeOf(s, v) });
  if (k.overlordId) line('Tributo ao suserano', { gold: -tributeOf(s, k) });
  const army = emptyResources(), saving = 1 + (fx.foodUseMul ?? 0);
  for (const t of lands) { const u = troopUpkeep(t.garrison, 0.8); army.gold += u.gold; army.food += u.food; }
  for (const a of armiesOf(s, k.id)) { const u = troopUpkeep(a.units); army.gold += u.gold; army.food += u.food * saving; }
  line('Manutenção das tropas', { gold: -army.gold, food: -army.food });
  line('Consumo da população', { food: -kingdomPopulation(s, k.id) * FOOD_PER_HEAD });
  for (const r of RESOURCES) net[r] = Math.round(net[r]);
  return { net, lines, perTerritory };
}
const combine = (plus: Cost, minus: Cost): Cost => Object.fromEntries(RESOURCES.map((r) => [r, (plus[r] ?? 0) - (minus[r] ?? 0)])) as Cost;
/** tributo sobre a arrecadacao basica, para nao depender recursivamente do suserano */
const tributeOf = (s: GameState, v: KingdomState) => Math.round(kingdomPopulation(s, v.id) * (v.taxRate / 100) * TAX_PER_HEAD * (v.tributePercent / 100) + 8);

export function storageOf(s: GameState, k: KingdomState): Resources {
  const cap = 700 + ownedBy(s, k.id).reduce((n, t) => n + (territoryEffects(t).storage ?? 0), 0);
  return { gold: cap * 4, wood: cap, stone: cap, iron: cap, food: cap, arcane: cap, influence: cap };
}
export function moraleFactors(s: GameState, k: KingdomState): { label: string; amount: number }[] {
  const fx = kingdomEffects(s, k), lands = ownedBy(s, k.id), out: { label: string; amount: number }[] = [{ label: 'Vida cotidiana', amount: 58 }];
  const push = (label: string, amount: number) => { if (Math.round(amount)) out.push({ label, amount: Math.round(amount) }); };
  push(k.taxRate > 15 ? 'Impostos pesados' : 'Impostos leves', k.taxRate > 15 ? -Math.pow(k.taxRate - 15, 1.25) * 0.75 : (15 - k.taxRate) * 0.7);
  push('Cultura e fé', Math.min(35, fx.happiness ?? 0));
  push('Fome', -12 * k.hungerRounds); push('Soldos atrasados', -8 * k.debtRounds);
  const wars = s.wars.filter((w) => w.a === k.id || w.b === k.id); push('Cansaço da guerra', -Math.min(14, wars.reduce((n, w) => n + 2 + Math.min(4, (s.round - w.since) * 0.5), 0)));
  const crowd = kingdomPopulation(s, k.id) / Math.max(1, lands.reduce((n, t) => n + populationCap(s, t), 0)); push('Superlotação', crowd > 0.95 ? -6 : 0);
  push('Terras ocupadas', -Math.min(12, lands.filter((t) => t.recentlyConquered > 0).length * 2));
  if (k.overlordId) push('Submissão a um suserano', -5);
  for (const e of eventsFor(s, k.id)) push(eventMood[e.type]?.[0] ?? '', (eventMood[e.type]?.[1] ?? 0) * e.intensity);
  return out;
}
const eventMood: Record<string, [string, number]> = { epidemic: ['Epidemia', -10], dragon_flyover: ['Medo do dragão', -10], protests: ['Protestos', -5], harvest_festival: ['Festa da colheita', 10], victory_celebration: ['Celebração de vitória', 12], harsh_winter: ['Inverno rigoroso', -5], drought: ['Seca', -4] };
export const unemployment = (s: GameState, k: KingdomState) => {
  const jobs = ownedBy(s, k.id).reduce((n, t) => n + 80 + t.buildings.reduce((m, b) => m + b.level * (BUILDING[b.type].category === 'economy' ? 90 : 45), 0), 0), workers = kingdomPopulation(s, k.id) * 0.55;
  return Math.round(clamp((1 - jobs / Math.max(1, workers)) * 100, 0, 60));
};
export const growthRate = (s: GameState, k: KingdomState, t: TerritoryState) => {
  const cap = populationCap(s, t), room = 1 - t.population / cap;
  return (0.03 + (territoryEffects(t).growth ?? 0) * 2) * clamp(room * 2.2, -0.6, 1) * clamp((k.morale - 20) / 45, -0.5, 1.4) * (k.hungerRounds ? -0.6 : 1);
};
export const totalTroops = (s: GameState, kid: string) => ownedBy(s, kid).reduce((n, t) => n + countUnits(t.garrison), 0) + armiesOf(s, kid).reduce((n, a) => n + countUnits(a.units), 0);
export const isThreatened = (s: GameState, kid: string) => s.kingdoms.some((o) => atWar(s, kid, o.id)) || allies(s, kid).some((a) => s.kingdoms.some((o) => atWar(s, a, o.id)));
export const describeCost = (c: Cost) => RESOURCES.filter((r) => c[r]).map((r) => `${c[r]} ${RESOURCE_NAME[r].toLowerCase()}`).join(', ');
