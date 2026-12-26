import { describe, expect, it } from 'vitest';
import type { UnitCounts } from '@throne/shared';
import { simulateBattle, type BattleForce, type BattleInput, type FortInput } from '../src/battle';

const force = (key: string, units: UnitCounts, fort = false): BattleForce => ({ key, kingdomId: key, name: key, color: 'blue', units, effects: {}, experience: 0, morale: 60, ...(fort ? { plan: { outer: 25, walls: 45, keep: 15, reserve: 15, strategy: 'hold' as const } } : {}) });
const fort = (wall: number, castle = 0): FortInput => ({ wallLevel: wall, wallHp: 420 * wall, wallMax: 420 * wall, gateHp: 320 * wall, gateMax: 320 * wall, towers: 0, moat: 0, traps: 0, castleLevel: castle, castleHp: 840 * castle, castleMax: 840 * castle, fortDef: 0.08 * wall, towerMul: 1, siegeResist: 0, buildings: [] });
const input = (seed: number, a: UnitCounts, d: UnitCounts, over: Partial<BattleInput> = {}): BattleInput => ({ id: 'b', round: 1, seed, kind: over.fort ? 'siege' : 'field', territory: { id: 0, name: 'X', biome: 'plains' }, weather: 'clear', attackers: [force('A', a)], defenders: [force('D', d, !!over.fort)], attackStrategy: 'balanced', defenseStrategy: 'hold', attackGeneral: null, defenseGeneral: null, fort: null, ...over });
const rate = (a: UnitCounts, d: UnitCounts, over: Partial<BattleInput> = {}, n = 80) => { let w = 0; for (let i = 0; i < n; i++) w += simulateBattle(input(i * 7919 + 3, a, d, over)).record.result.winner === 'a' ? 1 : 0; return w / n; };
const sum = (u: UnitCounts) => Object.values(u).reduce((x, y) => x + (y ?? 0), 0);

describe('motor de batalha', () => {
  it('a mesma seed reproduz a batalha byte a byte', () => { const i = input(42, { infantry: 120, archer: 60, ram: 2 }, { infantry: 80, archer: 50 }, { fort: fort(2, 1) }); expect(JSON.stringify(simulateBattle(i))).toBe(JSON.stringify(simulateBattle(structuredClone(i)))); expect(JSON.stringify(simulateBattle({ ...i, seed: 43 }))).not.toBe(JSON.stringify(simulateBattle(i))); });
  it('conserva tropas e o ultimo quadro bate com o resultado', () => {
    for (let seed = 1; seed < 60; seed++) { const a = { infantry: 90, archer: 40, light_cavalry: 15, ram: 2, siege_tower: seed % 2 }, d = { infantry: 50, spearman: 30, archer: 30 }, { record: r, survivors, wounded } = simulateBattle(input(seed, a, d, { fort: seed % 3 ? fort(1 + (seed % 3), seed % 4) : null }));
      const last = r.frames.at(-1)!; for (const g of r.groups) { const x = r.result.groups[g.id]; expect(x.dead + x.wounded + x.survived).toBe(x.start); expect(x.dead).toBeGreaterThanOrEqual(0); expect(last.counts[g.id]).toBe(x.survived); let prev = g.count; for (const f of r.frames) { expect(f.counts[g.id]).toBeLessThanOrEqual(prev); prev = f.counts[g.id]; } }
      expect(r.groups.filter((g) => g.side === 'a').reduce((n, g) => n + g.count, 0)).toBe(sum(a)); expect(r.groups.filter((g) => g.side === 'd').reduce((n, g) => n + g.count, 0)).toBe(sum(d)); expect(sum(survivors.A) + sum(wounded.A)).toBeLessThanOrEqual(sum(a)); }
  });
  it('forcas iguais sao incertas; o dobro vence quase sempre', () => { const even = rate({ infantry: 100 }, { infantry: 100 }, {}, 160); expect(even).toBeGreaterThan(0.3); expect(even).toBeLessThan(0.7); expect(rate({ infantry: 200 }, { infantry: 100 })).toBeGreaterThan(0.95); });
  it('lanceiros param cavalaria; cavalaria pesada atropela infantaria', () => { expect(rate({ light_cavalry: 60 }, { spearman: 80 })).toBeLessThan(0.1); expect(rate({ heavy_cavalry: 45 }, { infantry: 100 })).toBeGreaterThan(0.8); });
  it('muralhas mudam o resultado e maquinas de cerco respondem', () => { const a = { infantry: 120, archer: 80 }, d = { infantry: 60, spearman: 40, archer: 50 }; expect(rate(a, d)).toBeGreaterThan(0.8); expect(rate(a, d, { fort: fort(2) })).toBeLessThan(0.3); expect(rate({ ...a, ram: 4 }, d, { fort: fort(2) })).toBeGreaterThan(0.7); });
  it('cerco prolongado pode durar mais de uma rodada', () => { let cont = 0; for (let i = 0; i < 40; i++) cont += simulateBattle(input(i, { infantry: 200, archer: 80, catapult: 1 }, { infantry: 80, archer: 60 }, { fort: fort(4), attackStrategy: 'prolonged_siege' })).siegeContinues ? 1 : 0; expect(cont).toBeGreaterThan(5); });
  it('cidade sem defensores cai, e o castelo vazio pode ser destruido', () => {
    for (const wall of [0, 1, 4]) for (const d of [{}, { militia: 1 }, { militia: 3 }, { infantry: 12 }]) for (let i = 0; i < 12; i++) {
      const out = simulateBattle(input(i, { infantry: 900, archer: 200 }, d, { fort: fort(wall, 1) })), r = out.record;
      expect(r.result.winner).toBe('a'); expect(out.castleHp).toBeLessThan(840); expect(r.frames.some((x) => x.stage === 'keep')).toBe(true);
      expect(JSON.stringify(r)).not.toMatch(/null,"xp|NaN/); for (const g of r.result.generals) expect(Number.isFinite(g.xpGained)).toBe(true);
    }
    expect(simulateBattle(input(3, { infantry: 3000 }, {}, { fort: fort(4, 1) })).castleHp).toBe(0);
  });
  it('todas as batalhas passam por etapas na ordem', () => { const order = ['march', 'recon', 'clash', 'siege', 'invasion', 'inner', 'keep', 'result']; for (let i = 0; i < 40; i++) { const f = simulateBattle(input(i, { infantry: 200, archer: 100, ram: 4 }, { infantry: 60, archer: 40 }, { fort: fort(1, 1) })).record.frames; for (let j = 1; j < f.length; j++) expect(order.indexOf(f[j].stage)).toBeGreaterThanOrEqual(order.indexOf(f[j - 1].stage)); } });
});
