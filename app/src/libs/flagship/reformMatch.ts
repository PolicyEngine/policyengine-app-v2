import { intervalsDifferFromCurrentLaw } from '@/libs/draftReform';
import type { Reform } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

type ReformParameters = Reform['parameters'];

const sortedParameters = (parameters: ReformParameters) =>
  [...parameters]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((parameter) => ({
      name: parameter.name,
      values: parameter.values.map(({ startDate, endDate, value }) => ({
        startDate,
        endDate,
        value,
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
 * parameters in the same way. Neither what equals current law counts, which
 * Build leaves out of a save, nor a dynamic parameter, which one from
 * before dynamics had their own records can hold.
 */
export function sameReformChanges(
  first: ReformParameters,
  second: ReformParameters,
  {
    currentLaw,
    isDynamic,
  }: {
    currentLaw: ParameterMetadataCollection | null | undefined;
    isDynamic: (path: string) => boolean;
  }
): boolean {
  const changes = (parameters: ReformParameters) =>
    parameters.filter(
      ({ name, values }) =>
        !isDynamic(name) && intervalsDifferFromCurrentLaw(values, currentLaw?.[name]?.values)
    );
  return sameReformParameters(changes(first), changes(second));
}
