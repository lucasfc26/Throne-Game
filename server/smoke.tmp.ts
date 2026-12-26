import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { startGame, TestClient } from './test/client';
const url = 'http://127.0.0.1:18787', f = 'smoke.tmp.json';
(async () => {
  if (!existsSync(f)) {
    const [a, b] = [new TestClient(url), new TestClient(url)]; await a.guest('Fumaca A'); await b.guest('Fumaca B');
    const { gameId } = await startGame([a, b], { planningSeconds: 90 }, 1);
    await a.order({ type: 'tax', rate: 33 }); await a.ok('turn.confirm', { confirmed: true }); await b.ok('turn.confirm', { confirmed: true });
    await a.wait('game.phase', (p) => p.round === 2 && p.phase === 'planning'); await a.order({ type: 'tax', rate: 11 });
    writeFileSync(f, JSON.stringify({ gameId, token: a.token })); console.log('jogou', a.last('game.phase').remainingMs); process.exit(0);
  }
  const s = JSON.parse(readFileSync(f, 'utf8')), a = new TestClient(url); a.token = s.token; await a.connect(); await a.ok('game.join', { gameId: s.gameId });
  console.log('voltou', a.auth.activeGameId === s.gameId, a.last('game.state').round, a.last('game.state').orders.map((o) => o.summary), a.last('game.phase').remainingMs); process.exit(0);
})();
