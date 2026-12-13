import { windowYearRun, type V2BudgetWindowReportItem } from '@/api/v2Reports';
import type { YearStatus } from '@/components/flagship/report/ReportYearSwitcher';
import type { ReportYearEconomy } from '@/hooks/useReportYearEconomy';

/** A budget window: `windowSize` years from `startYear`. */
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

const yearStatus = (economy: Pick<ReportYearEconomy, 'status'>): YearStatus =>
  economy.status === 'complete' ? 'done' : economy.status === 'error' ? 'error' : 'computing';

/**
 * Where each year of an API v2 budget window's report stands, for the
 * year switcher and the All years view: a year the page reads in full
 * stands as that read does; any other as the window's run has it. Every
 * year runs with the window, so none is "not run" once the window has a
 * run.
 */
export function v2WindowYearStatuses(
  windowReport: V2BudgetWindowReportItem,
  windowYears: readonly string[],
  yearEconomies: Readonly<
    Record<string, (Pick<ReportYearEconomy, 'status'> & { readError?: Error | null }) | undefined>
  >
): Record<string, YearStatus> {
  return Object.fromEntries(
    windowYears.map((windowYear): [string, YearStatus] => {
      const economy = yearEconomies[windowYear];
      // A year whose result could not be read was calculated: only the read failed.
      if (economy?.readError) {
        return [windowYear, 'done'];
      }
      if (economy) {
        return [windowYear, yearStatus(economy)];
      }
      const yearRun = windowYearRun(windowReport, Number(windowYear));
      if (!windowReport.run) {
        return [windowYear, 'not-run'];
      }
      return [
        windowYear,
        yearRun?.status === 'succeeded'
          ? 'done'
          : yearRun?.status === 'failed'
            ? 'error'
            : 'computing',
      ];
    })
  );
}
