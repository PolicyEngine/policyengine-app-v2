import type { TrackedBill } from '@/api/billFeed';
import { GA_HOUSEHOLD_EXAMPLES } from '@/tests/fixtures/components/flagship/report/householdExamplesMocks';
import { TRACKER_HOME } from '@/tests/fixtures/libs/flagship/billTrackerMocks';

const DECILE_SHARES = {
  gainMore5Pct: 0.2,
  gainLess5Pct: 0.1,
  noChange: 0.7,
  loseLess5Pct: 0,
  loseMore5Pct: 0,
};

export const TRACKED_BILL: TrackedBill = {
  id: 'us-hr1425',
  countryId: 'us',
  jurisdiction: 'US',
  title: 'HR 1425: Child Tax Credit to $5,000',
  status: 'In committee',
  summary: 'Raises the CTC to $5,000 per qualifying child.',
  provisions: [{ path: 'gov.irs.credits.ctc.amount.base[0].amount', value: 5000 }],
  keyFindings: ['External check (cost): within CRFB band.'],
  sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/1425',
  trackerUrl: `${TRACKER_HOME}/us/us-hr1425`,
  date: '2026-07-06',
  provenance: {
    modelVersion: '1.729.3',
    dataset: 'populace-us',
    datasetVersion: '1.17.0',
    computedAt: '2026-07-09T14:09:18Z',
  },
  validation: {
    fiscalNoteEstimate: -230_000_000_000,
    fiscalNoteUrl: 'https://www.cbo.gov/example',
    peEstimate: -225_500_000_000,
    targetRangeLow: -210_000_000_000,
    targetRangeHigh: -250_000_000_000,
    withinRange: true,
    differencePct: 2,
    discrepancyExplanation: 'The official score assumes a later effective date.',
    externalAnalyses: [
      { source: 'CRFB', url: 'https://www.crfb.org/example', estimate: -220_000_000_000 },
    ],
  },
  impacts: { revenue: -225_500_000_000, povertyPercentChange: -14.3 },
  impactData: {
    budgetary: { stateRevenueImpact: -225_500_000_000, households: 163_000_000 },
    poverty: { baselineRate: 0.169, reformRate: 0.145, percentChange: -14.3 },
    childPoverty: { baselineRate: 0.166, reformRate: 0.099, percentChange: -39.9 },
    winnersLosers: {
      gainMore5Pct: 0.236,
      gainLess5Pct: 0.199,
      noChange: 0.565,
      loseLess5Pct: 0,
      loseMore5Pct: 0,
      byDecile: { 1: DECILE_SHARES, 2: DECILE_SHARES },
    },
    decile: {
      average: { 1: 198.7, 2: 544.3 },
      relative: { 1: 0.0108, 2: 0.0164 },
    },
  },
};

/** A tracker bill that the feed does not list, and its tracker page. */
export const UNLISTED_BILL = { id: 'ks-hb2620', trackerUrl: `${TRACKER_HOME}/ks/ks-hb2620` };

/** A 2027 bill with the intake fields the tracker's OpenStates import records. */
export const INTAKE_TRACKED_BILL: TrackedBill = {
  ...TRACKED_BILL,
  sponsors: [
    { name: 'Primary Name', primary: true, party: 'Republican', district: '7' },
    { name: 'Cosponsor Name', primary: false, party: 'Democratic', district: '41' },
  ],
  introducedDate: '2027-01-12',
  session: { name: '2027_28', year: 2027 },
  billTextUrl: 'https://example.gov/hb12-sub.pdf',
};

/** The saved App v3 report an approved bill's review linked, as the tracker stores it. */
export const APPROVED_REPORT_URL =
  'https://policyengine.org/us/report/0b8f4e1a-2c3d-4e5f-8a9b-1c2d3e4f5a6b';

/** Where the overview opens that report: the calculator, which serves saved reports. */
export const APPROVED_REPORT_CALCULATOR_URL =
  'https://app.policyengine.org/us/report/0b8f4e1a-2c3d-4e5f-8a9b-1c2d3e4f5a6b';

/** A 2027 bill whose review approved a saved App v3 report. */
export const APPROVED_TRACKED_BILL: TrackedBill = {
  ...INTAKE_TRACKED_BILL,
  appReportUrl: APPROVED_REPORT_URL,
  approvedAt: '2027-01-20T15:00:00Z',
};

/** A 2027 Georgia bill whose review stored three example households. */
export const HOUSEHOLD_EXAMPLES_TRACKED_BILL: TrackedBill = {
  ...TRACKED_BILL,
  id: 'ga-hb111-2027',
  jurisdiction: 'Georgia',
  state: 'GA',
  title: 'GA HB 111: Georgia child tax credit',
  provisions: [{ path: 'gov.states.ga.tax.income.credits.ctc.amount', value: 500 }],
  trackerUrl: `${TRACKER_HOME}/ga/ga-hb111-2027`,
  householdExamples: GA_HOUSEHOLD_EXAMPLES,
};
