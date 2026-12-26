// Cavalaria 48x48: cavalo articulado + cavaleiro montado.
import { R, INT, Layer, figure, sheet, trail, ik, darker } from './rig.mjs';
import * as G from './gear.mjs';
import { ANIM, FULL } from './poses.mjs';
import { HEAD, TORSO } from './humans.mjs';

const HH = ['...E.D.....', '..DEDDC....', '.DEEDDDC...', 'DEED@DDDDC.', 'DEEDDDDDDDC', 'CDDDCCCDDAB', '.CCCB..CCB.'];
const HB = ['...4.3.....', '..34432....', '.3443332...', '344@433332.', '34433444332', 'CDDDCCC33AB', '.CCCB..CCB.'];
/** cavalo: b = {y, pitch, neck:[dx,dy], feet:[[x,y]x4] (tras-longe, frente-longe, tras-perto, frente-perto), tail} */
export function horse(L, h, b) {
  const pal = h.pal, H = h.ramp, a = (b.pitch * Math.PI) / 180, co = Math.cos(a), si = Math.sin(a), B = (x, y) => [x * co - (y + 14) * si * -1 * -1, x * si + (y + 14) * co - 14 + b.y], part = (fn, occ = 1) => { const q = L.like(); fn(q); L.stamp(q, occ); };
  const legF = (q, x, y, f, far, hind) => {
    const s = B(x, y), an = [f[0] - (f[2] ? 1 : 0), f[1] - 1.6], k = ik(s, an, 12.6, hind ? 1 : -1), bs = far ? -1 : 0, sock = h.sock ?? H;
    q.limb(...s, ...k, hind ? 2.7 : 2.3, 1.35, H, { bias: bs }); q.limb(...k, ...an, 1.3, 1.1, (t) => (t > 0.55 ? sock : H), { bias: bs });
    const fx = Math.round(f[0]), fy = Math.round(f[1]); for (let i = -1; i <= 1; i++) { q.px(fx + i, fy, R.brown[1]); q.px(fx + i, fy - 1, R.brown[far ? 1 : 3 - (i > 0 ? 1 : 0)]); }
  };
  const T = B(-12, -17), tl = b.tail ?? 0;
  part((q) => { q.limb(T[0], T[1], T[0] - 3 - tl * 0.6, T[1] + 3 - tl * 0.5, 1.6, 2, h.mane); q.limb(T[0] - 3 - tl * 0.6, T[1] + 3 - tl * 0.5, T[0] - 3 - tl * 1.3, T[1] + 10 - tl * 1.2, 2, 0.8, h.mane); }, 0);
  part((q) => { legF(q, -7, -11, b.feet[0], true, true); legF(q, 6, -11, b.feet[1], true, false); });
  const N0 = B(7, -17), hx = 14 + b.neck[0], hy = -25 + b.neck[1] + b.y + 14 * si;
  part((q) => { q.limb(...B(-6, -15), ...B(5, -15), 5, 4.7, H); q.ball(...B(-7.5, -15.2), 5, 5.2, H); q.ball(...B(6.5, -15), 4.6, 4.9, H); });
  part((q) => { legF(q, -8.5, -12, b.feet[2], false, true); legF(q, 5, -11.5, b.feet[3], false, false); });
  part((q) => q.limb(...N0, hx - 1, hy + 1, 4.2, 2.6, H), 0);
  if (h.cloth) h.cloth(part, B, b, [N0, [hx, hy]], pal);
  // crina e cabeca
  const maneN = (q) => { for (let i = 0; i <= 10; i++) { const t = i / 10, x = N0[0] - 3 + (hx - 2 - N0[0]) * t, y = N0[1] - 3.5 + (hy - 1 - N0[1]) * t, w = 1.5 + Math.sin(i * 1.9) * 0.8 + tl * 0.25; for (let k = 0; k < w + 1; k++) q.px(x - k + 0.5, y + k * 0.6 + 0.5, h.mane[k === 0 ? 3 : (i + k) % 3 ? 2 : 1]); } };
  if (!h.noMane) part(maneN, 0);
  part((q) => { q.text(hx, hy, h.plate ? HB : HH, pal, 3, 3); q.line(hx + 4, hy, hx + 4, hy + 2, [INT(R.leather[1])]); q.px(hx + 4, hy + 2, R.gold[4]); if (h.crest) h.crest(q, hx, hy, b); if (b.eyeShut) { q.px(hx + 1, hy, H[1]); } });
  if (b.reins !== false) L.line(hx + 4, hy + 2, ...B(4, -20), [INT(R.leather[1])]);
  if (!h.cloth) part((q) => { for (let j = 0; j < 9; j++) for (let i = -5; i <= 4; i++) { const p = B(i, -20 + j), e = j === 8 || i === -5 || i === 4; q.px(p[0], p[1], e ? R.gold[i < 0 ? 3 : 2] : R.TEAM[Math.max(1, Math.min(4, 4 - Math.floor(j / 3) - (i > 1 ? 1 : 0)))]); } }, 1);
  part((q) => { q.line(...B(-5, -20.5), ...B(3, -20.5), [INT(R.leather[3]), INT(R.leather[1])]); q.px(...B(-5, -21.5), R.leather[3]); q.px(...B(3, -21.5), R.leather[2]); }, 0);
  return { B, head: [hx, hy] };
}
/** manto longo com dobras e barra; frente e garupa balancam */
const caparison = (o = {}) => (part, B, b, [N0, hd]) => {
  const T = R.TEAM, trim = o.trim ?? R.gold, sw = b.swing ?? 0;
  part((q) => { for (let x = -12; x <= 11; x += 0.5) { const top = -20 + (x < -8 ? (-8 - x) * 0.9 : 0) + (x > 7 ? (x - 7) * 0.6 : 0), len = (o.len ?? 13) - (x > -2 && x < 3 ? 2 : 0) + Math.sin(x * 1.3) * 0.8, n = Math.max(1, Math.round(len * 1)); for (let j = 0; j <= n; j++) { const t = j / n, p = B(x, top + j), f = Math.sin(x * 0.95 + t * 1.2), px = p[0] - sw * t * t * 1.5; q.px(px, p[1], j >= n - 1 ? trim[f > 0.2 ? 4 : 2] : T[Math.max(0, Math.min(4, Math.round(2.6 + f * 0.9 - t * 0.9 + (j < 3 ? 0.8 : 0) - (x > 7 ? 0.6 : 0))))]); } } if (o.emblem) { const c = B(-7, -13); for (const [i, j] of [[0, -2], [0, -1], [0, 0], [0, 1], [0, 2], [-1, -1], [1, -1], [-2, -1], [2, -1]]) q.px(c[0] + i - sw * 0.2, c[1] + j, trim[i <= 0 ? 4 : 3]); } });
  part((q) => { const [hx, hy] = hd; for (let i = 0; i <= 24; i++) { const t = i / 24, x = N0[0] + (hx - N0[0]) * t, y = N0[1] + (hy - N0[1]) * t, r = 5 - 2 * t; for (let k = -r; k <= r; k += 0.5) { const px = x + k * 0.8, py = y + k * 0.55; q.px(px, py, o.neckIron ? R.iron[Math.max(0, Math.min(4, 3 - Math.round((k + r) / r * 1.3) + (i % 5 === 0 ? -1 : 0) + (k < -r + 1 ? 1 : 0)))] : T[Math.max(0, Math.min(4, Math.round(3 - (k / r) * 1.2 + Math.sin(i * 0.9) * 0.5)))]); } } }, 1);
};
const plate = (part, B, b, nk, pal) => {
  caparison({ len: 11, trim: R.iron, neckIron: true })(part, B, b, nk, pal);
  part((q) => { for (let j = 0; j < 7; j++) for (let i = 0; i < 6 - Math.abs(j - 2) * 0.6; i++) { const p = B(6 + i, -17 + j); q.px(p[0], p[1], R.iron[Math.max(1, 4 - Math.floor((i + j) / 2.6))]); } q.px(...B(8, -14), R.gold[4]); q.px(...B(9, -14), R.gold[2]); });
};
const crestPlume = (q, hx, hy, b) => { const s = (b.tail ?? 0) * 0.5; for (let i = 0; i < 7; i++) { const x = hx - i * 0.7 - s * i * 0.15, y = hy - 4 - Math.sin(i / 2.2) * 2.6 + i * 0.35; q.px(x, y, R.TEAM[4]); q.px(x, y + 1, R.TEAM[3]); q.px(x - 1, y + 1, R.TEAM[2]); } };

const F = (hf, ff, hn, fn) => [hf, ff, hn, fn];
const stand = F([-6, 0], [8, 0], [-10, 0], [5, 0]);
const cyc = (ph, amp, lift, x) => { ph = ((ph % 1) + 1) % 1; if (ph < 0.5) return [x + amp - amp * 4 * ph, 0]; const q = (ph - 0.5) * 2; return [x - amp + amp * 2 * q, -Math.sin(q * Math.PI) * lift, q < 0.5]; };
export const HP = {
  idle: (i) => ({ y: 0, pitch: 0, neck: [[0, 0], [0, 0], [0, 1], [0, 1]][i], feet: i === 2 ? F([-6, 0], [8, 0], [-10, 0], [6, -1]) : stand, tail: [0, 1, 2, 1][i], swing: 0 }),
  walk: (i) => { const p = i / 6; return { y: [0, 0, 1, 0, 0, 1][i], pitch: 0, neck: [[0, 1, 1, 0, 1, 1][i], [0, 1, 1, 0, 1, 1][i]], feet: F(cyc(p + 0.5, 4, 3, -8), cyc(p + 0.75, 4, 3, 7), cyc(p, 4, 3, -8), cyc(p + 0.25, 4, 3, 7)), tail: 1.5 + Math.sin(p * 6.28), swing: Math.sin(p * 6.28) }; },
  run: (i) => [
    { y: 0, pitch: 3, neck: [0, 3], feet: F([-4, 0], [10, -4, 1], [-7, 0], [6, -5, 1]), tail: 5, swing: 1.5 },
    { y: -1, pitch: -3, neck: [0, 1], feet: F([-9, 0], [14, -5], [-12, 0], [11, -6]), tail: 6, swing: 2 },
    { y: -3, pitch: -4, neck: [1, 1], feet: F([-15, -3, 1], [16, -3], [-17, -5, 1], [14, -5]), tail: 7, swing: 2.5 },
    { y: -1, pitch: 2, neck: [1, 3], feet: F([-13, -7, 1], [12, 0], [-14, -5, 1], [9, -1]), tail: 6, swing: 2 },
    { y: 0, pitch: 4, neck: [0, 4], feet: F([-8, -7, 1], [5, 0], [-10, -6, 1], [2, 0]), tail: 5, swing: 1.5 },
    { y: -2, pitch: 3, neck: [0, 3], feet: F([0, -4], [2, -4, 1], [-3, -3], [-1, -5, 1]), tail: 5, swing: 1.5 },
  ][i],
  attack: (i) => [
    { y: 1, pitch: -5, neck: [-1, 0], feet: F([-5, 0], [9, 0], [-9, 0], [7, -2, 1]), tail: 1, swing: 0 },
    { y: 0, pitch: -15, neck: [-2, 2], feet: F([-5, 0], [12, -9, 1], [-9, 0], [9, -8, 1]), tail: 2, swing: -1 },
    { y: -2, pitch: -8, neck: [0, 2], feet: F([-11, 0], [15, -7], [-13, 0], [12, -9]), tail: 5, swing: 2 },
    { y: 0, pitch: 3, neck: [1, 3], feet: F([-14, 0], [12, 0], [-16, -1, 1], [9, 0]), tail: 7, swing: 3 },
    { y: 1, pitch: 3, neck: [0, 4], feet: F([-10, 0], [10, 0], [-13, 0], [6, 0]), tail: 4, swing: 1.5 },
    { y: 0, pitch: 0, neck: [0, 1], feet: F([-7, 0], [9, 0], [-11, 0], [5, 0]), tail: 2, swing: 0 },
  ][i],
  defend: (i) => [{ y: 0, pitch: 0, neck: [-1, -1], feet: stand, tail: 1 }, { y: 1, pitch: -2, neck: [-2, 1], feet: F([-5, 0], [9, 0], [-9, 0], [7, 0]), tail: 0 }, { y: 1, pitch: -2, neck: [-3, 1], feet: F([-5, 0], [9, 0], [-9, 0], [7, 0]), tail: 0 }][i],
  hit: (i) => [{ y: 0, pitch: -9, neck: [-3, -1], feet: F([-6, 0], [9, -4, 1], [-9, 0], [6, -2, 1]), tail: 0, swing: -1 }, { y: 0, pitch: -3, neck: [-1, 0], feet: stand, tail: 1, swing: 0 }][i],
  death: (i) => [
    { y: 0, pitch: -11, neck: [-3, 0], feet: F([-6, 0], [10, -6, 1], [-9, 0], [7, -4, 1]), tail: 0, swing: -1 },
    { y: 3, pitch: 9, neck: [0, 4], feet: F([-9, 0], [7, 0, 1], [-12, 0], [4, 0, 1]), tail: 3, swing: 1 },
    { y: 7, pitch: 6, neck: [1, 6], feet: F([-13, 0], [12, 0], [-15, 0], [10, 0]), tail: 2, swing: 1 },
    { y: 6, pitch: 0, neck: [2, 9], feet: F([-16, -3], [15, -4], [-15, -1], [14, -2]), tail: 1, reins: false },
    { y: 7, pitch: 0, neck: [3, 11], feet: F([-16, -2], [15, -3], [-15, 0], [14, -1]), tail: 0, reins: false, eyeShut: true },
    { y: 7, pitch: 0, neck: [3, 11], feet: F([-16, -2], [15, -3], [-15, 0], [14, -1]), tail: 0, reins: false, eyeShut: true },
  ][i],
  victory: (i) => [{ y: 1, pitch: -4, neck: [-1, 0], feet: stand, tail: 1 }, { y: 0, pitch: -16, neck: [-3, 2], feet: F([-5, 0], [10, -9, 1], [-9, 0], [7, -7, 1]), tail: 3, swing: -1 }, { y: 0, pitch: -19, neck: [-3, 2], feet: F([-5, 0], [12, -11], [-9, 0], [8, -9, 1]), tail: 4, swing: -1 }, { y: 0, pitch: -8, neck: [-2, 1], feet: F([-5, 0], [9, -4, 1], [-9, 0], [6, -2, 1]), tail: 2, swing: 0 }][i],
};
// Poses do cavaleiro em coordenadas da figura (quadril em -7)
const RB = { hip: [0, -7], sh: [0, -14] }, seat = (i, o) => ({ ...RB, ...o });
const HF = [6, -8];
export const RIDE = {
  lance: {
    idle: (i) => seat(i, { sh: [0, -14 + [0, 0, 1, 1][i]], hd: [0, [1, 0, -1, 0][i]], hN: [-7, -8], hF: HF, wa: -96, cape: i * 0.3 }),
    walk: (i) => seat(i, { sh: [0, -14], hd: [0, [0, 1, 0, 0, 1, 0][i]], hN: [-7, -8], hF: HF, wa: -96 + [0, 2, 3, 2, 0, -1][i], cape: 1.5 }),
    run: (i) => seat(i, { sh: [2, -13], hd: [1, [0, 1, 1, 0, 0, 0][i]], hN: [-3, -9], hF: [7, -8], wa: -38 + [0, 2, 3, 2, 0, -1][i], cape: 5 + (i % 2) }),
    attack: (i) => [seat(i, { sh: [-1, -14], hN: [-4, -8], hF: HF, wa: -55 }), seat(i, { sh: [-3, -13], hN: [-5, -10], hF: [4, -10], wa: -20, cape: -1 }), seat(i, { sh: [1, -13], hd: [1, 0], hN: [-3, -10], hF: [6, -9], wa: -4, cape: 4 }), seat(i, { sh: [4, -12], hd: [1, 0], hN: [2, -9], hF: [7, -8], wa: 2, cape: 7 }), seat(i, { sh: [3, -12], hd: [1, 1], hN: [-1, -9], hF: [7, -8], wa: 3, cape: 4 }), seat(i, { sh: [0, -14], hN: [-4, -8], hF: HF, wa: -50, cape: 1 })][i],
    defend: (i) => [seat(i, { hN: [-4, -8], hF: [7, -11], wa: -60 }), seat(i, { sh: [-1, -13], hd: [0, 1], hN: [-5, -8], hF: [7, -12], wa: -45 }), seat(i, { sh: [-2, -13], hd: [0, 1], hN: [-6, -8], hF: [6, -12], wa: -47 })][i],
    hit: (i) => seat(i, { sh: [[-4, -2][i], -13], hd: [[-1, 0][i], 0], hN: [-7, -9], hF: [3, -11], wa: [-60, -75][i], cape: -2 }),
    victory: (i) => seat(i, { sh: [[0, 1, 2, 1][i], -14], hN: [-6, [-12, -16, -17, -16][i]], hF: HF, wa: -94, cape: [0, 2, 3, 2][i] }),
  },
};
RIDE.sword = { ...RIDE.lance,
  idle: (i) => ({ ...RIDE.lance.idle(i), hN: [-6, -7 + [0, 0, 1, 1][i]], wa: -112 }), walk: (i) => ({ ...RIDE.lance.walk(i), hN: [-6, -7], wa: -110 }), run: (i) => ({ ...RIDE.lance.run(i), hN: [-3, -17], wa: -125 + (i % 3) * 4 }),
  attack: (i) => [seat(i, { sh: [-1, -14], hN: [-6, -14], hF: HF, wa: -105 }), seat(i, { sh: [-3, -13], hN: [-7, -19], hF: [4, -10], wa: -140, wBack: true, cape: -1 }), seat(i, { sh: [1, -14], hd: [1, 0], hN: [4, -19], hF: [5, -9], wa: -60, cape: 4, trail: 1 }), seat(i, { sh: [5, -12], hd: [1, 0], hN: [11, -9], hF: [4, -8], wa: 32, cape: 7, trail: 1 }), seat(i, { sh: [4, -12], hd: [1, 1], hN: [9, -6], hF: [4, -8], wa: 58, cape: 4 }), seat(i, { sh: [0, -14], hN: [-5, -8], hF: HF, wa: -80, cape: 1 })][i],
  defend: (i) => ({ ...RIDE.lance.defend(i), hN: [-6, -8], wa: -105 }), hit: (i) => ({ ...RIDE.lance.hit(i), wa: [-80, -100][i] }), victory: (i) => ({ ...RIDE.lance.victory(i), hN: [-4, [-15, -19, -20, -19][i]] }),
};
const fall = (i) => [
  seat(i, { sh: [-4, -13], hd: [-1, 0], hN: [-8, -13], hF: [3, -14], wa: -60, cape: -2 }), seat(i, { sh: [4, -12], hd: [1, 1], hN: [5, -8], hF: [8, -9], wa: 20, noWeapon: true, cape: 3 }),
  { hip: [0, -7], sh: [0, -14], hN: [-5, -16], hF: [6, -15], fN: [-3, 0], fF: [3, 0], rot: 48, dx: -2, dy: 1, noWeapon: true, legs: true },
  { hip: [0, -7], sh: [0, -14], hN: [-5, -16], hF: [4, -10], fN: [-3, 0], fF: [2, 0], rot: 90, dx: -13, dy: -5, noWeapon: true, legs: true, free: true },
  { hip: [0, -7], sh: [0, -14], hN: [-4, -9], hF: [4, -10], fN: [-3, 0], fF: [2, 0], rot: 90, dx: -14, dy: -4, noWeapon: true, legs: true, free: true }, null][i];

const KN = { rows: ['.2344321.', '234r43221', '34rst4321', '.3srs321.', '.23r3211.', '.1233211.', '.gghhggf.', '.hgyxghf.', '.34r3r32.', '.23323221.'.slice(0, 9)] };
export const CAV = {
  light_cavalry: {
    horse: { ramp: R.horseBay, mane: R.hairBlack, sock: R.horseWhite }, kind: 'lance', reach: 18,
    rider: { ramps: { A: R.leather, B: R.linen }, torso: { rows: ['.rsttsrq.', 'grsstsrqf', 'ghrssrqgf', '.hiihhgf.', '.ihiihgf.', '.hhihggf.', '.gghhggf.', '.hgyxghf.', '.rsssrrq.', '.rsrsrrq.'] }, head: { rows: ['....y....', '...344...', '..34432..', '.3444332.', '.3443322.', '1uvwwxwv1', '.2bccccb.', '.2d@d@d..', '.2cdddd..', '.12ccc1..', '..1211...'] }, arm: { ramp: R.linen, fore: R.leather, glove: R.leather, r: 1.4 }, leg: { ramp: R.brown, boot: R.leather, bootFrom: 0.3 }, weapon: G.spear({ fore: 16, back: 8 }), shield: G.shield(G.SHIELD.round) },
  },
  heavy_cavalry: {
    horse: { ramp: R.horseBlack, mane: R.hairBlack, plate: true, cloth: plate, noMane: true }, kind: 'sword', reach: 11,
    rider: { ramps: { A: R.leather, I: R.iron }, torso: { rows: TORSO.tabard.slice(0, 10) }, head: { rows: ['..13331..', '.2344432.', '234444321', '344433321', '3x3xx3x31', '1#4##4##1', '.33333321', '.2#3#3#21', '.33333321', '..233211.', '...111...'] }, arm: { ramp: R.iron, glove: R.steelBlue, r: 1.6, pauldron: R.iron, pauldronR: 2.4 }, leg: { ramp: R.iron, boot: R.steelBlue, bootFrom: 0.4 }, weapon: G.sword({ len: 13 }), shield: G.shield(G.SHIELD.kite) },
  },
  knight: {
    horse: { ramp: R.horseWhite, mane: R.horseWhite, plate: true, cloth: caparison({ len: 14, emblem: true }), noMane: true, crest: crestPlume }, kind: 'lance', reach: 20,
    rider: { ramps: { A: R.gold }, torso: KN, head: { rows: ['...ttss........', '.tttssrr.......', 'tts44srr.......', 'ts3444332......', 'sr34443321.....', 'r.x44433xv.....', '..34444433.....', '..2#####33.....', '..34y43333.....', '..2343#4#2.....', '...33333.......', '....222........'].map((r) => r.slice(0, 11)), ax: 6 }, arm: { ramp: R.iron, glove: R.iron, r: 1.6, pauldron: R.steelBlue, pauldronR: 2.6 }, leg: { ramp: R.iron, boot: R.iron, bootFrom: 0.4, knee: R.gold }, weapon: G.lance, shield: G.shield(G.SHIELD.heater), cape: { ramp: R.TEAM, len: 10, w: 6 } },
  },
};
export function renderCav(def, id) {
  const out = [], hp = def.horse; hp.pal ??= { ...{}, '@': INT('#17121F') }; if (!hp.pal.A) { [...'ABCDE'].forEach((c, i) => { hp.pal[c] = INT(hp.ramp[i]); }); [...'01234'].forEach((c, i) => { hp.pal[c] = INT(R.iron[i]); }); }
  def.rider.leg.len = 9;
  for (const a of FULL) {
    const row = [], n = ANIM[a][0];
    for (let i = 0; i < n; i++) {
      let L = new Layer(96, 96, 48, 80); const b = { neck: [0, 0], ...HP[a](i) }, sx = a === 'attack' && def.kind === 'lance' ? [0, 0, -3, -4, -3, 0][i] : a === 'run' && i === 2 ? -1 : 0, rp = a === 'death' ? fall(i) ?? fall(4) : RIDE[def.kind][a](i);
      if (sx < -1) b.tail = Math.min(b.tail, 4); const { B } = horse(L, hp, b), s = B(-1, -19), rx = Math.round(s[0]), ry = Math.round(s[1] + 7);
      const Rl = L.like(); if (!rp.rot) Rl.bounds = [1 - 24 - rx - sx, 1 - 45 - ry, 46 - 24 - rx - sx, 46 - 45 - ry];
      const F = figure({ ...def.rider, noLegs: !rp.legs, pal: def.rider.pal }, rp, Rl);
      if (!rp.legs) { // perna visivel sobre a sela
        const q = L.like(), lg = def.rider.leg, h0 = [rx - 1, ry - 7], ft = [rx + 3, ry + 2], k = ik(h0, ft, 10, -1);
        q.limb(...h0, ...k, 2, 1.7, lg.ramp); q.limb(...k, ...ft, 1.6, 1.4, (t) => (t > lg.bootFrom ? lg.boot : lg.ramp)); if (lg.knee) q.px(k[0], k[1], lg.knee[4]);
        for (let j = 0; j < 4; j++) { q.px(ft[0] - 1 + j, ft[1] + 1, lg.boot[j < 2 ? 3 : 2]); q.px(ft[0] - 1 + j, ft[1] + 2, lg.boot[1]); } q.px(ft[0], ft[1] + 3, R.gold[2]); q.px(ft[0] + 1, ft[1] + 3, R.gold[1]);
        L.stamp(q, 1);
      }
      L.stamp(rp.free ? F : F.move(rx, ry), 1);
      if (rp.trail) { const pv = RIDE[def.kind][a](i - 1), pb = Rl.bounds, tip = (p) => { const Q = { bounds: pb }; const t = G.at(p.hN, p.wa, G.fit(Q, p.hN, p.wa, def.reach)); return [t[0] + rx, t[1] + ry]; }; L.fx.push(...trail([rp.sh[0] + rx, rp.sh[1] + ry + 1], tip(pv), tip(rp), { w: 5 })); }
      if (sx) L = L.move(sx, 0);
      row.push(L.frame(48, 48, 24, 45, { name: `${id}/${a}${i}`, shadow: [1, 0, a === 'death' && i > 2 ? 18 : 15, 2.4] }));
    }
    out.push(row);
  }
  return sheet(out, 48, 48);
}
