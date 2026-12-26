// Notacao musical compacta, harmonia e renderizacao de partituras em loop perfeito.
import { SR, db, toDb, rngOf, midiHz, mix, scale, filt, formants, VOWELS, reverb, limit, activeLevel, halve, rmsOf } from './dsp.mjs';
import { INSTRUMENTS, drumHit } from './instruments.mjs';

const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])([#b]*)(-?\d)$/.exec(name);
  if (!m) throw new Error(`nota invalida: ${name}`);
  let p = PC[m[1]] + (Number(m[3]) + 1) * 12;
  for (const c of m[2]) p += c === '#' ? 1 : -1;
  return p;
}
export function chord(sym) {
  const m = /^([A-G][#b]?)(m|sus4|sus2|5|)$/.exec(sym);
  if (!m) throw new Error(`acorde invalido: ${sym}`);
  const root = midi(`${m[1]}0`) % 12;
  const iv = { m: [0, 3, 7], '': [0, 4, 7], sus4: [0, 5, 7], sus2: [0, 2, 7], 5: [0, 7, 7] }[m[2]];
  return { sym, root, pcs: [...new Set(iv.map((i) => (root + i) % 12))], iv };
}

/** Partitura em construcao: `S.line(...)`, `S.pad(...)`, `S.drums(...)`... Tempos em semininimas. */
export class Score {
  constructor(name, { bpm, meter, bars, scale: names, target, t60 = 2.2, wet = 1, mono = false, damp = 5200, ceiling = -1.5 }) {
    Object.assign(this, { name, bpm, meter, bars, target, t60, wet, mono, damp, ceiling, beats: meter * bars, tracks: [], chords: new Map() });
    this.scale = new Set(names.split(' ').map((n) => midi(`${n}0`) % 12));
    // comprimento par em amostras: a reducao para 22050 Hz continua exata
    this.length = Math.round((this.beats * 60 * SR) / bpm / 2) * 2;
  }
  get beatSec() {
    return this.length / SR / this.beats;
  }
  track(name, inst, opts) {
    const t = { name, inst, level: -24, pan: 0, send: 0.25, eq: [], opt: {}, human: 0.008, ...opts, events: [] };
    this.tracks.push(t);
    return t;
  }
  /** Progressao: "Dm C G Dm" a partir do compasso `bar` (1 acorde por compasso; "F/C" divide o compasso). */
  harmony(bar, text) {
    text.trim().split(/\s+/).forEach((s, i) => this.chords.set(bar + i, s.split('/').map(chord)));
    return this;
  }
  chordAt(beat) {
    const list = this.chords.get(Math.floor(beat / this.meter + 1e-6));
    if (!list) throw new Error(`${this.name}: sem acorde no tempo ${beat}`);
    return list[Math.floor(((beat % this.meter) / this.meter) * list.length + 1e-6)];
  }
  /** Melodia: "D4/1.5 A4/.5 A4/2 | ..." Cada compasso e conferido; r = pausa; > acento; notas fora do modo exigem "!". */
  line(track, bar, text, { vel = 0.7, oct = 0, legato = 0.98, lead = false, cresc = 0 } = {}) {
    const measures = text.split('|').map((s) => s.trim()).filter(Boolean);
    const total = measures.length * this.meter;
    measures.forEach((ms, k) => {
      let t = (bar + k) * this.meter;
      const t0 = t;
      for (const tok of ms.split(/\s+/)) {
        const m = /^(>?)(r|[A-G][#b]?\d)(!?)\/([\d.]+)$/.exec(tok);
        if (!m) throw new Error(`${this.name}/${track.name}: "${tok}"`);
        const d = Number(m[4]);
        if (m[2] !== 'r') {
          const p = midi(m[2]) + oct * 12;
          if (!m[3] && !this.scale.has(p % 12)) throw new Error(`${this.name}/${track.name}: ${m[2]} fora do modo`);
          const pos = (t - bar * this.meter) / total;
          const beat = t % this.meter;
          const v = vel * (m[1] ? 1.2 : 1) * (beat === 0 ? 1.06 : beat % 1 ? 0.9 : 1) * (1 + cresc * (pos - 0.5)) * (1 + 0.08 * Math.sin((Math.PI * ((t - t0) + k * this.meter)) / (2 * this.meter)));
          track.events.push({ t, d: d * legato, p, v: Math.min(1, v), lead });
        }
        t += d;
      }
      if (Math.abs(t - t0 - this.meter) > 1e-6) throw new Error(`${this.name}/${track.name} compasso ${bar + k + 1}: ${t - t0} tempos em vez de ${this.meter}`);
    });
    return this;
  }
  /** Acordes sustentados com conducao de vozes: cada voz anda o minimo possivel. */
  pad(track, bar, count, { voices = 3, center = 60, vel = 0.5, hold = 1, legato = 1.02, cresc = 0 } = {}) {
    let prev = null;
    let open = null;
    for (let b = bar; b < bar + count; b++) {
      const list = this.chords.get(b);
      list.forEach((c, i) => {
        const d = this.meter / list.length;
        const t = b * this.meter + i * d;
        const v = vel * (1 + cresc * ((b - bar) / count - 0.5));
        const next = lead(prev, c, voices, center);
        // acorde repetido: sustenta em vez de reatacar
        if (hold && open && prev && next.join() === prev.join() && open[0].d < this.meter * 1.9) for (const e of open) e.d += d;
        else {
          open = next.map((p) => ({ t, d: d * legato, p, v }));
          track.events.push(...open);
        }
        prev = next;
      });
    }
    return this;
  }
  /** Arpejo: indices sobre o acorde empilhado a partir da fundamental >= low. "." = pausa. */
  arp(track, bar, count, pattern, { low = 48, vel = 0.5, step = 0.5, ring = 4, alt = null } = {}) {
    const cells = pattern.trim().split(/\s+/);
    const cells2 = alt ? alt.trim().split(/\s+/) : cells;
    for (let b = bar; b < bar + count; b++) {
      const use = (b - bar) % 2 ? cells2 : cells;
      if (use.length * step !== this.meter) throw new Error(`${this.name}/${track.name}: arpejo com ${use.length} celulas`);
      use.forEach((c, i) => {
        if (c === '.') return;
        const t = b * this.meter + i * step;
        const ch = this.chordAt(t);
        const n = Number(c);
        const base = low + ((ch.root - low) % 12 + 12) % 12;
        const p = base + ch.iv[n % 3] + 12 * Math.floor(n / 3);
        // a corda soa ate a troca de acorde, nunca por cima do seguinte
        const span = this.meter / this.chords.get(b).length;
        const left = span - ((t - b * this.meter) % span);
        track.events.push({ t, d: Math.min(step * ring, left), p, v: vel * (i === 0 ? 1.15 : t % 1 ? 0.85 : 1) });
      });
    }
    return this;
  }
  /** Baixo: "1/2 5/1 1/1" graus do acorde (1, 3, 5, 8) com duracao. */
  bass(track, bar, count, pattern, { low = 36, vel = 0.6, legato = 0.95 } = {}) {
    const cells = pattern.trim().split(/\s+/).map((c) => c.split('/'));
    for (let b = bar; b < bar + count; b++) {
      let t = b * this.meter;
      for (const [g, len] of cells) {
        const d = Number(len);
        if (g !== 'r') {
          const ch = this.chordAt(t);
          const base = low + ((ch.root - low) % 12 + 12) % 12;
          const p = base + { 1: 0, 3: ch.iv[1], 5: base + 7 >= low + 14 ? -5 : 7, 8: 12 }[g];
          track.events.push({ t, d: d * legato, p, v: vel * (t % this.meter === 0 ? 1.08 : 0.92) });
        }
        t += d;
      }
      if (Math.abs(t - (b + 1) * this.meter) > 1e-6) throw new Error(`${this.name}/${track.name}: baixo nao fecha o compasso`);
    }
    return this;
  }
  /** Bateria: 4 celulas por tempo. X forte, x medio, o fraco. Um padrao por compasso, separados por "|", repetidos ate `count`. */
  drums(track, bar, count, hit, text, { vel = 1, cresc = 0 } = {}) {
    const pats = text.split('|').map((s) => s.replace(/\s/g, ''));
    for (let b = 0; b < count; b++) {
      const p = pats[b % pats.length];
      if (p.length !== this.meter * 4) throw new Error(`${this.name}/${track.name}: padrao "${p}" com ${p.length} celulas`);
      [...p].forEach((c, i) => {
        const v = { X: 1, x: 0.65, o: 0.38 }[c];
        if (v) track.events.push({ t: (bar + b) * this.meter + i / 4, d: 0.25, hit, v: Math.min(1, v * vel * (1 + cresc * ((b + i / p.length) / count - 0.5))) });
      });
    }
    return this;
  }
}

/** Escolhe a disposicao do acorde mais proxima da anterior, sem dobrar a terca quando ha fundamental livre. */
function lead(prev, c, voices, center) {
  const pool = [];
  for (let p = center - 10; p <= center + 10; p++) if (c.pcs.includes(p % 12)) pool.push(p);
  let best = null;
  let cost = Infinity;
  const pick = (from, acc) => {
    if (acc.length === voices) {
      const pcs = new Set(acc.map((p) => p % 12));
      let k = (c.pcs.length - pcs.size) * 6 + acc.reduce((s, p) => s + Math.abs(p - center) * 0.12, 0);
      for (let i = 1; i < acc.length; i++) if (acc[i] - acc[i - 1] < 3) k += 4;
      if (acc.filter((p) => p % 12 === (c.root + c.iv[1]) % 12).length > 1) k += 3;
      if (prev) k += acc.reduce((s, p, i) => s + Math.abs(p - prev[i]), 0);
      if (k < cost) [best, cost] = [acc, k];
      return;
    }
    for (let i = from; i < pool.length; i++) pick(i + 1, [...acc, pool[i]]);
  };
  pick(0, []);
  return best;
}

/** Percentual de notas de melodia em tempos fortes que pertencem ao acorde. */
export function consonance(score) {
  let ok = 0;
  let all = 0;
  for (const tr of score.tracks) for (const e of tr.events) if (e.lead && e.t % 1 === 0 && e.d >= 0.9) {
    all++;
    if (score.chordAt(e.t).pcs.includes(e.p % 12)) ok++;
  }
  return all ? ok / all : 1;
}

export function render(score) {
  const n = score.length;
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const sL = new Float32Array(n);
  const sR = new Float32Array(n);
  const beat = n / score.beats;
  const report = {};
  for (const tr of score.tracks) {
    const l = new Float32Array(n);
    const r = new Float32Array(n);
    const rng = rngOf(`${score.name}/${tr.name}`);
    const play = INSTRUMENTS[tr.inst];
    const gl = Math.cos(((tr.pan + 1) * Math.PI) / 4) * Math.SQRT2;
    const gr = Math.sin(((tr.pan + 1) * Math.PI) / 4) * Math.SQRT2;
    for (const e of tr.events) {
      const late = rng.bi() * tr.human * SR;
      const v = Math.min(1, e.v * (1 + rng.bi() * 0.06));
      if (e.hit) {
        const pre = e.hit === 'swell' ? e.len * beat : 0;
        const x = drumHit(e.hit, v, rng, e.hit === 'swell' ? (e.len * beat) / SR : undefined);
        mix(l, x, e.t * beat + late * 0.5 - pre, gl, true);
        mix(r, x, e.t * beat + late * 0.5 - pre, gr, true);
      } else {
        const x = play(midiHz(e.p), (e.d * beat) / SR, v, rng, tr.opt);
        mix(l, x.l, e.t * beat + late, gl, true);
        mix(r, x.r ?? x.l, e.t * beat + late, gr, true);
      }
    }
    for (const x of [l, r]) {
      if (tr.vowel) formants(x, VOWELS[tr.vowel], 0.06, true);
      for (const [type, f, q, g] of tr.eq) filt(x, type, f, q, g, true);
    }
    const g = db(tr.level) / activeLevel(l, r);
    for (let i = 0; i < n; i++) {
      L[i] += l[i] * g;
      R[i] += r[i] * g;
      sL[i] += l[i] * g * tr.send;
      sR[i] += r[i] * g * tr.send;
    }
    report[tr.name] = tr.events.length;
  }
  const [wL, wR] = reverb(sL, sR, { t60: score.t60, size: 1.15, damp: score.damp, circular: true });
  for (let i = 0; i < n; i++) {
    L[i] += wL[i] * score.wet;
    R[i] += wR[i] * score.wet;
  }
  let chs = [L, R];
  if (score.mono) {
    for (let i = 0; i < n; i++) L[i] = (L[i] + R[i]) * 0.5;
    chs = [L];
  }
  for (const x of chs) {
    filt(x, 'hp', 32, 0.7, 0, true);
    for (const [type, f, q, g] of score.eq ?? []) filt(x, type, f, q, g, true);
  }
  const g = db(score.target) / Math.hypot(...chs.map((x) => rmsOf(x) / Math.sqrt(chs.length)));
  for (const x of chs) scale(x, g);
  const reduction = limit(chs, db(score.ceiling - 0.2));
  const out = chs.map(halve);
  return { chs: out, rate: SR / 2, info: { notes: report, limiter_db: Math.round(reduction * 10) / 10, consonance: Math.round(consonance(score) * 100) } };
}
