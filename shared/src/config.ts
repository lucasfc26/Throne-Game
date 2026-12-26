import { z } from 'zod';

export const PlanningSeconds = [0, 30, 60, 90, 120, 180, 300] as const;

export const GameConfigSchema = z.object({
  preset: z.enum(['quick', 'era', 'conquest', 'custom']).default('quick'),
  maxPlayers: z.number().int().min(2).max(8).default(4),
  mapSize: z.enum(['small', 'medium', 'large']).default('medium'),
  /** Peso relativo de cada bioma na geracao (0 = ausente). */
  biomes: z.object({
    plains: z.number().min(0).max(5), forest: z.number().min(0).max(5), mountains: z.number().min(0).max(5),
    swamp: z.number().min(0).max(5), desert: z.number().min(0).max(5), snow: z.number().min(0).max(5),
  }).default({ plains: 3, forest: 3, mountains: 2, swamp: 1, desert: 1, snow: 1 }),
  startResources: z.enum(['low', 'normal', 'high']).default('normal'),
  /** 0 = sem limite de rodadas. */
  rounds: z.number().int().min(0).max(200).default(20),
  /** 0 = sem limite: a rodada avanca quando todos confirmam. */
  planningSeconds: z.number().int().min(0).max(600).default(120),
  /** Janela separada so para negociacao, com ordens ja trancadas. 0 = diplomacia ocorre junto do planejamento. */
  diplomacySeconds: z.number().int().min(0).max(300).default(0),
  /** O que fazer com quem nao confirmou: manter ordens + postura defensiva, so manter ordens, ou descartar ordens. */
  afkPolicy: z.enum(['defensive', 'keep', 'discard']).default('defensive'),
  /** Substitui por IA quem abandonar (ou ficar varias rodadas desconectado). */
  botReplace: z.boolean().default(true),
  fog: z.boolean().default(true),
  neutrals: z.enum(['none', 'weak', 'normal', 'strong']).default('normal'),
  eventFrequency: z.enum(['off', 'low', 'normal', 'high']).default('normal'),
  eventIntensity: z.enum(['mild', 'normal', 'severe']).default('normal'),
  /** Multiplicador de ritmo: construcao, marcha e producao. */
  pace: z.number().min(0.5).max(3).default(1),
  victory: z.object({
    military: z.boolean(),
    territorial: z.boolean(), territorialPercent: z.number().min(20).max(100),
    economic: z.boolean(), economicGold: z.number().min(1000).max(1000000),
    diplomatic: z.boolean(), diplomaticInfluence: z.number().min(50).max(10000),
    prestige: z.boolean(), prestigePoints: z.number().min(50).max(10000),
    wonder: z.boolean(), wonderCount: z.number().int().min(1).max(3),
    survival: z.boolean(),
  }).default({
    military: true, territorial: true, territorialPercent: 60, economic: false, economicGold: 20000,
    diplomatic: false, diplomaticInfluence: 600, prestige: true, prestigePoints: 500, wonder: true, wonderCount: 1, survival: true,
  }),
  /** Vazio = sorteada pelo servidor. */
  seed: z.string().max(40).default(''),
});
export type GameConfig = z.infer<typeof GameConfigSchema>;

export const defaultConfig = (over: Partial<GameConfig> = {}): GameConfig => GameConfigSchema.parse({ ...over });

export const PRESETS: Record<'quick' | 'era' | 'conquest', { name: string; description: string; config: GameConfig }> = {
  quick: {
    name: 'Conflito Rápido', description: '18 rodadas, recursos fartos e expansão acelerada.',
    config: defaultConfig({ preset: 'quick', rounds: 18, startResources: 'high', planningSeconds: 90, mapSize: 'small', pace: 1.5 }),
  },
  era: {
    name: 'Era dos Reinos', description: '35 rodadas com economia equilibrada, diplomacia e guerras.',
    config: defaultConfig({ preset: 'era', rounds: 35, startResources: 'normal', planningSeconds: 120, mapSize: 'medium', pace: 1 }),
  },
  conquest: {
    name: 'Conquista dos Reinos', description: 'Sem limite de rodadas. Progressão completa até restar um reino.',
    config: defaultConfig({
      preset: 'conquest', rounds: 0, startResources: 'low', planningSeconds: 180, mapSize: 'large', pace: 1,
      victory: {
        military: true, territorial: false, territorialPercent: 80, economic: false, economicGold: 50000,
        diplomatic: false, diplomaticInfluence: 1500, prestige: false, prestigePoints: 2000, wonder: false, wonderCount: 1, survival: true,
      },
    }),
  },
};
