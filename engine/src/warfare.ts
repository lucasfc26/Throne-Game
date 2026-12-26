import {
  RESOURCES, UNIT, type ArmyState, type BattleKind, type BattleRecord, type Effects, type GameState, type GeneralState, type KingdomState, type TerritoryState, type UnitCounts, TRAIT,
} from '@throne/shared';
import { fortFrom, simulateBattle, type BattleForce, type BattleOutput } from './battle';
import { becomeVassal, goToWar } from './diplomacy';
import { buildingLevel, kingdomEffects, kingdomOf, maxHp, ownedBy, territoryEffects } from './effects';
import type { FullReport, Note } from './report';
import { friendly } from './relations';
import { newId, nextRng, nextSeed } from './rng';
import { addUnits, clamp, countUnits, power, unitEntries, ofKingdom } from './util';

export interface WarContext { s: GameState; report: FullReport; note: Note; battles: BattleRecord[]; sight: Map<string, Set<number>>; victories: Set<string> }
const generalInfo = (g: GeneralState | undefined) => (g ? { id: g.id, name: g.name, trait: g.trait, level: g.level, portrait: g.portrait } : null);
export const armyForce = (s: GameState, a: ArmyState): BattleForce => { const k = kingdomOf(s, a.ownerId)!; return { key: a.id, kingdomId: k.id, name: k.name, color: k.color, units: a.units, effects: kingdomEffects(s, k), experience: a.experience, morale: clamp(k.morale * 0.6 + a.morale * 0.4, 0, 100) }; };
export function garrisonForce(s: GameState, t: TerritoryState): BattleForce {
  const k = kingdomOf(s, t.ownerId), fx = territoryEffects(t);
  return { key: 'garrison', kingdomId: k?.id ?? null, name: k?.name ?? t.name, color: k?.color ?? null, units: t.garrison, effects: k ? kingdomEffects(s, k) : {}, experience: Math.min(60, (fx.trainXp ?? 0) * 2), morale: k?.morale ?? 50, plan: t.defense };
}
export const fortOf = (s: GameState, t: TerritoryState) => { const k = kingdomOf(s, t.ownerId), c = t.buildings.find((b) => b.type === 'castle'); return fortFrom(t.buildings, territoryEffects(t), k ? kingdomEffects(s, k) : ({} as Effects), c?.hp ?? 0, c ? maxHp('castle', c.level) : 0); };
export const defendGeneral = (s: GameState, t: TerritoryState, armies: ArmyState[]) => s.generals.find((g) => g.status === 'ready' && ((t.defense.generalId === g.id && g.ownerId === t.ownerId && !s.armies.some((a) => a.generalId === g.id)) || armies.some((a) => a.generalId === g.id)));

interface Fight { territory: TerritoryState; attackers: ArmyState[]; defenders: ArmyState[]; garrison: boolean; kind: BattleKind }
/** Resolve um combate e aplica TODAS as consequencias no estado. */
export function fight(ctx: WarContext, f: Fight): BattleOutput {
  const { s } = ctx, t = f.territory, lead = f.attackers[0], ga = s.generals.find((g) => f.attackers.some((a) => a.generalId === g.id) && g.status === 'ready'), gd = f.garrison ? defendGeneral(s, t, f.defenders) : s.generals.find((g) => f.defenders.some((a) => a.generalId === g.id) && g.status === 'ready');
  const ownerBefore = t.ownerId, defenders = [...(f.garrison && countUnits(t.garrison) ? [garrisonForce(s, t)] : []), ...f.defenders.map((a) => armyForce(s, a))]; if (!defenders.length) defenders.push({ ...garrisonForce(s, t), units: {} });
  const out = simulateBattle({
    id: newId(s, 'b'), round: s.round, seed: nextSeed(s), kind: f.kind, territory: { id: t.id, name: t.name, biome: t.biome }, weather: s.weather, attackers: f.attackers.map((a) => armyForce(s, a)), defenders,
    attackStrategy: lead.strategy, defenseStrategy: f.garrison ? t.defense.strategy : 'hold', attackGeneral: generalInfo(ga), defenseGeneral: generalInfo(gd), generalEffects: { a: ga && TRAIT[ga.trait].effects, d: gd && TRAIT[gd.trait].effects }, fort: f.garrison ? fortOf(s, t) : null,
  });
  const r = out.record, won = r.result.winner === 'a', A = kingdomOf(s, lead.ownerId)!, D = kingdomOf(s, ownerBefore) ?? kingdomOf(s, f.defenders[0]?.ownerId);
  // tropas
  const recover = (kid: string | null, w: UnitCounts, here: boolean) => { if (!kid || !countUnits(w)) return; const home = here && t.ownerId === kid ? t : s.territories[kingdomOf(s, kid)!.capitalId]; if (home.ownerId === kid) addUnits(home.wounded, w); };
  for (const a of [...f.attackers, ...f.defenders]) { a.units = out.survivors[a.id] ?? {}; const side = f.attackers.includes(a) ? 'a' : 'd', w = r.result.winner === side; a.experience = clamp(a.experience + (w ? 9 : 4), 0, 100); a.morale = clamp(a.morale + (w ? 12 : -22), 10, 100); a.progress = 0; }
  if (f.garrison) t.garrison = out.survivors.garrison ?? {};
  // estruturas: a muralha guarda o dano entre rodadas
  const walls = t.buildings.find((b) => b.type === 'walls'), castle = t.buildings.find((b) => b.type === 'castle');
  if (f.garrison && walls && r.fort && r.fort.wallMax > 0) { const left = Math.min(out.wallHp / r.fort.wallMax, r.fort.gateMax ? 0.35 + 0.65 * (out.gateHp / r.fort.gateMax) : 1); walls.hp = Math.min(walls.hp, Math.round(maxHp('walls', walls.level) * left)); if (walls.hp <= 0) r.result.destroyed.push('walls'); }
  if (f.garrison && castle) castle.hp = Math.min(castle.hp, Math.round(out.castleHp));
  // generais
  for (const g of r.result.generals) { const st = s.generals.find((x) => x.id === g.id)!; gainXp(st, g.xpGained); g.level = st.level; st.history.push({ round: s.round, text: `${(g.side === r.result.winner) ? 'Venceu' : 'Foi derrotado'} em ${t.name}.` }); if (st.history.length > 20) st.history.shift(); settleFate(ctx, st, g.fate, g.side === 'a' ? D : A, t); }
  // estatisticas
  const lost = { a: 0, d: 0 }; for (const g of r.groups) lost[g.side] += r.result.groups[g.id].start - r.result.groups[g.id].survived;
  if (!out.siegeContinues) { const W = won ? A : D, L = won ? D : A; if (W) { W.stats.battlesWon++; W.prestige += 4 + Math.min(12, Math.round((lost.a + lost.d) / 40)); if (lost.a + lost.d >= 60) ctx.victories.add(W.id); } if (L) { L.stats.battlesLost++; L.morale = clamp(L.morale - 4, 0, 100); } }
  A.stats.kills += lost.d; A.stats.losses += lost.a; if (D) { D.stats.kills += lost.a; D.stats.losses += lost.d; }
  const parts = [...new Set([...f.attackers, ...f.defenders].map((a) => a.ownerId).concat(ownerBefore && f.garrison ? [ownerBefore] : []))];
  // desfecho territorial
  if (f.garrison && won) conquest(ctx, f, out, A, D ?? null, lead);
  for (const a of f.attackers) recover(a.ownerId, out.wounded[a.id] ?? {}, true); for (const a of f.defenders) recover(a.ownerId, out.wounded[a.id] ?? {}, true); if (f.garrison) recover(ownerBefore, out.wounded.garrison ?? {}, true);
  if (out.siegeContinues) for (const a of f.attackers) a.siegeRounds++; else retreat(ctx, won ? f.defenders : f.attackers, t);
  s.armies = s.armies.filter((a) => countUnits(a.units) > 0 || (releaseGeneral(s, a), false));
  ctx.battles.push(r);
  ctx.report.battles.push({ id: r.id, round: s.round, kind: r.kind, territoryId: t.id, territoryName: t.name, attacker: A.name, defender: r.sides.d.kingdoms[0].name, attackerId: A.id, defenderId: r.sides.d.kingdoms[0].id, attackerColor: A.color, defenderColor: r.sides.d.kingdoms[0].color, winner: r.result.winner, losses: lost, captured: r.result.territoryCaptured, participants: parts, seenBy: s.kingdoms.filter((k) => parts.includes(k.id) || ctx.sight.get(k.id)?.has(t.id)).map((k) => k.id) });
  return out;
}
const releaseGeneral = (s: GameState, a: ArmyState) => { const g = s.generals.find((x) => x.id === a.generalId); if (g && g.status === 'ready') a.generalId = null; };
export function gainXp(g: GeneralState, xp: number) { g.xp += xp; while (g.level < 10 && g.xp >= g.level * 60) { g.xp -= g.level * 60; g.level++; g.history.push({ round: 0, text: `Promovido ao nível ${g.level}.` }); } }
function settleFate(ctx: WarContext, g: GeneralState, fate: string, captor: KingdomState | undefined, t: TerritoryState) {
  const { s, note } = ctx; const gone = () => { for (const a of s.armies) if (a.generalId === g.id) a.generalId = null; for (const x of s.territories) if (x.defense.generalId === g.id) delete x.defense.generalId; };
  if (fate === 'killed') { g.status = 'dead'; g.history.push({ round: s.round, text: `Tombou em ${t.name}.` }); gone(); note('consequences', g.ownerId, 'general', 'bad', `${g.name} morreu em ${t.name}.`, t.id); }
  else if (fate === 'wounded') { g.status = 'wounded'; g.recoverRounds = 2; }
  else if (fate === 'captured' && captor) { g.status = 'captured'; gone(); s.prisoners.push({ id: newId(s, 'pr'), kind: 'general', name: g.name, generalId: g.id, ownerId: g.ownerId, heldBy: captor.id, round: s.round }); note('consequences', [g.ownerId, captor.id], 'prisoner', 'war', `${g.name} foi capturado por ${captor.name}.`, t.id); }
}
/** Derrotados voltam por onde vieram; sem saida amiga, debandam. */
function retreat(ctx: WarContext, armies: ArmyState[], t: TerritoryState) {
  const { s } = ctx; for (const a of armies) {
    if (!countUnits(a.units)) continue; const ok = (id: number) => { const o = s.territories[id].ownerId; return id !== t.id && (!o || friendly(s, o, a.ownerId)); };
    const to = [a.previousTerritoryId, ...t.neighbors.filter((n) => s.territories[n].ownerId === a.ownerId), ...t.neighbors].find(ok); a.path = []; a.mode = 'hold'; a.siegeRounds = 0;
    if (to === undefined) { ctx.note('consequences', a.ownerId, 'skull', 'bad', `${a.name} foi cercado e se dispersou.`, t.id); a.units = {}; continue; }
    a.previousTerritoryId = t.id; a.territoryId = to; const m = ctx.report.marches.find((x) => x.armyId === a.id); if (m) { m.outcome = 'retreated'; m.path.push(to); }
  }
}
function conquest(ctx: WarContext, f: Fight, out: BattleOutput, A: KingdomState, D: KingdomState | null, lead: ArmyState) {
  const { s, note } = ctx, t = f.territory, r = out.record, castle = t.buildings.find((b) => b.type === 'castle'), attackers = f.attackers.filter((a) => countUnits(a.units));
  r.result.loot = plunder(s, A, D, t, attackers.reduce((n, a) => n + unitEntries(a.units).reduce((m, [u, c]) => m + c * UNIT[u].carry, 0), 0));
  const rng = nextRng(s); for (const b of t.buildings) if (b.type !== 'castle' && b.type !== 'walls' && b.level > 0 && rng.chance(0.3)) { b.hp = Math.max(0, Math.round(b.hp - maxHp(b.type, b.level) * rng.range(0.25, 0.8))); if (b.hp <= 0) { r.result.destroyed.push(b.type); b.level = Math.max(0, b.level - 1); b.hp = b.level ? maxHp(b.type, b.level) : 0; } }
  t.buildings = t.buildings.filter((b) => b.level > 0 || b.roundsLeft); t.population = Math.round(t.population * 0.9);
  if (castle && castle.hp > 0 && D) { // rompeu a cidade, mas o castelo resiste: os invasores acampam e continuam no proximo turno
    r.result.territoryCaptured = false; for (const a of attackers) { a.siegeRounds++; a.mode = 'attack'; a.path = []; } note('consequences', [A.id, D.id], 'war', 'war', `O castelo ${ofKingdom(D.name)} resiste com ${Math.round((castle.hp / maxHp('castle', castle.level)) * 100)}% de suas forças. O cerco continua.`, t.id); return;
  }
  if (t.capitalOf && D && t.capitalOf === D.id) {
    r.result.kingdomFallen = D.id;
    if (lead.onConquest === 'vassalize' && !A.overlordId) { castle!.hp = Math.round(maxHp('castle', castle!.level) * 0.35); becomeVassal(s, D, A, 25); A.prestige += 40; for (const a of attackers) { a.mode = 'hold'; a.path = []; } note('consequences', 'all', 'vassal', 'war', `${D.name} se ajoelha e se torna vassalo ${ofKingdom(A.name)}.`, t.id); return; }
    capture(ctx, t, A, attackers); castle!.hp = Math.round(maxHp('castle', castle!.level) * 0.25); t.capitalOf = null; r.result.territoryCaptured = true; A.prestige += 60; eliminate(ctx, D, A); return;
  }
  capture(ctx, t, A, attackers); r.result.territoryCaptured = true; if (D) note('consequences', [D.id], 'territory', 'bad', `${t.name} caiu nas mãos ${ofKingdom(A.name)}.`, t.id); note('consequences', A.id, 'territory', 'good', `${t.name} agora pertence ao seu reino.`, t.id);
}
function plunder(s: GameState, A: KingdomState, D: KingdomState | null, t: TerritoryState, carry: number) {
  const loot = { gold: 0, wood: 0, stone: 0, iron: 0, food: 0, arcane: 0, influence: 0 }; if (!D) { loot.gold = Math.min(carry, Math.round(20 + t.population * 0.12)); loot.food = Math.min(carry, Math.round(t.population * 0.1)); A.resources.gold += loot.gold; A.resources.food += loot.food; return loot; }
  const guard = clamp(1 - (territoryEffects(t).lootProtect ?? 0), 0.3, 1), share = (t.capitalOf === D.id ? 0.3 : 0.08) * guard; let room = carry * 2;
  for (const r of RESOURCES) if (r !== 'influence') { const v = Math.floor(Math.min(D.resources[r] * share, room)); if (v > 0) { loot[r] = v; room -= v; D.resources[r] -= v; A.resources[r] += v; } } return loot;
}
export function capture(ctx: WarContext, t: TerritoryState, A: KingdomState, armies: ArmyState[]) {
  const { s } = ctx; t.ownerId = A.id; t.garrison = {}; t.wounded = {}; t.training = []; t.unrest = clamp(t.unrest + 35, 0, 90); t.recentlyConquered = 4; for (const b of t.buildings) { delete b.roundsLeft; delete b.targetLevel; } t.buildings = t.buildings.filter((b) => b.level > 0);
  t.defense = { outer: 40, walls: 35, keep: 0, reserve: 25, strategy: 'hold' }; A.prestige += 5 + t.strategicValue; for (const a of armies) if (a.territoryId === t.id) { a.mode = 'hold'; a.path = []; a.siegeRounds = 0; }
  // refugiados fogem para o vizinho do mesmo dono antigo ou para o reino mais feliz por perto
  const refuge = t.neighbors.map((n) => s.territories[n]).filter((n) => n.ownerId && n.ownerId !== A.id)[0]; if (refuge && t.population > 150) { const n = Math.round(t.population * 0.12); t.population -= n; refuge.population += n; ctx.note('consequences', refuge.ownerId!, 'population', 'info', `${n} refugiados de ${t.name} buscam abrigo em ${refuge.name}.`, refuge.id); }
}
export function eliminate(ctx: WarContext, D: KingdomState, by: KingdomState | null) {
  const { s, note } = ctx; D.alive = false; D.eliminatedRound = s.round; for (const t of ownedBy(s, D.id)) { t.ownerId = null; t.unrest = 20; t.training = []; addUnits(t.garrison, { militia: Math.round(t.population * 0.05) }); t.defense = { outer: 70, walls: 0, keep: 0, reserve: 30, strategy: 'hold' }; }
  s.armies = s.armies.filter((a) => a.ownerId !== D.id); s.generals = s.generals.filter((g) => g.ownerId !== D.id || g.status === 'dead'); s.wars = s.wars.filter((w) => w.a !== D.id && w.b !== D.id); s.treaties = s.treaties.filter((t) => t.a !== D.id && t.b !== D.id && t.terms.againstKingdomId !== D.id); s.proposals = s.proposals.filter((p) => p.from !== D.id && p.to !== D.id); s.prisoners = s.prisoners.filter((p) => p.ownerId !== D.id && p.heldBy !== D.id);
  for (const v of s.kingdoms) if (v.overlordId === D.id) { v.overlordId = null; v.tributePercent = 0; } s.orders[D.id] = []; note('consequences', 'all', 'skull', 'war', by ? `O reino ${ofKingdom(D.name)} caiu diante ${ofKingdom(by.name)}!` : `O reino ${ofKingdom(D.name)} desmoronou.`);
}

/** Depois da marcha: cercos, batalhas de campo e ocupacoes, territorio a territorio. */
export function resolveTerritories(ctx: WarContext) {
  const { s, note } = ctx;
  for (const t of s.territories) for (let guard = 0; guard < 8; guard++) {
    const here = s.armies.filter((a) => a.territoryId === t.id && countUnits(a.units)), owner = t.ownerId;
    const attackers = here.filter((a) => a.mode === 'attack' && !a.path.length && a.ownerId !== owner && !(owner && kingdomOf(s, owner)?.overlordId === a.ownerId)).sort((a, b) => power(b.units) - power(a.units));
    if (attackers.length) {
      const lead = attackers[0], A = kingdomOf(s, lead.ownerId)!, team = attackers.filter((a) => a.ownerId === lead.ownerId || (friendly(s, a.ownerId, lead.ownerId) && a.ownerId !== owner));
      if (owner) { const D = kingdomOf(s, owner)!, w = goToWar(s, A, D, false); if (w.betrayal) note('consequences', 'all', 'betrayal', 'war', `TRAIÇÃO! ${A.name} atacou ${D.name}, rompendo a palavra dada.`, t.id); for (const j of w.joined) note('consequences', 'all', 'war', 'war', `${j.name} entra na guerra em defesa ${ofKingdom(D.name)}.`); for (const a of team) if (a.ownerId !== lead.ownerId) goToWar(s, kingdomOf(s, a.ownerId)!, D, true); }
      const defenders = here.filter((a) => !team.includes(a) && (owner ? friendly(s, a.ownerId, owner) : false));
      if (!owner && !countUnits(t.garrison)) { capture(ctx, t, A, team); t.unrest = 10; note('consequences', A.id, 'territory', 'good', `${t.name} foi ocupado sem resistência.`, t.id); continue; }
      if (owner && !countUnits(t.garrison) && !defenders.length && !buildingLevel(t, 'castle')) { const D = kingdomOf(s, owner)!; capture(ctx, t, A, team); note('consequences', [A.id, D.id], 'territory', 'war', `${t.name} foi tomado sem resistência por ${A.name}.`, t.id); continue; }
      fight(ctx, { territory: t, attackers: team, defenders, garrison: true, kind: 'siege' }); if (team.some((a) => a.siegeRounds > 0 && a.territoryId === t.id)) break; continue;
    }
    const pair = here.flatMap((a) => here.filter((b) => a.id < b.id && s.wars.some((w) => (w.a === a.ownerId && w.b === b.ownerId) || (w.b === a.ownerId && w.a === b.ownerId))).map((b) => [a, b] as const))[0]; if (!pair) break;
    const [x, y] = pair[0].mode === 'ambush' ? [pair[1], pair[0]] : pair[1].mode === 'ambush' ? [pair[0], pair[1]] : pair[0].path.length || pair[0].ownerId !== owner ? [pair[0], pair[1]] : [pair[1], pair[0]];
    const side = (z: ArmyState, o: ArmyState) => here.filter((a) => a === z || (a !== o && friendly(s, a.ownerId, z.ownerId) && !friendly(s, a.ownerId, o.ownerId))), as = side(x, y), ds = side(y, x).filter((a) => !as.includes(a)); fight(ctx, { territory: t, attackers: as, defenders: ds, garrison: false, kind: y.mode === 'ambush' ? 'ambush' : 'field' });
  }
}
