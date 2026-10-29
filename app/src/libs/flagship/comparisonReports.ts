/**
 * The other v2 reports of one comparison, found again by what it compares.
 *
 * A v3 report on the v2 routes is a v2 economy report for its year. Its
 * budget window is a second report, a budget-window report of the same
 * comparison (the same two policies in the same region) over the window's
 * years, and each other year of the window the reader opens is an economy
 * report of its own. The Public API cannot find a report by what it
 * compares, and a saved report's `/v2/user-reports` row names only one
 * report, so this page session keeps the reports it submitted or read,
 * keyed by the comparison: a budget window or a year opened again reads
 * the same report instead of submitting another. A browser record keeps
 * its budget window's report itself (`budgetWindowReportId`).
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

const budgetWindowKey = (comparison: V2Comparison, span: BudgetWindowSpan) =>
  `${comparisonKey(comparison)}|${span.startYear}+${span.windowSize}`;

const yearKey = (comparison: V2Comparison, year: number) => `${comparisonKey(comparison)}|${year}`;

export const comparisonReports = {
  /** The budget-window report of this comparison and window, when this session knows it. */
  budgetWindow(comparison: V2Comparison, span: BudgetWindowSpan): string | undefined {
    return budgetWindows.get(budgetWindowKey(comparison, span));
  },
  rememberBudgetWindow(comparison: V2Comparison, span: BudgetWindowSpan, reportId: string): void {
    budgetWindows.set(budgetWindowKey(comparison, span), reportId);
  },
  /** Forgets a window's report, so the window is submitted again (its run failed). */
  forgetBudgetWindow(comparison: V2Comparison, span: BudgetWindowSpan): void {
    budgetWindows.delete(budgetWindowKey(comparison, span));
  },
  /** The economy report of this comparison for one year, when this session knows it. */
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

/** Forgets every comparison's reports: when a signed-in session ends, and between tests. */
export function forgetComparisonReports(): void {
  budgetWindows.clear();
  years.clear();
  keptYearReports.clear();
}
