import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient, type GamePlayer as PlayerRow } from '@prisma/client';
import type { BattleSummary, ChatMessage, GameConfig, GameListItem, GameOutcome, GameState, KingdomColor, RoundReport } from '@throne/shared';
import {
  SNAPSHOTS_KEPT, type AuditEntry, type GameAction, type GamePlayer, type KingdomRow, type LoadedGame, type LoggedAction, type NewGame, type OwnershipChange,
  type PersistenceService, type RoundCommit, type StoredBattle, type StoredChat, type TreatyChange, type UserRecord,
} from './persistence';

/** Tipos do dominio sao JSON puro, mas o Prisma exige o proprio tipo de entrada. */
const json = (value: unknown) => value as Prisma.InputJsonValue;
const date = (ms: number | null) => (ms === null ? null : new Date(ms));
const AUDIT_DAYS = 90;

export class PrismaPersistence implements PersistenceService {
  readonly kind = 'postgres' as const;
  private readonly db: PrismaClient;
  constructor(url: string) { this.db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 10, connectionTimeoutMillis: 5000 }) }); }

  async init() {
    await this.db.$connect();
    // falha cedo, com mensagem util, se as migracoes nao foram aplicadas
    await this.db.user.findFirst({ select: { id: true } });
    await this.db.auditLog.deleteMany({ where: { at: { lt: new Date(Date.now() - AUDIT_DAYS * 86_400_000) } } });
  }
  async close() { await this.db.$disconnect(); }
  async health() { return this.db.$queryRaw`SELECT 1`.then(() => 'up' as const, () => 'down' as const); }

  async createUser(user: UserRecord) {
    try { await this.db.user.create({ data: user }); return true; } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') return false;
      throw err;
    }
  }
  findUserByKey(nameKey: string) { return this.db.user.findUnique({ where: { nameKey }, omit: { createdAt: true } }); }
  findUser(id: string) { return this.db.user.findUnique({ where: { id }, omit: { createdAt: true } }); }
  async updateUserName(id: string, name: string) { await this.db.user.update({ where: { id }, data: { name } }); }

  async listPresets(userId: string) {
    const rows = await this.db.preset.findMany({ where: { userId }, orderBy: { name: 'asc' } });
    return rows.map((p) => ({ id: p.id, name: p.name, config: p.config as unknown as GameConfig }));
  }
  async savePreset(userId: string, id: string, name: string, config: GameConfig) {
    await this.db.preset.upsert({ where: { userId_name: { userId, name } }, create: { id, userId, name, config: json(config) }, update: { config: json(config) } });
  }
  async deletePreset(userId: string, id: string) { return (await this.db.preset.deleteMany({ where: { id, userId } })).count > 0; }

  async createGame(g: NewGame) {
    const gameId = g.id;
    await this.db.$transaction([
      this.db.game.create({ data: { id: gameId, name: g.name, config: json(g.state.config), round: g.state.round, phaseDeadline: date(g.deadline) } }),
      this.db.gamePlayer.createMany({ data: g.players.map((p, position) => ({ gameId, position, ...p })) }),
      this.db.gameSnapshot.create({ data: { gameId, round: g.state.round, seq: 0, state: json(g.state) } }),
      this.kingdomRows(gameId, 0, g.kingdoms), this.ownershipRows(gameId, 0, g.ownership),
    ]);
  }
  async activeGameIds() { return (await this.db.game.findMany({ where: { status: 'active' }, select: { id: true } })).map((g) => g.id); }
  async loadGame(id: string): Promise<LoadedGame | null> {
    const game = await this.db.game.findUnique({
      where: { id }, include: { players: { orderBy: { position: 'asc' } }, snapshots: { orderBy: { round: 'desc' }, take: 1 } },
    });
    const snapshot = game?.snapshots[0];
    if (!game || !snapshot) return null;
    const [actions, previous] = await Promise.all([
      this.db.orderLog.findMany({ where: { gameId: id, seq: { gt: snapshot.seq } }, orderBy: { seq: 'asc' } }),
      this.db.orderLog.findMany({ where: { gameId: id, round: snapshot.round - 1, clientOrderId: { not: null } }, select: { kingdomId: true, clientOrderId: true } }),
    ]);
    return {
      id, name: game.name, players: game.players.map(toPlayer), state: snapshot.state as unknown as GameState, seq: snapshot.seq,
      actions: actions.map((a) => ({ seq: a.seq, round: a.round, action: a.action as unknown as GameAction })),
      deadline: game.phaseDeadline?.getTime() ?? null, previousKeys: previous.map((p) => `${p.kingdomId}:${p.clientOrderId}`),
    };
  }
  async listGames(userId: string): Promise<GameListItem[]> {
    const rows = await this.db.game.findMany({
      where: { players: { some: { userId, abandoned: false } } }, orderBy: { updatedAt: 'desc' }, take: 30, include: { players: { orderBy: { position: 'asc' } } },
    });
    return rows.map((g) => {
      const me = g.players.find((p) => p.userId === userId)!;
      return { gameId: g.id, name: g.name, round: g.round, kingdomName: me.kingdomName, color: me.color as KingdomColor, status: g.status, players: g.players.map((p) => p.name), updatedAt: g.updatedAt.toISOString() };
    });
  }
  async appendAction(gameId: string, { seq, round, action }: LoggedAction, treaties: TreatyChange[]) {
    await this.db.$transaction([
      this.db.orderLog.create({
        data: { gameId, seq, round, kind: action.kind, kingdomId: 'kingdomId' in action ? action.kingdomId : null, clientOrderId: action.kind === 'submit' ? action.clientOrderId : null, action: json(action) },
      }),
      ...this.treatyRows(gameId, treaties),
    ]);
  }
  async setDeadline(id: string, deadline: number | null) { await this.db.game.update({ where: { id }, data: { phaseDeadline: date(deadline) } }); }
  async savePlayer(gameId: string, p: GamePlayer) { await this.playerUpdate(gameId, p); }

  async commitRound(c: RoundCommit) {
    const { gameId, round, state } = c, snapshot = { seq: c.seq, state: json(state) };
    await this.db.$transaction([
      this.db.game.update({
        where: { id: gameId },
        data: { round: state.round, phaseDeadline: date(c.deadline), ...(c.outcome ? { status: 'finished', outcome: json(c.outcome), finishedAt: new Date() } : {}) },
      }),
      this.db.gameSnapshot.upsert({ where: { gameId_round: { gameId, round: state.round } }, create: { gameId, round: state.round, ...snapshot }, update: snapshot }),
      this.db.gameSnapshot.deleteMany({ where: { gameId, round: { lte: state.round - SNAPSHOTS_KEPT } } }),
      this.db.roundReport.create({ data: { gameId, round, report: json(c.report) } }),
      this.db.playerReport.createMany({ data: Object.entries(c.views).map(([kingdomId, report]) => ({ gameId, round, kingdomId, report: json(report), battles: json(report.battles) })) }),
      this.db.battle.createMany({
        data: c.battles.map(({ record: b, viewers }) => ({
          gameId, id: b.id, round, kind: b.kind, territoryId: b.territoryId, attackerId: b.sides.a.kingdoms[0]?.id ?? null, defenderId: b.sides.d.kingdoms[0]?.id ?? null,
          winner: b.result.winner, captured: b.result.territoryCaptured, viewers, record: json(b),
        })),
      }),
      this.kingdomRows(gameId, round, c.kingdoms), this.ownershipRows(gameId, round, c.ownership),
      ...this.treatyRows(gameId, c.treaties), ...c.players.filter((p) => p.userId).map((p) => this.playerUpdate(gameId, p)),
    ]);
  }
  async finishGame(gameId: string, seq: number, state: GameState, outcome: GameOutcome) {
    const snapshot = { seq, state: json(state) };
    await this.db.$transaction([
      this.db.game.update({ where: { id: gameId }, data: { status: 'finished', outcome: json(outcome), finishedAt: new Date(), phaseDeadline: null } }),
      this.db.gameSnapshot.upsert({ where: { gameId_round: { gameId, round: state.round } }, create: { gameId, round: state.round, ...snapshot }, update: snapshot }),
    ]);
  }

  async getReport(gameId: string, round: number, kingdomId: string) {
    const row = await this.db.playerReport.findUnique({ where: { gameId_round_kingdomId: { gameId, round, kingdomId } }, select: { report: true } });
    return (row?.report as unknown as RoundReport | undefined) ?? null;
  }
  async getBattle(gameId: string, id: string): Promise<StoredBattle | null> {
    const row = await this.db.battle.findUnique({ where: { gameId_id: { gameId, id } }, select: { record: true, viewers: true } });
    return row && { record: row.record as unknown as StoredBattle['record'], viewers: row.viewers };
  }
  async listBattles(gameId: string, kingdomId: string) {
    const rows = await this.db.playerReport.findMany({ where: { gameId, kingdomId }, orderBy: { round: 'asc' }, select: { battles: true } });
    return rows.flatMap((r) => r.battles as unknown as BattleSummary[]);
  }

  async addChat(gameId: string, { message: m, recipients }: StoredChat) {
    await this.db.chatMessage.create({
      data: { id: m.id, gameId, channel: m.channel, fromId: m.fromId, fromName: m.fromName, color: m.color, toId: m.toId ?? null, text: m.text, at: new Date(m.at), public: recipients === null, recipients: recipients ?? [] },
    });
  }
  async listChat(gameId: string, kingdomId: string, limit: number): Promise<ChatMessage[]> {
    const rows = await this.db.chatMessage.findMany({ where: { gameId, OR: [{ public: true }, { recipients: { has: kingdomId } }] }, orderBy: { seq: 'desc' }, take: limit });
    return rows.reverse().map((r) => ({
      id: r.id, channel: r.channel as ChatMessage['channel'], fromId: r.fromId, fromName: r.fromName, color: r.color as KingdomColor | null, ...(r.toId ? { toId: r.toId } : {}), text: r.text, at: r.at.getTime(),
    }));
  }
  async audit(entries: AuditEntry[]) {
    await this.db.auditLog.createMany({ data: entries.map(({ at, detail, ...e }) => ({ ...e, at: new Date(at), ...(detail === undefined ? {} : { detail: json(detail) }) })) });
  }

  private playerUpdate(gameId: string, p: GamePlayer) {
    return this.db.gamePlayer.update({ where: { gameId_kingdomId: { gameId, kingdomId: p.kingdomId } }, data: { left: p.left, abandoned: p.abandoned, missedRounds: p.missedRounds } });
  }
  private kingdomRows(gameId: string, round: number, rows: KingdomRow[]) { return this.db.kingdomSnapshot.createMany({ data: rows.map((r) => ({ gameId, round, ...r })) }); }
  private ownershipRows(gameId: string, round: number, rows: OwnershipChange[]) { return this.db.territoryOwnership.createMany({ data: rows.map((r) => ({ gameId, round, ...r })) }); }
  private treatyRows(gameId: string, rows: TreatyChange[]) {
    return rows.length ? [this.db.treatyLog.createMany({ data: rows.map((r) => ({ gameId, ...r, detail: json(r.detail ?? {}) })) })] : [];
  }
}
const toPlayer = (p: PlayerRow): GamePlayer => ({
  kingdomId: p.kingdomId, userId: p.userId, name: p.name, kingdomName: p.kingdomName, color: p.color as KingdomColor, left: p.left, abandoned: p.abandoned, missedRounds: p.missedRounds,
});
