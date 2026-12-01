/**
 * The economy reports a page session submitted, found again by what they
 * compare and their year.
 *
 * A bill's report on the v2 routes is an API v2 economy report of the
 * bill against current law for one year (useV2BillEconomy). Submitted
 * again, API v2 finds such a report by what it compares and joins its
 * run, unless that run failed or a newer release runs. So this page
 * session keeps the reports it submitted, keyed by the comparison and
 * year: a year shown again reads the same report instead of submitting
 * it again, and a failed one is forgotten so that asking again submits it.
 *
 * It also keeps, for the session, what each report page shows: the run
 * it reads its report by (sessionShownRuns) and its re-run, followed or
 * failed (sessionPageReruns).
 *
 * Nothing here is written to storage: reports open for anyone holding
 * their ID, and what a session opened is not left for the next person on
 * this browser. Only report and run IDs and messages are held, never what
 * a report contains.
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

const years = new Map<string, string>();

const yearKey = (comparison: V2Comparison, year: number) => `${comparisonKey(comparison)}|${year}`;

export const comparisonReports = {
  /** The economy report this session submitted for this comparison and year. */
  year(comparison: V2Comparison, year: number): string | undefined {
    return years.get(yearKey(comparison, year));
  },
  rememberYear(comparison: V2Comparison, year: number, reportId: string): void {
    years.set(yearKey(comparison, year), reportId);
  },
  /** Forgets a year's report, so the year is submitted again (its run failed). */
  forgetYear(comparison: V2Comparison, year: number): void {
    years.delete(yearKey(comparison, year));
  },
};

const shownRunsByPage = new Map<string, Record<string, string>>();

/**
 * The runs a report page reads its reports by, by report ID, kept by the
 * page's own report for this session: the page opened again reads them,
 * not the first visit's cached reads, which a re-run has moved on from.
 */
export const sessionShownRuns = {
  get(pageReportId: string): Record<string, string> | undefined {
    return shownRunsByPage.get(pageReportId);
  },
  set(pageReportId: string, shownRuns: Record<string, string>): void {
    shownRunsByPage.set(pageReportId, shownRuns);
  },
};

/** A report page's re-run as this session last saw it. */
export interface SessionPageRerun {
  /** Runs still calculating that the page follows, by report ID. */
  followed?: { runs: Record<string, string>; force: boolean; startedAt?: number };
  /** The failure the page shows over its earlier results. */
  failure?: string;
}

const pageRerunsByPage = new Map<string, SessionPageRerun>();

/**
 * A report page's re-run, kept by the page's own report for this session:
 * the page opened again follows a re-run still calculating, or shows the
 * failure it showed, rather than dropping them with the page's state.
 */
export const sessionPageReruns = {
  get(pageReportId: string): SessionPageRerun | undefined {
    return pageRerunsByPage.get(pageReportId);
  },
  set(pageReportId: string, pageRerun: SessionPageRerun): void {
    pageRerunsByPage.set(pageReportId, pageRerun);
  },
  forget(pageReportId: string): void {
    pageRerunsByPage.delete(pageReportId);
  },
};

/**
 * Forgets every comparison's reports and every page's runs and re-runs:
 * when a signed-in session ends, and between tests.
 */
export function forgetComparisonReports(): void {
  years.clear();
  shownRunsByPage.clear();
  pageRerunsByPage.clear();
}
