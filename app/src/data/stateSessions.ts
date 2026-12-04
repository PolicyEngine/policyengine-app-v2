/**
 * State legislative session calendars, for the Tracked bills section's
 * session map and state panel.
 *
 * STUB — replaced by the sourced calendar before review. These few
 * records only exercise the map and the panel; their dates are not
 * checked against the legislatures' calendars.
 *
 * One record per state (or DC) and session year. Dates are ISO
 * (YYYY-MM-DD) calendar dates with no time or zone.
 */

/** Where a session's end date comes from. */
export type SessionEndBasis =
  /** A limit the state constitution sets (Texas: 140 days). */
  | 'constitutional'
  /** A limit state law sets. */
  | 'statutory'
  /** The legislature's own published calendar. */
  | 'calendar'
  /** An estimate, e.g. from the last few sessions' lengths. */
  | 'estimate'
  /** No end date is set (some year-round bodies). */
  | 'none'
  /** The legislature holds no regular session that year. */
  | 'no_session';

export interface StateSession {
  /** Two-letter code: "GA", "DC". */
  state: string;
  /** The calendar year the record covers: 2027. */
  year: number;
  /** "2027 Regular Session". */
  name: string;
  /** ISO date the session convenes, when set. */
  start: string | null;
  /** ISO date it adjourns sine die, scheduled or the latest the limit allows. */
  end: string | null;
  endBasis: SessionEndBasis;
  /** The body can meet at any time of year rather than in one fixed session. */
  yearRound: boolean;
  /** Bills not passed this year stay alive for the legislature's next session. */
  carryover: boolean;
  note?: string;
  /** Where the dates come from, most authoritative first. */
  sources: string[];
}

export const STATE_SESSIONS: StateSession[] = [
  {
    state: 'CA',
    year: 2027,
    name: '2027–28 Regular Session',
    start: '2026-12-07',
    end: '2027-09-10',
    endBasis: 'calendar',
    yearRound: false,
    carryover: true,
    note: 'The legislature convenes in December 2026 to organize and returns in January.',
    sources: ['https://www.legislature.ca.gov/'],
  },
  {
    state: 'DC',
    year: 2027,
    name: 'Council Period 27',
    start: '2027-01-02',
    end: null,
    endBasis: 'none',
    yearRound: true,
    carryover: true,
    sources: ['https://dccouncil.gov/'],
  },
  {
    state: 'GA',
    year: 2026,
    name: '2026 Regular Session',
    start: '2026-01-12',
    end: '2026-04-03',
    endBasis: 'estimate',
    yearRound: false,
    carryover: true,
    sources: ['https://www.legis.ga.gov/'],
  },
  {
    state: 'GA',
    year: 2027,
    name: '2027 Regular Session',
    start: '2027-01-11',
    end: '2027-04-08',
    endBasis: 'estimate',
    yearRound: false,
    carryover: true,
    note: 'The session runs 40 legislative days, so the end date moves with the calendar the leaders set.',
    sources: ['https://www.legis.ga.gov/'],
  },
  {
    state: 'NY',
    year: 2027,
    name: '2027 Regular Session',
    start: '2027-01-06',
    end: '2027-12-31',
    endBasis: 'calendar',
    yearRound: true,
    carryover: true,
    note: 'The scheduled session calendar usually ends in June; the legislature can meet later in the year.',
    sources: ['https://nyassembly.gov/'],
  },
  {
    state: 'TX',
    year: 2027,
    name: '90th Legislature, Regular Session',
    start: '2027-01-12',
    end: '2027-05-31',
    endBasis: 'constitutional',
    yearRound: false,
    carryover: false,
    sources: ['https://capitol.texas.gov/'],
  },
];
