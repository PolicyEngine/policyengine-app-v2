import { describe, expect, test } from 'vitest';
import {
  ARCHIVE_SESSION,
  billDateLine,
  billSessionKey,
  billsInView,
  CURRENT_SESSION_YEAR,
  FEDERAL_PLACE,
  groupByPlace,
  newestFirst,
  NO_OPEN_SESSION,
  resolveOpenSession,
  resolveSession,
  sessionCalendarYear,
  sessionLabel,
  sessionOptions,
} from '@/libs/flagship/billSessions';
import {
  FEDERAL_ARCHIVE_BILL,
  GA_2027_BILL,
  GA_2027_EARLIER_BILL,
  NY_2027_BILL,
  SECTION_BILLS,
  UT_ARCHIVE_BILL,
} from '@/tests/fixtures/pages/flagship/trackedBillsPageMocks';

describe('billSessionKey', () => {
  test.each([
    [{ year: 2027 }, 2027],
    [{ year: 2028, name: '2028 Regular Session' }, 2028],
    [{ year: 2026 }, ARCHIVE_SESSION],
    [{ name: '2025-2026 Regular Session' }, ARCHIVE_SESSION],
    [undefined, ARCHIVE_SESSION],
  ])('given the session %o then it files under %s', (session, key) => {
    expect(billSessionKey({ session })).toBe(key);
  });
});

describe('sessionOptions', () => {
  test('given bills from 2027 and the archive then the current session comes first and the archive last, with counts', () => {
    expect(sessionOptions(SECTION_BILLS)).toEqual([
      { key: 2027, label: '2027 legislative sessions', count: 3 },
      { key: ARCHIVE_SESSION, label: '2026 and earlier', count: 2 },
    ]);
  });

  test('given no 2027 report yet then the current session is still offered, empty', () => {
    expect(sessionOptions([UT_ARCHIVE_BILL])).toEqual([
      { key: CURRENT_SESSION_YEAR, label: '2027 legislative sessions', count: 0 },
      { key: ARCHIVE_SESSION, label: '2026 and earlier', count: 1 },
    ]);
  });

  test('given a 2028 session then it comes before 2027', () => {
    const keys = sessionOptions([{ session: { year: 2028 } }, { session: { year: 2027 } }]).map(
      (option) => option.key
    );
    expect(keys).toEqual([2028, 2027]);
  });

  test('given no archived bill then there is no archive', () => {
    expect(sessionOptions([GA_2027_BILL]).map((option) => option.key)).toEqual([2027]);
  });
});

describe('resolveSession', () => {
  const options = sessionOptions(SECTION_BILLS);

  test.each([
    ['2027', 2027],
    ['archive', ARCHIVE_SESSION],
    [null, 2027],
    ['2031', 2027],
    ['abc', 2027],
  ])('given the link names %s then the view is %s', (param, key) => {
    expect(resolveSession(param, options)).toBe(key);
  });
});

test('sessionLabel names the sessions and the archive', () => {
  expect(sessionLabel(2028)).toBe('2028 legislative sessions');
  expect(sessionLabel(ARCHIVE_SESSION)).toBe('2026 and earlier');
});

describe('resolveOpenSession', () => {
  const options = sessionOptions(SECTION_BILLS);

  test('given the link closes every section then none is open', () => {
    expect(resolveOpenSession(NO_OPEN_SESSION, options)).toBeNull();
  });

  test.each([
    ['archive', ARCHIVE_SESSION],
    [null, 2027],
  ])('given the link names %s then %s is open', (param, key) => {
    expect(resolveOpenSession(param, options)).toBe(key);
  });
});

test('sessionCalendarYear maps a session to its year and the archive to 2026', () => {
  expect(sessionCalendarYear(2028)).toBe(2028);
  expect(sessionCalendarYear(ARCHIVE_SESSION)).toBe(CURRENT_SESSION_YEAR - 1);
});

describe('newestFirst', () => {
  test('given a bill approved before the tracker recorded approvals then its analysis date stands in', () => {
    const approved = { title: 'B', approvedAt: '2026-03-01T12:00:00Z' };
    const analyzedLater = { title: 'A', date: '2026-05-01' };

    expect([approved, analyzedLater].sort(newestFirst)).toEqual([analyzedLater, approved]);
  });

  test('given the same date then bills go by title', () => {
    const second = { title: 'B', date: '2026-05-01' };
    const first = { title: 'A', date: '2026-05-01' };

    expect([second, first].sort(newestFirst)).toEqual([first, second]);
  });
});

describe('groupByPlace', () => {
  test('given bills from several places then states are alphabetical, federal last, and the newest approval leads each state', () => {
    const groups = groupByPlace(SECTION_BILLS);

    expect(groups.map((group) => [group.key, group.name])).toEqual([
      ['ga', 'Georgia'],
      ['ny', 'New York'],
      ['ut', 'Utah'],
      [FEDERAL_PLACE, 'Federal'],
    ]);
    expect(groups[0].bills.map((bill) => bill.id)).toEqual([
      GA_2027_BILL.id,
      GA_2027_EARLIER_BILL.id,
    ]);
  });
});

describe('billsInView', () => {
  test('given a session and no place then it shows every place in that session', () => {
    expect(billsInView(SECTION_BILLS, 2027, null).map((bill) => bill.id)).toEqual([
      GA_2027_EARLIER_BILL.id,
      NY_2027_BILL.id,
      GA_2027_BILL.id,
    ]);
  });

  test('given the archive and the federal place then it shows the federal bills only', () => {
    expect(billsInView(SECTION_BILLS, ARCHIVE_SESSION, FEDERAL_PLACE)).toEqual([
      FEDERAL_ARCHIVE_BILL,
    ]);
  });
});

describe('billDateLine', () => {
  test.each([
    [{ approvedAt: '2027-01-20T15:00:00Z', date: '2027-01-10' }, 'Approved January 20, 2027'],
    [{ date: '2026-07-06' }, 'Analyzed July 6, 2026'],
    [{}, ''],
  ])('given %o then the line reads "%s"', (bill, line) => {
    expect(billDateLine(bill)).toBe(line);
  });
});
