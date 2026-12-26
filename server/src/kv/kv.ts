/** Dados volateis: presenca, cache de salas, prazo da fase e limites de uso. */
export const KV = Symbol('KV');
export interface KvStore {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlMs?: number): Promise<void>;
  del(key: string): Promise<void>;
  add(set: string, member: string): Promise<void>;
  remove(set: string, member: string): Promise<void>;
  members(set: string): Promise<string[]>;
  /** Conta uma ocorrencia numa janela fixa e devolve o total atual. */
  hit(key: string, windowMs: number): Promise<number>;
  health(): Promise<'up' | 'down' | 'off'>;
  close(): Promise<void>;
}

export class MemoryKv implements KvStore {
  private readonly values = new Map<string, { value: string; expires: number }>();
  private readonly sets = new Map<string, Set<string>>();
  private readonly sweeper = setInterval(() => this.sweep(), 60_000).unref();

  async get(key: string) {
    const entry = this.values.get(key);
    if (entry && entry.expires > Date.now()) return entry.value;
    this.values.delete(key);
    return null;
  }
  async set(key: string, value: string, ttlMs?: number) { this.values.set(key, { value, expires: ttlMs ? Date.now() + ttlMs : Infinity }); }
  async del(key: string) { this.values.delete(key); }
  async add(set: string, member: string) { const s = this.sets.get(set) ?? new Set(); s.add(member); this.sets.set(set, s); }
  async remove(set: string, member: string) { this.sets.get(set)?.delete(member); }
  async members(set: string) { return [...(this.sets.get(set) ?? [])]; }
  async hit(key: string, windowMs: number) {
    const now = Date.now(), entry = this.values.get(key);
    const live = entry && entry.expires > now ? entry : { value: '0', expires: now + windowMs };
    live.value = String(Number(live.value) + 1);
    this.values.set(key, live);
    return Number(live.value);
  }
  async health(): Promise<'up' | 'down' | 'off'> { return 'off'; }
  async close() { clearInterval(this.sweeper); }
  private sweep() { const now = Date.now(); for (const [k, v] of this.values) if (v.expires <= now) this.values.delete(k); }
}
