import { describe, expect, test } from 'vitest';
import { budgetWindowYears, windowYearStatuses } from '@/libs/flagship/budgetWindowYears';

describe('budgetWindowYears', () => {
  test('given a three-year window from 2026 then its years are 2026 to 2028', () => {
    expect(budgetWindowYears({ startYear: 2026, windowSize: 3 }, '2026')).toEqual([
      '2026',
      '2027',
      '2028',
    ]);
  });

  test('given a one-year window, no window or no report year then there are no window years', () => {
    expect(budgetWindowYears({ startYear: 2026, windowSize: 1 }, '2026')).toEqual([]);
    expect(budgetWindowYears(undefined, '2026')).toEqual([]);
    expect(budgetWindowYears({ startYear: 2026, windowSize: 3 }, '')).toEqual([]);
  });
});

describe('windowYearStatuses', () => {
  const WINDOW = ['2026', '2027', '2028', '2029', '2030'];

  test('given the report finished and other years in each state then each year says where it stands', () => {
    // When
    const statuses = windowYearStatuses(WINDOW, '2026', true, {
      '2027': { status: 'complete' },
      '2028': { status: 'error' },
      '2029': { status: 'pending' },
    });

    // Then
    expect(statuses).toEqual({
      '2026': 'done',
      '2027': 'done',
      '2028': 'error',
      '2029': 'computing',
      '2030': 'not-run',
    });
  });

  test("given the report's own year still calculating then that year is computing", () => {
    expect(windowYearStatuses(['2026', '2027'], '2026', false, {})).toEqual({
      '2026': 'computing',
      '2027': 'not-run',
    });
  });
});
