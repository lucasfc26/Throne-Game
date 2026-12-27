import { randomUUID } from 'node:crypto';
import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { CATALOG, ClientMessages, EnvelopeSchema, PROTOCOL_VERSION, type ClientPayload } from '@throne/shared';
import { WebSocketServer, type RawData, type WebSocket } from 'ws';
import { AuthService } from '../auth/auth.service';
import { CONFIG, type AppConfig } from '../core/config';
import { AppError, internalError } from '../core/errors';
import { Logger } from '../core/logger';
import { GameService } from '../game/game.service';
import { LobbyService } from '../lobby/lobby.service';
import { AuditService } from '../ops/audit.service';
import { Metrics } from '../ops/metrics';
import { Connection } from './connection';
import { Hub } from './hub';
import { parsePayload, Router } from './router';

const AUTH_TIMEOUT_MS = 10_000, MAX_QUEUED = 100;

/** WebSocket em /ws, na mesma porta do HTTP. Aplica envelope, anti-replay, limite de uso e batimento antes de qualquer regra. */
@Injectable()
export class Gateway implements OnModuleDestroy {
  private wss?: WebSocketServer;
  private heartbeat?: NodeJS.Timeout;
  private readonly connections = new Set<Connection>();

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig, @Inject(HttpAdapterHost) private readonly http: HttpAdapterHost, @Inject(Hub) private readonly hub: Hub,
    @Inject(Router) private readonly router: Router, @Inject(AuthService) private readonly auth: AuthService, @Inject(LobbyService) private readonly lobbies: LobbyService,
    @Inject(GameService) private readonly games: GameService, @Inject(Metrics) private readonly metrics: Metrics, @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Logger) private readonly log: Logger,
  ) {}

  /** Chamado depois de restaurar as partidas, para que ninguem entre antes da hora. */
  start() {
    this.router.assertComplete();
    this.wss = new WebSocketServer({ noServer: true, maxPayload: this.config.WS_MAX_PAYLOAD, perMessageDeflate: false });
    (this.http.httpAdapter.getHttpServer() as Server).on('upgrade', (req, socket, head) => this.upgrade(req, socket, head));
    this.heartbeat = setInterval(() => this.beat(), this.config.WS_HEARTBEAT_MS).unref();
  }
  onModuleDestroy() {
    clearInterval(this.heartbeat);
    for (const conn of this.connections) conn.close(1001, 'server shutdown');
    // quem nao responder ao fechamento nao pode segurar o desligamento
    setTimeout(() => { for (const conn of this.connections) conn.terminate(); }, 1000).unref();
    this.wss?.close();
    this.wss = undefined;
  }

  private upgrade(req: IncomingMessage, socket: Duplex, head: Buffer) {
    socket.on('error', () => socket.destroy());
    const wss = this.wss;
    if (!wss || (req.url ?? '').split('?')[0] !== '/ws') { socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n'); return; }
    wss.handleUpgrade(req, socket, head, (ws) => this.accept(ws, this.clientIp(req)));
  }
  private clientIp(req: IncomingMessage): string {
    const hops = this.config.TRUST_PROXY, chain = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    return (hops > 0 && chain[Math.max(0, chain.length - hops)]) || req.socket.remoteAddress || '?';
  }

  private accept(ws: WebSocket, ip: string) {
    const conn = new Connection(randomUUID(), ip, ws, this.config.RATE_WS_PER_SEC, this.config.RATE_WS_BURST);
    this.connections.add(conn);
    this.metrics.connections.set(this.connections.size);
    const authTimer = setTimeout(() => { if (!conn.user) conn.close(4000, 'auth timeout'); }, AUTH_TIMEOUT_MS).unref();
    ws.on('pong', () => { conn.alive = true; });
    ws.on('error', (err) => this.log.debug('Erro no socket', { conn: conn.id, reason: err.message }));
    ws.on('close', () => {
      clearTimeout(authTimer);
      this.connections.delete(conn);
      this.metrics.connections.set(this.connections.size);
      this.hub.drop(conn);
    });
    ws.on('message', (raw, binary) => this.receive(conn, raw, binary));
  }

  private receive(conn: Connection, raw: RawData, binary: boolean) {
    conn.alive = true;
    const rate = conn.take();
    if (rate === 'abuse') return conn.close(1008, 'rate limit');
    // Buffer unico por padrao no ws (binaryType 'nodebuffer')
    const text = binary ? '' : (raw as Buffer).toString('utf8');
    let message: unknown;
    try { message = JSON.parse(text); } catch { message = null; }
    const id = message !== null && typeof message === 'object' && 'id' in message && typeof message.id === 'string' ? message.id.slice(0, 64) : undefined;
    const envelope = EnvelopeSchema.safeParse(message);
    if (rate === 'limited') return conn.fail(id, new AppError('RATE_LIMIT', 'Muitas mensagens em pouco tempo. Aguarde um instante.'));
    // o Postgres nao aceita NUL em texto
    if (!envelope.success || text.includes('\\u0000')) return conn.fail(id, new AppError('BAD_MESSAGE', 'Mensagem malformada.'));
    const { seq, t, d } = envelope.data;
    if (seq <= conn.lastSeq) {
      this.audit.record('replay', false, { userId: conn.user?.id, code: 'REPLAY', ip: conn.ip });
      return conn.fail(envelope.data.id, new AppError('REPLAY', 'Mensagem repetida ou fora de ordem.'));
    }
    conn.lastSeq = seq;
    if (conn.queue.size >= MAX_QUEUED) return conn.fail(envelope.data.id, new AppError('RATE_LIMIT', 'Muitos pedidos pendentes.'));
    void conn.queue.run(() => this.handle(conn, envelope.data.id, t, d));
  }

  private async handle(conn: Connection, id: string, type: string, data: unknown) {
    if (!conn.open) return;
    let result = 'ok';
    try {
      if (type === 'auth') await this.authenticate(conn, id, parsePayload('auth', data));
      else if (!conn.user) throw new AppError('UNAUTHENTICATED', 'Entre na sua conta primeiro.');
      else if (type === 'ping') { parsePayload('ping', data); conn.ok(id, { now: Date.now() }); }
      else conn.ok(id, await this.router.dispatch({ conn, user: conn.user }, type, data));
    } catch (err) {
      if (!(err instanceof AppError)) this.log.error('Falha ao tratar pedido', { type, userId: conn.user?.id, err });
      const known = err instanceof AppError ? err : internalError();
      result = known.code;
      conn.fail(id, known);
    }
    // so tipos conhecidos viram rotulo, para um cliente nao inflar as metricas
    this.metrics.messages.inc({ type: Object.hasOwn(ClientMessages, type) ? type : 'invalid', result });
  }

  private async authenticate(conn: Connection, id: string, { token, protocol }: ClientPayload<'auth'>) {
    if (conn.user) throw new AppError('CONFLICT', 'Esta conexão já está autenticada.');
    if (protocol < PROTOCOL_VERSION) throw new AppError('VERSION', 'Há uma versão nova do THRONE. Atualize o jogo pela MaselCorp Games.');
    if (protocol > PROTOCOL_VERSION) throw new AppError('VERSION', 'O servidor ainda está sendo atualizado para esta versão do jogo. Tente de novo em alguns minutos.');
    const user = await this.auth.verify(token).catch((err: unknown) => {
      if (err instanceof AppError) this.audit.record('auth.token', false, { code: err.code, ip: conn.ip });
      throw err;
    });
    if (!conn.open) return;
    const replaced = this.hub.register(user, conn);
    this.audit.record(replaced ? 'auth.replaced' : 'auth.connect', true, { userId: user.id, ip: conn.ip });
    conn.ok(id, { user, catalog: CATALOG, activeGameId: this.games.currentGameId(user.id), lobby: this.lobbies.viewFor(user.id) });
    // depois da resposta: avisa sala e partida que o jogador voltou
    this.lobbies.userOnline(user.id);
    await this.games.userOnline(user.id);
  }

  private beat() {
    for (const conn of this.connections) {
      if (!conn.alive) { conn.terminate(); continue; }
      conn.alive = false;
      conn.ping();
    }
  }
}
