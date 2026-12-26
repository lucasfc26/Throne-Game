// Definicoes das unidades humanoides de 32x32.
import { R, INT, Layer, figure, sheet, trail } from './rig.mjs';
import * as G from './gear.mjs';
import * as P from './poses.mjs';
import { ANIM, FULL } from './poses.mjs';

const HEAD = {
  nasal: ['...333...', '.2344332.', '.3444332.', '344433321', '343333221', '1uvwwxwv1', '2abcccc1.', '2bd@4@d..', '22dd3dc..', '121ccb...', '.12221...'],
  sallet: ['...343...', '..34432..', '.3444332.', '344443321', '344333322', '333332221', '1#####11.', '21dd@dd..', '221cddc..', '.12211...', '..121....'],
  kettle: ['...343...', '..34432..', '.3444332.', '.3443322.', '1uvvwwvu1', '23444433322'.slice(0, 11), '.1abbbba1', '.2c@d@d..', '.2cdddc..', '.11bcb...', '..121....'],
  hood: ['...jih...', '..jjihg..', '.jiiihhg.', 'jiihhhhg.', 'iihgfffgg', 'iigbbcccg', 'ihfcd@d@.', 'ihgcdddd.', '.hgfbccb.', '.ghhgff..', '..ghhg...'],
  bareM: ['..CDDC...', '.CDEDDCC.', 'CDEEDDDCB', 'CDEDDDCCB', 'BCDCCddCB', 'BCCcdededB'.slice(0, 9), 'BBcd@d@d.', '.bcddddd.', '..bcddcc.', '...cccb..', '...bbb...'],
  bald: ['..cddc...', '.cdeedd..', 'cdeeeddd.', 'cdeeddddc', 'cddddddd.', 'ccddccccc', 'bbcd@d@d.', '.bcddddd.', '..bcddcc.', '...cccb..', '...bbb...'],
};
export { HEAD };

const TORSO = {
  tabard: ['.pqrssrq..'.slice(0, 9), '1rstssrq1', '1rsttssq1', '.qsttsrq.', '.qrsssrq.', '.qrssrrp.', '.gghhggf.', '.hgyxghf.', '.rssrsrq.', '.qsrqrrp.', '..qp.qp..'],
  mail: ['.1233221.', '122332211', '132323121', '.2323121.', '.1323211.', '.2321211.', '.gghhggf.', '.hgyxghf.', '.1232121.', '.2321212.', '.1.1.1.1.'],
};
export { TORSO };

const D = {};
D.infantry = {
  ramps: { A: R.leather }, torso: { rows: TORSO.tabard }, head: { rows: HEAD.nasal },
  arm: { ramp: R.iron, glove: R.leather, r: 1.5 }, leg: { ramp: R.steelBlue, boot: R.leather },
  reach: 11, weapon: G.sword({ len: 11 }), shield: G.shield(G.SHIELD.heater), anims: P.oneHand(0, 11),
};
D.spearman = {
  ramps: { A: R.leather, B: R.linen }, torso: { rows: ['.gkllmkg..'.slice(0, 9), 'gklmmlkgf', 'fklnmmlkf', '.klmnmlk.', '.rsttsrq.', '.rsssrrq.', '.gghhggf.', '.hgyxghf.', '.klmmlkk.', '.lmlmllk.', '.kl.kl.k.'] }, head: { rows: HEAD.sallet },
  arm: { ramp: R.linen, glove: R.leather, r: 1.5 }, leg: { ramp: R.brown, boot: R.leather },
  weapon: G.spear({ fore: 14, back: 8 }), shield: G.shield(G.SHIELD.round), anims: P.polearm(0),
};
D.archer = {
  ramps: { A: R.green, B: R.leather }, torso: { rows: ['.ghiihgf.', '.hiiihgf.', '.hijihgf.', '.ghlihgf.', '.ghilhgf.', '.ghihlgf.', '.lmmnmlk.', '.lmyxmlk.', '.rsssrrq.', '.rsrrsrq.', '..qp.qp..'] }, head: { rows: HEAD.hood },
  arm: { ramp: R.green, fore: R.leather, glove: R.skin, r: 1.4 }, leg: { ramp: R.brown, boot: R.leather, bootFrom: 0.2 },
  back: (L, p) => { const x = p.sh[0] - 5, y = p.sh[1]; L.limb(x + 2, y + 8, x - 1, y, 1.6, 1.8, R.leather); for (const [a, b] of [[-3, -3], [-1, -4], [1, -3]]) { L.line(x + a, y + b + 3, x + a, y + b, ['#EEE4CB']); L.px(x + a, y + b, R.TEAM[4]); L.px(x + a, y + b + 1, R.TEAM[3]); } },
  off: G.longbow({}), anims: P.bow(0),
};
D.crossbowman = {
  ramps: { A: R.leather, B: R.brown }, torso: { rows: ['.ghiihgf.', 'ghijiihgf', 'hrstssrqg', '.rsttsrq.', '.rstssrq.', '.qrssrqp.', '.klmmlkk.', '.lmyxllk.', '.rsssrrq.', '.rsrrsrq.', '..qp.qp..'] }, head: { rows: HEAD.kettle, ax: 5 },
  arm: { ramp: R.rust, glove: R.leather, r: 1.5 }, leg: { ramp: R.navy, boot: R.brown }, weapon: G.crossbowGun, anims: P.crossbow(0),
};
D.mercenary = {
  ramps: { A: R.burgundy, B: R.burgundy, H: R.hairBrown }, torso: { rows: ['.2344321.', '233443221', '234443321', '.2343321.', '.1233211.', '.klmnmlk.', '.gghhggf.', '.hgyxghf.', '.lnmlnml.', '.mnmlmlk.', '.rs.rsq..', '..q..q...'] },
  head: { rows: ['..ts........', '.tssr.......', 'tssrgiihg...', 'srrgijihhg..', '.rghiihhhggf', 'ghijjiihhhgg', '.ggBCCCCBgg.', '..BCbcccb...', '..Bcd@d@d...', '..Ccddddd...', '..BCBBCBB...', '...BCDCB....', '....BCB.....'], ax: 6 },
  arm: { ramp: R.burgundy, fore: R.iron, glove: R.leather, r: 1.6, pauldron: R.iron, pauldronR: 2.2 }, leg: { ramp: R.brown, boot: R.iron, knee: R.iron },
  reach: 15, trailW: 6, weapon: G.sword({ len: 15, w: 3, guard: 2.6, hilt: R.gold }), anims: P.twoHand(0, 14),
};
D.militia = {
  ramps: { A: R.linen, B: R.brown, H: R.hairBrown }, torso: { rows: ['..ghiihg.', '.rijiihg.', '.rsrjisr.', '.rssiirq.', '.rstsrrq.', '.qrssrqp.', '.klmmlkk.', '.lmmylkk.', '.rssrrrq.', '.srsrrqq.', '.qr.rq.p.'] },
  head: { rows: ['..vxwv...', '.vwxxwv..', '.wxxxwwv.', 'uwwwwwwvu', 'vwxxwwwwvvu', '.BCcdeddB', '.BCd@d@d.', '..bcdddd.', '..bccdcc.', '...cccb..', '...bbb...'], ax: 4 },
  arm: { ramp: R.linen, glove: R.skin, r: 1.4 }, leg: { ramp: R.brown, boot: R.leather, bootFrom: 0.7 }, weapon: G.pitchfork, anims: P.polearm(0),
};
D.bandit = {
  ramps: { A: R.greenDark, B: R.leather, C: R.burgundy }, torso: { rows: ['.GHIIHGF.', '.HIIHHGF.', '.klnnmlk.', '.klmnmlk.', '.lmlmmlk.', '.klmlmlk.', '.fghhggf.', '.ghyxgff.', '.klnmmlk.', '.lm.lm.k.'] },
  head: { rows: ['...hhg...', '..hiihg..', '.hiihhgf.', 'hiihhggf.', 'ihgffffgf', 'hgfbccccf', 'hgfd@d@d.', 'hgHIIIHG.', '.gGHIHHG.', '..GHHGG..', '...GGF...'] },
  arm: { ramp: R.greenDark, fore: R.leather, glove: R.leather, r: 1.4 }, leg: { ramp: R.brown, boot: R.leather, bootFrom: 0.3 },
  reach: 9, weapon: G.sword({ len: 9, hilt: R.leather, steel: R.iron, w: 3, guard: 1 }), shield: G.shield(G.SHIELD.buckler, 2, 3), anims: P.oneHand(0, 9),
};
D.adventurer = {
  ramps: { A: R.navy, B: R.leather, H: R.hairBlond }, torso: { rows: ['.IHIIHGF.', '.klnnmlk.', '.lmnomml.', '.klmnmlk.', '.lyxmmlk.', '.klmxmlk.', '.fghhygf.', '.ghyxggf.', '.hijihhg.', '.hihihgg.', '.gh.gh.g.'] },
  head: { ax: 5, rows: ['...CDDDC...', '..CDEEDDDC.', '.CDEEDEDDDC', '.DEDDDDDDDC', '.rsttssrrqq', 'rCDCdDddDCB', 'qrCd@d@d...', 'q.Ccddddd..', '...bcddcc..', '....cccb...', '....bbb....'] },
  arm: { ramp: R.navy, fore: R.leather, glove: R.leather, r: 1.5, pauldron: R.gold, pauldronR: 1.7 }, leg: { ramp: R.linen, boot: R.leather, bootFrom: 0.15 },
  cape: { ramp: R.TEAM, len: 12, w: 6 }, reach: 11, weapon: G.sword({ len: 11, steel: R.steelBlue }), shield: G.shield(G.SHIELD.buckler, 2, 3), anims: P.oneHand(0, 11),
};
D.goblin = {
  ramps: { S: R.goblin, A: R.leather, B: R.rust, H: R.hairBlack }, shoulder: 2.8, hipW: 1.6, torso: { rows: ['.abccba..', '.bcdcbba.', '.gchhgba.', '.ghihhgf.', '.fghggf..', '.lmnmlk..', '.mlmlkk..', '..lk.k...'], hipRow: 5 },
  head: { rows: ['e...cddddc...e', 'dc.cdeedddc.cd', '.cdceeddddcdc.', '..bcdddddddcb.', '..byydddyyddc.', '..b@ydcd@yddd.', '..bcddcdddddc.', '...b*#*#*dcb..', '....bccccb....'], ax: 6, dy: 1 },
  arm: { ramp: R.goblin, glove: R.goblin, r: 1.2, len: 8 }, leg: { ramp: R.goblin, boot: R.goblin, r: 1.3, len: 5.6, bootFrom: 2 },
  reach: 8, weapon: G.dagger({ len: 8, steel: R.steelDark, w: 3 }), anims: P.oneHand(-3, 8, { rest: -40 }),
};
D.skeleton = {
  ramps: { S: R.bone, A: R.leather, B: R.burgundy }, shoulder: 3, hipW: 1.5,
  torso: { rows: ['.bcddcb..', 'bcdddccb.', '.@@d@@...', '.cdddcb..', '.@@d@@...', '..cdcb...', '...d@....', '..bdcb...', '.lmdmlk..', '.l.ml.k..', '....k....'], hipRow: 7 },
  head: { rows: ['..cddc...', '.cdeeddc.', 'cdeeeeddc', 'cdeeedddc', 'cde@@d@@.', 'bcd@!d@!.', '.bcdd@dd.', '..cdddd..', '..b*@*@..', '..bcccb..', '...bb....'] },
  arm: { ramp: R.bone, glove: R.bone, r: 0.9, puff: 0.3, len: 8 }, leg: { ramp: R.bone, boot: R.bone, r: 0.9, bootFrom: 2 },
  reach: 10, weapon: G.sword({ len: 10, steel: R.steelDark, hilt: R.rust }), shield: G.shield(['..222...', '.2mnl2..', '2mn3lk2.', '2nm31k2.', '2mlllk..', '.2lk.1..', '..11....']), anims: P.oneHand(0, 10),
};
D.orc = {
  ramps: { S: R.orc, A: R.leather, B: R.brown, H: R.hairBlack }, shoulder: 4.6, hipW: 2.2,
  torso: { rows: ['..hijiihg...', '.hijhihihgg.', 'hihghihhggfg', 'bcghcchgchba', '.bcgcccgbba.', '.bccbccbbba.', '..bccccbba..', '..uwwxwwv...', '..lmnmllk...', '..mnlmmlk...', '..nmlnlmk...', '..lk.ml.k...', '......k.....'], ax: 5, hipRow: 8 },
  head: { rows: ['.CDDC.......', 'CDC.cdddc...', 'C..cdeeeddc.', '..cdeeeddddc', '..cddddddddc', '.dbcaaacaaac', 'edcb@!de@!db', '.dbcdddeeddc', '..ccdeeeeeed', '..cd*dddd*dc', '..bd*aaaa*db', '...cddddddc.', '....bbccb...'], ax: 5, dx: 1, dy: 1 },
  arm: { ramp: R.orc, fore: R.orc, glove: R.orc, r: 1.9, puff: 0.5, len: 9.5 }, armN: { pauldron: R.iron, pauldronR: 2.6 }, leg: { ramp: R.orc, boot: R.leather, r: 1.8, len: 7.6 },
  reach: 12, trailW: 6, weapon: G.axe({ len: 13, size: 5, steel: R.iron }), anims: P.oneHand(1, 12, { rest: -98 }),
};

function trailOf(def, a, b, L) { const tip = (p) => G.at(p.hN, p.wa, G.fit(L, p.hN, p.wa, def.reach)); return trail([b.sh[0], b.sh[1] + 1], tip(a), tip(b), { w: def.trailW ?? 4 }); }
/** arma solta no chao durante a queda */
function dropped(L, def, step) { if (!def.weapon || def.keepWeapon) return; const q = L.like(); def.weapon(q, [step === 1 ? -9 : -11, step === 1 ? -5 : -1], step === 1 ? 25 : 2, {}); L.stamp(q, 0); }
export function renderHuman(def, id, o = {}) {
  const fw = o.w ?? 32, fh = o.h ?? 32, foot = o.foot ?? [16, 29], anims = o.anims ?? FULL, out = [];
  for (const a of anims) {
    const [n] = ANIM[a] ?? [o.count?.[a] ?? 4], row = [];
    for (let i = 0; i < n; i++) {
      const p = def.anims[a](i); if (!def.head?.blink) delete p.blink;
      const B = new Layer(); if (!p.rot) B.bounds = [1 - foot[0], 1 - foot[1], fw - 2 - foot[0], fh - 2 - foot[1]];
      let L = figure(def, p, B); if (p.down) { const g = new Layer(); if (def.weapon) dropped(g, def, p.down); g.stamp(L, 0); L = g; }
      if (p.trail && def.reach) L.fx.push(...trailOf(def, def.anims[a](i - 1), p, B));
      row.push(L.frame(fw, fh, foot[0], foot[1], { name: `${id}/${a}${i}`, shadow: p.down ? [0, 0, 11, 2.2] : [1, 0, o.sr ?? 7, 2.2] }));
    }
    out.push(row);
  }
  return sheet(out, fw, fh);
}
export { trailOf, dropped };
export const HUMANS = D;
