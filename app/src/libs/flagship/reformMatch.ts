import { intervalsDifferFromCurrentLaw } from '@/libs/draftReform';
import { indexingOfProvision } from '@/libs/flagship/storedPolicyValues';
import { valuesByYear } from '@/libs/flagship/uprating';
import type { Reform } from '@/types/ingredients/Reform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

type ReformParameters = Reform['parameters'];

/**
 * What an indexed value is written out by year with: the parameters loaded,
 * the indexes among them, and the country whose dates they follow.
 */
export interface IndexedValuesSource {
  currentLaw: ParameterMetadataCollection | null | undefined;
  countryId: string;
}

const NO_SOURCE: IndexedValuesSource = { currentLaw: null, countryId: 'us' };

const sortedParameters = (
  parameters: ReformParameters,
  { currentLaw, countryId }: IndexedValuesSource
) =>
  [...parameters]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((parameter) => ({
      name: parameter.name,
      // By year, as a report of a policy holds an indexed value.
      values: valuesByYear(parameter.name, parameter.values, currentLaw ?? {}, countryId).map(
        (interval) => ({
          startDate: interval.startDate,
          endDate: interval.endDate,
          value: interval.value,
          // Where the index isn't loaded, in one form: whatever order it was
          // written in and whichever defaults it states.
          indexing: indexingOfProvision(interval),
        })
      ),
    }));

/**
 * Two reforms set the same parameters to the same values over the same
 * dates — in any order. A run reuses such a saved reform rather than
 * saving a copy of it. An indexed value and its values by year are the same
 * where `source` holds its index; dynamics, which are never indexed, need none.
 */
export function sameReformParameters(
  a: ReformParameters,
  b: ReformParameters,
  source: IndexedValuesSource = NO_SOURCE
): boolean {
  return (
    JSON.stringify(sortedParameters(a, source)) === JSON.stringify(sortedParameters(b, source))
  );
}

/**
 * The saved reform among `reforms` that sets exactly these parameters, if
 * any. An archived one is never the match: new work isn't filed under a
 * reform its owner put away.
 */
export function findMatchingReform(
  reforms: Reform[],
  parameters: ReformParameters,
  source: IndexedValuesSource
): Reform | undefined {
  return reforms.find(
    (reform) => !reform.archived && sameReformParameters(reform.parameters, parameters, source)
  );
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
    countryId,
    isDynamic,
    missingFromModel = [],
  }: IndexedValuesSource & {
    isDynamic: (path: string) => boolean;
    missingFromModel?: readonly string[];
  }
): boolean {
  const changes = (parameters: ReformParameters) =>
    parameters.filter(
      ({ name, values }) =>
        !isDynamic(name) &&
        !missingFromModel.includes(name) &&
        intervalsDifferFromCurrentLaw(
          valuesByYear(name, values, currentLaw ?? {}, countryId),
          currentLaw?.[name]?.values
        )
    );
  return sameReformParameters(changes(first), changes(second), { currentLaw, countryId });
}
