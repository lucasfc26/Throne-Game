import * as engine from '@throne/engine';
import type {
  BattleRecord, DiplomacyAction, EmblemId, ErrorCode, GameConfig, GameState, KingdomColor, KingdomView, MapView, MarchOrder, MarchPreview, Order, RoundReport, ScoreRow,
} from '@throne/shared';

/** Token de injecao do motor. */
export const ENGINE = Symbol('ENGINE');

export interface PlayerSetup { id: string; name: string; kingdomName: string; color: KingdomColor; emblem: EmblemId; isBot: boolean; difficulty?: 'easy' | 'normal' | 'hard' }
export type Refusal = { ok: false; code: ErrorCode; error: string };
export type OrderResult = { ok: true; orderId: string; duplicate?: boolean } | Refusal;
export type DiplomacyResult = { ok: true; notify: { to: string; text: string }[] } | Refusal;
export interface ResolveOptions { discardUnconfirmed?: string[]; defensiveUnconfirmed?: string[] }
/** Opaco: so o motor le. Guardar como JSON e nunca enviar sem projectReport. */
export type FullReport = { readonly __opaque?: never } & object;

/** O que o servidor usa do motor (documentation/ENGINE_API.md). Permite trocar por um falso nos testes. */
export interface EnginePort {
  createGame(config: GameConfig, players: PlayerSetup[], seed: number): GameState;
  submitOrder(state: GameState, kingdomId: string, order: Order, clientOrderId: string): OrderResult;
  cancelOrder(state: GameState, kingdomId: string, orderId: string): OrderResult;
  setConfirmed(state: GameState, kingdomId: string, confirmed: boolean): void;
  applyDiplomacy(state: GameState, kingdomId: string, action: DiplomacyAction): DiplomacyResult;
  planBot(state: GameState, kingdomId: string): void;
  respondBotDiplomacy(state: GameState): { to: string; from: string; text: string }[];
  resolveRound(state: GameState, options: ResolveOptions): { report: FullReport; battles: BattleRecord[] };
  projectView(state: GameState, kingdomId: string): KingdomView;
  projectMap(state: GameState, kingdomId: string): MapView;
  projectReport(state: GameState, report: FullReport, kingdomId: string): RoundReport;
  canSeeBattle(state: GameState, report: FullReport, battleId: string, kingdomId: string): boolean;
  previewMarch(state: GameState, kingdomId: string, order: MarchOrder): MarchPreview;
  abandonKingdom(state: GameState, kingdomId: string, becomeBot: boolean): void;
  restoreKingdom(state: GameState, kingdomId: string): void;
  computeScores(state: GameState): ScoreRow[];
}
export const realEngine = engine as unknown as EnginePort;
