// Troll (48x48) e dragao (96x96).
import { rng } from '../lib.mjs';
import { R, INT, Layer, figure, sheet, trail, ik, rad, lerp, palette } from './rig.mjs';
import * as G from './gear.mjs';
import * as P from './poses.mjs';
import { ANIM, FULL } from './poses.mjs';

// ---------------------------------------------------------------- troll
const K = 1.5, scl = (p) => { const o = { ...p }; for (const k of ['hip', 'sh', 'hd', 'hN', 'hF', 'fN', 'fF']) if (p[k]) o[k] = [p[k][0] * K, p[k][1] * K]; if (p.dx) o.dx = p.dx * K; if (p.dy) o.dy = p.dy * K; return o; };
const TB = P.oneHand(1, 12), TROLL = {
  ramps: { S: R.troll, A: R.brown, B: R.leaf, H: R.hairBlack }, shoulder: 6.2, hipW: 3.4,
  arm: { ramp: R.troll, glove: R.troll, r: 2.9, puff: 0.9, len: 15.5, bend: 1 }, armN: { pauldron: R.leather, pauldronR: 4 }, leg: { ramp: R.troll, boot: R.troll, r: 3, len: 12, bootFrom: 2, footLen: 4 },
  torso: { draw: (L, p, pal) => { const [hx, hy] = p.hip, [sx, sy] = p.sh, S = R.troll; L.limb(sx - 1, sy + 5, hx, hy - 1, 8, 7, S); L.limb(sx - 6, sy + 4, sx + 5, sy + 4, 5, 4.4, S, { bias: 0.2 });
    L.ball(sx + 2 + (hx - sx) * 0.6, hy - 5, 5, 5, R.orc, 0.9); L.px(sx + 3 + (hx - sx) * 0.6, hy - 3, R.orc[1]); for (const [x, y] of [[-8, 1], [-6, 0], [-3, -1], [-7, 3], [0, -1], [-9, 4]]) { L.px(sx + x, sy + y, R.leaf[3]); L.px(sx + x + 1, sy + y, R.leaf[2]); L.px(sx + x, sy + y + 1, R.leaf[2]); }
    for (let i = 0; i < 9; i++) { const t = i / 8; L.px(lerp(sx - 7, hx + 6, t), lerp(sy + 3, hy - 1, t), R.leather[i % 2 ? 3 : 4]); L.px(lerp(sx - 7, hx + 6, t), lerp(sy + 4, hy, t), R.leather[1]); }
    for (let x = -7; x <= 7; x++) { const l = 7 + Math.round(Math.sin(x * 1.7) * 1.4) - Math.abs(x) * 0.3; for (let j = 0; j < l; j++) L.px(hx + x + (j / l) * p.skirt, hy + 1 + j, j < 2 ? R.gold[x < 0 ? 2 : 1] : R.brown[Math.max(0, Math.min(4, (x + 20) % 3 === 0 ? 1 : x < 1 ? 3 : 2))]); } L.ball(hx + 1, hy + 2, 1.8, 1.8, R.bone); L.px(hx + 1, hy + 2, '#1A1420'); } },
  head: { rows: ['......CC.CC.....', '.....CDCCDC.C...', '....bccccccCC...', '...cddeddddcc...', '..cdeeeedddddc..', '..cdeedddddddc..', 'dcccabbbccbbbbc.', 'edcdcay@cdcay@d.', '.dbcddccdddccdd.', '..bcddcceeeddee.', '..bbcccbdddddde.', '..b*bbabbccccdc.', '..c*aa%%%a*bbcc.', '..cdaaa%%aa*dc..', '...cdddccccddc..', '....bbccccbb....'], ax: 6, dx: 3, dy: 3 },
  weapon: (L, h, a, p) => { const len = G.fit(L, h, a, 19, 4), q = (t, k) => G.at(h, a, t, k); L.limb(...q(-3), ...q(len), 1.1, 4, R.wood); for (let i = 0; i < 5; i++) { const c = q(4 + i * len / 6, (i % 2 ? 1 : -1) * (0.6 + i * 0.3)); L.px(...c, R.wood[1]); } for (const [t, s] of [[len - 1, -4.3], [len - 5, -3.4], [len + 1, 3.6], [len - 4, 3.2], [len + 4, 0]]) { L.px(...q(t, s), R.bone[4]); L.px(...q(t, s * 0.85), R.bone[2]); } },
  anims: {
    ...TB, idle: (i) => { const p = TB.idle(i); return { ...p, hN: [-8, -5 + p.b], hF: [7, -4 + p.b], wa: -106 }; }, walk: (i) => { const p = TB.walk(i); return { ...p, hN: [-7 - p.sw * 1.5, -5 + p.bob], hF: [7 + p.sw * 2, -4 + p.bob], wa: -108 + p.sw * 5 }; },
    run: (i) => { const p = TB.run(i); return { ...p, hN: [-7 - p.sw, -9 + p.bob], hF: [8 + p.sw * 2, -4 + p.bob], wa: -140 + p.sw * 8 }; },
    defend: (i) => { const p = TB.defend(i); return { ...p, hF: [6, -13], hN: [1, -12], wa: -62 + i * 6, headLast: false }; },
  },
};
export function renderTroll() {
  const out = []; TROLL.pal = palette(TROLL.ramps); TROLL.pal['%'] = INT('#6B2A33');
  for (const a of FULL) { const row = []; for (let i = 0; i < ANIM[a][0]; i++) {
    const g = (j) => { const p = scl(TROLL.anims[a](j)); p.toeN = p.toeF = 0; p.farBack = a !== 'defend'; p.headLast = a !== 'defend' && !(a === 'attack' && j === 2); delete p.blink; if (a === 'attack' && j === 3) { p.hN = [9, -13]; p.wa = 18; } if (a === 'attack' && j === 4) { p.hN = [8, -9]; p.wa = 34; } return p; }, p = g(i), B = new Layer(110, 110, 55, 90); if (!p.rot) B.bounds = [-23, -44, 22, 1];
    if (p.down) { p.dx = [0, 13, 19, 19][p.down]; p.dy = [0, -7, -10, -9][p.down]; }
    let L = figure(TROLL, p, B); if (p.down) { const q = B.like(); TROLL.weapon(q, [-14, -4], 4, {}); q.stamp(L, 0); L = q; }
    if (p.trail) { const o = g(i - 1), tip = (z) => G.at(z.hN, z.wa, G.fit(B, z.hN, z.wa, 20, 2)); L.fx.push(...trail([p.sh[0], p.sh[1] + 2], tip(o), tip(p), { w: 8 })); }
    if (a === 'attack' && (i === 3 || i === 4)) { const r = rng('troll' + i); for (let k = 0; k < 10; k++) { const x = 13 + r.int(-8, 8), y = -r.int(0, i === 3 ? 7 : 4), c = r.pick([[178, 145, 104], [143, 110, 76], [110, 81, 58]]); for (const [u, v] of [[0, 0], [1, 0], [0, 1]]) L.fx.push({ x: x + u, y: y + v, c: [...c, 255], under: true }); } }
    row.push(L.frame(48, 48, 24, 45, { name: `troll/${a}${i}`, shadow: [p.down ? 0 : 1, 0, p.down ? 19 : 14, 3] })); } out.push(row); }
  return sheet(out, 48, 48);
}

// ---------------------------------------------------------------- dragao
const D = R.dragon, BL = R.thatch, MB = ['#241030', '#401A3E', '#662843', '#8F3E48', '#C06A55'], HORN = R.bone;
const curve = (pts, n = 5) => { const o = []; for (let i = 0; i + 1 < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; o.push([0, 1, 2].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } } o.push(pts[pts.length - 1]); return o; };
const HEADS = {
  shut: ['..4..................', '..34......4..........', '...34.....33.........', '...233...c33c........', '....2332cddcc........', '.b...bccddeddcc......', '.cbbccddeeeedddcc.cc.', '..ccddddey@edddddddcc', '.bbcdddddyydddddddd@c', 'cb.bccdddddddddccccdc', '..bbccccdddccc*bb*bc.', '..b.bbbcccccccccccb..', '......bbVWWWVVVVV....', '........VVVV.........'],
  open: ['..4..................', '..34......4....ccc...', '...34.....33.ccdddcc.', '...233...c33cddddddcc', '....2332cddcdddddd@cb', '.b...bccddeddddccccb.', '.cbbccddeeeddcc*bb*..', '..ccddddey@edb%%%%...', '.bbcdddddyyda%%......', 'cb.bccddddda%f.......', '..bbccccdddb%%%......', '..b.bbbccccccb%*%*...', '......bbVccccccccc...', '........VVWWWVVcc....', '...........VVV.......'],
};
const dpal = () => { const m = {}; [...'abcde'].forEach((c, i) => { m[c] = INT(D[i]); }); [...'1234'].forEach((c, i) => { m[c] = INT(HORN[i + 1]); }); m.V = INT(BL[2]); m.W = INT(BL[3]); m['*'] = INT('#F8F6EE'); m.y = INT(R.fire[4]); m['@'] = INT('#1A1018'); m['%'] = INT('#5A1420'); m.f = INT(R.fire[2]); return m; };
function wing(L, s, w, far) { // w: [cotovelo, punho, dedos...] relativos ao ombro
  const pt = w.map(([x, y]) => [s[0] + x, s[1] + y]), [el, wr, ...f] = pt, m = far ? MB.map((_, i) => MB[Math.max(0, i - 1)]) : MB, q = L.like(), edge = [s, el, wr];
  const outline = [s, el, wr]; f.forEach((a, i) => { outline.push(a); const n = f[i + 1] ?? [s[0] - 6, s[1] + 8], c = [(a[0] + n[0]) / 2, (a[1] + n[1]) / 2], d = [wr[0] - c[0], wr[1] - c[1]]; outline.push([c[0] + d[0] * 0.2, c[1] + d[1] * 0.2]); }); outline.push([s[0] - 6, s[1] + 8]);
  q.poly(outline, (x, y) => { let best = 9, bi = 0; f.forEach((a, i) => { const dx = a[0] - wr[0], dy = a[1] - wr[1], l = Math.hypot(dx, dy) || 1, t = Math.max(0, Math.min(1, ((x - wr[0]) * dx + (y - wr[1]) * dy) / (l * l))), d = Math.hypot(x - wr[0] - dx * t, y - wr[1] - dy * t); if (d < best) { best = d; bi = i; } }); const u = Math.hypot(x - wr[0], y - wr[1]); return m[Math.max(0, Math.min(4, Math.round(best < 1.2 ? 1 : best < 3 ? 3.2 : 2.4 - (u > 20 ? 0.7 : 0) + ((x + y * 2) % 11 === 0 ? 0.6 : 0))))]; });
  f.forEach((a) => q.tube([[...wr, 1.3], [(wr[0] + a[0]) / 2, (wr[1] + a[1]) / 2 - 0.5, 1], [...a, 0.6]], far ? MB : D, { bias: far ? -0.4 : 0.3 }));
  q.tube([[...s, 3.4], [...el, 2.2], [...wr, 1.6]], D, { bias: far ? -0.8 : 0.2 }); q.line(wr[0], wr[1], wr[0] + 1, wr[1] - 4, [INT(HORN[4]), INT(HORN[2])]); L.stamp(q, 1);
}
// asas: abertas p/ cima, meio, para baixo, recolhidas
const WG = { up: [[-7, -13], [-3, -27], [-16, -37], [-29, -31], [-33, -18]], mid: [[-11, -9], [-16, -20], [-36, -22], [-40, -9], [-31, 2]], low: [[-10, -2], [-19, -5], [-36, 10], [-28, 18], [-16, 18]], fold: [[-8, -9], [-1, -19], [-20, -14], [-26, -4], [-23, 5]], rest: [[-8, -7], [-2, -15], [-22, -9], [-26, 1], [-22, 8]], droop: [[-9, -3], [-12, -9], [-27, 2], [-26, 9], [-18, 10]] };
const mix = (a, b, t) => a.map((p, i) => [lerp(p[0], b[i][0], t), lerp(p[1], b[i][1], t)]);
const DP = {
  idle: (i) => { const s = Math.sin((i / 4) * 6.283); return { y: [0, 0, 1, 1][i], w: mix(WG.fold, WG.rest, 0.5 + s * 0.5), neck: [[4, -14], [11, -23], [17, -28 + [0, 0, 1, 1][i]]], tail: [[-13, -1], [-24, 5 + s], [-33, 1 + s * 2], [-39, -5 + s * 3]] }; },
  walk: (i) => { const s = Math.sin((i / 6) * 6.283), f = (o) => { const ph = (i / 6 + o) % 1; return ph < 0.5 ? [5 - 20 * ph, 0] : [-5 + (ph - 0.5) * 20, -Math.sin((ph - 0.5) * 6.283) * 4]; }; return { y: [1, 0, 0, 1, 0, 0][i], w: mix(WG.fold, WG.rest, 0.5 + s * 0.4), neck: [[5, -13], [12, -22], [19, -26 + [1, 1, 0, 1, 1, 0][i]]], tail: [[-13, -1], [-24, 4], [-33, 1 + s * 3], [-38, -4 + s * 4]], feet: [f(0.5), f(0), f(0), f(0.5)] }; },
  run: (i) => { const t = [0, 0.45, 1, 1, 0.6, 0.2][i], up = [0, -2, -4, -3, -1, 0][i], w = i < 2 ? mix(WG.up, WG.mid, t * 2) : i < 4 ? mix(WG.mid, WG.low, [0, 0, 0.6, 1][i]) : mix(WG.low, WG.up, [0, 0, 0, 0, 0.45, 0.8][i]); return { y: -13 + up, fly: true, w, neck: [[8, -9], [17, -14], [25, -15 - up * 0.5]], tail: [[-13, 0], [-24, 2 - up], [-33, 5 - up], [-40, 4 - up * 1.5]] }; },
  attack: (i) => [
    { dx: 0, y: 0, w: WG.fold, neck: [[2, -14], [5, -25], [9, -31]], tail: [[-13, 0], [-24, 5], [-33, 3], [-39, -3]] },
    { dx: -3, y: 1, w: mix(WG.fold, WG.up, 0.75), neck: [[-1, -14], [-2, -26], [3, -33]], tail: [[-13, 1], [-23, 7], [-31, 8], [-37, 3]], glow: 1 },
    { dx: -8, y: 0, w: WG.up, neck: [[5, -12], [11, -21], [15, -24]], tail: [[-13, 0], [-24, 4], [-34, 1], [-40, -6]], open: true, glow: 2, fire: 0.4 },
    { dx: -11, y: -1, w: mix(WG.up, WG.mid, 0.6), neck: [[6, -9], [12, -15], [15, -17]], tail: [[-13, -1], [-24, 1], [-34, -5], [-40, -13]], open: true, fire: 1 },
    { dx: -11, y: 0, w: mix(WG.up, WG.mid, 0.9), neck: [[6, -8], [12, -14], [15, -15]], tail: [[-13, 0], [-24, 2], [-34, -3], [-40, -10]], open: true, fire: 1.15 },
    { dx: -4, y: 0, w: WG.fold, neck: [[4, -13], [10, -21], [16, -25]], tail: [[-13, 0], [-24, 4], [-33, 1], [-39, -4]], open: true, fire: 0.01 },
  ][i],
  defend: (i) => ({ y: 1 + (i > 0 ? 1 : 0), w: [WG.fold, mix(WG.fold, WG.mid, 0.6), mix(WG.fold, WG.mid, 0.7)][i], neck: [[[2, -12], [6, -18], [13, -20]], [[1, -10], [4, -14], [11, -14]], [[1, -10], [3, -14], [10, -14]]][i], tail: [[-13, 1], [-22, 7], [-30, 9], [-37, 7]] }),
  hit: (i) => ({ y: 0, dx: i ? 0 : -2, w: i ? WG.fold : mix(WG.fold, WG.up, 0.6), neck: [[[0, -14], [-1, -25], [5, -31]], [[3, -14], [8, -24], [14, -29]]][i], open: i === 0, tail: [[-13, 0], [-23, 6], [-32, 6 - i * 4], [-38, 10 - i * 12]] }),
  death: (i) => [
    { y: 0, w: mix(WG.fold, WG.up, 0.8), neck: [[-1, -14], [-2, -26], [3, -33]], open: true, tail: [[-13, 0], [-23, 6], [-32, 6], [-38, 11]] },
    { y: 3, w: mix(WG.up, WG.mid, 0.5), neck: [[5, -13], [12, -21], [18, -22]], open: true, tail: [[-13, 0], [-24, 5], [-33, 8], [-40, 8]] },
    { y: 8, w: mix(WG.mid, WG.droop, 0.6), neck: [[8, -8], [17, -11], [24, -7]], open: true, tail: [[-13, 1], [-24, 5], [-33, 6], [-40, 5]], lie: 0.6 },
    { y: 13, w: WG.droop, neck: [[9, -2], [18, 0], [26, 1]], open: true, tail: [[-13, 2], [-24, 5], [-33, 6], [-40, 5]], lie: 1 },
    { y: 14, w: WG.droop, neck: [[9, -1], [18, 2], [26, 3]], tail: [[-13, 2], [-24, 5], [-33, 5], [-40, 4]], lie: 1, dead: true },
    { y: 14, w: mix(WG.droop, WG.low, 0.15), neck: [[9, -1], [18, 2], [26, 3]], tail: [[-13, 2], [-24, 5], [-33, 5], [-40, 4]], lie: 1, dead: true },
  ][i],
  victory: (i) => ({ y: [0, -1, -1, 0][i], w: [WG.fold, WG.up, mix(WG.up, WG.mid, 0.35), WG.up][i], neck: [[[3, -14], [7, -25], [13, -30]], [[2, -14], [3, -26], [8, -33]], [[2, -14], [3, -26], [8, -33]], [[3, -14], [5, -26], [10, -32]]][i], open: i > 0, fire: i === 2 ? 0.01 : 0, tail: [[-13, 0], [-24, 4], [-33, 0], [-39, -6 - i * 2]] }),
};
function dragon(a, i) {
  const L = new Layer(150, 150, 75, 118), p = DP[a](i), pal = dpal(), y = p.y, chest = [3, -31 + y], hip = [-14, -28 + y], part = (fn, occ = 1) => { const q = L.like(); fn(q); L.stamp(q, occ); };
  const claw = (q, x, yy, f) => { for (let k = 0; k < 3; k++) { q.px(x + 1 + k * 2, yy, HORN[f ? 2 : 4]); q.px(x + 2 + k * 2, yy, HORN[f ? 1 : 2]); } };
  const legD = (sx, sy, gx, hind, far, o) => part((q) => { // coxa, canela, pata com garras
    const f = p.fly ? [sx - 9, sy + 13] : p.lie ? [gx + 9 * p.lie, 0] : [gx + (o?.[0] ?? 0), o?.[1] ?? 0], an = [f[0] - 1, f[1] - 3], k = ik([sx, sy], an, hind ? 25 : 25, hind ? -1 : 1), b = far ? -1 : 0;
    q.tube([[sx, sy, hind ? 7.5 : 5.2], [k[0], k[1], hind ? 4 : 3.2], [an[0], an[1], 2.4]], D, { bias: b, scales: 0.7 }); q.limb(f[0] - 1, f[1] - 1.6, f[0] + 4, f[1] - 1.2, 1.9, 1.5, D, { bias: b }); claw(q, f[0], f[1], far); });
  const fl = p.feet ?? [[0, 0], [0, 0], [0, 0], [0, 0]], up = [chest[0] + 1, chest[1] - 7];
  wing(L, [up[0] + 5, up[1]], p.w.map(([x, yy]) => [x * 0.9 + 6, yy * 1.02 - 2]), true);
  legD(hip[0] + 5, hip[1] + 4, -10, true, true, fl[0]); legD(chest[0] + 5, chest[1] + 4, 13, false, true, fl[1]);
  const tail = p.tail.map(([x, yy], k) => [hip[0] + x * (p.fly ? 0.74 : 0.74), Math.min(-2, hip[1] + 10 + yy), [6, 4, 2.6, 1.2][k]]).reverse(), neck = p.neck.map(([x, yy], k) => [chest[0] + 4 + x, Math.min(-5, chest[1] + yy), [6.2, 4.6, 4][k]]);
  const spine = curve([...tail, [hip[0], hip[1], 10], [(hip[0] + chest[0]) / 2, chest[1] + 2, 10.5], [chest[0] + 1, chest[1], 10], ...neck]);
  part((q) => { // espinhos dorsais antes do corpo
    let acc = 0; for (let k = 1; k < spine.length - 2; k++) { const [x0, yy0] = spine[k - 1], [x, yy, r] = spine[k], l = Math.hypot(x - x0, yy - yy0); acc += l; if (acc < 4.2) continue; acc = 0; const nx = (yy - yy0) / l, ny = -(x - x0) / l, h = 2 + r * 0.32; q.poly([[x + nx * (r - 1.5) - ny * 2, yy + ny * (r - 1.5) + nx * 2], [x + nx * (r + h) - (x - x0) / l * 2, yy + ny * (r + h) - (yy - yy0) / l * 2], [x + nx * (r - 1.5) + ny * 2, yy + ny * (r - 1.5) - nx * 2]], HORN[k % 2 ? 3 : 2]); }
    const [tx, ty] = tail[0], [ux, uy] = tail[1], tl = Math.hypot(tx - ux, ty - uy) || 1, dx = (tx - ux) / tl, dy = (ty - uy) / tl; q.poly([[tx - dy * 3.5 - dx, ty + dx * 3.5 - dy], [tx + dx * 6, ty + dy * 6], [tx + dy * 3.5 - dx, ty - dx * 3.5 - dy]], D[3]); }, 0);
  part((q) => q.tube(spine, D, { belly: BL, scales: 0.8, bellyAt: 0.42 }));
  legD(hip[0] - 1, hip[1] + 5, -18, true, false, fl[2]); legD(chest[0] + 1, chest[1] + 5, 7, false, false, fl[3]);
  wing(L, up, p.fly ? p.w.map(([x, yy]) => [x * 1.12, yy * 1.05]) : p.w, false);
  const n1 = neck[2]; part((q) => { q.text(n1[0], n1[1], p.open ? HEADS.open : HEADS.shut, pal, 6, 8); if (p.dead) { q.px(n1[0] + 3, n1[1] - 1, D[1]); q.px(n1[0] + 4, n1[1] - 1, D[1]); q.px(n1[0] + 3, n1[1], D[3]); q.px(n1[0] + 4, n1[1], D[3]); } if (p.glow) for (const [x, yy] of [[4, 4], [5, 5], [3, 5]]) q.px(n1[0] + x, n1[1] + yy, R.fire[3]); });
  if (p.glow) for (let k = 0; k < 5; k++) L.px(neck[1][0] + 3 + (k % 2), neck[1][1] + 1 + k * 1.2, R.fire[k % 2 ? 4 : 3]);
  const M = p.dx ? L.move(p.dx, 0) : L, mouth = [n1[0] + 10 + (p.dx ?? 0), n1[1] + 2];
  if (p.fire > 0.1) { // cone de fogo turbulento
    const g = rng('fogo' + i), len = 28 * Math.pow(p.fire, 0.6), dirA = 0.5, blobs = []; for (let k = 0; k < 80 * p.fire; k++) { const t = Math.pow(g(), 0.8), sp = (g() - 0.5) * (0.6 + t * 1.5), d = t * len, x = mouth[0] + Math.cos(dirA + sp * 0.55) * d, yy = Math.min(-1, mouth[1] + Math.sin(dirA + sp * 0.55) * d), r = 1.3 + t * 4.6 * (0.7 + g() * 0.5); blobs.push([x, yy, r, t]); }
    const heat = new Map(); for (const [x, yy, r, t] of blobs) for (let v = -Math.ceil(r); v <= r; v++) for (let u = -Math.ceil(r); u <= r; u++) { const d = Math.hypot(u, v) / r; if (d > 1 || yy + v > 1) continue; const key = Math.round(x + u) + ',' + Math.round(yy + v); heat.set(key, (heat.get(key) ?? 0) + (1 - d) * (1.0 - t * 0.55)); }
    for (let [key, h] of heat) { const [x, yy] = key.split(',').map(Number); h *= Math.min(1, Math.max(0, (47 - x) / 6)) * (0.8 + 0.3 * Math.sin(x * 0.9 + yy * 0.55 + i * 2) + 0.25 * Math.sin(yy * 1.1 - x * 0.4)); if (h < 0.4) continue; const c = h > 6 ? [255, 250, 214] : h > 3.6 ? [255, 235, 138] : h > 2 ? [249, 163, 43] : h > 0.95 ? [224, 90, 30] : [168, 42, 34]; M.fx.push({ x, y: yy, c: [...c, 255], under: x < mouth[0] + 1 }); }
  } else if (p.fire) { const g = rng('fum' + a + i); for (let k = 0; k < 4; k++) { const x = mouth[0] + 2 + k * 3, yy = mouth[1] - k * 3 - g.int(0, 2), r = 1.5 + k * 0.5; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) if (u * u + v * v <= r * r) M.fx.push({ x: x + u, y: yy + v, c: [170, 160, 158, 190 - k * 35], under: true }); } }
  if (a === 'death' && i > 1 && i < 5) { const g = rng('po' + i); for (let k = 0; k < 9; k++) { const x = g.int(-36, 34), r = 2 + g() * (i === 3 ? 3.5 : 2); for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) if (u * u + v * v <= r * r) M.fx.push({ x: x + u, y: Math.min(1, v - 1), c: [190, 176, 152, i === 4 ? 110 : 190], under: i === 4 }); } }
  return [M, p];
}
export function renderDragon() { return sheet(FULL.map((a) => Array.from({ length: ANIM[a][0] }, (_, i) => { const [L, p] = dragon(a, i); return L.frame(96, 96, 47, 90, { name: `dragon/${a}${i}`, shadow: [-2 + (p.dx ?? 0), 0, p.fly ? 24 : 34, p.fly ? 3 : 4.5] }); })), 96, 96); }
export const DEV = { troll: renderTroll, dragon: renderDragon };
