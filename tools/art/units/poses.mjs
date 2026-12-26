// Poses por quadro. Origem = chao entre os pes; y negativo sobe; angulo da arma 0 = direita, -90 = para cima.
export const ANIM = { idle: [4, 5, true], walk: [6, 9, true], run: [6, 13, true], attack: [6, 11, false], defend: [3, 8, false], hit: [2, 9, false], death: [6, 9, false], victory: [4, 7, true] };
export const FULL = ['idle', 'walk', 'run', 'attack', 'defend', 'hit', 'death', 'victory'];

export function idle(i, H = 0) { const s = [0, 0, 1, 1][i], hd = [1, 0, -1, 0][i]; return { hip: [0, -7 - H], sh: [0, -14 - H + s], hd: [0, hd], fN: [-3, 0], fF: [3, 0], b: s, cape: [0, 0.5, 1, 0.5][i], blink: i === 3 }; }
const foot = (ph, amp, lift) => { ph = ((ph % 1) + 1) % 1; if (ph < 0.5) return [amp - amp * 4 * ph, 0, 0]; const q = (ph - 0.5) * 2; return [-amp + amp * 2 * q, -Math.sin(q * Math.PI) * lift, q < 0.45 ? 1 : -1]; };
export function walk(i, H = 0, o = {}) {
  const ph = i / 6, amp = o.amp ?? 4, a = foot(ph, amp, 2.6), b = foot(ph + 0.5, amp, 2.6), bob = [1, 0, 0, 1, 0, 0][i], lag = [0, 1, 0, 0, 1, 0][i], sw = Math.cos(ph * Math.PI * 2);
  return { hip: [0, -7 - H + bob], sh: [1, -14 - H + bob], hd: [0, lag], fN: [a[0], a[1]], toeN: a[2], fF: [b[0], b[1]], toeF: b[2], sw, bob, cape: 2 + Math.sin(ph * 4 * Math.PI) * 0.8, skirt: -sw * 0.8 };
}
export function run(i, H = 0, o = {}) {
  const ph = i / 6, amp = o.amp ?? 6, a = foot(ph, amp, 5), b = foot(ph + 0.5, amp, 5), bob = [1, 0, -1, 1, 0, -1][i], lag = [0, 1, 0, 0, 1, 0][i], sw = Math.cos(ph * Math.PI * 2), air = bob < 0 ? -1 : 0;
  return { hip: [-1, -7 - H + bob], sh: [2, -13 - H + bob], hd: [1, lag], fN: [a[0] - 0.5, a[1] + air], toeN: a[2] || (ph > 0.3 && ph < 0.5 ? 1 : 0), fF: [b[0] - 0.5, b[1] + air], toeF: b[2], sw, bob, cape: 5 + Math.sin(ph * 4 * Math.PI) * 1.2, skirt: -1.6 - sw * 0.5 };
}
/** queda comum: impacto, joelhos, tomba para tras, deitado */
export function death(i, H = 0, o = {}) {
  const wa = o.wa ?? 60, k = H * 0.4;
  return [
    { hip: [-1, -7 - H], sh: [-3, -13 - H], hd: [-1, 0], fN: [-3, 0], fF: [3, 0], hN: [-8, -10 - H], hF: [3, -12 - H], wa: -20, cape: 2 },
    { hip: [-1, -5 - k], sh: [-2, -11 - H * 0.8], hd: [1, 1], fN: [-4, 0], fF: [3, 0], hN: [-6, -4], hF: [3, -6 - k], wa: 40, cape: 1 },
    { hip: [-2, -4 - k], sh: [-4, -10 - H * 0.8], hd: [0, 1], fN: [-3, 0], fF: [4, 0], hN: [-8, -4], hF: [1, -6], wa: wa, rot: -14, cape: 0, noWeapon: o.drop },
    { hip: [-1, -6 - H], sh: [-1, -13 - H], hd: [0, 0], fN: [-2, 0], fF: [2, -1], hN: [-6, -14 - H], hF: [4, -15 - H], wa: -40, rot: -58, dx: 6, dy: -3, noWeapon: true, down: 1, cape: -1 },
    { hip: [0, -7 - H], sh: [0, -14 - H], hd: [0, 0], fN: [-2, 0], fF: [2, 0], hN: [-5, -16 - H], hF: [4, -9 - H], wa: 0, rot: -90, dx: 12 + H * 0.5, dy: -5, noWeapon: true, down: 2, cape: -1 },
    { hip: [0, -7 - H], sh: [0, -14 - H], hd: [0, 0], fN: [-2, 0], fF: [2, 0], hN: [-5, -9 - H], hF: [3, -7 - H], wa: 0, rot: -90, dx: 12 + H * 0.5, dy: -4, noWeapon: true, down: 3, cape: -1, blink: true },
  ][i];
}
export function hit(i, H = 0) { return [{ hip: [-1, -7 - H], sh: [-3, -13 - H], hd: [-1, 0], fN: [-3, 0], fF: [4, 0], hN: [-8, -9 - H], hF: [2, -11 - H], wa: -50, cape: -2, skirt: 1, blink: true, dx: -1 }, { hip: [-1, -7 - H], sh: [-2, -14 - H], hd: [0, 1], fN: [-3, 0], fF: [3, 0], hN: [-7, -8 - H], hF: [3, -9 - H], wa: -65, cape: 0, blink: true }][i]; }

/** espada/machado de uma mao + escudo. len = alcance da arma para o rastro */
export const oneHand = (H = 0, len = 10, o = {}) => ({
  idle: (i) => { const p = idle(i, H); return { ...p, hN: [-6, -7 - H + p.b], hF: [5, -9 - H + p.b], wa: (o.rest ?? -108) + p.b * 3 }; },
  walk: (i) => { const p = walk(i, H); return { ...p, hN: [-5 - p.sw * 1.5, -7 - H + p.bob], hF: [6 + p.sw * 0.5, -9 - H + p.bob], wa: (o.rest ?? -108) + p.sw * 8 }; },
  run: (i) => { const p = run(i, H); return { ...p, hN: [-4 - p.sw * 3, -8 - H + p.bob - Math.abs(p.sw)], hF: [7 + p.sw, -9 - H + p.bob], wa: -150 + p.sw * 12 }; },
  attack: (i) => [
    { hip: [-1, -6 - H], sh: [-2, -13 - H], hd: [0, 0], fN: [-4, 0], fF: [3, 0], hN: [-8, -13 - H], hF: [5, -10 - H], wa: -110, cape: 0 },
    { hip: [-2, -6 - H], sh: [-3, -13 - H], hd: [0, 0], fN: [-5, 0], fF: [2, -1], hN: [-7, -19 - H], hF: [4, -11 - H], wa: -150, wBack: true, cape: -1, skirt: 1 },
    { hip: [0, -7 - H], sh: [1, -14 - H], hd: [1, 0], fN: [-5, 0], fF: [4, -2], hN: [2, -20 - H], hF: [4, -9 - H], wa: -70, cape: 2, skirt: -1, trail: 1 },
    { hip: [2, -5 - H], sh: [4, -12 - H], hd: [1, 0], fN: [-6, 0], toeN: 1, fF: [6, 0], hN: [Math.max(3, 14 - len + (o.reach ?? 0)), -10 - H], hF: [2, -8 - H], wa: 12, cape: 5, skirt: -2, headLast: false, trail: 1 },
    { hip: [2, -5 - H], sh: [4, -12 - H], hd: [1, 1], fN: [-6, 0], toeN: 1, fF: [6, 0], hN: [4, -5 - H], hF: [1, -9 - H], wa: 48, cape: 3, skirt: -1 },
    { hip: [0, -6 - H], sh: [1, -13 - H], hd: [0, 1], fN: [-4, 0], fF: [4, 0], hN: [-4, -6 - H], hF: [5, -9 - H], wa: -60, cape: 1 },
  ][i],
  defend: (i) => [
    { hip: [-1, -6 - H], sh: [-1, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-6, -8 - H], hF: [6, -11 - H], wa: -80 },
    { hip: [-1, -5 - H], sh: [0, -11 - H], hd: [0, 1], fN: [-5, 0], fF: [4, 0], hN: [-7, -8 - H], hF: [7, -11 - H], wa: -95, cape: -1 },
    { hip: [-2, -5 - H], sh: [-1, -11 - H], hd: [0, 1], fN: [-6, 0], fF: [4, 0], hN: [-8, -8 - H], hF: [6, -11 - H], wa: -100, cape: 1 },
  ][i],
  hit: (i) => hit(i, H), death: (i) => death(i, H, o.death),
  victory: (i) => { const u = [0, 1, 2, 1][i]; return { hip: [0, -6 - H - u], sh: [0, -13 - H - u], hd: [0, i === 3 ? 0 : -0], fN: [-3, i === 2 ? -1 : 0], fF: [3, i === 2 ? -1 : 0], toeN: i === 2 ? 1 : 0, toeF: i === 2 ? 1 : 0, hN: [-4, [-17, -20, -21, -20][i] - H], hF: [6, -9 - H - u], wa: [-80, -88, -92, -88][i], cape: [0, -1, 1, 2][i] }; },
});
/** haste segurada com a mao de perto; estocada horizontal */
export const polearm = (H = 0, o = {}) => ({
  idle: (i) => { const p = idle(i, H); return { ...p, hN: [-6, -9 - H + p.b], hF: [5, -8 - H + p.b], wa: -90 }; },
  walk: (i) => { const p = walk(i, H); return { ...p, hN: [-5 - p.sw, -9 - H + p.bob], hF: [6, -9 - H + p.bob], wa: -84 + p.sw * 3 }; },
  run: (i) => { const p = run(i, H); return { ...p, hN: [-4 - p.sw * 1.5, -8 - H + p.bob], hF: [7, -9 - H + p.bob], wa: -28 + p.sw * 4 }; },
  attack: (i) => [
    { hip: [-1, -6 - H], sh: [-1, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-6, -10 - H], hF: [5, -9 - H], wa: -40 },
    { hip: [-3, -6 - H], sh: [-4, -13 - H], hd: [1, 0], fN: [-6, 0], fF: [2, 0], hN: [-10, -11 - H], hF: [3, -9 - H], wa: -4, cape: -1, slide: -2 },
    { hip: [-3, -6 - H], sh: [-2, -13 - H], hd: [1, 0], fN: [-7, 0], toeN: 1, fF: [3, -2], hN: [-6, -11 - H], hF: [3, -9 - H], wa: 0, cape: 2, skirt: -1 },
    { hip: [-2, -4 - H], sh: [0, -11 - H], hd: [1, 0], fN: [-10, 0], toeN: 1, fF: [3, 0], hN: [-2, -10 - H], hF: [2, -7 - H], wa: 0, cape: 4, skirt: -2, thrust: true },
    { hip: [-2, -4 - H], sh: [0, -11 - H], hd: [1, 1], fN: [-10, 0], toeN: 1, fF: [3, 0], hN: [-4, -9 - H], hF: [2, -7 - H], wa: 1, cape: 2, skirt: -1 },
    { hip: [0, -6 - H], sh: [0, -13 - H], hd: [0, 1], fN: [-4, 0], fF: [4, 0], hN: [-5, -9 - H], hF: [5, -9 - H], wa: -45, cape: 0 },
  ][i],
  defend: (i) => [{ hip: [-1, -6 - H], sh: [-1, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-5, -9 - H], hF: [6, -10 - H], wa: -45 }, { hip: [-1, -4 - H], sh: [0, -11 - H], hd: [0, 1], fN: [-6, 0], fF: [4, 0], hN: [-5, -6 - H], hF: [7, -10 - H], wa: -28 }, { hip: [-2, -4 - H], sh: [-1, -11 - H], hd: [0, 1], fN: [-6, 0], fF: [4, 0], hN: [-6, -6 - H], hF: [6, -10 - H], wa: -30, cape: 1 }][i],
  hit: (i) => ({ ...hit(i, H), wa: [-75, -85][i] }), death: (i) => death(i, H, { wa: -20, ...o.death }),
  victory: (i) => { const u = [0, 1, 2, 1][i]; return { hip: [0, -6 - H - u], sh: [0, -13 - H - u], fN: [-3, i === 2 ? -1 : 0], fF: [3, i === 2 ? -1 : 0], hN: [-5, [-12, -15, -16, -15][i] - H], hF: [6, [-10, -14, -15, -14][i] - H], wa: -90, cape: [0, -1, 1, 2][i] }; },
});
/** arma pesada nas duas maos: hF acompanha o cabo */
export const twoHand = (H = 0, len = 13, o = {}) => {
  const g = o.grip ?? 3, two = (p) => { const a = (p.wa * Math.PI) / 180, s = p.gs ?? 1; return { ...p, hF: p.hF ?? [p.hN[0] + Math.cos(a) * g * s, p.hN[1] + Math.sin(a) * g * s], offBack: false }; };
  return {
    idle: (i) => { const p = idle(i, H); return two({ ...p, hN: [-4, -8 - H + p.b], wa: (o.rest ?? -112) }); },
    walk: (i) => { const p = walk(i, H); return two({ ...p, hN: [-3 - p.sw * 0.7, -8 - H + p.bob], wa: (o.rest ?? -112) + p.sw * 3 }); },
    run: (i) => { const p = run(i, H); return two({ ...p, hN: [-2 - p.sw, -7 - H + p.bob], wa: -148 + p.sw * 5 }); },
    attack: (i) => [
      two({ hip: [-1, -6 - H], sh: [-2, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-5, -14 - H], wa: -110 }),
      two({ hip: [-2, -5 - H], sh: [-4, -12 - H], fN: [-5, 0], fF: [2, -1], hN: [-5, -20 - H], wa: -155, wBack: true, cape: -1, skirt: 1 }),
      two({ hip: [0, -6 - H], sh: [1, -13 - H], hd: [1, 0], fN: [-5, 0], fF: [4, -2], hN: [2, -20 - H], wa: -75, cape: 2, skirt: -1, trail: 1 }),
      two({ hip: [1, -4 - H], sh: [3, -11 - H], hd: [1, 1], fN: [-7, 0], toeN: 1, fF: [6, 0], hN: [Math.min(6, 15 - len), -8 - H], wa: 22, cape: 5, skirt: -2, trail: 1 }),
      two({ hip: [1, -4 - H], sh: [3, -11 - H], hd: [1, 1], fN: [-7, 0], toeN: 1, fF: [6, 0], hN: [2, -6 - H], wa: 30, cape: 3, skirt: -1 }),
      two({ hip: [0, -6 - H], sh: [0, -13 - H], hd: [0, 1], fN: [-4, 0], fF: [4, 0], hN: [-3, -8 - H], wa: -60, cape: 1 }),
    ][i],
    defend: (i) => [two({ hip: [-1, -6 - H], sh: [-1, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-1, -9 - H], wa: -80 }), two({ hip: [-1, -5 - H], sh: [-1, -11 - H], hd: [0, 1], fN: [-5, 0], fF: [4, 0], hN: [4, -7 - H], wa: -100 }), two({ hip: [-2, -5 - H], sh: [-2, -11 - H], hd: [0, 1], fN: [-6, 0], fF: [4, 0], hN: [3, -7 - H], wa: -103 })][i],
    hit: (i) => two({ ...hit(i, H), hF: undefined, hN: [-5, -8 - H], wa: [-100, -115][i] }), death: (i) => death(i, H, o.death),
    victory: (i) => { const u = [0, 1, 2, 1][i]; return { hip: [0, -6 - H - u], sh: [0, -13 - H - u], fN: [-3, i === 2 ? -1 : 0], fF: [3, i === 2 ? -1 : 0], hN: [-4, [-16, -19, -20, -19][i] - H], hF: [5, [-9, -11, -12, -11][i] - H], wa: [-85, -92, -95, -92][i], cape: [0, -1, 1, 2][i] }; },
  };
};
/** arco: mao de longe segura o arco, a de perto puxa a corda. draw 0..1, arrow visivel */
export const bow = (H = 0) => ({
  idle: (i) => { const p = idle(i, H); return { ...p, hN: [-5, -7 - H + p.b], hF: [6, -8 - H + p.b], ba: -12, draw: 0 }; },
  walk: (i) => { const p = walk(i, H); return { ...p, hN: [-4 - p.sw * 2.5, -8 - H + p.bob], hF: [6 + p.sw, -8 - H + p.bob], ba: -14 + p.sw * 4, draw: 0 }; },
  run: (i) => { const p = run(i, H); return { ...p, hN: [-3 - p.sw * 4, -9 - H + p.bob], hF: [6 + p.sw * 2, -7 - H + p.bob], ba: 30 + p.sw * 6, draw: 0 }; },
  attack: (i) => [
    { hip: [-1, -7 - H], sh: [-1, -14 - H], fN: [-4, 0], fF: [3, 0], hN: [-5, -17 - H], hF: [7, -9 - H], ba: 0, draw: 0 },
    { hip: [-1, -6 - H], sh: [-1, -13 - H], hd: [0, 0], fN: [-5, 0], fF: [4, 0], hN: [4, -13 - H], hF: [8, -13 - H], ba: 0, draw: 0.15, arrow: true },
    { hip: [-2, -6 - H], sh: [-2, -13 - H], hd: [0, 0], fN: [-5, 0], fF: [4, 0], hN: [-3, -13 - H], hF: [8, -13 - H], ba: -2, draw: 1, arrow: true, cape: -1 },
    { hip: [-1, -6 - H], sh: [-1, -13 - H], hd: [0, 0], fN: [-5, 0], fF: [4, 0], hN: [-6, -14 - H], hF: [8, -13 - H], ba: 0, draw: 0, twang: 1, cape: 1 },
    { hip: [-1, -6 - H], sh: [-1, -13 - H], hd: [0, 1], fN: [-5, 0], fF: [4, 0], hN: [-7, -11 - H], hF: [8, -12 - H], ba: 4, draw: 0, cape: 1 },
    { hip: [-1, -7 - H], sh: [-1, -14 - H], hd: [0, 0], fN: [-4, 0], fF: [3, 0], hN: [-6, -16 - H], hF: [7, -9 - H], ba: -6, draw: 0 },
  ][i],
  defend: (i) => [{ hip: [-1, -6 - H], sh: [-2, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-5, -9 - H], hF: [6, -11 - H], ba: -20, draw: 0 }, { hip: [-2, -4 - H], sh: [-2, -10 - H], hd: [0, 1], fN: [-5, 0], fF: [3, 0], hN: [2, -11 - H], hF: [5, -11 - H], ba: -35, draw: 0 }, { hip: [-3, -4 - H], sh: [-3, -10 - H], hd: [0, 1], fN: [-6, 0], fF: [3, 0], hN: [1, -11 - H], hF: [4, -11 - H], ba: -38, draw: 0 }][i],
  hit: (i) => ({ ...hit(i, H), ba: [-30, -15][i], draw: 0 }), death: (i) => ({ ...death(i, H), ba: 40, draw: 0 }),
  victory: (i) => { const u = [0, 1, 2, 1][i]; return { hip: [0, -6 - H - u], sh: [0, -13 - H - u], fN: [-3, i === 2 ? -1 : 0], fF: [3, i === 2 ? -1 : 0], hN: [-6, -7 - H - u], hF: [6, [-17, -20, -20, -20][i] - H], ba: -8, draw: 0, cape: [0, -1, 1, 2][i] }; },
});
/** besta: as duas maos na coronha */
export const crossbow = (H = 0) => ({
  idle: (i) => { const p = idle(i, H); return { ...p, hN: [-2, -7 - H + p.b], hF: [3, -8 - H + p.b], wa: -32, cocked: true }; },
  walk: (i) => { const p = walk(i, H); return { ...p, hN: [-2 - p.sw * 0.5, -7 - H + p.bob], hF: [3 - p.sw * 0.5, -8 - H + p.bob], wa: -30 + p.sw * 3, cocked: true }; },
  run: (i) => { const p = run(i, H); return { ...p, hN: [-1 - p.sw, -7 - H + p.bob], hF: [4 - p.sw, -8 - H + p.bob], wa: -40 + p.sw * 5, cocked: true }; },
  attack: (i) => [
    { hip: [-1, -7 - H], sh: [-1, -14 - H], fN: [-4, 0], fF: [3, 0], hN: [-2, -9 - H], hF: [3, -10 - H], wa: -16, cocked: true },
    { hip: [-1, -6 - H], sh: [-1, -13 - H], hd: [1, 1], fN: [-5, 0], fF: [4, 0], hN: [-1, -11 - H], hF: [4, -11 - H], wa: 0, cocked: true },
    { hip: [-1, -5 - H], sh: [0, -12 - H], hd: [1, 1], fN: [-6, 0], fF: [4, 0], hN: [-1, -11 - H], hF: [4, -11 - H], wa: 0, cocked: true },
    { hip: [-2, -5 - H], sh: [-3, -12 - H], hd: [0, 0], fN: [-6, 0], fF: [4, 0], hN: [-4, -12 - H], hF: [1, -12 - H], wa: -9, cocked: false, shot: true, cape: -1 },
    { hip: [-1, -5 - H], sh: [1, -11 - H], hd: [1, 1], fN: [-4, 0], fF: [5, 0], hN: [1, -8 - H], hF: [5, -7 - H], wa: 62, cocked: false },
    { hip: [-1, -6 - H], sh: [0, -13 - H], hd: [1, 1], fN: [-4, 0], fF: [5, 0], hN: [1, -11 - H], hF: [4, -8 - H], wa: 50, cocked: true },
  ][i],
  defend: (i) => [{ hip: [-1, -6 - H], sh: [-1, -13 - H], fN: [-4, 0], fF: [3, 0], hN: [-1, -9 - H], hF: [4, -10 - H], wa: -50, cocked: true }, { hip: [-2, -4 - H], sh: [-2, -10 - H], hd: [0, 1], fN: [-5, 0], fF: [3, 0], hN: [0, -8 - H], hF: [4, -11 - H], wa: -62, cocked: true }, { hip: [-3, -4 - H], sh: [-3, -10 - H], hd: [0, 1], fN: [-6, 0], fF: [3, 0], hN: [-1, -8 - H], hF: [3, -11 - H], wa: -64, cocked: true }][i],
  hit: (i) => ({ ...hit(i, H), hN: [-4, -7 - H], hF: [1, -9 - H], wa: [-55, -42][i], cocked: true }), death: (i) => ({ ...death(i, H), cocked: false }),
  victory: (i) => { const u = [0, 1, 2, 1][i]; return { hip: [0, -6 - H - u], sh: [0, -13 - H - u], fN: [-3, i === 2 ? -1 : 0], fF: [3, i === 2 ? -1 : 0], hN: [-7, [-15, -18, -18, -18][i] - H], hF: [6, -9 - H - u], wa: -100, wBack: true, cocked: true, cape: [0, -1, 1, 2][i] }; },
});
