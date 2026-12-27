import { Controller, Get, Header, Inject } from '@nestjs/common';
import { PROTOCOL_VERSION } from '@throne/shared';
import { KV, type KvStore } from '../kv/kv';
import { DB, type PersistenceService } from '../storage/persistence';
import { Metrics } from './metrics';

const { version } = require('../../package.json') as { version: string };

@Controller()
export class OpsController {
  constructor(@Inject(DB) private readonly db: PersistenceService, @Inject(KV) private readonly kv: KvStore, @Inject(Metrics) private readonly metrics: Metrics) {}

  /** degraded = Redis fora (o jogo segue em memoria); error = banco fora. */
  @Get('health')
  async health() {
    const [db, redis] = await Promise.all([this.db.health(), this.kv.health()]);
    return { status: db === 'down' ? 'error' : redis === 'down' ? 'degraded' : 'ok', version, protocol: PROTOCOL_VERSION, storage: this.db.kind, db, redis, uptime: Math.round(process.uptime()) };
  }
  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4; charset=utf-8')
  text() { return this.metrics.registry.metrics(); }
}
