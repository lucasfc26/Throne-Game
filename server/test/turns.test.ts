import { afterAll, beforeAll, expect, it } from 'vitest';
import type { DiplomacyAction } from '@throne/shared';
import { randomUUID } from 'node:crypto';
import { MemoryPersistence } from '../src/storage/memory.persistence';
import { sleep, startGame, startServer, type Server, type TestClient } from './client';
import { fakeEngine } from './fake-engine';

/** Situacoes raras provocadas com o motor falso: falha do motor e do banco, ausencia longa, corrida de fim de fase. */
class FlakyDb extends MemoryPersistence {
  failActions = 0;
  failRounds = 0;
  slowActions = 0;
  override async appendAction(...args: Parameters<MemoryPersistence['appendAction']>) { if (this.failActions-- > 0) throw new Error('banco fora'); if (this.slowActions-- > 0) await sleep(500); return super.appendAction(...args); }
  override async commitRound(...args: Parameters<MemoryPersistence['commitRound']>) { if (this.failRounds-- > 0) throw new Error('banco fora'); return super.commitRound(...args); }
}
let server: Server;
const db = new FlakyDb();
beforeAll(async () => { server = await startServer({ THRONE_OFFLINE_GRACE_MS: '300' }, { engine: fakeEngine, db }); });
afterAll(() => server.stop());
const guests = (...names: string[]) => Promise.all(names.map((n) => server.client().guest(n)));
const confirm = (c: TestClient) => c.ok('turn.confirm', { confirmed: true });
const planning = (c: TestClient, round: number) => c.wait('game.phase', (p) => p.round === round && p.phase === 'planning');

it('ordem não gravada não vale, e a rodada insiste até o banco voltar', async () => {
  const [a, b] = await guests('Banco A', 'Banco B');
  await startGame([a, b]);
  const order = { type: 'tax' as const, rate: 9 }, clientOrderId = randomUUID();
  db.failActions = 1;
  expect(await a.code('order.submit', { clientOrderId, order })).toBe('INTERNAL');
  expect(await a.code('order.submit', { clientOrderId, order })).toBe('ok');
  expect(a.last('game.state').orders).toHaveLength(1);
  db.failRounds = 2;
  await confirm(a);
  await confirm(b);
  await planning(a, 2);
});

it('se o motor falhar com as ordens, resolve sem elas', async () => {
  const [a, b] = await guests('Motor A', 'Motor B');
  await startGame([a, b]);
  await a.order({ type: 'tax', rate: 50 });
  await confirm(a); await confirm(b);
  await planning(a, 2);
});

it('sem limite de tempo, quem caiu não trava a mesa; após 3 rodadas a IA assume até a volta', async () => {
  const [a, b] = await guests('Presente', 'Ausente');
  const { gameId } = await startGame([a, b]);
  await b.close();
  for (let round = 1; round <= 3; round++) { await planning(a, round); await confirm(a); }
  await planning(a, 4);
  await a.wait('chat.message', (m) => m.text.includes('conselheiros assumiram'));
  expect(a.last('game.phase').confirmed).toContain(b.user.id);
  // com a IA no lugar, a rodada fecha assim que os presentes confirmam
  await confirm(a);
  await planning(a, 5);
  await b.connect();
  await b.ok('game.join', { gameId });
  await a.wait('chat.message', (m) => m.text.includes('retomou o comando'));
  expect(a.last('game.phase').confirmed).not.toContain(b.user.id);
});

it('sair para o menu guarda o lugar e permite voltar', async () => {
  const [a, b] = await guests('Mesa A', 'Mesa B');
  const { gameId } = await startGame([a, b]);
  await a.ok('game.leave', {});
  expect(await a.code('order.submit', { clientOrderId: 'x', order: { type: 'tax', rate: 1 } })).toBe('FORBIDDEN');
  await b.wait('game.phase', (p) => !p.online.includes(a.user.id));
  await a.close(); await a.connect();
  expect(a.auth.activeGameId).toBeNull();
  expect((await a.ok('game.list', {})).games).toMatchObject([{ gameId, status: 'active' }]);
  await a.ok('game.join', { gameId });
  expect(await a.code('order.submit', { clientOrderId: 'x', order: { type: 'tax', rate: 1 } })).toBe('ok');
});

it('tratado de aliança abre o canal e só os aliados o leem', async () => {
  const [a, b, c] = await guests('Aliada A', 'Aliada B', 'Rival C');
  await startGame([a, b, c]);
  const terms = { duration: 0, give: {}, receive: {}, sharedVision: true, proposerIsVassal: false, tributePercent: 20 };
  await a.ok('dip.action', { action: { type: 'propose', to: b.user.id, treaty: 'alliance', terms, message: '' } as DiplomacyAction });
  const proposal = (await b.wait('game.state', (s) => s.proposals.length === 1)).proposals[0];
  expect(await c.code('dip.action', { action: { type: 'respond', proposalId: proposal.id, accept: true } })).toBe('NOT_FOUND');
  await b.ok('dip.action', { action: { type: 'respond', proposalId: proposal.id, accept: true } });
  await a.ok('chat.send', { channel: 'alliance', text: 'ataque-ao-amanhecer' });
  await b.wait('chat.message', (m) => m.text === 'ataque-ao-amanhecer');
  await b.ok('chat.send', { channel: 'global', text: 'fim' });
  await c.wait('chat.message', (m) => m.text === 'fim');
  expect(c.raw.join()).not.toContain('ataque-ao-amanhecer');
  expect(c.raw.join()).not.toContain(proposal.id === 'p1' ? '"proposals":[{' : proposal.id);
  expect(JSON.stringify(await c.ok('chat.history', {}))).not.toContain('ataque-ao-amanhecer');
});

it('ordem que esperava na fila quando o tempo acabou é recusada, não vira ordem da rodada seguinte', async () => {
  const [a, b] = await guests('Corrida A', 'Corrida B');
  await startGame([a, b], { planningSeconds: 1 });
  await sleep(a.last('game.phase').remainingMs! - 150);
  db.slowActions = 1; // a gravacao desta ordem atravessa o fim do prazo
  const inTime = b.code('order.submit', { clientOrderId: 'a-tempo', order: { type: 'tax', rate: 7 } });
  await sleep(250);
  const late = a.code('order.submit', { clientOrderId: 'tarde', order: { type: 'tax', rate: 8 } });
  expect(await inTime).toBe('ok');
  expect(await late).toBe('WRONG_PHASE');
  await planning(a, 2);
  expect(a.last('game.state').orders).toEqual([]);
});
