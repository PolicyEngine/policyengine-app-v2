/**
 * A report's changes, read from its reform policy.
 *
 * No report keeps a copy of its reform's changes: the run's details and
 * saved records hold its title, source and links, and the changes are
 * the reform policy's, which the report names. The report page, its
 * Adjust panel and validation rebuild them from that policy here, read in
 * the report's year, so every browser and every shared link shows the
 * changes the report ran.
 */
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { currentLawForYear, provisionValueInYear } from '@/libs/draftReform';
import {
  dynamicParameterName,
  type ModelAssumptionCatalog,
} from '@/libs/flagship/modelAssumptionCatalog';
import type { ProvisionGrowthSettings } from '@/libs/flagship/reportGrowthSettings';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { indexingOfProvision } from '@/libs/flagship/storedPolicyValues';
import { canGrow, valuesByYear } from '@/libs/flagship/uprating';
import type { Policy } from '@/types/ingredients/Policy';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import { effectiveIntervals, type ValueInterval } from '@/types/subIngredients/valueInterval';
import { formatLabelParts, getHierarchicalLabels } from '@/utils/parameterLabels';
import { getCurrentValue } from '@/utils/parameterValues';

/**
 * Current law for a parameter in `year` — null where it leaves the amount
 * to a formula that year — or today's value before its first date.
 */
export function currentLawIn(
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
 * The settings Build opens a policy's change with in its Indexed mode, which
 * holds one amount set from a year on. A change that is indexed for a while
 * only, or beside other values, or that has grown before it starts, opens as
 * the dated values it gives.
 */
export function indexedModeSettings(
  values: ValueInterval[],
  metadata: ParameterMetadata | undefined
): ProvisionGrowthSettings | null {
  const [change] = values;
  if (
    values.length !== 1 ||
    !change.startDate.endsWith('-01-01') ||
    change.endDate !== FOREVER ||
    !canGrow(metadata)
  ) {
    return null;
  }
  const settings = indexingOfProvision(change);
  return settings && settings.growthStart > Number(change.startDate.slice(0, 4)) ? settings : null;
}

/** The dated values a policy stores, for a report's change, where one of them is indexed. */
export function storedIndexedValues(
  values: ValueInterval[]
): Pick<RunReportProvision, 'storedIntervals'> {
  return values.some((value) => value.indexing) ? { storedIntervals: values } : {};
}

/**
 * Rebuilds report provisions from a policy's parameter changes. Each
 * keeps every dated value the policy sets, an indexed one as its value in
 * each year, so a recompute or an edit runs the same reform; its value and
 * current law are those of the report's year.
 */
export function provisionsFromPolicy(
  policy: Pick<Policy, 'parameters'> | null | undefined,
  parameters: Record<string, any> | null | undefined,
  year: string = CURRENT_YEAR,
  countryId: string = 'us'
): RunReportProvision[] {
  return (policy?.parameters ?? []).map((parameter) => {
    const metadata = parameters?.[parameter.name];
    const baselineValue = currentLawIn(metadata?.values, year, countryId);
    const intervals =
      parameter.values.length > 0
        ? valuesByYear(parameter.name, parameter.values, parameters ?? {}, countryId)
        : undefined;
    const inYear = intervals
      ? provisionValueInYear(
          { value: undefined, intervals: effectiveIntervals(intervals) },
          Number(year),
          countryId
        )
      : null;
    return {
      path: parameter.name,
      breadcrumb: metadata
        ? formatLabelParts(getHierarchicalLabels(parameter.name, parameters!))
        : parameter.name,
      unit: metadata?.unit ?? null,
      baselineValue,
      // A year the policy does not reach keeps current law.
      value: inYear ?? baselineValue,
      ...(intervals && { intervals }),
      ...storedIndexedValues(parameter.values),
      ...indexedModeSettings(parameter.values, metadata),
    };
  });
}

/**
 * A policy's dynamic parameters as a run's dynamics: described as its
 * changes are (`provisionsFromPolicy`), in the year the run simulates,
 * against the dynamics category's current law, each named as the
 * model assumptions panel names it.
 */
export function dynamicsFromPolicy(
  dynamicParameters: Parameter[],
  catalog: ModelAssumptionCatalog,
  year: string,
  countryId: string
): RunReportProvision[] {
  return provisionsFromPolicy(
    { parameters: dynamicParameters },
    catalog.parameters,
    year,
    countryId
  ).map((dynamic) => ({ ...dynamic, breadcrumb: dynamicParameterName(catalog, dynamic.path) }));
}
