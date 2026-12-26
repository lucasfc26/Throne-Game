import type { GamePhase, GameState } from '@throne/shared';
import type { DiplomacyResult, EnginePort, OrderResult } from '../core/engine';
import { SerialQueue } from '../core/serial-queue';
import type { GameAction, GamePlayer, KingdomRow, LoadedGame, OwnershipChange, StoredBattle, TreatyChange } from '../storage/persistence';

/** Partida em memoria. `state` e substituido, nunca alterado: cada acao trabalha numa copia que so vale depois de gravada. */
export class GameSession {
  readonly id: string;
  readonly name: string;
  players: GamePlayer[];
  state: GameState;
  /** estado no inicio da rodada */
  roundStart: GameState;
  /** ultima acao gravada no diario */
  seq: number;
  deadline: number | null;
  previousKeys: Set<string>;
  resolving = false;
  /** muda a cada troca de fase; pedidos feitos numa fase nao valem na seguinte */
  epoch = 0;
  /** quem encerrou a negociacao antes do prazo */
  readonly negotiated = new Set<string>();
  readonly offlineSince = new Map<string, number>();
  readonly queue = new SerialQueue();
  readonly battles = new Map<string, StoredBattle>();
  readonly sentMaps = new Map<string, string>();
  phaseTimer?: NodeJS.Timeout;
  checkTimer?: NodeJS.Timeout;
  botTimer?: NodeJS.Timeout;
  lastUsedAt = Date.now();

  constructor(game: Pick<LoadedGame, 'id' | 'name' | 'players' | 'state' | 'seq' | 'deadline' | 'previousKeys'>, roundStart = game.state) {
    this.roundStart = roundStart;
    this.id = game.id; this.name = game.name; this.players = game.players; this.state = game.state; this.seq = game.seq; this.deadline = game.deadline;
    this.previousKeys = new Set(game.previousKeys);
  }
  get phase(): GamePhase { return this.resolving ? 'resolving' : this.state.phase; }
  get finished() { return this.state.phase === 'finished'; }
  player(userId: string) { return this.players.find((p) => p.userId === userId); }
  kingdom(id: string) { return this.state.kingdoms.find((k) => k.id === id); }
  /** humanos com reino vivo que podem voltar a jogar, inclusive os que a IA esta substituindo */
  get recoverable() { return this.players.filter((p) => p.userId && !p.abandoned && this.kingdom(p.kingdomId)?.alive); }
  /** humanos de quem se espera uma decisao nesta rodada */
  get deciding() { return this.recoverable.filter((p) => !this.kingdom(p.kingdomId)!.isBot); }
  clearTimers() { clearTimeout(this.phaseTimer); clearTimeout(this.checkTimer); clearTimeout(this.botTimer); }
}

/** O mapa nunca muda depois de criado; copia-lo a cada ordem seria desperdicio. */
export function cloneState(state: GameState): GameState {
  const { map, ...rest } = state;
  return { ...structuredClone(rest), map };
}

export type BotMessage = { to: string; from: string; text: string };
export type ActionResult = OrderResult | DiplomacyResult | { ok: true; messages: BotMessage[]; changed: boolean } | { ok: true };

/** Unico caminho de mudanca no meio da rodada: usado ao vivo e ao reaplicar o diario depois de uma queda. */
export function applyAction(engine: EnginePort, state: GameState, a: GameAction): ActionResult {
  switch (a.kind) {
    case 'submit': return engine.submitOrder(state, a.kingdomId, a.order, a.clientOrderId);
    case 'cancel': return engine.cancelOrder(state, a.kingdomId, a.orderId);
    case 'confirm': engine.setConfirmed(state, a.kingdomId, a.confirmed); return { ok: true };
    case 'diplomacy': return engine.applyDiplomacy(state, a.kingdomId, a.action);
    case 'bot_diplomacy': {
      const pacts = () => JSON.stringify([state.treaties, state.proposals, state.wars, state.prisoners]), before = pacts();
      const messages = engine.respondBotDiplomacy(state);
      return { ok: true, messages, changed: messages.length > 0 || pacts() !== before };
    }
    case 'lock': planBots(engine, state); state.phase = 'diplomacy'; return { ok: true };
    case 'abandon': engine.abandonKingdom(state, a.kingdomId, a.becomeBot); return { ok: true };
    case 'restore': engine.restoreKingdom(state, a.kingdomId); return { ok: true };
  }
}
export function planBots(engine: EnginePort, state: GameState) {
  for (const k of state.kingdoms) if (k.isBot && k.alive) engine.planBot(state, k.id);
}

export function diffTreaties(before: GameState, after: GameState): TreatyChange[] {
  const { round } = before, changes: TreatyChange[] = [];
  const old = new Set(before.treaties.map((t) => t.id)), current = new Set(after.treaties.map((t) => t.id));
  for (const t of after.treaties) if (!old.has(t.id)) changes.push({ round, kind: 'signed', type: t.type, a: t.a, b: t.b, detail: { id: t.id, terms: t.terms } });
  for (const t of before.treaties) if (!current.has(t.id)) changes.push({ round, kind: 'ended', type: t.type, a: t.a, b: t.b, detail: { id: t.id } });
  const key = (w: { a: string; b: string }) => [w.a, w.b].sort().join('|');
  const oldWars = new Set(before.wars.map(key)), wars = new Set(after.wars.map(key));
  for (const w of after.wars) if (!oldWars.has(key(w))) changes.push({ round, kind: 'war', type: 'war', a: w.a, b: w.b, detail: null });
  for (const w of before.wars) if (!wars.has(key(w))) changes.push({ round, kind: 'war_ended', type: 'war', a: w.a, b: w.b, detail: null });
  return changes;
}
export function ownershipChanges(before: GameState | null, after: GameState): OwnershipChange[] {
  const old = new Map(before?.territories.map((t) => [t.id, t.ownerId]));
  return after.territories.filter((t) => (before ? old.get(t.id) !== t.ownerId : t.ownerId !== null)).map((t) => ({ territoryId: t.id, ownerId: t.ownerId }));
}
export function kingdomRows(engine: EnginePort, state: GameState): KingdomRow[] {
  const scores = new Map(engine.computeScores(state).map((s) => [s.kingdomId, s.total]));
  return state.kingdoms.map((k) => {
    const land = state.territories.filter((t) => t.ownerId === k.id), last = k.history.at(-1);
    return {
      kingdomId: k.id, name: k.name, alive: k.alive, gold: k.resources.gold, population: land.reduce((n, t) => n + t.population, 0), morale: k.morale, army: last?.army ?? 0,
      territories: land.length, prestige: k.prestige, score: scores.get(k.id) ?? 0,
    };
  });
}
