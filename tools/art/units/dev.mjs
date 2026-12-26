// Conferencia: node tools/art/units/dev.mjs <lista,de,ids> [zoom] [colunas]
import { Canvas, preview } from '../lib.mjs';
import { HUMANS, renderHuman } from './humans.mjs';
import { CAV, renderCav } from './mounts.mjs';
const all = {}; for (const k in HUMANS) all[k] = () => renderHuman(HUMANS[k], k); for (const k in CAV) all[k] = () => renderCav(CAV[k], k);
for (const f of ['siege', 'monsters', 'chars', 'portraits', 'effects']) { try { const m = await import(`./${f}.mjs`); Object.assign(all, m.DEV); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; } }
const ids = process.argv[2].split(','), k = +(process.argv[3] ?? 4), cols = +(process.argv[4] ?? 2);
const s = ids.map((i) => all[i]()), W = Math.max(...s.map((c) => c.w)), H = Math.max(...s.map((c) => c.h));
const c = new Canvas(cols * (W + 4), Math.ceil(s.length / cols) * (H + 4)); s.forEach((x, i) => c.draw(x, (i % cols) * (W + 4), Math.floor(i / cols) * (H + 4)));
preview('units_dev', c.tint(process.argv[5] ?? '#3E6FD9'), k);
if (process.env.CROP) { const [x, y, w, h, z] = process.env.CROP.split(',').map(Number); preview('units_crop', new Canvas(w, h).draw(c.tint(process.argv[5] ?? '#3E6FD9'), -x, -y), z); }
