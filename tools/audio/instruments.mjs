// Instrumentos. Cada nota devolve {l, r?}: mono (com pan na mixagem) ou estereo ja espalhado (naipes).
import { SR, TAU, buf, sec, osc, sine, filt, sweep, white, clamp, rngOf, mix, scale, peakOf } from './dsp.mjs';

const cents = (c) => 2 ** (c / 1200);
/** Envelope ataque / sustentacao / soltura em segundos, com leve "messa di voce". */
const asr = (dur, a, r, swell = 0) => (t) => {
  let e = t < a ? Math.sin(((t / a) * Math.PI) / 2) ** 2 : 1;
  if (swell) e *= 1 - swell + swell * Math.sin(Math.PI * clamp(t / dur, 0, 1)) ** 0.7;
  if (t > dur) e *= Math.exp((-5 * (t - dur)) / r) * clamp(1 - (t - dur) / (r * 1.4), 0, 1);
  return e;
};

/** Corda dedilhada Karplus-Strong. O atraso total compensa o filtro do laco, entao a afinacao e exata. */
function string(f, dur, vel, rng, { t60, bright, pos, release }) {
  const total = Math.min(dur + release * 2, t60 * 1.1);
  const out = buf(total);
  const period = SR / f;
  const s = clamp(0.5 - 0.42 * bright, 0.05, 0.5);
  let N = Math.floor(period - s - 0.1);
  const frac = period - s - N;
  const c = (1 - frac) / (1 + frac);
  // excitacao: forma de corda puxada na posicao `pos` + ruido do dedo, mais brilhante quando forte
  const ex = new Float32Array(N);
  const H = Math.min(40, Math.floor(9000 / f));
  for (let h = 1; h <= H; h++) {
    const a = (Math.sin(Math.PI * h * pos) / h) * Math.exp(-h / (4 + 26 * vel * bright));
    const ph = 0.3 * h * h;
    for (let i = 0; i < N; i++) ex[i] += a * Math.sin((TAU * h * i) / N + ph);
  }
  const p = peakOf(ex) || 1;
  let lp = 0;
  let mean = 0;
  for (let i = 0; i < N; i++) {
    lp += (0.15 + 0.5 * vel * bright) * (rng.bi() - lp);
    ex[i] = ex[i] / p + lp * 0.55;
    mean += ex[i] / N;
  }
  const line = new Float32Array(N);
  for (let i = 0; i < N; i++) line[i] = ex[i] - mean;
  const g0 = 10 ** ((-3 * period) / (SR * t60));
  const g1 = 10 ** ((-3 * period) / (SR * release));
  const off = sec(dur);
  let x1 = 0;
  let ax = 0;
  let ay = 0;
  let k = 0;
  for (let i = 0; i < out.length; i++) {
    const x = line[k];
    const y = ((1 - s) * x + s * x1) * (i < off ? g0 : g1);
    x1 = x;
    const z = c * y + ax - c * ay;
    ax = y;
    ay = z;
    line[k] = z;
    if (++k === N) k = 0;
    out[i] = x;
  }
  const fade = Math.min(out.length, 900);
  for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  const v = vel ** 1.3;
  for (let i = 0; i < out.length; i++) out[i] *= v * Math.min(1, i / 24);
  return out;
}

export const INSTRUMENTS = {
  // alaude: ordens duplas, corpo pequeno
  lute(f, dur, vel, rng) {
    const o = { t60: clamp(520 / f, 0.9, 3.2), bright: 0.62, pos: 0.14, release: 0.22 };
    const a = string(f * cents(1.6), dur, vel, rng, o);
    const b = string(f * cents(-1.6), dur, vel * 0.8, rng, o);
    mix(a, b, sec(0.004));
    return { l: a };
  },
  harp(f, dur, vel, rng) {
    return { l: string(f, dur + 0.15, vel, rng, { t60: clamp(1100 / f, 1.4, 5), bright: 0.5, pos: 0.32, release: 0.5 }) };
  },
  pizz(f, dur, vel, rng) {
    return { l: string(f, 0.4, vel, rng, { t60: clamp(130 / f, 0.35, 0.9), bright: 0.28, pos: 0.22, release: 0.2 }) };
  },
  /** Naipe de cordas: vozes desafinadas, vibrato que entra depois do ataque, brilho segue a dinamica. */
  strings(f, dur, vel, rng, o = {}) {
    const { voices = 5, detune = 8, attack = 0.11, release = 0.3, vib = 9, bright = 1, spread = 0.75, tremolo = 0, swell = 0.25 } = o;
    const a = Math.min(attack, dur * 0.45);
    const env = asr(dur, a, release, dur > 0.7 ? swell : 0);
    const l = buf(dur + release * 1.4);
    const r = new Float32Array(l.length);
    const tmp = new Float32Array(l.length);
    for (let v = 0; v < voices; v++) {
      const det = cents(voices === 1 ? 0 : ((v / (voices - 1)) * 2 - 1) * detune + rng.bi() * 1.5);
      const rate = 5.1 + rng() * 0.9;
      const vp = rng() * TAU;
      const late = rng() * 0.025;
      const pan = voices === 1 ? 0 : ((v * 2) % voices) / (voices - 1) * 2 - 1;
      tmp.fill(0);
      osc(tmp, 'bow',
        (t) => f * det * (1 + 0.00058 * vib * Math.sin(TAU * rate * t + vp) * clamp((t - 0.18) / 0.4, 0, 1) - 0.006 * Math.exp(-t * 40)),
        (t) => env(Math.max(0, t - late)) * (tremolo ? 0.55 + 0.45 * Math.sin(TAU * tremolo * t + vp) : 1), rng());
      const gl = Math.cos(((pan * spread + 1) * Math.PI) / 4);
      const gr = Math.sin(((pan * spread + 1) * Math.PI) / 4);
      for (let i = 0; i < l.length; i++) {
        l[i] += tmp[i] * gl;
        r[i] += tmp[i] * gr;
      }
    }
    // chiado do arco no ataque
    const nz = filt(white(l.length, rng), 'bp', 2600, 0.8);
    for (let i = 0; i < l.length; i++) {
      const t = i / SR;
      const e = env(t) * (0.05 + 0.22 * Math.exp(-t * 22)) * bright;
      l[i] += nz[i] * e;
      r[i] += nz[(i + 311) % l.length] * e;
    }
    const cut = (t) => f * 1.6 + (700 + 4600 * vel * env(t)) * bright;
    sweep(l, 'lp', cut, 0.75);
    sweep(r, 'lp', cut, 0.75);
    const g = (vel ** 1.2) / Math.sqrt(voices);
    return { l: scale(l, g), r: scale(r, g) };
  },
  /** Flauta de madeira: poucos harmonicos, sopro filtrado na altura da nota, "chiff" no ataque. */
  flute(f, dur, vel, rng) {
    const env = asr(dur, Math.min(0.055, dur * 0.3), 0.13, dur > 0.6 ? 0.2 : 0);
    const x = buf(dur + 0.2);
    const vp = rng() * TAU;
    const depth = (t) => clamp((t - 0.22) / 0.5, 0, 1);
    const vibr = (t) => Math.sin(TAU * 4.9 * t + vp) * depth(t);
    const pitch = (t) => f * (1 + 0.0032 * vibr(t) - 0.012 * Math.exp(-t * 55));
    [[1, 1], [2, 0.2 + 0.18 * vel], [3, 0.1 * vel + 0.03], [4, 0.035]].forEach(([h, a]) => {
      if (f * h < 15000) sine(x, (t) => pitch(t) * h, (t) => a * env(t) * (1 + 0.12 * vibr(t) * h ** 0.5), rng());
    });
    const br = filt(white(x.length, rng), 'bp', f * 1.02, 5);
    const air = filt(white(x.length, rng), 'bp', 3800, 0.7);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] += (br[i] * (0.32 + 1.1 * Math.exp(-t * 45)) + air[i] * (0.035 + 0.1 * Math.exp(-t * 60))) * env(t);
    }
    return { l: scale(x, vel ** 1.1) };
  },
  /** Coro: fonte glotal com muitas vozes; os formantes ficam no canal (nao dependem da altura). */
  choir(f, dur, vel, rng, o = {}) {
    const { voices = 6, attack = 0.32, release = 0.6 } = o;
    const env = asr(dur, Math.min(attack, dur * 0.5), release, 0.2);
    const l = buf(dur + release * 1.4);
    const r = new Float32Array(l.length);
    const tmp = new Float32Array(l.length);
    for (let v = 0; v < voices; v++) {
      const det = cents(rng.bi() * 13);
      const rate = 4.6 + rng() * 1.3;
      const vp = rng() * TAU;
      const d2 = rng() * TAU;
      tmp.fill(0);
      osc(tmp, 'glottal', (t) => f * det * (1 + 0.0055 * Math.sin(TAU * rate * t + vp) + 0.002 * Math.sin(TAU * 0.7 * t + d2)), (t) => env(t) * (1 + 0.1 * Math.sin(TAU * 0.9 * t + vp)), rng());
      const pan = (rng.bi() * 0.8 + 1) * (Math.PI / 4);
      for (let i = 0; i < l.length; i++) {
        l[i] += tmp[i] * Math.cos(pan);
        r[i] += tmp[i] * Math.sin(pan);
      }
    }
    const br = filt(white(l.length, rng), 'hp', 900, 0.7);
    for (let i = 0; i < l.length; i++) {
      const e = env(i / SR) * 0.1;
      l[i] += br[i] * e;
      r[i] += br[(i + 499) % l.length] * e;
    }
    const g = vel / Math.sqrt(voices);
    return { l: scale(l, g), r: scale(r, g) };
  },
  /** Metais: o brilho abre no ataque e acompanha a forca, com saturacao leve. */
  brass(f, dur, vel, rng, o = {}) {
    const { voices = 3, soft = 1, attack = 0.055 } = o;
    const x = buf(dur + 0.22);
    const env0 = asr(dur, Math.min(attack, dur * 0.4), 0.15, dur > 1 ? 0.18 : 0);
    const env = (t) => env0(t) * (0.82 + 0.3 * Math.exp(-t * 9));
    for (let v = 0; v < voices; v++) {
      const det = cents(((v / Math.max(1, voices - 1)) * 2 - 1) * 5);
      const vp = rng() * TAU;
      osc(x, 'brass', (t) => f * det * (1 - 0.018 * Math.exp(-t * 38) + 0.0025 * Math.sin(TAU * 5 * t + vp) * clamp((t - 0.35) / 0.4, 0, 1)), env, rng());
    }
    sweep(x, 'lp', (t) => f * 1.5 + f * (1.5 + 8 * vel) * env(t) * soft + 500 * vel * soft, 0.8);
    const k = 1.1 + vel;
    const g = 1.6 / voices;
    for (let i = 0; i < x.length; i++) x[i] = (Math.tanh(x[i] * g * k) / k) * vel ** 1.1;
    return { l: x };
  },
  /** Sino: parciais inarmonicos classicos (hum, prima, terca menor, quinta, nominal...). */
  bell(f, dur, vel, rng, o = {}) {
    const t60 = o.t60 ?? 4.5;
    const x = buf(t60 * 0.9);
    for (const [r, a, d] of [[0.5, 0.35, 1], [1, 1, 0.8], [1.19, 0.5, 0.6], [1.5, 0.35, 0.5], [2, 0.7, 0.42], [2.51, 0.3, 0.3], [2.66, 0.22, 0.25], [3.01, 0.25, 0.2], [4.1, 0.15, 0.13], [5.4, 0.1, 0.08]]) {
      if (f * r > 16000) continue;
      sine(x, () => f * r * (1 + rng.bi() * 0.0004), (t) => a * Math.exp((-6.9 * t) / (t60 * d)) * Math.min(1, t * 700), rng());
    }
    return { l: scale(x, vel * 0.4) };
  },
};

// ---------- percussao ----------
const membrane = (x, f, drop, modes, vel, rng) => {
  for (const [r, a, d] of modes) {
    const det = 1 + rng.bi() * 0.008;
    sine(x, (t) => f * r * det * (1 + drop * Math.exp(-t * 28)), (t) => a * Math.exp(-t / d) * Math.min(1, t * 900), 0.02);
  }
};
const burst = (x, rng, type, f, q, amp, decay, at = 0) => {
  const n = filt(white(Math.min(x.length, sec(decay * 7)), rng), type, f, q);
  const k = sec(at) - 1;
  for (let i = 0; i < n.length && i + k < x.length; i++) if (i + k >= 0) x[i + k] += n[i] * amp * Math.exp(-i / (decay * SR)) * Math.min(1, i / 20);
};
export const DRUMS = {
  taiko(vel, rng, tune = 1) {
    const x = buf(1.5);
    // fundamental em 76 Hz e modos altos fortes: precisa soar tambem em caixas pequenas
    membrane(x, 76 * tune, 0.5 * vel, [[1, 0.8, 0.3], [1.59, 0.62, 0.2], [2.14, 0.45, 0.14], [2.65, 0.3, 0.1], [3.6, 0.2, 0.06], [4.8, 0.12, 0.04]], vel, rng);
    burst(x, rng, 'bp', 650, 0.7, 2 * vel, 0.016);
    burst(x, rng, 'bp', 2600, 0.7, 1.8 * vel, 0.009);
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.5 * vel) * 0.85;
    return x;
  },
  taikoHi(vel, rng) {
    return DRUMS.taiko(vel, rng, 1.75);
  },
  // tambor de moldura: grave (dum) e borda (tek)
  dum(vel, rng) {
    const x = buf(0.8);
    membrane(x, 98, 0.25, [[1, 1, 0.16], [1.59, 0.4, 0.09], [2.3, 0.22, 0.06], [3.1, 0.12, 0.04]], vel, rng);
    burst(x, rng, 'bp', 1300, 0.7, 0.55 * vel, 0.009);
    return scale(x, vel * 0.7);
  },
  tek(vel, rng) {
    const x = buf(0.35);
    membrane(x, 310, 0.08, [[1, 0.5, 0.045], [1.62, 0.5, 0.035], [2.4, 0.4, 0.025]], vel, rng);
    burst(x, rng, 'bp', 3300, 0.9, 0.9, 0.014);
    return scale(x, vel * 0.6);
  },
  // caixa de guerra com bordao
  snare(vel, rng) {
    const x = buf(0.5);
    membrane(x, 185, 0.2, [[1, 0.7, 0.07], [1.6, 0.4, 0.05], [2.3, 0.2, 0.03]], vel, rng);
    burst(x, rng, 'hp', 1500, 0.7, 0.55, 0.055);
    burst(x, rng, 'bp', 3200, 0.8, 0.7, 0.02);
    return scale(x, vel * 0.7);
  },
  tamb(vel, rng) {
    const x = buf(0.4);
    for (let k = 0; k < 14; k++) {
      const t0 = rng() ** 2 * 0.05;
      const f = rng.range(4200, 10500);
      const d = rng.range(0.02, 0.075);
      sine(x, () => f, (t) => (t < t0 ? 0 : 0.12 * Math.exp((t0 - t) / d)), rng());
    }
    burst(x, rng, 'hp', 5500, 0.7, 0.35, 0.03);
    return scale(x, vel);
  },
  // placa de metal batida, para a guerra
  anvil(vel, rng) {
    const x = buf(0.9);
    for (const [f, a, d] of [[830, 0.5, 0.12], [1490, 0.6, 0.2], [2310, 0.7, 0.16], [3650, 0.5, 0.1], [5120, 0.35, 0.07], [7400, 0.2, 0.04]])
      sine(x, () => f, (t) => a * Math.exp(-t / d), rng());
    burst(x, rng, 'hp', 3000, 0.7, 0.5, 0.006);
    return scale(x, vel * 0.35);
  },
  // prato em crescendo: termina exatamente no tempo marcado (o evento comeca antes)
  swell(vel, rng, _t, dur = 2) {
    const x = buf(dur + 1.6);
    const n = filt(white(x.length, rng), 'hp', 2600, 0.6);
    filt(n, 'peak', 6200, 1, 5);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] = n[i] * vel * 0.5 * (t < dur ? (t / dur) ** 2.6 : Math.exp((dur - t) / 0.42));
    }
    return x;
  },
};
const cache = new Map();
/** Toque de percussao: 4 variacoes por intensidade, reaproveitadas. */
export function drumHit(name, vel, rng, dur) {
  const v = Math.max(0.1, Math.round(vel * 10) / 10);
  const key = `${name}|${v}|${Math.floor(rng() * 4)}|${dur || 0}`;
  if (!cache.has(key)) cache.set(key, DRUMS[name](v, rngOf(key), 1, dur));
  return cache.get(key);
}
