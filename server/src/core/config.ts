import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

/** Token de injecao da configuracao. */
export const CONFIG = Symbol('CONFIG');
export const DEV_SECRET = 'throne-dev-secret-nao-use-em-producao';

const bool = (def: 'on' | 'off') => z.enum(['on', 'off', 'true', 'false', '1', '0']).default(def).transform((v) => v === 'on' || v === 'true' || v === '1');
const int = (def: number, min = 0) => z.coerce.number().int().min(min).default(def);

const EnvSchema = z.object({
  NODE_ENV: z.string().default('development'),
  HOST: z.string().default('0.0.0.0'),
  PORT: int(8787),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
  /** Saltos de proxy confiaveis na frente do servidor (nginx = 1). */
  TRUST_PROXY: int(0),
  JWT_SECRET: z.string().default(DEV_SECRET),
  JWT_DAYS: int(30, 1),
  BCRYPT_ROUNDS: int(10, 4),
  THRONE_STORAGE: z.enum(['postgres', 'memory']).default('postgres'),
  DATABASE_URL: z.string().default('postgresql://throne:throne@127.0.0.1:55433/throne'),
  THRONE_REDIS: bool('on'),
  REDIS_URL: z.string().default('redis://127.0.0.1:56380'),
  /** Tentativas de autenticacao HTTP por IP por minuto. */
  RATE_AUTH_PER_MIN: int(30, 1),
  RATE_WS_PER_SEC: int(25, 1),
  RATE_WS_BURST: int(80, 1),
  RATE_CHAT_PER_10S: int(10, 1),
  WS_MAX_PAYLOAD: int(32 * 1024, 1024),
  WS_HEARTBEAT_MS: int(15_000, 50),
  /** Tempo extra de planejamento depois de rodadas com batalhas para assistir. */
  THRONE_BATTLE_GRACE_MS: int(8_000),
  /** Janela minima ao retomar uma partida depois de reiniciar o servidor. */
  THRONE_RESTORE_MIN_MS: int(15_000),
  /** Sem limite de tempo: quanto esperar por quem caiu antes de seguir sem ele. */
  THRONE_OFFLINE_GRACE_MS: int(60_000),
  /** Atraso para os bots responderem a diplomacia. */
  THRONE_BOT_REPLY_MS: int(1_500),
  /** Ritmo das rodadas quando so restam bots e ha espectadores. */
  THRONE_SPECTATE_MS: int(8_000, 10),
  /** Ausente do lobby por este tempo: sai da sala. */
  THRONE_LOBBY_OFFLINE_MS: int(60_000),
  /** Congela o relogio quando nenhum jogador esta conectado. */
  THRONE_PAUSE_EMPTY: bool('on'),
});

export type AppConfig = z.infer<typeof EnvSchema> & { production: boolean };

export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  // variavel vazia (comum em docker compose) equivale a ausente
  const parsed = EnvSchema.safeParse(Object.fromEntries(Object.entries(env).filter(([, v]) => v !== '')));
  if (!parsed.success) throw new Error(`Configuração inválida: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`);
  const production = parsed.data.NODE_ENV === 'production';
  const secret = parsed.data.JWT_SECRET;
  if (production && (secret === DEV_SECRET || secret.length < 32 || /troque|change-?me/i.test(secret)))
    throw new Error('JWT_SECRET ausente, padrão ou curto demais. Em produção defina um segredo aleatório com 32 caracteres ou mais (openssl rand -hex 32).');
  return { ...parsed.data, production };
}

/** Le server/.env ou .env da raiz sem sobrescrever o que ja veio do ambiente. */
export function loadEnvFiles(): void {
  for (const file of [resolve(__dirname, '../../.env'), resolve(__dirname, '../../../.env')]) if (existsSync(file)) process.loadEnvFile(file);
}
