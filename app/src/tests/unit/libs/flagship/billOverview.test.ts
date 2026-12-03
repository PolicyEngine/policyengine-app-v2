import { describe, expect, test } from 'vitest';
import { formatLongDate, introducedLine } from '@/libs/flagship/billOverview';
import { INTAKE_TRACKED_BILL, TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';

describe('introducedLine', () => {
  test('given sponsors, a date and the import’s session identifier then it names the primary sponsor and the session year', () => {
    expect(introducedLine(INTAKE_TRACKED_BILL)).toBe(
      'Introduced January 12, 2027 by Primary Name (R-7) and 1 other · 2027 session'
    );
  });

  test.each([
    [{ name: '2027_28', year: 2027 }, '2027 session'],
    [{ name: '20272028', year: 2027 }, '2027 session'],
    [{ name: '2027S1', year: 2027 }, '2027 session'],
    [{ name: '2027-2028 Regular Session', year: 2027 }, '2027-2028 Regular Session'],
    [{ name: '2027 First Special' }, '2027 First Special session'],
    [{ year: 2027 }, '2027 session'],
    [{ name: '2025' }, '2025 session'],
    [{ name: '2025_26' }, ''],
  ])('given the session %o then it reads %s', (session, expected) => {
    expect(introducedLine({ ...TRACKED_BILL, session })).toBe(expected);
  });

  test('given no primary sponsor then the first two sponsors are named', () => {
    expect(
      introducedLine({
        ...TRACKED_BILL,
        sponsors: [
          { name: 'A', primary: false, party: 'Democratic' },
          { name: 'B', primary: false, party: 'Republican', district: '3' },
          { name: 'C', primary: false },
        ],
      })
    ).toBe('Introduced by A (D) and B (R-3) and 1 other');
  });

  test('given a sponsor with a district and no party then no tag is shown', () => {
    expect(
      introducedLine({
        ...TRACKED_BILL,
        sponsors: [{ name: 'Jane Doe', primary: true, district: '7' }],
      })
    ).toBe('Introduced by Jane Doe');
  });

  test('given a committee as the primary sponsor then it is named as the committee', () => {
    expect(
      introducedLine({
        ...TRACKED_BILL,
        sponsors: [
          { name: 'Ways and Means', primary: true, entityType: 'organization' },
          { name: 'Jane Doe', primary: false, party: 'Republican', district: '7' },
        ],
      })
    ).toBe('Introduced by Ways and Means and 1 other');
  });

  test('given an older analysis then the line is empty', () => {
    expect(introducedLine(TRACKED_BILL)).toBe('');
  });
});

describe('formatLongDate', () => {
  test.each([
    ['2027-01-12', 'January 12, 2027'],
    ['2027-01-12T23:30:00-08:00', 'January 12, 2027'],
    ['not a date', 'not a date'],
  ])('given %s then it reads %s', (iso, expected) => {
    expect(formatLongDate(iso)).toBe(expected);
  });
});
