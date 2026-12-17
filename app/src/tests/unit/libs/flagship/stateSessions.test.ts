import { describe, expect, test } from 'vitest';
import {
  carryoverText,
  dayOfSession,
  daysBetween,
  formatSessionDates,
  formatSessionLength,
  formatShortDate,
  isIsoDate,
  sessionFor,
  sessionLengthDays,
  sessionProgress,
  sessionStatus,
  todayIso,
} from '@/libs/flagship/stateSessions';
import {
  CROSS_YEAR_SESSION,
  REGULAR_SESSION_DAYS as DAYS,
  MOCK_SESSIONS,
  NO_SESSION_YEAR,
  OPEN_ENDED_SESSION,
  REGULAR_SESSION,
  UNDATED_SESSION,
  YEAR_ROUND_SESSION,
} from '@/tests/fixtures/libs/flagship/stateSessionsMocks';

describe('sessionStatus', () => {
  test.each([
    [DAYS.DAY_BEFORE, 'upcoming'],
    [DAYS.FIRST_DAY, 'in_session'],
    [DAYS.DAY_23, 'in_session'],
    [DAYS.LAST_DAY, 'in_session'],
    [DAYS.DAY_AFTER, 'adjourned'],
  ])('given a regular session on %s then it is %s', (today, status) => {
    expect(sessionStatus(REGULAR_SESSION, today)).toBe(status);
  });

  test('given a year-round body between its dates then it meets year-round', () => {
    expect(sessionStatus(YEAR_ROUND_SESSION, '2027-08-01')).toBe('year_round');
  });

  test('given a year-round body before it convenes then it is upcoming', () => {
    expect(sessionStatus(YEAR_ROUND_SESSION, '2027-01-05')).toBe('upcoming');
  });

  test('given a year-round body with no end date then it meets year-round', () => {
    expect(sessionStatus(OPEN_ENDED_SESSION, '2027-11-30')).toBe('year_round');
  });

  test('given a session whose dates are not set then its dates are unknown', () => {
    expect(sessionStatus(UNDATED_SESSION, DAYS.DAY_23)).toBe('unknown');
  });

  test('given a year without a regular session then there is no session', () => {
    expect(sessionStatus(NO_SESSION_YEAR, '2026-03-01')).toBe('no_session');
  });

  test('given no record then its dates are unknown', () => {
    expect(sessionStatus(undefined, DAYS.DAY_23)).toBe('unknown');
  });
});

describe('sessionLengthDays', () => {
  test('given a session from January 11 to April 8 then it is 88 days, both ends counted', () => {
    expect(sessionLengthDays(REGULAR_SESSION)).toBe(88);
  });

  test('given a session that convenes and adjourns the same day then it is 1 day', () => {
    expect(sessionLengthDays({ ...REGULAR_SESSION, end: REGULAR_SESSION.start })).toBe(1);
  });

  test('given a session across two years then it counts every day between', () => {
    expect(sessionLengthDays(CROSS_YEAR_SESSION)).toBe(278);
  });

  test.each([
    ['a year-round body', YEAR_ROUND_SESSION],
    ['a session without dates', UNDATED_SESSION],
    ['a session without an end date', { ...REGULAR_SESSION, end: null }],
    ['no record', undefined],
  ])('given %s then there is no length', (_, session) => {
    expect(sessionLengthDays(session)).toBeNull();
  });
});

describe('dayOfSession', () => {
  test.each([
    [DAYS.DAY_BEFORE, null],
    [DAYS.FIRST_DAY, 1],
    [DAYS.DAY_23, 23],
    [DAYS.LAST_DAY, 88],
    [DAYS.DAY_AFTER, null],
  ])('given %s then the day of the session is %s', (today, day) => {
    expect(dayOfSession(REGULAR_SESSION, today)).toBe(day);
  });

  test('given a session without dates then there is no day', () => {
    expect(dayOfSession(UNDATED_SESSION, DAYS.DAY_23)).toBeNull();
  });
});

describe('sessionProgress', () => {
  test.each([
    [DAYS.TWELVE_DAYS_BEFORE, 'Starts in 12 days'],
    [DAYS.DAY_BEFORE, 'Starts tomorrow'],
    [DAYS.FIRST_DAY, 'Day 1 of 88'],
    [DAYS.DAY_23, 'Day 23 of 88'],
    [DAYS.LAST_DAY, 'Day 88 of 88'],
    [DAYS.DAY_AFTER, 'Adjourned Apr 8'],
  ])('given a regular session on %s then it reads "%s"', (today, text) => {
    expect(sessionProgress(REGULAR_SESSION, today, 2027)).toBe(text);
  });

  test('given a year-round body then it says when it convened', () => {
    expect(sessionProgress(YEAR_ROUND_SESSION, '2027-08-01', 2027)).toBe('Convened Jan 6');
  });

  test('given a session with no end date then it counts the days alone', () => {
    expect(sessionProgress({ ...REGULAR_SESSION, end: null }, DAYS.DAY_23, 2027)).toBe('Day 23');
  });

  test('given a session whose dates are not set then it says so', () => {
    expect(sessionProgress(UNDATED_SESSION, DAYS.DAY_23, 2027)).toBe('Dates not set');
  });

  test('given a year without a regular session then it says so', () => {
    expect(sessionProgress(NO_SESSION_YEAR, '2026-03-01', 2026)).toBe('No 2026 session');
  });
});

describe('formatSessionDates', () => {
  test.each([
    ['a session within one year', REGULAR_SESSION, 'Jan 11 – Apr 8, 2027'],
    ['a session across two years', CROSS_YEAR_SESSION, 'Dec 7, 2026 – Sep 10, 2027'],
    ['a body with no end date', OPEN_ENDED_SESSION, 'From Jan 2, 2027'],
    ['a session without dates', UNDATED_SESSION, 'Dates not set'],
    ['a year without a session', NO_SESSION_YEAR, 'No 2026 session'],
    ['no record', undefined, 'Dates not set'],
  ])('given %s then the dates read "%s"', (_, session, text) => {
    expect(formatSessionDates(session)).toBe(text);
  });
});

describe('formatSessionLength', () => {
  test.each([
    ['a regular session', REGULAR_SESSION, '88 days'],
    ['a year-round body', YEAR_ROUND_SESSION, 'Meets year-round'],
    ['a session without dates', UNDATED_SESSION, ''],
  ])('given %s then the length reads "%s"', (_, session, text) => {
    expect(formatSessionLength(session)).toBe(text);
  });
});

describe('dates', () => {
  test('given dates across the spring clock change then whole days still count', () => {
    expect(daysBetween('2027-03-13', '2027-03-15')).toBe(2);
  });

  test('given dates across a leap day then the leap day counts', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
  });

  test('given a late-evening local time then today is that local date', () => {
    expect(todayIso(new Date(2027, 0, 5, 23, 30))).toBe('2027-01-05');
  });

  test.each([
    ['2027-01-11', true],
    ['2028-02-29', true],
    ['2027-02-29', false],
    ['2027-1-5', false],
    ['January 11, 2027', false],
    [null, false],
  ])('given %s then isIsoDate is %s', (value, valid) => {
    expect(isIsoDate(value)).toBe(valid);
  });

  test('given an approval timestamp then the short date reads its day, with the year', () => {
    expect(formatShortDate('2027-01-20T23:30:00Z', true)).toBe('Jan 20, 2027');
  });
});

describe('sessionFor', () => {
  test('given a lowercase state and a year then it finds that record', () => {
    expect(sessionFor('ga', 2027, MOCK_SESSIONS)).toBe(REGULAR_SESSION);
  });

  test('given a year the calendar lacks then there is no record', () => {
    expect(sessionFor('GA', 2031, MOCK_SESSIONS)).toBeUndefined();
  });
});

test('carryoverText names both cases in a word and a line', () => {
  expect(carryoverText(true).label).toBe('Carryover');
  expect(carryoverText(false).label).toBe('No carryover');
});

test('carryoverText says whether bills from the previous session carry in', () => {
  expect(carryoverText(true).explanation).toBe(
    'Bills from the previous session carry into this one.'
  );
  expect(carryoverText(false).explanation).toBe(
    'Bills from the previous session do not carry into this one.'
  );
});
