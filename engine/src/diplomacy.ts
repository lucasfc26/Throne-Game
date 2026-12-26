import { RESOURCES, RESOURCE_NAME, type Cost, type DiplomacyAction, type ErrorCode, type GameState, type KingdomState, type ProposalState, type TreatyState } from '@throne/shared';
import { bestLevel, kingdomOf } from './effects';
import { available, metKingdom } from './orders';
import { atWar, endWar, friendly, hasTreaty, startWar, treatiesBetween } from './relations';
import { newId } from './rng';
import { addCost, canAfford, clamp, ofKingdom } from './util';

export type DiplomacyResult = { ok: true; notify: { to: string; text: string }[] } | { ok: false; code: ErrorCode; error: string };
const bad = (error: string, code: ErrorCode = 'INVALID_ORDER'): DiplomacyResult => ({ ok: false, code, error });
const NAMES: Record<string, string> = { peace: 'paz', non_aggression: 'não agressão', alliance: 'aliança', trade: 'comércio', military_support: 'apoio militar', territory_cession: 'cessão territorial', vassalage: 'vassalagem', prisoner_ransom: 'resgate' };
export const treatyName = (t: string) => NAMES[t] ?? t;
const PROPOSAL_COST = 3;
const text = (c: Cost) => RESOURCES.filter((r) => c[r]).map((r) => `${c[r]} ${RESOURCE_NAME[r].toLowerCase()}`).join(', ');

export function applyDiplomacy(s: GameState, kid: string, action: DiplomacyAction): DiplomacyResult {
  if (s.phase !== 'planning' && s.phase !== 'diplomacy') return bad('A diplomacia está suspensa durante a resolução.', 'WRONG_PHASE');
  const k = kingdomOf(s, kid); if (!k || !k.alive) return bad('Seu reino caiu.', 'FORBIDDEN');
  switch (action.type) {
    case 'propose': return propose(s, k, action);
    case 'respond': {
      const p = s.proposals.find((x) => x.id === action.proposalId); if (!p) return bad('A proposta expirou.', 'NOT_FOUND'); if (p.to !== kid) return bad('Esta proposta não é para você.', 'FORBIDDEN');
      if (!action.accept) { s.proposals = s.proposals.filter((x) => x !== p); return { ok: true, notify: [{ to: p.from, text: `${k.name} recusou sua proposta de ${treatyName(p.treaty)}.` }] }; }
      return sign(s, p);
    }
    case 'withdraw': { const p = s.proposals.find((x) => x.id === action.proposalId); if (!p || p.from !== kid) return bad('Proposta não encontrada.', 'NOT_FOUND'); s.proposals = s.proposals.filter((x) => x !== p); return { ok: true, notify: [{ to: p.to, text: `${k.name} retirou a proposta de ${treatyName(p.treaty)}.` }] }; }
    case 'break_treaty': {
      const t = s.treaties.find((x) => x.id === action.treatyId); if (!t || (t.a !== kid && t.b !== kid)) return bad('Tratado não encontrado.', 'NOT_FOUND'); const other = t.a === kid ? t.b : t.a; breakTreaty(s, k, t, 'announced');
      return { ok: true, notify: s.kingdoms.filter((x) => x.id !== kid && x.alive).map((x) => ({ to: x.id, text: x.id === other ? `${k.name} rompeu o acordo de ${treatyName(t.type)} com você!` : `${k.name} rompeu um acordo de ${treatyName(t.type)} com ${kingdomOf(s, other)!.name}.` })) };
    }
    case 'declare_war': {
      const o = kingdomOf(s, action.kingdomId); if (!o || o.id === kid || !o.alive) return bad('Alvo inválido.'); if (!metKingdom(s, k, o.id)) return bad('Você ainda não encontrou esse reino.'); if (atWar(s, kid, o.id)) return bad('Vocês já estão em guerra.'); if (o.overlordId === kid) return bad('Liberte o vassalo antes de atacá-lo.');
      goToWar(s, k, o, true); return { ok: true, notify: s.kingdoms.filter((x) => x.alive && x.id !== kid).map((x) => ({ to: x.id, text: x.id === o.id ? `${k.name} declarou guerra a você!` : `${k.name} declarou guerra a ${o.name}.` })) };
    }
    case 'prisoner': {
      const p = s.prisoners.find((x) => x.id === action.prisonerId); if (!p || p.heldBy !== kid) return bad('Prisioneiro não encontrado.', 'NOT_FOUND'); s.prisoners = s.prisoners.filter((x) => x !== p); const g = s.generals.find((x) => x.id === p.generalId);
      if (action.action === 'release') { if (g) g.status = 'ready'; k.reputation = clamp(k.reputation + 4, 0, 100); return { ok: true, notify: [{ to: p.ownerId, text: `${k.name} libertou ${p.name}.` }] }; }
      if (g) { g.status = 'dead'; g.history.push({ round: s.round, text: `Executado por ordem ${ofKingdom(k.name)}.` }); } k.reputation = clamp(k.reputation - (p.kind === 'general' ? 10 : 3), 0, 100); return { ok: true, notify: [{ to: p.ownerId, text: `${k.name} executou ${p.name}!` }] };
    }
  }
}

function propose(s: GameState, k: KingdomState, a: Extract<DiplomacyAction, { type: 'propose' }>): DiplomacyResult {
  const o = kingdomOf(s, a.to); if (!o || o.id === k.id || !o.alive) return bad('Reino inválido.'); if (!metKingdom(s, k, o.id)) return bad('Você ainda não encontrou esse reino.');
  if (s.proposals.some((p) => p.from === k.id && p.to === o.id && p.treaty === a.treaty)) return bad('Já existe uma proposta igual em aberto.'); if (available(s, k).influence < PROPOSAL_COST) return bad(`Propor um tratado custa ${PROPOSAL_COST} de influência.`, 'INSUFFICIENT_RESOURCES');
  const err = termsError(s, { id: '', from: k.id, to: o.id, treaty: a.treaty, terms: a.terms, message: a.message, round: s.round }); if (err) return bad(err);
  k.resources.influence -= PROPOSAL_COST; s.proposals.push({ id: newId(s, 'p'), from: k.id, to: o.id, treaty: a.treaty, terms: a.terms, message: a.message, round: s.round });
  return { ok: true, notify: [{ to: o.id, text: `${k.name} propõe ${treatyName(a.treaty)}.` }] };
}
function termsError(s: GameState, p: ProposalState): string {
  const from = kingdomOf(s, p.from)!, to = kingdomOf(s, p.to)!, war = atWar(s, p.from, p.to), t = p.terms;
  switch (p.treaty) {
    case 'peace': return war ? '' : 'Vocês não estão em guerra.';
    case 'non_aggression': return war ? 'Façam a paz primeiro.' : hasTreaty(s, p.from, p.to, 'non_aggression') ? 'O pacto já existe.' : t.duration < 1 ? 'Defina a duração do pacto.' : '';
    case 'alliance': return war ? 'Façam a paz primeiro.' : hasTreaty(s, p.from, p.to, 'alliance') ? 'Vocês já são aliados.' : '';
    case 'trade': return war ? 'Não há comércio entre inimigos.' : t.duration < 1 ? 'Defina a duração do comércio.' : !text(t.give) && !text(t.receive) ? 'Defina os recursos trocados.' : !bestLevel(s, from.id, 'market') && !bestLevel(s, to.id, 'market') ? 'Um dos reinos precisa de um Mercado.' : '';
    case 'military_support': { const x = kingdomOf(s, t.againstKingdomId); return !x || !x.alive || x.id === from.id || x.id === to.id ? 'Escolha o alvo comum.' : war ? 'Façam a paz primeiro.' : ''; }
    case 'territory_cession': { const x = t.territoryId === undefined ? undefined : s.territories[t.territoryId]; return !x || x.ownerId !== from.id ? 'Escolha um território seu.' : x.capitalOf ? 'A capital não pode ser cedida.' : s.armies.some((a) => a.territoryId === x.id && a.ownerId === from.id) ? 'Retire seus exércitos antes de ceder.' : ''; }
    case 'vassalage': { const [v, l] = t.proposerIsVassal ? [from, to] : [to, from]; return v.overlordId ? `${v.name} já é vassalo.` : l.overlordId ? 'Um vassalo não pode ter vassalos.' : s.kingdoms.some((x) => x.overlordId === v.id) ? `${v.name} possui vassalos próprios.` : ''; }
    case 'prisoner_ransom': { const x = s.prisoners.find((y) => y.id === t.prisonerId); return !x || !((x.heldBy === from.id && x.ownerId === to.id) || (x.heldBy === to.id && x.ownerId === from.id)) ? 'Prisioneiro inválido.' : ''; }
  }
}
function sign(s: GameState, p: ProposalState): DiplomacyResult {
  const from = kingdomOf(s, p.from)!, to = kingdomOf(s, p.to)!, t = p.terms, drop = () => { s.proposals = s.proposals.filter((x) => x !== p); };
  const err = termsError(s, p); if (err || !from.alive) { drop(); return bad(err || 'O reino proponente caiu.'); }
  if (p.treaty !== 'trade') { // pagamento unico na assinatura
    if (!canAfford(available(s, from), t.give)) return bad(`${from.name} não tem mais os recursos prometidos.`, 'INSUFFICIENT_RESOURCES'); if (!canAfford(available(s, to), t.receive)) return bad('Você não tem os recursos pedidos.', 'INSUFFICIENT_RESOURCES');
    addCost(from.resources, t.give, -1); addCost(to.resources, t.give); addCost(to.resources, t.receive, -1); addCost(from.resources, t.receive);
  }
  drop(); const lasting = () => s.treaties.push({ id: newId(s, 't'), type: p.treaty, a: p.from, b: p.to, terms: t, startedRound: s.round, roundsLeft: t.duration > 0 ? t.duration : null });
  switch (p.treaty) {
    case 'peace': endWar(s, p.from, p.to); s.treaties.push({ id: newId(s, 't'), type: 'peace', a: p.from, b: p.to, terms: t, startedRound: s.round, roundsLeft: Math.max(3, t.duration) }); recallHostile(s, p.from, p.to); break;
    case 'alliance': s.treaties = s.treaties.filter((x) => !(['non_aggression', 'peace'].includes(x.type) && treatiesBetween(s, p.from, p.to).includes(x))); lasting(); break;
    case 'military_support': lasting(); for (const x of [from, to]) { const target = kingdomOf(s, t.againstKingdomId)!; if (!atWar(s, x.id, target.id)) goToWar(s, x, target, true); } break;
    case 'territory_cession': { const x = s.territories[t.territoryId!]; from.capitalId === x.id || (x.ownerId = to.id); x.unrest = 15; break; }
    case 'vassalage': { const [v, l] = t.proposerIsVassal ? [from, to] : [to, from]; becomeVassal(s, v, l, t.tributePercent); break; }
    case 'prisoner_ransom': { const x = s.prisoners.find((y) => y.id === t.prisonerId)!; s.prisoners = s.prisoners.filter((y) => y !== x); const g = s.generals.find((y) => y.id === x.generalId); if (g) g.status = 'ready'; break; }
    default: lasting();
  }
  for (const x of [from, to]) x.reputation = clamp(x.reputation + 2, 0, 100);
  return { ok: true, notify: [{ to: p.from, text: `${to.name} aceitou sua proposta de ${treatyName(p.treaty)}.` }, { to: p.to, text: `Tratado de ${treatyName(p.treaty)} firmado com ${from.name}.` }] };
}
/** ordens de ataque ja emitidas continuam valendo como traicao; exercitos em marcha sao apenas parados */
function recallHostile(s: GameState, a: string, b: string) { for (const x of s.armies) if (x.mode === 'attack' && x.path.length) { const o = s.territories[x.path[x.path.length - 1]].ownerId; if ((x.ownerId === a && o === b) || (x.ownerId === b && o === a)) { x.path = []; x.mode = 'hold'; } } }

export function becomeVassal(s: GameState, v: KingdomState, l: KingdomState, tribute: number) {
  endWar(s, v.id, l.id); v.overlordId = l.id; v.tributePercent = tribute; s.treaties = s.treaties.filter((t) => !treatiesBetween(s, v.id, l.id).includes(t)); s.wars = s.wars.filter((w) => !(w.a === v.id || w.b === v.id)); l.prestige += 25;
  for (const a of s.armies) if (a.mode === 'attack' && a.path.length) { const o = s.territories[a.path[a.path.length - 1]].ownerId; if ((a.ownerId === l.id && o === v.id) || (a.ownerId === v.id && o === l.id)) { a.path = []; a.mode = 'hold'; } }
}
/** Declara guerra; atacar quem tinha acordo com voce e traicao e custa reputacao. Aliados do alvo entram em guerra. */
export function goToWar(s: GameState, k: KingdomState, target: KingdomState, declared: boolean): { betrayal: boolean; joined: KingdomState[] } {
  const broken = treatiesBetween(s, k.id, target.id).filter((t) => t.type !== 'military_support'), vassalRevolt = k.overlordId === target.id; let betrayal = false;
  for (const t of broken) { if (['alliance', 'non_aggression', 'peace'].includes(t.type)) betrayal = true; breakTreaty(s, k, t, declared ? 'announced' : 'surprise'); } if (vassalRevolt) { k.overlordId = null; k.tributePercent = 0; }
  if (!startWar(s, k.id, target.id)) return { betrayal, joined: [] }; if (!declared && !betrayal) k.reputation = clamp(k.reputation - 5, 0, 100);
  const joined = s.kingdoms.filter((x) => x.alive && x.id !== k.id && x.id !== target.id && friendly(s, x.id, target.id) && !friendly(s, x.id, k.id) && !hasTreaty(s, x.id, k.id, 'non_aggression') && startWar(s, x.id, k.id)); return { betrayal, joined };
}
function breakTreaty(s: GameState, k: KingdomState, t: TreatyState, how: 'announced' | 'surprise') {
  s.treaties = s.treaties.filter((x) => x !== t); const weight = { alliance: 22, non_aggression: 16, peace: 14, vassalage: 18, trade: 5, military_support: 8, territory_cession: 0, prisoner_ransom: 0 }[t.type] * (how === 'surprise' ? 1.5 : 1);
  k.reputation = clamp(k.reputation - weight, 0, 100); k.morale = clamp(k.morale - (how === 'surprise' ? 4 : 1), 0, 100); if (weight >= 14) k.stats.betrayals++;
}
