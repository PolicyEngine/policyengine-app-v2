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
import { CURRENT_YEAR } from '@/constants';
import { currentLawForYear, provisionValueInYear } from '@/libs/draftReform';
import {
  dynamicParameterName,
  type ModelAssumptionCatalog,
} from '@/libs/flagship/modelAssumptionCatalog';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import type { Policy } from '@/types/ingredients/Policy';
import type { Parameter } from '@/types/subIngredients/parameter';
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
 * Rebuilds report provisions from a policy's parameter changes. Each
 * keeps every dated value the policy sets, so a recompute or an edit
 * runs the same reform; its value and current law are those of the
 * report's year.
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
    const intervals = parameter.values.length > 0 ? parameter.values : undefined;
    const inYear = intervals
      ? provisionValueInYear({ value: undefined, intervals }, Number(year), countryId)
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
    };
  });
}

/**
 * A policy's dynamic parameters as a run's dynamics: described as its
 * changes are (`provisionsFromPolicy`), in the year the run simulates,
 * against the dynamics category's current law, each named as the
 * model-assumptions control names it.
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
