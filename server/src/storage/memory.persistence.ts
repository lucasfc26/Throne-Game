import type { ChatMessage, GameListItem, GameOutcome, GameState } from '@throne/shared';
import {
  canRead, type AuditEntry, type GamePlayer, type LoadedGame, type LoggedAction, type NewGame, type PersistenceService, type PresetRecord, type RoundCommit,
  type StoredBattle, type StoredChat, type TreatyChange, type UserRecord,
} from './persistence';

interface Row {
  id: string; name: string; status: 'active' | 'finished'; players: GamePlayer[]; state: GameState; seq: number; deadline: number | null; updatedAt: number;
  actions: LoggedAction[]; previousKeys: string[]; views: Map<number, RoundCommit['views']>; battles: Map<string, StoredBattle>; chat: StoredChat[];
}
const FINISHED_KEPT = 30;

/** Sem banco: para jogo local rapido e testes. Tudo se perde ao desligar. Os estados recebidos sao imutaveis (copia na escrita), entao guardar a referencia basta. */
export class MemoryPersistence implements PersistenceService {
  readonly kind = 'memory' as const;
  readonly auditLog: AuditEntry[] = [];
  private readonly users = new Map<string, UserRecord>();
  private readonly byKey = new Map<string, string>();
  private readonly presets = new Map<string, PresetRecord[]>();
  private readonly games = new Map<string, Row>();

  async init() {}
  async close() {}
  async health() { return 'up' as const; }

  async createUser(user: UserRecord) {
    if (user.nameKey) { if (this.byKey.has(user.nameKey)) return false; this.byKey.set(user.nameKey, user.id); }
    this.users.set(user.id, user);
    return true;
  }
  async findUserByKey(key: string) { return this.users.get(this.byKey.get(key) ?? '') ?? null; }
  async findUser(id: string) { return this.users.get(id) ?? null; }
  async updateUserName(id: string, name: string) {
    const user = this.users.get(id);
    if (user) user.name = name;
  }

  async listPresets(userId: string) { return this.presets.get(userId) ?? []; }
  async savePreset(userId: string, id: string, name: string, config: PresetRecord['config']) {
    const list = this.presets.get(userId) ?? [], old = list.find((p) => p.name === name);
    this.presets.set(userId, old ? list.map((p) => (p === old ? { ...p, config } : p)) : [...list, { id, name, config }]);
  }
  async deletePreset(userId: string, id: string) {
    const list = this.presets.get(userId) ?? [], rest = list.filter((p) => p.id !== id);
    this.presets.set(userId, rest);
    return rest.length < list.length;
  }

  async createGame(g: NewGame) {
    this.games.set(g.id, {
      id: g.id, name: g.name, status: 'active', players: structuredClone(g.players), state: g.state, seq: 0, deadline: g.deadline, updatedAt: Date.now(),
      actions: [], previousKeys: [], views: new Map(), battles: new Map(), chat: [],
    });
  }
  async activeGameIds() { return [...this.games.values()].filter((g) => g.status === 'active').map((g) => g.id); }
  async loadGame(id: string): Promise<LoadedGame | null> {
    const g = this.games.get(id);
    return g ? { id, name: g.name, players: structuredClone(g.players), state: g.state, seq: g.seq, actions: [...g.actions], deadline: g.deadline, previousKeys: g.previousKeys } : null;
  }
  async listGames(userId: string): Promise<GameListItem[]> {
    return [...this.games.values()].flatMap((g) => {
      const me = g.players.find((p) => p.userId === userId && !p.abandoned);
      return me ? [{ gameId: g.id, name: g.name, round: g.state.round, kingdomName: me.kingdomName, color: me.color, status: g.status, players: g.players.map((p) => p.name), updatedAt: new Date(g.updatedAt).toISOString() }] : [];
    }).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 30);
  }
  async appendAction(gameId: string, entry: LoggedAction, _treaties: TreatyChange[]) { this.games.get(gameId)?.actions.push(entry); }
  async setDeadline(gameId: string, deadline: number | null) { const g = this.games.get(gameId); if (g) g.deadline = deadline; }
  async savePlayer(gameId: string, player: GamePlayer) {
    const g = this.games.get(gameId);
    if (g) g.players = g.players.map((p) => (p.kingdomId === player.kingdomId ? { ...player } : p));
  }
  async commitRound(c: RoundCommit) {
    const g = this.games.get(c.gameId);
    if (!g) return;
    Object.assign(g, {
      state: c.state, seq: c.seq, deadline: c.deadline, players: structuredClone(c.players), updatedAt: Date.now(), status: c.outcome ? 'finished' : 'active',
      previousKeys: g.actions.flatMap((a) => (a.action.kind === 'submit' ? [`${a.action.kingdomId}:${a.action.clientOrderId}`] : [])), actions: [],
    } satisfies Partial<Row>);
    g.views.set(c.round, c.views);
    for (const b of c.battles) g.battles.set(b.record.id, b);
    if (c.outcome) this.trim();
  }
  async finishGame(gameId: string, seq: number, state: GameState, _outcome: GameOutcome) {
    const g = this.games.get(gameId);
    if (g) Object.assign(g, { state, seq, actions: [], status: 'finished', deadline: null, updatedAt: Date.now() } satisfies Partial<Row>);
    this.trim();
  }
  async getReport(gameId: string, round: number, kingdomId: string) { return this.games.get(gameId)?.views.get(round)?.[kingdomId] ?? null; }
  async getBattle(gameId: string, battleId: string) { return this.games.get(gameId)?.battles.get(battleId) ?? null; }
  async listBattles(gameId: string, kingdomId: string) { return [...(this.games.get(gameId)?.views.values() ?? [])].flatMap((v) => v[kingdomId]?.battles ?? []); }

  async addChat(gameId: string, chat: StoredChat) { this.games.get(gameId)?.chat.push(chat); }
  async listChat(gameId: string, kingdomId: string, limit: number): Promise<ChatMessage[]> {
    return (this.games.get(gameId)?.chat ?? []).filter((c) => canRead(c, kingdomId)).slice(-limit).map((c) => c.message);
  }
  async audit(entries: AuditEntry[]) { this.auditLog.push(...entries); if (this.auditLog.length > 5000) this.auditLog.splice(0, this.auditLog.length - 5000); }

  private trim() {
    const done = [...this.games.values()].filter((g) => g.status === 'finished').sort((a, b) => a.updatedAt - b.updatedAt);
    for (const g of done.slice(0, Math.max(0, done.length - FINISHED_KEPT))) this.games.delete(g.id);
  }
}
