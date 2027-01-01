import type { V2ListedRun, V2PackageVersions } from '@/api/v2ReportRuns';
import { recordedBundle, releaseText } from '@/utils/executionBundle';

/**
 * Which versions of the model a report's runs used, and what its page
 * offers because of them.
 *
 * Every run of an API v2 report names the country package and
 * PolicyEngine.py versions it ran on, and API v2 answers the versions it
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

/** Whether a run used other versions than API v2 runs now. A run naming none is not. */
export function isRunOutOfDate(
  run: RunVersions | null | undefined,
  currentVersions: V2PackageVersions
): boolean {
  return !!run && namesVersions(run) && !onVersions(run, currentVersions);
}

/** What a report's page offers about its shown run. */
export type RerunOffer =
  /** Nothing: the run is on the current versions, still calculating, or there is none. */
  | { kind: 'none' }
  /**
   * The run is out of date. Running the report again calculates it on the
   * current versions, or joins a run someone else already has on them.
   */
  | { kind: 'out_of_date'; currentVersions: V2PackageVersions }
  /** The run is on the current versions, and an admin may calculate it again. */
  | { kind: 'recalculate' };

export interface RerunOfferInput {
  /** The run the page shows; none for a report that has not run. */
  shownRun: (RunVersions & { id: string; status: RunStatus }) | null | undefined;
  currentVersions: V2PackageVersions;
  /** Whether the reader is an admin user, the only users API v2 lets force a run. */
  isAdmin: boolean;
}

/**
 * What the page offers: a re-run when the shown run is out of date, else
 * a forced recalculation for an admin. Nothing while the shown run is
 * still calculating, or for a report with no run. A newer run someone
 * else calculated is not offered on its own: the re-run joins it, so its
 * results show at once (Anthony's decision of 2026-12-02).
 */
export function rerunOffer({ shownRun, currentVersions, isAdmin }: RerunOfferInput): RerunOffer {
  if (!shownRun || shownRun.status === 'pending' || shownRun.status === 'running') {
    return { kind: 'none' };
  }
  if (isRunOutOfDate(shownRun, currentVersions)) {
    return { kind: 'out_of_date', currentVersions };
  }
  return isAdmin ? { kind: 'recalculate' } : { kind: 'none' };
}

/** "PolicyEngine.py 4.18.11, policyengine-us 1.400.2"; null for a run naming no versions. */
export function runVersionsText(run: RunVersions, countryId: string): string | null {
  if (!namesVersions(run)) {
    return null;
  }
  const packages = `PolicyEngine.py ${run.policyengine_version}, policyengine-${countryId} ${run.country_package_version}`;
  return [packages, releaseText(recordedBundle(run))].filter(Boolean).join(', ');
}

/** The locale a country writes dates in. */
const dateLocale = (countryId: string) => (countryId === 'uk' ? 'en-GB' : 'en-US');

/** A run's date, the way the country writes dates: "November 12, 2026", "12 November 2026". */
export function runDateText(timestamp: string, countryId: string): string {
  return new Date(timestamp).toLocaleDateString(dateLocale(countryId), {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * A date as the country writes it, with the month shortened: "Dec. 16,
 * 2026" in the US, "16 Dec. 2026" in the UK. A shortened month ends in a
 * full stop; a month whose short form is its whole name (May) has none.
 */
export function shortDateText(timestamp: string, countryId: string): string {
  const date = new Date(timestamp);
  const locale = dateLocale(countryId);
  const fullMonth = date.toLocaleDateString(locale, { month: 'long' });
  return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' })
    .formatToParts(date)
    .map((part) => {
      if (part.type !== 'month') {
        return part.value;
      }
      const month = part.value.replace(/\.$/, '');
      return month === fullMonth ? month : `${month}.`;
    })
    .join('');
}

/**
 * The model's version as a report page names it: the .py version
 * ("policyengine.py v. 6.25.3"). The country package's version is left
 * out; the Run history tab names it.
 */
export function modelVersionText(policyengineVersion: string): string {
  return `policyengine.py v. ${policyengineVersion}`;
}

/** What a comparison names a run by: when it was calculated and its .py version. */
export type KeyedRun = Pick<RunDetails, 'created_at' | 'completed_at' | 'policyengine_version'>;

/**
 * A run as a comparison names it: the day it was calculated and its .py
 * version ("December 16, 2026 · policyengine.py v. 6.25.2"). With
 * `withTime`, the time of day follows the date, for two runs of one day on
 * one version.
 */
export function runKeyText(
  run: KeyedRun,
  countryId: string,
  { withTime = false, withSeconds = false }: { withTime?: boolean; withSeconds?: boolean } = {}
): string {
  const timestamp = run.completed_at ?? run.created_at;
  const date = runDateText(timestamp, countryId);
  const when =
    withTime || withSeconds
      ? `${date}, ${new Date(timestamp).toLocaleTimeString(dateLocale(countryId), {
          hour: 'numeric',
          minute: '2-digit',
          ...(withSeconds && { second: '2-digit' }),
        })}`
      : date;
  const version = run.policyengine_version
    ? modelVersionText(run.policyengine_version)
    : 'Versions not recorded';
  return `${when} · ${version}`;
}

/**
 * Each run's key, each one different: with the time of day where two runs'
 * keys would read the same, to the second where their minute is the same,
 * and numbered in order where even their second is.
 */
export function runKeyTexts(runs: readonly KeyedRun[], countryId: string): string[] {
  const sharedBy = (keys: readonly string[], index: number) =>
    keys.filter((key) => key === keys[index]).length;
  const sharpened = (keys: readonly string[], sharper: (run: KeyedRun) => string) =>
    keys.map((key, index) => (sharedBy(keys, index) > 1 ? sharper(runs[index]) : key));
  const byDay = runs.map((run) => runKeyText(run, countryId));
  const byMinute = sharpened(byDay, (run) => runKeyText(run, countryId, { withTime: true }));
  const bySecond = sharpened(byMinute, (run) => runKeyText(run, countryId, { withSeconds: true }));
  return bySecond.map((key, index) =>
    sharedBy(bySecond, index) > 1
      ? `${key} (${bySecond.slice(0, index).filter((earlier) => earlier === key).length + 1})`
      : key
  );
}

/** The run a report page shows, as its details read it. */
export interface RunDetails extends RunVersions {
  status: RunStatus;
  created_at: string;
  completed_at: string | null;
}

/**
 * What a report page says of the run it shows, after the report's place
 * and year: the .py version it ran on, then the day it was calculated
 * ("policyengine.py v. 6.25.2", "Calculated Dec. 16, 2026"). A run that has
 * not succeeded has no such day, a run that names no .py version has only
 * the day, and one whose date can't be read only the version. The country
 * package's version is left out; the Run history tab names it.
 */
export function runDetailsParts(run: RunDetails, countryId: string): string[] {
  const parts: string[] = [];
  if (run.policyengine_version) {
    parts.push(modelVersionText(run.policyengine_version));
  }
  const calculatedAt = run.completed_at ?? run.created_at;
  if (run.status === 'succeeded' && !Number.isNaN(new Date(calculatedAt).getTime())) {
    parts.push(`Calculated ${shortDateText(calculatedAt, countryId)}`);
  }
  return parts;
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
