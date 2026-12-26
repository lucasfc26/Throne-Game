import { Inject, Injectable, type BeforeApplicationShutdown } from '@nestjs/common';
import type { GameOutcome, GamePhase, GameState } from '@throne/shared';
import { ChatService } from '../chat/chat.service';
import { CONFIG, type AppConfig } from '../core/config';
import { ENGINE, type EnginePort, type ResolveOptions } from '../core/engine';
import { Logger } from '../core/logger';
import { AuditService } from '../ops/audit.service';
import { Metrics } from '../ops/metrics';
import { DB, type GamePlayer, type PersistenceService, type RoundCommit } from '../storage/persistence';
import { Notifier } from './notifier';
import { cloneState, diffTreaties, kingdomRows, ownershipChanges, planBots, type BotMessage, type GameSession } from './session';
import { SessionStore } from './session-store';

/** Rodadas seguidas ausente ate a IA assumir o reino. */
const MISSED_LIMIT = 3;
const RETRY_MS = 10_000, CLOSE_EMPTY_MS = 60_000, SWEEP_MS = 60_000, COMMIT_ATTEMPTS = 4;
const sleep = (ms: number) => new Promise<void>((done) => { setTimeout(done, ms); });

/**
 * Dono do relogio. planning -> (diplomacy) -> resolving -> planning.
 * Todos os metodos publicos, exceto os de ciclo de vida, devem rodar dentro de session.queue.
 */
@Injectable()
export class TurnManager implements BeforeApplicationShutdown {
  private stopping = false;
  private readonly sweeper = setInterval(() => this.store.sweep((s) => this.notifier.audience(s).length > 0), SWEEP_MS).unref();

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig, @Inject(DB) private readonly db: PersistenceService, @Inject(ENGINE) private readonly engine: EnginePort,
    @Inject(SessionStore) private readonly store: SessionStore, @Inject(Notifier) private readonly notifier: Notifier, @Inject(ChatService) private readonly chat: ChatService,
    @Inject(AuditService) private readonly audit: AuditService, @Inject(Metrics) private readonly metrics: Metrics, @Inject(Logger) private readonly log: Logger,
  ) {}

  /** Para os relogios e espera a acao em andamento; prazos e ordens ja estao gravados. */
  async beforeApplicationShutdown() {
    this.stopping = true;
    clearInterval(this.sweeper);
    for (const s of this.store.all()) s.clearTimers();
    await Promise.all(this.store.all().map((s) => s.queue.idle()));
  }

  planningDeadline(state: GameState, extraMs = 0): number | null {
    return state.phase === 'planning' && state.config.planningSeconds > 0 ? Date.now() + state.config.planningSeconds * 1000 + extraMs : null;
  }

  /** Abre o planejamento cujo prazo ja foi gravado. */
  async beginPlanning(session: GameSession) {
    await this.store.saveDeadline(session, session.deadline, true);
    this.arm(session);
    this.notifier.phase(session);
    await this.botDiplomacy(session);
    await this.advance(session);
  }
  /** Retoma uma partida restaurada: o tempo que faltava, com um minimo para todos reconectarem. */
  async resume(session: GameSession) {
    if (session.finished) return;
    if (session.deadline !== null) await this.store.saveDeadline(session, Math.max(session.deadline, Date.now() + this.config.THRONE_RESTORE_MIN_MS));
    this.arm(session);
    if (this.everyoneReady(session)) await this.endPhase(session);
  }

  private everyoneReady(session: GameSession) {
    const waiting = session.deciding;
    return waiting.length > 0 && waiting.every((p) => this.isReady(session, p));
  }
  private isReady(session: GameSession, p: GamePlayer) { return session.state.phase === 'diplomacy' ? session.negotiated.has(p.kingdomId) : session.state.confirmed.includes(p.kingdomId); }

  /** Reavalia a fase depois de qualquer mudanca de confirmacao ou presenca. */
  async advance(session: GameSession): Promise<void> {
    clearTimeout(session.checkTimer);
    if (this.stopping || session.finished || session.resolving) return;
    const { deciding } = session, online = this.notifier.audience(session);
    if (deciding.length) {
      if (this.everyoneReady(session)) return this.endPhase(session);
      if (!online.length) return;
      if (session.deadline === null && this.hasLimit(session)) return this.restartWindow(session);
      if (session.deadline === null) return this.waitForOffline(session);
      return;
    }
    // so restam bots: ritmo rapido para quem assiste
    if (online.length) { await this.setDeadline(session, Math.min(session.deadline ?? Infinity, Date.now() + this.config.THRONE_SPECTATE_MS)); return; }
    if (!session.recoverable.length) this.check(session, CLOSE_EMPTY_MS, () => this.closeEmpty(session));
  }
  private hasLimit(session: GameSession) { return session.state.phase === 'diplomacy' || session.state.config.planningSeconds > 0; }
  /** Alguem voltou a uma partida com o relogio parado: janela completa de novo. */
  private async restartWindow(session: GameSession) {
    const { config, phase } = session.state;
    await this.setDeadline(session, Date.now() + (phase === 'diplomacy' ? config.diplomacySeconds : config.planningSeconds) * 1000);
  }
  /** Sem limite de tempo, quem caiu nao pode travar a mesa: segue quando todos os conectados confirmaram. */
  private waitForOffline(session: GameSession): void | Promise<void> {
    const missing = session.deciding.filter((p) => !this.isReady(session, p));
    if (missing.length === session.deciding.length || missing.some((p) => this.notifier.present(session, p))) return;
    const since = Math.max(...missing.map((p) => session.offlineSince.get(p.kingdomId) ?? Date.now())), left = since + this.config.THRONE_OFFLINE_GRACE_MS - Date.now();
    if (left <= 0) return this.endPhase(session);
    this.check(session, left, () => this.advance(session));
  }

  private async setDeadline(session: GameSession, deadline: number | null) {
    await this.store.saveDeadline(session, deadline);
    this.arm(session);
    this.notifier.phase(session);
  }
  private arm(session: GameSession) {
    clearTimeout(session.phaseTimer);
    if (session.deadline === null || this.stopping) return;
    session.phaseTimer = this.later(session, session.deadline - Date.now(), () => this.expire(session));
  }
  private check(session: GameSession, ms: number, job: () => void | Promise<void>) { clearTimeout(session.checkTimer); session.checkTimer = this.later(session, ms, job); }
  /** Agenda dentro da fila da partida; vira nada se a fase mudar antes. */
  later(session: GameSession, ms: number, job: () => void | Promise<void>): NodeJS.Timeout {
    const { epoch } = session;
    return setTimeout(() => {
      session.queue.run(() => { if (!this.stopping && session.epoch === epoch) return job(); })
        .catch((err: unknown) => this.log.error('Falha em tarefa agendada da partida', { gameId: session.id, err }));
    }, Math.max(0, ms));
  }

  private async expire(session: GameSession) {
    if (session.deciding.length && !this.notifier.audience(session).length && this.config.THRONE_PAUSE_EMPTY) {
      this.log.info('Partida pausada: ninguém conectado', { gameId: session.id });
      return this.setDeadline(session, null);
    }
    if (!session.deciding.length && !this.notifier.audience(session).length) return this.setDeadline(session, null).then(() => this.advance(session));
    await this.endPhase(session);
  }

  private async endPhase(session: GameSession): Promise<void> {
    clearTimeout(session.phaseTimer);
    clearTimeout(session.botTimer);
    const { state } = session;
    if (state.phase === 'planning' && state.config.diplomacySeconds > 0 && session.deciding.length) {
      try { await this.store.commit(session, { kind: 'lock' }); } catch (err) {
        this.log.error('Não foi possível trancar as ordens; nova tentativa em instantes', { gameId: session.id, err });
        session.phaseTimer = this.later(session, RETRY_MS, () => this.expire(session));
        return;
      }
      session.epoch++;
      session.negotiated.clear();
      await this.setDeadline(session, Date.now() + state.config.diplomacySeconds * 1000);
      this.notifier.stateToAll(session);
      return;
    }
    await this.resolve(session);
  }

  private async resolve(session: GameSession): Promise<void> {
    const before = session.state;
    session.resolving = true;
    session.epoch++;
    this.notifier.phase(session);
    let commit: RoundCommit;
    try {
      commit = this.compute(session, before);
      await this.save(commit);
    } catch (err) {
      this.metrics.roundFailures.inc();
      this.log.error('Rodada não resolvida; nova tentativa em instantes', { gameId: session.id, round: before.round, err });
      session.resolving = false;
      session.deadline = Date.now() + RETRY_MS;
      this.arm(session);
      this.notifier.phase(session);
      return;
    }
    session.state = session.roundStart = commit.state;
    session.players = commit.players;
    session.deadline = commit.deadline;
    session.previousKeys = new Set(before.usedOrderKeys);
    session.negotiated.clear();
    for (const b of commit.battles) session.battles.set(b.record.id, b);
    session.resolving = false;
    for (const p of this.notifier.audience(session)) {
      this.notifier.send(session, p.kingdomId, 'game.report', commit.views[p.kingdomId]);
      this.notifier.map(session, p.kingdomId, true);
      this.notifier.state(session, p.kingdomId);
    }
    for (const p of session.players) if (p.missedRounds === MISSED_LIMIT && session.kingdom(p.kingdomId)?.isBot) await this.chat.system(session, `${p.name} está ausente; conselheiros assumiram ${p.kingdomName}.`);
    if (session.finished) return this.conclude(session);
    await this.beginPlanning(session);
  }

  /** Calcula a rodada inteira numa copia. Se as ordens derrubarem o motor, a rodada segue sem elas em vez de travar a partida. */
  private compute(session: GameSession, before: GameState): RoundCommit {
    try { return this.run(session, before); } catch (err) {
      this.metrics.roundFailures.inc();
      this.log.error('O motor falhou com as ordens da rodada; resolvendo sem ordens', { gameId: session.id, round: before.round, err });
      const bare = cloneState(before);
      for (const id of Object.keys(bare.orders)) bare.orders[id] = [];
      return this.run(session, bare, false);
    }
  }
  private run(session: GameSession, before: GameState, withBots = true): RoundCommit {
    const started = performance.now(), state = cloneState(before), { round } = before;
    if (withBots && state.phase === 'planning') planBots(this.engine, state);
    const late = session.deciding.map((p) => p.kingdomId).filter((id) => !before.confirmed.includes(id));
    const options: ResolveOptions = before.config.afkPolicy === 'defensive' ? { defensiveUnconfirmed: late } : before.config.afkPolicy === 'discard' ? { discardUnconfirmed: late } : {};
    state.phase = 'resolving';
    const { report, battles } = this.engine.resolveRound(state, options);
    this.metrics.rounds.observe(performance.now() - started);
    const phase = state.phase as GamePhase;

    const players = session.players.map((p) => ({ ...p, missedRounds: late.includes(p.kingdomId) && !this.notifier.present(session, p) ? p.missedRounds + 1 : 0 }));
    if (phase === 'planning' && state.config.botReplace)
      for (const p of players) if (p.missedRounds >= MISSED_LIMIT && !p.abandoned) { const k = state.kingdoms.find((x) => x.id === p.kingdomId); if (k?.alive && !k.isBot) this.engine.abandonKingdom(state, k.id, true); }

    const everyone = state.kingdoms.map((k) => k.id), views = Object.fromEntries(everyone.map((id) => [id, this.engine.projectReport(state, report, id)]));
    const watched = session.players.some((p) => p.userId && views[p.kingdomId].battles.length > 0);
    return {
      gameId: session.id, round, seq: session.seq, state, players, report, views,
      battles: battles.map((record) => ({ record, viewers: everyone.filter((id) => this.engine.canSeeBattle(state, report, record.id, id)) })),
      deadline: this.planningDeadline(state, watched ? this.config.THRONE_BATTLE_GRACE_MS : 0),
      kingdoms: kingdomRows(this.engine, state), ownership: ownershipChanges(session.roundStart, state), treaties: diffTreaties(before, state), outcome: phase === 'finished' ? state.winner : null,
    };
  }
  private async save(commit: RoundCommit) {
    const started = performance.now();
    for (let attempt = 1; ; attempt++) {
      try { await this.db.commitRound(commit); this.metrics.roundCommit.observe(performance.now() - started); return; } catch (err) {
        if (attempt >= COMMIT_ATTEMPTS || this.stopping) throw err;
        this.log.warn('Falha ao gravar a rodada; tentando de novo', { gameId: commit.gameId, attempt, err });
        await sleep(250 * 2 ** attempt);
      }
    }
  }

  /** Bots propoem e respondem; as falas chegam como mensagens privadas. */
  async botDiplomacy(session: GameSession) {
    const result = await this.store.commit(session, { kind: 'bot_diplomacy' });
    if (!('messages' in result) || !result.changed) return;
    for (const m of result.messages as BotMessage[]) await this.chat.fromBot(session, m.from, m.to, m.text);
    this.notifier.stateToAll(session);
  }
  /** So acorda os bots se ha proposta esperando resposta deles; senao repetiriam ofertas recusadas a cada acao. */
  botsReplySoon(session: GameSession) {
    clearTimeout(session.botTimer);
    if (session.state.proposals.some((p) => session.kingdom(p.to)?.isBot)) session.botTimer = this.later(session, this.config.THRONE_BOT_REPLY_MS, () => this.botDiplomacy(session));
  }

  private async closeEmpty(session: GameSession) {
    if (session.recoverable.length || this.notifier.audience(session).length) return;
    const state = cloneState(session.state), scores = this.engine.computeScores(state), best = Math.max(...scores.filter((s) => s.alive).map((s) => s.total));
    const winnerIds = scores.filter((s) => s.alive && s.total === best).map((s) => s.kingdomId);
    const outcome: GameOutcome = { winnerIds, type: 'score', text: 'Todos os jogadores deixaram a partida. A pontuação decidiu o vencedor.', scores };
    state.phase = 'finished';
    state.winner = outcome;
    await this.db.finishGame(session.id, session.seq, state, outcome);
    session.state = state;
    session.epoch++;
    await this.conclude(session);
  }
  private async conclude(session: GameSession) {
    session.clearTimers();
    session.deadline = null;
    session.lastUsedAt = Date.now();
    this.metrics.gamesFinished.inc();
    this.store.count();
    this.audit.record('game.finished', true, { gameId: session.id, round: session.state.round, detail: { type: session.state.winner?.type, winners: session.state.winner?.winnerIds } });
    this.notifier.phase(session);
    for (const p of this.notifier.audience(session)) await this.deliverOutcome(session, p);
  }
  /** Quem viu o resultado nao volta mais automaticamente para esta partida ao reconectar. */
  async deliverOutcome(session: GameSession, p: GamePlayer) {
    if (session.state.winner) this.notifier.send(session, p.kingdomId, 'game.over', session.state.winner);
    if (!p.left) { p.left = true; await this.db.savePlayer(session.id, p); }
  }
}
