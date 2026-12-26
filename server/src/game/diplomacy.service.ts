import { Inject, Injectable } from '@nestjs/common';
import type { DiplomacyAction } from '@throne/shared';
import { ChatService } from '../chat/chat.service';
import type { DiplomacyResult } from '../core/engine';
import { Router } from '../realtime/router';
import { GameService } from './game.service';
import { Notifier } from './notifier';
import { SessionStore } from './session-store';
import { TurnManager } from './turn-manager';

/** Diplomacia e instantanea: vale na hora, avisa os envolvidos e acorda os bots para responder. */
@Injectable()
export class DiplomacyService {
  constructor(
    @Inject(Router) router: Router, @Inject(SessionStore) private readonly store: SessionStore, @Inject(GameService) private readonly games: GameService,
    @Inject(Notifier) private readonly notifier: Notifier, @Inject(ChatService) private readonly chat: ChatService, @Inject(TurnManager) private readonly turns: TurnManager,
  ) {
    router.on('dip.action', ({ user }, d) => this.act(user.id, d.action));
  }
  private async act(userId: string, action: DiplomacyAction) {
    const { session, player } = this.store.require(userId);
    const result = await this.games.act(userId, session, ['planning', 'diplomacy'], 'dip.action', { kind: 'diplomacy', kingdomId: player.kingdomId, action }, action) as DiplomacyResult & { ok: true };
    this.notifier.stateToAll(session);
    for (const n of result.notify) await this.chat.system(session, n.text, n.to);
    this.turns.botsReplySoon(session);
  }
}
