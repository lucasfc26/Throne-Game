import { Inject, Injectable } from '@nestjs/common';
import type { BattleRecord } from '@throne/shared';
import { AppError } from '../core/errors';
import { Router } from '../realtime/router';
import { DB, type PersistenceService } from '../storage/persistence';
import { SessionStore } from './session-store';

const CACHED = 40;

/** Replays. Quem pode assistir e decidido por canSeeBattle no fim da rodada e gravado com a batalha. */
@Injectable()
export class BattleService {
  constructor(@Inject(Router) router: Router, @Inject(DB) private readonly db: PersistenceService, @Inject(SessionStore) private readonly store: SessionStore) {
    router.on('battle.get', ({ user }, d) => this.get(user.id, d.battleId));
    router.on('battle.list', async ({ user }) => {
      const { session, player } = this.store.require(user.id);
      return { battles: await this.db.listBattles(session.id, player.kingdomId) };
    });
  }
  private async get(userId: string, battleId: string): Promise<BattleRecord> {
    const { session, player } = this.store.require(userId);
    const battle = session.battles.get(battleId) ?? (await this.db.getBattle(session.id, battleId));
    // mesma resposta para inexistente e proibida: nao revela que houve uma batalha
    if (!battle?.viewers.includes(player.kingdomId)) throw new AppError('FORBIDDEN', 'Você não tem acesso a esta batalha.');
    session.battles.set(battleId, battle);
    for (const id of session.battles.keys()) { if (session.battles.size <= CACHED) break; session.battles.delete(id); }
    return battle.record;
  }
}
