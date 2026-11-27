import type { V2PackageVersions } from '@/api/v2ReportRuns';

/**
 * Which local-area report run the Local areas tab of a detailed-save report
 * shows. A national report and its local-area report (one created with
 * `data_source: "local_area_dataset"`) are separate reports that share a
 * `dataset_independent_key`, and the tab shows the local-area run on the
 * same country package and .py versions as the national run, so its maps
 * and the national figures come from one release.
 */

/** A report run, as a report read and `GET /v2/reports/{id}/runs` name it: enough to choose one. */
export interface VersionedRun extends V2PackageVersions {
  id: string;
  status: 'pending' | 'running' | 'succeeded' | 'failed';
}

/** A local-area report and its runs, newest first. */
export interface LocalAreaReportRuns<Run extends VersionedRun> {
  reportId: string;
  runs: readonly Run[];
}

/** A local-area report's run to show, with the report it belongs to. */
export interface LocalAreaRunChoice<Run extends VersionedRun> {
  reportId: string;
  run: Run;
}

/**
 * Whether a run calculated on exactly these versions. A budget-window run
 * that names no versions is on none.
 */
export function onVersions(
  run: { country_package_version: string | null; policyengine_version: string | null },
  versions: V2PackageVersions
): boolean {
  return (
    run.country_package_version === versions.country_package_version &&
    run.policyengine_version === versions.policyengine_version
  );
}

/**
 * The order runs on the national run's versions are preferred in: one that
 * succeeded shows its maps; one still calculating will; a failed one shows
 * its error, with Retry.
 */
const STATUS_PREFERENCE: readonly (readonly VersionedRun['status'][])[] = [
  ['succeeded'],
  ['pending', 'running'],
  ['failed'],
];

/**
 * The local-area run to show beside a national run on `versions`: among
 * `reports` (newest created first, as the search by
 * `dataset_independent_key` answers them), each with its runs newest first,
 * a run on those versions that succeeded, else one pending or running, else
 * the newest that failed; of two equally good, the newer report's, then the
 * newer run. Null when no run is on those versions.
 */
export function localAreaRunToShow<Run extends VersionedRun>(
  reports: readonly LocalAreaReportRuns<Run>[],
  versions: V2PackageVersions
): LocalAreaRunChoice<Run> | null {
  for (const statuses of STATUS_PREFERENCE) {
    for (const report of reports) {
      const run = report.runs.find(
        (candidate) => statuses.includes(candidate.status) && onVersions(candidate, versions)
      );
      if (run) {
        return { reportId: report.reportId, run };
      }
    }
  }
  return null;
}
