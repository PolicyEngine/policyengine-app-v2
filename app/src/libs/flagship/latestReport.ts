import { reportLink, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { ranAgainstReform } from '@/libs/flagship/reportComparison';
import { readReportMeta } from '@/libs/flagship/runReport';
import { indexingOfProvision } from '@/libs/flagship/storedPolicyValues';
import type { Reform } from '@/types/ingredients/Reform';
import type { Parameter } from '@/types/subIngredients/parameter';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

/** A parameter's dated values in one fixed form, to compare two reforms by. */
function valueKey(path: string, intervals: ValueInterval[]) {
  return `${path}=${JSON.stringify(
    [...intervals]
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .map((interval) => [
        interval.startDate,
        interval.endDate,
        interval.value,
        indexingOfProvision(interval),
      ])
  )}`;
}

/**
 * A report with what the API says it ran, when its records were read: the
 * policy its baseline simulation ran (a v1 report's policy, or for a v2
 * report whether its baseline ran a policy at all: current law runs
 * none), and the parameters its reform policy sets (see
 * savedReportReformParameters).
 */
export type ReportWithBaseline = FlagshipReportRecord & {
  baselinePolicyId?: string;
  baselineRanReform?: boolean;
  /** Its sides ran with a dynamic (API v2 `dynamic_id`): not the reform's own report. */
  ranWithDynamic?: boolean;
  reformParameters?: Parameter[];
};

/**
 * Whether a report was compared with something other than current law:
 * the run's details say so in the session that ran it (kept under the
 * report's link), the record links the saved reform it was compared with,
 * or its baseline simulation ran a policy other than current law.
 */
function comparedWithSavedReform(
  report: ReportWithBaseline,
  currentLawPolicyId: number | undefined
): boolean {
  return (
    !!readReportMeta(reportLink(report))?.baseline ||
    !!report.baselineReformId ||
    report.baselineRanReform === true ||
    ranAgainstReform(report.baselinePolicyId, currentLawPolicyId) === true
  );
}

/**
 * The report a saved reform's "View full impact report" opens: its newest
 * report for the year it runs, against current law, that ran the reform's
 * values as they are now. Null when there is none — then it runs one.
 * A report still computing is the one to open: its calculation goes on
 * on the server, so a new run would only start the wait again. Records
 * saved through the API keep no year, and no record keeps the changes
 * its reform policy made, so the caller fills in both; a report whose
 * policy could not be read does not match.
 */
export function latestMatchingReport(
  reform: Reform,
  reports: ReportWithBaseline[],
  year: number,
  currentLawPolicyId?: number
): FlagshipReportRecord | null {
  const reformKey = reform.parameters
    .map((parameter) => valueKey(parameter.name, parameter.values))
    .sort()
    .join('|');
  const matching = reports.filter((report) => {
    if (
      report.year !== String(year) ||
      report.ranWithDynamic ||
      comparedWithSavedReform(report, currentLawPolicyId)
    ) {
      return false;
    }
    if (!report.reformParameters) {
      return false;
    }
    const reportKey = report.reformParameters
      .map((parameter) => valueKey(parameter.name, parameter.values))
      .sort()
      .join('|');
    return reportKey === reformKey;
  });
  return matching.sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
}
