import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { ChatMessage, ClientPayload, KingdomColor, UserInfo } from '@throne/shared';
import { CONFIG, type AppConfig } from '../core/config';
import { AppError } from '../core/errors';
import { Logger } from '../core/logger';
import { Notifier } from '../game/notifier';
import type { GameSession } from '../game/session';
import { SessionStore } from '../game/session-store';
import { KV, type KvStore } from '../kv/kv';
import { Router } from '../realtime/router';
import { DB, type PersistenceService } from '../storage/persistence';

const HISTORY = 100;
/** O chat da sala pertence ao LobbyService; a interface evita dependencia circular. */
export interface LobbyChat { post(user: UserInfo, text: string): void; history(userId: string): ChatMessage[] }
// eslint-disable-next-line no-control-regex
const clean = (text: string) => text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').trim();
export function chatMessage(channel: ChatMessage['channel'], from: { id: string; name: string; color: KingdomColor } | null, text: string, toId?: string): ChatMessage {
  return { id: randomUUID(), channel, fromId: from?.id ?? null, fromName: from?.name ?? 'Arauto', color: from?.color ?? null, ...(toId ? { toId } : {}), text, at: Date.now() };
}

/** Conversas e avisos. Mensagens privadas e de alianca so chegam (e so aparecem no historico) para os destinatarios. */
@Injectable()
export class ChatService {
  lobby?: LobbyChat;
  constructor(
    @Inject(Router) router: Router, @Inject(SessionStore) private readonly store: SessionStore, @Inject(Notifier) private readonly notifier: Notifier,
    @Inject(DB) private readonly db: PersistenceService, @Inject(KV) private readonly kv: KvStore, @Inject(CONFIG) private readonly config: AppConfig, @Inject(Logger) private readonly log: Logger,
  ) {
    router.on('chat.send', ({ user }, d) => this.post(user, d));
    router.on('chat.history', ({ user }) => this.history(user.id));
  }

  private async post(user: UserInfo, d: ClientPayload<'chat.send'>) {
    if ((await this.kv.hit(`chat:${user.id}`, 10_000)) > this.config.RATE_CHAT_PER_10S) throw new AppError('RATE_LIMIT', 'Você está enviando mensagens rápido demais.');
    const text = clean(d.text);
    if (!text) throw new AppError('BAD_MESSAGE', 'Mensagem vazia.');
    if (d.channel === 'lobby') { this.lobby?.post(user, text); return; }

    const { session, player } = this.store.require(user.id), me = player.kingdomId;
    const message = (to?: string) => chatMessage(d.channel, { id: me, name: player.name, color: player.color }, text, to);
    if (d.channel === 'global') return this.deliver(session, message(), null);
    if (d.channel === 'private') {
      if (!d.to || d.to === me || !session.kingdom(d.to)) throw new AppError('NOT_FOUND', 'Destinatário não encontrado.');
      return this.deliver(session, message(d.to), [me, d.to]);
    }
    const allies = session.state.treaties.filter((t) => t.type === 'alliance' && (t.a === me || t.b === me)).map((t) => (t.a === me ? t.b : t.a));
    if (!allies.length) throw new AppError('CONFLICT', 'Você não tem aliados no momento.');
    return this.deliver(session, message(), [me, ...new Set(allies)]);
  }
  private async history(userId: string) {
    const gameId = this.store.currentId(userId);
    if (!gameId) return { messages: this.lobby?.history(userId) ?? [] };
    return { messages: await this.db.listChat(gameId, this.store.require(userId).player.kingdomId, HISTORY) };
  }

  private async deliver(session: GameSession, message: ChatMessage, recipients: string[] | null) {
    await this.db.addChat(session.id, { message, recipients });
    for (const p of session.players) if (!recipients || recipients.includes(p.kingdomId)) this.notifier.send(session, p.kingdomId, 'chat.message', message);
  }
  /** Avisos e falas de bots sao cortesia: uma falha ao grava-los nao pode interromper a partida. */
  private async courtesy(session: GameSession, message: ChatMessage, recipients: string[] | null) {
    await this.deliver(session, message, recipients).catch((err: unknown) => this.log.warn('Aviso não entregue', { gameId: session.id, err }));
  }
  /** Aviso do sistema: para um reino ou, sem `to`, para todos. */
  system(session: GameSession, text: string, to?: string) { return this.courtesy(session, chatMessage('system', null, text, to), to ? [to] : null); }
  async fromBot(session: GameSession, from: string, to: string, text: string) {
    const bot = session.kingdom(from);
    if (bot) await this.courtesy(session, chatMessage('private', { id: from, name: bot.rulerName, color: bot.color }, text, to), [from, to]);
  }
}
