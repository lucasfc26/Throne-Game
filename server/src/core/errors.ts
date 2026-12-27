import type { ErrorCode } from '@throne/shared';
import type { ZodError } from 'zod';

/** Erro esperado, seguro para mostrar ao jogador. Qualquer outro vira INTERNAL sem detalhes. */
export class AppError extends Error {
  constructor(readonly code: ErrorCode, message: string) { super(message); }
}
export const HTTP_STATUS: Record<ErrorCode, number> = {
  BAD_MESSAGE: 400, UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, REPLAY: 409, RATE_LIMIT: 429, WRONG_PHASE: 409, INVALID_ORDER: 422,
  INSUFFICIENT_RESOURCES: 422, LOBBY_FULL: 409, WRONG_PASSWORD: 403, NOT_READY: 409, VERSION: 426, CONFLICT: 409, INTERNAL: 500,
};
export const internalError = () => new AppError('INTERNAL', 'Erro interno do servidor. Tente novamente.');

/** Resumo curto e em portugues de uma falha de validacao, sem devolver o conteudo recebido. */
export function validationError(error: ZodError): AppError {
  const issue = error.issues[0];
  const path = issue?.path.join('.') || 'mensagem';
  return new AppError('BAD_MESSAGE', `Dados inválidos em "${path}".`);
}
