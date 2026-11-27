import type { LocalAreaReportRuns, VersionedRun } from '@/libs/flagship/localAreaReportRun';

/** The versions the national run the page shows calculated on. */
export const NATIONAL_RUN_VERSIONS = {
  country_package_version: '2.62.0',
  policyengine_version: '6.17.1',
} as const;

/** An older release's versions. */
export const OLDER_VERSIONS = {
  country_package_version: '2.58.0',
  policyengine_version: '6.16.0',
} as const;

/** The national run's .py version with another country package version. */
export const OTHER_COUNTRY_PACKAGE_VERSIONS = {
  country_package_version: '2.61.0',
  policyengine_version: NATIONAL_RUN_VERSIONS.policyengine_version,
} as const;

export const LOCAL_AREA_REPORT_ID = '6a1f0c52-0d7e-4a51-9d5e-1b2c3d4e5f60';
export const NEWER_LOCAL_AREA_REPORT_ID = '7b2a1d63-1e8f-4b62-8e6f-2c3d4e5f6071';

export const SUCCEEDED_RUN_ID = '11111111-2222-4333-8444-555555555555';
export const FAILED_RUN_ID = '22222222-3333-4444-8555-666666666666';
export const RUNNING_RUN_ID = '33333333-4444-4555-8666-777777777777';
export const OLDER_RUN_ID = '44444444-5555-4666-8777-888888888888';
export const NEWER_REPORT_RUN_ID = '55555555-6666-4777-8888-999999999999';
export const NEWER_FAILED_RUN_ID = '66666666-7777-4888-9999-aaaaaaaaaaaa';

/** A local-area report run with the given status and versions. */
export function localAreaRun(
  id: string,
  status: VersionedRun['status'],
  versions: Pick<
    VersionedRun,
    'country_package_version' | 'policyengine_version'
  > = NATIONAL_RUN_VERSIONS
): VersionedRun {
  return { id, status, ...versions };
}

/** A local-area report with its runs, newest first. */
export function localAreaReportRuns(
  reportId: string,
  runs: VersionedRun[]
): LocalAreaReportRuns<VersionedRun> {
  return { reportId, runs };
}
