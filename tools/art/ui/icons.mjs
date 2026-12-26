// Junta todos os icones em atlas e grava icons.json.
import { Canvas, save, saveManifest } from '../lib.mjs';
import { drawIcon, parseSheet } from './glyphs.mjs';
import { ICONS16 } from './icons16.mjs';
import { ICONS24 } from './icons24.mjs';
const HIDDEN = new Set(['crown_small', 'cloud', 'eye_small', 'espy_army', 'lens']);
export const icons = {};
export function buildIcons() {
  const sheet = parseSheet(ICONS16 + ICONS24);
  for (const [id, d] of sheet) if (!HIDDEN.has(id) && !id.startsWith('_')) icons[id] = drawIcon(sheet, id, d.size || 16);
  const man = {};
  for (const n of [16, 24, 32]) {
    const list = Object.entries(icons).filter(([, c]) => c.w === n); if (!list.length) continue;
    const cols = 16, step = n + 2, atlas = new Canvas(cols * step, Math.ceil(list.length / cols) * step);
    list.forEach(([id, c], i) => { const x = (i % cols) * step + 1, y = Math.floor(i / cols) * step + 1; atlas.draw(c, x, y); man[id] = { file: `res://assets/ui/icons_${n}.png`, x, y, w: n, h: n }; });
    save(`ui/icons_${n}.png`, atlas);
  }
  saveManifest('icons', man); return icons;
}
