import type { ClientMessageType, ServerPush, ServerReply, UserInfo } from '@throne/shared';
import { WebSocket } from 'ws';
import type { AppError } from '../core/errors';
import { SerialQueue } from '../core/serial-queue';

/** Conteudo do 'ok'; pedidos fora de ServerReply devolvem {}. */
export type Reply<T extends ClientMessageType> = T extends keyof ServerReply ? ServerReply[T] : void;
const MAX_BUFFERED = 16 * 1024 * 1024;

export class Connection {
  user: UserInfo | null = null;
  lastSeq = 0;
  alive = true;
  readonly queue = new SerialQueue();
  private tokens: number;
  private refilledAt = Date.now();
  private refused = 0;

  constructor(readonly id: string, readonly ip: string, private readonly ws: WebSocket, private readonly perSecond: number, private readonly burst: number) { this.tokens = burst; }

  get open() { return this.ws.readyState === WebSocket.OPEN; }

  /** Balde de fichas por conexao. 'abuse' quando o cliente insiste muito alem do limite. */
  take(): 'ok' | 'limited' | 'abuse' {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.refilledAt) / 1000) * this.perSecond);
    this.refilledAt = now;
    if (this.tokens >= 1) { this.tokens--; this.refused = 0; return 'ok'; }
    return ++this.refused > this.burst * 5 ? 'abuse' : 'limited';
  }
  push<T extends keyof ServerPush>(t: T, d: ServerPush[T]) { this.write({ t, d }); }
  ok(re: string, d: unknown) { this.write({ t: 'ok', d: d ?? {}, re }); }
  fail(re: string | undefined, err: AppError) { this.write({ t: 'error', d: { code: err.code, message: err.message }, re }); }
  ping() { this.ws.ping(); }
  close(code: number, reason: string) { this.ws.close(code, reason); }
  terminate() { this.ws.terminate(); }

  private write(message: { t: string; d: unknown; re?: string }) {
    if (!this.open) return;
    // cliente que parou de ler: derruba em vez de acumular memoria
    if (this.ws.bufferedAmount > MAX_BUFFERED) return this.ws.terminate();
    this.ws.send(JSON.stringify(message));
  }
}
