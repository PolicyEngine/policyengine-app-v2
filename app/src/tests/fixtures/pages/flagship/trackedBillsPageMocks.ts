import type { TrackedBill } from '@/api/billFeed';
import { TRACKED_BILL } from '@/tests/fixtures/libs/flagship/trackedBillMocks';

/** A 2027 Georgia bill a review approved, with its import's fields. */
export const GA_2027_BILL: TrackedBill = {
  ...TRACKED_BILL,
  id: 'ga-hb111-2027',
  jurisdiction: 'Georgia',
  state: 'GA',
  title: 'GA HB 111: Retirement income exclusion to $100,000',
  summary: 'Raises the retirement income exclusion for filers 65 and older to $100,000.',
  session: { name: '2027_28', year: 2027 },
  sponsors: [{ name: 'Jane Doe', primary: true, party: 'Republican', district: '7' }],
  introducedDate: '2027-01-12',
  approvedAt: '2027-01-20T15:00:00Z',
};

/** A second 2027 Georgia bill, approved earlier. */
export const GA_2027_EARLIER_BILL: TrackedBill = {
  ...GA_2027_BILL,
  id: 'ga-sb40-2027',
  title: 'GA SB 40: Flat rate to 4.99%',
  approvedAt: '2027-01-14T15:00:00Z',
};

/** A 2027 New York bill, approved after both Georgia bills. */
export const NY_2027_BILL: TrackedBill = {
  ...GA_2027_BILL,
  id: 'ny-s100-2027',
  jurisdiction: 'New York',
  state: 'NY',
  title: 'NY S 100: Empire State child credit to $1,000',
  session: { name: '2027_28', year: 2027 },
  approvedAt: '2027-01-25T15:00:00Z',
};

/** A 2026 Utah analysis, from before the tracker recorded sessions. */
export const UT_ARCHIVE_BILL: TrackedBill = {
  ...TRACKED_BILL,
  id: 'ut-hb210',
  jurisdiction: 'Utah',
  state: 'UT',
  title: 'UT HB 210: Income tax rate to 4.5%',
  summary: 'Lowers the income tax rate to 4.5%.',
};

/** A federal analysis from the same archive (TRACKED_BILL has no state). */
export const FEDERAL_ARCHIVE_BILL: TrackedBill = TRACKED_BILL;

export const SECTION_BILLS: TrackedBill[] = [
  UT_ARCHIVE_BILL,
  GA_2027_EARLIER_BILL,
  FEDERAL_ARCHIVE_BILL,
  NY_2027_BILL,
  GA_2027_BILL,
];

/** The bills in SECTION_BILLS's 2027 sessions, newest approval first, across states. */
export const SECTION_2027_NEWEST_FIRST: TrackedBill[] = [
  NY_2027_BILL,
  GA_2027_BILL,
  GA_2027_EARLIER_BILL,
];

/** How many bills a long session lists, more than one page of the list view. */
export const LONG_SESSION_BILL_COUNT = 23;

/**
 * A 2027 session with more bills than the list shows at once, alternating
 * Georgia and Texas, each approved a day after the one before.
 */
export const LONG_SESSION_BILLS: TrackedBill[] = Array.from(
  { length: LONG_SESSION_BILL_COUNT },
  (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    const state = index % 2 === 0 ? 'GA' : 'TX';
    return {
      ...GA_2027_BILL,
      id: `${state.toLowerCase()}-hb${100 + index}-2027`,
      state,
      jurisdiction: state === 'GA' ? 'Georgia' : 'Texas',
      title: `${state} HB ${100 + index}: Bill approved March ${index + 1}`,
      approvedAt: `2027-03-${day}T15:00:00Z`,
    };
  }
);
