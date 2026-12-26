// Armas, escudos e cabecas em texto.
import { R, INT, rad } from './rig.mjs';
const dir = (d) => [Math.cos(rad(d)), Math.sin(rad(d))];
/** encurta a arma (perspectiva) para a ponta caber no quadro da camada */
export const fit = (L, h, a, len, m = 0.5) => { const b = L.bounds; if (!b) return len; while (len > 4) { const [x, y] = at(h, a, len + m); if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3]) break; len -= 0.5; } return len; };
export const at = (h, d, t, s = 0) => { const [c, n] = dir(d); return [h[0] + 0.5 + c * t - n * s, h[1] + 0.5 + n * t + c * s]; };

export const sword = (o = {}) => (L, h, a) => {
  const { steel = R.iron, hilt = R.gold, grip = R.leather, w = 2, guard = 1.6 } = o, len = fit(L, h, a, o.len ?? 11), p = (t, s) => at(h, a, t, s);
  const g0 = p(-2), g1 = p(1); L.line(...g0, ...g1, [INT(grip[2])]); L.px(...g0, hilt[3]);
  const b0 = p(2), b1 = p(len), flip = Math.abs(dir(a)[0]) < Math.abs(dir(a)[1]);
  const c = w === 2 ? [INT(steel[4]), INT(steel[2])] : [INT(steel[4]), INT(steel[3]), INT(steel[1])];
  L.line(...b0, ...b1, c.map((k, i) => (t) => (t > 0.93 && i !== (flip ? 0 : 0) ? 0 : k)));
  L.line(...p(1.6, -guard), ...p(1.6, guard), [(t) => INT(hilt[t < 0.5 ? 4 : 2])]);
};
export const spear = (o = {}) => (L, h, a, p) => {
  const { back = 9, wood = R.wood, steel = R.iron, flag = null } = o, s = p.slide ?? 0, fore = fit(L, h, a, (o.fore ?? 15) + 4 + s) - 4 - s, q = (t, k) => at(h, a, t + s, k);
  L.line(...q(-back), ...q(fore), [(t, i) => INT(wood[i % 5 === 3 ? 2 : 3])]);
  const steep = Math.abs(dir(a)[1]) > 0.72;
  for (let i = 0; i <= 4; i++) { const w = [1, 1.4, 1, 0.5, 0][i], c = q(fore + i); for (let k = -Math.round(w); k <= Math.round(w); k++) L.px(c[0] + (steep ? k : 0), c[1] + (steep ? 0 : k), INT(steel[k < 0 ? 4 : k === 0 ? 3 : 1])); }
  L.px(...q(fore - 1), INT(R.gold[3]));
  if (flag) { const f = q(fore - 2), sw = p.cape ?? 0; for (let i = 0; i < 6; i++) for (let j = 0; j < (i > 3 ? 2 : 4); j++) L.px(f[0] - 1 - i, f[1] + j + Math.round(Math.sin(i * 0.9 + sw) * 0.8) + (i > 3 ? 1 : 0), R.TEAM[j === 0 ? 4 : i % 3 === 2 ? 2 : 3]); }
};
/** lanca de justa: haste grossa listrada na cor do reino, guarda-mao conico */
export const lance = (L, h, a) => {
  const fore = fit(L, h, a, 24) - 3, q = (t, k) => at(h, a, t, k), st = (n) => (t, i) => INT((Math.floor(i / 3) % 2 ? R.TEAM : R.linen)[n]);
  L.line(...q(-6), ...q(fore), [st(4), st(2)]); L.line(...q(fore), ...q(fore + 3), [INT(R.iron[4])]);
  for (let i = 0; i < 3; i++) L.line(...q(2 + i, -2.4 + i * 0.7), ...q(2 + i, 2.4 - i * 0.7), [(t) => INT(R.gold[t < 0.5 ? 4 : 2])]);
};
export const pitchfork = (L, h, a, p) => {
  const cut = 14 - fit(L, h, a, 14), q = (t, k) => at(h, a, t + (p.slide ?? 0) - cut, k); L.line(...q(-8 + cut), ...q(9), [(t, i) => INT(R.wood[i % 5 === 3 ? 2 : 3])]);
  L.line(...q(10, -2.6), ...q(10, 2.6), [INT(R.iron[2])]);
  for (const s of [-2.6, 0, 2.6]) L.line(...q(10, s), ...q(14, s), [(t) => INT(R.iron[t > 0.7 ? 4 : 3])]);
};
export const axe = (o = {}) => (L, h, a) => {
  const { steel = R.iron, wood = R.wood, size = 3, dbl = false } = o, len = fit(L, h, a, o.len ?? 9, 1), q = (t, k) => at(h, a, t, k);
  L.line(...q(-2), ...q(len), [INT(wood[3]), INT(wood[1])]);
  for (const sg of dbl ? [1, -1] : [1]) for (let t = -size * 0.5; t <= size * 0.5 + 0.01; t += 0.5) for (let s = 1; s <= size + 0.01; s += 0.5) if (Math.abs(t) <= 0.6 + (s / size) * size * 0.55) L.px(...q(len - size * 0.5 + t, s * sg), INT(steel[s >= size - 0.5 ? 4 : t < 0 ? 3 : 2]));
};
export const club = (o = {}) => (L, h, a) => { const { r = 2, wood = R.wood, spikes = true } = o, len = fit(L, h, a, o.len ?? 9, r), q = (t, k) => at(h, a, t, k); L.limb(...q(-1.5), ...q(len), 0.7, r, wood); if (spikes) for (const [t, s] of [[len - 2, -r - 0.4], [len - 1, r + 0.4], [len + r, 0], [len - 5, r]]) L.px(...q(t, s), INT(R.iron[4])); };
export const dagger = (o = {}) => sword({ len: 6, guard: 1, hilt: R.iron, ...o });
export const mace = (L, h, a) => { const q = (t, k) => at(h, a, t, k); L.line(...q(-2), ...q(6), [INT(R.wood[3])]); const c = q(8); L.ball(c[0], c[1], 2.3, 2.3, R.iron); };
export const staff = (o = {}) => (L, h, a) => { const { fore = 12, back = 9, wood = R.wood, gem = R.magic, crook = false } = o, q = (t, k) => at(h, a, t, k); L.line(...q(-back), ...q(fore), [(t, i) => INT(wood[i % 6 === 2 ? 4 : 3]), INT(wood[1])]); const c = q(fore + 1.5); if (crook) { L.line(...q(fore, -1), ...q(fore + 3, 1), [INT(R.gold[3])]); L.line(...q(fore + 3, 1), ...q(fore + 1, 3), [INT(R.gold[4])]); } else { L.ball(c[0], c[1], 1.8, 1.8, gem); L.px(...q(fore, -2), R.gold[3]); L.px(...q(fore, 2), R.gold[2]); L.px(c[0] - 1, c[1] - 1, '#F8F6EE'); } };
export const hammer = (L, h, a) => { const q = (t, k) => at(h, a, t, k); L.line(...q(-2), ...q(6), [INT(R.wood[3])]); L.limb(...q(7, -2.2), ...q(7, 2.4), 1.3, 1.3, R.iron); };
export const hoe = (L, h, a, p) => { const s = p?.w ? 1 : -1, q = (t, k) => at(h, a, t, k); L.line(...q(-8), ...q(9), [(t, i) => INT(R.wood[i % 5 === 3 ? 2 : 3])]); L.line(...q(9, 0), ...q(8, 4 * s), [INT(R.iron[4]), INT(R.iron[2])]); };
export const quill = (L, h, a) => { const q = (t, k) => at(h, a, t, k); L.line(...q(0), ...q(5), [INT('#F8F6EE')]); L.px(...q(4, 1), '#CFC5B4'); L.px(...q(3, 1), '#CFC5B4'); };

/** arco curvo com corda; draw puxa a corda ate a mao de perto */
export const longbow = (o = {}) => (L, h, p) => {
  const { r = 8, wood = R.wood } = o, a = p.ba ?? 0, d = p.draw ?? 0, q = (t, k) => at(h, a, t, k), bend = 3 + d * 2, tip = r - d;
  let prev = null; for (let i = -8; i <= 8; i++) { const u = i / 8, c = q(1 - bend * u * u, tip * u); if (prev) L.line(...prev, ...c, [INT(wood[Math.abs(u) > 0.75 ? 4 : i < 0 ? 3 : 2])]); prev = c; }
  const t0 = q(1 - bend, -tip), t1 = q(1 - bend, tip), str = INT('#CFC5B4');
  if (d > 0.1) { L.line(...t0, p.hN[0] + 1, p.hN[1], [str]); L.line(p.hN[0] + 1, p.hN[1], ...t1, [str]); } else { const m = q(1 - bend + (p.twang ?? 0), 0); L.line(...t0, ...m, [str]); L.line(...m, ...t1, [str]); }
  if (p.arrow) { L.line(p.hN[0] + 1, p.hN[1], ...q(4), [INT(R.linen[4])]); L.px(...q(5), R.iron[4]); L.px(...q(4), R.iron[3]); L.px(p.hN[0] + 1, p.hN[1] - 1, '#C23A34'); L.px(p.hN[0] + 2, p.hN[1] - 1, '#C23A34'); }
};
export const crossbowGun = (L, h, a, p) => {
  const q = (t, k) => at(h, a, t, k), b = p.cocked ? 2.5 : 1, s = q(p.cocked ? 2 : 6.5, 0), str = INT('#8C90A0');
  L.line(...q(8 - b, -5), ...s, [str]); L.line(...s, ...q(8 - b, 5), [str]);
  L.line(...q(-4, 0), ...q(8, 0), [INT(R.wood[4]), INT(R.wood[2])]); L.line(...q(-5, 0), ...q(-3, 1), [INT(R.wood[3]), INT(R.wood[1])]);
  let pv = null; for (let i = -5; i <= 5; i++) { const u = i / 5, c = q(8.5 - b * u * u, 5 * u); if (pv) L.line(...pv, ...c, [INT(R.iron[i < 1 ? 4 : 2]), INT(R.iron[1])]); pv = c; }
  if (p.cocked) { L.px(...q(9.5, 0), R.iron[3]); L.px(...q(10.5, 0), R.iron[4]); }
  if (p.shot) for (const [t, k] of [[10, 0], [11, 0], [12, 0], [13, -1.5], [13, 1.5]]) { const c = q(t, k); L.fx.push({ x: c[0], y: c[1], c: [248, 246, 238, 255], under: true }); }
};
export const SHIELD = {
  heater: ['0333332.', '3tsssrq1', '3tsxxrq1', '3sxyxwq1', '3ssxwrq1', '3ssrwrq1', '3srrrqp1', '.2rrqp1.', '..2qp1..', '...11...'],
  kite: ['.33322..', '3tsssrq1', '3tssyrq1', '3txyyxq1', '3sssxrq1', '3ssrxrq1', '3ssrwqp1', '.3rrrq1.', '.3rrqp1.', '..2qp1..', '..2q11..', '...11...'],
  round: ['..3322..', '.3ttsr2.', '3tssrrq1', '3ts43rq1', '2ss32rq1', '2srrrqp1', '.2rrqp1.', '..1111..'],
  buckler: ['.333..', '3nnm2.', '3n42l1', '2m21l1', '.1ll1.', '..11..'],
  tower: ['.3333332', '3tsssrq1', '3tsyxrq1', '3tyyxwq1', '3tsyxrq1', '3tsyxrq1', '3ssyxrq1', '3ssxwrq1', '3srrrrq1', '2srrrqp1', '.1111111'],
};
export const shield = (rows, ax = 3, ay = 4) => (L, h, p, pal) => L.text(h[0], h[1], rows, pal, ax, ay);
