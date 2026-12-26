import { Inject, Injectable, type BeforeApplicationShutdown } from '@nestjs/common';
import { Logger } from '../core/logger';
import { DB, type AuditEntry, type PersistenceService } from '../storage/persistence';

const FLUSH_MS = 1000, MAX_BUFFER = 5000;

/** Trilha de ordens aceitas/recusadas e eventos de conta. Gravada em lotes para nao atrasar as respostas. */
@Injectable()
export class AuditService implements BeforeApplicationShutdown {
  private buffer: AuditEntry[] = [];
  private readonly timer = setInterval(() => void this.flush(), FLUSH_MS).unref();
  constructor(@Inject(DB) private readonly db: PersistenceService, @Inject(Logger) private readonly log: Logger) {}

  record(kind: string, ok: boolean, entry: Omit<AuditEntry, 'at' | 'kind' | 'ok'> = {}) { this.buffer.push({ at: Date.now(), kind, ok, ...entry }); }

  async flush(): Promise<void> {
    if (!this.buffer.length) return;
    const batch = this.buffer;
    this.buffer = [];
    try { await this.db.audit(batch); } catch (err) {
      this.log.warn('Auditoria não gravada; nova tentativa em breve', { err, pending: batch.length });
      this.buffer = [...batch, ...this.buffer].slice(-MAX_BUFFER);
    }
  }
  async beforeApplicationShutdown() { clearInterval(this.timer); await this.flush(); }
}
