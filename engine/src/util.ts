import { RESOURCES, UNIT, type Cost, type Resources, type UnitCounts, type UnitId } from '@throne/shared';

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const round1 = (v: number) => Math.round(v * 10) / 10;
export const emptyResources = (): Resources => ({ gold: 0, wood: 0, stone: 0, iron: 0, food: 0, arcane: 0, influence: 0 });
export const addCost = (target: Resources, cost: Cost, k = 1): Resources => { for (const r of RESOURCES) target[r] += (cost[r] ?? 0) * k; return target; };
export const canAfford = (have: Resources, cost: Cost) => RESOURCES.every((r) => have[r] + 1e-6 >= (cost[r] ?? 0));
export const scaleCost = (cost: Cost, k: number): Cost => { const out: Cost = {}; for (const r of RESOURCES) if (cost[r]) out[r] = Math.max(1, Math.round(cost[r]! * k)); return out; };
export const missing = (have: Resources, cost: Cost) => RESOURCES.filter((r) => have[r] + 1e-6 < (cost[r] ?? 0));

export const unitEntries = (u: UnitCounts) => (Object.entries(u) as [UnitId, number][]).filter(([, n]) => n > 0);
export const countUnits = (u: UnitCounts) => unitEntries(u).reduce((s, [, n]) => s + n, 0);
export const addUnits = (target: UnitCounts, u: UnitCounts, k = 1): UnitCounts => {
  for (const [id, n] of unitEntries(u)) { const v = (target[id] ?? 0) + n * k; if (v > 0) target[id] = v; else delete target[id]; }
  return target;
};
/** Medida simples de forca, usada em dicas, bots e pontuacao (nunca decide batalhas). */
export const unitPower = (id: UnitId) => { const d = UNIT[id]; return Math.sqrt(d.hp * (d.attack + d.structure * 0.5) * (10 + d.defense)) / 10; };
export const power = (u: UnitCounts) => unitEntries(u).reduce((s, [id, n]) => s + n * unitPower(id), 0);
export const leadUnit = (u: UnitCounts): UnitId => unitEntries(u).sort((a, b) => b[1] * unitPower(b[0]) - a[1] * unitPower(a[0]))[0]?.[0] ?? 'militia';
export const listUnits = (u: UnitCounts) => unitEntries(u).map(([id, n]) => `${n} ${(n === 1 ? UNIT[id].name : UNIT[id].plural).toLowerCase()}`).join(', ');
/** "do Reino de Azur", "da Liga Esmeralda", "de Avalon": contracao conforme a primeira palavra do nome do reino. */
export function ofKingdom(name: string): string {
  const first = name.trim().split(/\s+/)[0].toLowerCase();
  if (/^(reino|império|imperio|ducado|condado|principado|domínio|dominio|trono|clã|cla|povo|sultanato|marquesado|baronato)$/.test(first)) return `do ${name}`;
  if (/^(coroa|liga|casa|ordem|república|republica|horda|dinastia|irmandade|aliança|alianca|terra|cidade|confraria)$/.test(first)) return `da ${name}`;
  if (/^(defensores|atacantes|rebeldes|monstros|saqueadores|aventureiros|bandidos|guardas|mercenários|locais)$/.test(first)) return `dos ${name}`;
  return `de ${name}`;
}
