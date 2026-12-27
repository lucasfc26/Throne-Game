import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROTOCOL_VERSION, type LobbyListItem } from '@throne/shared';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { startProxy, startStore } from '../../tools/store-like.mjs';
import { config, startGame, startServer, TestClient, type Server } from './client';
import { fakeEngine } from './fake-engine';

const rooms = async (c: TestClient) => (await c.ok('lobby.list', {})).lobbies;
const named = async (c: TestClient, name: string) => (await rooms(c)).find((l) => l.name === name);

describe('lista de salas', () => {
  let server: Server;
  beforeEach(async () => { server = await startServer({ THRONE_LOBBY_OFFLINE_MS: '200' }, { engine: fakeEngine }); });
  afterEach(() => server.stop());
  const guests = (...names: string[]) => Promise.all(names.map((n) => server.client().guest(n)));

  it('mostra anfitrião, vagas, cadeado e situação, com as salas que têm vaga primeiro', async () => {
    const [a, b, c, d, visitor] = await guests('Ana', 'Bruno', 'Clara', 'Davi', 'Visita');
    await a.ok('lobby.create', { name: 'Cheia', config: config({ maxPlayers: 2 }) });
    await a.ok('lobby.addBot', { difficulty: 'easy' });
    await b.ok('lobby.create', { name: 'Vazia', config: config({ maxPlayers: 4 }) });
    const { lobby } = await c.ok('lobby.create', { name: 'Fechada', password: 'abracadabra', config: config({ maxPlayers: 4 }) });
    await d.ok('lobby.join', { code: lobby.code, password: 'abracadabra' });
    expect(await rooms(visitor)).toEqual([
      { id: lobby.id, code: lobby.code, name: 'Fechada', hasPassword: true, players: 2, maxPlayers: 4, preset: 'quick', hostName: 'Clara', status: 'open', round: null, mine: false },
      expect.objectContaining({ name: 'Vazia', hasPassword: false, players: 1, hostName: 'Bruno' }),
      expect.objectContaining({ name: 'Cheia', players: 2, maxPlayers: 2 }),
    ]);
    expect(await named(d, 'Fechada')).toMatchObject({ mine: true });
    expect(visitor.raw.join()).not.toMatch(/abracadabra|\$2[aby]\$/);
    expect(await visitor.code('lobby.join', { code: (await named(visitor, 'Cheia'))!.code })).toBe('LOBBY_FULL');
  });

  it('mantém a sala na lista durante a partida, sem deixar entrar, até todos saírem', async () => {
    const [host, other, visitor] = await guests('Dona', 'Rival', 'Curiosa');
    const { gameId, lobby } = await startGame([host, other]);
    const listed: LobbyListItem = { id: gameId, code: '', name: 'Mesa de teste', hasPassword: false, players: 2, maxPlayers: 2, preset: 'quick', hostName: 'Dona', status: 'in_game', round: 1, mine: false };
    expect(await rooms(visitor)).toEqual([listed]);
    expect(await rooms(other)).toEqual([{ ...listed, mine: true }]);
    expect(await visitor.code('lobby.join', { code: lobby.code })).toBe('NOT_FOUND');
    expect(await visitor.code('lobby.join', { code: gameId })).toBe('NOT_FOUND');
    expect(await visitor.code('game.join', { gameId })).toBe('NOT_FOUND');
    await host.ok('game.leave', {});
    expect(await rooms(visitor)).toHaveLength(1);
    await other.ok('game.leave', {});
    expect(await rooms(visitor)).toEqual([]);
    await other.ok('game.join', { gameId });
    expect(await rooms(host)).toEqual([{ ...listed, mine: true }]);
  });

  it('põe o anfitrião atual na lista depois que quem criou a sala sai', async () => {
    const [a, b, c] = await guests('Ana', 'Bruno', 'Clara');
    const { lobby } = await a.ok('lobby.create', { name: 'Herança', config: config({ maxPlayers: 3 }) });
    for (const p of [b, c]) await p.ok('lobby.join', { code: lobby.code });
    await a.ok('lobby.leave', {});
    expect(await named(a, 'Herança')).toMatchObject({ hostName: 'Bruno', players: 2 });
    await c.ok('lobby.ready', { ready: true });
    await b.ok('lobby.start', {});
    await c.wait('game.started');
    expect(await named(a, 'Herança')).toMatchObject({ hostName: 'Bruno', status: 'in_game' });
  });

  it('a entrada rápida escolhe a sala mais cheia, evita as que não servem e abre uma se preciso', async () => {
    const [a, b, c, d, e, f] = await guests('Ana', 'Bruno', 'Clara', 'Davi', 'Elisa', 'Fabio');
    await a.ok('lobby.create', { name: 'Secreta', password: 'x1', config: config({ maxPlayers: 4 }) });
    await b.ok('lobby.create', { name: 'Lotada', config: config({ maxPlayers: 2 }) });
    await b.ok('lobby.addBot', { difficulty: 'easy' });
    const opened = (await c.ok('lobby.quick', {})).lobby;
    expect(opened).toMatchObject({ name: 'Sala de Clara', hostId: c.user.id, hasPassword: false });
    expect((await d.ok('lobby.quick', {})).lobby.id).toBe(opened.id);
    expect(await d.code('lobby.quick')).toBe('CONFLICT');
    await e.ok('lobby.create', { name: 'Mais vazia', config: config({ maxPlayers: 4 }) });
    expect((await f.ok('lobby.quick', {})).lobby.id).toBe(opened.id);
    await c.ok('lobby.kick', { memberId: f.user.id });
    expect((await f.ok('lobby.quick', {})).lobby.name).toBe('Mais vazia');
  });

  it('dois jogadores com pressa ao mesmo tempo caem na mesma sala', async () => {
    const pair = await guests('Primeira', 'Segundo');
    const [x, y] = await Promise.all(pair.map((p) => p.ok('lobby.quick', {})));
    expect(x.lobby.id).toBe(y.lobby.id);
  });
});

describe('versão do jogo', () => {
  it('recusa cliente antigo e cliente novo demais com mensagens próprias, sem gastar a conexão', async () => {
    const server = await startServer({}, { engine: fakeEngine }), c = server.client();
    c.token = (await c.http('/auth/guest', { name: 'Antiga' })).body.token;
    await c.open();
    expect(await c.send('auth', { token: c.token })).toMatchObject({ t: 'error', d: { code: 'VERSION', message: expect.stringMatching(/Atualize o jogo/) } });
    expect(await c.send('auth', { token: c.token, protocol: PROTOCOL_VERSION + 1 })).toMatchObject({ t: 'error', d: { code: 'VERSION', message: expect.stringMatching(/servidor ainda/) } });
    expect(await c.code('auth', { token: c.token, protocol: PROTOCOL_VERSION })).toBe('ok');
    expect(await (await fetch(`${server.url}/health`)).json()).toMatchObject({ protocol: PROTOCOL_VERSION });
    await server.stop();
  });
  it('o cliente Godot usa o mesmo número', () => {
    const net = readFileSync(resolve(__dirname, '../../client/autoload/net.gd'), 'utf8');
    expect(Number(/^const PROTOCOL := (\d+)/m.exec(net)?.[1])).toBe(PROTOCOL_VERSION);
  });
});

describe('como em produção: endereço com caminho e conta da loja', () => {
  const ids = ['3f0d5a52-0000-4000-8000-000000000001', '3f0d5a52-0000-4000-8000-000000000002'], tokens = ['token-de-lancamento-da-lia', 'token-de-lancamento-do-rui'];
  it('só entra quem vem da loja, e a partida inteira passa pelo proxy', async () => {
    const store = await startStore({
      [tokens[0]]: { userId: ids[0], username: 'lia', displayName: 'Lia' }, [tokens[1]]: { userId: ids[1], username: 'rui_77', displayName: '★' },
    });
    // o servico de contas le a loja direto do ambiente; este arquivo roda em processo proprio
    Object.assign(process.env, store.env);
    const server = await startServer(store.env, { engine: fakeEngine }), proxy = await startProxy(() => Number(new URL(server.url).port));
    const enter = async (token: string) => { const c = new TestClient(proxy.url), { status, body } = await c.http('/auth/masel', { token }); if (status !== 200) return { c, status, body }; c.token = body.token; await c.connect(); return { c, status, body }; };
    try {
      expect(await (await fetch(`${proxy.url}/health`)).json()).toMatchObject({ status: 'ok' });
      const plain = new TestClient(proxy.url);
      for (const [path, body] of [['/auth/guest', { name: 'Penetra' }], ['/auth/register', { name: 'Penetra', password: 'segredo1' }], ['/auth/login', { name: 'Penetra', password: 'segredo1' }]] as const)
        expect(await plain.http(path, body)).toMatchObject({ status: 403, body: { code: 'FORBIDDEN' } });
      expect(await enter('token-inventado-por-alguem')).toMatchObject({ status: 401, body: { code: 'UNAUTHENTICATED' } });
      const lia = (await enter(tokens[0])).c, rui = (await enter(tokens[1])).c;
      expect([lia.user, rui.user]).toEqual([{ id: ids[0], name: 'Lia', guest: false }, { id: ids[1], name: 'rui_77', guest: false }]);

      await lia.ok('lobby.create', { name: 'Pela loja', password: 'muralha', config: config({ maxPlayers: 2, rounds: 2 }) });
      const { code } = (await named(rui, 'Pela loja'))!;
      expect(await rui.code('lobby.join', { code, password: 'errada' })).toBe('WRONG_PASSWORD');
      await rui.ok('lobby.join', { code, password: 'muralha' });
      await rui.ok('lobby.ready', { ready: true });
      await lia.ok('lobby.start', {});
      await Promise.all([lia, rui].map((p) => p.wait('game.state')));
      for (let round = 1; round <= 2; round++) {
        await Promise.all([lia, rui].map((p) => p.wait('game.phase', (d) => d.phase === 'planning' && d.round === round)));
        await Promise.all([lia, rui].map((p) => p.ok('turn.confirm', { confirmed: true, round })));
      }
      await Promise.all([lia, rui].map((p) => p.wait('game.over')));

      // o token de lancamento vence, mas a sessao do servidor continua valendo
      store.expire(tokens[0]);
      expect((await enter(tokens[0])).status).toBe(401);
      await lia.close();
      await lia.connect();
      expect(await lia.code('ping')).toBe('ok');
    } finally { await proxy.stop(); await server.stop(); await store.stop(); }
  });
});
