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
  session: { name: '2027-2028 Regular Session', year: 2027 },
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

/** A 2027 New York bill. */
export const NY_2027_BILL: TrackedBill = {
  ...GA_2027_BILL,
  id: 'ny-s100-2027',
  jurisdiction: 'New York',
  state: 'NY',
  title: 'NY S 100: Empire State child credit to $1,000',
  session: { name: '2027-2028 Regular Session', year: 2027 },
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
