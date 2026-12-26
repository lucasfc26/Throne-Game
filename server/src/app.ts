import 'reflect-metadata';
import { Catch, HttpException, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ErrorCode } from '@throne/shared';
import type { Response } from 'express';
import { AppModule, type Overrides } from './app.module';
import type { AppConfig } from './core/config';
import { AppError, HTTP_STATUS, internalError } from './core/errors';
import { Logger } from './core/logger';
import { GameService } from './game/game.service';
import { LobbyService } from './lobby/lobby.service';
import { Gateway } from './realtime/gateway';
import { Hub } from './realtime/hub';

/** Todo erro HTTP sai como { code, message } em portugues. */
@Catch()
class ErrorFilter implements ExceptionFilter {
  constructor(private readonly log: Logger) {}
  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (err instanceof AppError) return res.status(HTTP_STATUS[err.code]).json({ code: err.code, message: err.message });
    const status = err instanceof HttpException ? err.getStatus() : 500;
    if (status < 500) {
      const code: ErrorCode = status === 404 ? 'NOT_FOUND' : 'BAD_MESSAGE';
      return res.status(status).json({ code, message: code === 'NOT_FOUND' ? 'Endereço não encontrado.' : 'Requisição inválida.' });
    }
    this.log.error('Falha em requisição HTTP', { err });
    return res.status(500).json({ code: 'INTERNAL', message: internalError().message });
  }
}

/** Monta e liga o servidor. Usado pelo main e pelos testes (porta 0 = efemera). */
export async function startApp(config: AppConfig, over: Overrides = {}): Promise<NestExpressApplication> {
  const log = new Logger(config.LOG_LEVEL);
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(config, log, over), { logger: new Logger(config.LOG_LEVEL === 'info' ? 'warn' : config.LOG_LEVEL), bodyParser: false, abortOnError: false });
  app.set('trust proxy', config.TRUST_PROXY);
  app.disable('x-powered-by');
  app.useBodyParser('json', { limit: '16kb' });
  app.useGlobalFilters(new ErrorFilter(log));
  await app.init();
  await app.get(Hub).resetPresence();
  await app.get(GameService).restoreAll();
  await app.get(LobbyService).restoreAll();
  app.get(Gateway).start();
  await app.listen(config.PORT, config.HOST);
  log.info('THRONE no ar', { url: await app.getUrl(), storage: config.THRONE_STORAGE, redis: config.THRONE_REDIS });
  return app;
}
