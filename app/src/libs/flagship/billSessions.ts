import { STATE_NAMES, type TrackedBill } from '@/api/billFeed';
import { formatLongDate } from '@/libs/flagship/billOverview';

/**
 * The Tracked bills section lists approved bill reports by legislative
 * session and state. Sessions from 2027 on each have their own section;
 * the analyses from before the tracker recorded a session (the 2026
 * sessions and a few earlier bills) share one archive.
 */

/** The session the section opens on when the link names none. */
export const CURRENT_SESSION_YEAR = 2027;

/** The archive's key in the session selector and the URL (`?session=archive`). */
export const ARCHIVE_SESSION = 'archive';

/** The URL's word for every session section closed (`?session=none`). */
export const NO_OPEN_SESSION = 'none';

export type BillSessionKey = number | typeof ARCHIVE_SESSION;

/** The place key of a federal bill, as the state picker names that scope. */
export const FEDERAL_PLACE = 'federal';

type SessionBill = Pick<TrackedBill, 'session'>;

/**
 * A bill's session: its start year from 2027 on, else the archive. A
 * two-year session (2027-2028) files under its first year.
 */
export function billSessionKey(bill: SessionBill): BillSessionKey {
  const year = bill.session?.year;
  return typeof year === 'number' && year >= CURRENT_SESSION_YEAR ? year : ARCHIVE_SESSION;
}

export interface SessionOption {
  key: BillSessionKey;
  label: string;
  count: number;
}

/** "2027 legislative sessions", or "2026 and earlier" for the archive. */
export function sessionLabel(key: BillSessionKey): string {
  return key === ARCHIVE_SESSION
    ? `${CURRENT_SESSION_YEAR - 1} and earlier`
    : `${key} legislative sessions`;
}

/**
 * The calendar year a section's session map shows: its own year, or for
 * the archive the last year before the tracker recorded sessions (2026).
 */
export function sessionCalendarYear(key: BillSessionKey): number {
  return key === ARCHIVE_SESSION ? CURRENT_SESSION_YEAR - 1 : key;
}

/**
 * The sessions to choose from, newest first: every session year that has a
 * report, the current one even before its first report, and the archive
 * last when it has any.
 */
export function sessionOptions(bills: SessionBill[]): SessionOption[] {
  const counts = new Map<BillSessionKey, number>([[CURRENT_SESSION_YEAR, 0]]);
  for (const bill of bills) {
    const key = billSessionKey(bill);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const years = [...counts.keys()]
    .filter((key): key is number => key !== ARCHIVE_SESSION)
    .sort((a, b) => b - a);
  const keys: BillSessionKey[] = counts.has(ARCHIVE_SESSION) ? [...years, ARCHIVE_SESSION] : years;
  return keys.map((key) => ({ key, label: sessionLabel(key), count: counts.get(key) ?? 0 }));
}

/**
 * The session a link names (`?session=2027`, `?session=archive`), or the
 * newest session with a report when it names none or one the list lacks.
 * Before the first report of the newest session, that is the current one.
 */
export function resolveSession(param: string | null, options: SessionOption[]): BillSessionKey {
  const named =
    param === ARCHIVE_SESSION
      ? ARCHIVE_SESSION
      : /^\d{4}$/.test(param ?? '')
        ? Number(param)
        : null;
  if (named !== null && options.some((option) => option.key === named)) {
    return named;
  }
  return options[0]?.key ?? CURRENT_SESSION_YEAR;
}

/**
 * The open section: the one the link names, none for `?session=none`,
 * and otherwise the newest (resolveSession).
 */
export function resolveOpenSession(
  param: string | null,
  options: SessionOption[]
): BillSessionKey | null {
  return param === NO_OPEN_SESSION ? null : resolveSession(param, options);
}

/** The section's place key: a lowercase state code, or FEDERAL_PLACE for a federal bill. */
export function billPlaceKey(bill: Pick<TrackedBill, 'state'>): string {
  return bill.state ? bill.state.toLowerCase() : FEDERAL_PLACE;
}

export interface PlaceGroup<T> {
  /** A lowercase state code, or FEDERAL_PLACE for federal bills. */
  key: string;
  name: string;
  bills: T[];
}

/** "Georgia", "District of Columbia" or "Federal" for a place key. */
export const placeName = (key: string) =>
  key === FEDERAL_PLACE ? 'Federal' : (STATE_NAMES[key.toUpperCase()] ?? key.toUpperCase());

type DatedBill = Pick<TrackedBill, 'approvedAt' | 'date' | 'title'>;

/**
 * Newest first: by the date the review approved the bill, or for a bill
 * approved before the tracker recorded that, the analysis date; then by
 * title.
 */
export function newestFirst(a: DatedBill, b: DatedBill): number {
  return (
    (b.approvedAt ?? b.date ?? '').localeCompare(a.approvedAt ?? a.date ?? '') ||
    a.title.localeCompare(b.title)
  );
}

/**
 * The date a bill is listed by, in words: "Approved January 20, 2027", or
 * "Analyzed July 6, 2026" for a bill from before the tracker recorded
 * approvals; empty with neither.
 */
export function billDateLine(bill: Pick<TrackedBill, 'approvedAt' | 'date'>): string {
  if (bill.approvedAt) {
    return `Approved ${formatLongDate(bill.approvedAt)}`;
  }
  return bill.date ? `Analyzed ${formatLongDate(bill.date)}` : '';
}

/**
 * Bills by state, states in alphabetical order and federal bills last;
 * within a state, the newest approval first.
 */
export function groupByPlace<
  T extends Pick<TrackedBill, 'state' | 'approvedAt' | 'date' | 'title'>,
>(bills: T[]): PlaceGroup<T>[] {
  const groups = new Map<string, T[]>();
  for (const bill of bills) {
    const key = billPlaceKey(bill);
    groups.set(key, [...(groups.get(key) ?? []), bill]);
  }
  return [...groups.entries()]
    .map(([key, grouped]) => ({ key, name: placeName(key), bills: [...grouped].sort(newestFirst) }))
    .sort(
      (a, b) =>
        Number(a.key === FEDERAL_PLACE) - Number(b.key === FEDERAL_PLACE) ||
        a.name.localeCompare(b.name)
    );
}

/** The bills a session view shows: that session's, in one place or all. */
export function billsInView<T extends Pick<TrackedBill, 'session' | 'state'>>(
  bills: T[],
  session: BillSessionKey,
  place: string | null
): T[] {
  return bills.filter(
    (bill) => billSessionKey(bill) === session && (!place || billPlaceKey(bill) === place)
  );
}
