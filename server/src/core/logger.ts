import type { LoggerService } from '@nestjs/common';

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 99 } as const;
export type LogLevel = keyof typeof LEVELS;
type Fields = Record<string, unknown>;

/** Log estruturado: uma linha JSON por evento. Nunca registrar senhas, tokens nem conteudo de ordens. */
export class Logger implements LoggerService {
  constructor(private readonly level: LogLevel = 'info', private readonly base: Fields = {}) {}
  child(base: Fields) { return new Logger(this.level, { ...this.base, ...base }); }
  debug(msg: unknown, extra?: unknown) { this.write('debug', msg, extra); }
  info(msg: string, extra?: Fields) { this.write('info', msg, extra); }
  log(msg: unknown, extra?: unknown) { this.write('info', msg, extra); }
  warn(msg: unknown, extra?: unknown) { this.write('warn', msg, extra); }
  error(msg: unknown, extra?: unknown, ...rest: unknown[]) { this.write('error', msg, extra, rest); }
  fatal(msg: unknown, extra?: unknown) { this.write('error', msg, extra); }

  private write(level: LogLevel, msg: unknown, extra?: unknown, rest: unknown[] = []) {
    if (LEVELS[level] < LEVELS[this.level]) return;
    const fields = extra instanceof Error ? { err: errorInfo(extra) } : typeof extra === 'object' && extra ? { ...(extra as Fields) } : extra !== undefined ? { context: extra } : {};
    if ('err' in fields && fields.err instanceof Error) fields.err = errorInfo(fields.err);
    const line = { at: new Date().toISOString(), level, msg: msg instanceof Error ? errorInfo(msg) : msg, ...this.base, ...fields, ...(rest.length ? { rest } : {}) };
    (level === 'error' ? process.stderr : process.stdout).write(`${JSON.stringify(line)}\n`);
  }
}
const errorInfo = (e: Error) => ({ name: e.name, message: e.message, stack: e.stack });
