import type { BattleRecord, BattleSummary, GameState, KingdomState, KingdomView, RoundReport } from '@throne/shared';
import type { EnginePort, FullReport } from '../src/core/engine';

/**
 * Motor minimo com o mesmo contrato, para testar o servidor em cenarios que o real nao produz sob demanda:
 * cada reino tem um territorio (id = posicao), ha uma batalha por rodada entre os dois primeiros e a partida acaba em config.rounds.
 */
type Report = { round: number; battle: BattleSummary | null; between: string[] };
const bad = (code: 'FORBIDDEN' | 'INVALID_ORDER' | 'WRONG_PHASE' | 'REPLAY' | 'NOT_FOUND', error: string) => ({ ok: false as const, code, error });

export const fakeEngine: EnginePort = {
  createGame: (config, players, seed) => ({
    version: 1, seed, rngCounter: 0, idCounter: 0, config, round: 1, phase: 'planning', weather: 'clear',
    map: { width: 4, height: 1, biome: [1, 1, 2, 2], territory: [0, 0, 1, 1], rivers: [], links: [] },
    territories: players.map((p, id) => ({ id, name: `T${id}`, ownerId: p.id, population: 100, neighbors: [] })),
    kingdoms: players.map((p) => ({ id: p.id, name: p.kingdomName, rulerName: p.name, color: p.color, emblem: p.emblem, isBot: p.isBot, abandoned: false, alive: true, resources: { gold: 100 }, morale: 60, prestige: 0, history: [], techs: [] })),
    armies: [], generals: [], dungeons: [], treaties: [], proposals: [], wars: [], prisoners: [], orders: Object.fromEntries(players.map((p) => [p.id, []])), usedOrderKeys: [], confirmed: [], activeEvents: [], winner: null,
  }) as unknown as GameState,
  submitOrder(s, kid, order, key) {
    if (s.phase !== 'planning') return bad('WRONG_PHASE', 'Fase errada.');
    const old = s.orders[kid].find((o) => o.key === key);
    if (old) return { ok: true, orderId: old.id, duplicate: true };
    if ('territoryId' in order && s.territories.find((t) => t.id === order.territoryId)?.ownerId !== kid) return bad('FORBIDDEN', 'Território de outro reino.');
    const id = `o${++s.idCounter}`;
    s.orders[kid].push({ id, key, order, cost: {}, summary: order.type });
    s.usedOrderKeys.push(`${kid}:${key}`);
    return { ok: true, orderId: id };
  },
  cancelOrder(s, kid, id) {
    if (!s.orders[kid].some((o) => o.id === id)) return bad('NOT_FOUND', 'Ordem não encontrada.');
    s.orders[kid] = s.orders[kid].filter((o) => o.id !== id);
    return { ok: true, orderId: id };
  },
  setConfirmed(s, kid, yes) { s.confirmed = s.confirmed.filter((x) => x !== kid); if (yes) s.confirmed.push(kid); },
  applyDiplomacy(s, kid, a) {
    if (a.type === 'propose') { s.proposals.push({ id: `p${++s.idCounter}`, from: kid, to: a.to, treaty: a.treaty, terms: a.terms, message: a.message, round: s.round }); return { ok: true, notify: [{ to: a.to, text: 'Nova proposta.' }] }; }
    if (a.type !== 'respond') return bad('INVALID_ORDER', 'Não suportado.');
    const p = s.proposals.find((x) => x.id === a.proposalId && x.to === kid);
    if (!p) return bad('NOT_FOUND', 'Proposta não encontrada.');
    s.proposals = s.proposals.filter((x) => x !== p);
    if (a.accept) s.treaties.push({ id: `t${++s.idCounter}`, type: p.treaty, a: p.from, b: kid, terms: p.terms, startedRound: s.round, roundsLeft: null });
    return { ok: true, notify: [{ to: p.from, text: a.accept ? 'Aceito.' : 'Recusado.' }] };
  },
  planBot(s, kid) { fakeEngine.submitOrder(s, kid, { type: 'tax', rate: 10 }, `bot-${s.round}`); fakeEngine.setConfirmed(s, kid, true); },
  respondBotDiplomacy: () => [],
  resolveRound(s) {
    // imposto 50 e o gatilho combinado para simular uma falha do motor
    if (Object.values(s.orders).flat().some((o) => o.order.type === 'tax' && o.order.rate === 50)) throw new Error('falha simulada');
    const [a, d] = s.kingdoms, id = `b${++s.idCounter}`;
    const battle = { id, round: s.round, kind: 'field', territoryId: 0, territoryName: 'T0', attacker: a.name, defender: d.name, attackerId: a.id, defenderId: d.id, winner: 'a', losses: { a: 1, d: 2 }, captured: false, involved: true } as BattleSummary;
    const side = (k: KingdomState) => ({ kingdoms: [{ id: k.id, name: k.name, color: k.color }], general: null, strategy: 'balanced', power: 1 });
    const record = { id, round: s.round, kind: 'field', territoryId: 0, sides: { a: side(a), d: side(d) }, frames: [], timeline: [], groups: [], result: { winner: 'a', territoryCaptured: false } } as unknown as BattleRecord;
    const report: Report = { round: s.round, battle, between: [a.id, d.id] };
    for (const k of s.kingdoms) { s.orders[k.id] = []; k.resources.gold += 10; }
    s.usedOrderKeys = []; s.confirmed = [];
    if (s.config.rounds && s.round >= s.config.rounds) { s.phase = 'finished'; s.winner = { winnerIds: [a.id], type: 'score', text: 'Fim.', scores: fakeEngine.computeScores(s) }; } else { s.round++; s.phase = 'planning'; }
    return { report: report as unknown as FullReport, battles: [record] };
  },
  projectView: (s, kid) => ({
    round: s.round, phase: s.phase, config: s.config, me: s.kingdoms.find((k) => k.id === kid), kingdoms: s.kingdoms.map((k) => ({ id: k.id, name: k.name, isBot: k.isBot, alive: k.alive })),
    territories: s.territories, treaties: s.treaties.filter((t) => t.a === kid || t.b === kid), proposals: s.proposals.filter((p) => p.from === kid || p.to === kid),
    orders: s.orders[kid], confirmed: s.confirmed.includes(kid), outcome: s.winner,
  }) as unknown as KingdomView,
  projectMap: (s) => s.map,
  projectReport(_s, report, kid) { const r = report as unknown as Report; return { round: r.round, phases: [], marches: [], battles: r.between.includes(kid) ? [r.battle] : [] } as unknown as RoundReport; },
  canSeeBattle: (_s, report, _id, kid) => (report as unknown as Report).between.includes(kid),
  previewMarch: () => ({ ok: true, path: [], rounds: 1, foodPerRound: 0, foodTotal: 0, speed: 1, terrain: [], risks: [], estimate: null }),
  abandonKingdom(s, kid, bot) { const k = s.kingdoms.find((x) => x.id === kid)!; k.abandoned = true; if (bot) k.isBot = true; },
  restoreKingdom(s, kid) { const k = s.kingdoms.find((x) => x.id === kid)!; if (k.abandoned) { k.abandoned = false; k.isBot = false; } },
  computeScores: (s) => s.kingdoms.map((k) => ({ kingdomId: k.id, name: k.name, color: k.color, alive: k.alive, total: k.resources.gold, territories: 1, prestige: 0, wealth: 0, military: 0, diplomacy: 0 })),
};
