export type Phase = 'antes' | 'festa' | 'depois';

const PARTY_START = Date.parse('2026-12-12T00:00:00-03:00');
const AFTER_START = Date.parse('2026-12-13T12:00:00-03:00');
const DAY = 86_400_000;
const BRASILIA_OFFSET = 3 * 3_600_000;

export function getPhase(now: Date): Phase {
  if (now.getTime() >= AFTER_START) return 'depois';
  return now.getTime() >= PARTY_START ? 'festa' : 'antes';
}

/** Dias de calendário em Brasília até 12/12; negativo depois da data. */
export function daysUntilParty(now: Date): number {
  const dayOf = (ms: number) => Math.floor((ms - BRASILIA_OFFSET) / DAY);
  return dayOf(PARTY_START) - dayOf(now.getTime());
}
