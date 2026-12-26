import { BUILDING, RESOURCES, TECHS, TECH, UNIT, type BuildingId, type GameState, type KingdomState, type Order, type ProposalState, type TreatyTerms, type UnitCounts, type UnitId } from '@throne/shared';
import { computeIncome, moraleFactors, populationCap, totalTroops } from './economy';
import { applyDiplomacy } from './diplomacy';
import { armiesOf, bestLevel, buildingLevel, kingdomOf, ownedBy } from './effects';
import { hops } from './mapgen';
import { available, buildOption, dungeonBlock, exchangeRate, freeGarrison, generalOption, maxAdventurers, metKingdom, missionOption, recruitOption, setConfirmed, submitOrder, techOption } from './orders';
import { previewMarch } from './preview';
import { perceived } from './projection';
import { allies, atWar, friendly, relation, treatiesBetween } from './relations';
import { mix, Rng } from './rng';
import { countUnits, power, unitEntries } from './util';
import { militaryPower } from './victory';
import { visibleTo } from './vision';

/** IA de reino. Usa as MESMAS validacoes e a mesma nevoa dos jogadores; sem bonus de recursos. */
export function planBot(s: GameState, kid: string): void {
  const k = kingdomOf(s, kid); if (!k?.alive || s.phase !== 'planning') return; const rng = new Rng(mix(mix(s.seed, s.round * 31), kid.split('').reduce((h, c) => mix(h, c.charCodeAt(0)), 5))), level = { easy: 0, normal: 1, hard: 2 }[k.botDifficulty]; let n = 0;
  const give = (order: Order) => submitOrder(s, kid, order, `bot-${s.round}-${n++}`).ok, lands = ownedBy(s, kid), capital = s.territories[k.capitalId], inc = computeIncome(s, k).net, sight = visibleTo(s, kid), home = capital.ownerId === kid ? capital : lands[0]; if (!home) { setConfirmed(s, kid, true); return; }
  const threats = lands.map((t) => ({ t, danger: t.neighbors.concat(t.id).reduce((m, x) => m + s.armies.filter((a) => a.territoryId === x && sight.has(x) && atWar(s, a.ownerId, kid)).reduce((p, a) => p + power(a.units), 0), 0) })), wars = s.kingdoms.filter((o) => atWar(s, kid, o.id));
  // impostos: o maximo que ainda mantem o povo estavel
  const target = moraleFactors(s, k).reduce((m, f) => m + f.amount, 0), rate = k.taxRate + (k.morale < 45 || target < 48 ? -5 : target > 66 && k.morale > 55 ? 4 : 0); if (rate !== k.taxRate) give({ type: 'tax', rate: Math.max(5, Math.min(36, rate)) });
  // trocas quando algo sobra e algo falta
  if (bestLevel(s, kid, 'market')) { const have = available(s, k), rich = RESOURCES.filter((r) => r !== 'influence' && r !== 'arcane').sort((a, b) => have[b] - have[a])[0], poor = (['iron', 'stone', 'gold', 'food', 'wood'] as const).filter((r) => r !== rich).sort((a, b) => have[a] - have[b])[0]; if (have[rich] > 450 && have[poor] < 130 && exchangeRate(s, k, rich, poor)) give({ type: 'exchange', give: rich, get: poor, amount: Math.round(have[rich] * 0.3) }); }
  // pesquisa
  if (!k.researching) { const wish = TECHS.filter((t) => techOption(s, k, t).available).sort((a, b) => TECH[a].tier - TECH[b].tier || rng.next() - 0.5)[0]; if (wish) give({ type: 'research', tech: wish }); }
  // exercito antes de luxo se houver perigo; senao, obras primeiro
  const danger = threats.some((x) => x.danger > power(x.t.garrison) * 0.7), wantTroops = 110 + s.round * (13 + level * 7) + wars.length * 60, short = totalTroops(s, kid) < wantTroops, recruit = () => muster(danger ? 0.9 : saving() ? 0.22 : short ? 0.6 : 0.35), saving = () => s.round > 3 && buildingLevel(home, 'castle') < Math.min(4, 2 + Math.floor(s.round / 8)) && !home.buildings.some((b) => b.type === 'castle' && b.roundsLeft) && !(s.orders[kid] ?? []).some((o) => o.order.type === 'build' && o.order.building === 'castle');
  if (danger) recruit(); develop(); recruit(); campaign(); concentrate(); defend();
  // expedicoes, generais e espioes com o que sobrar
  if (available(s, k).gold > 260 && generalOption(s, k).available && s.generals.filter((g) => g.ownerId === kid && g.status === 'ready').length < 1 + Math.floor(lands.length / 5)) give({ type: 'hire_general' });
  if (level > 0 && available(s, k).gold > 300) for (const d of s.dungeons) { const men = Math.min(maxAdventurers(s, k), 12 + d.difficulty * 11); if (!dungeonBlock(s, k, d.id) && men >= 10 + d.difficulty * 9 && available(s, k).gold > men * 9) { give({ type: 'explore', dungeonId: d.id, adventurers: men, caution: 'normal' }); break; } }
  if (level > 0 && rng.chance(0.3)) { const foe = wars[0] ?? s.kingdoms.find((o) => o.id !== kid && o.alive && metKingdom(s, k, o.id) && !friendly(s, o.id, kid)); if (foe && metKingdom(s, k, foe.id)) { const m = rng.pick(wars.length ? (['sabotage', 'scout_armies', 'steal'] as const) : (['scout_armies', 'scout_resources'] as const)); if (missionOption(s, k, m).available && available(s, k).influence > 25) give({ type: 'spy', targetKingdomId: foe.id, mission: m }); } }
  setConfirmed(s, kid, true);

  function develop() {
    const need = (r: 'food' | 'wood' | 'stone' | 'iron' | 'gold') => inc[r] + available(s, k!)[r] / 10, plan: [BuildingId, number, number][] = [ // tipo, nivel desejado, prioridade
      ['farm', 2 + Math.floor(s.round / 8), inc.food < 25 ? 100 : 40], ['sawmill', 2 + Math.floor(s.round / 9), need('wood') < 60 ? 70 : 34], ['quarry', 2 + Math.floor(s.round / 9), need('stone') < 45 ? 72 : 36], ['mine', 2 + Math.floor(s.round / 9), need('iron') < 25 ? 66 : 35], ['market', 2, 60], ['housing', 3, 46], ['town_hall', 3, lands.length > 5 ? 74 : 64], ['castle', 2 + Math.floor(s.round / 7), 95], ['archery_range', 2, 63], ['workshop', s.round > 18 ? 3 : 2, wars.length ? 68 : 44], ['stable', 2, 38], ['walls', 1 + Math.floor(s.round / 6), wars.length ? 70 : 42], ['tavern', 2, 45], ['church', 2, k!.morale < 55 ? 76 : 37], ['library', 2, 48], ['archer_tower', 2, wars.length ? 60 : 30], ['barracks', 2, 40], ['smithy', 2, 41], ['warehouse', 2, 32], ['arsenal', 2, 39], ['plaza', 2, 33], ['hospital', 1, 31], ['arcane_tower', 2, 36], ['royal_monument', 3, s.round > 8 ? 52 : 20], ['council_house', 1, 30], ['gatehouse', 1, 28], ['military_academy', 1, 34], ['mill', 2, 38], ['headquarters', 1, 22], ['training_ground', 1, 26], ['bastion', 1, 21], ['wonder', 1, 58]];
    for (const t of [home, ...lands.filter((x) => x !== home).sort((a, b) => b.population - a.population)]) for (const [type] of plan.map(([b, lvl, p]) => { const cur = t.buildings.find((x) => x.type === b)?.level ?? 0, d = BUILDING[b].effects, dep = Object.keys(d).filter((e) => e.startsWith('prod.')).reduce((m, e) => Math.max(m, t.deposits[e.slice(5) as 'food'] ?? 1), 0) || 1; return [b, cur >= lvl ? -1 : p * (t === home ? 1 : BUILDING[b].category === 'economy' || b === 'housing' || (b === 'walls' && t.strategicValue >= 4) || b === 'watchtower' ? 0.9 : s.round > 14 && populationCap(s, t) >= 320 && (b === 'barracks' || (b === 'archery_range' && buildingLevel(t, 'barracks'))) ? 1.2 : 0) * dep - cur * 8 + rng.range(0, 10 - level * 3)] as [BuildingId, number]; }).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 14)) { const o = buildOption(s, k!, t, type); if (o.available && !(saving() && type !== 'castle' && !(type === 'walls' && wars.length) && (o.cost.gold ?? 0) + (o.cost.stone ?? 0) > 130) && (!short || (o.cost.gold ?? 0) < available(s, k!).gold * 0.6 || type === 'castle')) give({ type: 'build', territoryId: t.id, building: type }); }
  }
  function muster(share: number) {
    if (inc.gold < 5 && available(s, k!).gold < 350 && !danger) return; if (inc.food < -20 && !danger) return;
    const budget = available(s, k!).gold * share, riders = wars.some((w) => armiesOf(s, w.id).some((a) => a.units.heavy_cavalry || a.units.light_cavalry));
    const common: [UnitId, number][] = [['infantry', 0.3], ['spearman', riders ? 0.26 : 0.14], ['archer', 0.24], ['crossbowman', 0.14], ['light_cavalry', 0.06], ['heavy_cavalry', 0.18], ['knight', 0.1]];
    const elite: [UnitId, number][] = [['knight', 0.3], ['heavy_cavalry', 0.25], ['crossbowman', 0.25], ['infantry', 0.1], ['archer', 0.1]];
    const engines = (u: UnitCounts) => (u.ram ?? 0) + (u.catapult ?? 0) + (u.trebuchet ?? 0), wanted = Math.min(18, 3 + level * 2 + Math.floor(s.round / 10) * 2);
    let siege = lands.reduce((m, t) => m + engines(t.garrison) + t.training.reduce((n, x) => n + engines({ [x.unit]: x.count }), 0), 0) + armiesOf(s, kid).reduce((m, a) => m + engines(a.units), 0);
    for (const t of [home, ...lands.filter((x) => x !== home && buildingLevel(x, 'barracks'))]) {
      if (s.round > 5 && siege < wanted) for (const u of ['trebuchet', 'catapult', 'ram'] as UnitId[]) { const o = recruitOption(s, k!, t, u), count = Math.min(o.max, 3, wanted - siege); if (o.available && count > 0 && give({ type: 'recruit', territoryId: t.id, unit: u, count })) { siege += count; break; } }
      // so o excedente vai para a guerra: cidade esvaziada para de crescer e nunca mais enche um exercito
      const spare = Math.floor(t.population - populationCap(s, t) * (threats.find((x) => x.t === t)!.danger > 0 ? 0.15 : 0.42)); if (spare < 8) continue;
      let left = spare; const train = (u: UnitId, men: number, gold: number) => { const o = recruitOption(s, k!, t, u), count = Math.floor(Math.min(o.max, men, left, gold / Math.max(1, UNIT[u].cost.gold ?? 1))); if (o.available && count >= 4 && give({ type: 'recruit', territoryId: t.id, unit: u, count })) left -= count; };
      for (const [u, w] of budget / spare > 13 ? elite : common) train(u, spare * w * 1.3, budget * w);
      if (left > spare * 0.3 && budget / spare > 6) { train('infantry', left * 0.6, budget * 0.3); train('archer', left, budget * 0.2); }
    }
  }
  function campaign() {
    const all = militaryPower(s, kid), limit = [0.66, 0.6, 0.55][level] - Math.min(0.15, Math.max(0, s.round - 50) / 400), last = finalRival(s, k!);
    const wantedWar = last && !atWar(s, kid, last.id) ? last : !wars.length && s.round >= (s.config.preset === 'quick' ? 6 : 9) - level && rng.chance([0.12, 0.3, 0.45][level]) ? s.kingdoms.filter((o) => o.id !== kid && o.alive && metKingdom(s, k!, o.id) && !friendly(s, o.id, kid) && (s.round < 15 || borders(s, kid, o.id)) && (!treatiesBetween(s, kid, o.id).length || (level === 2 && rng.chance(0.1))) && all > militaryPower(s, o.id) * (s.round > 14 ? 0.9 : 1.1)).sort((a, b) => militaryPower(s, a.id) * reach(a.id) - militaryPower(s, b.id) * reach(b.id))[0] : undefined;
    function reach(o: string) { const d = hops(s.territories, home.id); return Math.max(1, Math.min(...ownedBy(s, o).map((t) => d[t.id]), 9)); }
    const full = lands.length > 16 + level * 8; // terra vazia demais custa caro; guerra nao tem teto
    const isTarget = (id: number) => { const t = s.territories[id]; if (t.ownerId === kid || !k!.explored.includes(id)) return false; const o = sight.has(id) ? t.ownerId : k!.memory[id]?.ownerId ?? null; return !o ? !full : atWar(s, kid, o) || o === wantedWar?.id; };
    const score = (id: number, from: number) => { const t = s.territories[id], foe = power(perceived(s, kid, t, sight.has(id)).units) * (1 + buildingLevel(t, 'walls') * 0.6); return (t.strategicValue * 14 + t.population * 0.05 + (t.capitalOf ? 70 + s.round * 7 : 0) + (t.ownerId ? 25 : 0) + (kingdomOf(s, k!.overlordId) ? 0 : 5)) / (1 + foe / 110) - hops(s.territories, from)[id] * (t.capitalOf ? 5 : 9); };
    const claimed = new Set<number>(armiesOf(s, kid).filter((a) => a.path.length).map((a) => a.path[a.path.length - 1]));
    const attack = (from: number, units: UnitCounts, armyId?: string): boolean => {
      const options = s.territories.map((t) => t.id).filter((id) => isTarget(id) && !claimed.has(id)).map((id) => ({ id, v: score(id, from) })).sort((a, b) => b.v - a.v).filter((x, i) => i < 4 || (s.territories[x.id].capitalOf && atWar(s, kid, s.territories[x.id].ownerId ?? ''))), general = s.generals.find((g) => g.ownerId === kid && g.status === 'ready' && !s.armies.some((a) => a.generalId === g.id) && !(s.orders[kid] ?? []).some((o) => o.order.type === 'march' && o.order.generalId === g.id));
      for (const { id } of options) { const t = s.territories[id], walls = buildingLevel(t, 'walls'), o: Order = { type: 'march', toTerritoryId: id, mode: 'attack', strategy: t.biome === 'plains' && (units.light_cavalry ?? 0) + (units.heavy_cavalry ?? 0) > countUnits(units) * 0.25 ? 'flanking' : walls >= 2 && (units.catapult ?? 0) + (units.trebuchet ?? 0) >= 2 ? 'prolonged_siege' : 'balanced', onConquest: rng.chance(0.4) ? 'vassalize' : 'annex', provisions: 0, ...(armyId ? { armyId } : { fromTerritoryId: from, units }), ...(general && !(armyId && s.armies.find((a) => a.id === armyId)?.generalId) ? { generalId: general.id } : {}) }, p = previewMarch(s, kid, o); if (p.ok && p.estimate && p.estimate.chance >= (t.capitalOf ? 0.52 : limit) && p.rounds <= (t.capitalOf ? 7 : 5) && give(o)) { claimed.add(id); return true; } }
      return false;
    };
    function strike(from: number, units: UnitCounts, prize: number[]): boolean {
      const general = s.generals.find((g) => g.ownerId === kid && g.status === 'ready' && !s.armies.some((a) => a.generalId === g.id) && !(s.orders[kid] ?? []).some((o) => o.order.type === 'march' && o.order.generalId === g.id));
      for (const id of prize) if (mightFor(id) <= power(units)) for (const strategy of ['balanced', 'assault', 'prolonged_siege'] as const) { const o: Order = { type: 'march', fromTerritoryId: from, units, toTerritoryId: id, mode: 'attack', strategy, onConquest: rng.chance(0.5) ? 'vassalize' : 'annex', provisions: Math.min(150, Math.floor(available(s, k!).food * 0.15)), ...(general ? { generalId: general.id } : {}) }, p = previewMarch(s, kid, o); if (p.ok && p.estimate && p.estimate.chance >= 0.5 && p.rounds <= 8 && give(o)) { claimed.add(id); return true; } }
      return false;
    }
    /** forca minima para um golpe contra a capital: informacao velha engana, entao desconfia do que lembra */
    function mightFor(id: number): number { const t = s.territories[id], seen = power(perceived(s, kid, t, sight.has(id)).units); return sight.has(id) ? seen * 1.1 : Math.max(seen * 1.4, militaryPower(s, t.ownerId!) * 0.55); }
    for (const a of armiesOf(s, kid)) {
      if (a.path.length) continue; const here = s.territories[a.territoryId]; if (a.mode === 'attack' && here.ownerId !== kid) { if (a.morale > 35 && countUnits(a.units) > 60) continue; }
      if (countUnits(a.units) >= 45 && a.morale > 40 && a.supplied && attack(a.territoryId, a.units, a.id)) continue; const back = lands.map((t) => ({ t, d: hops(s.territories, a.territoryId)[t.id], weak: power(t.garrison) })).sort((x, y) => x.d * 40 + x.weak * 0.2 - (y.d * 40 + y.weak * 0.2))[0]; if (back) { if (back.t.id === a.territoryId || !give({ type: 'march', armyId: a.id, toTerritoryId: back.t.id, mode: 'reinforce', strategy: 'balanced', onConquest: 'annex', provisions: 0 })) give({ type: 'march', armyId: a.id, toTerritoryId: a.territoryId, mode: 'reinforce', strategy: 'balanced', onConquest: 'annex', provisions: 0 }); }
    }
    for (const t of [...lands].sort((a, b) => power(b.garrison) - power(a.garrison)).slice(0, 3)) {
      const free = freeGarrison(s, t), risk = threats.find((x) => x.t === t)!.danger, keep = t === home ? (wars.length ? 0.2 : 0.28) + (risk > 0 ? 0.3 : 0) : 0.25 + (risk > 0 ? 0.3 : 0), units: UnitCounts = {}; for (const [u, c] of unitEntries(free)) { const send = u === 'militia' ? Math.floor(c * (wars.length ? 0.6 : 0.3)) : UNIT[u].category === 'siege' ? c : Math.floor(c * (1 - keep)); if (send) units[u] = send; }
      // em guerra, a capital junta forcas para um unico golpe contra a capital inimiga em vez de se desgastar em escaramucas
      const prize = t === home && risk === 0 ? wars.map((o) => o.capitalId).filter((c) => k!.explored.includes(c) && atWar(s, kid, s.territories[c].ownerId ?? '') && !claimed.has(c)) : [];
      if (prize.length && countUnits(units) >= 60 && strike(t.id, units, prize)) continue;
      const engines = (units.ram ?? 0) + (units.catapult ?? 0) + (units.trebuchet ?? 0) + (units.siege_tower ?? 0); if (prize.length && (engines > 0 || buildingLevel(home, 'workshop')) && countUnits(units) < 520) continue;
      if (countUnits(units) >= 40) attack(t.id, units);
    }
  }
  /** provincias tranquilas mandam o excedente para a capital, onde o exercito principal se forma */
  function concentrate() { for (const t of lands) if (t !== home && threats.find((x) => x.t === t)!.danger === 0) { const free = freeGarrison(s, t), units: UnitCounts = {}; for (const [u, c] of unitEntries(free)) { const send = UNIT[u].category === 'siege' ? c : Math.floor(c * 0.6); if (send && u !== 'militia') units[u] = send; } if (countUnits(units) >= 25) give({ type: 'march', fromTerritoryId: t.id, units, toTerritoryId: home.id, mode: 'reinforce', strategy: 'balanced', onConquest: 'annex', provisions: 0 }); } }
  function defend() { for (const { t, danger: d } of threats) { const castle = buildingLevel(t, 'castle') > 0, walls = buildingLevel(t, 'walls') > 0, plan = d > 0 ? { outer: walls ? 10 : 70, walls: walls ? 55 : 0, keep: castle ? 20 : 0, reserve: 0 } : { outer: 25, walls: walls ? 40 : 0, keep: castle ? 15 : 0, reserve: 0 }; plan.reserve = 100 - plan.outer - plan.walls - plan.keep; if (t.defense.outer !== plan.outer || t.defense.walls !== plan.walls) give({ type: 'defense', territoryId: t.id, ...plan, strategy: d > power(t.garrison) * 1.6 && castle ? 'last_stand' : 'hold' }); } }
}

/** Bots respondem a propostas e, as vezes, tomam a iniciativa. Devolve recados de chat privado. */
export function respondBotDiplomacy(s: GameState): { to: string; from: string; text: string }[] {
  const out: { to: string; from: string; text: string }[] = []; if (s.phase !== 'planning' && s.phase !== 'diplomacy') return out;
  for (const k of s.kingdoms.filter((x) => x.isBot && x.alive)) {
    for (const p of s.proposals.filter((x) => x.to === k.id)) { const v = weigh(s, k, p), yes = v > 0, r = applyDiplomacy(s, k.id, { type: 'respond', proposalId: p.id, accept: yes }); out.push({ to: p.from, from: k.id, text: yes && r.ok ? pick(s, k, ['Que nossos estandartes tremulem lado a lado.', 'Aceito. Não me faça lamentar.', 'Seja. Meus escribas selarão o acordo.']) : v > -15 ? pick(s, k, ['Os termos não me convencem. Melhore a oferta.', 'Quase. Traga algo mais valioso à mesa.']) : pick(s, k, ['Prefiro confiar em lobos.', 'Sua reputação o precede. Não.', 'Meu reino não precisa disso.']) }); }
    const rng = new Rng(mix(mix(s.seed, s.round * 77 + s.rngCounter), k.id.length + k.capitalId * 13)); if (s.phase !== 'planning' || !rng.chance(0.22) || s.proposals.some((p) => p.from === k.id)) continue;
    const rival = finalRival(s, k); if (rival) { const pact = treatiesBetween(s, k.id, rival.id)[0]; if (pact && applyDiplomacy(s, k.id, { type: 'break_treaty', treatyId: pact.id }).ok) out.push({ to: rival.id, from: k.id, text: 'Restamos nós dois, e há um só trono. Nosso acordo termina aqui.' }); continue; }
    const others = s.kingdoms.filter((o) => o.id !== k.id && o.alive && metKingdom(s, k, o.id)), mine = militaryPower(s, k.id), base: TreatyTerms = { duration: 0, give: {}, receive: {}, sharedVision: true, proposerIsVassal: false, tributePercent: 20 };
    const enemy = others.find((o) => atWar(s, k.id, o.id) && (militaryPower(s, o.id) > mine * 1.25 || (s.round > 15 && !borders(s, k.id, o.id)))), friend = others.filter((o) => relation(s, k.id, o.id) === 'neutral' && o.reputation >= 45).sort((a, b) => militaryPower(s, b.id) - militaryPower(s, a.id))[0], close = others.find((o) => ['non_aggression', 'peace'].includes(relation(s, k.id, o.id)) && o.reputation >= 60);
    const say = (to: KingdomState, treaty: ProposalState['treaty'], terms: TreatyTerms, message: string) => { if (applyDiplomacy(s, k.id, { type: 'propose', to: to.id, treaty, terms, message }).ok) out.push({ to: to.id, from: k.id, text: message }); };
    if (enemy) say(enemy, 'peace', { ...base, duration: 5, give: { gold: Math.min(120, Math.floor(k.resources.gold * 0.25)) } }, 'Já houve sangue demais. Proponho a paz.'); else if (friend) say(friend, 'non_aggression', { ...base, duration: 6 }, 'Nossas fronteiras podem dormir em paz. O que me diz?'); else if (close && !allies(s, k.id).length) say(close, 'alliance', base, 'Juntos, ninguém nos deterá. Aceite uma aliança.');
  }
  return out;
}
/** So restam dois reinos independentes numa disputa que comecou com mais: agora e um trono so, sem pactos. */
const finalRival = (s: GameState, k: KingdomState) => { const free = s.kingdoms.filter((o) => o.alive && !o.overlordId); return s.kingdoms.length > 2 && s.config.rounds === 0 && free.length === 2 && free.includes(k) ? free.find((o) => o !== k)! : undefined; };
const borders = (s: GameState, a: string, b: string) => ownedBy(s, a).some((t) => t.neighbors.some((n) => s.territories[n].ownerId === b));
const pick = (s: GameState, k: KingdomState, l: string[]) => new Rng(mix(s.seed + s.round, k.capitalId + l.length)).pick(l);
/** > 0 aceita. Considera troca de recursos, forca relativa, reputacao e guerras em curso. */
function weigh(s: GameState, k: KingdomState, p: ProposalState): number {
  const o = kingdomOf(s, p.from)!, worth = (c: Partial<Record<string, number>>) => RESOURCES.reduce((n, r) => n + (c[r] ?? 0) * { gold: 1, wood: 0.9, stone: 1.1, iron: 1.9, food: 0.8, arcane: 6, influence: 7 }[r], 0), deal = (worth(p.terms.give) - worth(p.terms.receive) * 1.1) / 12, ratio = militaryPower(s, o.id) / Math.max(1, militaryPower(s, k.id)), trust = (o.reputation - 48) * 0.7, atWarCount = s.kingdoms.filter((x) => atWar(s, k.id, x.id)).length;
  if (finalRival(s, k)?.id === o.id && p.treaty !== 'vassalage') return -40; // com um so rival, apenas a submissao interessa
  switch (p.treaty) {
    case 'peace': return deal + (ratio - 0.9) * 40 + atWarCount * 6 + 4 + (s.round < 15 ? 0 : !borders(s, k.id, o.id) ? 20 : ratio < 0.65 ? -30 : 0); case 'non_aggression': return deal + trust + 8 + (ratio - 1) * 12; case 'alliance': return deal + trust - 4 + atWarCount * 14 + (ratio - 0.8) * 14 - allies(s, k.id).length * 18; case 'trade': return deal + trust * 0.3 + 1;
    case 'military_support': return deal + trust - 12 + (atWar(s, k.id, p.terms.againstKingdomId!) ? 40 : 0) - (friendly(s, k.id, p.terms.againstKingdomId!) ? 100 : 0); case 'territory_cession': return deal + 25; case 'vassalage': return p.terms.proposerIsVassal ? 30 : deal - 60 + (ratio - 1.5) * 35 + (atWar(s, k.id, o.id) ? 15 : 0); case 'prisoner_ransom': return deal + 2;
  }
}
