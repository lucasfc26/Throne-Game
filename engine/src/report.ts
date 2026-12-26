import type { BattleSummary, MarchVisual, ReportItem, ReportPhase, Resources, WeatherId } from '@throne/shared';
/** Relatorio completo da rodada. Cada item sabe quem pode ve-lo; projectReport filtra por reino. */
export interface FullReport {
  round: number; weather: WeatherId;
  items: (ReportItem & { phase: ReportPhase; audience: 'all' | string[] })[];
  income: Record<string, Resources>;
  marches: (MarchVisual & { seenBy: string[] })[];
  battles: (Omit<BattleSummary, 'involved'> & { participants: string[]; seenBy: string[] })[];
}
export type Note = (phase: ReportPhase, audience: 'all' | string | string[], icon: string, tone: ReportItem['tone'], text: string, territoryId?: number) => void;
export const makeReport = (round: number, weather: WeatherId): { report: FullReport; note: Note } => {
  const report: FullReport = { round, weather, items: [], income: {}, marches: [], battles: [] };
  return { report, note: (phase, audience, icon, tone, text, territoryId) => report.items.push({ phase, audience: typeof audience === 'string' && audience !== 'all' ? [audience] : (audience as 'all' | string[]), icon, tone, text, ...(territoryId === undefined ? {} : { territoryId }) }) };
};
