import type { BillComparison, BillValidation } from '@/api/billFeed';

/** A fiscal note stored as a range with its source and link, but no point estimate. */
export const RANGE_ONLY_FISCAL_NOTE: BillValidation = {
  peEstimate: -800_583_615,
  fiscalNoteSource: 'GA Dept. of Audits & Accounts / OPB',
  fiscalNoteUrl: 'https://opb.georgia.gov/fiscal-notes/hb1001',
  targetRangeLow: -840_000_000,
  targetRangeHigh: -680_000_000,
  withinRange: true,
  differencePct: 5.3,
};

/** That fiscal note with no range: only its source and link. */
export const LINK_ONLY_FISCAL_NOTE: BillValidation = {
  ...RANGE_ONLY_FISCAL_NOTE,
  targetRangeLow: undefined,
  targetRangeHigh: undefined,
};

/**
 * A think tank's estimate of the same bill: a comparison row that is not
 * the fiscal note, which the review leaves out of its rows for want of a
 * single figure.
 */
export const THINK_TANK_COMPARISON: BillComparison = {
  source: 'Georgia Budget and Policy Institute',
  tier: 'think_tank',
  kind: 'third_party',
  estimate: -790_000_000,
  window: 'FY2028',
  peEstimate: -800_583_615,
  url: 'https://gbpi.org/analysis/hb1001',
};

/** A comparison row with no kind that links the fiscal note's page: the note itself. */
export const FISCAL_NOTE_PAGE_COMPARISON: BillComparison = {
  source: 'Georgia Office of Planning and Budget',
  tier: 'official',
  estimate: -760_000_000,
  window: 'FY2028',
  peEstimate: -800_583_615,
  url: RANGE_ONLY_FISCAL_NOTE.fiscalNoteUrl,
};
