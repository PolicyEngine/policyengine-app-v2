import type { V2ListedRun, V2PackageVersions } from '@/api/v2ReportRuns';

/**
 * Which versions of the model a report's runs used, and what its page
 * offers because of them.
 *
 * Every run of a detailed-save report names the country package and
 * PolicyEngine.py versions it ran on, and API v1 answers the versions it
 * runs now beside them. A run on other versions is out of date: a new
 * version of the model has been released since. The page keeps showing
 * the run it was read by (nothing is calculated unless the reader asks)
 * and offers to run the report again.
 */

/** The versions a run names; a budget-window run with no year names none. */
export interface RunVersions {
  country_package_version: string | null;
  policyengine_version: string | null;
}

type RunStatus = V2ListedRun['status'];

const namesVersions = (
  run: RunVersions
): run is { country_package_version: string; policyengine_version: string } =>
  run.country_package_version !== null && run.policyengine_version !== null;

const onVersions = (run: RunVersions, versions: V2PackageVersions) =>
  run.country_package_version === versions.country_package_version &&
  run.policyengine_version === versions.policyengine_version;

/** Whether a run used other versions than API v1 runs now. A run naming none is not. */
export function isRunOutOfDate(
  run: RunVersions | null | undefined,
  currentVersions: V2PackageVersions
): boolean {
  return !!run && namesVersions(run) && !onVersions(run, currentVersions);
}

/** A forced run: a budget window's that calculated every year again. Nobody joins one. */
const isForced = (run: V2ListedRun) => 'recalculate' in run && run.recalculate;

/**
 * The newest run on the current versions, other than the shown one, that
 * has not failed: one someone else started, which running the report
 * again joins. Forced runs are left out, since a re-run never joins them.
 */
export function newerRunOnCurrentVersions<Run extends V2ListedRun>(
  runs: readonly Run[],
  shownRunId: string | undefined,
  currentVersions: V2PackageVersions
): Run | undefined {
  return runs.find(
    (run) =>
      run.id !== shownRunId &&
      run.status !== 'failed' &&
      !isForced(run) &&
      onVersions(run, currentVersions)
  );
}

/** What a report's page offers about its shown run. */
export type RerunOffer =
  /** Nothing: the run is on the current versions, still calculating, or there is none. */
  | { kind: 'none' }
  /** The run is out of date; running the report again calculates it on the current versions. */
  | { kind: 'out_of_date'; currentVersions: V2PackageVersions }
  /** The run is out of date, and a newer run on the current versions exists to join. */
  | { kind: 'newer_result'; currentVersions: V2PackageVersions; newerRun: V2ListedRun }
  /** The run is on the current versions, and an admin may calculate it again. */
  | { kind: 'recalculate' };

export interface RerunOfferInput {
  /** The run the page shows; none for a report that has not run. */
  shownRun: (RunVersions & { id: string; status: RunStatus }) | null | undefined;
  /** The report's runs, newest first, once listed. */
  runs: readonly V2ListedRun[] | undefined;
  currentVersions: V2PackageVersions;
  /** Whether the reader is an admin user, the only users API v1 lets force a run. */
  isAdmin: boolean;
}

/**
 * What the page offers: a newer result someone else calculated on the
 * current versions, else a re-run when the shown run is out of date, else
 * a forced recalculation for an admin. Nothing while the shown run is
 * still calculating, or for a report with no run.
 */
export function rerunOffer({
  shownRun,
  runs,
  currentVersions,
  isAdmin,
}: RerunOfferInput): RerunOffer {
  if (!shownRun || shownRun.status === 'pending' || shownRun.status === 'running') {
    return { kind: 'none' };
  }
  if (isRunOutOfDate(shownRun, currentVersions)) {
    const newerRun = newerRunOnCurrentVersions(runs ?? [], shownRun.id, currentVersions);
    return newerRun
      ? { kind: 'newer_result', currentVersions, newerRun }
      : { kind: 'out_of_date', currentVersions };
  }
  return isAdmin ? { kind: 'recalculate' } : { kind: 'none' };
}

/** "PolicyEngine.py 4.18.11, policyengine-us 1.400.2"; null for a run naming no versions. */
export function runVersionsText(run: RunVersions, countryId: string): string | null {
  if (!namesVersions(run)) {
    return null;
  }
  return `PolicyEngine.py ${run.policyengine_version}, policyengine-${countryId} ${run.country_package_version}`;
}

/** A run's date, the way the country writes dates: "November 12, 2026", "12 November 2026". */
export function runDateText(timestamp: string, countryId: string): string {
  return new Date(timestamp).toLocaleDateString(countryId === 'uk' ? 'en-GB' : 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

const STATUS_LABELS: Record<RunStatus, string> = {
  pending: 'Queued',
  running: 'Calculating',
  succeeded: 'Complete',
  failed: 'Failed',
};

/** A run's status as the run history says it. */
export function runStatusLabel(status: RunStatus): string {
  return STATUS_LABELS[status];
}
