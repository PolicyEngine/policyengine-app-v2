import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import type { ValuesList } from '@/types/subIngredients/valueInterval';
import { isNameList } from '@/utils/parameterValues';

/**
 * Editing a list of names, such as the programs that make a family
 * eligible for SNAP: a reform keeps or drops each name current law lists.
 *
 * The checklist offers only names the model already reads in this
 * parameter, so it cannot produce a value the model would reject. Adding
 * a name is left out on purpose: a name the model doesn't know, or a
 * variable at an entity the formula can't sum (a household amount in a
 * person's list), fails the run, and the metadata doesn't say which names
 * a parameter accepts.
 */

/**
 * List entries the model formula filters out before summing: keeping only
 * these names leaves `add()` with an empty list and crashes the simulation
 * (`None > 0` in `meets_snap_categorical_eligibility`).
 */
const NON_SUMMED_LIST_NAMES: Record<string, readonly string[]> = {
  'gov.usda.snap.categorical_eligibility': ['ssi'],
};

/**
 * The ordered template of names (preserving duplicate occurrences from the
 * first list that introduces each name): current law's for the value's year
 * first, then today's current law's, then any others the value already holds.
 *
 * Preserving multiplicity ensures editing one entry in a list where another
 * entry legitimately appears twice (for example energy-efficiency credits
 * summed per occurrence) never silently drops the duplicate.
 */
export function nameListTemplate(value: unknown, ...currentLaw: unknown[]): string[] {
  const seen = new Set<string>();
  const template: string[] = [];
  for (const list of [...currentLaw, value]) {
    if (isNameList(list)) {
      const addedFromThisList = new Set<string>();
      for (const name of list) {
        if (!seen.has(name)) {
          template.push(name);
          addedFromThisList.add(name);
        }
      }
      for (const name of addedFromThisList) {
        seen.add(name);
      }
    }
  }
  return template;
}

/**
 * The unique names a list's checklist offers, in the order a value lists them:
 * current law's for the value's year first, then today's current law's,
 * then any others the value already holds (from a saved reform).
 */
export function nameListOptions(value: unknown, ...currentLaw: unknown[]): string[] {
  return Array.from(new Set(nameListTemplate(value, ...currentLaw)));
}

/**
 * The value a checklist sets: the checked names in the template's order (and
 * multiplicity), so checking current law's names again gives current law's
 * list exactly.
 */
export function checkedNameList(
  template: readonly string[],
  checked: ReadonlySet<string>
): string[] {
  return template.filter((name) => checked.has(name));
}

/**
 * Whether a reform may empty the list: only when current law itself sets
 * an empty list on some date. Elsewhere the model may read an empty list
 * as nothing at all: policyengine-core's `add` over no variables returns
 * no array, and a formula comparing it fails.
 */
export function canEmptyNameList(values: ValuesList | undefined | null): boolean {
  return Object.values(values ?? {}).some((value) => isNameList(value) && value.length === 0);
}

/**
 * Names currently locked against unticking so the checklist cannot produce a
 * list that crashes the model (empty list, or SNAP with only `ssi` left).
 */
export function lockedNameListItems(
  checked: ReadonlySet<string>,
  param?: Pick<ParameterMetadata, 'parameter' | 'values'>
): ReadonlySet<string> {
  if (canEmptyNameList(param?.values)) {
    return new Set();
  }
  const nonSummed = new Set(param?.parameter ? (NON_SUMMED_LIST_NAMES[param.parameter] ?? []) : []);
  if (nonSummed.size > 0) {
    const summedChecked = [...checked].filter((name) => !nonSummed.has(name));
    if (summedChecked.length <= 1) {
      return new Set(summedChecked);
    }
    return new Set();
  }
  return checked.size <= 1 ? new Set(checked) : new Set();
}
