import { z } from 'zod';
import { GameConfigSchema, type GameConfig } from './config';
import { COLOR_HEX, EMBLEMS, KINGDOM_COLORS, type EmblemId, type GamePhase, type KingdomColor } from './enums';
import { DiplomacyActionSchema, OrderSchema } from './orders';
import type { BattleRecord } from './battle';
import type { Catalog } from './content';
import type { GameOutcome } from './state';
import type { KingdomView, MapView, MarchPreview, RoundReport } from './view';

/**
 * Envelope cliente -> servidor: { id, seq, t, d }
 *  id  = identificador do pedido (string), devolvido em 're'
 *  seq = inteiro estritamente crescente por conexao; valores repetidos/antigos sao rejeitados (anti-replay)
 * Envelope servidor -> cliente: { t, d, re? }
 * Toda requisicao recebe exatamente uma resposta: { t:'ok', d, re } ou { t:'error', d:{code,message}, re }.
 */
/** Sobe quando cliente e servidor deixam de se entender. O cliente repete o numero em client/autoload/net.gd. */
export const PROTOCOL_VERSION = 2;
export const EnvelopeSchema = z.object({ id: z.string().min(1).max(64), seq: z.number().int().positive(), t: z.string().max(40), d: z.unknown().optional() }).strict();

const id = z.string().min(1).max(64);
const none = z.object({}).strict();
export const ClientMessages = {
  /** protocol ausente = cliente anterior ao controle de versao */
  'auth': z.object({ token: z.string().max(2000), protocol: z.number().int().positive().default(1) }).strict(),
  'ping': none,
  'lobby.list': none,
  'lobby.create': z.object({ name: z.string().trim().min(3).max(40), password: z.string().max(40).default(''), config: GameConfigSchema }).strict(),
  /** code: codigo de 6 letras para convidar amigos */
  'lobby.join': z.object({ code: z.string().min(1).max(40), password: z.string().max(40).default('') }).strict(),
  /** entra na sala aberta mais cheia, sem senha; sem nenhuma, abre uma */
  'lobby.quick': none,
  'lobby.leave': none,
  'lobby.config': z.object({ config: GameConfigSchema }).strict(),
  'lobby.identity': z.object({ kingdomName: z.string().trim().min(2).max(24), color: z.enum(KINGDOM_COLORS), emblem: z.enum(EMBLEMS) }).strict(),
  'lobby.ready': z.object({ ready: z.boolean() }).strict(),
  'lobby.kick': z.object({ memberId: id }).strict(),
  'lobby.addBot': z.object({ difficulty: z.enum(['easy', 'normal', 'hard']) }).strict(),
  'lobby.start': none,
  'preset.list': none,
  'preset.save': z.object({ name: z.string().trim().min(2).max(40), config: GameConfigSchema }).strict(),
  'preset.delete': z.object({ presetId: id }).strict(),
  'game.list': none,
  'game.join': z.object({ gameId: id }).strict(),
  'game.leave': none,
  'game.abandon': none,
  /** clientOrderId: chave unica gerada pelo cliente; repetir a mesma chave nao duplica a ordem */
  'order.submit': z.object({ clientOrderId: id, order: OrderSchema }).strict(),
  'order.cancel': z.object({ orderId: id }).strict(),
  /** `round`: rodada a que a confirmacao se refere; recusada se a partida ja estiver em outra. */
  'turn.confirm': z.object({ confirmed: z.boolean(), round: z.number().int().positive().optional() }).strict(),
  'preview.march': z.object({ order: OrderSchema }).strict(),
  'dip.action': z.object({ action: DiplomacyActionSchema }).strict(),
  'battle.get': z.object({ battleId: id }).strict(),
  'battle.list': none,
  'report.get': z.object({ round: z.number().int().min(1) }).strict(),
  'chat.send': z.object({ channel: z.enum(['lobby', 'global', 'private', 'alliance']), to: id.optional(), text: z.string().trim().min(1).max(300) }).strict(),
  'chat.history': none,
} as const;
export type ClientMessageType = keyof typeof ClientMessages;
export type ClientPayload<T extends ClientMessageType> = z.infer<(typeof ClientMessages)[T]>;

export interface UserInfo { id: string; name: string; guest: boolean }
export interface LobbyMember {
  id: string; userId: string | null; name: string; isBot: boolean; difficulty?: 'easy' | 'normal' | 'hard'; isHost: boolean; ready: boolean; online: boolean;
  kingdomName: string; color: KingdomColor; emblem: EmblemId;
}
export interface LobbyView { id: string; code: string; name: string; hasPassword: boolean; hostId: string; config: GameConfig; members: LobbyMember[]; status: 'open' | 'starting' | 'in_game' }
export interface LobbyListItem {
  /** sala aberta: id da sala; em partida: id da partida */ id: string;
  /** vazio em partida: ninguem mais entra */ code: string;
  name: string; hasPassword: boolean; players: number; maxPlayers: number; preset: string; hostName: string;
  status: 'open' | 'in_game'; /** rodada atual, so em partida */ round: number | null; /** quem pediu a lista ja faz parte */ mine: boolean;
}
export interface GameListItem { gameId: string; name: string; round: number; kingdomName: string; color: KingdomColor; status: 'active' | 'finished'; players: string[]; updatedAt: string }
export interface ChatMessage { id: string; channel: 'lobby' | 'global' | 'private' | 'alliance' | 'system'; fromId: string | null; fromName: string; color: KingdomColor | null; toId?: string; text: string; at: number }
export interface PhaseInfo { gameId: string; round: number; phase: GamePhase; /** ms restantes; null = sem limite */ remainingMs: number | null; /** ids de reinos que ja confirmaram */ confirmed: string[]; online: string[] }

/** Mensagens espontaneas do servidor. */
export interface ServerPush {
  'lobby.state': { lobby: LobbyView };
  'lobby.closed': { reason: string };
  'game.started': { gameId: string };
  'game.phase': PhaseInfo;
  'game.map': MapView;
  'game.state': KingdomView;
  /** apos a resolucao; em seguida chegam game.map e game.state */
  'game.report': RoundReport;
  'game.over': GameOutcome;
  'chat.message': ChatMessage;
  'session.replaced': { reason: string };
}
/** Conteudo de 'ok' por requisicao (as demais devolvem {}). */
export interface ServerReply {
  'auth': { user: UserInfo; catalog: Catalog; activeGameId: string | null; lobby: LobbyView | null };
  'ping': { now: number };
  'lobby.list': { lobbies: LobbyListItem[] };
  'lobby.create': { lobby: LobbyView }; 'lobby.join': { lobby: LobbyView }; 'lobby.quick': { lobby: LobbyView };
  'preset.list': { presets: { id: string; name: string; config: GameConfig }[] };
  'game.list': { games: GameListItem[] };
  'game.join': { gameId: string };
  'order.submit': { orderId: string };
  'preview.march': MarchPreview;
  'battle.get': BattleRecord;
  'battle.list': { battles: import('./battle').BattleSummary[] };
  'report.get': RoundReport;
  'chat.history': { messages: ChatMessage[] };
}
export type ErrorCode =
  | 'BAD_MESSAGE' | 'UNAUTHENTICATED' | 'FORBIDDEN' | 'NOT_FOUND' | 'REPLAY' | 'RATE_LIMIT' | 'WRONG_PHASE' | 'INVALID_ORDER'
  | 'VERSION' | 'INSUFFICIENT_RESOURCES' | 'LOBBY_FULL' | 'WRONG_PASSWORD' | 'NOT_READY' | 'CONFLICT' | 'INTERNAL';

/** HTTP (mesma porta): POST /auth/register {name,password} | /auth/login {name,password} | /auth/guest {name} -> { token, user }. GET /health -> { status, version, protocol } */
export const RegisterSchema = z.object({ name: z.string().trim().min(3).max(20).regex(/^[\p{L}\p{N} _.-]+$/u), password: z.string().min(6).max(72) }).strict();
export const GuestSchema = z.object({ name: z.string().trim().min(3).max(20).regex(/^[\p{L}\p{N} _.-]+$/u) }).strict();
export { COLOR_HEX };
