import { intervalsDifferFromCurrentLaw } from '@/libs/draftReform';
import { indexingOfProvision } from '@/libs/flagship/storedPolicyValues';
import type { Reform } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

type ReformParameters = Reform['parameters'];

const sortedParameters = (parameters: ReformParameters) =>
  [...parameters]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((parameter) => ({
      name: parameter.name,
      values: parameter.values.map((interval) => ({
        startDate: interval.startDate,
        endDate: interval.endDate,
        value: interval.value,
        // In one form, whatever order it was written in and whichever defaults it states.
        indexing: indexingOfProvision(interval),
      })),
    }));

/**
 * Two reforms set the same parameters to the same values over the same
 * dates — in any order. A run reuses such a saved reform rather than
 * saving a copy of it.
 */
export function sameReformParameters(a: ReformParameters, b: ReformParameters): boolean {
  return JSON.stringify(sortedParameters(a)) === JSON.stringify(sortedParameters(b));
}

/** The saved reform among `reforms` that sets exactly these parameters, if any. */
export function findMatchingReform(
  reforms: Reform[],
  parameters: ReformParameters
): Reform | undefined {
  return reforms.find((reform) => sameReformParameters(reform.parameters, parameters));
}

/**
 * Whether a report and a saved reform (or two of either) change the same
 * parameters in the same way. What equals current law doesn't count, which
 * Build leaves out of a save; nor does a dynamic parameter, which one from
 * before dynamics had their own records can hold, or a parameter that the
 * model no longer has, which no report can run.
 */
export function sameReformChanges(
  first: ReformParameters,
  second: ReformParameters,
  {
    currentLaw,
    isDynamic,
    missingFromModel = [],
  }: {
    currentLaw: ParameterMetadataCollection | null | undefined;
    isDynamic: (path: string) => boolean;
    missingFromModel?: readonly string[];
  }
): boolean {
  const changes = (parameters: ReformParameters) =>
    parameters.filter(
      ({ name, values }) =>
        !isDynamic(name) &&
        !missingFromModel.includes(name) &&
        intervalsDifferFromCurrentLaw(values, currentLaw?.[name]?.values)
    );
  return sameReformParameters(changes(first), changes(second));
}
