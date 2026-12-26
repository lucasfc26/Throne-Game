// Verificacao objetiva do audio (ninguem ouve aqui): node tools/audio/check.mjs [-v]
// Sai com codigo 1 se algum limite for violado.
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SR, readWav, rmsOf, peakOf, toDb, spectrum, midiHz, rngOf } from './dsp.mjs';
import { INSTRUMENTS } from './instruments.mjs';
import { MUSIC } from './music.mjs';
import { consonance } from './score.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../client');
const verbose = process.argv.includes('-v');
const local = (p) => join(ROOT, p.replace('res://', ''));
const problems = [];
const expect = (ok, text) => { if (!ok) problems.push(text); };
const pad = (v, n) => String(v).padStart(n);

const BANDS = [[20, 80], [80, 250], [250, 1000], [1000, 4000], [4000, 11000], [11000, 20000]];
function bands(x, rate) {
  const size = 8192;
  const sum = BANDS.map(() => 0);
  // passo incomensuravel com o compasso e inicio antes do zero: a janela nao pode apagar sempre o ataque
  for (let at = -size / 2; at < x.length - size / 4; at += Math.max(size / 2, Math.floor(x.length / 143.7))) {
    const m = spectrum(x, at, size);
    BANDS.forEach(([a, b], k) => { for (let i = Math.ceil((a * size) / rate); i < Math.min(size / 2, (b * size) / rate); i++) sum[k] += m[i] ** 2; });
  }
  const all = sum.reduce((a, b) => a + b) || 1;
  return sum.map((s) => Math.max(-99, Math.round(10 * Math.log10(s / all + 1e-12))));
}
/** Salto na emenda comparado ao percentil 99,9 dos saltos normais do proprio sinal (<= 1 = imperceptivel). */
function seam(x) {
  const n = x.length;
  const d = [];
  for (let i = 1; i < n; i += 7) d.push(Math.abs(x[i] - x[i - 1]));
  d.sort((a, b) => a - b);
  const ref = d[Math.floor(d.length * 0.999)] + 1e-4;
  const slope = Math.abs(x[1] - x[0] - (x[n - 1] - x[n - 2]));
  return Math.max(Math.abs(x[0] - x[n - 1]), slope / 2) / ref;
}
function metrics(w) {
  const mono = w.chs[0].map((v, i) => (w.chs.length > 1 ? (v + w.chs[1][i]) / 2 : v));
  let clipped = 0;
  for (const x of w.chs) for (const v of x) if (Math.abs(v) >= 0.9999) clipped++;
  const dc = Math.max(...w.chs.map((x) => Math.abs(x.reduce((a, b) => a + b, 0) / x.length)));
  return { mono, sec: w.frames / w.rate, peak: toDb(peakOf(...w.chs)), rms: toDb(Math.max(...w.chs.map((x) => rmsOf(x)))), clipped, dc, bands: bands(mono, w.rate) };
}
const line = (name, m, extra = '') => console.log(name.padEnd(14), pad(m.sec.toFixed(2), 6), pad(m.peak.toFixed(1), 6), pad(m.rms.toFixed(1), 6), pad(m.dc.toExponential(0), 6), pad(m.clipped, 4), ' ', m.bands.map((b) => pad(b, 3)).join(' '), extra);

// ---------- 1. afinacao de cada instrumento isolado ----------
console.log('Afinacao (erro em cents por instrumento, 5 alturas):');
for (const [name, lo] of Object.entries({ lute: 43, harp: 45, pizz: 36, strings: 43, flute: 62, choir: 50, brass: 45, bell: 62 })) {
  const errs = [0, 5, 9, 14, 21].map((k) => {
    const f = midiHz(lo + k);
    const out = INSTRUMENTS[name](f, 1.4, 0.7, rngOf(name + k));
    const size = 65536;
    const m = spectrum(out.l.subarray(SR * 0.12), 0, size);
    let best = 0;
    for (let i = Math.floor((f * 0.95 * size) / SR); i < (f * 1.05 * size) / SR; i++) if (m[i] > (m[best] || 0)) best = i;
    const [a, b, c] = [m[best - 1], m[best], m[best + 1]];
    return 1200 * Math.log2(((best + (0.5 * (a - c)) / (a - 2 * b + c)) * SR) / size / f);
  });
  const worst = Math.max(...errs.map(Math.abs));
  // naipes (cordas, coro, metais) sao desafinados de proposito: margem maior
  expect(worst < (['strings', 'choir', 'brass'].includes(name) ? 14 : 6), `${name}: ${worst.toFixed(1)} cents`);
  console.log(' ', name.padEnd(8), errs.map((e) => pad(e.toFixed(1), 6)).join(' '));
}

const manifest = JSON.parse(readFileSync(join(ROOT, 'assets/manifest/audio.json'), 'utf8'));
const head = `${'arquivo'.padEnd(14)}    seg   pico    rms     dc clip   bandas (dB do total) <80 <250 <1k <4k <11k <20k`;

// ---------- 2. musica ----------
console.log(`\nMUSICA\n${head}   emenda | notas certas / controle | ataques certos, erro mediano`);
let musicBytes = 0;
for (const [id, info] of Object.entries(manifest.music)) {
  const path = local(info.file);
  expect(existsSync(path), `falta ${path}`);
  const w = readWav(path);
  musicBytes += w.bytes;
  const m = metrics(w);
  const s = MUSIC[id]();
  const beat = s.beatSec;
  const sm = Math.max(...w.chs.map(seam));

  // notas da melodia: a fundamental escrita e um pico nitido e forte do espectro? controle: a mesma pergunta um
  // semitom acima, quando essa classe de altura nao soa nem como 3o ou 5o harmonico de outra nota
  const size = 8192;
  const sounding = (t) => new Set(s.tracks.flatMap((tr) => tr.events.filter((e) => !e.hit && e.t < t + 0.9 && e.t + e.d + 0.8 > t).flatMap((e) => [e.p % 12, (e.p + 7) % 12, (e.p + 4) % 12])));
  const present = (mag, p) => {
    const at = (f, c) => { const i = (f * 2 ** (c / 1200) * size) / w.rate; return Math.max(mag[Math.floor(i)], mag[Math.ceil(i)]); };
    const f = midiHz(p);
    const c = Math.max(at(f, 0), at(f, -10), at(f, 10));
    return c > 0.04 * mag.top && c > 2 * Math.min(at(f, -70), at(f, 70)) && c > 1.25 * Math.max(at(f, -70), at(f, 70));
  };
  let hit = 0, all = 0, ctl = 0, ctlAll = 0;
  for (const tr of s.tracks) for (const e of tr.events) if (e.lead && e.d * beat > 0.3) {
    const mag = spectrum(m.mono, Math.round((e.t * beat + 0.05) * w.rate), size);
    mag.top = mag.reduce((a, b) => Math.max(a, b), 0);
    all++;
    if (present(mag, e.p)) hit++;
    else if (verbose) console.log('   nota nao confirmada', id, tr.name, 'compasso', Math.floor(e.t / s.meter) + 1, 'midi', e.p);
    if (!sounding(e.t).has((e.p + 1) % 12)) { ctlAll++; if (present(mag, e.p + 1)) ctl++; }
  }
  // ataques: fluxo de energia em alta resolucao perto de cada tempo escrito (bateria forte ou melodia)
  const hop = Math.round(w.rate * 0.005);
  const e = [];
  let lp = 0;
  for (let i = 0; i + hop <= m.mono.length; i += hop) { let a = 0; for (let j = i; j < i + hop; j++) { lp += 0.5 * (m.mono[j] - lp); a += (m.mono[j] - lp) ** 2 + 0.3 * m.mono[j] ** 2; } e.push(Math.log10(a / hop + 1e-7)); }
  const at = (i) => e[((i % e.length) + e.length) % e.length];
  const flux = e.map((_, i) => Math.max(0, (at(i) + at(i + 1)) / 2 - (at(i - 2) + at(i - 3)) / 2));
  const strong = [...new Set(s.tracks.flatMap((tr) => tr.events.filter((v) => v.hit !== 'swell' && (v.hit ? v.v > 0.45 : !['strings', 'choir'].includes(tr.inst) || tr.opt.attack < 0.05) && v.v > 0.35).map((v) => v.t)))];
  const mean = flux.reduce((a, b) => a + b) / flux.length;
  const errs = [];
  for (const t of strong) {
    const c = (t * beat * w.rate) / hop;
    let best = null;
    for (let i = Math.floor(c - 12); i <= c + 12; i++) { const f = flux[((i % flux.length) + flux.length) % flux.length]; if (f > mean * 2 && (!best || f > best[0])) best = [f, i - c]; }
    if (best) errs.push(best[1] * 5);
  }
  errs.sort((a, b) => a - b);
  const med = errs[errs.length >> 1];
  const parts = 8;
  const dyn = Array.from({ length: parts }, (_, i) => Math.round(toDb(rmsOf(m.mono, Math.floor((i * w.frames) / parts), Math.floor(((i + 1) * w.frames) / parts)))));
  line(id, m, `  ${sm.toFixed(2)} | ${hit}/${all} (${ctl}/${ctlAll}) | ${errs.length}/${strong.length} ${med?.toFixed(0)}ms | consonancia ${Math.round(consonance(s) * 100)}% | dinamica ${dyn.join(' ')}`);
  expect(m.sec >= 60 && m.sec <= 100, `${id}: duracao ${m.sec}`);
  expect(w.frames === info.frames, `${id}: ${w.frames} quadros, manifesto ${info.frames}`);
  expect(sm <= 1.2, `${id}: emenda ${sm.toFixed(2)}`);
  expect(m.clipped === 0 && m.peak <= -1, `${id}: pico ${m.peak.toFixed(2)}`);
  expect(m.dc < 1e-3, `${id}: DC ${m.dc}`);
  expect(all === 0 || hit / all > 0.85, `${id}: so ${hit}/${all} notas confirmadas`);
  expect(all === 0 || ctl / ctlAll < 0.25, `${id}: controle ${ctl}/${ctlAll}`);
  expect(Math.abs(med ?? 0) <= 20, `${id}: ataques com ${med} ms`);
}
expect(manifest.music.kingdom.frames === manifest.music.tension.frames, 'reino e tensao com tamanhos diferentes');
expect(musicBytes < 45 * 1048576, `musica com ${(musicBytes / 1048576).toFixed(1)} MB`);
console.log(`total: ${(musicBytes / 1048576).toFixed(1)} MB`);

// ---------- 3. ambientes ----------
console.log(`\nAMBIENTES\n${head}   emenda | rms por oitavo`);
for (const [id, info] of Object.entries(manifest.ambience)) {
  const w = readWav(local(info.file));
  const m = metrics(w);
  const sm = Math.max(...w.chs.map(seam));
  line(id, m, `  ${sm.toFixed(2)} | ${Array.from({ length: 8 }, (_, i) => Math.round(toDb(rmsOf(m.mono, (i * w.frames) >> 3, ((i + 1) * w.frames) >> 3)))).join(' ')}`);
  expect(m.sec >= 20 && m.sec <= 30 && w.frames === info.frames, `${id}: duracao`);
  expect(sm <= 1.2, `${id}: emenda ${sm.toFixed(2)}`);
  expect(m.clipped === 0 && m.dc < 1e-3, `${id}: clip/DC`);
}

// ---------- 4. efeitos ----------
const guide = readFileSync(join(ROOT, '../documentation/CLIENT_GUIDE.md'), 'utf8');
const wanted = /`Sfx\.play\(id\)`: ([^.]+)\./.exec(guide)[1].split(',').map((x) => x.trim());
for (const id of wanted) expect(manifest.sfx[id], `efeito do guia sem arquivo: ${id}`);
console.log(`\nEFEITOS (${wanted.length} ids no guia)\n${head}   ataque ms | t-20dB ms`);
for (const [id, info] of Object.entries(manifest.sfx)) info.files.forEach((f, i) => {
  const w = readWav(local(f));
  const m = metrics(w);
  const x = m.mono;
  const p = peakOf(x);
  const first = x.findIndex((v) => Math.abs(v) > p * 0.1);
  let last = x.length - 1;
  while (Math.abs(x[last]) < p * 0.1) last--;
  line(`${id}_${i + 1}`, m, `  ${pad(Math.round((first / w.rate) * 1000), 4)} | ${Math.round((last / w.rate) * 1000)}`);
  expect(Math.abs(m.peak + 2) < 0.1, `${id}: pico ${m.peak.toFixed(2)}`);
  expect(m.clipped === 0 && m.dc < 2e-3, `${id}: clip/DC ${m.dc}`);
  expect(Math.abs(x[x.length - 1]) < 0.003 && Math.abs(x[0]) < 0.01, `${id}: comeca ou termina com estalo`);
  expect(m.sec < 6, `${id}: longo demais`);
});

console.log(problems.length ? `\nPROBLEMAS:\n- ${problems.join('\n- ')}` : '\nTudo dentro dos limites.');
process.exit(problems.length ? 1 : 0);
