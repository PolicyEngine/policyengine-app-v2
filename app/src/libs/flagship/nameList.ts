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
 * The value a checklist sets: the checked names in the template's order,
 * preserving each kept name's multiplicity from `value` when present (so a
 * saved reform's duplicate entries are never overwritten by current law) and
 * otherwise from `template` (so re-ticking current law's names reproduces
 * current law's list exactly).
 */
export function checkedNameList(
  template: readonly string[],
  checked: ReadonlySet<string>,
  value?: unknown
): string[] {
  const valueCounts = new Map<string, number>();
  if (isNameList(value)) {
    for (const name of value) {
      valueCounts.set(name, (valueCounts.get(name) ?? 0) + 1);
    }
  }
  const templateCounts = new Map<string, number>();
  for (const name of template) {
    templateCounts.set(name, (templateCounts.get(name) ?? 0) + 1);
  }
  const emitted = new Map<string, number>();
  const seenTemplateSlots = new Map<string, number>();
  const result: string[] = [];
  for (const name of template) {
    const slot = (seenTemplateSlots.get(name) ?? 0) + 1;
    seenTemplateSlots.set(name, slot);
    if (!checked.has(name)) {
      continue;
    }
    const desired = valueCounts.get(name) ?? templateCounts.get(name) ?? 1;
    const soFar = emitted.get(name) ?? 0;
    if (soFar < desired) {
      result.push(name);
      emitted.set(name, soFar + 1);
    }
    const totalSlots = templateCounts.get(name) ?? 1;
    if (slot === totalSlots) {
      let count = emitted.get(name) ?? 0;
      while (count < desired) {
        result.push(name);
        count += 1;
      }
      emitted.set(name, count);
    }
  }
  return result;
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
  const nonSummed = new Set(param?.parameter ? (NON_SUMMED_LIST_NAMES[param.parameter] ?? []) : []);
  if (nonSummed.size > 0 && !canEmptyNameList(param?.values)) {
    const summedChecked = [...checked].filter((name) => !nonSummed.has(name));
    return summedChecked.length <= 1 ? new Set(summedChecked) : new Set();
  }
  if (canEmptyNameList(param?.values)) {
    return new Set();
  }
  return checked.size <= 1 ? new Set(checked) : new Set();
}

/** Whether a parameter has entries filtered out before summing (e.g. SNAP's `ssi`). */
export function hasNonSummedListNames(parameter?: string): boolean {
  return Boolean(parameter && (NON_SUMMED_LIST_NAMES[parameter]?.length ?? 0) > 0);
}

/**
 * Every name the given values list, in first-seen order, each as many times
 * as the list holding it most often holds it: what a saved or reported list
 * held, so its checklist keeps offering a name the user unticks, and ticking
 * it again restores every entry (a name summed once per entry keeps its
 * count). See DraftProvision.listNames.
 */
export function namesInLists(...values: unknown[]): string[] {
  const names: string[] = [];
  const counts = new Map<string, number>();
  for (const value of values) {
    if (!isNameList(value)) {
      continue;
    }
    const countsHere = new Map<string, number>();
    for (const name of value) {
      const count = (countsHere.get(name) ?? 0) + 1;
      countsHere.set(name, count);
      if (count > (counts.get(name) ?? 0)) {
        names.push(name);
        counts.set(name, count);
      }
    }
  }
  return names;
}

/**
 * Every name a provision's list has held: the names it kept from where it
 * came from (`listNames`), its value's and its dated values'.
 */
export function provisionListNames(provision: {
  listNames?: readonly string[];
  value?: unknown;
  intervals?: readonly { value: unknown }[];
}): string[] {
  return namesInLists(
    provision.listNames,
    provision.value,
    ...(provision.intervals ?? []).map((interval) => interval.value)
  );
}
