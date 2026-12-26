// Gera client/data/fixtures a partir de uma partida real do motor (para cenas de teste offline).
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url), E = require('../engine'), { PRESETS, KINGDOM_COLORS, EMBLEMS } = require('../shared');
const names = ['Reino de Azur', 'Império Rubro', 'Liga Esmeralda', 'Coroa Púrpura'], rulers = ['Lucas', 'Rainha Otávia', 'Duque Martim', 'Conde Vasco'];
const s = E.createGame(PRESETS.era.config, names.map((kingdomName, i) => ({ id: `k${i}`, name: rulers[i], kingdomName, color: KINGDOM_COLORS[i], emblem: EMBLEMS[i], isBot: true, difficulty: 'hard' })), 98);
let last; const target = Number(process.argv[2] ?? 13);
for (;;) { E.respondBotDiplomacy(s); for (const k of s.kingdoms) E.planBot(s, k.id); if (s.round >= target && s.armies.some((a) => a.ownerId === 'k0')) break; last = E.resolveRound(s); if (s.phase === 'finished') break; }
E.applyDiplomacy(s, 'k1', { type: 'propose', to: 'k0', treaty: 'non_aggression', terms: { duration: 6, give: { gold: 80 }, receive: {}, sharedVision: true, proposerIsVassal: false, tributePercent: 20 }, message: 'Nossas fronteiras podem dormir em paz. O que me diz?' });
mkdirSync('client/data/fixtures', { recursive: true }); const w = (n, d) => { writeFileSync(`client/data/fixtures/${n}.json`, JSON.stringify(d)); console.log(n, (JSON.stringify(d).length / 1024) | 0, 'KB'); };
w('view', E.projectView(s, 'k0')); w('map', E.projectMap(s, 'k0')); w('report', E.projectReport(s, last.report, 'k0'));
console.log('rodada', s.round, 'batalhas visiveis', E.projectReport(s, last.report, 'k0').battles.length);
