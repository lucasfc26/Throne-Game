import { Inject, Injectable } from '@nestjs/common';
import type { KingdomView, PhaseInfo, ServerPush } from '@throne/shared';
import { ENGINE, type EnginePort } from '../core/engine';
import { Hub } from '../realtime/hub';
import type { GamePlayer } from '../storage/persistence';
import type { GameSession } from './session';
import { SessionStore } from './session-store';

/** Unica saida de dados da partida: tudo passa pelas projecoes do motor para o reino do destinatario. */
@Injectable()
export class Notifier {
  constructor(@Inject(ENGINE) private readonly engine: EnginePort, @Inject(Hub) private readonly hub: Hub, @Inject(SessionStore) private readonly store: SessionStore) {}

  /** Conectado e com esta partida aberta. */
  present(session: GameSession, p: GamePlayer) { return p.userId !== null && !p.abandoned && this.hub.isOnline(p.userId) && this.store.currentId(p.userId) === session.id; }
  audience(session: GameSession) { return session.players.filter((p) => this.present(session, p)); }

  send<T extends keyof ServerPush>(session: GameSession, kingdomId: string, t: T, d: ServerPush[T]) {
    const p = session.players.find((x) => x.kingdomId === kingdomId);
    if (p && this.present(session, p)) this.hub.send(p.userId, t, d);
  }
  phase(session: GameSession) {
    const info = this.phaseInfo(session);
    for (const p of this.audience(session)) this.hub.send(p.userId, 'game.phase', info);
  }
  phaseInfo(session: GameSession): PhaseInfo {
    const { state } = session, bots = state.kingdoms.filter((k) => k.isBot && k.alive).map((k) => k.id);
    const humans = state.phase === 'diplomacy' ? [...session.negotiated] : state.confirmed.filter((id) => !bots.includes(id));
    return {
      gameId: session.id, round: state.round, phase: session.phase, remainingMs: session.deadline === null || session.resolving ? null : Math.max(0, session.deadline - Date.now()),
      confirmed: [...humans, ...bots], online: this.audience(session).map((p) => p.kingdomId),
    };
  }
  view(session: GameSession, kingdomId: string): KingdomView {
    const view = this.engine.projectView(session.state, kingdomId), online = new Set(this.audience(session).map((p) => p.kingdomId));
    return {
      ...view, gameId: session.id, phase: session.phase, confirmed: session.phase === 'diplomacy' ? session.negotiated.has(kingdomId) : view.confirmed,
      kingdoms: view.kingdoms.map((k) => ({ ...k, online: k.isBot || online.has(k.id) })),
    };
  }
  state(session: GameSession, kingdomId: string) { this.send(session, kingdomId, 'game.state', this.view(session, kingdomId)); }
  /** Estado para todos; o mapa so vai para quem passou a conhecer terras novas (tratados podem compartilhar visao). */
  stateToAll(session: GameSession) {
    for (const p of this.audience(session)) { this.map(session, p.kingdomId, false); this.state(session, p.kingdomId); }
  }
  map(session: GameSession, kingdomId: string, force: boolean) {
    const map = this.engine.projectMap(session.state, kingdomId), text = JSON.stringify(map);
    if (!force && session.sentMaps.get(kingdomId) === text) return;
    session.sentMaps.set(kingdomId, text);
    this.send(session, kingdomId, 'game.map', map);
  }
}
