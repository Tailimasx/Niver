import { describe, expect, test } from 'vitest';
import { daysUntilParty, getPhase } from '../src/lib/phase';

describe('getPhase', () => {
  test.each([
    ['2026-12-11T23:59:59-03:00', 'antes'],
    ['2026-12-12T00:00:00-03:00', 'festa'],
    ['2026-12-13T11:59:59-03:00', 'festa'],
    ['2026-12-13T12:00:00-03:00', 'depois'],
  ])('%s é "%s"', (date, phase) => {
    expect(getPhase(new Date(date))).toBe(phase);
  });
});

describe('daysUntilParty', () => {
  test.each([
    ['2026-12-05T01:00:00-03:00', 7],
    ['2026-12-11T23:59:00-03:00', 1],
    ['2026-12-12T00:00:00-03:00', 0],
    ['2026-12-12T23:59:00-03:00', 0],
    ['2026-12-13T00:00:00-03:00', -1],
  ])('em %s faltam %i dias de calendário em Brasília', (date, days) => {
    expect(daysUntilParty(new Date(date))).toBe(days);
  });
});
