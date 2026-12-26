import { Body, Controller, HttpCode, Inject, Ip, Post } from '@nestjs/common';
import { GuestSchema, RegisterSchema } from '@throne/shared';
import type { ZodType, ZodTypeDef } from 'zod';
import { CONFIG, type AppConfig } from '../core/config';
import { AppError } from '../core/errors';
import { KV, type KvStore } from '../kv/kv';
import { AuthService } from './auth.service';

const FIELD_HINT: Record<string, string> = {
  name: 'O nome deve ter de 3 a 20 caracteres: letras, números, espaço, ponto, hífen ou sublinhado.', password: 'A senha deve ter de 6 a 72 caracteres.',
};
const FAILURES_ALLOWED = 10, FAILURE_WINDOW_MS = 10 * 60_000;

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService, @Inject(KV) private readonly kv: KvStore, @Inject(CONFIG) private readonly config: AppConfig) {}

  @Post('register') @HttpCode(201)
  async register(@Body() body: unknown, @Ip() ip: string) {
    this.localOnly();
    await this.limit(ip);
    const { name, password } = parse(RegisterSchema, body);
    return this.auth.register(name, password, ip);
  }
  @Post('login') @HttpCode(200)
  async login(@Body() body: unknown, @Ip() ip: string) {
    this.localOnly();
    await this.limit(ip);
    const { name, password } = parse(RegisterSchema, body);
    // por origem e conta: freia adivinhacao sem deixar terceiros bloquearem a conta de alguem
    const key = `login:${ip}:${name.toLowerCase()}`;
    if (Number((await this.kv.get(key)) ?? 0) >= FAILURES_ALLOWED) throw new AppError('RATE_LIMIT', 'Muitas tentativas com senha errada. Aguarde alguns minutos.');
    try { const session = await this.auth.login(name, password, ip); await this.kv.del(key); return session; } catch (err) {
      if (err instanceof AppError) await this.kv.hit(key, FAILURE_WINDOW_MS);
      throw err;
    }
  }
  @Post('guest') @HttpCode(201)
  async guest(@Body() body: unknown, @Ip() ip: string) {
    this.localOnly();
    await this.limit(ip);
    return this.auth.guest(parse(GuestSchema, body).name, ip);
  }
  @Post('masel') @HttpCode(200)
  async masel(@Body() body: unknown, @Ip() ip: string) {
    await this.limit(ip);
    const token = (body as { token?: unknown } | null)?.token;
    if (typeof token !== 'string') throw new AppError('UNAUTHENTICATED', 'Abra o jogo pela MaselCorp Games.');
    return this.auth.masel(token, ip);
  }

  private localOnly() {
    if (process.env.MASEL_CLIENT_ID) throw new AppError('FORBIDDEN', 'Entre pela MaselCorp Games.');
  }

  private async limit(ip: string) {
    if ((await this.kv.hit(`auth:${ip}`, 60_000)) > this.config.RATE_AUTH_PER_MIN) throw new AppError('RATE_LIMIT', 'Muitas tentativas. Aguarde um minuto.');
  }
}
function parse<T>(schema: ZodType<T, ZodTypeDef, unknown>, body: unknown): T {
  const parsed = schema.safeParse(body ?? {});
  if (parsed.success) return parsed.data;
  throw new AppError('BAD_MESSAGE', FIELD_HINT[String(parsed.error.issues[0]?.path[0])] ?? 'Dados inválidos.');
}
