import {
  BIOME, UNIT, type ArmorType, type AttackStrategy, type BattleAction, type BattleFort, type BattleFrame, type BattleGeneral, type BattleGroup, type BattleKind, type BattlePost,
  type BattleRecord, type BattleStage, type BiomeId, type BuildingId, type BuildingState, type DamageType, type DefensePlan, type DefenseStrategy, type Effects, type KingdomColor, type SideId,
  type UnitCategory, type UnitCounts, type UnitId, type WeatherId,
} from '@throne/shared';
import { Rng } from './rng';
import { clamp, emptyResources, ofKingdom, unitEntries, unitPower } from './util';

/** Uma forca = uma guarnicao ou um exercito. key identifica a origem para devolver sobreviventes. */
export interface BattleForce { key: string; kingdomId: string | null; name: string; color: KingdomColor | null; units: UnitCounts; effects: Effects; /** 0..100 */ experience: number; /** 0..100 */ morale: number; plan?: DefensePlan }
export interface FortInput { wallLevel: number; wallHp: number; wallMax: number; gateHp: number; gateMax: number; towers: number; moat: number; traps: number; castleLevel: number; castleHp: number; castleMax: number; fortDef: number; towerMul: number; siegeResist: number; buildings: { type: BuildingId; level: number }[] }
export interface BattleInput {
  id: string; round: number; seed: number; kind: BattleKind; territory: { id: number; name: string; biome: BiomeId }; weather: WeatherId;
  attackers: BattleForce[]; defenders: BattleForce[]; attackStrategy: AttackStrategy; defenseStrategy: DefenseStrategy;
  attackGeneral: BattleGeneral | null; defenseGeneral: BattleGeneral | null; generalEffects?: { a?: Effects; d?: Effects }; fort: FortInput | null;
}
export interface BattleOutput {
  record: BattleRecord; survivors: Record<string, UnitCounts>; wounded: Record<string, UnitCounts>;
  wallHp: number; gateHp: number; castleHp: number; /** o atacante manteve o cerco sem vencer nem recuar */ siegeContinues: boolean; /** defesa aniquilada ou em fuga */ defendersBroken: boolean;
}

interface Group extends BattleGroup { key: string; hp: number; hpEach: number; start: number; atk: number; def: number; active: boolean }
const DAMAGE_RATE = 0.24;
const ARMOR: Record<DamageType, Record<ArmorType, number>> = {
  slash: { light: 1.1, medium: 1, heavy: 0.78, structure: 0.3, beast: 0.85 }, pierce: { light: 1.1, medium: 1, heavy: 0.92, structure: 0.15, beast: 1.05 },
  blunt: { light: 1, medium: 1, heavy: 1.12, structure: 0.5, beast: 0.9 }, siege: { light: 1, medium: 1, heavy: 1, structure: 1.2, beast: 1.3 }, magic: { light: 1.15, medium: 1.1, heavy: 1.1, structure: 1.2, beast: 0.8 },
};
const men = (g: Group) => (g.hp <= 0 ? 0 : Math.ceil(g.hp / g.hpEach - 1e-6));
const total = (gs: Group[]) => gs.reduce((n, g) => n + men(g), 0);
const plural = (u: UnitId, n: number) => `${n} ${(n === 1 ? UNIT[u].name : UNIT[u].plural).toLowerCase()}`;

/** Motor de combate puro e deterministico: mesma entrada + mesma seed = mesmo registro, quadro a quadro. */
export function simulateBattle(input: BattleInput): BattleOutput {
  const rng = new Rng(input.seed), { fort } = input, biome = BIOME[input.territory.biome];
  const siege = !!fort && fort.wallLevel > 0 && (fort.wallHp > 0 || fort.gateHp > 0), attack = input.attackStrategy, defense = input.defenseStrategy;
  const groups: Group[] = [], frames: BattleFrame[] = [], timeline: BattleRecord['timeline'] = [];
  let inside = !siege;
  const luck = { a: rng.range(0.85, 1.15), d: rng.range(0.85, 1.15) };
  let wall = fort?.wallHp ?? 0, gate = fort?.gateHp ?? 0, castle = fort?.castleHp ?? 0, stage: BattleStage = 'march';

  // ---------- montagem ----------
  const statMul = (f: BattleForce, side: SideId, cat: UnitCategory, kind: 'atk' | 'def') => {
    const ge = input.generalEffects?.[side] ?? {}, lvl = (side === 'a' ? input.attackGeneral : input.defenseGeneral)?.level ?? 0;
    const c = cat === 'monster' ? 'all' : cat; let m = 1 + (f.effects[`${kind}.all`] ?? 0) + (c !== 'all' ? f.effects[`${kind}.${c}`] ?? 0 : 0) + (ge[`${kind}.all`] ?? 0) + lvl * 0.015 + (f.experience / 100) * 0.25;
    if (kind === 'atk') {
      if (cat === 'cavalry') m *= biome.cavalry * (input.weather === 'snow' ? 0.85 : 1);
      if (cat === 'ranged') m *= { clear: 1, rain: 0.85, storm: 0.7, fog: 0.8, snow: 0.9 }[input.weather];
      if (side === 'a') { if (attack === 'assault') m *= 1.15; if (attack === 'cautious') m *= 0.92; if (attack === 'flanking' && cat === 'cavalry') m *= 1.25; if (attack === 'assault' && defense === 'skirmish') m *= 1.08; if (attack === 'flanking' && defense === 'sally') m *= 1.1; }
      else { if (defense === 'skirmish' && cat === 'ranged') m *= 1.15; if (defense === 'sally' && attack === 'prolonged_siege') m *= 1.15; if (defense === 'skirmish' && attack === 'cautious') m *= 1.08; }
    } else if (side === 'a') { if (attack === 'assault') m *= 0.9; if (attack === 'cautious') m *= 1.12; } else m *= (1 + biome.defense) * (defense === 'hold' ? 1.1 : 1.03);
    return m;
  };
  const push = (f: BattleForce, side: SideId, unit: UnitId, post: BattlePost, count: number) => {
    if (count <= 0) return; const d = UNIT[unit];
    groups.push({ id: `${side}${groups.filter((g) => g.side === side).length}`, side, kingdomId: f.kingdomId, color: f.color, unit, post, count, key: f.key, hpEach: d.hp, hp: d.hp * count, start: count, atk: d.attack * statMul(f, side, d.category, 'atk'), def: d.defense * statMul(f, side, d.category, 'def'), active: post !== 'reserve' });
  };
  for (const f of input.attackers) for (const [u, n] of unitEntries(f.units)) push(f, 'a', u, 'field', n);
  for (const f of input.defenders) for (const [u, n] of unitEntries(f.units)) {
    if (!f.plan) { push(f, 'd', u, 'field', n); continue; }
    const p = f.plan, cat = UNIT[u].category; let outer = p.outer, walls = siege ? p.walls : 0; const keep = fort?.castleLevel ? p.keep : 0;
    if (!siege) outer += p.walls; if (!fort?.castleLevel) outer += p.keep;
    if (siege && cat === 'ranged') { walls += outer * 0.75; outer *= 0.25; }
    if (siege && cat === 'cavalry') { outer += walls * 0.7; walls *= 0.3; }
    const sum = outer + walls + keep + p.reserve || 1, nWalls = Math.round((n * walls) / sum), nKeep = Math.round((n * keep) / sum), nOuter = Math.min(n - nWalls - nKeep, Math.round((n * outer) / sum));
    push(f, 'd', u, 'field', nOuter); push(f, 'd', u, 'walls', nWalls); push(f, 'd', u, 'keep', nKeep); push(f, 'd', u, 'reserve', n - nWalls - nKeep - nOuter);
  }
  const of = (side: SideId, ...posts: BattlePost[]) => groups.filter((g) => g.side === side && g.hp > 0 && (!posts.length || posts.includes(g.post)));
  const startMorale = (forces: BattleForce[], side: SideId) => {
    const n = Math.max(1, total(of(side))), unit = of(side).reduce((s, g) => s + UNIT[g.unit].morale * men(g), 0) / n;
    const home = forces.reduce((s, f) => s + (f.morale - 50) * 0.3 + (f.effects.armyMorale ?? 0) + f.experience * 0.08, 0) / Math.max(1, forces.length);
    return clamp(unit * 0.75 + 28 + home + (input.generalEffects?.[side]?.armyMorale ?? 0) + ((side === 'a' ? input.attackGeneral : input.defenseGeneral) ? 6 : 0), 25, 100);
  };
  const morale = { a: startMorale(input.attackers, 'a'), d: startMorale(input.defenders, 'd') }, initial = { a: Math.max(1, total(of('a'))), d: Math.max(1, total(of('d'))) };
  const hpOf = (side: SideId) => of(side).reduce((n, g) => n + g.hp, 0), initialHp = { a: Math.max(1, hpOf('a')), d: Math.max(1, hpOf('d')) };
  const powerOf = (side: SideId) => Math.round(of(side).reduce((s, g) => s + men(g) * unitPower(g.unit), 0)), startPower = { a: powerOf('a'), d: Math.round(powerOf('d') * (1 + (fort?.fortDef ?? 0) + (siege ? 0.35 : 0))) };
  const routed = { a: false, d: false }, generals = { a: 'ok', d: 'ok' } as Record<SideId, 'ok' | 'wounded' | 'killed' | 'captured'>;
  const setup = groups.map((g): BattleGroup => ({ id: g.id, side: g.side, kingdomId: g.kingdomId, color: g.color, unit: g.unit, post: g.post, count: g.start }));

  // ---------- registro ----------
  let actions: BattleAction[] = [];
  const say = (text: string) => timeline.push({ t: frames.length, stage, text });
  const frame = () => {
    frames.push({ t: frames.length, stage, counts: Object.fromEntries(groups.map((g) => [g.id, men(g)])), morale: { a: Math.round(morale.a), d: Math.round(morale.d) }, wall: Math.round(wall), gate: Math.round(gate), castle: Math.round(castle), actions });
    actions = [];
  };

  // ---------- combate ----------
  const kill = (g: Group, damage: number) => { const before = men(g); g.hp = Math.max(0, g.hp - damage); if (g.hp < g.hpEach * 0.02) g.hp = 0; return before - men(g); };
  const isRanged = (g: Group) => UNIT[g.unit].range > 0;
  /** Um lado golpeia o outro. cover reduz o dano recebido por quem esta protegido (muralha, castelo). */
  const strike = (from: Group[], to: Group[], o: { cover?: number; mul?: number; rangedOnly?: boolean; width?: number } = {}) => {
    const hits: { g: Group; dmg: number }[] = []; if (!to.length) return hits;
    const enemy = total(to), engaged = total(from.filter((g) => !isRanged(g))), front = Math.min(1, (enemy * 0.95 + 18 + (o.width ?? 0)) / Math.max(1, engaged));
    for (const g of from) {
      const d = UNIT[g.unit]; if (o.rangedOnly && !isRanged(g)) continue; if (d.attack <= 0) continue;
      const priority = (t: Group) => {
        const c = UNIT[t.unit].category; let w = men(t) * Math.sqrt(t.hpEach);
        if (!isRanged(g)) w *= c === 'ranged' ? (d.category === 'cavalry' ? 1.3 : 0.25) : c === 'siege' ? (input.defenseStrategy === 'sally' && g.side === 'd' ? 2 : 0.4) : 1; else if (c === 'siege') w *= 0.15;
        return w * (d.strongVs[c] ?? 1);
      };
      const target = rng.weighted(to.filter((t) => t.hp > 0), priority); if (!target) continue;
      // o golpe se espalha: 65% no alvo principal, resto nos demais
      for (const [t, share] of [[target, to.length > 1 ? 0.65 : 1], ...to.filter((x) => x !== target).map((x) => [x, (0.35 * men(x)) / Math.max(1, enemy - men(target))] as const)] as [Group, number][]) {
        const td = UNIT[t.unit], mitig = 10 / (10 + t.def * 1.1), raw = men(g) * (isRanged(g) ? 1 : front) * g.atk * DAMAGE_RATE * share;
        hits.push({ g: t, dmg: raw * (d.strongVs[td.category] ?? 1) * ARMOR[d.damageType][td.armor] * mitig * (o.cover ?? 1) * (o.mul ?? 1) * luck[g.side] * rng.range(0.85, 1.15) });
        if (share >= 0.6) actions.push({ k: d.category === 'siege' && isRanged(g) ? 'bombard' : g.unit === 'dragon' ? 'fire' : isRanged(g) ? 'shoot' : d.category === 'cavalry' && stage === 'clash' && rng.chance(0.5) ? 'charge' : 'melee', from: g.id, to: t.id, n: 0 });
      }
    }
    return hits;
  };
  const apply = (hits: { g: Group; dmg: number }[]) => {
    const before = { a: hpOf('a'), d: hpOf('d') }, per = new Map<string, number>();
    for (const h of hits) { const k = kill(h.g, h.dmg); per.set(h.g.id, (per.get(h.g.id) ?? 0) + k); }
    for (const [id, k] of per) { const list = actions.filter((x) => x.to === id && x.n === 0); let left = k; list.forEach((x, i) => { x.n = i === list.length - 1 ? left : Math.floor(k / list.length); left -= x.n; }); }
    const lost = { a: before.a - hpOf('a'), d: before.d - hpOf('d') }; shake('a', lost.a, lost.d); shake('d', lost.d, lost.a);
  };
  const shake = (side: SideId, mine: number, theirs: number) => {
    const other: SideId = side === 'a' ? 'd' : 'a'; if (!mine && !theirs) return;
    const outnumbered = !(side === 'd' && siege && !inside) && total(of(other)) > total(of(side)) * 2 ? 1.5 : 0;
    morale[side] = clamp(morale[side] - (mine / initialHp[side]) * 118 + (theirs / initialHp[other]) * 42 - outnumbered, 0, 100);
  };
  const generalRisk = (side: SideId) => {
    const g = side === 'a' ? input.attackGeneral : input.defenseGeneral; if (!g || generals[side] !== 'ok') return;
    if (rng.chance(0.012 + (1 - total(of(side)) / initial[side]) * 0.02)) { const dead = rng.chance(0.3); generals[side] = dead ? 'killed' : 'wounded'; actions.push({ k: dead ? 'general_killed' : 'general_wounded', from: side }); morale[side] = clamp(morale[side] - (dead ? 22 : 10), 0, 100); say(dead ? `${g.name} tomba em combate! A tropa vacila.` : `${g.name} é ferido e retirado da linha de frente.`); }
  };
  const breakLine = (side: SideId): boolean => {
    if (routed[side]) return true; const alive = total(of(side)); if (!alive) { routed[side] = true; return true; }
    const steady = side === 'd' && defense === 'last_stand', limit = side === 'a' && attack === 'cautious' ? 28 : 14;
    if (steady || morale[side] > limit) return false;
    if (rng.chance(0.12 + (input.generalEffects?.[side]?.armyMorale ? 0.12 : 0)) && alive > initial[side] * 0.3) { morale[side] = 34; actions.push({ k: 'rally', from: side }); say(side === 'a' ? 'Os atacantes se reagrupam em torno dos estandartes!' : 'Os defensores se reagrupam e voltam à luta!'); return false; }
    routed[side] = true; actions.push({ k: 'rout', from: side }); return true;
  };
  const tick = (a: Group[], d: Group[], oa: Parameters<typeof strike>[2], od: Parameters<typeof strike>[2], extra?: () => { g: Group; dmg: number }[]) => {
    const hits = [...strike(a, d, oa), ...strike(d, a, od), ...(extra?.() ?? [])]; apply(hits); generalRisk('a'); generalRisk('d'); const over = breakLine('a') || breakLine('d'); frame(); return over;
  };

  // ---------- etapas ----------
  const aName = input.attackers[0]?.name ?? 'Atacantes', dName = input.defenders[0]?.name ?? 'Defensores';
  say(input.kind === 'ambush' ? `${dName} aguarda em silêncio em ${input.territory.name}.` : input.kind === 'dungeon' ? `Os aventureiros descem à escuridão de ${input.territory.name}.` : `As forças de ${aName} marcham sobre ${input.territory.name}.`); frame();
  stage = 'recon'; say(input.kind === 'ambush' ? 'Emboscada! Flechas surgem de todos os lados.' : `Batedores estimam ${approx(initial.d)} ${input.kind === 'dungeon' ? 'criaturas' : 'defensores'}${siege ? `, protegidos por ${['', 'uma paliçada', 'muralhas de pedra', 'altas muralhas', 'uma grande muralha'][Math.min(4, fort!.wallLevel)]}` : ''}.`);
  if (input.kind === 'ambush') { const h = strike(of('d'), of('a'), { mul: 1.5 }); apply(h); morale.a = clamp(morale.a - 12, 5, 100); }
  if (fort?.traps && siege) { const victims = of('a').filter((g) => UNIT[g.unit].category !== 'siege'), k = Math.min(0.09, fort.traps * 0.025); if (victims.length) { apply(victims.map((g) => ({ g, dmg: g.hp * k * rng.range(0.6, 1.2) }))); actions.push({ k: 'trap', to: victims[0].id, n: Math.round(initial.a * k) }); say('Estacas e fossos ocultos ferem a vanguarda.'); } }
  frame();

  const over = () => routed.a || routed.d || !total(of('a')) || !total(of('d'));
  const fieldOnly = !siege;
  if (of('d', 'field').length || fieldOnly) {
    stage = 'clash'; say(siege ? 'As linhas se chocam diante das muralhas.' : 'As linhas se chocam em campo aberto.');
    for (let i = 0; i < (fieldOnly ? 22 : 9) && !over(); i++) {
      const wallArchers = siege ? of('d', 'walls').filter(isRanged) : [];
      if (fieldOnly && i === 3) joinReserve();
      const d = fieldOnly ? of('d', 'field', 'walls') : of('d', 'field');
      if (!d.length) { if (fieldOnly && of('d').length) { joinReserve(); groups.filter((g) => g.side === 'd' && g.post === 'keep' && !fort?.castleLevel).forEach((g) => { g.post = 'field'; }); if (!of('d', 'field').length) break; continue; } break; }
      const lines = i < 2 ? { rangedOnly: true } : {};
      tick(of('a'), d, { ...lines, cover: siege ? 0.92 : 1 }, lines, () => (wallArchers.length ? strike(wallArchers, of('a'), { mul: 0.45 }) : []));
    }
    if (siege && !over()) { for (const g of of('d', 'field')) g.post = 'walls'; }
    if (siege && routed.d && of('d', 'walls', 'keep', 'reserve').length && defense !== 'last_stand') { // a linha externa quebrou, mas a cidade ainda resiste
      routed.d = false; morale.d = Math.max(morale.d, 55); for (const g of of('d', 'field')) g.post = 'walls'; say('A linha externa se rompe e recua para trás dos portões.');
    }
  }
  let siegeContinues = false;
  if (siege && !over()) {
    stage = 'siege'; const prolonged = attack === 'prolonged_siege', engines = () => of('a').filter((g) => UNIT[g.unit].structure >= 5), towersUp = () => of('a').some((g) => g.unit === 'siege_tower');
    say(engines().length ? 'As máquinas de cerco avançam contra as muralhas.' : 'Sem máquinas de cerco, os atacantes erguem escadas.');
    const wallCover = clamp(0.6 - fort!.wallLevel * 0.08 - fort!.fortDef * 0.35 - (defense === 'hold' ? 0.05 : 0), 0.22, 0.62), slow = 1 - fort!.moat * 0.18;
    for (let i = 0; i < (prolonged ? 12 : 11) && !over(); i++) {
      for (const g of of('a')) {
        const d = UNIT[g.unit], force = input.attackers.find((f) => f.key === g.key)!, mul = (1 + (force.effects.siegeDmg ?? 0) + (input.generalEffects?.a?.siegeDmg ?? 0)) * (1 - fort!.siegeResist) * luck.a * rng.range(0.8, 1.2);
        if (d.structure >= 5) {
          if (g.unit === 'ram' || (gate > 0 && !isRanged(g))) { if (i >= 1 + fort!.moat && gate > 0) { const dmg = men(g) * d.structure * mul * slow; gate = Math.max(0, gate - dmg); actions.push({ k: 'ram', from: g.id, to: 'gate', n: Math.round(dmg) }); } }
          else { const dmg = men(g) * d.structure * mul; wall = Math.max(0, wall - dmg); actions.push({ k: 'bombard', from: g.id, to: 'wall', n: Math.round(dmg) }); }
        } else if (!prolonged && i >= 2 && !isRanged(g) && gate > 0) gate = Math.max(0, gate - men(g) * d.structure * mul * 0.5);
      }
      if (gate <= 0 && !timeline.some((x) => x.text.startsWith('O portão'))) { actions.push({ k: 'gate_broken', to: 'gate' }); say('O portão cede em uma chuva de lascas!'); morale.d = clamp(morale.d - 9, 5, 100); }
      if (wall <= 0 && !timeline.some((x) => x.text.startsWith('Um trecho'))) { actions.push({ k: 'wall_broken', to: 'wall' }); say('Um trecho da muralha desaba!'); morale.d = clamp(morale.d - 12, 5, 100); }
      const breached = gate <= 0 || wall <= 0, climbing = !prolonged && !breached && (i >= 4 || (i >= 2 && towersUp())), climbers = of('a').filter((g) => !isRanged(g) && ['melee', 'spear', 'monster'].includes(UNIT[g.unit].category));
      if (climbing && climbers.length) { if (!timeline.some((x) => x.text.startsWith('Escadas') || x.text.startsWith('A torre'))) say(towersUp() ? 'A torre de cerco encosta na muralha e baixa a ponte!' : 'Escadas batem contra as ameias e a escalada começa.'); actions.push({ k: 'climb', from: climbers[0].id, to: 'wall' }); }
      const defenders = of('d', 'walls'); if (!defenders.length) { inside = true; say('Ninguém mais defende as ameias.'); frame(); break; }
      tick(climbing ? of('a') : of('a').filter(isRanged), defenders, { cover: wallCover * (climbing && towersUp() ? 1.35 : 1), mul: climbing ? (towersUp() ? 0.95 : 0.78 - fort!.wallLevel * 0.13) : 1 }, { rangedOnly: !climbing, mul: climbing ? (towersUp() ? 1.05 : 1.12 + fort!.wallLevel * 0.1) : 1 }, () => {
        const targets = of('a').filter((g) => UNIT[g.unit].category !== 'siege'); if (!fort!.towers || !targets.length) return [];
        const t = rng.weighted(targets, men)!; actions.push({ k: 'tower_shot', from: 'tower', to: t.id, n: 0 }); return [{ g: t, dmg: fort!.towers * 26 * fort!.towerMul * (10 / (10 + t.def)) * rng.range(0.7, 1.3) }];
      });
      if (breached && !over()) { inside = true; break; }
    }
    // maioria esmagadora toma as ameias mesmo sem brecha
    if (!over() && !inside && !prolonged && morale.a > 40 && total(of('a')) > total(of('d')) * (2 + fort!.wallLevel * 0.5)) { inside = true; say('Em ondas sucessivas, os atacantes tomam as ameias.'); }
    if (!over() && !inside) {
      if (prolonged) { siegeContinues = true; say('A noite cai e o cerco continua. As fogueiras dos sitiantes cercam a cidade.'); }
      else { routed.a = true; actions.push({ k: 'rout', from: 'a' }); say('Sem conseguir romper as defesas, os atacantes recuam.'); frame(); }
    }
    if (!over() && inside) {
      stage = 'invasion'; actions.push({ k: 'enter', from: of('a')[0]?.id }); say('Os invasores atravessam as defesas!');
      for (let i = 0; i < 9 && !over() && of('d', 'walls').length; i++) tick(of('a'), of('d', 'walls'), { cover: 0.85, width: -10 }, { mul: 1.05 });
    }
  }
  if (inside && siege && !over() && of('d', 'walls', 'reserve', 'field').length) {
    stage = 'inner'; say('A luta toma as ruas da cidade.'); joinReserve();
    for (let i = 0; i < 9 && !over() && of('d', 'walls', 'field').length; i++) tick(of('a'), of('d', 'walls', 'field'), { cover: 0.9 }, { mul: 1.05 });
  }
  // sem defensores (cidade vazia, ou todos mortos ou em fuga ainda nas muralhas) nada impede a entrada: o castelo tem de ser atacavel
  if (siege && !inside && !siegeContinues && !routed.a && total(of('a')) && (routed.d || !total(of('d')))) {
    inside = true; stage = 'invasion'; actions.push({ k: 'enter', from: of('a')[0].id }); say('Já não há quem defenda as muralhas. Os invasores atravessam os portões.'); frame();
  }
  let castleFell = false;
  // a guarda do castelo luta mesmo que o resto do exercito tenha fugido
  if (fort?.castleLevel && inside && !routed.a && total(of('a')) && castle > 0) {
    const guard = of('d', 'keep'); if (!routed.d && !guard.length) for (const g of of('d')) g.post = 'keep';
    if (guard.length) { routed.d = false; morale.d = Math.max(morale.d, 50); }
    stage = 'keep'; say(guard.length ? 'A guarda real fecha as portas do castelo para a última defesa.' : 'O castelo está ao alcance dos invasores.');
    const cover = clamp(0.7 - fort.castleLevel * 0.06, 0.4, 0.7);
    for (let i = 0; i < 12 && !routed.a && castle > 0 && total(of('a')); i++) {
      const guards = of('d', 'keep'); if (!guards.length && i > 5) break;
      const dmg = of('a').reduce((n, g) => n + men(g) * (UNIT[g.unit].structure >= 5 ? UNIT[g.unit].structure * 0.8 : 0.32), 0) * (guards.length ? 0.5 : 1) * (1 - fort.siegeResist) * luck.a * rng.range(0.8, 1.2);
      castle = Math.max(0, castle - dmg); actions.push({ k: 'castle_hit', from: of('a')[0].id, to: 'castle', n: Math.round(dmg) });
      if (castle <= 0) { castleFell = true; actions.push({ k: 'castle_falls', to: 'castle' }); say('O castelo cai! O estandarte inimigo sobe na torre mais alta.'); }
      if (guards.length) { apply([...strike(of('a'), guards, { cover, width: -20 }), ...strike(guards, of('a'), { mul: 1.1 })]); generalRisk('a'); generalRisk('d'); breakLine('a'); breakLine('d'); } frame();
    }
    if (!castleFell && !routed.a) say('O castelo resiste, ferido mas de pé.');
  }

  // ---------- desfecho ----------
  stage = 'result';
  const aliveA = total(of('a')), defendersBroken = routed.d || !total(of('d')), winner: SideId = siegeContinues ? 'd' : routed.a || !aliveA ? 'd' : defendersBroken || castleFell ? 'a' : powerOf('a') / startPower.a >= powerOf('d') / Math.max(1, startPower.d) ? 'a' : 'd';
  if (!siegeContinues) { // perseguicao
    const loser: SideId = winner === 'a' ? 'd' : 'a', cav = of(winner).filter((g) => UNIT[g.unit].category === 'cavalry').reduce((n, g) => n + men(g), 0), left = total(of(loser));
    if (left) { const rate = clamp(0.08 + (cav / left) * 0.18 + (input.generalEffects?.[winner]?.pursuit ?? 0) * 0.2, 0.05, 0.45), h = of(loser).map((g) => ({ g, dmg: g.hp * rate * rng.range(0.7, 1.3) })); for (const x of h) kill(x.g, x.dmg); if (!routed[loser]) actions.push({ k: 'morale_break', from: loser }); }
  }
  const heal = (side: SideId) => (side === winner ? 0.32 : 0.16), survivors: BattleOutput['survivors'] = {}, wounded: BattleOutput['wounded'] = {}, result: BattleRecord['result']['groups'] = {};
  for (const f of [...input.attackers, ...input.defenders]) { survivors[f.key] = {}; wounded[f.key] = {}; }
  for (const g of groups) {
    const alive = men(g), lost = g.start - alive, f = [...input.attackers, ...input.defenders].find((x) => x.key === g.key)!, w = UNIT[g.unit].category === 'siege' ? 0 : Math.round(lost * clamp(heal(g.side) + (f.effects.heal ?? 0) * 0.5, 0, 0.6));
    result[g.id] = { start: g.start, survived: alive, wounded: w, dead: lost - w };
    if (alive) survivors[g.key][g.unit] = (survivors[g.key][g.unit] ?? 0) + alive; if (w) wounded[g.key][g.unit] = (wounded[g.key][g.unit] ?? 0) + w;
  }
  const loserGeneral: SideId = winner === 'a' ? 'd' : 'a'; if (!siegeContinues && (loserGeneral === 'a' ? input.attackGeneral : input.defenseGeneral) && generals[loserGeneral] !== 'killed' && rng.chance(total(of(loserGeneral)) ? 0.08 : 0.45)) generals[loserGeneral] = 'captured';
  const lossRatio = (side: SideId) => 1 - total(of(side)) / initial[side];
  const reason = siegeContinues ? 'O cerco continua' : winner === 'a' ? (castleFell ? 'Castelo conquistado' : fort?.castleLevel && castle > 0 ? 'Defesa rompida, castelo resiste' : total(of('d')) ? 'Os defensores fugiram' : 'Defesa aniquilada') : !aliveA ? 'Atacantes aniquilados' : morale.a <= 28 ? 'Moral dos atacantes quebrada' : 'Ataque repelido';
  say(siegeContinues ? 'O cerco prossegue na próxima rodada.' : winner === 'a' ? `Vitória ${ofKingdom(aName)}! ${reason}.` : `Vitória ${ofKingdom(dName)}! ${reason}.`); frame();
  const xp = (side: SideId) => Math.round(12 + lossRatio(side === 'a' ? 'd' : 'a') * 40 + (winner === side ? 25 : 0) + Math.min(30, initial[side === 'a' ? 'd' : 'a'] / 12));
  const generalsOut = (['a', 'd'] as SideId[]).flatMap((side) => { const g = side === 'a' ? input.attackGeneral : input.defenseGeneral; return g ? [{ side, id: g.id, name: g.name, xpGained: xp(side), level: g.level, fate: generals[side] }] : []; });
  const fortOut: BattleFort | null = fort ? { wallLevel: fort.wallLevel, wallMax: fort.wallMax, gateMax: fort.gateMax, towers: fort.towers, moat: fort.moat, traps: fort.traps, castleLevel: fort.castleLevel, castleMax: fort.castleMax, buildings: fort.buildings } : null;
  const kingdomsOf = (fs: BattleForce[]) => fs.filter((f, i) => fs.findIndex((x) => x.kingdomId === f.kingdomId) === i).map((f) => ({ id: f.kingdomId, name: f.name, color: f.color }));
  return {
    survivors, wounded, wallHp: wall, gateHp: gate, castleHp: castle, siegeContinues, defendersBroken,
    record: {
      id: input.id, round: input.round, seed: input.seed, kind: input.kind, territoryId: input.territory.id, territoryName: input.territory.name, biome: input.territory.biome, weather: input.weather,
      sides: { a: { kingdoms: kingdomsOf(input.attackers), general: input.attackGeneral, strategy: attack, power: startPower.a }, d: { kingdoms: kingdomsOf(input.defenders), general: input.defenseGeneral, strategy: defense, power: startPower.d } },
      fort: fortOut, groups: setup, frames, timeline,
      result: { winner, reason, castleDamage: Math.round((fort?.castleHp ?? 0) - castle), territoryCaptured: false, kingdomFallen: null, loot: emptyResources(), destroyed: [], groups: result, generals: generalsOut },
    },
  };
  function joinReserve() { const r = of('d', 'reserve'); if (!r.length) return; for (const g of r) { g.post = siege ? 'walls' : 'field'; g.active = true; } actions.push({ k: 'reserve_joins', from: r[0].id }); say(`A reserva entra na luta: ${r.slice(0, 2).map((g) => plural(g.unit, men(g))).join(' e ')}.`); morale.d = clamp(morale.d + 6, 0, 100); }
}
const approx = (n: number) => (n < 15 ? 'poucos' : `cerca de ${Math.round(n / (n < 100 ? 10 : 50)) * (n < 100 ? 10 : 50)}`);

export function fortFrom(buildings: BuildingState[], fx: Effects, kingdomFx: Effects, castleHp: number, castleMax: number): FortInput | null {
  const lvl = (t: BuildingId) => { const b = buildings.find((x) => x.type === t); return b && b.hp > 0 ? b.level : 0; }, walls = buildings.find((b) => b.type === 'walls'), wl = walls?.level ?? 0, castle = lvl('castle');
  if (!wl && !castle) return null;
  const wallMul = 1 + (kingdomFx.wallMul ?? 0), full = walls ? walls.hp / Math.max(1, wallsMax(wl)) : 0, wallMax = wl ? Math.round((BASE_WALL * wl + (lvl('bastion') ? 300 * lvl('bastion') : 0)) * wallMul) : 0, gateMax = wl ? Math.round((BASE_GATE * wl + 260 * lvl('gatehouse')) * wallMul) : 0;
  return {
    wallLevel: wl, wallMax, wallHp: Math.round(wallMax * clamp(full, 0, 1)), gateMax, gateHp: Math.round(gateMax * clamp(full, 0, 1)), towers: Math.round(fx.towers ?? 0), moat: Math.round(fx.moat ?? 0), traps: Math.round((fx.traps ?? 0) + (lvl('traps') ? kingdomFx.traps ?? 0 : 0)),
    castleLevel: castle, castleHp, castleMax, fortDef: (fx.fortDef ?? 0) + (kingdomFx.fortDef ?? 0), towerMul: 1 + (kingdomFx.towerMul ?? 0), siegeResist: clamp(kingdomFx.siegeResist ?? 0, 0, 0.6), buildings: buildings.filter((b) => b.level > 0 && b.hp > 0).map((b) => ({ type: b.type, level: b.level })),
  };
}
const BASE_WALL = 420, BASE_GATE = 320, wallsMax = (lvl: number) => Math.round(500 * (0.6 + 0.4 * lvl));
