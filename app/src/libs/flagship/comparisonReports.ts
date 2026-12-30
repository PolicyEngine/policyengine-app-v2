import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';

/**
 * The economy reports a page session submitted, found again by what they
 * compare and their year.
 *
 * A bill's report on the v2 routes is an API v2 economy report of the
 * bill against current law for one year (useV2BillEconomy). Submitted
 * again, API v2 finds such a report by what it compares and joins its
 * run, unless that run failed or a newer release runs. So this page
 * session keeps the reports it submitted, keyed by the comparison and
 * year, each with the run its submission answered: a year shown again
 * reads the same report at the same run instead of submitting it again,
 * and a failed one is forgotten so that asking again submits it.
 *
 * Nothing here is written to storage: reports open for anyone holding
 * their ID, and what a session opened is not left for the next person on
 * this browser. Only report and run IDs are held, never what a report contains.
 */

/** A comparison of two v2 policies in one region; a null baseline is current law. */
export interface V2Comparison {
  countryId: string;
  regionCode: string;
  baselinePolicyId: string | null;
  reformPolicyId: string;
}

const comparisonKey = ({ countryId, regionCode, baselinePolicyId, reformPolicyId }: V2Comparison) =>
  [countryId, regionCode, baselinePolicyId ?? 'current-law', reformPolicyId].join('|');

/** A report this session submitted, and its run to read. */
export interface SubmittedReport {
  reportId: string;
  /** Null only for a report answered without a run. */
  runId: string | null;
}

const years = new Map<string, SubmittedReport>();

const yearKey = (comparison: V2Comparison, year: number) => `${comparisonKey(comparison)}|${year}`;

export const comparisonReports = {
  /** The economy report this session submitted for this comparison and year. */
  year(comparison: V2Comparison, year: number): SubmittedReport | undefined {
    return years.get(yearKey(comparison, year));
  },
  rememberYear(comparison: V2Comparison, year: number, report: SubmittedReport): void {
    years.set(yearKey(comparison, year), report);
  },
  /** Forgets a year's report, so the year is submitted again (its run failed). */
  forgetYear(comparison: V2Comparison, year: number): void {
    years.delete(yearKey(comparison, year));
  },
};

/**
 * Forgets every comparison's reports, and every report page's runs and
 * re-runs (reportPageSession): when a signed-in session ends, and between
 * tests.
 */
export function forgetComparisonReports(): void {
  years.clear();
  forgetReportPageSessions();
}
