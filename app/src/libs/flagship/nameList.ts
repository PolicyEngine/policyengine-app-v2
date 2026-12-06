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
 * The names a list's checklist offers, in the order a value lists them:
 * current law's for the value's year first, then today's current law's,
 * then any others the value already holds (from a saved reform).
 */
export function nameListOptions(value: unknown, ...currentLaw: unknown[]): string[] {
  const options: string[] = [];
  for (const list of [...currentLaw, value]) {
    if (isNameList(list)) {
      for (const name of list) {
        if (!options.includes(name)) {
          options.push(name);
        }
      }
    }
  }
  return options;
}

/**
 * The value a checklist sets: the checked names in the options' order, so
 * checking current law's names again gives current law's list exactly.
 */
export function checkedNameList(
  options: readonly string[],
  checked: ReadonlySet<string>
): string[] {
  return options.filter((name) => checked.has(name));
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
