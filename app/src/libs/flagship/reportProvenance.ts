/**
 * Where a report's provisions come from when the local stash is missing.
 *
 * `runFlagshipReport` stashes the provisions under the report id (in
 * localStorage signed out, in memory for a signed-in session), which
 * serves the browser that ran the report and nobody else: a shared link,
 * another device, or a cleared profile opens the report with no
 * provenance, and validation has nothing to match. The
 * reform policy on the PolicyEngine API carries the same parameter
 * changes, so they are rebuilt from it here, read in the report's year
 * as the run that stashed them described them.
 */
import { CURRENT_YEAR } from '@/constants';
import { currentLawForYear, provisionOverrideInYear } from '@/libs/draftReform';
import type { FlagshipReportMeta, RunReportProvision } from '@/libs/flagship/runReport';
import type { Policy } from '@/types/ingredients/Policy';
import { formatLabelParts, getHierarchicalLabels } from '@/utils/parameterLabels';
import { getCurrentValue } from '@/utils/parameterValues';
import { restorePolicyInfinities } from '@/utils/policyValueJson';

/** Recover known unbounded values in provenance saved before infinities persisted. */
export function restoreReportInfinities(
  meta: FlagshipReportMeta,
  policy: Policy | undefined,
  year: string = CURRENT_YEAR,
  countryId: string = 'us'
): FlagshipReportMeta {
  if (!policy?.parameters?.length) {
    return meta;
  }
  const byPath = new Map(policy.parameters.map(({ name, values }) => [name, values]));
  const provisions = meta.provisions.map((provision) => {
    const actual = byPath.get(provision.path);
    if (!actual?.length) {
      return provision;
    }
    const value = restorePolicyInfinities(
      provision.value,
      provisionOverrideInYear({ value: undefined, intervals: actual }, Number(year), countryId)
    );
    const intervals = provision.intervals?.map((interval) => {
      const match = actual.find(
        ({ startDate, endDate }) => interval.startDate === startDate && interval.endDate === endDate
      );
      const value = restorePolicyInfinities(interval.value, match?.value);
      return value === interval.value ? interval : { ...interval, value };
    });
    return value !== provision.value ||
      intervals?.some((interval, i) => interval !== provision.intervals?.[i])
      ? { ...provision, value, ...(intervals && { intervals }) }
      : provision;
  });
  return provisions.some((provision, i) => provision !== meta.provisions[i])
    ? { ...meta, provisions }
    : meta;
}

/**
 * Current law for a parameter in `year` — null where it leaves the amount
 * to a formula that year — or today's value before its first date.
 */
function currentLawIn(
  values: Record<string, any> | undefined,
  year: string,
  countryId: string
): unknown {
  if (!values) {
    return undefined;
  }
  const law = currentLawForYear(values, Number(year), countryId);
  return law === undefined ? getCurrentValue(values) : law;
}

/**
 * Rebuilds report provisions from a policy's parameter changes. Each
 * keeps every dated value the policy sets, so a recompute or an edit
 * runs the same reform; its value and current law are those of the
 * report's year.
 */
export function provisionsFromPolicy(
  policy: Policy | null | undefined,
  parameters: Record<string, any> | null | undefined,
  year: string = CURRENT_YEAR,
  countryId: string = 'us'
): RunReportProvision[] {
  return (policy?.parameters ?? [])
    .filter(({ values }) => values.length > 0)
    .map((parameter) => {
      const metadata = parameters?.[parameter.name];
      const baselineValue = currentLawIn(metadata?.values, year, countryId);
      const intervals = parameter.values;
      const inYear = provisionOverrideInYear(
        { value: undefined, intervals },
        Number(year),
        countryId
      );
      return {
        path: parameter.name,
        breadcrumb: metadata
          ? formatLabelParts(getHierarchicalLabels(parameter.name, parameters!))
          : parameter.name,
        unit: metadata?.unit ?? null,
        baselineValue,
        // A year the policy does not reach keeps current law.
        value: inYear === undefined ? baselineValue : inYear,
        intervals,
      };
    });
}

/**
 * Provenance for a report opened without its local stash: the reform
 * policy's changes as provisions in the report's year, the report's own
 * label as title.
 */
export function provenanceFromPolicy(
  policy: Policy | null | undefined,
  parameters: Record<string, any> | null | undefined,
  label: string | null | undefined,
  year: string = CURRENT_YEAR,
  countryId: string = 'us'
): FlagshipReportMeta | null {
  if (!policy) {
    return null;
  }
  return {
    title: label || policy.label || '',
    sourceNote: '',
    provisions: provisionsFromPolicy(policy, parameters, year, countryId),
    createdAt: '',
  };
}
