import { PROTOCOL_VERSION } from '@throne/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfig } from '../src/core/config';
import { MemoryPersistence } from '../src/storage/memory.persistence';
import { config, startServer, TestClient, type Server } from './client';
import { fakeEngine } from './fake-engine';

let server: Server;
const db = new MemoryPersistence();
beforeAll(async () => { server = await startServer({ THRONE_LOBBY_OFFLINE_MS: '200' }, { engine: fakeEngine, db }); });
afterAll(() => server.stop());

describe('contas', () => {
  it('registra, entra e recusa senha errada, nome repetido e dados inválidos', async () => {
    const c = server.client();
    const created = await c.http('/auth/register', { name: 'Leonor', password: 'segredo1' });
    expect(created.status).toBe(201);
    expect(created.body.user).toEqual({ id: expect.any(String), name: 'Leonor', guest: false });
    expect(await c.http('/auth/register', { name: 'LEONOR', password: 'segredo2' })).toMatchObject({ status: 409, body: { code: 'CONFLICT' } });
    expect(await c.http('/auth/login', { name: 'leonor', password: 'errada!' })).toMatchObject({ status: 403, body: { code: 'WRONG_PASSWORD' } });
    expect(await c.http('/auth/login', { name: 'Ninguém', password: 'errada!' })).toMatchObject({ status: 403, body: { code: 'WRONG_PASSWORD' } });
    expect(await c.http('/auth/login', { name: 'leonor', password: 'segredo1' })).toMatchObject({ status: 200, body: { user: { name: 'Leonor' } } });
    expect(await c.http('/auth/guest', { name: 'Leonor' })).toMatchObject({ status: 409 });
    expect(await c.http('/auth/register', { name: 'x', password: 'segredo1' })).toMatchObject({ status: 400, body: { code: 'BAD_MESSAGE' } });
    expect(await c.http('/auth/nada', {})).toMatchObject({ status: 404, body: { code: 'NOT_FOUND' } });
  });
  it('não inicia em produção com segredo padrão', () => {
    expect(() => loadConfig({ NODE_ENV: 'production' })).toThrow(/JWT_SECRET/);
    expect(loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(40) }).production).toBe(true);
  });
  it('limita tentativas de autenticação', async () => {
    const strict = await startServer({ RATE_AUTH_PER_MIN: '3' }, { engine: fakeEngine });
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await new TestClient(strict.url).http('/auth/guest', { name: `Visita ${i}` })).status);
    await strict.stop();
    expect(codes).toEqual([201, 201, 201, 429, 429]);
  });
});

describe('protocolo', () => {
  it('exige autenticação, rejeita token falso, seq repetido e mensagens malformadas', async () => {
    const c = server.client();
    await c.open();
    expect(await c.code('lobby.list')).toBe('UNAUTHENTICATED');
    expect(await c.code('auth', { token: 'falso', protocol: PROTOCOL_VERSION })).toBe('UNAUTHENTICATED');
    const p = await server.client().guest('Protocolo');
    expect(await p.code('ping', {}, 100)).toBe('ok');
    expect(await p.code('ping', {}, 100)).toBe('REPLAY');
    expect(await p.code('ping', {}, 7)).toBe('REPLAY');
    p.seq = 100;
    expect(await p.code('nao.existe')).toBe('BAD_MESSAGE');
    expect(await p.code('constructor')).toBe('BAD_MESSAGE');
    expect(await p.code('lobby.ready', { ready: true, extra: 1 })).toBe('BAD_MESSAGE');
    expect(await p.code('lobby.join', { code: 'a\u0000b' })).toBe('BAD_MESSAGE');
    p.ws.send('isto não é json');
    p.ws.send(JSON.stringify({ id: 'x', seq: 'um', t: 'ping' }));
    await p.until(() => p.raw.filter((r) => r.includes('BAD_MESSAGE')).length >= 6, 'dois erros sem derrubar a conexão');
    expect(await p.code('ping')).toBe('ok');
  });
  it('mantém um socket por usuário e corta excesso de mensagens e de tamanho', async () => {
    const first = await server.client().guest('Duplicado'), second = server.client();
    second.token = first.token;
    await second.connect();
    await first.wait('session.replaced');
    await first.until(() => first.closed !== null, 'queda do antigo');
    expect(await second.code('ping')).toBe('ok');
    const codes = await Promise.all(Array.from({ length: 140 }, () => second.code('ping')));
    expect(codes).toContain('RATE_LIMIT');
    second.ws.send(JSON.stringify({ id: 'g', seq: 9999, t: 'ping', d: { x: 'a'.repeat(40_000) } }));
    await second.until(() => second.closed !== null, 'queda por tamanho');
    expect(second.closed).toBe(1009);
  });
});

describe('salas', () => {
  it('protege com senha sem jamais enviá-la', async () => {
    const [a, b] = await Promise.all([server.client().guest('Dona'), server.client().guest('Convidado')]);
    const { lobby } = await a.ok('lobby.create', { name: 'Sala secreta', password: 'abracadabra', config: config() });
    expect(lobby.code).toMatch(/^[A-Z]{6}$/);
    expect(await b.code('lobby.join', { code: lobby.code })).toBe('WRONG_PASSWORD');
    expect(await b.code('lobby.join', { code: lobby.code, password: 'outra' })).toBe('WRONG_PASSWORD');
    expect(await b.code('lobby.join', { code: 'ZZZZZZ' })).toBe('NOT_FOUND');
    expect(await b.code('lobby.join', { code: lobby.code.toLowerCase(), password: 'abracadabra' })).toBe('ok');
    expect((await b.ok('lobby.list', {})).lobbies.find((l) => l.id === lobby.id)).toMatchObject({ hasPassword: true, players: 2, hostName: 'Dona' });
    for (const c of [a, b]) for (const frame of c.raw) { expect(frame).not.toContain('abracadabra'); expect(frame).not.toMatch(/passwordHash|\$2[aby]\$/); }
  });
  it('controla cores, papéis, prontos, bots, expulsão e troca de anfitrião', async () => {
    const [a, b, c] = await Promise.all(['Ana', 'Bruno', 'Clara'].map((n) => server.client().guest(n)));
    const { lobby } = await a.ok('lobby.create', { name: 'Papéis', config: config({ maxPlayers: 4 }) });
    await b.ok('lobby.join', { code: lobby.code });
    const joined = (await c.ok('lobby.join', { code: lobby.code })).lobby;
    expect(new Set(joined.members.map((m) => m.color)).size).toBe(3);
    const mine = joined.members.find((m) => m.id === b.user.id)!;
    expect(await a.code('lobby.identity', { kingdomName: 'Avis', color: mine.color, emblem: 'lion' })).toBe('CONFLICT');
    expect(await a.code('lobby.identity', { kingdomName: 'Avis', color: 'silver', emblem: 'lion' })).toBe('ok');
    expect(await b.code('lobby.addBot', { difficulty: 'easy' })).toBe('FORBIDDEN');
    expect(await b.code('lobby.kick', { memberId: a.user.id })).toBe('FORBIDDEN');
    expect(await b.code('lobby.start')).toBe('FORBIDDEN');
    expect(await a.code('lobby.addBot', { difficulty: 'easy' })).toBe('ok');
    expect(await a.code('lobby.addBot', { difficulty: 'easy' })).toBe('LOBBY_FULL');
    expect(await a.code('lobby.config', { config: config({ maxPlayers: 2 }) })).toBe('CONFLICT');
    expect(await a.code('lobby.config', { config: config({ biomes: { plains: 0, forest: 0, mountains: 0, swamp: 0, desert: 0, snow: 0 } }) })).toBe('BAD_MESSAGE');
    await b.ok('lobby.ready', { ready: true });
    expect(await a.code('lobby.start')).toBe('NOT_READY');
    await a.ok('lobby.config', { config: config({ maxPlayers: 5 }) });
    expect((await b.wait('lobby.state', (d) => d.lobby.config.maxPlayers === 5)).lobby.members.find((m) => m.id === b.user.id)!.ready).toBe(false);
    await a.ok('lobby.kick', { memberId: c.user.id });
    await c.wait('lobby.closed');
    expect(await c.code('lobby.join', { code: lobby.code })).toBe('FORBIDDEN');
    await a.ok('chat.send', { channel: 'lobby', text: 'bem-vindos' });
    expect((await b.wait('chat.message')).text).toBe('bem-vindos');
    expect((await b.ok('chat.history', {})).messages).toHaveLength(1);
    await a.ok('lobby.leave', {});
    await b.wait('lobby.state', (d) => d.lobby.hostId === b.user.id);
    await b.ok('lobby.leave', {});
    expect((await a.ok('lobby.list', {})).lobbies.some((l) => l.id === lobby.id)).toBe(false);
  });
  it('devolve a sala a quem reconecta e remove quem some', async () => {
    const [a, b] = await Promise.all([server.client().guest('Fiel'), server.client().guest('Sumido')]);
    const { lobby } = await a.ok('lobby.create', { name: 'Vai e vem', config: config() });
    await b.ok('lobby.join', { code: lobby.code });
    await b.close();
    await a.wait('lobby.state', (d) => d.lobby.members.some((m) => m.name === 'Sumido' && !m.online));
    await b.connect();
    expect(b.auth.lobby?.code).toBe(lobby.code);
    await b.close();
    await a.wait('lobby.state', (d) => d.lobby.members.length === 1);
  });
  it('guarda predefinições por usuário', async () => {
    const [a, b] = await Promise.all([server.client().guest('Autora'), server.client().guest('Alheio')]);
    await a.ok('preset.save', { name: 'Minha', config: config({ rounds: 7 }) });
    await a.ok('preset.save', { name: 'Minha', config: config({ rounds: 9 }) });
    const { presets } = await a.ok('preset.list', {});
    expect(presets).toMatchObject([{ name: 'Minha', config: { rounds: 9 } }]);
    expect((await b.ok('preset.list', {})).presets).toEqual([]);
    expect(await b.code('preset.delete', { presetId: presets[0].id })).toBe('NOT_FOUND');
    expect(await a.code('preset.delete', { presetId: presets[0].id })).toBe('ok');
  });
});

describe('operação', () => {
  it('expõe saúde e métricas e audita eventos de conta', async () => {
    expect(await (await fetch(`${server.url}/health`)).json()).toMatchObject({ status: 'ok', db: 'up', redis: 'off', storage: 'memory' });
    const text = await (await fetch(`${server.url}/metrics`)).text();
    expect(text).toMatch(/^throne_games_active \d+/m);
    expect(text).toMatch(/^throne_round_resolution_ms_count \d+/m);
    await expect.poll(() => db.auditLog.some((e) => e.kind === 'auth.login' && !e.ok && e.code === 'WRONG_PASSWORD'), { timeout: 3000 }).toBe(true);
    expect(JSON.stringify(db.auditLog)).not.toMatch(/segredo1|errada!/);
  });
  it('segue em memória quando o Redis não responde', async () => {
    const alone = await startServer({ THRONE_REDIS: 'on', REDIS_URL: 'redis://127.0.0.1:1' }, { engine: fakeEngine });
    expect(await (await fetch(`${alone.url}/health`)).json()).toMatchObject({ status: 'degraded', redis: 'down' });
    const c = await alone.client().guest('Ilhado');
    expect(await c.code('lobby.create', { name: 'Sem Redis', config: config() })).toBe('ok');
    await alone.stop();
  });
});
