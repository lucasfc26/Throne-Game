// As composicoes de THRONE. O motivo do reino (salto de quinta re-la e descida por grau) aparece em todas:
// inteiro no menu, em marcha na guerra, em modo maior na vitoria e invertido (la-fa-re) na derrota.
import { Score } from './score.mjs';

const swell = (track, beat, len, v = 0.7) => track.events.push({ t: beat, d: 0.25, hit: 'swell', v, len });

const BODY = [['peak', 220, 1.1, 4], ['peak', 480, 1.2, 2.5], ['hs', 5500, 0.7, -4]];
const VIOLIN = [['hp', 180, 0.7, 0], ['peak', 450, 1.2, 2], ['peak', 1100, 1.3, -2.5], ['peak', 2700, 1, 3], ['hs', 6500, 0.7, -5]];
const CELLO = [['peak', 200, 1, 2], ['peak', 700, 1.2, 1.5], ['peak', 1500, 1, -2], ['hs', 4000, 0.7, -5]];
const BASS = [['lp', 1400, 0.7, 0], ['peak', 90, 1, 2]];

// ------------------------------------------------------------------ menu: re dorico, 4/4
function menu() {
  const S = new Score('menu', { bpm: 84, meter: 4, bars: 28, scale: 'D E F G A B C', target: -17.5, t60: 2.8 });
  S.harmony(0, 'D5 D5 C D5').harmony(4, 'Dm Am C G Dm F C Am').harmony(12, 'Dm Am C G Dm F C Am').harmony(20, 'F C G Dm F G Am Am');
  const A = `D4/1.5 A4/.5 A4/2 | G4/.5 A4/.5 C5/1 B4/.5 A4/.5 E4/1 | G4/1.5 E4/.5 G4/1 C5/1 | B4/1.5 A4/.5 G4/1 D4/1 |
    D4/1.5 A4/.5 A4/1 D5/1 | C5/1 F5/1 E5/.5 D5/.5 C5/1 | E5/1 D5/.5 C5/.5 G4/1 C5/.5 B4/.5`;
  const B = `A4/1 C5/1 F5/2 | E5/1.5 D5/.5 C5/1 G4/1 | B4/1 D5/1 G5/2 | F5/1 E5/.5 D5/.5 A4/2 |
    A4/.5 C5/.5 F5/1 G5/.5 F5/.5 C5/1 | D5/1 G5/1 F5/.5 E5/.5 D5/1 | E5/2 C5/1 D5/.5 E5/.5 | A4/2 r/2`;
  const vln = S.track('violins', 'strings', { level: -21, pan: -0.25, send: 0.34, eq: VIOLIN, opt: { voices: 6, attack: 0.1 } });
  const vla = S.track('violas', 'strings', { level: -26, pan: 0.2, send: 0.3, eq: VIOLIN, opt: { voices: 4, bright: 0.75, attack: 0.16 } });
  const vc = S.track('cellos', 'strings', { level: -23.5, pan: 0.32, send: 0.26, eq: CELLO, opt: { voices: 4, bright: 0.7, attack: 0.12 } });
  const cb = S.track('basses', 'strings', { level: -23.5, send: 0.12, eq: BASS, opt: { voices: 3, bright: 0.4, spread: 0.2, attack: 0.14 } });
  const ch = S.track('choir', 'choir', { level: -26, send: 0.55, vowel: 'ah', opt: { voices: 6 } });
  const men = S.track('choir_low', 'choir', { level: -27, send: 0.5, vowel: 'oh', opt: { voices: 5 } });
  const horn = S.track('horns', 'brass', { level: -24, pan: 0.15, send: 0.42, eq: [['hs', 4500, 0.7, -5]], opt: { soft: 0.6, attack: 0.09 } });
  const harp = S.track('harp', 'harp', { level: -27, pan: -0.45, send: 0.3, eq: BODY });
  const drum = S.track('drums', 'drum', { level: -20, send: 0.22 });
  const jing = S.track('tambourine', 'drum', { level: -34, pan: 0.4, send: 0.25 });

  // introducao: bordao, trompa anuncia o motivo ao longe
  S.line(horn, 0, 'D4/3 A3/1 | D4/1.5 A4/.5 A4/2 | G4/1.5 E4/.5 C4/2 | D4/4', { vel: 0.5, lead: true });
  S.bass(cb, 0, 4, '1/4', { low: 36, vel: 0.5, legato: 1.02 });
  S.pad(men, 0, 4, { voices: 2, center: 50, vel: 0.6 });
  S.arp(harp, 2, 2, '0 1 3 4 6 4 3 1', { low: 50, vel: 0.4 });
  // A: violinos na regiao media, harpa em colcheias
  S.line(vln, 4, `${A} | A4/2 E4/1 G4/.5 E4/.5`, { vel: 0.62, lead: true, cresc: 0.2 });
  S.arp(harp, 4, 8, '0 1 3 4 5 4 3 1', { low: 45, vel: 0.5, alt: '0 1 3 5 6 5 3 1' });
  S.pad(vla, 4, 8, { voices: 2, center: 60, vel: 0.45 });
  S.bass(cb, 4, 8, '1/3 5/1', { vel: 0.55 });
  S.line(vc, 4, 'D3/4 | C3/3 E3/1 | G3/4 | G3/2 D3/2 | D3/3 F3/1 | F3/2 A3/2 | G3/2 E3/2 | A2/4', { vel: 0.5 });
  // A': violinos sobem uma oitava, contracanto dos cellos, coro entra
  S.line(vln, 12, `${A} | A4/2 C5/1 B4/.5 G4/.5`, { vel: 0.72, oct: 1, lead: true, cresc: 0.15 });
  S.line(horn, 16, 'D4/1.5 A4/.5 A4/2 | A4/2 F4/1 A4/1 | G4/2 E4/2 | E4/3 r/1', { vel: 0.55 });
  S.line(vc, 12, `D3/1 F3/1 E3/1 D3/1 | C3/2 E3/1 A3/1 | G3/1 E3/1 C3/1 E3/1 | G3/1 D3/1 B2/1 G2/1 |
    F3/1 D3/1 F3/1 A3/1 | A3/1 F3/1 G3/1 A3/1 | C3/1 G3/1 E3/1 D3/1 | C3/1 E3/1 A3/1 G3/1`, { vel: 0.68 });
  S.pad(ch, 12, 8, { voices: 3, center: 65, vel: 0.55, cresc: 0.3 });
  S.pad(vla, 12, 8, { voices: 3, center: 60, vel: 0.5 });
  S.arp(harp, 12, 8, '0 3 4 5 6 5 4 3', { low: 45, vel: 0.45 });
  S.bass(cb, 12, 8, '1/2 5/1 1/1', { vel: 0.62 });
  // B: climax, trompas dobram a melodia uma oitava abaixo
  S.line(vln, 20, B, { vel: 0.85, lead: true });
  S.line(horn, 20, B, { vel: 0.8, oct: -1 });
  S.line(vc, 20, `F3/1 A3/1 C4/1 A3/1 | G3/1 E3/1 C3/1 E3/1 | G3/1 B3/1 D4/1 B3/1 | A3/1 F3/1 D3/2 |
    F3/1 A3/1 C4/1 A3/1 | B3/1 G3/1 D3/1 G3/1 | A3/1 E3/1 C3/1 E3/1 | A2/4`, { vel: 0.72 });
  S.pad(ch, 20, 8, { voices: 4, center: 66, vel: 0.75, cresc: -0.2 });
  S.pad(men, 20, 8, { voices: 2, center: 53, vel: 0.7 });
  S.pad(vla, 20, 8, { voices: 3, center: 62, vel: 0.6 });
  S.bass(cb, 20, 7, '1/2 1/1 5/1', { vel: 0.75 }).bass(cb, 27, 1, '1/4', { vel: 0.6 });
  S.arp(harp, 20, 8, '0 3 4 5 6 5 4 3', { low: 41, vel: 0.5 });
  // percussao: cresce de um pulso distante ate a marcha
  S.drums(drum, 0, 4, 'taiko', 'X...............|x...........o...', { vel: 0.6 });
  S.drums(drum, 4, 8, 'dum', 'x.....o.x.......|x.....o.x...o...', { vel: 0.7, cresc: 0.3 });
  S.drums(drum, 4, 8, 'tek', '....o.......o.o.', { vel: 0.6 });
  S.drums(drum, 12, 8, 'taiko', 'X.......x.....o.|X.....x.x.......', { vel: 0.8, cresc: 0.2 });
  S.drums(drum, 12, 8, 'tek', '..o.x.o...o.x.oo', { vel: 0.65 });
  S.drums(drum, 20, 7, 'taiko', 'X.....x.X...x...|X.....x.X...x.xx', { vel: 0.95 });
  S.drums(drum, 20, 7, 'tek', '..o.x.o...o.x.oo', { vel: 0.8 });
  S.drums(drum, 27, 1, 'taiko', 'X.......x.......', { vel: 0.8 });
  S.drums(jing, 12, 15, 'tamb', '....x.......x...|....x.......x.oo', { vel: 0.7 });
  swell(jing, 80, 4, 0.8);
  swell(jing, 48, 3, 0.4);
  return S;
}

// ------------------------------------------------------------------ reino: sol mixolidio, 3/4
const KINGDOM = { bpm: 92, meter: 3, bars: 40 };
function kingdom() {
  const S = new Score('kingdom', { ...KINGDOM, scale: 'G A B C D E F', target: -20.5, t60: 1.9, ceiling: -2 });
  const HA = 'G F C G G Dm F G';
  const HB = 'C Em F G C G Dm Dm';
  S.harmony(0, HA).harmony(8, HA).harmony(16, HB).harmony(24, HB).harmony(32, HA);
  const A = `G4/1 B4/.5 C5/.5 D5/1 | C5/1.5 A4/.5 F4/.5 A4/.5 | G4/1 C5/1 E5/1 | D5/2 B4/.5 C5/.5 |
    D5/1 G5/1 F5/.5 E5/.5 | F5/1 D5/1 A4/.5 B4/.5 | C5/.5 B4/.5 A4/1 F4/.5 A4/.5`;
  // variacao ornamentada da mesma frase
  const A2 = `G4/.5 A4/.5 B4/.5 C5/.5 D5/1 | C5/1 D5/.25 C5/.25 A4/.5 F4/.5 A4/.5 | G4/.5 A4/.5 C5/1 E5/.5 F5/.5 | D5/1.5 E5/.25 D5/.25 B4/.5 C5/.5 |
    D5/.5 E5/.5 G5/1 F5/.5 E5/.5 | F5/1 E5/.5 D5/.5 A4/.5 B4/.5 | C5/.5 B4/.5 A4/1 F4/.5 A4/.5`;
  const B = `E5/1.5 F5/.5 G5/1 | G5/1 E5/.5 D5/.5 B4/1 | A4/1 C5/1 F5/.5 E5/.5 | D5/2 B4/.5 D5/.5 |
    E5/1 G5/1 E5/1 | D5/1 B4/1 D5/.5 C5/.5 | A4/1 F4/1 A4/.5 B4/.5 | C5/1 A4/2`;
  const lute = S.track('lute', 'lute', { level: -23, pan: -0.28, send: 0.2, eq: BODY });
  const mel = S.track('lute_melody', 'lute', { level: -21.5, pan: 0.12, send: 0.24, eq: BODY });
  const fl = S.track('flute', 'flute', { level: -23, pan: 0.25, send: 0.4 });
  const harp = S.track('harp', 'harp', { level: -27, pan: 0.5, send: 0.35, eq: BODY });
  const str = S.track('strings', 'strings', { level: -28.5, send: 0.42, eq: VIOLIN, opt: { voices: 5, bright: 0.45, attack: 0.35, release: 0.5 } });
  const vc = S.track('cello', 'strings', { level: -26, pan: -0.15, send: 0.28, eq: CELLO, opt: { voices: 2, detune: 4, bright: 0.5, spread: 0.3, attack: 0.16 } });
  const pz = S.track('pizz', 'pizz', { level: -26, pan: -0.05, send: 0.22, eq: [['peak', 160, 1, 3]] });
  const tb = S.track('tambourine', 'drum', { level: -39, pan: -0.4, send: 0.3 });

  // A: so alaude, a melodia sobre o proprio dedilhado
  S.line(mel, 0, `${A} | G4/2 D4/.5 F4/.5`, { vel: 0.6, lead: true, legato: 1.3 });
  S.arp(lute, 0, 8, '0 . 1 2 3 2', { low: 43, vel: 0.42 });
  // A': flauta assume, violoncelo em notas longas, pizzicato no baixo
  S.line(fl, 8, `${A2} | G4/3`, { vel: 0.65, oct: 0, lead: true, legato: 0.94 });
  S.arp(lute, 8, 8, '0 2 3 4 3 2', { low: 43, vel: 0.45, alt: '0 1 2 3 4 2' });
  S.bass(pz, 8, 8, '1/2 5/1', { low: 36, vel: 0.6 });
  S.pad(str, 12, 4, { voices: 2, center: 62, vel: 0.35 });
  // B: abre para do maior, harpa e cordas
  S.line(fl, 16, B, { vel: 0.7, lead: true, legato: 0.95 });
  S.pad(str, 16, 8, { voices: 3, center: 63, vel: 0.5, cresc: 0.2 });
  S.arp(harp, 16, 8, '0 1 2 3 4 5', { low: 48, vel: 0.45, alt: '5 4 3 2 1 0' });
  S.arp(lute, 16, 8, '0 . 2 3 . 2', { low: 43, vel: 0.4 });
  S.bass(vc, 16, 8, '1/3', { low: 38, vel: 0.5, legato: 1 });
  // B': o alaude canta e a flauta responde com um descante em contraponto
  S.line(mel, 24, B, { vel: 0.62, lead: true, legato: 1.3 });
  S.line(fl, 24, `r/1 G5/2 | B5/2 G5/1 | F5/1 A5/1 C6/1 | B5/1.5 A5/.5 G5/1 | G5/2 C6/1 | B5/1 G5/2 | F5/1 A5/1 D5/1 | A5/1 G5/.5 F5/.5 E5/1`, { vel: 0.42, legato: 0.96 });
  S.pad(str, 24, 8, { voices: 3, center: 60, vel: 0.42 });
  S.arp(harp, 24, 8, '0 2 3 5 3 2', { low: 48, vel: 0.4 });
  S.bass(pz, 24, 8, '1/1 5/1 5/1', { low: 36, vel: 0.55 });
  // A'': tutti suave; contracanto do violoncelo desce enquanto a melodia sobe
  S.line(fl, 32, `${A} | G4/2 r/1`, { vel: 0.68, oct: 0, lead: true, legato: 0.95 });
  S.line(vc, 32, `B3/1 A3/1 G3/1 | A3/2 F3/1 | E3/1 G3/1 C4/1 | B3/2 G3/1 | B3/1 A3/1 G3/1 | F3/1 A3/1 D3/1 | F3/1 A3/1 C4/1 | B3/1 G3/2`, { vel: 0.58 });
  S.arp(lute, 32, 8, '0 2 3 4 3 2', { low: 43, vel: 0.46, alt: '0 1 3 4 3 1' });
  S.pad(str, 32, 8, { voices: 2, center: 62, vel: 0.4, cresc: -0.5 });
  S.bass(pz, 32, 8, '1/2 5/1', { low: 36, vel: 0.55 });
  S.drums(tb, 16, 8, 'tamb', '....x...o...|....x.o.o...', { vel: 0.6 });
  S.drums(tb, 32, 7, 'tamb', '....x...o...|....x.o.o...', { vel: 0.6 });
  return S;
}

// ------------------------------------------------------------------ tensao: so tambores, mesma grade do reino
function tension() {
  const S = new Score('tension', { ...KINGDOM, scale: 'G A B C D E F', target: -19.5, t60: 1.6, mono: true, ceiling: -2 });
  const low = S.track('taiko', 'drum', { level: -20, send: 0.25, human: 0.004 });
  const mid = S.track('frame', 'drum', { level: -23, send: 0.2, human: 0.004 });
  const top = S.track('rim', 'drum', { level: -27, send: 0.25, human: 0.004 });
  // batimento de coracao que ganha subdivisoes a cada 8 compassos; o ultimo compasso chama de volta o inicio
  S.drums(low, 0, 8, 'taiko', 'X.o.........|X.o.....x...', { vel: 0.7 });
  S.drums(low, 8, 8, 'taiko', 'X.o.....x...|X.o...x.x...', { vel: 0.8 });
  S.drums(low, 16, 8, 'taiko', 'X.o.X...x...|X.o.X.x.x.x.', { vel: 0.85 });
  S.drums(low, 24, 8, 'taiko', 'X.....x.....|X.o...x...x.', { vel: 0.8 });
  S.drums(low, 32, 7, 'taiko', 'X.o.X...x...|X.o.X.x.x.xx', { vel: 0.95, cresc: 0.15 });
  S.drums(low, 39, 1, 'taiko', 'X...x.x.xxxx', { vel: 0.9, cresc: 0.4 });
  S.drums(mid, 4, 12, 'dum', '......o...o.|....o.o...oo', { vel: 0.7 });
  S.drums(mid, 16, 8, 'dum', '..o.o.o...oo|..oo..o.o.oo', { vel: 0.85 });
  S.drums(mid, 24, 8, 'taikoHi', '....x...x.o.|....x...x.oo', { vel: 0.7 });
  S.drums(mid, 32, 8, 'dum', '..o.o.o.x.oo|..oo..oox.oo', { vel: 1 });
  S.drums(top, 8, 16, 'tek', '....o.....o.|....o...o.o.', { vel: 0.7 });
  S.drums(top, 32, 8, 'tek', '..o.x.o.x.oo', { vel: 0.8 });
  return S;
}

// ------------------------------------------------------------------ diplomacia: sol eolio, 4/4 lento
function diplomacy() {
  const S = new Score('diplomacy', { bpm: 66, meter: 4, bars: 20, scale: 'G A Bb C D Eb F', target: -21, t60: 2.6, damp: 3800, ceiling: -2 });
  const H = 'Gm Eb Cm Dm Gm F Eb Dsus4';
  S.harmony(0, 'G5 G5').harmony(2, H).harmony(10, H).harmony(18, 'Gm G5');
  const T = `D4/1.5 Eb4/.5 D4/2 | Bb3/1 C4/1 Eb4/1.5 D4/.5 | C4/1.5 D4/.5 Eb4/1 G4/1 | F4/1.5 Eb4/.5 D4/2 |
    D4/1.5 Eb4/.5 D4/1 G4/1 | A4/1.5 G4/.5 F4/1 C4/1 | G4/1 F4/.5 Eb4/.5 Bb3/1 C4/1`;
  const pz = S.track('ostinato', 'pizz', { level: -23, pan: -0.2, send: 0.28, eq: [['peak', 160, 1, 3]] });
  const cb = S.track('basses', 'strings', { level: -23, send: 0.18, eq: BASS, opt: { voices: 3, bright: 0.4, spread: 0.2, attack: 0.4, release: 0.6 } });
  const vla = S.track('viola', 'strings', { level: -21.5, pan: 0.2, send: 0.34, eq: CELLO, opt: { voices: 2, detune: 5, bright: 0.7, spread: 0.3, vib: 11, attack: 0.14 } });
  const vln = S.track('violins', 'strings', { level: -23.5, pan: -0.25, send: 0.45, eq: VIOLIN, opt: { voices: 5, bright: 0.6, attack: 0.2 } });
  const pad = S.track('pad', 'strings', { level: -28, send: 0.42, eq: CELLO, opt: { voices: 5, bright: 0.35, attack: 0.5, release: 0.7 } });
  const trem = S.track('tremolo', 'strings', { level: -34, pan: 0.45, send: 0.5, eq: VIOLIN, opt: { voices: 4, bright: 0.6, attack: 0.8, tremolo: 9, swell: 0.7 } });
  const harp = S.track('harp', 'harp', { level: -28, pan: 0.4, send: 0.42, eq: BODY });
  const bell = S.track('bell', 'bell', { level: -34, pan: -0.5, send: 0.6, opt: { t60: 5 } });
  const drum = S.track('drum', 'drum', { level: -29, send: 0.35 });

  // ostinato: re e mi bemol se roçam contra o bordao de sol
  const O1 = 'G2/1 D3/.5 Eb3/.5 D3/1 Bb2/.5 A2/.5';
  S.line(pz, 0, `${O1} | ${O1}`, { vel: 0.55 });
  const osti = `${O1} | Eb2/1 Bb2/.5 C3/.5 Bb2/1 G2/.5 F2/.5 | C3/1 G2/.5 Eb3/.5 D3/1 C3/.5 Bb2/.5 | D3/1 A2/.5 F3/.5 Eb3/1 D3/.5 C3/.5 |
    ${O1} | F2/1 C3/.5 D3/.5 C3/1 A2/.5 G2/.5 | Eb2/1 Bb2/.5 C3/.5 Bb2/1 G2/.5 F2/.5 | D2/1 A2/.5 Bb2/.5 A2/1 D3/.5 C3/.5`;
  S.line(pz, 2, osti, { vel: 0.55 }).line(pz, 10, osti, { vel: 0.62 }).line(pz, 18, `${O1} | G2/1 D3/1 r/2`, { vel: 0.5 });
  S.bass(cb, 0, 2, '1/4', { low: 31, vel: 0.45, legato: 1.02 }).bass(cb, 2, 17, '1/4', { low: 31, vel: 0.55, legato: 1 }).bass(cb, 19, 1, '1/4', { low: 31, vel: 0.4 });
  S.line(vla, 2, `${T} | D4/2 C4/1 A3/1`, { vel: 0.62, lead: true });
  S.pad(pad, 6, 4, { voices: 3, center: 55, vel: 0.4 });
  // segunda volta: violinos uma oitava acima, viola em contracanto
  S.line(vln, 10, `${T} | D4/3 r/1`, { vel: 0.62, oct: 1, lead: true });
  S.line(vla, 10, `Bb3/2 A3/1 G3/1 | G3/1 F3/1 G3/1 Bb3/1 | Eb4/2 C4/1 Bb3/1 | A3/2 F3/1 A3/1 |
    Bb3/1 C4/1 D4/1 Bb3/1 | C4/2 A3/1 F3/1 | Bb3/1 C4/1 G3/1 Eb3/1 | A3/2 G3/1 A3/1 | Bb3/2 A3/2 | G3/4`, { vel: 0.55 });
  S.pad(pad, 10, 9, { voices: 3, center: 57, vel: 0.5 });
  S.line(trem, 8, 'G5/2 Bb5/2 | A5/4', { vel: 0.4 }).line(trem, 16, 'G5/2 Bb5/2 | A5/2 G5/2', { vel: 0.5 });
  S.arp(harp, 10, 8, '0 2 3 4 . . . .', { low: 55, vel: 0.4 });
  S.line(bell, 0, 'D5/4', { vel: 0.5 }).line(bell, 10, 'G4/4', { vel: 0.5 }).line(bell, 14, 'D5/4', { vel: 0.4 }).line(bell, 18, 'D5/4', { vel: 0.4 });
  S.drums(drum, 2, 16, 'dum', 'x.............o.|x.......o.......', { vel: 0.6 });
  return S;
}

// ------------------------------------------------------------------ guerra: re eolio, 4/4 rapido
function war() {
  const S = new Score('war', { bpm: 132, meter: 4, bars: 40, scale: 'D E F G A Bb C', target: -16, t60: 1.7, ceiling: -1.2 });
  const HA = 'Dm Dm Bb C Dm F Gm Am';
  S.harmony(0, 'D5 D5 D5 D5').harmony(4, HA).harmony(12, HA).harmony(20, 'Bb F C Dm Bb F Gm A').harmony(28, 'D5 D5 D5 D5').harmony(32, HA);
  const T = `>D4/1.5 D4/.5 >A4/2 | G4/.5 F4/.5 E4/1 D4/2 | D4/1 F4/1 >Bb4/1.5 A4/.5 | G4/1.5 E4/.5 C4/2 |
    >D4/1.5 D4/.5 A4/1 D5/1 | >C5/1.5 Bb4/.5 A4/1 F4/1 | G4/1 A4/.5 Bb4/.5 D5/1 Bb4/1 | >A4/3 C5/1`;
  const OB = [['hp', 70, 0.7, 0], ['peak', 240, 1, 2], ['peak', 1700, 0.9, 2.5], ['hs', 6000, 0.7, -4]];
  const osti = S.track('ostinato', 'strings', { level: -22.5, pan: 0.25, send: 0.12, eq: OB, human: 0.004, opt: { voices: 4, attack: 0.012, release: 0.09, bright: 1.1, vib: 0 } });
  const vln = S.track('violins', 'strings', { level: -22, pan: -0.28, send: 0.26, eq: VIOLIN, opt: { voices: 6, attack: 0.05, bright: 1.15 } });
  const run = S.track('runs', 'strings', { level: -25.5, pan: -0.4, send: 0.24, eq: VIOLIN, human: 0.005, opt: { voices: 4, attack: 0.015, release: 0.12, bright: 1.1, vib: 0 } });
  const cb = S.track('basses', 'strings', { level: -21.5, send: 0.08, eq: BASS, human: 0.004, opt: { voices: 3, attack: 0.03, bright: 0.5, spread: 0.2, release: 0.15 } });
  const hn = S.track('horns', 'brass', { level: -20.5, pan: 0.12, send: 0.3, eq: [['hs', 5000, 0.7, -3]], opt: { soft: 0.85 } });
  const tbn = S.track('trombones', 'brass', { level: -23.5, pan: -0.1, send: 0.24, eq: [['peak', 300, 1, 2]], opt: { soft: 1, attack: 0.035 } });
  const ch = S.track('choir', 'choir', { level: -24.5, send: 0.45, vowel: 'ah', opt: { voices: 6, attack: 0.15 } });
  const tk = S.track('taiko', 'drum', { level: -17.5, send: 0.16, human: 0.004 });
  const sn = S.track('snare', 'drum', { level: -24.5, pan: 0.2, send: 0.2, human: 0.004 });
  const mt = S.track('metal', 'drum', { level: -33, pan: -0.35, send: 0.35 });

  // colcheias: fundamental com quinta e terca acentuando o contratempo
  const chug = (bar, n, vel) => {
    for (let b = bar; b < bar + n; b++) for (let i = 0; i < 8; i++) {
      const c = S.chordAt(b * 4 + i / 2);
      const base = 38 + ((c.root - 38) % 12 + 12) % 12;
      osti.events.push({ t: b * 4 + i / 2, d: 0.34, p: base + [0, 0, c.iv[2], 0, c.iv[1] === 7 ? 12 : c.iv[1] + 12, 0, c.iv[2], 0][i], v: vel * (i % 4 === 0 ? 1.15 : i % 2 ? 0.75 : 0.95) });
    }
  };
  // introducao: tambores e ostinato sozinhos
  chug(0, 4, 0.55);
  chug(4, 24, 0.68);
  chug(28, 4, 0.5);
  chug(32, 8, 0.78);
  S.line(tbn, 2, '>D3/1 r/3 | >D3/.5 >D3/.5 r/1 >A3/2', { vel: 0.7 });
  // A: tema marcial nas trompas
  S.line(hn, 4, T, { vel: 0.72, lead: true, legato: 0.92 });
  S.bass(cb, 0, 4, '1/4', { low: 33, vel: 0.5 }).bass(cb, 4, 16, '1/1.5 1/.5 5/1 1/1', { low: 33, vel: 0.7, legato: 0.8 });
  // A': violinos dobram em oitava, trombones em acordes curtos
  S.line(hn, 12, T, { vel: 0.8, lead: true, legato: 0.92 });
  S.line(vln, 12, T, { vel: 0.78, oct: 1, legato: 0.95 });
  for (let b = 12; b < 20; b++) for (const [t, d] of [[0, 0.8], [1.5, 0.4], [3, 0.4]]) {
    const c = S.chordAt(b * 4 + t);
    for (const iv of [0, c.iv[2]]) tbn.events.push({ t: b * 4 + t, d, p: 45 + ((c.root - 45) % 12 + 12) % 12 + iv, v: t ? 0.6 : 0.75 });
  }
  // B: coral em meio tempo; a dominante maior (do sustenido) empurra para o retorno
  S.line(vln, 20, 'D5/4 | C5/3 A4/1 | G4/2 C5/2 | A4/4 | D5/2 F5/2 | C5/2 A4/2 | Bb4/2 D5/2 | C#5!/3 E5/1', { vel: 0.82, lead: true, legato: 1 });
  S.line(hn, 20, 'F4/2 D4/2 | A4/4 | E4/2 G4/2 | F4/2 D4/2 | Bb3/2 D4/2 | F4/3 C4/1 | D4/2 G4/2 | E4/4', { vel: 0.68, legato: 1 });
  S.pad(ch, 20, 8, { voices: 4, center: 64, vel: 0.75, cresc: 0.3 });
  S.bass(cb, 20, 8, '1/2 5/1 1/1', { low: 33, vel: 0.72 });
  S.pad(tbn, 24, 4, { voices: 3, center: 52, vel: 0.6 });
  // respiro: so percussao e um chamado
  S.bass(cb, 28, 4, '1/4', { low: 33, vel: 0.5 });
  S.line(hn, 29, 'r/2 >D4/1.5 >A4/.5 | >A4/4 | r/4', { vel: 0.75 });
  // A'': tudo, com violinos em figuras rapidas contra o tema
  S.line(hn, 32, T, { vel: 0.9, lead: true, legato: 0.92 });
  S.line(tbn, 32, T, { vel: 0.8, oct: -1, legato: 0.9 });
  S.line(run, 32, `D5/.5 E5/.5 F5/.5 E5/.5 D5/.5 C5/.5 Bb4/.5 A4/.5 | Bb4/.5 C5/.5 D5/.5 E5/.5 F5/.5 E5/.5 D5/.5 A4/.5 |
    F5/.5 D5/.5 Bb4/.5 D5/.5 F5/.5 G5/.5 F5/.5 D5/.5 | E5/.5 G5/.5 E5/.5 C5/.5 E5/.5 D5/.5 C5/.5 G4/.5 |
    A5/.5 F5/.5 D5/.5 F5/.5 A5/.5 G5/.5 F5/.5 E5/.5 | F5/.5 G5/.5 A5/.5 F5/.5 C5/.5 D5/.5 F5/.5 A5/.5 |
    Bb5/.5 A5/.5 G5/.5 D5/.5 G5/.5 F5/.5 D5/.5 Bb4/.5 | C5/.5 D5/.5 E5/.5 A5/.5 G5/.5 E5/.5 D5/.5 C5/.5`, { vel: 0.75, legato: 0.85 });
  S.pad(ch, 32, 8, { voices: 4, center: 65, vel: 0.8 });
  S.bass(cb, 32, 8, '1/1.5 1/.5 5/1 1/1', { low: 33, vel: 0.8, legato: 0.8 });
  // percussao
  S.drums(tk, 0, 4, 'taiko', 'X.....x.X...x...|X.....x.X..xx.x.', { vel: 0.8, cresc: 0.3 });
  S.drums(tk, 4, 8, 'taiko', 'X..x..x.X...x...|X..x..x.X..xx.x.', { vel: 0.88 });
  S.drums(tk, 12, 8, 'taiko', 'X..x..x.X..x..x.|X..x..x.X.xxx.xx', { vel: 0.95 });
  S.drums(tk, 20, 8, 'taiko', 'X...........x...|X.......x.....xx', { vel: 0.9 });
  S.drums(tk, 28, 3, 'taiko', 'X..x..x.X..x..x.|X..x..x.X.x.X.x.', { vel: 0.95 });
  S.drums(tk, 31, 1, 'taiko', 'X.X.X.X.XxXxXXXX', { vel: 0.9, cresc: 0.3 });
  S.drums(tk, 32, 8, 'taiko', 'X..x..x.X..xx.x.|X..x..x.X.xxx.xx', { vel: 1 });
  S.drums(tk, 4, 16, 'taikoHi', '....o..o....o..o', { vel: 0.8 }).drums(tk, 32, 8, 'taikoHi', '..o.x..o..o.x.oo', { vel: 0.8 });
  S.drums(sn, 4, 8, 'snare', '....x.......x.oo', { vel: 0.7 });
  S.drums(sn, 12, 8, 'snare', 'o.oox.oxo.oox.oo', { vel: 0.75 });
  S.drums(sn, 20, 8, 'snare', '........x.......|........x...o.oo', { vel: 0.8 });
  S.drums(sn, 30, 2, 'snare', 'oooooooooooooooo|xxxxxxxxxxxxXXXX', { vel: 0.8, cresc: 0.5 });
  S.drums(sn, 32, 8, 'snare', 'o.oox.oxo.oox.xx', { vel: 0.88 });
  S.drums(mt, 12, 8, 'anvil', '....x.......x...', { vel: 0.7 }).drums(mt, 32, 8, 'anvil', '....X.......X...', { vel: 0.8 });
  for (const b of [16, 80, 128]) swell(mt, b, 4, 0.8);
  return S;
}

// ------------------------------------------------------------------ vitoria: re mixolidio, 4/4
function victory() {
  const S = new Score('victory', { bpm: 108, meter: 4, bars: 28, scale: 'D E F# G A B C', target: -16.5, t60: 2.3 });
  const HA = 'D G C D Bm G C D';
  S.harmony(0, 'D C G D').harmony(4, HA).harmony(12, 'G D C G G D Am A').harmony(20, HA);
  const A = `D4/1.5 A4/.5 A4/1 F#4/1 | G4/.5 A4/.5 B4/1 D5/2 | C5/1.5 B4/.5 G4/1 E4/1 | F#4/1 G4/.5 A4/.5 A4/2 |
    D5/1.5 B4/.5 F#4/1 B4/1 | D5/1 G5/1 F#5/.5 E5/.5 D5/1 | E5/1.5 D5/.5 C5/1 G4/1 | A4/.5 G4/.5 F#4/.5 E4/.5 D4/2`;
  const tp = S.track('trumpets', 'brass', { level: -20.5, pan: -0.15, send: 0.32, eq: [['peak', 1200, 1, 2]], opt: { soft: 1.05, attack: 0.03 } });
  const hn = S.track('horns', 'brass', { level: -24.5, pan: 0.22, send: 0.38, eq: [['hs', 4500, 0.7, -5]], opt: { soft: 0.65, attack: 0.06 } });
  const vln = S.track('violins', 'strings', { level: -21.5, pan: -0.28, send: 0.32, eq: VIOLIN, opt: { voices: 6, attack: 0.09 } });
  const pad = S.track('strings', 'strings', { level: -26, pan: 0.15, send: 0.32, eq: CELLO, opt: { voices: 5, bright: 0.6, attack: 0.2 } });
  const cb = S.track('basses', 'strings', { level: -23, send: 0.12, eq: BASS, opt: { voices: 3, bright: 0.45, spread: 0.2, attack: 0.05 } });
  const ch = S.track('choir', 'choir', { level: -25, send: 0.5, vowel: 'ah', opt: { voices: 6, attack: 0.2 } });
  const harp = S.track('harp', 'harp', { level: -27, pan: 0.45, send: 0.32, eq: BODY });
  const bell = S.track('bells', 'bell', { level: -29, pan: 0.35, send: 0.45, opt: { t60: 3 } });
  const dr = S.track('drums', 'drum', { level: -20.5, send: 0.2 });
  const jg = S.track('tambourine', 'drum', { level: -32, pan: -0.4, send: 0.25 });

  // fanfarra em triades paralelas
  S.line(tp, 0, '>D4/1 D4/.5 D4/.5 >A4/2 | >G4/1 E4/.5 G4/.5 >C5/2 | >B4/1 G4/.5 B4/.5 >D5/2 | >D5/3 A4/1', { vel: 0.85, lead: true, legato: 0.9 });
  S.line(hn, 0, 'F#3/1 F#3/.5 F#3/.5 D4/2 | E4/1 C4/.5 E4/.5 G4/2 | G4/1 D4/.5 G4/.5 B4/2 | A4/3 F#4/1', { vel: 0.8, legato: 0.9 });
  S.line(bell, 0, 'D5/4 | C5/4 | G5/4 | D5/2 A5/2', { vel: 0.7 });
  // A
  S.line(tp, 4, A, { vel: 0.8, lead: true, legato: 0.93 });
  S.pad(pad, 4, 8, { voices: 3, center: 60, vel: 0.6 });
  S.pad(hn, 4, 8, { voices: 2, center: 55, vel: 0.5 });
  S.arp(harp, 4, 8, '0 1 2 3 4 3 2 1', { low: 50, vel: 0.5 });
  // B: cantabile, cordas e coro
  S.line(vln, 12, 'B4/2 D5/1 B4/1 | A4/3 F#4/1 | G4/2 C5/1 E5/1 | D5/4 | G5/2 F#5/1 D5/1 | A4/2 D5/1 F#5/1 | E5/2 C5/1 A4/1 | A4/2 B4/1 C#5!/1', { vel: 0.75, lead: true, legato: 1 });
  S.line(hn, 12, 'G3/2 B3/2 | D4/2 A3/2 | E4/2 C4/2 | B3/1 C4/1 D4/2 | B3/2 D4/2 | F#4/2 D4/2 | C4/2 E4/2 | E4/4', { vel: 0.6, legato: 1 });
  S.pad(ch, 12, 8, { voices: 4, center: 66, vel: 0.65, cresc: 0.4 });
  S.pad(pad, 12, 8, { voices: 3, center: 59, vel: 0.55 });
  S.arp(harp, 12, 8, '0 2 3 4 5 4 3 2', { low: 50, vel: 0.55 });
  // A': tutti
  S.line(tp, 20, A, { vel: 0.92, lead: true, legato: 0.93 });
  S.line(vln, 20, A, { vel: 0.8, oct: 1 });
  S.line(hn, 20, 'F#4/2 D4/2 | D4/2 B3/2 | E4/2 G4/2 | D4/1 E4/1 F#4/2 | F#4/2 D4/2 | B3/2 D4/2 | G4/2 E4/2 | F#4/1 C4/1 D4/2', { vel: 0.72 });
  S.pad(ch, 20, 8, { voices: 4, center: 66, vel: 0.85 });
  S.pad(pad, 20, 8, { voices: 3, center: 60, vel: 0.65 });
  S.line(bell, 20, 'D5/4 | G5/4 | C5/4 | D5/4 | B4/4 | G5/4 | C5/4 | D5/4', { vel: 0.7 });
  S.bass(cb, 0, 12, '1/2 5/1 1/1', { vel: 0.7 }).bass(cb, 12, 8, '1/3 5/1', { vel: 0.6 }).bass(cb, 20, 8, '1/2 5/1 1/1', { vel: 0.8 });
  S.drums(dr, 0, 4, 'taiko', 'X...x.x.X.......|X...x.x.X.....xx', { vel: 0.9 });
  S.drums(dr, 4, 8, 'taiko', 'X.......x...x...|X.......x...x.x.', { vel: 0.8 });
  S.drums(dr, 4, 8, 'snare', '....x.oo....x...|....x.oo....x.oo', { vel: 0.55 });
  S.drums(dr, 12, 8, 'dum', 'x.......o...o...', { vel: 0.7, cresc: 0.4 });
  S.drums(dr, 20, 8, 'taiko', 'X.....x.X...x...|X.....x.X...x.xx', { vel: 0.95 });
  S.drums(dr, 20, 8, 'snare', '....x.oo..o.x.oo', { vel: 0.65 });
  S.drums(jg, 4, 24, 'tamb', 'o.o.x.o.o.o.x.o.', { vel: 0.7 });
  swell(jg, 0, 4, 0.7);
  swell(jg, 16, 3, 0.7);
  swell(jg, 80, 4, 0.9);
  return S;
}

// ------------------------------------------------------------------ derrota: re eolio, muito lento
function defeat() {
  const S = new Score('defeat', { bpm: 60, meter: 4, bars: 16, scale: 'D E F G A Bb C', target: -21, t60: 3.2, damp: 3600, ceiling: -2 });
  S.harmony(0, 'Dm Bb Gm Am Dm F Gm Dm Bb F C Dm Bb Gm Am Dm');
  const vc = S.track('cello_solo', 'strings', { level: -20.5, pan: 0.12, send: 0.36, eq: CELLO, opt: { voices: 1, bright: 0.75, vib: 13, attack: 0.13, release: 0.35 } });
  const fl = S.track('flute', 'flute', { level: -23, pan: -0.2, send: 0.5 });
  const harp = S.track('harp', 'harp', { level: -25.5, pan: -0.3, send: 0.35, eq: BODY });
  const pad = S.track('strings', 'strings', { level: -27, send: 0.45, eq: CELLO, opt: { voices: 6, bright: 0.4, attack: 0.6, release: 0.9 } });
  const cb = S.track('basses', 'strings', { level: -26, send: 0.2, eq: BASS, opt: { voices: 3, bright: 0.35, spread: 0.2, attack: 0.5, release: 0.8 } });
  const ch = S.track('choir', 'choir', { level: -27.5, send: 0.6, vowel: 'oo', opt: { voices: 6, attack: 0.6, release: 1 } });
  const bell = S.track('bell', 'bell', { level: -32, pan: 0.4, send: 0.6, opt: { t60: 6 } });
  const dr = S.track('drum', 'drum', { level: -29, send: 0.4 });
  S.line(vc, 0, `A4/1.5 F4/.5 D4/2 | D4/1 F4/.5 E4/.5 D4/2 | Bb4/1.5 A4/.5 G4/1 D4/1 | E4/2 C4/1 E4/1 |
    A4/1.5 D5/.5 C5/1 A4/1 | C5/1 A4/.5 G4/.5 F4/2 | G4/1 Bb4/1 A4/.5 G4/.5 F4/.5 E4/.5 | D4/4`, { vel: 0.62, lead: true, legato: 1 });
  // a flauta responde; o violoncelo desce em contracanto
  S.line(fl, 8, `F5/2 D5/1 Bb4/1 | C5/3 A4/1 | G4/1 C5/1 E5/1.5 D5/.5 | D5/2 A4/2 |
    D5/1 F5/1 D5/1 C5/.5 Bb4/.5 | Bb4/2 G4/1 Bb4/1 | A4/1 C5/1 E5/1 C5/.5 A4/.5 | D5/3 r/1`, { vel: 0.55, lead: true });
  S.line(vc, 8, `D4/2 F4/2 | A3/2 C4/2 | E4/1 D4/1 C4/2 | F4/1 E4/1 D4/2 | F4/2 D4/2 | D4/2 Bb3/2 | C4/2 A3/2 | D4/1.5 F4/.5 D4/2`, { vel: 0.5, legato: 1 });
  S.arp(harp, 0, 8, '0 1 2 3 4 3 2 1', { low: 45, vel: 0.45 });
  S.arp(harp, 8, 8, '0 2 3 4 5 4 3 2', { low: 45, vel: 0.5 });
  S.pad(pad, 2, 14, { voices: 3, center: 57, vel: 0.45, cresc: 0.3 });
  S.pad(ch, 8, 7, { voices: 3, center: 62, vel: 0.5 });
  S.bass(cb, 0, 16, '1/4', { low: 33, vel: 0.5, legato: 1.01 });
  S.line(bell, 0, 'D4/4', { vel: 0.6 }).line(bell, 7, 'D4/4', { vel: 0.5 }).line(bell, 15, 'A4/4', { vel: 0.5 });
  S.drums(dr, 0, 16, 'taiko', 'x...............|................|x.........o.....|................', { vel: 0.6 });
  return S;
}

export const MUSIC = { menu, kingdom, tension, diplomacy, war, victory, defeat };
