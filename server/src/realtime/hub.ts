import { Inject, Injectable } from '@nestjs/common';
import type { ServerPush, UserInfo } from '@throne/shared';
import { KV, type KvStore } from '../kv/kv';
import { Metrics } from '../ops/metrics';
import type { Connection } from './connection';

const PRESENCE = 'presence';

/** Presenca e entrega: um socket ativo por usuario. */
@Injectable()
export class Hub {
  private readonly byUser = new Map<string, Connection>();
  private readonly offlineListeners: ((userId: string) => void)[] = [];
  constructor(@Inject(KV) private readonly kv: KvStore, @Inject(Metrics) private readonly metrics: Metrics) {}

  isOnline(userId: string | null): boolean { return userId !== null && this.byUser.has(userId); }
  onOffline(listener: (userId: string) => void) { this.offlineListeners.push(listener); }
  send<T extends keyof ServerPush>(userId: string | null, t: T, d: ServerPush[T]) { if (userId) this.byUser.get(userId)?.push(t, d); }

  /** Assume a sessao do usuario; devolve a conexao anterior, ja avisada e encerrada. */
  register(user: UserInfo, conn: Connection): boolean {
    const old = this.byUser.get(user.id);
    if (old) {
      old.user = null;
      old.push('session.replaced', { reason: 'Sua conta conectou em outro lugar.' });
      old.close(4001, 'session replaced');
    }
    conn.user = user;
    this.byUser.set(user.id, conn);
    this.metrics.playersOnline.set(this.byUser.size);
    void this.kv.add(PRESENCE, user.id);
    return old !== undefined;
  }
  drop(conn: Connection) {
    const user = conn.user;
    if (!user || this.byUser.get(user.id) !== conn) return;
    conn.user = null;
    this.byUser.delete(user.id);
    this.metrics.playersOnline.set(this.byUser.size);
    void this.kv.remove(PRESENCE, user.id);
    for (const listener of this.offlineListeners) listener(user.id);
  }
  /** Apos reiniciar, ninguem esta conectado a este processo. */
  async resetPresence() { await this.kv.del(PRESENCE); }
}
