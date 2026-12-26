// Efeitos: cada um e montado em camadas (transiente + corpo + cauda) e sai em mono 44100 Hz.
// `volume` (dB) equilibra o que o jogador ouve; o arquivo em si e sempre normalizado no mesmo pico.
import { SR, TAU, buf, sec, sine, osc, filt, sweep, white, formants, VOWELS, mix, scale, tail, clamp, lerp, midiHz, peakOf, db } from './dsp.mjs';
import { INSTRUMENTS, DRUMS } from './instruments.mjs';

const exp = (t, d) => (t < 0 ? 0 : Math.exp(-t / d));
/** Ruido filtrado com ataque/decaimento; f pode varrer de f a f2. */
function hiss(out, rng, at, dur, { type = 'bp', f = 2000, f2 = f, q = 0.8, a = 0.002, d = dur / 4, amp = 1, shape = null }) {
  const x = white(sec(dur), rng);
  if (f2 === f) filt(x, type, f, q);
  else sweep(x, type, (t) => f * (f2 / f) ** clamp(t / dur, 0, 1), q);
  const n = x.length;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    x[i] *= amp * (shape ? shape(t / dur) : Math.min(1, t / a) * exp(t - a, d)) * Math.min(1, (n - i) / 200);
  }
  return mix(out, x, at * SR);
}
/** Corpo ressonante: parciais [freq, amp, decaimento]. */
function body(out, rng, at, partials, amp = 1, bend = 0) {
  const long = Math.max(...partials.map((p) => p[2])) * 7;
  const x = buf(long);
  for (const [f, a, d] of partials) if (f < 18000) {
    const k = 1 + rng.bi() * 0.012;
    sine(x, (t) => f * k * (1 + bend * Math.exp(-t * 35)), (t) => a * exp(t, d) * Math.min(1, t * 2500), rng() * 0.1);
  }
  return mix(out, x, at * SR, amp);
}
const note = (out, inst, p, at, dur, vel, rng, gain = 1, opt = {}) => {
  const r = INSTRUMENTS[inst](midiHz(p), dur, vel, rng, opt);
  mix(out, r.l, at * SR, gain * (r.r ? 0.7 : 1));
  if (r.r) mix(out, r.r, at * SR, gain * 0.7);
};
/** Voz humana estilizada: fonte glotal com contorno de altura e formantes. */
function voice(out, rng, at, dur, f0, { to = f0, vowel = 'ah', amp = 1, breath = 0.25, rough = 0, a = 0.06, r = 0.15 }) {
  const x = buf(dur);
  const j1 = rng() * TAU;
  const env = (t) => Math.min(1, t / a) * Math.min(1, Math.max(0, (dur - t) / r));
  osc(x, 'glottal', (t) => f0 * (to / f0) ** (t / dur) * (1 + 0.02 * Math.sin(TAU * 5.5 * t + j1) + rough * 0.05 * Math.sin(TAU * 47 * t)), (t) => env(t) * (1 - rough * 0.5 * (0.5 + 0.5 * Math.sin(TAU * 31 * t))), rng());
  const n = white(x.length, rng);
  for (let i = 0; i < x.length; i++) x[i] += n[i] * breath * env(i / SR);
  const k = rng.range(0.92, 1.12);
  formants(x, VOWELS[vowel].map(([f, b, g]) => [f * k, b * 1.2, g]), 0.05);
  return mix(out, x, at * SR, amp);
}
const wood = (f, amp = 1, d = 0.03) => [[f, amp, d], [f * 1.83, amp * 0.6, d * 0.7], [f * 2.71, amp * 0.4, d * 0.5], [f * 4.1, amp * 0.2, d * 0.3]];
// placa de aco: razoes de barra livre, levemente batidas entre si
const steel = (f, amp = 1, d = 0.25) => [[f, amp * 0.5, d], [f * 1.007, amp * 0.4, d * 0.9], [f * 1.93, amp * 0.8, d * 0.8], [f * 2.76, amp, d * 0.65], [f * 3.41, amp * 0.6, d * 0.5], [f * 5.4, amp * 0.6, d * 0.35], [f * 7.1, amp * 0.35, d * 0.22], [f * 8.93, amp * 0.3, d * 0.15]];
const thud = (out, rng, at, f, d, amp) => {
  // harmonicos e ruido medio para o golpe existir em alto-falantes que nao reproduzem o grave
  body(out, rng, at, [[f, 0.8, d], [f * 1.6, 0.5, d * 0.7], [f * 2.3, 0.35, d * 0.55], [f * 3.4, 0.22, d * 0.4]], amp, 0.6);
  hiss(out, rng, at, d * 2, { f: Math.min(900, f * 7), q: 0.5, amp: amp * 1.3, a: 0.001, d: d * 0.3 });
};
/** Muitos pequenos impactos (cascalho, estilhacos, moedas). */
const grains = (rng, count, from, to, fn, curve = 1.6) => {
  for (let i = 0; i < count; i++) fn(from + (to - from) * rng() ** curve, 1 - (i / count) * 0.6);
};
const hoof = (out, rng, at, amp) => {
  thud(out, rng, at, rng.range(95, 120), 0.028, amp * 0.8);
  body(out, rng, at, wood(rng.range(420, 560), 0.8, 0.016), amp);
  hiss(out, rng, at, 0.07, { f: rng.range(1500, 2300), amp: amp * 0.7, d: 0.014 });
};
const boot = (out, rng, at, amp) => {
  thud(out, rng, at, rng.range(85, 110), 0.022, amp * 0.55);
  hiss(out, rng, at, 0.1, { f: rng.range(800, 1200), q: 0.5, amp: amp * 1.3, a: 0.005, d: 0.02 });
  grains(rng, 9, at + 0.004, at + 0.1, (t, k) => hiss(out, rng, t, 0.012, { f: rng.range(2200, 5000), q: 1.5, amp: amp * 1.5 * k * rng(), d: 0.003 }));
};
const jingle = (out, rng, at, amp, n = 6) => grains(rng, n, at, at + 0.09, (t, k) => body(out, rng, t, [[rng.range(3200, 7800), 0.2 * k, 0.025], [rng.range(6000, 11000), 0.1 * k, 0.015]], amp));
const coin = (out, rng, at, amp) => {
  const f = rng.range(3100, 4600);
  body(out, rng, at, [[f, 0.6, 0.07], [f * 1.51, 0.5, 0.05], [f * 2.27, 0.45, 0.035], [f * 3.1, 0.2, 0.02]], amp);
  hiss(out, rng, at, 0.01, { type: 'hp', f: 6000, amp: amp * 0.3, d: 0.002 });
};

const D = {
  click: { n: 3, volume: -9, make(rng, v) {
    const x = buf(0.09);
    hiss(x, rng, 0, 0.012, { f: 3800, amp: 0.7, d: 0.002, a: 0.0004 });
    body(x, rng, 0, wood([880, 960, 820][v], 1, 0.011));
    return x;
  } },
  hover: { n: 2, volume: -20, make(rng, v) {
    const x = buf(0.06);
    hiss(x, rng, 0, 0.02, { f: 2600, q: 1.2, amp: 0.4, a: 0.002, d: 0.004 });
    body(x, rng, 0, wood([1350, 1480][v], 0.7, 0.008));
    return x;
  } },
  open: { n: 2, volume: -10, make(rng) {
    const x = buf(0.42);
    hiss(x, rng, 0, 0.26, { f: 700, f2: 3400, q: 0.9, amp: 0.5, shape: (u) => Math.sin(Math.PI * u) ** 1.5 });
    body(x, rng, 0.015, wood(310, 0.9, 0.028));
    body(x, rng, 0.17, wood(520, 0.6, 0.02));
    return tail(x, 0.15, 0.35);
  } },
  close: { n: 2, volume: -10, make(rng) {
    const x = buf(0.36);
    hiss(x, rng, 0, 0.18, { f: 3000, f2: 600, q: 0.9, amp: 0.45, shape: (u) => Math.sin(Math.PI * u) ** 1.5 });
    body(x, rng, 0.13, wood(230, 1.1, 0.035));
    thud(x, rng, 0.13, 120, 0.03, 0.5);
    return tail(x, 0.15, 0.35);
  } },
  build: { n: 3, volume: -4, make(rng, v) {
    const x = buf(1.1);
    [0, 0.27, [0.56, 0.5, 0.62][v]].forEach((t, i) => {
      const a = [0.75, 0.85, 1][i];
      body(x, rng, t, wood(rng.range(330, 380), 0.9, 0.045), a);
      body(x, rng, t, steel(rng.range(1250, 1500), 0.22, 0.05), a);
      hiss(x, rng, t, 0.03, { f: 3000, amp: a * 0.7, d: 0.004, a: 0.0005 });
      thud(x, rng, t, 105, 0.045, a * 0.6);
    });
    grains(rng, 10, 0.66, 0.95, (t, k) => body(x, rng, t, wood(rng.range(500, 1300), 0.12 * k, 0.012)));
    return tail(x, 0.18, 0.5);
  } },
  coins: { n: 3, volume: -8, make(rng, v) {
    const x = buf(0.75);
    const times = [[0, 0.06, 0.11, 0.19, 0.24, 0.33], [0, 0.045, 0.13, 0.17, 0.28], [0, 0.07, 0.1, 0.15, 0.21, 0.26, 0.37]][v];
    times.forEach((t, i) => coin(x, rng, t, 1 - i * 0.09));
    hiss(x, rng, 0.02, 0.3, { type: 'hp', f: 5200, amp: 0.07, a: 0.03, d: 0.08 });
    return tail(x, 0.12, 0.4);
  } },
  recruit: { n: 2, volume: -6, make(rng, v) {
    const x = buf(1.5);
    // espada sai da bainha, tambor e um toque curto de trompa
    hiss(x, rng, 0, 0.3, { f: 2200, f2: 7500, q: 2.2, amp: 0.55, shape: (u) => u ** 1.6 * Math.min(1, (1 - u) * 12) });
    body(x, rng, 0.27, steel(1720, 0.3, 0.22));
    mix(x, DRUMS.dum(0.9, rng), sec(0.3), 0.9);
    mix(x, DRUMS.dum(1, rng), sec(0.5), 1);
    note(x, 'brass', v ? 57 : 62, 0.5, 0.55, 0.6, rng, 0.6, { soft: 0.6 });
    note(x, 'brass', v ? 50 : 57, 0.5, 0.55, 0.6, rng, 0.5, { soft: 0.6 });
    return tail(x, 0.25, 0.9);
  } },
  step: { n: 3, volume: -15, make(rng) {
    const x = buf(0.16);
    boot(x, rng, 0, 1);
    return x;
  } },
  march: { n: 2, volume: -8, make(rng) {
    const x = buf(1.35);
    for (let s = 0; s < 3; s++) for (let k = 0; k < 7; k++) {
      const t = s * 0.42 + rng() * 0.045;
      boot(x, rng, t, rng.range(0.3, 0.6));
      if (k < 3) jingle(x, rng, t + 0.01, 0.4, 4);
    }
    return tail(x, 0.15, 0.5);
  } },
  horse: { n: 3, volume: -7, make(rng, v) {
    const x = buf(1.15);
    const beat = [0.44, 0.4, 0.48][v];
    for (let s = 0; s < 2; s++) [[0, 0.7], [0.27, 0.8], [0.5, 1]].forEach(([u, a]) => hoof(x, rng, s * beat + u * beat * 0.8 + rng() * 0.01, a));
    jingle(x, rng, 0.05, 0.3);
    jingle(x, rng, beat + 0.05, 0.3);
    return tail(x, 0.12, 0.4);
  } },
  sword: { n: 3, volume: -6, make(rng, v) {
    const x = buf(0.9);
    const f = [1180, 1390, 1040][v];
    hiss(x, rng, 0, 0.02, { type: 'hp', f: 3500, amp: 1, a: 0.0003, d: 0.004 });
    body(x, rng, 0, steel(f, 0.5, 0.17));
    body(x, rng, 0.004, steel(f * 1.27, 0.35, 0.12));
    if (v !== 1) hiss(x, rng, 0.03, 0.2, { f: 4200, f2: 7600, q: 3, amp: 0.4, a: 0.01, d: 0.05 });
    thud(x, rng, 0, 190, 0.02, 0.35);
    return tail(x, 0.18, 0.6);
  } },
  shield: { n: 3, volume: -6, make(rng, v) {
    const x = buf(0.5);
    const f = [185, 210, 168][v];
    thud(x, rng, 0, f * 0.6, 0.05, 0.9);
    body(x, rng, 0, wood(f * 1.7, 0.9, 0.05));
    body(x, rng, 0.001, steel(980 + v * 90, 0.22, 0.08));
    hiss(x, rng, 0, 0.05, { f: 1800, amp: 0.9, d: 0.007, a: 0.0005 });
    return tail(x, 0.16, 0.45);
  } },
  arrow: { n: 3, volume: -9, make(rng, v) {
    const x = buf(0.62);
    const hit = [0.27, 0.23, 0.31][v];
    hiss(x, rng, 0, hit, { f: 3600, f2: 1500, q: 2.4, amp: 0.55, shape: (u) => u ** 1.8 });
    thud(x, rng, hit, 150, 0.022, 0.8);
    body(x, rng, hit, wood(640 + v * 60, 0.8, 0.022));
    hiss(x, rng, hit, 0.03, { f: 2700, amp: 0.8, d: 0.004, a: 0.0004 });
    // haste vibrando
    const vib = buf(0.25);
    sine(vib, () => 92 + v * 9, (t) => 0.35 * exp(t, 0.05) * (0.5 + 0.5 * Math.sin(TAU * 38 * t)), 0);
    mix(x, vib, sec(hit + 0.004));
    return tail(x, 0.1, 0.3);
  } },
  bow: { n: 3, volume: -9, make(rng, v) {
    const x = buf(0.45);
    for (let i = 0; i < 5; i++) hiss(x, rng, i * 0.022 + rng() * 0.01, 0.02, { f: rng.range(700, 1300), q: 6, amp: 0.35, d: 0.004 });
    const at = 0.13;
    note(x, 'pizz', 45 + v * 2, at, 0.2, 0.95, rng, 1.1);
    hiss(x, rng, at, 0.18, { f: 1700, f2: 900, q: 1, amp: 0.5, a: 0.004, d: 0.04 });
    body(x, rng, at, wood(410, 0.5, 0.018));
    return tail(x, 0.08, 0.3);
  } },
  catapult: { n: 2, volume: -3, make(rng) {
    const x = buf(1.7);
    // corda e madeira rangendo sob tensao
    for (let i = 0; i < 16; i++) hiss(x, rng, i * 0.026 * (1 + rng() * 0.3), 0.03, { f: lerp(420, 760, i / 16) * rng.range(0.95, 1.05), q: 9, amp: 0.7, d: 0.007 });
    const at = 0.55;
    thud(x, rng, at, 68, 0.12, 1.2);
    body(x, rng, at, wood(150, 1, 0.09));
    body(x, rng, at + 0.012, wood(370, 0.6, 0.04));
    hiss(x, rng, at, 0.03, { f: 1900, amp: 0.9, d: 0.006, a: 0.0005 });
    hiss(x, rng, at + 0.03, 0.75, { f: 1100, f2: 330, q: 1.4, amp: 0.8, shape: (u) => Math.sin(Math.PI * u ** 0.5) });
    body(x, rng, at + 0.21, wood(190, 0.35, 0.05));
    return tail(x, 0.2, 0.8);
  } },
  wall_hit: { n: 3, volume: -2, make(rng, v) {
    const x = buf(1.2);
    thud(x, rng, 0, [58, 66, 52][v], 0.12, 1.2);
    hiss(x, rng, 0, 0.35, { f: 1100, f2: 420, q: 0.5, amp: 2.2, a: 0.001, d: 0.06 });
    body(x, rng, 0, [[172, 0.7, 0.07], [291, 0.6, 0.05], [447, 0.4, 0.035]]);
    hiss(x, rng, 0, 0.03, { f: 2800, amp: 0.8, d: 0.005, a: 0.0004 });
    grains(rng, 34, 0.04, 0.95, (t, k) => hiss(x, rng, t, 0.03, { f: rng.range(600, 3200), q: 3, amp: 1.3 * k * rng(), d: 0.007 }));
    return tail(x, 0.25, 0.9);
  } },
  gate_break: { n: 1, volume: 0, make(rng) {
    const x = buf(2);
    thud(x, rng, 0, 48, 0.2, 1.4);
    for (let i = 0; i < 9; i++) {
      const t = [0, 0.018, 0.05, 0.09, 0.16, 0.24, 0.36, 0.52, 0.7][i];
      const a = 1 - i * 0.08;
      hiss(x, rng, t, 0.05, { f: rng.range(900, 2600), amp: a, d: 0.009, a: 0.0005 });
      body(x, rng, t, wood(rng.range(160, 460), 0.9, 0.05), a);
    }
    body(x, rng, 0.03, steel(540, 0.3, 0.3));
    hiss(x, rng, 0.02, 1.2, { type: 'lp', f: 1500, f2: 300, amp: 0.7, a: 0.02, d: 0.25 });
    thud(x, rng, 0.62, 60, 0.15, 0.9);
    grains(rng, 46, 0.1, 1.6, (t, k) => body(x, rng, t, wood(rng.range(350, 1500), 0.28 * k * rng(), 0.014)));
    return tail(x, 0.28, 1.3);
  } },
  explosion: { n: 2, volume: 0, make(rng, v) {
    const x = buf(2.2);
    body(x, rng, 0, [[v ? 46 : 52, 1, 0.35], [v ? 83 : 92, 0.8, 0.24], [v ? 137 : 151, 0.5, 0.15]], 0.9, 1.3);
    hiss(x, rng, 0, 1.9, { type: 'lp', f: 5200, f2: 260, amp: 2.4, a: 0.003, d: 0.34 });
    hiss(x, rng, 0, 0.06, { type: 'hp', f: 1800, amp: 0.9, a: 0.0005, d: 0.012 });
    grains(rng, 40, 0.12, 1.5, (t, k) => hiss(x, rng, t, 0.03, { f: rng.range(900, 4200), q: 2, amp: 0.4 * k * rng(), d: 0.006 }));
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 1.3);
    return tail(x, 0.25, 1.5);
  } },
  horn: { n: 2, volume: -3, make(rng, v) {
    const x = buf(2.5);
    const [a, b] = v ? [45, 52] : [50, 57];
    for (const [d, g] of [[0, 1], [0.05, 0.6]]) {
      note(x, 'brass', a, d, 0.6, 0.75, rng, g, { soft: 0.75, attack: 0.09 });
      note(x, 'brass', b, 0.62 + d, 1.4, 0.95, rng, g, { soft: 0.8, attack: 0.07 });
    }
    return tail(filt(x, 'peak', 750, 1, 4), 0.4, 2);
  } },
  drum: { n: 3, volume: -4, make(rng, v) {
    return tail(DRUMS.taiko([1, 0.9, 1][v], rng, [1, 1.08, 0.94][v]), 0.2, 0.9);
  } },
  crowd_cheer: { n: 2, volume: -7, make(rng) {
    const x = buf(3);
    for (let i = 0; i < 44; i++) {
      const f = rng() < 0.72 ? rng.range(125, 230) : rng.range(240, 380);
      const at = rng() ** 1.5 * 0.7;
      voice(x, rng, at, rng.range(1.1, 2.2), f, { to: f * rng.range(1.05, 1.45), vowel: rng.pick(['ah', 'eh', 'oh', 'ah']), amp: rng.range(0.3, 1), breath: 0.4, rough: rng() * 0.7, r: 0.6 });
    }
    hiss(x, rng, 0, 2.9, { f: 1300, q: 0.5, amp: 1.3, shape: (u) => Math.min(1, u * 7) * (1 - u) ** 1.3 });
    return tail(x, 0.3, 1.2);
  } },
  crowd_panic: { n: 2, volume: -7, make(rng) {
    const x = buf(3);
    for (let i = 0; i < 38; i++) {
      const f = rng() < 0.45 ? rng.range(200, 330) : rng.range(420, 780);
      voice(x, rng, rng() * 1.9, rng.range(0.35, 1), f * 1.15, { to: f * rng.range(0.6, 0.95), vowel: rng.pick(['ah', 'eh', 'ah']), amp: rng.range(0.25, 0.9), breath: 0.5, rough: rng(), a: 0.03, r: 0.25 });
    }
    for (let i = 0; i < 26; i++) boot(x, rng, rng() * 2.6, rng.range(0.5, 1.4));
    hiss(x, rng, 0, 2.9, { f: 1700, q: 0.5, amp: 0.8, shape: (u) => Math.min(1, u * 9) * (1 - u) });
    return tail(x, 0.3, 1.1);
  } },
  error: { n: 1, volume: -9, make(rng) {
    const x = buf(0.6);
    note(x, 'lute', 46, 0, 0.12, 0.8, rng, 1);
    note(x, 'lute', 45, 0.13, 0.3, 0.8, rng, 1);
    thud(x, rng, 0, 110, 0.03, 0.5);
    thud(x, rng, 0.13, 98, 0.04, 0.5);
    return tail(x, 0.12, 0.4);
  } },
  notify: { n: 1, volume: -9, make(rng) {
    const x = buf(1.3);
    note(x, 'harp', 74, 0, 0.5, 0.7, rng, 0.9);
    note(x, 'harp', 81, 0.11, 0.8, 0.8, rng, 1);
    note(x, 'bell', 81, 0.11, 1, 0.5, rng, 0.9, { t60: 1.3 });
    return tail(x, 0.25, 1);
  } },
  chat: { n: 2, volume: -13, make(rng, v) {
    const x = buf(0.45);
    note(x, 'pizz', 69 + v * 2, 0, 0.2, 0.7, rng, 1);
    body(x, rng, 0, wood(1100, 0.25, 0.01));
    return tail(x, 0.15, 0.4);
  } },
  turn_start: { n: 1, volume: -6, make(rng) {
    const x = buf(2.2);
    // o motivo do reino em miniatura: re, salto para la
    mix(x, DRUMS.taiko(0.8, rng), 0, 0.7);
    note(x, 'brass', 50, 0.02, 0.35, 0.6, rng, 0.9, { soft: 0.65 });
    note(x, 'brass', 57, 0.38, 1.1, 0.75, rng, 1, { soft: 0.7 });
    note(x, 'brass', 62, 0.38, 1.1, 0.6, rng, 0.6, { soft: 0.65 });
    note(x, 'bell', 74, 0.38, 1.5, 0.5, rng, 0.5, { t60: 2 });
    return tail(x, 0.35, 1.6);
  } },
  magic: { n: 2, volume: -7, make(rng, v) {
    const x = buf(1.7);
    const base = v ? 76 : 74;
    [0, 3, 7, 10, 12, 15, 19, 24].forEach((iv, i) => note(x, 'bell', base + iv, i * 0.065, 1, 0.5 + i * 0.05, rng, 0.5, { t60: 1.5 }));
    hiss(x, rng, 0, 1, { f: 900, f2: 8200, q: 2.5, amp: 0.5, shape: (u) => Math.sin(Math.PI * u ** 0.7) });
    const s = buf(1.2);
    for (const k of [1, 1.5, 2.01]) sine(s, (t) => 220 * k * 2 ** (t * 1.1), (t) => 0.22 * Math.sin((Math.PI * t) / 1.2) * (0.7 + 0.3 * Math.sin(TAU * 13 * t)), rng());
    mix(x, s, 0);
    return tail(x, 0.45, 1.8, { damp: 8000 });
  } },
  dragon: { n: 2, volume: -1, make(rng, v) {
    const dur = 2.3;
    const x = buf(dur);
    const env = (t) => Math.min(1, t / 0.14) * Math.min(1, Math.max(0, (dur - t) / 0.9)) ** 1.2;
    const f = (t) => (v ? 64 : 74) * (1 + 0.55 * Math.sin(Math.PI * clamp(t / 0.9, 0, 1)) - 0.22 * (t / dur));
    const jit = white(256, rng);
    const j = (t) => 1 + 0.09 * jit[Math.floor(t * 90) % 256];
    for (const k of [1, 1.498, 0.502, 2.03]) osc(x, 'saw', (t) => f(t) * k * j(t + k), (t) => env(t) * 0.5, rng());
    const n = white(x.length, rng);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] = (x[i] + n[i] * 0.7 * env(t)) * (0.55 + 0.45 * Math.sin(TAU * 27 * t + 3 * Math.sin(TAU * 3.1 * t)));
    }
    const dry = x.slice();
    formants(x, [[310, 130, 1], [720, 190, 0.9], [1450, 300, 0.55], [2900, 700, 0.35]], 0.12);
    filt(dry, 'lp', 150, 0.8);
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh((x[i] * 2.2 + dry[i] * 0.7) * 1.3);
    return tail(x, 0.35, 2);
  } },
  death: { n: 3, volume: -9, make(rng, v) {
    const x = buf(1);
    const f = [165, 140, 190][v];
    voice(x, rng, 0, 0.36, f * 1.25, { to: f * 0.62, vowel: ['ah', 'oh', 'eh'][v], amp: 1.6, breath: 0.45, rough: 0.5, a: 0.015, r: 0.2 });
    thud(x, rng, 0.46, 78, 0.06, 0.9);
    hiss(x, rng, 0.46, 0.2, { f: 700, q: 0.6, amp: 0.5, d: 0.04 });
    jingle(x, rng, 0.47, 0.7, 7);
    thud(x, rng, 0.58, 95, 0.035, 0.4);
    return tail(x, 0.14, 0.5);
  } },
  page: { n: 3, volume: -11, make(rng) {
    const x = buf(0.42);
    hiss(x, rng, 0, 0.36, { f: 2400, f2: 5200, q: 0.7, amp: 0.45, shape: (u) => Math.sin(Math.PI * u) ** 2 });
    grains(rng, 38, 0.02, 0.36, (t) => hiss(x, rng, t, 0.012, { f: rng.range(2500, 8500), q: 1.4, amp: 0.6 * rng(), d: 0.002, a: 0.0004 }), 1);
    return x;
  } },
  treaty: { n: 1, volume: -6, make(rng) {
    const x = buf(2.5);
    // pena arranhando o pergaminho, lacre e acorde aberto
    for (let i = 0; i < 7; i++) hiss(x, rng, i * 0.085, 0.07, { f: rng.range(3600, 5600), q: 2, amp: 0.3, shape: (u) => Math.sin(Math.PI * u) });
    thud(x, rng, 0.68, 100, 0.06, 0.9);
    body(x, rng, 0.68, wood(260, 0.6, 0.04));
    [55, 62, 67, 71, 74, 79].forEach((p, i) => note(x, 'harp', p, 0.82 + i * 0.05, 1.2, 0.7, rng, 0.75));
    note(x, 'bell', 79, 1.1, 1.2, 0.4, rng, 0.5, { t60: 1.8 });
    return tail(x, 0.35, 1.5);
  } },
  betrayal: { n: 1, volume: -4, make(rng) {
    const x = buf(2.5);
    hiss(x, rng, 0, 0.22, { f: 2600, f2: 8200, q: 2.6, amp: 0.7, shape: (u) => u ** 1.5 * Math.min(1, (1 - u) * 14) });
    body(x, rng, 0.2, steel(1560, 0.4, 0.3));
    mix(x, DRUMS.taiko(1, rng, 0.85), sec(0.24), 1);
    // re, mi bemol, la, si bemol: segundas menores em tremolo
    for (const p of [50, 51, 57, 58, 63]) note(x, 'strings', p, 0.24, 1.5, 0.9, rng, 0.6, { voices: 3, attack: 0.02, tremolo: 11, release: 0.5 });
    return tail(x, 0.35, 1.8);
  } },
  thunder: { n: 2, volume: -4, make(rng, v) {
    const x = buf(3.6);
    if (v === 0) for (const t of [0, 0.03, 0.08, 0.15]) hiss(x, rng, t, 0.3, { type: 'lp', f: 6500, f2: 700, amp: 1.1 - t * 3, a: 0.001, d: 0.045 });
    const n = filt(filt(white(x.length, rng), 'lp', 190, 0.7), 'lp', 420, 0.7);
    const hits = Array.from({ length: 9 }, () => [rng() * 2.2, rng.range(0.4, 1)]);
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      let e = 0;
      for (const [at, a] of hits) if (t > at) e += a * Math.min(1, (t - at) / 0.05) * exp(t - at, 0.38);
      x[i] += n[i] * e * 5 * Math.min(1, (3.6 - t) / 0.8);
    }
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i]);
    return tail(x, 0.3, 2);
  } },
};
export const SFX_IDS = Object.keys(D);
export const SFX_INFO = Object.fromEntries(SFX_IDS.map((id) => [id, { n: D[id].n, volume: D[id].volume }]));
export const SFX_PEAK = -2;

/** Renderiza uma variacao: tira DC, apara silencio, normaliza o pico e fecha com um fade curto. */
export function makeSfx(id, v, rng) {
  let x = filt(D[id].make(rng, v), 'hp', 28, 0.7);
  const p = peakOf(x);
  let a = 0;
  let b = x.length - 1;
  while (Math.abs(x[a]) < p * 0.004) a++;
  while (Math.abs(x[b]) < p * 0.0012) b--;
  x = x.slice(Math.max(0, a - 30), b + 1);
  const f = Math.min(x.length >> 2, sec(0.03));
  for (let i = 0; i < f; i++) x[x.length - 1 - i] *= (i / f) ** 2;
  for (let i = 0; i < 24; i++) x[i] *= i / 24;
  return scale(x, db(SFX_PEAK) / peakOf(x));
}
