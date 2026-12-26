import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { AppError } from '../core/errors';
import { Router } from '../realtime/router';
import { DB, type PersistenceService } from '../storage/persistence';
import { checkConfig } from './lobby.service';

const MAX_PRESETS = 30;

@Injectable()
export class PresetService {
  constructor(@Inject(Router) router: Router, @Inject(DB) db: PersistenceService) {
    router.on('preset.list', async ({ user }) => ({ presets: await db.listPresets(user.id) }));
    router.on('preset.save', async ({ user }, d) => {
      checkConfig(d.config);
      const saved = await db.listPresets(user.id);
      if (saved.length >= MAX_PRESETS && !saved.some((p) => p.name === d.name)) throw new AppError('CONFLICT', `Limite de ${MAX_PRESETS} predefinições atingido.`);
      await db.savePreset(user.id, randomUUID(), d.name, d.config);
    });
    router.on('preset.delete', async ({ user }, d) => { if (!(await db.deletePreset(user.id, d.presetId))) throw new AppError('NOT_FOUND', 'Predefinição não encontrada.'); });
  }
}
