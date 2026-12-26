// Base de DSP do THRONE: ruido, osciladores, filtros, reverb, limitador, WAV e FFT. Sem dependencias.
// Tudo que entra em loop e processado de forma circular (o filtro "aquece" com o fim do proprio loop),
// entao a emenda e continua por construcao e nao por crossfade.
import { readFileSync, writeFileSync } from 'node:fs';

export const SR = 44100;
export const TAU = Math.PI * 2;
export const db = (x) => 10 ** (x / 20);
export const toDb = (x) => 20 * Math.log10(Math.max(x, 1e-9));
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);
export const sec = (s) => Math.max(1, Math.round(s * SR));
export const buf = (s) => new Float32Array(sec(s));

export function rngOf(seed) {
  let a = 2166136261;
  for (const c of String(seed)) a = Math.imul(a ^ c.charCodeAt(0), 16777619);
  const r = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.bi = () => r() * 2 - 1;
  r.pick = (list) => list[Math.floor(r() * list.length)];
  return r;
}

export function white(n, rng) {
  const o = new Float32Array(n);
  for (let i = 0; i < n; i++) o[i] = rng() * 2 - 1;
  return o;
}

// ---------- osciladores de tabela com banda limitada (um mip por meia oitava) ----------
const TABLE = 2048;
const SPECTRA = {
  saw: (h) => 1 / h,
  // arco: serra com leves irregularidades, como a corda real
  bow: (h) => (1 / h) * (1 + 0.25 * Math.sin(h * 1.7)) * (h % 5 === 0 ? 0.7 : 1),
  glottal: (h) => 1 / h ** 1.35,
  // metal: segundo e terceiro harmonicos fortes
  brass: (h) => (h === 1 ? 0.75 : 1 / h ** 0.95),
};
const mips = new Map();
function table(kind, freq) {
  const level = Math.max(0, Math.ceil(Math.log2(Math.max(freq, 20) / 20) * 2));
  const key = `${kind}${level}`;
  let t = mips.get(key);
  if (t) return t;
  const top = 20 * 2 ** (level / 2);
  const harmonics = Math.max(1, Math.min(400, Math.floor(19000 / top)));
  t = new Float32Array(TABLE + 1);
  for (let h = 1; h <= harmonics; h++) {
    const a = SPECTRA[kind](h);
    for (let i = 0; i < TABLE; i++) t[i] += a * Math.sin((TAU * ((i * h) % TABLE)) / TABLE);
  }
  let peak = 0;
  for (let i = 0; i < TABLE; i++) peak = Math.max(peak, Math.abs(t[i]));
  for (let i = 0; i < TABLE; i++) t[i] /= peak;
  t[TABLE] = t[0];
  mips.set(key, t);
  return t;
}

/** Soma em `out` um oscilador; freqAt/ampAt sao avaliados a cada 32 amostras e interpolados. */
export function osc(out, kind, freqAt, ampAt, phase = 0, from = 0, to = out.length) {
  const B = 32;
  let ph = phase * TABLE;
  let f0 = freqAt(from / SR);
  let a0 = ampAt(from / SR);
  const t = table(kind, f0 * 1.06);
  for (let i = from; i < to; i += B) {
    const n = Math.min(B, to - i);
    const f1 = freqAt((i + n) / SR);
    const a1 = ampAt((i + n) / SR);
    let inc = (f0 * TABLE) / SR;
    const dInc = ((f1 - f0) * TABLE) / SR / n;
    let a = a0;
    const da = (a1 - a0) / n;
    for (let j = 0; j < n; j++) {
      const k = ph | 0;
      out[i + j] += a * (t[k] + (t[k + 1] - t[k]) * (ph - k));
      ph += inc;
      while (ph >= TABLE) ph -= TABLE;
      inc += dInc;
      a += da;
    }
    f0 = f1;
    a0 = a1;
  }
}

export function sine(out, freqAt, ampAt, phase = 0, from = 0, to = out.length) {
  const B = 32;
  let ph = phase * TAU;
  let f0 = freqAt(from / SR);
  let a0 = ampAt(from / SR);
  for (let i = from; i < to; i += B) {
    const n = Math.min(B, to - i);
    const f1 = freqAt((i + n) / SR);
    const a1 = ampAt((i + n) / SR);
    let inc = (TAU * f0) / SR;
    const dInc = (TAU * (f1 - f0)) / SR / n;
    let a = a0;
    const da = (a1 - a0) / n;
    for (let j = 0; j < n; j++) {
      out[i + j] += a * Math.sin(ph);
      ph += inc;
      inc += dInc;
      a += da;
    }
    ph %= TAU;
    f0 = f1;
    a0 = a1;
  }
}

// ---------- filtros biquad (RBJ) ----------
export function coef(type, f, q = 0.707, gain = 0) {
  const w = (TAU * clamp(f, 10, SR * 0.47)) / SR;
  const c = Math.cos(w);
  const s = Math.sin(w);
  const al = s / (2 * q);
  const A = 10 ** (gain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') [b0, b1, b2, a0, a1, a2] = [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al];
  else if (type === 'hp') [b0, b1, b2, a0, a1, a2] = [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al];
  else if (type === 'bp') [b0, b1, b2, a0, a1, a2] = [al, 0, -al, 1 + al, -2 * c, 1 - al];
  else if (type === 'peak') [b0, b1, b2, a0, a1, a2] = [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A];
  else {
    const k = 2 * Math.sqrt(A) * al;
    const g = type === 'hs' ? 1 : -1;
    b0 = A * (A + 1 + g * (A - 1) * c + k);
    b1 = -2 * g * A * (A - 1 + g * (A + 1) * c);
    b2 = A * (A + 1 + g * (A - 1) * c - k);
    a0 = A + 1 - g * (A - 1) * c + k;
    a1 = 2 * g * (A - 1 - g * (A + 1) * c);
    a2 = A + 1 - g * (A - 1) * c - k;
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}

/** Filtra no lugar. circular=true aquece o estado com o final do buffer. */
export function filt(x, type, f, q, gain, circular = false) {
  const [b0, b1, b2, a1, a2] = coef(type, f, q, gain);
  let z1 = 0;
  let z2 = 0;
  const n = x.length;
  if (circular) {
    for (let i = Math.max(0, n - SR); i < n; i++) {
      const v = x[i];
      const y = b0 * v + z1;
      z1 = b1 * v - a1 * y + z2;
      z2 = b2 * v - a2 * y;
    }
  }
  for (let i = 0; i < n; i++) {
    const v = x[i];
    const y = b0 * v + z1;
    z1 = b1 * v - a1 * y + z2;
    z2 = b2 * v - a2 * y;
    x[i] = y;
  }
  return x;
}

/** Filtro com corte variavel no tempo (coeficientes a cada 64 amostras). warm = segundos de aquecimento circular. */
export function sweep(x, type, freqAt, q = 0.707, warm = 0) {
  const n = x.length;
  let z1 = 0;
  let z2 = 0;
  const run = (from, to, write) => {
    for (let i = from; i < to; i += 64) {
      const [b0, b1, b2, a1, a2] = coef(type, freqAt(i / SR), q);
      const e = Math.min(i + 64, to);
      for (let j = i; j < e; j++) {
        const v = x[j];
        const y = b0 * v + z1;
        z1 = b1 * v - a1 * y + z2;
        z2 = b2 * v - a2 * y;
        if (write) x[j] = y;
      }
    }
  };
  if (warm) run(Math.max(0, n - Math.round((warm * SR) / 64) * 64 - (n % 64)), n, false);
  run(0, n, true);
  return x;
}

/** Banco de formantes em paralelo: [[freq, largura, ganho], ...] */
export function formants(x, bank, direct = 0, circular = false) {
  const src = x.slice();
  for (let i = 0; i < x.length; i++) x[i] = src[i] * direct;
  for (const [f, bw, g] of bank) {
    const y = filt(src.slice(), 'bp', f, f / bw, 0, circular);
    for (let i = 0; i < x.length; i++) x[i] += y[i] * g;
  }
  return x;
}
export const VOWELS = {
  ah: [[700, 130, 1], [1150, 140, 0.55], [2600, 220, 0.28], [3300, 300, 0.14]],
  oh: [[450, 100, 1], [820, 120, 0.5], [2500, 220, 0.14], [3200, 300, 0.07]],
  oo: [[320, 90, 1], [750, 110, 0.3], [2300, 220, 0.07]],
  eh: [[560, 120, 1], [1750, 170, 0.45], [2550, 220, 0.28]],
};

// ---------- mixagem ----------
/** Soma src em dst a partir de `at` (amostras), dando a volta no fim quando wrap. */
export function mix(dst, src, at, gain = 1, wrap = false) {
  const n = dst.length;
  let k = Math.round(at);
  if (wrap) k = ((k % n) + n) % n;
  for (let i = 0; i < src.length; i++) {
    if (k >= n) {
      if (!wrap) return dst;
      k -= n;
    }
    if (k >= 0) dst[k] += src[i] * gain;
    k++;
  }
  return dst;
}
export const scale = (x, g) => {
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
};
export const peakOf = (...ch) => {
  let p = 0;
  for (const x of ch) for (let i = 0; i < x.length; i++) if (x[i] > p) p = x[i]; else if (-x[i] > p) p = -x[i];
  return p;
};
export const rmsOf = (x, a = 0, b = x.length) => {
  let s = 0;
  for (let i = a; i < b; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, b - a));
};
/** Nivel "ativo": RMS so dos blocos de 50 ms a menos de 20 dB do mais forte. Vale tambem para partes esparsas. */
export function activeLevel(L, R = L) {
  const B = Math.round(SR * 0.05);
  const v = [];
  for (let i = 0; i + B <= L.length; i += B) v.push(Math.hypot(rmsOf(L, i, i + B), rmsOf(R, i, i + B)) / Math.SQRT2);
  const gate = Math.max(...v) * 0.1;
  const on = v.filter((x) => x >= gate);
  return Math.sqrt(on.reduce((s, x) => s + x * x, 0) / on.length) || 1e-6;
}

// ---------- reverb: difusores allpass + FDN de 8 linhas (matriz de Householder) ----------
const FDN = [1427, 1637, 1861, 2087, 2341, 2593, 2903, 3221];
export function reverb(inL, inR, { t60 = 2, size = 1, damp = 5000, pre = 0.018, lowcut = 140, circular = false } = {}) {
  const n = inL.length;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  const lines = FDN.map((d) => new Float32Array(Math.round(d * size)));
  const len = lines.map((l) => l.length);
  const pos = new Int32Array(8);
  const g = len.map((d) => 10 ** ((-3 * d) / (SR * t60)));
  const lpK = 1 - Math.exp((-TAU * damp) / SR);
  const lp = new Float64Array(8);
  const v = new Float64Array(8);
  const apLen = [[241, 557], [269, 613]];
  const ap = apLen.map((c) => c.map((d) => new Float32Array(d)));
  const apPos = [new Int32Array(2), new Int32Array(2)];
  const preN = Math.max(1, sec(pre));
  const hpK = 1 - Math.exp((-TAU * lowcut) / SR);
  const hp = [0, 0];
  const diffuse = (c, x) => {
    for (let k = 0; k < 2; k++) {
      const b = ap[c][k];
      const p = apPos[c][k];
      const d = b[p];
      const y = d - 0.62 * x;
      b[p] = x + 0.62 * y;
      apPos[c][k] = p + 1 === b.length ? 0 : p + 1;
      x = y;
    }
    return x;
  };
  const step = (i, write) => {
    let j = i - preN;
    if (j < 0) j = circular ? j + n : -1;
    let l = j < 0 ? 0 : inL[j];
    let r = j < 0 ? 0 : inR[j];
    hp[0] += hpK * (l - hp[0]);
    hp[1] += hpK * (r - hp[1]);
    l = diffuse(0, l - hp[0]);
    r = diffuse(1, r - hp[1]);
    let s = 0;
    for (let k = 0; k < 8; k++) {
      lp[k] += lpK * (lines[k][pos[k]] - lp[k]);
      v[k] = lp[k];
      s += lp[k];
    }
    if (write) {
      outL[i] = (v[0] - v[2] + v[4] - v[6]) * 0.6;
      outR[i] = (v[1] - v[3] + v[5] - v[7]) * 0.6;
    }
    s *= 0.25;
    for (let k = 0; k < 8; k++) {
      lines[k][pos[k]] = (v[k] - s) * g[k] + (k & 1 ? r : l) * 0.5;
      if (++pos[k] === len[k]) pos[k] = 0;
    }
  };
  if (circular) for (let i = Math.max(0, n - sec(t60 * 1.4)); i < n; i++) step(i, false);
  for (let i = 0; i < n; i++) step(i, true);
  return [outL, outR];
}

/** Aplica reverb mono num efeito curto e devolve um buffer com a cauda. */
export function tail(x, wet = 0.25, t60 = 1, opt = {}) {
  const n = x.length + sec(t60 * 0.9);
  const src = new Float32Array(n);
  src.set(x);
  const [l, r] = reverb(src, src, { t60, size: 0.6, damp: 5200, pre: 0.008, ...opt });
  for (let i = 0; i < n; i++) src[i] += (l[i] + r[i]) * 0.7 * wet;
  return src;
}

// ---------- limitador suave com antecipacao, circular ----------
export function limit(chs, ceiling, circular = true) {
  const n = chs[0].length;
  const B = 64;
  const m = Math.ceil(n / B);
  const need = new Float32Array(m).fill(1);
  for (let b = 0; b < m; b++) {
    let p = 0;
    for (const x of chs) for (let i = b * B; i < Math.min(n, (b + 1) * B); i++) p = Math.max(p, Math.abs(x[i]));
    if (p > ceiling) need[b] = ceiling / p;
  }
  const at = (a, i) => (circular ? a[((i % m) + m) % m] : a[clamp(i, 0, m - 1)]);
  const low = new Float32Array(m);
  for (let b = 0; b < m; b++) {
    let v = 1;
    for (let k = -5; k <= 5; k++) v = Math.min(v, at(need, b + k));
    low[b] = v;
  }
  const rel = 1 - Math.exp(-B / (0.12 * SR));
  let r = 1;
  for (let pass = 0; pass < 2; pass++) for (let b = 0; b < m; b++) low[b] = r = Math.min(low[b], r + (1 - r) * rel);
  const g = new Float32Array(m);
  for (let b = 0; b < m; b++) {
    let s = 0;
    for (let k = -3; k <= 3; k++) s += at(low, b + k);
    g[b] = s / 7;
  }
  let red = 1;
  for (let b = 0; b < m; b++) {
    const g0 = g[b];
    const g1 = at(g, b + 1);
    red = Math.min(red, g0);
    const e = Math.min(n, (b + 1) * B);
    for (let i = b * B; i < e; i++) {
      const k = g0 + ((g1 - g0) * (i - b * B)) / (e - b * B);
      for (const x of chs) x[i] = clamp(x[i] * k, -ceiling, ceiling);
    }
  }
  return toDb(red);
}

/** 44100 -> 22050 com FIR de 95 taps; circular preserva o loop. */
export function halve(x) {
  const T = 47;
  const h = [];
  for (let i = -T; i <= T; i++) {
    const fc = 0.236;
    const w = 0.42 + 0.5 * Math.cos((Math.PI * i) / (T + 1)) + 0.08 * Math.cos((TAU * i) / (T + 1));
    h.push((i === 0 ? 2 * fc : Math.sin(TAU * fc * i) / (Math.PI * i)) * w);
  }
  const sum = h.reduce((a, b) => a + b);
  const n = x.length;
  const out = new Float32Array(n >> 1);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    const c = i * 2 - T;
    if (c >= 0 && c + h.length <= n) for (let k = 0; k < h.length; k++) s += h[k] * x[c + k];
    else for (let k = 0; k < h.length; k++) s += h[k] * x[(c + k + n) % n];
    out[i] = s / sum;
  }
  return out;
}

// ---------- WAV 16 bits ----------
export function writeWav(path, chs, rate) {
  const n = chs[0].length;
  const c = chs.length;
  const b = Buffer.alloc(44 + n * c * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * c * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(c, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * c * 2, 28);
  b.writeUInt16LE(c * 2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * c * 2, 40);
  const d = new Int16Array(b.buffer, b.byteOffset + 44, n * c);
  const rng = rngOf(path.split(/[\\/]/).pop());
  for (let i = 0, k = 0; i < n; i++) for (let j = 0; j < c; j++) d[k++] = clamp(Math.round(chs[j][i] * 32767 + (rng() - rng()) * 0.5), -32767, 32767);
  writeFileSync(path, b);
}
export function readWav(path) {
  const b = readFileSync(path);
  const c = b.readUInt16LE(22);
  const rate = b.readUInt32LE(24);
  const d = new Int16Array(b.buffer, b.byteOffset + 44, b.readUInt32LE(40) / 2);
  const chs = Array.from({ length: c }, () => new Float32Array(d.length / c));
  for (let i = 0; i < d.length; i++) chs[i % c][(i / c) | 0] = d[i] / 32768;
  return { chs, rate, frames: d.length / c, bytes: b.length };
}

// ---------- FFT (radix 2) para a verificacao ----------
export function spectrum(x, at, size) {
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let i = 0; i < size; i++) re[i] = (x[at + i] || 0) * (0.5 - 0.5 * Math.cos((TAU * i) / size));
  for (let i = 1, j = 0; i < size; i++) {
    let bit = size >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= size; len <<= 1) {
    const a = -TAU / len;
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k);
      const s = Math.sin(a * k);
      for (let i = k; i < size; i += len) {
        const j = i + len / 2;
        const tr = re[j] * c - im[j] * s;
        const ti = re[j] * s + im[j] * c;
        re[j] = re[i] - tr;
        im[j] = im[i] - ti;
        re[i] += tr;
        im[i] += ti;
      }
    }
  }
  const mag = new Float64Array(size / 2);
  for (let i = 0; i < size / 2; i++) mag[i] = Math.hypot(re[i], im[i]);
  return mag;
}
