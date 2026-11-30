/**
 * The other v2 reports of one comparison, found again by what it compares.
 *
 * An app v3 report on the v2 routes is an API v2 economy report for its
 * year. Its budget window is a second report, a budget-window report of
 * the same comparison (the same two policies in the same region) over the
 * window's years, and each other year of the window the reader opens is
 * an economy report of its own. Submitted again, API v2 finds such a
 * report by what it compares and joins its run, unless that run failed or
 * a newer release runs; a saved report's `/v2/user-reports` row names
 * only one report. So this page session keeps the reports it submitted or
 * read, keyed by the comparison: a budget window or a year opened again
 * reads the same report instead of submitting it again. A browser record keeps
 * its budget window's report itself (`budgetWindowReportId`), and the
 * report page its other years: a lookup is given what was kept, which
 * counts until this session has a report of its own for the comparison,
 * and never once this session replaced it (its run failed and the
 * reader asked again).
 *
 * Nothing here is written to storage: reports open for anyone holding
 * their ID, and what a session opened is not left for the next person on
 * this browser. Only report IDs are held, never what a report contains.
 */

/** A comparison of two v2 policies in one region; a null baseline is current law. */
export interface V2Comparison {
  countryId: string;
  regionCode: string;
  baselinePolicyId: string | null;
  reformPolicyId: string;
}

export interface BudgetWindowSpan {
  startYear: number;
  windowSize: number;
}

const comparisonKey = ({ countryId, regionCode, baselinePolicyId, reformPolicyId }: V2Comparison) =>
  [countryId, regionCode, baselinePolicyId ?? 'current-law', reformPolicyId].join('|');

const budgetWindows = new Map<string, string>();
const years = new Map<string, string>();
/** Reports this session replaced: kept elsewhere, they are not read again. */
const replacedReports = new Set<string>();

/** A report kept outside this session, unless this session replaced it. */
const unlessReplaced = (keptReportId: string | null | undefined) =>
  keptReportId && !replacedReports.has(keptReportId) ? keptReportId : undefined;

/** Forgets a comparison's report under `key`, and that it was ever this comparison's. */
function replace(reports: Map<string, string>, key: string): void {
  const replacedReportId = reports.get(key);
  if (replacedReportId) {
    replacedReports.add(replacedReportId);
  }
  reports.delete(key);
}

const budgetWindowKey = (comparison: V2Comparison, span: BudgetWindowSpan) =>
  `${comparisonKey(comparison)}|${span.startYear}+${span.windowSize}`;

const yearKey = (comparison: V2Comparison, year: number) => `${comparisonKey(comparison)}|${year}`;

export const comparisonReports = {
  /**
   * The budget-window report of this comparison and window: this
   * session's, else the one kept elsewhere (a browser record's) when
   * given and not replaced.
   */
  budgetWindow(
    comparison: V2Comparison,
    span: BudgetWindowSpan,
    keptReportId?: string | null
  ): string | undefined {
    return budgetWindows.get(budgetWindowKey(comparison, span)) ?? unlessReplaced(keptReportId);
  },
  rememberBudgetWindow(comparison: V2Comparison, span: BudgetWindowSpan, reportId: string): void {
    budgetWindows.set(budgetWindowKey(comparison, span), reportId);
  },
  /** Forgets a window's report, so the window is submitted again (its run failed). */
  forgetBudgetWindow(comparison: V2Comparison, span: BudgetWindowSpan): void {
    replace(budgetWindows, budgetWindowKey(comparison, span));
  },
  /**
   * The economy report of this comparison for one year: this session's,
   * else the one kept elsewhere when given and not replaced.
   */
  year(comparison: V2Comparison, year: number, keptReportId?: string | null): string | undefined {
    return years.get(yearKey(comparison, year)) ?? unlessReplaced(keptReportId);
  },
  rememberYear(comparison: V2Comparison, year: number, reportId: string): void {
    years.set(yearKey(comparison, year), reportId);
  },
  /** Forgets a year's report, so the year is submitted again (its run failed). */
  forgetYear(comparison: V2Comparison, year: number): void {
    replace(years, yearKey(comparison, year));
  },
};

const keptYearReports = new Map<string, Record<string, string>>();

/**
 * The other years of a report's window a page asked for, by the v2 report
 * each became, for a link this browser keeps nothing for (the report
 * page keeps a browser record's years in its storage).
 */
export const sessionYearReports = {
  get(reportId: string): Record<string, string> | undefined {
    return keptYearReports.get(reportId);
  },
  set(reportId: string, yearReports: Record<string, string>): void {
    keptYearReports.set(reportId, yearReports);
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

/** Forgets every comparison's reports: when a signed-in session ends, and between tests. */
export function forgetComparisonReports(): void {
  budgetWindows.clear();
  years.clear();
  replacedReports.clear();
  keptYearReports.clear();
  shownRunsByPage.clear();
}
