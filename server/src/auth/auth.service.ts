import { createHash, randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { UserInfo } from '@throne/shared';
import { compare, hash } from 'bcryptjs';
import { sign, verify } from 'jsonwebtoken';
import { CONFIG, type AppConfig } from '../core/config';
import { AppError } from '../core/errors';
import { AuditService } from '../ops/audit.service';
import { DB, type PersistenceService, type UserRecord } from '../storage/persistence';

export interface Session { token: string; user: UserInfo }
const nameKey = (name: string) => name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
/** bcrypt so le 72 bytes; o resumo previo faz a senha inteira contar, mesmo com acentos. */
const digest = (password: string) => createHash('sha256').update(password, 'utf8').digest('base64');
export const hashPassword = (password: string, rounds: number) => hash(digest(password), rounds);
export const checkPassword = (password: string, stored: string) => compare(digest(password), stored);

@Injectable()
export class AuthService {
  /** Comparado quando a conta nao existe, para que o tempo de resposta nao revele nomes registrados. */
  private readonly decoy: Promise<string>;
  constructor(@Inject(CONFIG) private readonly config: AppConfig, @Inject(DB) private readonly db: PersistenceService, @Inject(AuditService) private readonly audit: AuditService) {
    this.decoy = hashPassword(randomUUID(), config.BCRYPT_ROUNDS);
  }

  async register(name: string, password: string, ip: string): Promise<Session> {
    const user: UserRecord = { id: randomUUID(), name, nameKey: nameKey(name), passwordHash: await hashPassword(password, this.config.BCRYPT_ROUNDS), guest: false };
    const created = await this.db.createUser(user);
    this.audit.record('auth.register', created, { userId: created ? user.id : undefined, code: created ? undefined : 'CONFLICT', ip });
    if (!created) throw new AppError('CONFLICT', 'Este nome já está em uso.');
    return this.session(user);
  }
  async login(name: string, password: string, ip: string): Promise<Session> {
    const user = await this.db.findUserByKey(nameKey(name));
    const valid = await checkPassword(password, user?.passwordHash ?? (await this.decoy));
    this.audit.record('auth.login', valid && user !== null, { userId: user?.id, code: valid ? undefined : 'WRONG_PASSWORD', ip });
    if (!user || !valid) throw new AppError('WRONG_PASSWORD', 'Nome ou senha incorretos.');
    return this.session(user);
  }
  async guest(name: string, ip: string): Promise<Session> {
    if (await this.db.findUserByKey(nameKey(name))) throw new AppError('CONFLICT', 'Este nome pertence a uma conta registrada.');
    const user: UserRecord = { id: randomUUID(), name, nameKey: null, passwordHash: null, guest: true };
    await this.db.createUser(user);
    this.audit.record('auth.guest', true, { userId: user.id, ip });
    return this.session(user);
  }
  async verify(token: string): Promise<UserInfo> {
    const expired = new AppError('UNAUTHENTICATED', 'Sessão expirada. Entre novamente.');
    let subject: string | undefined;
    try { subject = (verify(token, this.config.JWT_SECRET, { algorithms: ['HS256'], issuer: 'throne' }) as { sub?: string }).sub; } catch { throw expired; }
    const user = subject ? await this.db.findUser(subject) : null;
    if (!user) throw expired;
    return info(user);
  }
  private session(user: UserRecord): Session {
    const token = sign({}, this.config.JWT_SECRET, { algorithm: 'HS256', subject: user.id, issuer: 'throne', expiresIn: `${this.config.JWT_DAYS}d` });
    return { token, user: info(user) };
  }
}
const info = (u: UserRecord): UserInfo => ({ id: u.id, name: u.name, guest: u.guest });
