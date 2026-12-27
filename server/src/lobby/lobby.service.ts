import { randomInt, randomUUID } from 'node:crypto';
import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import {
  EMBLEMS, KINGDOM_COLORS, PRESETS, type ChatMessage, type ClientPayload, type GameConfig, type LobbyListItem, type LobbyMember, type LobbyView, type UserInfo,
} from '@throne/shared';
import { checkPassword, hashPassword } from '../auth/auth.service';
import { chatMessage, ChatService } from '../chat/chat.service';
import { CONFIG, type AppConfig } from '../core/config';
import { AppError, internalError } from '../core/errors';
import { Logger } from '../core/logger';
import { SerialQueue } from '../core/serial-queue';
import { GameService } from '../game/game.service';
import { KV, type KvStore } from '../kv/kv';
import { AuditService } from '../ops/audit.service';
import { Metrics } from '../ops/metrics';
import { Hub } from '../realtime/hub';
import { Router, type Context } from '../realtime/router';

type Member = Omit<LobbyMember, 'isHost' | 'online'> & { offlineSince: number | null };
interface Lobby { id: string; code: string; name: string; passwordHash: string | null; hostId: string; config: GameConfig; status: LobbyView['status']; members: Member[]; banned: string[]; chat: ChatMessage[] }

const INDEX = 'lobbies', TTL_MS = 6 * 3_600_000, CHAT_KEPT = 100, PASSWORD_ROUNDS = 8, WRONG_ALLOWED = 8;
/** Sem I e O, faceis de confundir ao ditar o codigo. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const BOT_NAMES = ['Aldric', 'Isolda', 'Godofredo', 'Leonor', 'Tristão', 'Urraca', 'Martim', 'Beatriz', 'Vasco', 'Helena'];
const BOT_REALMS = ['Valdoria', 'Pedralva', 'Montescuro', 'Ravenna do Norte', 'Altaguarda', 'Corvália', 'Brumafria', 'Solverde', 'Ferromonte', 'Lagoalta'];
const same = (a: string, b: string) => a.localeCompare(b, 'pt', { sensitivity: 'base' }) === 0;

/** Salas de espera. Vivem neste processo, com copia no Redis para sobreviver a um reinicio. */
@Injectable()
export class LobbyService implements OnModuleDestroy {
  private readonly lobbies = new Map<string, Lobby>();
  private readonly byUser = new Map<string, string>();
  private readonly queue = new SerialQueue();
  private readonly cleaner: NodeJS.Timeout;

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig, @Inject(Router) router: Router, @Inject(Hub) private readonly hub: Hub, @Inject(KV) private readonly kv: KvStore,
    @Inject(GameService) private readonly games: GameService, @Inject(ChatService) chat: ChatService, @Inject(AuditService) private readonly audit: AuditService,
    @Inject(Metrics) private readonly metrics: Metrics, @Inject(Logger) private readonly log: Logger,
  ) {
    router.on('lobby.list', ({ user }) => ({ lobbies: [...this.list(user.id), ...this.games.running(user.id)] }));
    router.on('lobby.create', ({ user }, d) => this.create(user, d));
    router.on('lobby.join', (ctx, d) => this.join(ctx, d));
    router.on('lobby.quick', ({ user }) => this.quick(user));
    router.on('lobby.leave', ({ user }) => this.locked(() => this.remove(this.own(user.id), user.id)));
    router.on('lobby.config', ({ user }, d) => this.locked(() => {
      const lobby = this.hosted(user.id);
      checkConfig(d.config);
      if (d.config.maxPlayers < lobby.members.length) throw new AppError('CONFLICT', 'Há mais participantes na sala do que o novo limite.');
      lobby.config = d.config;
      // ninguem fica pronto para regras que nao viu
      for (const m of lobby.members) if (!m.isBot) m.ready = false;
      this.changed(lobby);
    }));
    router.on('lobby.identity', ({ user }, d) => this.locked(() => {
      const lobby = this.open(user.id), others = lobby.members.filter((m) => m.id !== user.id);
      if (others.some((m) => m.color === d.color)) throw new AppError('CONFLICT', 'Esta cor já foi escolhida.');
      if (others.some((m) => same(m.kingdomName, d.kingdomName))) throw new AppError('CONFLICT', 'Já existe um reino com este nome na sala.');
      Object.assign(member(lobby, user.id), d);
      this.changed(lobby);
    }));
    router.on('lobby.ready', ({ user }, d) => this.locked(() => { const lobby = this.open(user.id); member(lobby, user.id).ready = d.ready; this.changed(lobby); }));
    router.on('lobby.kick', ({ user }, d) => this.locked(() => {
      const lobby = this.hosted(user.id), target = lobby.members.find((m) => m.id === d.memberId);
      if (!target) throw new AppError('NOT_FOUND', 'Participante não encontrado.');
      if (target.id === user.id) throw new AppError('CONFLICT', 'Você não pode remover a si mesmo.');
      if (target.userId) { lobby.banned.push(target.userId); this.hub.send(target.userId, 'lobby.closed', { reason: 'Você foi removido da sala pelo anfitrião.' }); }
      return this.remove(lobby, target.id);
    }));
    router.on('lobby.addBot', ({ user }, d) => this.locked(() => {
      const lobby = this.hosted(user.id);
      if (lobby.members.length >= lobby.config.maxPlayers) throw new AppError('LOBBY_FULL', 'A sala está cheia.');
      const name = BOT_NAMES.find((n) => !lobby.members.some((m) => m.name === n))!, realm = BOT_REALMS.find((r) => !lobby.members.some((m) => same(m.kingdomName, r)))!;
      lobby.members.push({ id: `bot_${randomUUID().slice(0, 8)}`, userId: null, name, isBot: true, difficulty: d.difficulty, ready: true, kingdomName: realm, ...freeIdentity(lobby), offlineSince: null });
      this.changed(lobby);
    }));
    router.on('lobby.start', ({ user }) => this.start(user.id));
    chat.lobby = {
      post: (user, text) => {
        const lobby = this.own(user.id), me = member(lobby, user.id), message = chatMessage('lobby', { id: user.id, name: user.name, color: me.color }, text);
        lobby.chat = [...lobby.chat, message].slice(-CHAT_KEPT);
        for (const m of lobby.members) this.hub.send(m.userId, 'chat.message', message);
        this.save(lobby);
      },
      history: (userId) => this.lobbies.get(this.byUser.get(userId) ?? '')?.chat ?? [],
    };
    hub.onOffline((userId) => this.presence(userId, false));
    this.cleaner = setInterval(() => void this.locked(() => this.cleanup()), Math.min(10_000, config.THRONE_LOBBY_OFFLINE_MS)).unref();
  }
  onModuleDestroy() { clearInterval(this.cleaner); }

  viewFor(userId: string): LobbyView | null { const lobby = this.lobbies.get(this.byUser.get(userId) ?? ''); return lobby ? this.view(lobby) : null; }
  userOnline(userId: string) { this.presence(userId, true); }

  async restoreAll() {
    for (const id of await this.kv.members(INDEX)) {
      const saved = await this.kv.get(`lobby:${id}`);
      if (!saved) { await this.kv.remove(INDEX, id); continue; }
      const lobby = JSON.parse(saved) as Lobby;
      lobby.status = 'open';
      for (const m of lobby.members) if (!m.isBot) { m.offlineSince = Date.now(); this.byUser.set(m.id, lobby.id); }
      this.lobbies.set(id, lobby);
    }
    this.metrics.lobbies.set(this.lobbies.size);
  }

  // ---- entrada ----
  private async create(user: UserInfo, d: ClientPayload<'lobby.create'>) {
    checkConfig(d.config);
    const passwordHash = d.password ? await hashPassword(d.password, PASSWORD_ROUNDS) : null;
    await this.games.leave(user.id);
    return this.locked(() => {
      this.requireFree(user.id);
      return { lobby: this.view(this.openLobby(user, d.name, passwordHash, d.config)) };
    });
  }
  private openLobby(user: UserInfo, name: string, passwordHash: string | null, config: GameConfig): Lobby {
    const lobby: Lobby = { id: randomUUID(), code: this.newCode(), name, passwordHash, hostId: user.id, config, status: 'open', members: [], banned: [], chat: [] };
    this.lobbies.set(lobby.id, lobby);
    this.metrics.lobbies.set(this.lobbies.size);
    void this.kv.add(INDEX, lobby.id);
    this.enter(lobby, user);
    return lobby;
  }
  /** Escolher e entrar no mesmo passo da fila: dois jogadores ao mesmo tempo caem na mesma sala, nunca em duas vazias. */
  private quick(user: UserInfo) {
    return this.locked(async () => {
      this.requireFree(user.id);
      await this.games.leave(user.id);
      const waiting = [...this.lobbies.values()].filter((l) => l.status === 'open' && !l.passwordHash && l.members.length < l.config.maxPlayers && !l.banned.includes(user.id) && this.hub.isOnline(l.hostId));
      const lobby = waiting.sort((a, b) => b.members.length - a.members.length)[0];
      if (!lobby) return { lobby: this.view(this.openLobby(user, `Sala de ${user.name}`, null, PRESETS.quick.config)) };
      this.enter(lobby, user);
      return { lobby: this.view(lobby) };
    });
  }
  private async join({ user, conn }: Context, d: ClientPayload<'lobby.join'>) {
    const code = d.code.trim().toUpperCase(), found = [...this.lobbies.values()].find((l) => l.code === code || l.id === d.code);
    if (!found) throw new AppError('NOT_FOUND', 'Sala não encontrada. Confira o código: ela pode ter fechado ou já estar em partida.');
    if (found.members.some((m) => m.id === user.id)) return { lobby: this.view(found) };
    if (found.passwordHash) {
      const key = `lobbypw:${user.id}:${found.id}`;
      if (Number((await this.kv.get(key)) ?? 0) >= WRONG_ALLOWED) throw new AppError('RATE_LIMIT', 'Muitas tentativas com senha errada. Aguarde alguns minutos.');
      if (!(await checkPassword(d.password, found.passwordHash))) {
        await this.kv.hit(key, 5 * 60_000);
        this.audit.record('lobby.password', false, { userId: user.id, code: 'WRONG_PASSWORD', ip: conn.ip });
        throw new AppError('WRONG_PASSWORD', 'Senha da sala incorreta.');
      }
    }
    return this.locked(async () => {
      const lobby = this.lobbies.get(found.id);
      if (!lobby || lobby.status !== 'open') throw new AppError('NOT_FOUND', 'Esta sala já foi encerrada.');
      this.requireFree(user.id);
      if (lobby.banned.includes(user.id)) throw new AppError('FORBIDDEN', 'Você foi removido desta sala.');
      if (lobby.members.length >= lobby.config.maxPlayers) throw new AppError('LOBBY_FULL', 'A sala está cheia.');
      await this.games.leave(user.id);
      this.enter(lobby, user);
      return { lobby: this.view(lobby) };
    });
  }
  private enter(lobby: Lobby, user: UserInfo) {
    let kingdomName = `Reino de ${user.name}`.slice(0, 24).trim();
    for (let n = 2; lobby.members.some((m) => same(m.kingdomName, kingdomName)); n++) kingdomName = `${kingdomName.replace(/ \d$/, '').slice(0, 22)} ${n}`;
    lobby.members.push({ id: user.id, userId: user.id, name: user.name, isBot: false, ready: false, kingdomName, ...freeIdentity(lobby), offlineSince: this.hub.isOnline(user.id) ? null : Date.now() });
    this.byUser.set(user.id, lobby.id);
    this.changed(lobby);
  }

  // ---- inicio da partida ----
  private async start(userId: string) {
    const lobby = await this.locked(() => {
      const l = this.hosted(userId);
      if (l.members.length < 2) throw new AppError('NOT_READY', 'São necessários pelo menos dois reinos. Convide alguém ou adicione um bot.');
      const waiting = l.members.filter((m) => !m.isBot && m.id !== l.hostId && !m.ready);
      if (waiting.length) throw new AppError('NOT_READY', `Aguardando: ${waiting.map((m) => m.name).join(', ')}.`);
      l.status = 'starting';
      this.changed(l);
      return l;
    });
    try {
      // o anfitriao abre a lista de jogadores: e assim que a lista de salas sabe de quem e a partida
      const members = [...lobby.members].sort((a, b) => Number(b.id === lobby.hostId) - Number(a.id === lobby.hostId));
      await this.games.create(lobby.name, lobby.config, members.map((m) => ({
        id: m.id, userId: m.userId, name: m.name, kingdomName: m.kingdomName, color: m.color, emblem: m.emblem, isBot: m.isBot, difficulty: m.difficulty,
      })), () => this.locked(() => this.drop(lobby)));
    } catch (err) {
      this.log.error('Partida não criada', { lobbyId: lobby.id, err });
      await this.locked(() => { if (this.lobbies.has(lobby.id)) { lobby.status = 'open'; this.changed(lobby); } });
      throw internalError();
    }
  }

  // ---- saida e limpeza ----
  private remove(lobby: Lobby, memberId: string) {
    this.requireOpen(lobby);
    const gone = member(lobby, memberId);
    lobby.members = lobby.members.filter((m) => m !== gone);
    if (gone.userId) this.byUser.delete(gone.userId);
    const humans = lobby.members.filter((m) => !m.isBot);
    if (!humans.length) return this.drop(lobby);
    // anfitriao saiu: assume quem esta conectado ha mais tempo na sala
    if (lobby.hostId === memberId) { const heir = humans.find((m) => this.hub.isOnline(m.userId)) ?? humans[0]; lobby.hostId = heir.id; heir.ready = false; }
    this.changed(lobby);
  }
  private drop(lobby: Lobby) {
    for (const m of lobby.members) if (m.userId && this.byUser.get(m.userId) === lobby.id) this.byUser.delete(m.userId);
    this.lobbies.delete(lobby.id);
    this.metrics.lobbies.set(this.lobbies.size);
    void this.kv.del(`lobby:${lobby.id}`);
    void this.kv.remove(INDEX, lobby.id);
  }
  private cleanup() {
    const limit = Date.now() - this.config.THRONE_LOBBY_OFFLINE_MS;
    for (const lobby of [...this.lobbies.values()]) for (const m of [...lobby.members])
      if (lobby.status === 'open' && m.offlineSince !== null && m.offlineSince <= limit) this.remove(lobby, m.id);
  }
  private presence(userId: string, online: boolean) {
    const lobby = this.lobbies.get(this.byUser.get(userId) ?? '');
    if (!lobby) return;
    const m = member(lobby, userId);
    m.offlineSince = online ? null : Date.now();
    if (!online && lobby.status === 'open') m.ready = false;
    this.changed(lobby);
  }

  // ---- apoio ----
  private locked<T>(job: () => T | Promise<T>) { return this.queue.run(job); }
  private own(userId: string): Lobby { const l = this.lobbies.get(this.byUser.get(userId) ?? ''); if (!l) throw new AppError('NOT_FOUND', 'Você não está em uma sala.'); return l; }
  private requireOpen(lobby: Lobby) { if (lobby.status !== 'open') throw new AppError('CONFLICT', 'A partida já está começando.'); }
  private open(userId: string) { const l = this.own(userId); this.requireOpen(l); return l; }
  private hosted(userId: string) { const l = this.open(userId); if (l.hostId !== userId) throw new AppError('FORBIDDEN', 'Só o anfitrião pode fazer isso.'); return l; }
  private requireFree(userId: string) { if (this.byUser.has(userId)) throw new AppError('CONFLICT', 'Saia da sala atual primeiro.'); }
  private newCode(): string {
    for (;;) { const code = Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); if (![...this.lobbies.values()].some((l) => l.code === code)) return code; }
  }
  /** As que ainda tem vaga primeiro, da mais cheia para a mais vazia. */
  private list(userId: string): LobbyListItem[] {
    const full = (l: LobbyListItem) => Number(l.players >= l.maxPlayers);
    return [...this.lobbies.values()].filter((l) => l.status === 'open').map((l): LobbyListItem => ({
      id: l.id, code: l.code, name: l.name, hasPassword: l.passwordHash !== null, players: l.members.length, maxPlayers: l.config.maxPlayers, preset: l.config.preset, hostName: member(l, l.hostId).name,
      status: 'open', round: null, mine: l.members.some((m) => m.id === userId),
    })).sort((a, b) => full(a) - full(b) || b.players - a.players);
  }
  /** Campos listados um a um: o resumo da senha nunca sai daqui. */
  private view(l: Lobby): LobbyView {
    return {
      id: l.id, code: l.code, name: l.name, hasPassword: l.passwordHash !== null, hostId: l.hostId, config: l.config, status: l.status,
      members: l.members.map(({ offlineSince: _, ...m }) => ({ ...m, isHost: m.id === l.hostId, online: m.isBot || this.hub.isOnline(m.userId) })),
    };
  }
  private changed(lobby: Lobby) {
    const view = this.view(lobby);
    for (const m of lobby.members) this.hub.send(m.userId, 'lobby.state', { lobby: view });
    this.save(lobby);
  }
  private save(lobby: Lobby) { void this.kv.set(`lobby:${lobby.id}`, JSON.stringify(lobby), TTL_MS); }
}

function member(lobby: Lobby, id: string): Member { const m = lobby.members.find((x) => x.id === id); if (!m) throw new AppError('NOT_FOUND', 'Participante não encontrado.'); return m; }
function freeIdentity(lobby: Lobby) {
  const free = <T>(all: readonly T[], used: T[]) => all.find((x) => !used.includes(x)) ?? all[0];
  return { color: free(KINGDOM_COLORS, lobby.members.map((m) => m.color)), emblem: free(EMBLEMS, lobby.members.map((m) => m.emblem)) };
}
/** Combinacoes que o esquema aceita, mas que gerariam uma partida injogavel. */
export function checkConfig(c: GameConfig) {
  if (!Object.values(c.biomes).some((w) => w > 0)) throw new AppError('BAD_MESSAGE', 'Escolha ao menos um bioma para o mapa.');
  const v = c.victory;
  if (!(v.military || v.territorial || v.economic || v.diplomatic || v.prestige || v.wonder || v.survival) && c.rounds === 0)
    throw new AppError('BAD_MESSAGE', 'Sem limite de rodadas, ative ao menos uma condição de vitória.');
}
