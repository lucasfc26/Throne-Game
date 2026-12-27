import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ClientMessageType, ClientMessages, ErrorCode, GameConfig, LobbyView, Order, ServerPush, ServerReply, UserInfo } from '@throne/shared';
import { defaultConfig, PROTOCOL_VERSION } from '@throne/shared';
import { WebSocket } from 'ws';
import type { z } from 'zod';
import { startApp } from '../src/app';
import type { Overrides } from '../src/app.module';
import { loadConfig } from '../src/core/config';

/** Um cliente de verdade: HTTP para entrar e WebSocket para o resto, guardando cada quadro recebido. */
export class TestClient {
  ws!: WebSocket;
  user!: UserInfo;
  token = '';
  seq = 0;
  closed: number | null = null;
  readonly raw: string[] = [];
  readonly pushes: { t: string; d: unknown }[] = [];
  private readonly replies = new Map<string, (m: { t: string; d: never }) => void>();
  private watchers: (() => void)[] = [];
  constructor(readonly url: string) {}

  async http(path: string, body: unknown) {
    const res = await fetch(this.url + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: (await res.json()) as { token: string; user: UserInfo; code: string; message: string } };
  }
  async guest(name: string) { const { body } = await this.http('/auth/guest', { name }); this.token = body.token; return this.connect(); }
  async connect() { await this.open(); this.auth = await this.ok('auth', { token: this.token, protocol: PROTOCOL_VERSION }); this.user = this.auth.user; return this; }
  auth!: ServerReply['auth'];
  open() {
    this.ws = new WebSocket(`${this.url.replace('http', 'ws')}/ws`);
    this.seq = 0; this.closed = null;
    this.ws.on('message', (data) => {
      const text = String(data), m = JSON.parse(text) as { t: string; d: never; re?: string };
      this.raw.push(text);
      if (m.re !== undefined) { this.replies.get(m.re)?.(m); this.replies.delete(m.re); } else this.pushes.push(m);
      for (const w of [...this.watchers]) w();
    });
    this.ws.on('close', (code) => { this.closed = code; for (const w of [...this.watchers]) w(); });
    return new Promise<void>((done, fail) => { this.ws.once('open', done); this.ws.once('error', fail); });
  }
  close() { this.ws.close(); return this.until(() => this.closed !== null, 'fechar'); }

  send(t: string, d: unknown, seq = ++this.seq, id: string = randomUUID()): Promise<{ t: string; d: never }> {
    return new Promise((done) => { this.replies.set(id, done); this.ws.send(JSON.stringify({ id, seq, t, d })); });
  }
  async ok<T extends ClientMessageType>(t: T, d: z.input<(typeof ClientMessages)[T]>): Promise<T extends keyof ServerReply ? ServerReply[T] : object> {
    const m = await this.send(t, d);
    if (m.t !== 'ok') throw new Error(`${this.user?.name} ${t}: ${JSON.stringify(m.d)}`);
    return m.d;
  }
  /** Codigo do erro devolvido, ou 'ok'. */
  async code(t: string, d: unknown = {}, seq?: number): Promise<ErrorCode | 'ok'> { const m = await this.send(t, d, seq); return m.t === 'ok' ? 'ok' : (m.d as { code: ErrorCode }).code; }
  order(order: Order, clientOrderId: string = randomUUID()) { return this.ok('order.submit', { clientOrderId, order }); }

  all<T extends keyof ServerPush>(t: T) { return this.pushes.filter((p) => p.t === t).map((p) => p.d as ServerPush[T]); }
  last<T extends keyof ServerPush>(t: T) { return this.all(t).at(-1)!; }
  /** Espera um push que ja chegou ou vai chegar. */
  async wait<T extends keyof ServerPush>(t: T, match: (d: ServerPush[T]) => boolean = () => true, ms = 15_000): Promise<ServerPush[T]> {
    await this.until(() => this.all(t).some(match), t, ms);
    return this.all(t).findLast(match)!;
  }
  until(done: () => boolean, what: string, ms = 15_000): Promise<void> {
    if (done()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const stop = () => { clearTimeout(timer); this.watchers = this.watchers.filter((w) => w !== check); };
      const check = () => { if (done()) { stop(); resolve(); } };
      const timer = setTimeout(() => { stop(); reject(new Error(`${this.user?.name}: tempo esgotado esperando ${what}`)); }, ms);
      this.watchers.push(check);
    });
  }
}

export interface Server { app: NestExpressApplication; url: string; client(): TestClient; stop(): Promise<void> }
export async function startServer(env: Record<string, string> = {}, over: Overrides = {}): Promise<Server> {
  const config = loadConfig({
    PORT: '0', HOST: '127.0.0.1', LOG_LEVEL: 'silent', THRONE_STORAGE: 'memory', THRONE_REDIS: 'off', BCRYPT_ROUNDS: '4', RATE_AUTH_PER_MIN: '1000',
    THRONE_BATTLE_GRACE_MS: '0', THRONE_BOT_REPLY_MS: '20', THRONE_RESTORE_MIN_MS: '800', THRONE_SPECTATE_MS: '50', ...env,
  });
  const app = await startApp(config, over), url = await app.getUrl(), clients: TestClient[] = [];
  return {
    app, url, client: () => { const c = new TestClient(url); clients.push(c); return c; },
    stop: async () => { for (const c of clients) c.ws?.terminate(); await app.close(); },
  };
}

export const config = (over: Partial<GameConfig> = {}) => defaultConfig({ mapSize: 'small', planningSeconds: 0, seed: 'teste', ...over });
export const sleep = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });

/** Cria a sala com o primeiro cliente, junta os demais e inicia. */
export async function startGame(players: TestClient[], cfg: Partial<GameConfig> = {}, bots = 0): Promise<{ gameId: string; lobby: LobbyView }> {
  const [host, ...rest] = players;
  const { lobby } = await host.ok('lobby.create', { name: 'Mesa de teste', config: config({ maxPlayers: Math.max(2, players.length + bots), ...cfg }) });
  for (const p of rest) { await p.ok('lobby.join', { code: lobby.code }); await p.ok('lobby.ready', { ready: true }); }
  for (let i = 0; i < bots; i++) await host.ok('lobby.addBot', { difficulty: 'normal' });
  await host.ok('lobby.start', {});
  const started = await Promise.all(players.map((p) => p.wait('game.started')));
  await Promise.all(players.map((p) => p.wait('game.state')));
  return { gameId: started[0].gameId, lobby };
}
