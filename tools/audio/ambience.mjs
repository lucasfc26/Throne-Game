// Ambientes em loop (estereo, 24 s). Ruidos sao filtrados de forma circular e toda modulacao tem
// numero inteiro de ciclos no loop, entao nao ha emenda.
import { SR, TAU, buf, sec, sine, osc, filt, sweep, white, formants, VOWELS, mix, scale, reverb, limit, halve, rmsOf, rngOf, db, clamp, activeLevel } from './dsp.mjs';
import { DRUMS, INSTRUMENTS } from './instruments.mjs';

const LEN = 24;
const N = sec(LEN);
const cyc = (k, ph = 0) => (t) => Math.sin(TAU * ((k * t) / LEN + ph));

class Scene {
  constructor(name) {
    this.rng = rngOf(`amb/${name}`);
    this.dry = [new Float32Array(N), new Float32Array(N)];
    this.wet = [new Float32Array(N), new Float32Array(N)];
  }
  /** Leito de ruido estereo descorrelacionado; level em dB, mod(t) ganho 0..1, cut(t) opcional para varredura. */
  bed(level, stages, mod = null, cut = null) {
    for (const c of [0, 1]) {
      const x = white(N, this.rng);
      for (const [type, f, q, g] of stages) filt(x, type, f, q, g, true);
      if (cut) sweep(x, cut.type, (t) => cut.f(t + c * 0.13), cut.q, 1);
      if (mod) for (let i = 0; i < N; i++) x[i] *= mod(i / SR + c * 0.2);
      mix(this.dry[c], x, 0, db(level) / activeLevel(x));
    }
    return this;
  }
  put(x, at, gain, pan = 0, send = 0.3) {
    const g = [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];
    for (const c of [0, 1]) {
      mix(this.dry[c], x, at * SR, gain * g[c] * (1 - send * 0.6), true);
      mix(this.wet[c], x, at * SR, gain * g[c] * send, true);
    }
  }
  finish(target, t60 = 1.8, damp = 4500) {
    const w = reverb(this.wet[0], this.wet[1], { t60, damp, circular: true });
    for (const c of [0, 1]) filt(mix(this.dry[c], w[c], 0, 1), 'hp', 35, 0.7, 0, true);
    const g = db(target) / (Math.hypot(rmsOf(this.dry[0]), rmsOf(this.dry[1])) / Math.SQRT2);
    this.dry.forEach((x) => scale(x, g));
    limit(this.dry, db(-3.2));
    return { chs: this.dry.map(halve), rate: SR / 2 };
  }
}

/** Uma silaba de passaro: varredura senoidal com um pouco de segundo harmonico. */
function chirp(x, at, dur, f0, f1, amp, trill = 0) {
  const y = buf(dur);
  const f = (t) => f0 * (f1 / f0) ** (t / dur) * (trill ? 1 + 0.06 * Math.sin(TAU * trill * t) : 1);
  const e = (t) => amp * Math.sin(Math.PI * clamp(t / dur, 0, 1)) ** 0.8;
  sine(y, f, e, 0);
  sine(y, (t) => f(t) * 2, (t) => e(t) * 0.12, 0.2);
  mix(x, y, at * SR);
}
const BIRDS = [
  // chapim: duas notas alternadas
  (r) => { const x = buf(1.3); const f = r.range(3900, 4500); for (let i = 0; i < 6; i++) chirp(x, i * 0.19, 0.12, f * (i % 2 ? 0.78 : 1), f * (i % 2 ? 0.76 : 0.97), 0.8); return x; },
  // melro: frase assobiada
  (r) => { const x = buf(1.7); let t = 0; for (let i = 0; i < 5; i++) { const f = r.range(1700, 2900); const d = r.range(0.12, 0.3); chirp(x, t, d, f, f * r.range(0.8, 1.25), 0.9, r() < 0.4 ? 24 : 0); t += d + 0.04; } return x; },
  // trinado de carrica
  (r) => { const x = buf(1.2); const f = r.range(4800, 5800); for (let i = 0; i < 15; i++) chirp(x, i * 0.065, 0.045, f, f * 0.72, 0.4 + i * 0.03); return x; },
  // piados soltos
  (r) => { const x = buf(0.7); for (let i = 0; i < 2 + r() * 2; i++) chirp(x, i * 0.2, 0.07, r.range(3200, 4200), r.range(4200, 5200), 0.7); return x; },
];
const crowd = (rng, count, dur, lo, hi, amp) => {
  // vozes soltas espalhadas num loop proprio
  const x = new Float32Array(N);
  for (let i = 0; i < count; i++) {
    const d = rng.range(...dur);
    const y = buf(d);
    const f = rng.range(lo, hi);
    const k = rng.range(0.8, 1.35);
    const ph = rng() * TAU;
    osc(y, 'glottal', (t) => f * k ** (t / d) * (1 + 0.03 * Math.sin(TAU * 6 * t + ph)), (t) => rng.range(0.9, 1) * amp * Math.sin(Math.PI * clamp(t / d, 0, 1)) ** 0.6, rng());
    formants(y, VOWELS[rng.pick(['ah', 'eh', 'oh'])], 0.04);
    mix(x, y, rng() * N, rng.range(0.4, 1), true);
  }
  return x;
};

export const AMBIENCE = {
  kingdom() {
    const s = new Scene('kingdom');
    const r = s.rng;
    s.bed(-38, [['lp', 900, 0.6], ['hp', 120, 0.7]], (t) => 0.7 + 0.3 * cyc(2)(t));
    s.bed(-46, [['bp', 4200, 0.6]], (t) => 0.6 + 0.4 * cyc(3, 0.3)(t));
    for (let i = 0; i < 13; i++) s.put(r.pick(BIRDS)(r), (i + r() * 0.7) * (LEN / 13), r.range(0.015, 0.05), r.bi() * 0.9, 0.45);
    // vila ao longe: vozes abafadas, martelo de ferreiro, sino
    const v = filt(filt(crowd(r, 46, [0.25, 0.8], 110, 260, 1), 'lp', 900, 0.7, 0, true), 'hp', 220, 0.7, 0, true);
    s.put(v, 0, 0.016, -0.35, 0.6);
    for (const base of [2.1, 14.4]) for (let k = 0; k < 5; k++) s.put(filt(DRUMS.anvil(0.8, r), 'lp', 3200, 0.7), base + k * 0.62 + r() * 0.03, 0.035, 0.55, 0.7);
    for (const t of [8.5, 10.6]) s.put(filt(INSTRUMENTS.bell(392, 2, 0.7, r, { t60: 4 }).l, 'lp', 1800, 0.7), t, 0.045, -0.6, 0.8);
    for (const t of [18.8, 19.15]) { const d = buf(0.2); osc(d, 'glottal', (u) => 420 - u * 900, (u) => Math.sin(Math.PI * clamp(u / 0.16, 0, 1))); s.put(filt(formants(d, VOWELS.ah), 'lp', 1500, 0.7), t, 0.05, 0.2, 0.8); }
    return s.finish(-30, 1.6);
  },
  forest() {
    const s = new Scene('forest');
    const r = s.rng;
    // folhas em rajadas
    s.bed(-33, [['hp', 1400, 0.6], ['lp', 6500, 0.7]], (t) => (0.5 + 0.28 * cyc(2, 0.1)(t) + 0.2 * cyc(5, 0.4)(t)) ** 1.6 + 0.08);
    s.bed(-36, [['lp', 420, 0.7]], (t) => 0.65 + 0.35 * cyc(2, 0.05)(t));
    for (let i = 0; i < 17; i++) s.put(r.pick(BIRDS)(r), (i + r() * 0.8) * (LEN / 17), r.range(0.015, 0.06), r.bi(), 0.6);
    // pica-pau
    for (const t of [5.2, 16.7]) for (let k = 0; k < 11; k++) { const x = buf(0.05); sine(x, () => 940, (u) => Math.exp(-u * 160), 0); s.put(x, t + k * 0.055, 0.05 * (1 - k * 0.05), 0.7, 0.7); }
    // coruja
    for (const t of [11.3, 11.9, 22]) { const x = buf(0.45); sine(x, (u) => 390 - 30 * u, (u) => Math.sin(Math.PI * clamp(u / 0.42, 0, 1)), 0); s.put(x, t, 0.035, -0.7, 0.8); }
    // galho estalando
    for (const t of [8.1, 20.3]) { const x = DRUMS.tek(0.5, r); s.put(x, t, 0.04, -0.3, 0.5); }
    return s.finish(-28, 2.2, 3800);
  },
  wind() {
    const s = new Scene('wind');
    const g = (t) => 0.5 + 0.27 * cyc(2)(t) + 0.16 * cyc(5, 0.35)(t) + 0.07 * cyc(11, 0.7)(t);
    s.bed(-24, [['lp', 700, 0.6]], (t) => 0.25 + g(t));
    s.bed(-29, [], (t) => 0.1 + g(t) ** 2, { type: 'bp', q: 5, f: (t) => 330 + 520 * g(t) });
    s.bed(-35, [], (t) => g(t) ** 3, { type: 'bp', q: 11, f: (t) => 800 + 900 * g(t + 0.4) });
    s.bed(-38, [['hp', 2500, 0.6]], (t) => g(t) ** 2.5);
    return s.finish(-23.5, 1.5);
  },
  rain() {
    const s = new Scene('rain');
    const r = s.rng;
    s.bed(-28, [['hp', 900, 0.5], ['lp', 8500, 0.7]], (t) => 0.88 + 0.12 * cyc(3)(t));
    s.bed(-31, [['bp', 420, 0.5]], (t) => 0.85 + 0.15 * cyc(2, 0.4)(t));
    for (let i = 0; i < 950; i++) {
      const f = r.range(1300, 5200);
      const x = buf(0.03);
      sine(x, (t) => f * (1 + t * 9), (t) => Math.exp(-t * 230) * Math.min(1, t * 3000), 0);
      s.put(x, r() * LEN, r() ** 2.5 * 0.05 + 0.003, r.bi(), 0.25);
    }
    // trovao ocasional: um proximo do meio, outro distante que atravessa a emenda
    for (const [t0, a, cut, pan] of [[9, 0.55, 320, -0.3], [21.5, 0.3, 170, 0.5]]) {
      const x = filt(filt(white(sec(6), r), 'lp', cut, 0.7), 'lp', cut, 0.7);
      const hits = Array.from({ length: 8 }, () => [r() ** 1.4 * 3, r.range(0.3, 1)]);
      for (let i = 0; i < x.length; i++) {
        const t = i / SR;
        let e = 0;
        for (const [at, k] of hits) if (t > at) e += k * Math.min(1, (t - at) / 0.09) * Math.exp((at - t) / 0.6);
        x[i] *= e * Math.min(1, (6 - t) / 1.5);
      }
      s.put(x, t0, a, pan, 0.45);
    }
    return s.finish(-25, 2.4);
  },
  battle() {
    const s = new Scene('battle');
    const r = s.rng;
    // rugido da multidao ao longe
    s.bed(-29, [['bp', 520, 0.6], ['lp', 1600, 0.7]], (t) => 0.7 + 0.2 * cyc(3)(t) + 0.1 * cyc(7, 0.2)(t));
    s.bed(-34, [['lp', 140, 0.7]], (t) => 0.7 + 0.3 * cyc(4, 0.6)(t));
    for (const [pan, seedAmp] of [[-0.6, 1], [0.55, 0.9]]) s.put(filt(crowd(r, 95, [0.4, 1.4], 130, 330, seedAmp), 'lp', 1900, 0.7, 0, true), 0, 0.03, pan, 0.6);
    for (let i = 0; i < 46; i++) {
      const x = buf(0.5);
      const f = r.range(950, 1700);
      for (const [k, a, d] of [[1, 0.5, 0.09], [1.93, 0.8, 0.07], [2.76, 1, 0.055], [5.4, 0.4, 0.03]]) sine(x, () => f * k, (t) => a * Math.exp(-t / d), r());
      s.put(filt(x, 'lp', 3600, 0.7), r() * LEN, r.range(0.004, 0.02), r.bi() * 0.9, 0.65);
    }
    for (let i = 0; i < 22; i++) s.put(filt(DRUMS.dum(0.8, r), 'lp', 900, 0.7), r() * LEN, r.range(0.02, 0.06), r.bi() * 0.8, 0.6);
    for (let b = 0; b < 16; b++) s.put(filt(DRUMS.taiko(b % 4 ? 0.6 : 0.9, r), 'lp', 500, 0.7), b * 1.5, 0.07, 0.15, 0.7);
    for (const t of [6, 17.5]) s.put(filt(INSTRUMENTS.brass(146.8, 1.6, 0.8, r, { soft: 0.6 }).l, 'lp', 1100, 0.7), t, 0.05, -0.5, 0.85);
    return s.finish(-25, 2.2, 3200);
  },
};
