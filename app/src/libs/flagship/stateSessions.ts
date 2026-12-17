import { STATE_SESSIONS, type SessionEndBasis, type StateSession } from '@/data/stateSessions';

/**
 * Where a state's legislative session stands on a given day, and how the
 * session map and state panel say it.
 *
 * Every date here is an ISO calendar date (YYYY-MM-DD). Dates compare as
 * strings and count days in UTC, so no time zone or daylight-saving change
 * moves a session by a day: `new Date('2027-01-11')` is midnight UTC, which
 * is still January 10 in the United States.
 */

export type SessionStatus =
  | 'in_session'
  | 'upcoming'
  | 'adjourned'
  | 'year_round'
  /** The legislature holds no regular session that year. */
  | 'no_session'
  /** No record, or no convening date yet. */
  | 'unknown';

export const SESSION_STATUS_LABELS: Record<SessionStatus, string> = {
  in_session: 'In session',
  upcoming: 'Upcoming',
  year_round: 'Meets year-round',
  adjourned: 'Adjourned',
  no_session: 'No session',
  unknown: 'Dates not set',
};

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DAY_MS = 86_400_000;

/** True for a real calendar date written YYYY-MM-DD (not "2027-02-30"). */
export function isIsoDate(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  const match = ISO_DATE.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

/** Days since the epoch of an ISO date, counted in UTC. */
function dayNumber(iso: string): number {
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

/** Whole days from one ISO date to another: 1 from Jan 11 to Jan 12. */
export function daysBetween(from: string, to: string): number {
  return Math.round(dayNumber(to) - dayNumber(from));
}

/** Today's date where the reader is, as YYYY-MM-DD. */
export function todayIso(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** A state's session record for a year, if the calendar has one. */
export function sessionFor(
  state: string,
  year: number,
  sessions: StateSession[] = STATE_SESSIONS
): StateSession | undefined {
  const code = state.toUpperCase();
  return sessions.find((session) => session.state === code && session.year === year);
}

/**
 * Where the session stands on `today`: not yet begun, meeting, adjourned,
 * or a year-round body between its dates. A session with no convening
 * date and no year-round body is "dates not set".
 */
export function sessionStatus(session: StateSession | undefined, today: string): SessionStatus {
  if (!session) {
    return 'unknown';
  }
  if (session.endBasis === 'no_session') {
    return 'no_session';
  }
  if (session.start && today < session.start) {
    return 'upcoming';
  }
  if (session.end && today > session.end) {
    return 'adjourned';
  }
  if (session.yearRound) {
    return 'year_round';
  }
  return session.start ? 'in_session' : 'unknown';
}

/**
 * The session's length in calendar days, first and last day included
 * (Jan 11 to Apr 8 is 88 days); none for a year-round body or a session
 * without both dates.
 */
export function sessionLengthDays(session: StateSession | undefined): number | null {
  if (!session || session.yearRound || !session.start || !session.end) {
    return null;
  }
  return daysBetween(session.start, session.end) + 1;
}

/**
 * Which day of the session `today` is (the first day is day 1); none
 * before it convenes, after it adjourns, or without a convening date.
 */
export function dayOfSession(session: StateSession | undefined, today: string): number | null {
  if (!session?.start || today < session.start || (session.end && today > session.end)) {
    return null;
  }
  return daysBetween(session.start, today) + 1;
}

/** "Apr 8", or "Apr 8, 2027" with the year. */
export function formatShortDate(iso: string, withYear = false): string {
  if (!isIsoDate(iso.slice(0, 10))) {
    return iso;
  }
  const [year, month, day] = iso.slice(0, 10).split('-').map(Number);
  const text = `${MONTHS[month - 1]} ${day}`;
  return withYear ? `${text}, ${year}` : text;
}

/**
 * The session's dates as one range: "Jan 11 – Apr 8, 2027", or with both
 * years when it spans two ("Dec 7, 2026 – Sep 10, 2027").
 */
export function formatSessionDates(session: StateSession | undefined): string {
  if (!session || session.endBasis === 'no_session') {
    return session ? `No ${session.year} session` : 'Dates not set';
  }
  const { start, end } = session;
  if (start && end) {
    return start.slice(0, 4) === end.slice(0, 4)
      ? `${formatShortDate(start)} – ${formatShortDate(end, true)}`
      : `${formatShortDate(start, true)} – ${formatShortDate(end, true)}`;
  }
  if (start) {
    return `From ${formatShortDate(start, true)}`;
  }
  if (end) {
    return `Until ${formatShortDate(end, true)}`;
  }
  return 'Dates not set';
}

/** "88 days", or "Meets year-round"; empty when neither can be said. */
export function formatSessionLength(session: StateSession | undefined): string {
  if (session?.yearRound) {
    return 'Meets year-round';
  }
  const days = sessionLengthDays(session);
  return days === null ? '' : `${days} ${days === 1 ? 'day' : 'days'}`;
}

/**
 * Where the session is now, in a few words: "Day 23 of 88", "Starts in
 * 12 days", "Adjourned Apr 8", "Convened Jan 6" for a year-round body.
 */
export function sessionProgress(
  session: StateSession | undefined,
  today: string,
  year: number
): string {
  const status = sessionStatus(session, today);
  if (!session || status === 'unknown') {
    return 'Dates not set';
  }
  if (status === 'no_session') {
    return `No ${year} session`;
  }
  if (status === 'upcoming' && session.start) {
    const days = daysBetween(today, session.start);
    return days === 1 ? 'Starts tomorrow' : `Starts in ${days} days`;
  }
  if (status === 'adjourned' && session.end) {
    return `Adjourned ${formatShortDate(session.end, session.end.slice(0, 4) !== String(year))}`;
  }
  if (status === 'year_round') {
    return session.start
      ? `Convened ${formatShortDate(session.start, session.start.slice(0, 4) !== String(year))}`
      : 'Meets year-round';
  }
  const day = dayOfSession(session, today);
  const length = sessionLengthDays(session);
  if (day === null) {
    return SESSION_STATUS_LABELS[status];
  }
  return length === null ? `Day ${day}` : `Day ${day} of ${length}`;
}

/** What the end date rests on, in one short sentence. */
export const END_BASIS_NOTES: Partial<Record<SessionEndBasis, string>> = {
  constitutional: 'The state constitution sets the end date.',
  statutory: 'State law sets the end date.',
  calendar: 'The end date is from the legislature’s calendar.',
  estimate: 'The end date is an estimate.',
};

/**
 * The carryover badge's word and its one-line explanation. `carryover` says
 * whether bills from the legislature's previous session carry into this one,
 * as the tracker records it: true in the second year of most two-year
 * sessions, false in the first.
 */
export function carryoverText(carryover: boolean): { label: string; explanation: string } {
  return carryover
    ? {
        label: 'Carryover',
        explanation: 'Bills from the previous session carry into this one.',
      }
    : {
        label: 'No carryover',
        explanation: 'Bills from the previous session do not carry into this one.',
      };
}
