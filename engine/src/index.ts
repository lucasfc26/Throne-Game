/** API publica do motor. Puro TypeScript: sem rede, sem banco, sem relogio, sem Math.random. */
export { createGame, type PlayerSetup } from './setup';
export { submitOrder, cancelOrder, setConfirmed, type OrderResult } from './orders';
export { applyDiplomacy, type DiplomacyResult } from './diplomacy';
export { resolveRound, type RoundResolution, type ResolveOptions } from './round';
export { projectView, projectMap, projectReport, canSeeBattle } from './projection';
export { previewMarch } from './preview';
export { planBot, respondBotDiplomacy } from './bots';
export { simulateBattle, type BattleInput } from './battle';
export { computeScores } from './victory';
export { abandonKingdom, restoreKingdom } from './setup';
export type { FullReport } from './report';
