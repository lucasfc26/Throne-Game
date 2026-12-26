import { Inject, Injectable } from '@nestjs/common';
import type { GameState } from '@throne/shared';
import { ENGINE, type EnginePort } from '../core/engine';
import { AppError } from '../core/errors';
import { Logger } from '../core/logger';
import { KV, type KvStore } from '../kv/kv';
import { Metrics } from '../ops/metrics';
import { DB, type GameAction, type PersistenceService } from '../storage/persistence';
import { applyAction, cloneState, diffTreaties, GameSession, type ActionResult } from './session';

const FINISHED_IDLE_MS = 10 * 60_000;
const clockKey = (gameId: string) => `deadline:${gameId}`;

/** Partidas em memoria, com escrita antes da confirmacao e reconstrucao a partir do que foi gravado. */
@Injectable()
export class SessionStore {
  private readonly sessions = new Map<string, GameSession>();
  private readonly loading = new Map<string, Promise<GameSession | null>>();
  /** partida em que cada usuario esta agora (menu = nenhuma) */
  private readonly current = new Map<string, string>();

  constructor(
    @Inject(DB) private readonly db: PersistenceService, @Inject(KV) private readonly kv: KvStore, @Inject(ENGINE) private readonly engine: EnginePort,
    @Inject(Metrics) private readonly metrics: Metrics, @Inject(Logger) private readonly log: Logger,
  ) {}

  all() { return [...this.sessions.values()]; }
  add(session: GameSession) { this.sessions.set(session.id, session); this.count(); }
  count() { this.metrics.gamesActive.set(this.all().filter((s) => !s.finished).length); }

  enter(userId: string, gameId: string) { this.current.set(userId, gameId); }
  exit(userId: string) { this.current.delete(userId); }
  currentId(userId: string) { return this.current.get(userId) ?? null; }
  /** Partida atual do usuario e o jogador dele nela. */
  require(userId: string) {
    const session = this.sessions.get(this.current.get(userId) ?? ''), player = session?.player(userId);
    if (!session || !player || player.abandoned) throw new AppError('FORBIDDEN', 'Você não está em uma partida.');
    return { session, player };
  }

  /** Aplica numa copia, grava e so entao troca o estado: se a gravacao falhar, nada aconteceu. */
  async commit(session: GameSession, action: GameAction): Promise<ActionResult> {
    const next = cloneState(session.state), result = applyAction(this.engine, next, action);
    if (!result.ok || ('duplicate' in result && result.duplicate) || ('changed' in result && !result.changed)) return result;
    const seq = session.seq + 1;
    await this.db.appendAction(session.id, { seq, round: session.state.round, action }, diffTreaties(session.state, next));
    session.seq = seq;
    session.state = next;
    return result;
  }

  /** O prazo fica no Redis (rapido, compartilhado) e no banco, que serve de reserva. */
  async saveDeadline(session: GameSession, deadline: number | null, stored = false) {
    session.deadline = deadline;
    await this.kv.set(clockKey(session.id), JSON.stringify({ round: session.state.round, phase: session.state.phase, deadline }));
    // perder o prazo gravado so muda o tempo restante depois de um reinicio; nao vale parar a partida
    if (!stored) await this.db.setDeadline(session.id, deadline).catch((err: unknown) => this.log.warn('Prazo da fase não gravado', { gameId: session.id, err }));
  }

  /** Partida atual do usuario, ou null se ele esta no menu. */
  async currentSession(userId: string) { const id = this.current.get(userId); return id ? this.load(id) : null; }
  async load(gameId: string): Promise<GameSession | null> {
    const ready = this.sessions.get(gameId) ?? this.loading.get(gameId);
    if (ready) return ready;
    const promise = this.rebuild(gameId).finally(() => this.loading.delete(gameId));
    this.loading.set(gameId, promise);
    return promise;
  }
  private async rebuild(gameId: string): Promise<GameSession | null> {
    const game = await this.db.loadGame(gameId);
    if (!game) return null;
    let state: GameState = game.state;
    for (const { seq, action } of game.actions) {
      const next = cloneState(state), result = applyAction(this.engine, next, action);
      if (result.ok) state = next;
      else this.log.warn('Ação do diário recusada ao restaurar', { gameId, seq, kind: action.kind });
    }
    const session = new GameSession({ ...game, state, seq: game.actions.at(-1)?.seq ?? game.seq }, game.state);
    const clock = await this.kv.get(clockKey(gameId));
    if (clock) {
      const saved = JSON.parse(clock) as { round: number; phase: string; deadline: number | null };
      if (saved.round === state.round && saved.phase === state.phase) session.deadline = saved.deadline;
    }
    for (const p of session.players) if (p.userId) session.offlineSince.set(p.kingdomId, Date.now());
    this.add(session);
    return session;
  }
  /** Libera da memoria partidas encerradas que ninguem esta vendo. */
  sweep(watched: (session: GameSession) => boolean) {
    for (const s of this.all()) if (s.finished && !watched(s) && Date.now() - s.lastUsedAt > FINISHED_IDLE_MS) { s.clearTimers(); this.sessions.delete(s.id); void this.kv.del(clockKey(s.id)); }
    this.count();
  }
}
