import type {
  BattleRecord, BattleSummary, ChatMessage, DiplomacyAction, GameConfig, GameListItem, GameOutcome, GameState, KingdomColor, Order, RoundReport,
} from '@throne/shared';
import type { FullReport } from '../core/engine';

/** Token de injecao da persistencia. */
export const DB = Symbol('DB');
export const SNAPSHOTS_KEPT = 5;

export interface UserRecord { id: string; name: string; /** null = visitante */ nameKey: string | null; passwordHash: string | null; guest: boolean }
export interface PresetRecord { id: string; name: string; config: GameConfig }
export interface GamePlayer {
  /** igual ao userId quando humano */
  kingdomId: string; userId: string | null; name: string; kingdomName: string; color: KingdomColor;
  /** saiu para o menu sem abandonar */ left: boolean;
  /** abandono definitivo */ abandoned: boolean;
  /** rodadas seguidas desconectado e sem confirmar */ missedRounds: number;
}

/** Tudo que muda o estado no meio da rodada. Reaplicar o diario sobre o retrato da rodada reconstroi a partida. */
export type GameAction =
  | { kind: 'submit'; kingdomId: string; clientOrderId: string; order: Order }
  | { kind: 'cancel'; kingdomId: string; orderId: string }
  | { kind: 'confirm'; kingdomId: string; confirmed: boolean }
  | { kind: 'diplomacy'; kingdomId: string; action: DiplomacyAction }
  | { kind: 'bot_diplomacy' }
  /** fim do planejamento com janela de negociacao: bots ordenam e as ordens sao trancadas */
  | { kind: 'lock' }
  | { kind: 'abandon'; kingdomId: string; becomeBot: boolean }
  | { kind: 'restore'; kingdomId: string };
export interface LoggedAction { seq: number; round: number; action: GameAction }
export interface TreatyChange { round: number; kind: 'signed' | 'ended' | 'war' | 'war_ended'; type: string; a: string; b: string; detail: unknown }
export interface OwnershipChange { territoryId: number; ownerId: string | null }
export interface KingdomRow { kingdomId: string; name: string; alive: boolean; gold: number; population: number; morale: number; army: number; territories: number; prestige: number; score: number }
export interface StoredBattle { record: BattleRecord; viewers: string[] }

export interface NewGame { id: string; name: string; players: GamePlayer[]; state: GameState; deadline: number | null; kingdoms: KingdomRow[]; ownership: OwnershipChange[] }
export interface LoadedGame {
  id: string; name: string; players: GamePlayer[]; /** retrato do inicio da rodada */ state: GameState; seq: number; actions: LoggedAction[];
  deadline: number | null; /** chaves (reino:clientOrderId) usadas na rodada anterior */ previousKeys: string[];
}
export interface RoundCommit {
  gameId: string; /** rodada resolvida */ round: number; seq: number; /** estado da proxima rodada */ state: GameState; deadline: number | null;
  report: FullReport; views: Record<string, RoundReport>; battles: StoredBattle[];
  kingdoms: KingdomRow[]; ownership: OwnershipChange[]; treaties: TreatyChange[]; players: GamePlayer[]; outcome: GameOutcome | null;
}
export interface StoredChat { message: ChatMessage; /** null = todos da partida */ recipients: string[] | null }
export interface AuditEntry { at: number; kind: string; ok: boolean; userId?: string; gameId?: string; round?: number; code?: string; ip?: string; detail?: unknown }

export interface PersistenceService {
  readonly kind: 'postgres' | 'memory';
  init(): Promise<void>;
  close(): Promise<void>;
  health(): Promise<'up' | 'down'>;

  /** false se o nome ja estiver registrado */
  createUser(user: UserRecord): Promise<boolean>;
  findUserByKey(nameKey: string): Promise<UserRecord | null>;
  findUser(id: string): Promise<UserRecord | null>;
  updateUserName(id: string, name: string): Promise<void>;

  listPresets(userId: string): Promise<PresetRecord[]>;
  /** mesmo nome substitui */
  savePreset(userId: string, id: string, name: string, config: GameConfig): Promise<void>;
  deletePreset(userId: string, id: string): Promise<boolean>;

  createGame(game: NewGame): Promise<void>;
  activeGameIds(): Promise<string[]>;
  loadGame(id: string): Promise<LoadedGame | null>;
  listGames(userId: string): Promise<GameListItem[]>;
  appendAction(gameId: string, entry: LoggedAction, treaties: TreatyChange[]): Promise<void>;
  setDeadline(gameId: string, deadline: number | null): Promise<void>;
  savePlayer(gameId: string, player: GamePlayer): Promise<void>;
  /** Uma unica transacao: retrato, relatorios, batalhas, linhas consultaveis e prazo da proxima fase. */
  commitRound(commit: RoundCommit): Promise<void>;
  /** Encerramento sem resolver rodada (todos abandonaram). */
  finishGame(gameId: string, seq: number, state: GameState, outcome: GameOutcome): Promise<void>;

  getReport(gameId: string, round: number, kingdomId: string): Promise<RoundReport | null>;
  getBattle(gameId: string, battleId: string): Promise<StoredBattle | null>;
  listBattles(gameId: string, kingdomId: string): Promise<BattleSummary[]>;

  addChat(gameId: string, chat: StoredChat): Promise<void>;
  listChat(gameId: string, kingdomId: string, limit: number): Promise<ChatMessage[]>;
  audit(entries: AuditEntry[]): Promise<void>;
}
export const canRead = (chat: StoredChat, kingdomId: string) => chat.recipients === null || chat.recipients.includes(kingdomId);
