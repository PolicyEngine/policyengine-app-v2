import { describe, expect, test } from 'vitest';
import { introducedLine } from '@/libs/flagship/billOverview';
import { INTAKE_TRACKED_BILL, TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';

describe('introducedLine', () => {
  test('given sponsors, a date and a session then it names the primary sponsor', () => {
    expect(introducedLine(INTAKE_TRACKED_BILL)).toBe(
      'Introduced January 12, 2027 by Primary Name (R-7) and 1 other · 2027-2028 Regular Session'
    );
  });

  test('given no primary sponsor then the first two sponsors are named', () => {
    expect(
      introducedLine({
        ...TRACKED_BILL,
        sponsors: [
          { name: 'A', primary: false },
          { name: 'B', primary: false, district: '3' },
          { name: 'C', primary: false },
        ],
      })
    ).toBe('Introduced by A and B (3) and 1 other');
  });

  test('given only a session year then it reads as that session', () => {
    expect(introducedLine({ ...TRACKED_BILL, session: { year: 2027 } })).toBe('2027 session');
  });

  test('given an older analysis then the line is empty', () => {
    expect(introducedLine(TRACKED_BILL)).toBe('');
  });
});
