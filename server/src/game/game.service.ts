import { randomInt, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ClientMessageType, ClientPayload, GameConfig, GamePhase, LobbyListItem } from '@throne/shared';
import { ENGINE, type EnginePort, type PlayerSetup } from '../core/engine';
import { AppError } from '../core/errors';
import { Logger } from '../core/logger';
import { AuditService } from '../ops/audit.service';
import { Metrics } from '../ops/metrics';
import { Hub } from '../realtime/hub';
import { Router } from '../realtime/router';
import { DB, type GameAction, type GamePlayer, type PersistenceService } from '../storage/persistence';
import { ChatService } from '../chat/chat.service';
import { Notifier } from './notifier';
import { GameSession, kingdomRows, ownershipChanges, type ActionResult } from './session';
import { SessionStore } from './session-store';
import { TurnManager } from './turn-manager';

/** FNV-1a: a mesma semente digitada gera sempre o mesmo mundo. */
const seedNumber = (text: string) => { let h = 0x811c9dc5; for (const c of text) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193); return h >>> 0; };

@Injectable()
export class GameService {
  constructor(
    @Inject(Router) router: Router, @Inject(Hub) hub: Hub, @Inject(DB) private readonly db: PersistenceService, @Inject(ENGINE) private readonly engine: EnginePort,
    @Inject(SessionStore) private readonly store: SessionStore, @Inject(Notifier) private readonly notifier: Notifier, @Inject(TurnManager) private readonly turns: TurnManager,
    @Inject(ChatService) private readonly chat: ChatService, @Inject(AuditService) private readonly audit: AuditService, @Inject(Metrics) private readonly metrics: Metrics, @Inject(Logger) private readonly log: Logger,
  ) {
    router.on('game.list', async ({ user }) => ({ games: await this.db.listGames(user.id) }));
    router.on('game.join', ({ user }, d) => this.join(user.id, d.gameId));
    router.on('game.leave', ({ user }) => this.leave(user.id));
    router.on('game.abandon', ({ user }) => this.abandon(user.id));
    router.on('order.submit', ({ user }, d) => this.submit(user.id, d));
    router.on('order.cancel', ({ user }, d) => this.cancel(user.id, d.orderId));
    router.on('turn.confirm', ({ user }, d) => this.confirm(user.id, d.confirmed, d.round));
    router.on('preview.march', ({ user }, d) => {
      if (d.order.type !== 'march') throw new AppError('INVALID_ORDER', 'A prévia só existe para marchas.');
      const { session, player } = this.store.require(user.id);
      return this.engine.previewMarch(session.state, player.kingdomId, d.order);
    });
    router.on('report.get', async ({ user }, d) => {
      const { session, player } = this.store.require(user.id), report = await this.db.getReport(session.id, d.round, player.kingdomId);
      if (!report) throw new AppError('NOT_FOUND', 'Relatório não encontrado.');
      return report;
    });
    hub.onOffline((userId) => void this.presence(userId, false));
  }

  currentGameId(userId: string) { return this.store.currentId(userId); }
  /** Partidas com alguem jogando agora, para a lista de salas. So o que qualquer pessoa pode saber. */
  running(userId: string): LobbyListItem[] {
    return this.store.all().filter((s) => !s.finished && this.notifier.audience(s).length > 0).map((s) => ({
      id: s.id, code: '', name: s.name, hasPassword: false, players: s.players.length, maxPlayers: s.state.config.maxPlayers, preset: s.state.config.preset,
      hostName: s.players[0].name, status: 'in_game', round: s.state.round, mine: s.players.some((p) => p.userId === userId && !p.abandoned),
    }));
  }

  // ---- ciclo de vida ----
  /** `saved` roda com a partida ja gravada e antes do aviso aos jogadores. */
  async create(name: string, config: GameConfig, setups: (PlayerSetup & { userId: string | null })[], saved: () => Promise<void>): Promise<string> {
    const id = randomUUID(), state = this.engine.createGame(config, setups.map(({ userId: _, ...p }) => p), config.seed ? seedNumber(config.seed) : randomInt(2 ** 32));
    const players: GamePlayer[] = setups.map((p) => ({ kingdomId: p.id, userId: p.userId, name: p.name, kingdomName: p.kingdomName, color: p.color, left: false, abandoned: false, missedRounds: 0 }));
    const deadline = this.turns.planningDeadline(state);
    await this.db.createGame({ id, name, players, state, deadline, kingdoms: kingdomRows(this.engine, state), ownership: ownershipChanges(null, state) });
    const session = new GameSession({ id, name, players, state, seq: 0, deadline, previousKeys: [] });
    for (const p of players) if (p.userId) { await this.leave(p.userId); this.store.enter(p.userId, id); session.offlineSince.set(p.kingdomId, Date.now()); }
    this.store.add(session);
    await saved();
    this.audit.record('game.started', true, { gameId: id, detail: { players: players.length, bots: players.filter((p) => !p.userId).length } });
    await session.queue.run(async () => {
      for (const p of this.notifier.audience(session)) {
        this.notifier.send(session, p.kingdomId, 'game.started', { gameId: id });
        this.snapshot(session, p);
      }
      await this.turns.beginPlanning(session);
    });
    return id;
  }
  private snapshot(session: GameSession, p: GamePlayer) {
    this.notifier.send(session, p.kingdomId, 'game.phase', this.notifier.phaseInfo(session));
    this.notifier.map(session, p.kingdomId, true);
    this.notifier.state(session, p.kingdomId);
  }

  /** Ao ligar o servidor: reconstroi as partidas ativas e religa os relogios. */
  async restoreAll() {
    for (const id of await this.db.activeGameIds()) {
      try {
        const session = await this.store.load(id);
        if (!session) continue;
        for (const p of session.players) if (p.userId && !p.left && !p.abandoned) this.store.enter(p.userId, id);
        await session.queue.run(() => this.turns.resume(session));
        this.log.info('Partida restaurada', { gameId: id, round: session.state.round, phase: session.phase });
      } catch (err) { this.log.error('Partida não restaurada', { gameId: id, err }); }
    }
  }

  // ---- presenca ----
  async userOnline(userId: string) { await this.presence(userId, true); }
  private async presence(userId: string, online: boolean) {
    const session = await this.store.currentSession(userId).catch(() => null), player = session?.player(userId);
    if (!session || !player) return;
    await session.queue.run(() => (online ? this.arrived(session, player.kingdomId) : this.departed(session, player.kingdomId)))
      .catch((err: unknown) => this.log.error('Falha ao atualizar presença', { gameId: session.id, err }));
  }
  private async arrived(session: GameSession, kingdomId: string) {
    const player = session.players.find((p) => p.kingdomId === kingdomId)!, kingdom = session.kingdom(kingdomId);
    session.offlineSince.delete(kingdomId);
    session.lastUsedAt = Date.now();
    if (kingdom?.isBot && kingdom.alive && !player.abandoned && !session.finished) {
      await this.store.commit(session, { kind: 'restore', kingdomId });
      await this.chat.system(session, `${player.name} retomou o comando de ${player.kingdomName}.`);
    }
    if (player.missedRounds) { player.missedRounds = 0; await this.db.savePlayer(session.id, player); }
    await this.turns.advance(session);
    this.notifier.phase(session);
  }
  private async departed(session: GameSession, kingdomId: string) {
    const player = session.players.find((p) => p.kingdomId === kingdomId)!;
    session.offlineSince.set(kingdomId, Date.now());
    // ja viu o resultado: ao voltar, comeca no menu
    if (session.finished && player.left && player.userId && this.store.currentId(player.userId) === session.id) this.store.exit(player.userId);
    this.notifier.phase(session);
    await this.turns.advance(session);
  }

  // ---- pedidos ----
  private async join(userId: string, gameId: string) {
    const session = await this.store.load(gameId), player = session?.player(userId);
    if (!session || !player) throw new AppError('NOT_FOUND', 'Partida não encontrada.');
    if (player.abandoned) throw new AppError('FORBIDDEN', 'Você abandonou esta partida.');
    if (this.store.currentId(userId) !== gameId) await this.leave(userId);
    await session.queue.run(async () => {
      const p = session.player(userId)!;
      this.store.enter(userId, gameId);
      if (p.left && !session.finished) { p.left = false; await this.db.savePlayer(gameId, p); }
      await this.arrived(session, p.kingdomId);
      this.snapshot(session, p);
      const { round } = session.state, report = (await this.db.getReport(gameId, round, p.kingdomId)) ?? (await this.db.getReport(gameId, round - 1, p.kingdomId));
      if (report) this.notifier.send(session, p.kingdomId, 'game.report', report);
      if (session.finished) await this.turns.deliverOutcome(session, session.player(userId)!);
    });
    return { gameId };
  }
  /** Volta ao menu sem perder o reino. */
  async leave(userId: string) {
    const session = await this.store.currentSession(userId);
    if (!session?.player(userId)) { this.store.exit(userId); return; }
    await session.queue.run(async () => {
      const p = session.player(userId)!;
      if (this.store.currentId(userId) === session.id) this.store.exit(userId);
      p.left = true;
      await this.db.savePlayer(session.id, p);
      await this.departed(session, p.kingdomId);
    });
  }
  private async abandon(userId: string) {
    const { session, player } = this.store.require(userId), { kingdomId } = player;
    await session.queue.run(async () => {
      const p = session.player(userId)!;
      if (p.abandoned) return;
      if (session.finished) { this.store.exit(userId); return; }
      await this.store.commit(session, { kind: 'abandon', kingdomId, becomeBot: session.state.config.botReplace });
      p.abandoned = true; p.left = true;
      await this.db.savePlayer(session.id, p);
      this.store.exit(userId);
      this.audit.record('game.abandon', true, { userId, gameId: session.id, round: session.state.round });
      await this.chat.system(session, `${p.name} abandonou ${p.kingdomName}.`);
      this.notifier.stateToAll(session);
      this.notifier.phase(session);
      await this.turns.advance(session);
    });
  }

  private async submit(userId: string, d: ClientPayload<'order.submit'>) {
    const { session, player } = this.store.require(userId), { kingdomId } = player;
    // reenvio tardio de uma ordem que ja valeu na rodada anterior nao pode virar ordem nova
    if (session.previousKeys.has(`${kingdomId}:${d.clientOrderId}`)) { this.auditOrder('order.submit', userId, session, 'REPLAY', { type: d.order.type }); throw new AppError('REPLAY', 'Esta ordem já foi processada na rodada anterior.'); }
    const result = await this.act(userId, session, ['planning'], 'order.submit', { kind: 'submit', kingdomId, order: d.order, clientOrderId: d.clientOrderId }, d.order);
    this.ordersChanged(session, kingdomId);
    return { orderId: (result as { orderId: string }).orderId };
  }
  private async cancel(userId: string, orderId: string) {
    const { session, player } = this.store.require(userId);
    await this.act(userId, session, ['planning'], 'order.cancel', { kind: 'cancel', kingdomId: player.kingdomId, orderId }, { orderId });
    this.ordersChanged(session, player.kingdomId);
  }
  /** Mexer nas ordens desfaz a confirmacao: a mesa precisa saber. */
  private ordersChanged(session: GameSession, kingdomId: string) { this.notifier.state(session, kingdomId); this.notifier.phase(session); }
  private async confirm(userId: string, confirmed: boolean, round?: number) {
    const { session, player } = this.store.require(userId), { kingdomId } = player;
    await this.guarded(session, kingdomId, ['planning', 'diplomacy'], async () => {
      // reenvio atrasado, depois de uma queda, nao pode fechar a rodada seguinte
      if (round !== undefined && round !== session.state.round) throw new AppError('WRONG_PHASE', 'As ordens desta rodada já foram encerradas.');
      if (session.state.phase === 'diplomacy') { if (confirmed) session.negotiated.add(kingdomId); else session.negotiated.delete(kingdomId); }
      else await this.store.commit(session, { kind: 'confirm', kingdomId, confirmed });
      this.notifier.phase(session);
      this.notifier.state(session, kingdomId);
    });
    // fora do pedido: a resposta chega antes de a rodada ser resolvida
    this.turns.later(session, 0, () => this.turns.advance(session));
  }

  /** Recusa pedidos fora de fase, inclusive os que ficaram na fila enquanto a fase mudava. */
  async guarded<T>(session: GameSession, kingdomId: string, phases: GamePhase[], job: () => Promise<T>): Promise<T> {
    const wrong = new AppError('WRONG_PHASE', 'As ordens desta rodada já foram encerradas.'), { epoch } = session;
    if (!phases.includes(session.phase)) throw wrong;
    if (!session.kingdom(kingdomId)?.alive) throw new AppError('FORBIDDEN', 'Seu reino foi eliminado.');
    return session.queue.run(() => { if (session.epoch !== epoch) throw wrong; return job(); });
  }
  /** Executa uma acao do jogador com autoria do servidor, auditoria e metricas. */
  async act(userId: string, session: GameSession, phases: GamePhase[], kind: ClientMessageType, action: GameAction & { kingdomId: string }, detail: unknown): Promise<ActionResult & { ok: true }> {
    try {
      const result = await this.guarded(session, action.kingdomId, phases, () => this.store.commit(session, action));
      if (!result.ok) throw new AppError(result.code, result.error);
      this.auditOrder(kind, userId, session, undefined, detail);
      return result as ActionResult & { ok: true };
    } catch (err) {
      this.auditOrder(kind, userId, session, err instanceof AppError ? err.code : 'INTERNAL', detail);
      throw err;
    }
  }
  private auditOrder(kind: string, userId: string, session: GameSession, code: string | undefined, detail: unknown) {
    this.metrics.orders.inc({ result: code ?? 'accepted' });
    this.audit.record(kind, !code, { userId, gameId: session.id, round: session.state.round, code, detail });
  }
}
