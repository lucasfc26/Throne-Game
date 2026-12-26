import { Global, Module, type DynamicModule, type OnApplicationShutdown, Inject } from '@nestjs/common';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { ChatService } from './chat/chat.service';
import { CONFIG, type AppConfig } from './core/config';
import { ENGINE, realEngine, type EnginePort } from './core/engine';
import { Logger } from './core/logger';
import { BattleService } from './game/battle.service';
import { DiplomacyService } from './game/diplomacy.service';
import { GameService } from './game/game.service';
import { Notifier } from './game/notifier';
import { SessionStore } from './game/session-store';
import { TurnManager } from './game/turn-manager';
import { KV, MemoryKv, type KvStore } from './kv/kv';
import { RedisKv } from './kv/redis-kv';
import { LobbyService } from './lobby/lobby.service';
import { PresetService } from './lobby/preset.service';
import { AuditService } from './ops/audit.service';
import { Metrics } from './ops/metrics';
import { OpsController } from './ops/ops.controller';
import { Gateway } from './realtime/gateway';
import { Hub } from './realtime/hub';
import { Router } from './realtime/router';
import { MemoryPersistence } from './storage/memory.persistence';
import { DB, type PersistenceService } from './storage/persistence';

export interface Overrides { engine?: EnginePort; db?: PersistenceService }

async function openStorage(config: AppConfig, log: Logger): Promise<PersistenceService> {
  if (config.THRONE_STORAGE === 'memory') {
    log.warn('THRONE_STORAGE=memory: contas e partidas serão perdidas ao desligar o servidor');
    return new MemoryPersistence();
  }
  // so carrega o cliente do banco quando ele e usado
  const { PrismaPersistence } = await import('./storage/prisma.persistence');
  const db = new PrismaPersistence(config.DATABASE_URL);
  try { await db.init(); } catch (err) {
    log.error('Banco de dados indisponível ou sem migrações (npm run prisma:migrate -w server)', { err });
    throw err;
  }
  return db;
}
async function openKv(config: AppConfig, log: Logger): Promise<KvStore> {
  if (!config.THRONE_REDIS) return new MemoryKv();
  const kv = new RedisKv(config.REDIS_URL, log);
  await kv.connect();
  return kv;
}

/** Infraestrutura compartilhada: configuracao, log, banco, dados volateis, motor, metricas e auditoria. */
@Global()
@Module({})
export class CoreModule implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: PersistenceService, @Inject(KV) private readonly kv: KvStore) {}
  static with(config: AppConfig, log: Logger, over: Overrides): DynamicModule {
    const shared = [CONFIG, Logger, ENGINE, DB, KV, Metrics, AuditService];
    return {
      module: CoreModule, controllers: [OpsController], exports: shared,
      providers: [
        { provide: CONFIG, useValue: config }, { provide: Logger, useValue: log }, { provide: ENGINE, useValue: over.engine ?? realEngine },
        { provide: DB, useFactory: () => over.db ?? openStorage(config, log) }, { provide: KV, useFactory: () => openKv(config, log) }, Metrics, AuditService,
      ],
    };
  }
  async onApplicationShutdown() { await this.kv.close(); await this.db.close(); }
}
@Module({ controllers: [AuthController], providers: [AuthService], exports: [AuthService] })
export class AuthModule {}
@Module({ providers: [Hub, Router], exports: [Hub, Router] })
export class RealtimeModule {}
/** Sessao, turnos, batalhas, diplomacia e conversas da partida. As regras do jogo ficam em @throne/engine. */
@Module({ imports: [RealtimeModule], providers: [SessionStore, Notifier, ChatService, TurnManager, GameService, DiplomacyService, BattleService], exports: [GameService, ChatService] })
export class GameSessionModule {}
@Module({ imports: [RealtimeModule, GameSessionModule], providers: [LobbyService, PresetService], exports: [LobbyService] })
export class LobbyModule {}
@Module({ imports: [RealtimeModule, AuthModule, GameSessionModule, LobbyModule], providers: [Gateway] })
export class GatewayModule {}

@Module({})
export class AppModule {
  static with(config: AppConfig, log: Logger, over: Overrides = {}): DynamicModule {
    return { module: AppModule, imports: [CoreModule.with(config, log, over), RealtimeModule, AuthModule, GameSessionModule, LobbyModule, GatewayModule] };
  }
}
