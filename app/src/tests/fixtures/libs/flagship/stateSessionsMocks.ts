import type { StateSession } from '@/data/stateSessions';

/** An 88-day session, January 11 to April 8, 2027. */
export const REGULAR_SESSION: StateSession = {
  state: 'GA',
  year: 2027,
  name: '2027 Regular Session',
  start: '2027-01-11',
  end: '2027-04-08',
  endBasis: 'estimate',
  yearRound: false,
  carryover: true,
  sources: ['https://www.legis.ga.gov/'],
};

/** Days around REGULAR_SESSION. */
export const REGULAR_SESSION_DAYS = {
  TWELVE_DAYS_BEFORE: '2026-12-30',
  DAY_BEFORE: '2027-01-10',
  FIRST_DAY: '2027-01-11',
  DAY_23: '2027-02-02',
  LAST_DAY: '2027-04-08',
  DAY_AFTER: '2027-04-09',
} as const;

/** A body that meets all year, from January 6. */
export const YEAR_ROUND_SESSION: StateSession = {
  state: 'NY',
  year: 2027,
  name: '2027 Regular Session',
  start: '2027-01-06',
  end: '2027-12-31',
  endBasis: 'calendar',
  yearRound: true,
  carryover: true,
  sources: ['https://nyassembly.gov/'],
};

/** A year-round body with no end date. */
export const OPEN_ENDED_SESSION: StateSession = {
  state: 'DC',
  year: 2027,
  name: 'Council Period 27',
  start: '2027-01-02',
  end: null,
  endBasis: 'none',
  yearRound: true,
  carryover: true,
  sources: ['https://dccouncil.gov/'],
};

/** A session that convenes in one year and adjourns in the next. */
export const CROSS_YEAR_SESSION: StateSession = {
  state: 'CA',
  year: 2027,
  name: '2027–28 Regular Session',
  start: '2026-12-07',
  end: '2027-09-10',
  endBasis: 'calendar',
  yearRound: false,
  carryover: true,
  sources: ['https://www.legislature.ca.gov/'],
};

/** A session whose dates are not set yet. */
export const UNDATED_SESSION: StateSession = {
  state: 'MT',
  year: 2027,
  name: '2027 Regular Session',
  start: null,
  end: null,
  endBasis: 'none',
  yearRound: false,
  carryover: false,
  sources: ['https://leg.mt.gov/'],
};

/** A year with no regular session. */
export const NO_SESSION_YEAR: StateSession = {
  state: 'MT',
  year: 2026,
  name: 'No regular session',
  start: null,
  end: null,
  endBasis: 'no_session',
  yearRound: false,
  carryover: false,
  sources: ['https://leg.mt.gov/'],
};

/** Utah's 2026 session, the calendar year the archive's map shows. */
export const ARCHIVE_YEAR_SESSION: StateSession = {
  state: 'UT',
  year: 2026,
  name: '2026 General Session',
  start: '2026-01-20',
  end: '2026-03-06',
  endBasis: 'constitutional',
  yearRound: false,
  carryover: false,
  sources: ['https://le.utah.gov/'],
};

export const MOCK_SESSIONS: StateSession[] = [
  REGULAR_SESSION,
  YEAR_ROUND_SESSION,
  OPEN_ENDED_SESSION,
  CROSS_YEAR_SESSION,
  UNDATED_SESSION,
  NO_SESSION_YEAR,
  ARCHIVE_YEAR_SESSION,
];
