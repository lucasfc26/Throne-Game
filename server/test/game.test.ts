import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ServerPush } from '@throne/shared';
import { randomUUID } from 'node:crypto';
import { MemoryPersistence } from '../src/storage/memory.persistence';
import { sleep, startGame, startServer, type Server, type TestClient } from './client';

let server: Server;
const db = new MemoryPersistence();
beforeAll(async () => { server = await startServer({}, { db }); });
afterAll(() => server.stop());

const guests = (...names: string[]) => Promise.all(names.map((n) => server.client().guest(n)));
const view = (c: TestClient) => c.last('game.state');
const capital = (c: TestClient) => view(c).me.capitalId;
const nextRound = (c: TestClient, round: number) => c.wait('game.phase', (p: ServerPush['game.phase']) => p.round === round && p.phase === 'planning');

describe('partida com 2 jogadores', () => {
  let a: TestClient, b: TestClient, gameId: string;
  beforeAll(async () => { [a, b] = await guests('Alfa', 'Beta'); ({ gameId } = await startGame([a, b])); });

  it('entrega o mesmo mundo e só o próprio reino a cada um', () => {
    const [ma, mb] = [a.last('game.map'), b.last('game.map')];
    expect([ma.width, ma.height]).toEqual([mb.width, mb.height]);
    // onde ambos enxergam, o terreno e identico
    const both = ma.biome.map((v, i) => [v, mb.biome[i]]).filter(([x, y]) => x >= 0 && y >= 0);
    expect(both.every(([x, y]) => x === y)).toBe(true);
    expect(view(a).me.id).toBe(a.user.id);
    expect(view(b).me.id).toBe(b.user.id);
    expect(view(a).gameId).toBe(gameId);
    expect(view(a).config).toEqual(view(b).config);
    expect(view(a).kingdoms.find((k) => k.id === b.user.id)?.online).toBe(true);
  });

  it('resolve ordens simultâneas sem revelar as de um ao outro', async () => {
    const [oa, ob] = await Promise.all([
      a.order({ type: 'defense', territoryId: capital(a), outer: 11, walls: 47, keep: 23, reserve: 19, strategy: 'last_stand' }, 'chave-secreta-alfa'),
      b.order({ type: 'defense', territoryId: capital(b), outer: 13, walls: 41, keep: 29, reserve: 17, strategy: 'skirmish' }, 'chave-secreta-beta'),
    ]);
    expect(view(a).orders.map((o) => o.id)).toEqual([oa.orderId]);
    expect(view(b).orders.map((o) => o.id)).toEqual([ob.orderId]);
    await a.ok('turn.confirm', { confirmed: true });
    expect((await b.wait('game.phase', (p) => p.confirmed.includes(a.user.id))).round).toBe(1);
    expect(b.last('game.phase').phase).toBe('planning');
    await b.ok('turn.confirm', { confirmed: true });
    for (const c of [a, b]) {
      expect((await c.wait('game.report')).round).toBe(1);
      await nextRound(c, 2);
      expect(view(c).round).toBe(2);
      expect(view(c).orders).toEqual([]);
      const order = c.pushes.map((p) => p.t), at = order.lastIndexOf('game.report');
      expect(order.slice(at, at + 3)).toEqual(['game.report', 'game.map', 'game.state']);
    }
    expect(b.raw.join('\n')).not.toMatch(/chave-secreta-alfa/);
    expect(a.raw.join('\n')).not.toMatch(/chave-secreta-beta/);
    expect(b.raw.join('\n')).not.toContain('"walls":47');
    expect(a.raw.join('\n')).not.toContain('"walls":41');
    // nem estado bruto nem relatorio interno
    for (const frame of [...a.raw, ...b.raw]) expect(frame).not.toMatch(/usedOrderKeys|rngCounter|idCounter|falseIntelAgainst|"seenBy"/);
  });

  it('recusa seq repetido, não duplica clientOrderId e barra ordens forjadas', async () => {
    const order = { type: 'defense' as const, territoryId: capital(a), outer: 25, walls: 25, keep: 25, reserve: 25, strategy: 'hold' as const }, clientOrderId = randomUUID(), seq = a.seq + 1;
    const first = await a.ok('order.submit', { clientOrderId, order });
    expect(await a.code('order.submit', { clientOrderId: randomUUID(), order }, seq)).toBe('REPLAY');
    expect(await a.ok('order.submit', { clientOrderId, order })).toEqual(first);
    expect(view(a).orders).toHaveLength(1);
    expect(await b.code('order.submit', { clientOrderId: randomUUID(), order })).toBe('FORBIDDEN');
    expect(await b.code('order.cancel', { orderId: first.orderId })).toBe('NOT_FOUND');
    expect(await b.code('order.submit', { clientOrderId: randomUUID(), order: { ...order, kingdomId: a.user.id } })).toBe('BAD_MESSAGE');
    expect(await b.code('order.submit', { clientOrderId: randomUUID(), order: { ...order, outer: -5 } })).toBe('BAD_MESSAGE');
    expect(view(b).orders).toEqual([]);
    // chave que valeu na rodada anterior nao volta como ordem nova
    expect(await a.code('order.submit', { clientOrderId: 'chave-secreta-alfa', order })).toBe('REPLAY');
    await expect.poll(() => db.auditLog.some((e) => e.kind === 'order.submit' && !e.ok && e.userId === b.user.id && e.code === 'FORBIDDEN'), { timeout: 3000 }).toBe(true);
    await a.ok('order.cancel', { orderId: first.orderId });
    expect(view(a).orders).toEqual([]);
  });

  it('mantém ordens confirmadas de quem cai e devolve tudo na reconexão', async () => {
    const { orderId } = await a.order({ type: 'tax', rate: 15 });
    await a.ok('turn.confirm', { confirmed: true });
    await a.close();
    await b.wait('game.phase', (p) => !p.online.includes(a.user.id) && p.confirmed.includes(a.user.id));
    a.pushes.length = 0;
    await a.connect();
    expect(a.auth.activeGameId).toBe(gameId);
    await a.ok('game.join', { gameId });
    expect(view(a).orders.map((o) => o.id)).toEqual([orderId]);
    expect(view(a).confirmed).toBe(true);
    expect(a.last('game.report').round).toBe(1);
    expect(a.last('game.map').width).toBeGreaterThan(0);
    expect(a.last('game.phase').online).toHaveLength(2);
  });

  it('conversa: privado e aliança só chegam aos envolvidos', async () => {
    const [c] = await guests('Curioso');
    expect(await c.code('chat.send', { channel: 'global', text: 'oi' })).toBe('FORBIDDEN');
    expect(await c.code('game.join', { gameId })).toBe('NOT_FOUND');
    expect(await a.code('chat.send', { channel: 'alliance', text: 'oi' })).toBe('CONFLICT');
    expect(await a.code('chat.send', { channel: 'private', to: 'ninguem', text: 'oi' })).toBe('NOT_FOUND');
    await a.ok('chat.send', { channel: 'private', to: b.user.id, text: 'trégua?' });
    expect(await b.wait('chat.message', (m) => m.channel === 'private')).toMatchObject({ fromId: a.user.id, toId: b.user.id, text: 'trégua?' });
  });

  it('abandono é definitivo e a partida segue', async () => {
    await b.ok('game.abandon', {});
    expect(await b.code('game.join', { gameId })).toBe('FORBIDDEN');
    expect((await b.ok('game.list', {})).games).toEqual([]);
    await a.wait('chat.message', (m) => m.channel === 'system' && m.text.includes('abandonou'));
    // a ja havia confirmado: sem mais ninguem a esperar, a rodada avanca
    await nextRound(a, 3);
    expect((await a.ok('game.list', {})).games).toMatchObject([{ gameId, status: 'active', round: 3 }]);
  });
});

describe('mesa cheia', () => {
  it('reúne 8 jogadores, com privacidade de batalhas e de conversas', async () => {
    const all = await guests('Uma', 'Dois', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito');
    const { lobby } = await startGame(all);
    expect(all[0].last('lobby.state').lobby.members).toHaveLength(8);
    const late = await server.client().guest('Nove');
    expect(await late.code('lobby.join', { code: lobby.code })).toBe('NOT_FOUND');
    expect(new Set(all.map((c) => c.last('game.map').width)).size).toBe(1);
    await all[2].ok('chat.send', { channel: 'private', to: all[3].user.id, text: 'plano-sigiloso' });
    await all[2].ok('chat.send', { channel: 'global', text: 'ola-mesa' });
    await Promise.all(all.map((c) => c.wait('chat.message', (m) => m.text === 'ola-mesa')));
    all.forEach((c, i) => expect(c.raw.some((r) => r.includes('plano-sigiloso'))).toBe(i === 2 || i === 3));
    expect(JSON.stringify(await all[4].ok('chat.history', {}))).not.toContain('plano-sigiloso');
    expect(JSON.stringify(await all[3].ok('chat.history', {}))).toContain('plano-sigiloso');

    await Promise.all(all.map((c, i) => c.order({ type: 'tax', rate: 20 + i })));
    await Promise.all(all.map((c) => c.ok('turn.confirm', { confirmed: true })));
    await Promise.all(all.map((c) => nextRound(c, 2)));
    const listed = await Promise.all(all.map(async (c) => (await c.ok('battle.list', {})).battles));
    const every = new Set(listed.flat().map((x) => x.id));
    for (const id of every) for (const [i, c] of all.entries()) {
      const visible = listed[i].some((x) => x.id === id);
      expect(await c.code('battle.get', { battleId: id })).toBe(visible ? 'ok' : 'FORBIDDEN');
    }
    expect(await all[0].code('battle.get', { battleId: 'inventada' })).toBe('FORBIDDEN');
    expect((await all[5].ok('report.get', { round: 1 })).round).toBe(1);
    expect(await all[5].code('report.get', { round: 9 })).toBe('NOT_FOUND');
  });
});

describe('relógio', () => {
  it('resolve a rodada quando o tempo acaba, mesmo com quem não confirmou', async () => {
    const [a, b] = await guests('Pontual', 'Atrasado');
    await startGame([a, b], { planningSeconds: 1 });
    const { remainingMs } = a.last('game.phase');
    expect(remainingMs).toBeGreaterThan(0);
    expect(remainingMs).toBeLessThanOrEqual(1000);
    await a.order({ type: 'tax', rate: 12 });
    expect((await a.wait('game.report')).round).toBe(1);
    await nextRound(b, 2);
    await a.ok('game.abandon', {}); await b.ok('game.abandon', {});
  });
  it('não deixa uma confirmação atrasada fechar a rodada seguinte', async () => {
    const [a, b] = await guests('Reenvio', 'Rival');
    await startGame([a, b], {});
    await a.ok('turn.confirm', { confirmed: true, round: 1 });
    await a.ok('turn.confirm', { confirmed: true, round: 1 }); // repetir a mesma nao muda nada
    await b.ok('turn.confirm', { confirmed: true, round: 1 });
    await nextRound(a, 2);
    expect(await a.code('turn.confirm', { confirmed: true, round: 1 })).toBe('WRONG_PHASE');
    expect(a.last('game.state').confirmed).toBe(false);
  });
  it('separa a janela de diplomacia e recusa ordens nela', async () => {
    const [a, b] = await guests('Negociador', 'Chanceler');
    await startGame([a, b], { diplomacySeconds: 60 }, 1);
    for (const c of [a, b]) await c.ok('turn.confirm', { confirmed: true });
    const phase = await a.wait('game.phase', (p) => p.phase === 'diplomacy');
    expect(phase.remainingMs).toBeGreaterThan(50_000);
    expect(phase.confirmed).not.toContain(a.user.id);
    expect(await a.code('order.submit', { clientOrderId: randomUUID(), order: { type: 'tax', rate: 5 } })).toBe('WRONG_PHASE');
    expect(await a.code('order.cancel', { orderId: 'o1' })).toBe('WRONG_PHASE');
    for (const c of [a, b]) await c.ok('turn.confirm', { confirmed: true });
    await nextRound(a, 2);
  });
  it('pausa quando todos saem e volta com tempo inteiro', async () => {
    const [a] = await guests('Solitário');
    const { gameId } = await startGame([a], { planningSeconds: 1 }, 1);
    await a.close();
    await sleep(2500);
    a.pushes.length = 0;
    await a.connect();
    await a.ok('game.join', { gameId });
    const { round, remainingMs } = a.last('game.phase');
    expect(round).toBeLessThanOrEqual(2);
    expect(remainingMs).toBeGreaterThan(500);
    await a.ok('game.abandon', {});
  });
});

it('partida curta com bots termina e entrega o resultado, inclusive a quem volta depois', async () => {
  const [a] = await guests('Vencedora');
  const { gameId } = await startGame([a], { rounds: 3 }, 3);
  for (let round = 1; round <= 3; round++) {
    await nextRound(a, round);
    await a.ok('turn.confirm', { confirmed: true });
    await a.wait('game.report', (r) => r.round === round);
  }
  const outcome = await a.wait('game.over');
  expect(outcome.winnerIds.length).toBeGreaterThan(0);
  expect(outcome.scores).toHaveLength(4);
  expect(a.last('game.phase').phase).toBe('finished');
  expect(await a.code('order.submit', { clientOrderId: randomUUID(), order: { type: 'tax', rate: 5 } })).toBe('WRONG_PHASE');
  expect((await a.ok('game.list', {})).games[0]).toMatchObject({ gameId, status: 'finished' });
  await a.close();
  a.pushes.length = 0;
  await a.connect();
  expect(a.auth.activeGameId).toBeNull();
  await a.ok('game.join', { gameId });
  expect(a.last('game.over')).toEqual(outcome);
  expect(a.last('game.report').round).toBe(3);
});
