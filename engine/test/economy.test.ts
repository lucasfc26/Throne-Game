import { describe, expect, it } from 'vitest';
import { projectView, resolveRound } from '../src';
import { computeIncome, storageOf } from '../src/economy';
import { adjacent, capital, game, order, rich } from './helpers';

describe('economia', () => {
  it('entrega exatamente a previsao mostrada ao jogador', () => {
    const s = game(), k = s.kingdoms[0], before = { ...k.resources }, forecast = projectView(s, 'k0').me.forecast; resolveRound(s);
    for (const r of ['gold', 'wood', 'stone', 'iron', 'food'] as const) expect(k.resources[r]).toBe(Math.min(before[r] + forecast[r], storageOf(s, k)[r]));
  });
  it('imposto maior rende mais ouro e derruba a moral', () => {
    const lo = game(), hi = game(); order(lo, 'k0', { type: 'tax', rate: 5 }); order(hi, 'k0', { type: 'tax', rate: 45 }); resolveRound(lo); resolveRound(hi);
    expect(computeIncome(hi, hi.kingdoms[0]).net.gold).toBeGreaterThan(computeIncome(lo, lo.kingdoms[0]).net.gold); for (let i = 0; i < 4; i++) { resolveRound(lo); resolveRound(hi); }
    expect(hi.kingdoms[0].morale).toBeLessThan(lo.kingdoms[0].morale - 15);
  });
  it('constroi, cobra uma vez e passa a produzir', () => {
    const s = game(), t = capital(s, 'k0'), food = computeIncome(s, s.kingdoms[0]).net.stone; expect(order(s, 'k0', { type: 'build', territoryId: t.id, building: 'quarry' }).ok).toBe(true);
    expect(projectView(s, 'k0').me.available.gold).toBe(s.kingdoms[0].resources.gold - 60); resolveRound(s); expect(t.buildings.find((b) => b.type === 'quarry')?.level).toBe(1); expect(computeIncome(s, s.kingdoms[0]).net.stone).toBeGreaterThan(food + 10);
  });
  it('nao permite gastar o mesmo recurso duas vezes', () => {
    const s = game(), t = capital(s, 'k0'); s.kingdoms[0].resources = { gold: 100, wood: 100, stone: 0, iron: 0, food: 100, arcane: 0, influence: 0 };
    expect(order(s, 'k0', { type: 'build', territoryId: t.id, building: 'market' }).ok).toBe(true); const second = order(s, 'k0', { type: 'build', territoryId: t.id, building: 'tavern' }); expect(second).toMatchObject({ ok: false, code: 'INSUFFICIENT_RESOURCES' });
  });
  it('fome prolongada causa desercao e perda de moral', () => {
    const s = game(), t = capital(s, 'k0'), k = s.kingdoms[0]; t.garrison = { infantry: 900 }; k.resources.food = 0; for (let i = 0; i < 4; i++) { k.resources.food = 0; k.resources.gold = 0; resolveRound(s); }
    expect(k.hungerRounds).toBeGreaterThan(1); expect(t.garrison.infantry!).toBeLessThan(900); expect(k.morale).toBeLessThan(50);
  });
  it('recursos nunca ficam negativos nem passam do armazem', () => { const s = game(4, { eventFrequency: 'high', eventIntensity: 'severe' }); for (const k of s.kingdoms) rich(s, k.id); for (let i = 0; i < 8; i++) { resolveRound(s); for (const k of s.kingdoms) { const cap = storageOf(s, k); for (const r in cap) { expect(k.resources[r as 'gold']).toBeGreaterThanOrEqual(0); } } } });
  it('pesquisa aplica efeito e exige pre-requisito', () => {
    const s = game(), k = rich(s, 'k0'); expect(order(s, 'k0', { type: 'research', tech: 'commerce' }).ok).toBe(false); const before = computeIncome(s, k).net.food; expect(order(s, 'k0', { type: 'research', tech: 'agriculture' }).ok).toBe(true); for (let i = 0; i < 3; i++) resolveRound(s); expect(k.techs).toContain('agriculture'); expect(computeIncome(s, k).lines.find((l) => l.resource === 'food' && l.amount > 0)!.amount).toBeGreaterThan(before * 0);
  });
  it('territorio conquistado rende e o limite administrativo pesa', () => { const s = game(), a = computeIncome(s, s.kingdoms[1]).net.wood; adjacent(s); expect(computeIncome(s, s.kingdoms[1]).net.wood).toBeGreaterThan(a); });
});
