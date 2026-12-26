import { BIOME, TRAIT, UNIT, type BattleKind, type GameState, type MarchPreview, type Order } from '@throne/shared';
import { simulateBattle } from './battle';
import { kingdomEffects, kingdomOf } from './effects';
import { ambushChance, armySpeed, roundsFor } from './movement';
import { checkMarch } from './orders';
import { perceived } from './projection';
import { atWar, treatiesBetween } from './relations';
import { mix } from './rng';
import { countUnits, power, round1, unitEntries } from './util';

import { visibleTo } from './vision';
import { fortOf } from './warfare';

/** Previsao baseada SOMENTE no que o reino sabe. Nao altera o estado nem consome aleatoriedade. */
export function previewMarch(s: GameState, kid: string, order: Order): MarchPreview {
  const fail = (error: string): MarchPreview => ({ ok: false, error, path: [], rounds: 0, foodPerRound: 0, foodTotal: 0, speed: 0, terrain: [], risks: [], estimate: null }), k = kingdomOf(s, kid);
  if (!k || order.type !== 'march') return fail('Ordem inválida.'); const plan = checkMarch(s, k, order); if ('ok' in plan) return fail(plan.error);
  const army = s.armies.find((a) => a.id === order.armyId), sight = visibleTo(s, kid), t = s.territories[order.toTerritoryId], eat = Math.ceil(unitEntries(plan.units).reduce((n, [u, c]) => n + UNIT[u].upkeepFood * c, 0)), rounds = roundsFor(s, kid, plan.units, plan.from, plan.path, army?.progress ?? 0);
  const terrain = [...new Set(plan.path.filter((p) => k.explored.includes(p)).map((p) => BIOME[s.territories[p].biome].name))], risks: string[] = [];
  const woods = plan.path.filter((p) => k.explored.includes(p) && ambushChance(s, p) >= 0.2 && s.territories[p].ownerId !== kid).length; if (woods) risks.push(`Terreno propício a emboscadas em ${woods} ${woods > 1 ? 'territórios' : 'território'} da rota`);
  if (plan.path.some((p) => !sight.has(p))) risks.push('Parte da rota está fora do seu campo de visão'); if (plan.path.some((p) => sight.has(p) && s.armies.some((a) => a.territoryId === p && a.mode !== 'ambush' && atWar(s, a.ownerId, kid)))) risks.push('Exércitos inimigos avistados na rota');
  if (plan.path.some((p) => BIOME[s.territories[p].biome].attrition >= 0.03 && k.explored.includes(p))) risks.push('Pântano, deserto ou neve: atrito maior se faltar suprimento'); if (rounds > 3) risks.push('Campanha longa: leve provisões');
  const owner = sight.has(t.id) ? t.ownerId : k.memory[t.id]?.ownerId ?? null; if (order.mode === 'attack' && owner && !atWar(s, kid, owner)) risks.push(treatiesBetween(s, kid, owner).length ? `TRAIÇÃO: rompe seus tratados com ${kingdomOf(s, owner)!.name} e derruba sua reputação` : `Inicia uma guerra com ${kingdomOf(s, owner)!.name}`);
  let estimate: MarchPreview['estimate'] = null;
  if (order.mode === 'attack') {
    const seen = sight.has(t.id), foe = perceived(s, kid, t, seen), g = s.generals.find((x) => x.id === (order.generalId ?? army?.generalId)), fort = seen ? fortOf(s, t) : null, N = 24, notes: string[] = []; let wins = 0, castle = 0;
    const visitors = seen ? s.armies.filter((a) => a.territoryId === t.id && a.ownerId !== kid && a.mode !== 'ambush') : [], enemy = { ...foe.units }; for (const a of visitors) enemy.infantry = (enemy.infantry ?? 0) + Math.round(countUnits(a.units) / 10) * 10;
    for (let i = 0; i < N; i++) { const r = simulateBattle({ id: 'x', round: s.round, seed: mix(mix(s.seed ^ 0x77, s.round * 1000 + t.id), i), kind: 'siege' as BattleKind, territory: { id: t.id, name: t.name, biome: t.biome }, weather: s.weather, attackers: [{ key: 'a', kingdomId: kid, name: k.name, color: k.color, units: plan.units, effects: kingdomEffects(s, k), experience: army?.experience ?? 0, morale: k.morale }], defenders: [{ key: 'd', kingdomId: null, name: '', color: null, units: enemy, effects: {}, experience: 0, morale: 55, plan: { outer: 30, walls: 40, keep: 10, reserve: 20, strategy: 'hold' } }], attackStrategy: order.strategy, defenseStrategy: 'hold', attackGeneral: g ? { id: g.id, name: g.name, trait: g.trait, level: g.level, portrait: 0 } : null, defenseGeneral: null, generalEffects: { a: g && TRAIT[g.trait].effects }, fort }); if (r.record.result.winner === 'a') { wins++; if (fort?.castleLevel && r.castleHp <= 0) castle++; } }
    if (fort?.wallLevel) notes.push(`Muralha nível ${fort.wallLevel} com ${Math.round((fort.wallHp / Math.max(1, fort.wallMax)) * 100)}% de resistência`); if (fort?.wallLevel && !unitEntries(plan.units).some(([u]) => UNIT[u].category === 'siege')) notes.push('Sem máquinas de cerco, a escalada custará caro'); if (fort?.castleLevel) notes.push(castle > N / 2 ? 'O castelo pode cair já neste assalto' : 'O castelo deve exigir mais de um assalto'); if (!seen) notes.push('Alvo fora de visão: estimativa por suposição'); else if (foe.confidence !== 'alta') notes.push('Efetivo inimigo estimado por batedores');
    estimate = { chance: Math.round((0.03 + (wins / N) * 0.94) * 100) / 100, confidence: foe.confidence, myPower: Math.round(power(plan.units)), enemyPower: Math.round(power(enemy) * (1 + (fort?.wallLevel ?? 0) * 0.35)), notes };
  }
  return { ok: true, path: plan.path, rounds, foodPerRound: eat, foodTotal: eat * rounds, speed: round1(armySpeed(s, kid, plan.units)), terrain, risks, estimate };
}
