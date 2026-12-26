import { Injectable } from '@nestjs/common';
import { ClientMessages, type ClientMessageType, type ClientPayload, type UserInfo } from '@throne/shared';
import { AppError, validationError } from '../core/errors';
import type { Connection, Reply } from './connection';

export interface Context { conn: Connection; user: UserInfo }
type Handler<T extends ClientMessageType> = (ctx: Context, data: ClientPayload<T>) => Promise<Reply<T>> | Reply<T>;

/** Cada modulo registra os pedidos que atende; o roteador valida o conteudo antes de entregar. */
@Injectable()
export class Router {
  private readonly handlers = new Map<string, Handler<ClientMessageType>>();

  on<T extends ClientMessageType>(type: T, handler: Handler<T>) {
    if (this.handlers.has(type)) throw new Error(`Pedido registrado duas vezes: ${type}`);
    this.handlers.set(type, handler as unknown as Handler<ClientMessageType>);
  }
  /** Garante, na partida do servidor, que todo pedido do contrato tem dono ('auth' e 'ping' sao do gateway). */
  assertComplete() {
    const missing = Object.keys(ClientMessages).filter((t) => t !== 'auth' && t !== 'ping' && !this.handlers.has(t));
    if (missing.length) throw new Error(`Pedidos sem tratamento: ${missing.join(', ')}`);
  }
  async dispatch(ctx: Context, type: string, data: unknown): Promise<unknown> {
    const handler = this.handlers.get(type);
    if (!handler) throw new AppError('BAD_MESSAGE', 'Tipo de mensagem desconhecido.');
    return handler(ctx, parsePayload(type as ClientMessageType, data) as never);
  }
}
export function parsePayload<T extends ClientMessageType>(type: T, data: unknown): ClientPayload<T> {
  const parsed = ClientMessages[type].safeParse(data ?? {});
  if (!parsed.success) throw validationError(parsed.error);
  return parsed.data as ClientPayload<T>;
}
