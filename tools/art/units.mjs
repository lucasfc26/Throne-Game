// Unidades, personagens, retratos e efeitos. Helpers em ./units/*.mjs; conferencia com units/dev.mjs.
import { Canvas, RAMP, hex, preview, save, saveManifest } from './lib.mjs';
import { ANIM, FULL } from './units/poses.mjs';
import { HUMANS, renderHuman } from './units/humans.mjs';
import { CAV, renderCav } from './units/mounts.mjs';
import { SIEGE, renderSiege, siegeAnims } from './units/siege.mjs';
import { renderTroll, renderDragon } from './units/monsters.mjs';
import { CANIM, CHARS, renderChar } from './units/chars.mjs';
import { renderPortraits } from './units/portraits.mjs';
import { buildEffects } from './units/effects.mjs';

const ORDER = ['militia', 'infantry', 'spearman', 'archer', 'crossbowman', 'light_cavalry', 'heavy_cavalry', 'knight', 'mercenary', 'ram', 'catapult', 'trebuchet', 'siege_tower', 'adventurer', 'bandit', 'goblin', 'skeleton', 'orc', 'troll', 'dragon'];
const table = (src, keys) => { const o = {}; keys.forEach((k, row) => { const [frames, fps, loop] = src[k]; o[k] = { row, frames, fps, loop }; if (k === 'attack') o[k].hit = 3; }); return o; };
/** magenta puro (R==B, G==0) so pode existir nos cinco tons-chave */
function checkKey(id, c) { const key = new Set(RAMP.TEAM.map((h) => hex(h)[0])); let bad = 0, semi = 0; for (let i = 0; i < c.d.length; i += 4) { if (c.d[i + 3] && c.d[i] && c.d[i] === c.d[i + 2] && c.d[i + 1] === 0 && !key.has(c.d[i])) bad++; if (c.d[i + 3] === 0) semi++; } if (bad) throw new Error(`${id}: ${bad} pixels magenta fora da rampa TEAM`); return semi; }

export async function build() {
  const units = {}, characters = {}, team = '#3E6FD9', sheets = [];
  for (const id of ORDER) {
    let c, w = 32, h = 32, foot = [16, 29], anims = table(ANIM, FULL);
    if (HUMANS[id]) c = renderHuman(HUMANS[id], id);
    else if (CAV[id]) { c = renderCav(CAV[id], id); w = h = 48; foot = [24, 45]; }
    else if (SIEGE.includes(id)) { c = renderSiege(id); w = h = 64; foot = [32, 59]; anims = siegeAnims(); }
    else if (id === 'troll') { c = renderTroll(); w = h = 48; foot = [24, 45]; }
    else { c = renderDragon(); w = h = 96; foot = [47, 90]; }
    checkKey(id, c); units[id] = { file: save(`sprites/units/${id}.png`, c), w, h, foot, anims }; sheets.push([id, c, w, h]);
  }
  saveManifest('units', units);
  for (const id of Object.keys(CHARS)) { const c = renderChar(id); checkKey(id, c); characters[id] = { file: save(`sprites/characters/${id}.png`, c), w: 32, h: 32, foot: [16, 29], anims: table(CANIM, Object.keys(CANIM)) }; }
  saveManifest('characters', characters);
  const p = renderPortraits(); checkKey('portraits', p);
  saveManifest('portraits', { file: save('sprites/portraits/portraits.png', p), size: 48, cols: 8, generals: Array.from({ length: 24 }, (_, i) => i), king: 24, queen: 25, advisor_economy: 26, advisor_war: 27, advisor_diplomacy: 28, advisor_arcane: 29, spy: 30, merchant: 31 });
  const { man, out } = buildEffects(true); for (const k in out) checkKey(k, out[k]); saveManifest('effects', man);
  // folha-resumo: quadro parado de cada unidade, lado a lado
  const s = new Canvas(520, 170); let x = 2, y = 60; for (const [, c, w, h] of sheets) { if (x + w > 516) { x = 2; y += 100; } s.draw(c, x, y - h, { w, h }); x += w + 2; } preview('units_lineup', s.tint(team), 3);
}
