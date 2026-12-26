import { RESOURCES, type GameOutcome, type GameState, type KingdomState, type ScoreRow, type VictoryType } from '@throne/shared';
import { armiesOf, buildingLevel, kingdomOf, ownedBy } from './effects';
import { allies, relation } from './relations';
import { power } from './util';

const WORTH: Record<string, number> = { gold: 1, wood: 0.5, stone: 0.6, iron: 1, food: 0.3, arcane: 3, influence: 2 };
export const wealth = (k: KingdomState) => Math.round(RESOURCES.reduce((n, r) => n + k.resources[r] * WORTH[r], 0));
export const militaryPower = (s: GameState, kid: string) => Math.round(ownedBy(s, kid).reduce((n, t) => n + power(t.garrison), 0) + armiesOf(s, kid).reduce((n, a) => n + power(a.units), 0));
const share = (s: GameState, k: KingdomState) => (ownedBy(s, k.id).length + s.kingdoms.filter((v) => v.overlordId === k.id).reduce((n, v) => n + ownedBy(s, v.id).length, 0)) / s.territories.length;
export const wonders = (s: GameState, kid: string) => ownedBy(s, kid).filter((t) => buildingLevel(t, 'wonder') > 0).length;
const pacts = (s: GameState, k: KingdomState) => s.kingdoms.filter((o) => o.id !== k.id && o.alive && ['alliance', 'non_aggression', 'vassal'].includes(relation(s, k.id, o.id))).length;

export function computeScores(s: GameState): ScoreRow[] {
  return s.kingdoms.map((k) => { const territories = ownedBy(s, k.id).length, w = wealth(k), m = militaryPower(s, k.id), diplomacy = Math.round(k.resources.influence * 0.3 + allies(s, k.id).length * 25 + k.reputation * 0.4); return { kingdomId: k.id, name: k.name, color: k.color, alive: k.alive, territories, prestige: Math.round(k.prestige), wealth: w, military: m, diplomacy, total: k.alive ? Math.round(territories * 40 + k.prestige * 1.5 + w * 0.08 + m * 0.35 + diplomacy) : Math.round(k.prestige * 0.5) }; }).sort((a, b) => b.total - a.total);
}
const independent = (s: GameState) => s.kingdoms.filter((k) => k.alive && !k.overlordId);

export function victoryProgress(s: GameState): { type: VictoryType; name: string; progress: (k: KingdomState) => number; goal: number; text: string }[] {
  const v = s.config.victory, out: ReturnType<typeof victoryProgress> = [], rivals = s.kingdoms.length - 1;
  if (v.military) out.push({ type: 'military', name: 'Dominação militar', goal: rivals, progress: (k) => s.kingdoms.filter((o) => o.id !== k.id && (!o.alive || o.overlordId === k.id)).length, text: 'Rivais eliminados ou submetidos' });
  if (v.territorial) out.push({ type: 'territorial', name: 'Dominação territorial', goal: v.territorialPercent, progress: (k) => Math.floor(share(s, k) * 100), text: '% do mapa sob controle (inclui vassalos)' });
  if (v.economic) out.push({ type: 'economic', name: 'Vitória econômica', goal: v.economicGold, progress: (k) => wealth(k), text: 'Patrimônio acumulado' });
  if (v.diplomatic) out.push({ type: 'diplomatic', name: 'Vitória diplomática', goal: v.diplomaticInfluence, progress: (k) => Math.round(Math.min(k.resources.influence, pacts(s, k) * 2 >= s.kingdoms.filter((x) => x.alive).length - 1 && pacts(s, k) > 0 ? Infinity : v.diplomaticInfluence * 0.95)), text: 'Influência, com pactos com metade dos reinos' });
  if (v.prestige) out.push({ type: 'prestige', name: 'Prestígio', goal: v.prestigePoints, progress: (k) => Math.floor(k.prestige), text: 'Pontos de prestígio' });
  if (v.wonder) out.push({ type: 'wonder', name: 'Maravilhas', goal: v.wonderCount, progress: (k) => wonders(s, k.id), text: 'Maravilhas concluídas' });
  if (v.survival) out.push({ type: 'survival', name: 'Sobrevivência', goal: rivals, progress: (k) => s.kingdoms.length - independent(s).filter((o) => o.id !== k.id).length - 1, text: 'Reinos rivais que perderam a independência' });
  return out;
}
export function checkVictory(s: GameState): GameOutcome | null {
  const done = (winners: KingdomState[], type: GameOutcome['type'], text: string): GameOutcome => ({ winnerIds: winners.map((k) => k.id), type, text, scores: computeScores(s) }), free = independent(s);
  if (!free.length) return done([], 'draw', 'Nenhum reino sobreviveu. O trono permanece vazio.');
  for (const c of victoryProgress(s)) { const hit = free.filter((k) => c.progress(k) >= c.goal).sort((a, b) => c.progress(b) - c.progress(a) || b.prestige - a.prestige)[0]; if (hit) return done([hit], c.type, `${hit.name} conquista o trono: ${c.name}!`); }
  if (free.length === 1) return done(free, 'survival', `${free[0].name} é o último reino independente!`);
  if (s.config.rounds > 0 && s.round >= s.config.rounds) { const top = computeScores(s).filter((r) => free.some((k) => k.id === r.kingdomId)), best = top.filter((r) => r.total === top[0].total); return done(best.map((r) => kingdomOf(s, r.kingdomId)!), best.length > 1 ? 'draw' : 'score', best.length > 1 ? 'A era termina sem um vencedor claro.' : `A era termina e ${best[0].name} é aclamado o maior dos reinos.`); }
  return null;
}
