// Gera todo o audio do jogo: node tools/audio/build.mjs [filtro]   (ex.: build.mjs music/war)
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { mkdirSync, writeFileSync, readdirSync, unlinkSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { availableParallelism } from 'node:os';
import { SR, rngOf, writeWav } from './dsp.mjs';
import { MUSIC } from './music.mjs';
import { render } from './score.mjs';
import { SFX_IDS, SFX_INFO, makeSfx } from './sfx.mjs';
import { AMBIENCE } from './ambience.mjs';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '../../client/assets');
const file = (kind, name) => join(OUT, 'audio', kind, `${name}.wav`);

function run({ kind, id }) {
  if (kind === 'sfx') {
    for (let v = 0; v < SFX_INFO[id].n; v++) writeWav(file(kind, `${id}_${v + 1}`), [makeSfx(id, v, rngOf(`${id}/${v}`))], SR);
    return {};
  }
  const r = kind === 'music' ? render(MUSIC[id]()) : AMBIENCE[id]();
  writeWav(file(kind, id), r.chs, r.rate);
  return { frames: r.chs[0].length, rate: r.rate, info: r.info };
}

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage({ ...job, ...run(job) }));
} else {
  const started = Date.now();
  const filter = process.argv[2] ?? '';
  // os mais demorados primeiro, para os quatro trabalhadores terminarem juntos
  const order = ['menu', 'victory', 'defeat', 'war', 'diplomacy', 'kingdom', 'tension'];
  const jobs = [
    ...order.map((id) => ({ kind: 'music', id })),
    ...Object.keys(AMBIENCE).map((id) => ({ kind: 'ambience', id })),
    ...SFX_IDS.map((id) => ({ kind: 'sfx', id })),
  ].filter((j) => `${j.kind}/${j.id}`.includes(filter));
  for (const k of ['sfx', 'music', 'ambience']) mkdirSync(join(OUT, 'audio', k), { recursive: true });
  mkdirSync(join(OUT, 'manifest'), { recursive: true });

  const queue = [...jobs];
  const done = [];
  await Promise.all(Array.from({ length: Math.min(4, availableParallelism(), jobs.length) }, () => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => {
      const j = queue.shift();
      if (j) w.postMessage(j);
      else w.terminate().then(ok);
    };
    w.on('message', (m) => {
      done.push(m);
      if (m.info) console.log(`${m.kind}/${m.id}`, `${(m.frames / m.rate).toFixed(2)}s`, JSON.stringify(m.info));
      next();
    });
    w.on('error', fail);
    next();
  })));

  // manifesto: sempre completo, mesmo quando so uma parte foi gerada de novo
  const res = (kind, name) => `res://assets/audio/${kind}/${name}.wav`;
  const manifest = { sfx: {}, music: {}, ambience: {} };
  for (const id of SFX_IDS) manifest.sfx[id] = { files: Array.from({ length: SFX_INFO[id].n }, (_, v) => res('sfx', `${id}_${v + 1}`)), volume_db: SFX_INFO[id].volume };
  for (const id of Object.keys(MUSIC)) {
    const s = MUSIC[id]();
    manifest.music[id] = { file: res('music', id), frames: s.length / 2, rate: SR / 2, bpm: s.bpm, meter: s.meter, bars: s.bars, volume_db: 0 };
  }
  for (const id of Object.keys(AMBIENCE)) manifest.ambience[id] = { file: res('ambience', id), frames: (24 * SR) / 2, rate: SR / 2, volume_db: 0 };
  writeFileSync(join(OUT, 'manifest', 'audio.json'), `${JSON.stringify(manifest, null, '\t')}\n`);

  // remove apenas WAVs nossos que deixaram de existir no manifesto
  const known = new Set([...Object.values(manifest.sfx).flatMap((s) => s.files), ...Object.values(manifest.music).map((m) => m.file), ...Object.values(manifest.ambience).map((m) => m.file)].map((p) => p.split('/').slice(-2).join('/')));
  let bytes = 0;
  for (const k of ['sfx', 'music', 'ambience']) for (const f of readdirSync(join(OUT, 'audio', k))) {
    if (!f.endsWith('.wav')) continue;
    const p = join(OUT, 'audio', k, f);
    if (known.has(`${k}/${f}`)) bytes += statSync(p).size;
    else unlinkSync(p);
  }
  console.log(`${done.length} itens, ${(bytes / 1048576).toFixed(1)} MB no total, ${((Date.now() - started) / 1000).toFixed(1)} s`);
}
