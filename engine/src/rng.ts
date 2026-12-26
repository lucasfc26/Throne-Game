import type { GameState } from '@throne/shared';

/** Gerador deterministico (mulberry32). Toda aleatoriedade do jogo passa por aqui. */
export class Rng {
  private s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.s ^ (this.s >>> 15), 1 | this.s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a: number, b: number): number { return a + this.next() * (b - a); }
  int(a: number, b: number): number { return a + Math.floor(this.next() * (b - a + 1)); }
  chance(p: number): boolean { return this.next() < p; }
  pick<T>(list: readonly T[]): T { return list[Math.floor(this.next() * list.length)]; }
  weighted<T>(list: readonly T[], weight: (x: T) => number): T | undefined {
    const total = list.reduce((s, x) => s + Math.max(0, weight(x)), 0);
    if (total <= 0) return undefined;
    let r = this.next() * total;
    for (const x of list) { r -= Math.max(0, weight(x)); if (r <= 0) return x; }
    return list[list.length - 1];
  }
  shuffle<T>(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) { const j = this.int(0, i); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  }
}
export const mix = (a: number, b: number): number => {
  let h = (a ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
};
/** Nova sequencia por uso; o contador fica no estado, entao salvar/restaurar nao altera resultados. */
export const nextRng = (state: GameState): Rng => new Rng(nextSeed(state));
export const nextSeed = (state: GameState): number => mix(state.seed, ++state.rngCounter);
/** Ruido estavel para estimativas: nao consome o contador, logo consultar nao muda o futuro. */
export const stableNoise = (state: GameState, ...parts: number[]): number => new Rng(parts.reduce(mix, state.seed ^ 0x5bd1e995)).next();
export const newId = (state: GameState, prefix: string): string => `${prefix}${++state.idCounter}`;

/** Ruido de valor 2D com oitavas, 0..1 */
export function noise2D(seed: number, scale: number, octaves = 3): (x: number, y: number) => number {
  const at = (ix: number, iy: number, o: number) => { const h = mix(mix(seed + o * 1013, ix + 50000), iy + 50000); return (h & 0xffffff) / 0xffffff; };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    let sum = 0, amp = 1, total = 0, f = 1 / scale;
    for (let o = 0; o < octaves; o++) {
      const fx = x * f, fy = y * f, ix = Math.floor(fx), iy = Math.floor(fy), tx = smooth(fx - ix), ty = smooth(fy - iy);
      const a = at(ix, iy, o), b = at(ix + 1, iy, o), c = at(ix, iy + 1, o), d = at(ix + 1, iy + 1, o);
      sum += amp * (a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty);
      total += amp; amp *= 0.5; f *= 2;
    }
    return sum / total;
  };
}
