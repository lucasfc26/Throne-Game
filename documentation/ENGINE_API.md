# API do motor (`@throne/engine`)

Puro: recebe estado, devolve/muta estado. Serializável em JSON. Nenhum acesso a rede, banco, relógio ou `Math.random`.

```ts
interface PlayerSetup { id: string; name: string; kingdomName: string; color: KingdomColor; emblem: EmblemId; isBot: boolean; difficulty?: 'easy'|'normal'|'hard' }
createGame(config: GameConfig, players: PlayerSetup[], seed: number): GameState      // kingdom.id === player.id; round 1, phase 'planning'
submitOrder(state, kingdomId, order: Order, clientOrderId: string): OrderResult      // { ok:true, orderId, duplicate? } | { ok:false, code: ErrorCode, error: string }  (muta state.orders)
cancelOrder(state, kingdomId, orderId): OrderResult
setConfirmed(state, kingdomId, confirmed: boolean): void
applyDiplomacy(state, kingdomId, action: DiplomacyAction): DiplomacyResult           // { ok:true, notify: {to: string, text: string}[] } | { ok:false, code, error }
planBot(state, kingdomId): void                                                      // emite ordens e confirma (bots e abandonados substituidos)
respondBotDiplomacy(state): { to: string; from: string; text: string }[]             // bots respondem/propoem; devolve mensagens de chat privado
resolveRound(state, { discardUnconfirmed?: string[]; defensiveUnconfirmed?: string[] }): RoundResolution
   // { report: FullReport, battles: BattleRecord[] }  muta state para a proxima rodada (phase 'planning' ou 'finished')
projectView(state, kingdomId): KingdomView
projectMap(state, kingdomId): MapView
projectReport(state, report: FullReport, kingdomId): RoundReport
canSeeBattle(state, report: FullReport, battleId, kingdomId): boolean
previewMarch(state, kingdomId, order): MarchPreview
abandonKingdom(state, kingdomId, becomeBot: boolean): void
restoreKingdom(state, kingdomId): void                                                // jogador voltou antes de ser eliminado
computeScores(state): ScoreRow[]
```
`FullReport` é opaco para o servidor (guardar como JSON; nunca enviar ao cliente sem `projectReport`).
Durante `phase: 'diplomacy'` o motor recusa `submitOrder/cancelOrder` (WRONG_PHASE) e aceita `applyDiplomacy`. O servidor é quem muda `state.phase` entre planning/diplomacy/resolving.
