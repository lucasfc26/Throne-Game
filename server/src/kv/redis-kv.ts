import Redis from 'ioredis';
import type { Logger } from '../core/logger';
import { MemoryKv, type KvStore } from './kv';

const PREFIX = 'throne:';
/** INCR + PEXPIRE atomicos: o contador nunca fica sem validade. */
const HIT = "local n = redis.call('INCR', KEYS[1]) if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end return n";

/** Redis com queda suave: se ele falhar, a operacao segue em memoria e o jogo continua. */
export class RedisKv implements KvStore {
  private readonly redis: Redis;
  private readonly fallback = new MemoryKv();
  private degraded = false;

  constructor(url: string, private readonly log: Logger) {
    this.redis = new Redis(url, {
      keyPrefix: PREFIX, lazyConnect: true, maxRetriesPerRequest: 1, enableOfflineQueue: false, commandTimeout: 1500, connectTimeout: 3000,
      retryStrategy: (n) => Math.min(500 * n, 10_000),
    });
    this.redis.on('error', (err: Error) => this.degrade(err));
    this.redis.on('ready', () => { if (this.degraded) this.log.info('Redis de volta'); this.degraded = false; });
  }
  async connect() { await this.redis.connect().catch((err: Error) => this.degrade(err)); }

  get(key: string) { return this.attempt((r) => r.get(key), (m) => m.get(key)); }
  set(key: string, value: string, ttlMs?: number) {
    return this.attempt(async (r) => { await (ttlMs ? r.set(key, value, 'PX', Math.ceil(ttlMs)) : r.set(key, value)); }, (m) => m.set(key, value, ttlMs));
  }
  del(key: string) { return this.attempt(async (r) => { await r.del(key); }, (m) => m.del(key)); }
  add(set: string, member: string) { return this.attempt(async (r) => { await r.sadd(set, member); }, (m) => m.add(set, member)); }
  remove(set: string, member: string) { return this.attempt(async (r) => { await r.srem(set, member); }, (m) => m.remove(set, member)); }
  members(set: string) { return this.attempt((r) => r.smembers(set), (m) => m.members(set)); }
  hit(key: string, windowMs: number) { return this.attempt(async (r) => Number(await r.eval(HIT, 1, key, windowMs)), (m) => m.hit(key, windowMs)); }
  async health(): Promise<'up' | 'down' | 'off'> { return this.redis.ping().then(() => 'up' as const, () => 'down' as const); }
  async close() { await this.fallback.close(); await this.redis.quit().catch(() => this.redis.disconnect()); }

  private async attempt<T>(primary: (r: Redis) => Promise<T>, backup: (m: MemoryKv) => Promise<T>): Promise<T> {
    if (this.redis.status !== 'ready') return backup(this.fallback);
    try { return await primary(this.redis); } catch (err) { this.degrade(err as Error); return backup(this.fallback); }
  }
  private degrade(err: Error) {
    if (!this.degraded) this.log.warn('Redis indisponível; usando memória até ele voltar', { reason: err.message });
    this.degraded = true;
  }
}
