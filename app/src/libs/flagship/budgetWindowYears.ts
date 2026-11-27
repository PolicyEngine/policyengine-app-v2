import type { YearStatus } from '@/components/flagship/report/ReportYearSwitcher';
import type { ReportYearEconomy } from '@/hooks/useReportYearEconomy';

/** A report's budget window: its first year and how many years it spans. */
export interface BudgetWindowSpan {
  startYear: number;
  windowSize: number;
}

/**
 * A report's budget-window years, from the first: none for a window of
 * one year, for no window, or before the report's year is known.
 */
export function budgetWindowYears(
  budgetWindow: BudgetWindowSpan | undefined,
  reportYear: string | number | undefined
): string[] {
  if (!budgetWindow || budgetWindow.windowSize <= 1 || !reportYear) {
    return [];
  }
  return Array.from({ length: budgetWindow.windowSize }, (_, index) =>
    String(budgetWindow.startYear + index)
  );
}

/**
 * Where each year of a report's window stands, for the year switcher and
 * the All years view: the report's own year is done once its results are
 * in; another year is not run until asked for, then computing, done or
 * failed as its economy is.
 */
export function windowYearStatuses(
  windowYears: readonly string[],
  reportYear: string,
  reportYearDone: boolean,
  yearEconomies: Readonly<Record<string, Pick<ReportYearEconomy, 'status'> | undefined>>
): Record<string, YearStatus> {
  return Object.fromEntries(
    windowYears.map((windowYear): [string, YearStatus] => {
      if (windowYear === reportYear) {
        return [windowYear, reportYearDone ? 'done' : 'computing'];
      }
      const economy = yearEconomies[windowYear];
      return [
        windowYear,
        !economy
          ? 'not-run'
          : economy.status === 'complete'
            ? 'done'
            : economy.status === 'error'
              ? 'error'
              : 'computing',
      ];
    })
  );
}
