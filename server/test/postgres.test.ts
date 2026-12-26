import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { connect } from 'node:net';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startGame, startServer, TestClient, type Server } from './client';

/** Exige docker-compose.dev.yml no ar; sem ele a suite e pulada (ou falha, com THRONE_TEST_REQUIRE_DB=1, como no CI). */
const DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://throne:throne@127.0.0.1:55433/throne_test';
const REDIS_URL = process.env.TEST_REDIS_URL ?? 'redis://127.0.0.1:56380/5';
const root = resolve(__dirname, '..');
const reachable = (url: string) => new Promise<boolean>((done) => {
  const { hostname, port } = new URL(url), socket = connect({ host: hostname, port: Number(port), timeout: 1000 });
  const end = (ok: boolean) => { socket.destroy(); done(ok); };
  socket.once('connect', () => end(true)).once('error', () => end(false)).once('timeout', () => end(false));
});
const ready = (await reachable(DATABASE_URL)) && (await reachable(REDIS_URL));
if (!ready && process.env.THRONE_TEST_REQUIRE_DB) throw new Error('Postgres ou Redis de teste inacessível');

const env = { THRONE_STORAGE: 'postgres', THRONE_REDIS: 'on', DATABASE_URL, REDIS_URL };

describe.skipIf(!ready)('postgres e redis', () => {
  let db: PrismaClient, child: ChildProcess | undefined, server: Server | undefined;
  let a: TestClient, b: TestClient, gameId: string;

  /** Servidor em processo separado, para poder ser morto sem aviso. */
  async function spawnServer(): Promise<string> {
    child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
      cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...env, PORT: '0', HOST: '127.0.0.1', LOG_LEVEL: 'info', JWT_SECRET: 'segredo-fixo-de-teste-para-os-tokens-valerem', BCRYPT_ROUNDS: '4', THRONE_BATTLE_GRACE_MS: '0', RATE_AUTH_PER_MIN: '1000' },
    });
    let output = '';
    return new Promise((done, fail) => {
      const read = (chunk: Buffer) => { output += String(chunk); const url = /"msg":"THRONE no ar".*?"url":"([^"]+)"/.exec(output)?.[1]; if (url) done(url); };
      child!.stdout!.on('data', read); child!.stderr!.on('data', read);
      child!.once('exit', () => fail(new Error(`servidor encerrou: ${output}`)));
    });
  }
  const crash = () => new Promise<void>((done) => { child!.once('exit', () => done()); child!.kill('SIGKILL'); });
  const reconnect = async (url: string, old: TestClient) => { const c = new TestClient(url); c.token = old.token; await c.connect(); return c; };

  beforeAll(async () => {
    execFileSync(process.execPath, [require.resolve('prisma/build/index.js'), 'migrate', 'deploy'], { cwd: root, env: { ...process.env, DATABASE_URL }, stdio: 'pipe' });
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString: DATABASE_URL }) });
    await db.$executeRawUnsafe('TRUNCATE users, games, audit_logs CASCADE');
  });
  afterAll(async () => { child?.kill('SIGKILL'); await server?.stop(); await db?.$disconnect(); });

  it('uma queda no meio da rodada não perde ordens, confirmações, conversas nem o relógio', async () => {
    let url = await spawnServer();
    [a, b] = [new TestClient(url), new TestClient(url)];
    a.token = (await a.http('/auth/register', { name: 'Persistente', password: 'segredo1' })).body.token;
    await a.connect();
    await b.guest('Teimoso');
    ({ gameId } = await startGame([a, b], { planningSeconds: 120, rounds: 8 }));
    const home = (c: TestClient) => c.last('game.state').me.capitalId;
    const kept = await a.order({ type: 'tax', rate: 17 }, 'chave-a');
    const gone = await a.order({ type: 'defense', territoryId: home(a), outer: 25, walls: 25, keep: 25, reserve: 25, strategy: 'hold' });
    await a.ok('order.cancel', { orderId: gone.orderId });
    const other = await b.order({ type: 'tax', rate: 23 }, 'chave-b');
    await a.ok('chat.send', { channel: 'private', to: b.user.id, text: 'resista à queda' });
    await a.ok('turn.confirm', { confirmed: true });
    const before = { a: a.last('game.state'), map: a.last('game.map') };
    await crash();

    url = await spawnServer();
    [a, b] = await Promise.all([reconnect(url, a), reconnect(url, b)]);
    expect(a.auth.activeGameId).toBe(gameId);
    for (const c of [a, b]) await c.ok('game.join', { gameId });
    expect(a.last('game.state').orders).toEqual(before.a.orders);
    expect(a.last('game.state').orders.map((o) => o.id)).toEqual([kept.orderId]);
    expect(a.last('game.state').confirmed).toBe(true);
    expect(a.last('game.state').territories).toEqual(before.a.territories);
    expect(a.last('game.map')).toEqual(before.map);
    expect(b.last('game.state').orders.map((o) => o.id)).toEqual([other.orderId]);
    const { remainingMs } = b.last('game.phase');
    expect(remainingMs).toBeGreaterThan(60_000);
    expect(remainingMs).toBeLessThan(120_000);
    expect((await b.ok('chat.history', {})).messages.map((m) => m.text)).toContain('resista à queda');
    // reenvio depois da queda: mesma ordem, nao outra
    expect(await b.ok('order.submit', { clientOrderId: 'chave-b', order: { type: 'tax', rate: 23 } })).toEqual(other);

    await b.ok('turn.confirm', { confirmed: true });
    await a.wait('game.phase', (p) => p.round === 2 && p.phase === 'planning');
    const report = a.last('game.report');
    await crash();
    url = await spawnServer();
    [a, b] = await Promise.all([reconnect(url, a), reconnect(url, b)]);
    for (const c of [a, b]) await c.ok('game.join', { gameId });
    expect(a.last('game.state').round).toBe(2);
    expect(a.last('game.report')).toEqual(report);
    expect(await a.ok('report.get', { round: 1 })).toEqual(report);
    expect(await a.code('order.submit', { clientOrderId: 'chave-a', order: { type: 'tax', rate: 17 } })).toBe('REPLAY');
    await crash();
    child = undefined;
  });

  it('joga até o fim, grava linhas consultáveis e guarda só os 5 últimos retratos', async () => {
    server = await startServer({ ...env, JWT_SECRET: 'segredo-fixo-de-teste-para-os-tokens-valerem' });
    [a, b] = await Promise.all([reconnect(server.url, a), reconnect(server.url, b)]);
    expect(await (await fetch(`${server.url}/health`)).json()).toMatchObject({ status: 'ok', db: 'up', redis: 'up', storage: 'postgres' });
    for (const c of [a, b]) await c.ok('game.join', { gameId });
    for (let round = 2; round <= 8; round++) {
      await a.wait('game.phase', (p) => p.round === round && p.phase === 'planning');
      await a.order({ type: 'tax', rate: 10 + round });
      await Promise.all([a, b].map((c) => c.ok('turn.confirm', { confirmed: true })));
      await a.wait('game.report', (r) => r.round === round);
    }
    const outcome = await a.wait('game.over');
    const where = { gameId };
    expect((await db.gameSnapshot.findMany({ where, orderBy: { round: 'asc' } })).length).toBe(5);
    expect(await db.game.findUnique({ where: { id: gameId } })).toMatchObject({ status: 'finished', round: 8 });
    expect(await db.roundReport.count({ where })).toBe(8);
    expect(await db.playerReport.count({ where })).toBe(16);
    expect(await db.kingdomSnapshot.count({ where })).toBe(18);
    expect(await db.territoryOwnership.count({ where })).toBeGreaterThanOrEqual(2);
    expect(await db.orderLog.count({ where: { gameId, kind: 'submit' } })).toBe(10);

    // desligamento gracioso e volta: a partida encerrada continua consultavel
    for (const c of [a, b]) await c.close();
    await server.stop();
    expect(await db.auditLog.count({ where: { kind: 'order.submit', gameId, ok: true } })).toBeGreaterThanOrEqual(7);
    server = await startServer({ ...env, JWT_SECRET: 'segredo-fixo-de-teste-para-os-tokens-valerem' });
    a = await reconnect(server.url, a);
    expect(a.auth.activeGameId).toBeNull();
    expect((await a.ok('game.list', {})).games).toMatchObject([{ gameId, status: 'finished' }]);
    await a.ok('game.join', { gameId });
    expect(a.last('game.over')).toEqual(outcome);
  });

  it('restaura a sala guardada no Redis, com senha', async () => {
    const [host, friend] = [server!.client(), server!.client()];
    await host.guest('Paciente'); await friend.guest('Amigo');
    const { lobby } = await host.ok('lobby.create', { name: 'Sala durável', password: 'chave', config: a.last('game.state').config });
    await host.ok('preset.save', { name: 'Favorita', config: a.last('game.state').config });
    await server!.stop();
    server = await startServer({ ...env, JWT_SECRET: 'segredo-fixo-de-teste-para-os-tokens-valerem' });
    const back = await reconnect(server.url, host), other = await reconnect(server.url, friend);
    expect(back.auth.lobby).toMatchObject({ code: lobby.code, hostId: host.user.id });
    expect(await other.code('lobby.join', { code: lobby.code, password: 'errada' })).toBe('WRONG_PASSWORD');
    expect(await other.code('lobby.join', { code: lobby.code, password: 'chave' })).toBe('ok');
    expect((await back.ok('preset.list', {})).presets).toHaveLength(1);
  });
});
