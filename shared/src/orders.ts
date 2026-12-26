import { z } from 'zod';
import { ATTACK_STRATEGIES, BUILDINGS, DEFENSE_STRATEGIES, RESOURCES, SPY_MISSIONS, TECHS, TREATY_TYPES, UNITS } from './enums';

const id = z.string().min(1).max(64);
const tid = z.number().int().min(0).max(999);
const amount = z.number().int().min(0).max(1_000_000);
/** z.record com enum ja produz chaves opcionais. */
export const UnitCountsSchema = z.record(z.enum(UNITS), amount);
export const ResourcesSchema = z.object(
  Object.fromEntries(RESOURCES.map((r) => [r, amount.optional()])) as Record<(typeof RESOURCES)[number], z.ZodOptional<typeof amount>>,
).strict();

export const OrderSchema = z.discriminatedUnion('type', [
  /** Construir ou melhorar (mesma ordem). */
  z.object({ type: z.literal('build'), territoryId: tid, building: z.enum(BUILDINGS) }).strict(),
  z.object({ type: z.literal('repair'), territoryId: tid, building: z.enum(BUILDINGS) }).strict(),
  z.object({ type: z.literal('recruit'), territoryId: tid, unit: z.enum(UNITS), count: z.number().int().min(1).max(5000) }).strict(),
  z.object({ type: z.literal('hire_general') }).strict(),
  /** Forma um exercito com tropas da guarnicao e ja marcha, ou redireciona um exercito existente (armyId). */
  z.object({
    type: z.literal('march'),
    armyId: id.optional(), fromTerritoryId: tid.optional(), units: UnitCountsSchema.optional(), generalId: id.optional(),
    toTerritoryId: tid,
    /** move: evita combate com quem nao esta em guerra. attack: combate no destino. ambush: embosca ao chegar. reinforce: junta-se a guarnicao. */
    mode: z.enum(['move', 'attack', 'ambush', 'reinforce']),
    strategy: z.enum(ATTACK_STRATEGIES).default('balanced'),
    /** politica ao tomar o ultimo castelo de um reino */
    onConquest: z.enum(['annex', 'vassalize']).default('annex'),
    /** alimento extra levado do reino, protege contra atrito em campanha longa */
    provisions: amount.default(0),
  }).strict(),
  z.object({ type: z.literal('halt'), armyId: id }).strict(),
  /** Percentuais das tropas em cada posto; soma 100. */
  z.object({
    type: z.literal('defense'), territoryId: tid,
    outer: z.number().int().min(0).max(100), walls: z.number().int().min(0).max(100),
    keep: z.number().int().min(0).max(100), reserve: z.number().int().min(0).max(100),
    strategy: z.enum(DEFENSE_STRATEGIES), generalId: id.optional(),
  }).strict(),
  z.object({ type: z.literal('tax'), rate: z.number().int().min(0).max(50) }).strict(),
  z.object({ type: z.literal('research'), tech: z.enum(TECHS) }).strict(),
  z.object({ type: z.literal('explore'), dungeonId: id, adventurers: z.number().int().min(1).max(60), caution: z.enum(['careful', 'normal', 'greedy']) }).strict(),
  z.object({ type: z.literal('spy'), targetKingdomId: id, mission: z.enum(SPY_MISSIONS), territoryId: tid.optional() }).strict(),
  /** Troca com o mercado do reino (exige Mercado). */
  z.object({ type: z.literal('exchange'), give: z.enum(RESOURCES), get: z.enum(RESOURCES), amount: z.number().int().min(1).max(100000) }).strict(),
]);
export type Order = z.infer<typeof OrderSchema>;
export type OrderInput = z.input<typeof OrderSchema>;
export type OrderType = Order['type'];
export type MarchOrder = Extract<Order, { type: 'march' }>;

export const TreatyTermsSchema = z.object({
  /** rodadas; 0 = permanente (alianca, vassalagem, paz) */
  duration: z.number().int().min(0).max(50).default(0),
  /** o que quem propoe entrega / recebe. Em 'trade' e por rodada; nos demais e pago uma vez, na assinatura. */
  give: ResourcesSchema.default({}), receive: ResourcesSchema.default({}),
  /** military_support: alvo comum */
  againstKingdomId: id.optional(),
  /** territory_cession: territorio cedido por quem propoe */
  territoryId: tid.optional(),
  /** prisoner_ransom */
  prisonerId: id.optional(),
  /** alliance: opcoes */
  sharedVision: z.boolean().default(true),
  /** vassalage: quem propoe e o vassalo? (true) ou o suserano (false); tributo em % */
  proposerIsVassal: z.boolean().default(false), tributePercent: z.number().int().min(5).max(50).default(20),
}).strict();
export type TreatyTerms = z.infer<typeof TreatyTermsSchema>;

/** Diplomacia e instantanea (fases planning e diplomacy). */
export const DiplomacyActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('propose'), to: id, treaty: z.enum(TREATY_TYPES), terms: TreatyTermsSchema, message: z.string().max(280).default('') }).strict(),
  z.object({ type: z.literal('respond'), proposalId: id, accept: z.boolean() }).strict(),
  z.object({ type: z.literal('withdraw'), proposalId: id }).strict(),
  z.object({ type: z.literal('break_treaty'), treatyId: id }).strict(),
  z.object({ type: z.literal('declare_war'), kingdomId: id }).strict(),
  z.object({ type: z.literal('prisoner'), prisonerId: id, action: z.enum(['release', 'execute']) }).strict(),
]);
export type DiplomacyAction = z.infer<typeof DiplomacyActionSchema>;
