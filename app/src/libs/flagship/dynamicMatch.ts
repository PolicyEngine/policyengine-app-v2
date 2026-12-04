import { FOREVER } from '@/constants';
import { intervalsDifferFromCurrentLaw, type DraftProvision } from '@/libs/draftReform';
import { sameReformParameters } from '@/libs/flagship/reformMatch';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import type { Parameter } from '@/types/subIngredients/parameter';

/** A dynamic parameter's current-law values by start date, as metadata holds them. */
export type CurrentLawLookup = (path: string) => Record<string, unknown> | undefined;

/**
 * Whether a dynamic parameter's values change what a simulation sees:
 * some value differs from current law on some day it covers. A value
 * equal to current law changes nothing, so a dynamic leaves it out, as a
 * reform leaves out such a provision.
 */
export function parameterAdjusts(
  parameter: Parameter,
  currentLaw: Record<string, unknown> | undefined
): boolean {
  return intervalsDifferFromCurrentLaw(parameter.values, currentLaw);
}

/** Only the parameters whose values differ from current law. */
export function adjustingParameters(
  parameters: Parameter[],
  currentLaw: CurrentLawLookup | undefined
): Parameter[] {
  return parameters.filter((parameter) =>
    parameterAdjusts(parameter, currentLaw?.(parameter.name))
  );
}

/**
 * The saved dynamic among `savedDynamics` whose values differ from
 * current law exactly where `parameters` do, if any. A run reuses it
 * rather than saving a copy. Values equal to current law are ignored on
 * both sides, and a saved dynamic whose values could not be read never
 * matches.
 */
export function findMatchingSavedDynamic(
  savedDynamics: SavedDynamic[],
  parameters: Parameter[],
  currentLaw?: CurrentLawLookup
): SavedDynamic | undefined {
  const wanted = adjustingParameters(parameters, currentLaw);
  if (wanted.length === 0) {
    return undefined;
  }
  return savedDynamics.find(
    (saved) =>
      !saved.parametersUnavailable &&
      sameReformParameters(adjustingParameters(saved.parameters, currentLaw), wanted)
  );
}

/**
 * The values a dynamic holds for dynamic parameters set in a draft or a
 * report, keeping only those that differ from current law. Each keeps its
 * own dates (a saved dynamic's, a report's, or those an edit in Build's
 * panel or the Adjust panel writes); a value with none holds from
 * 1 January of the run's first year, as Build's edit to a reform's value
 * does, so a run in an earlier year reads it.
 */
export function dynamicValues(
  dynamics: Array<Pick<DraftProvision, 'path' | 'value' | 'intervals'>>,
  currentLaw: CurrentLawLookup | undefined,
  fromYear: number | string
): Parameter[] {
  return adjustingParameters(
    dynamics.map((dynamic) => ({
      name: dynamic.path,
      values:
        dynamic.intervals && dynamic.intervals.length > 0
          ? dynamic.intervals
          : [{ startDate: `${fromYear}-01-01`, endDate: FOREVER, value: dynamic.value }],
    })),
    currentLaw
  );
}

/**
 * Whether a saved dynamic holds exactly these values (as `dynamicValues`
 * gives them): a run then names its dynamic, and Save has no changes to
 * save to it. One whose values could not be read never does.
 */
export function holdsDynamicValues(
  savedDynamic: SavedDynamic,
  values: Parameter[],
  currentLaw: CurrentLawLookup | undefined
): boolean {
  return findMatchingSavedDynamic([savedDynamic], values, currentLaw) !== undefined;
}
