import { FOREVER } from '@/constants';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import {
  ValueIntervalCollection,
  type ValueInterval,
  type ValuesList,
} from '@/types/subIngredients/valueInterval';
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
 * The lists merged into one that keeps each list's order: where two lists
 * hold the same names, those line up (their longest common run), and each
 * list's other names sit where that list puts them. A name's entries, and
 * so how many times it comes, are the first list's that holds it.
 *
 * A checklist's value is this merge of, in turn, the value as it stands,
 * the list its row came in with, current law for the value's year, current
 * law today and any other names its list has held, cut to the ticked names
 * (`checkedNameList`). So unticking a name and ticking it again gives back
 * the list it came in with, in its order and count.
 */
export function mergeNameLists(...lists: unknown[]): string[] {
  let merged: string[] = [];
  for (const list of lists) {
    if (isNameList(list)) {
      merged = mergeTwoNameLists(merged, list);
    }
  }
  return merged;
}

function mergeTwoNameLists(first: readonly string[], second: readonly string[]): string[] {
  const held = new Set(first);
  // The longest run of names both lists hold in the same order, from each position on.
  const common = Array.from({ length: first.length + 1 }, () =>
    new Array<number>(second.length + 1).fill(0)
  );
  for (let i = first.length - 1; i >= 0; i -= 1) {
    for (let j = second.length - 1; j >= 0; j -= 1) {
      common[i][j] =
        first[i] === second[j]
          ? common[i + 1][j + 1] + 1
          : Math.max(common[i + 1][j], common[i][j + 1]);
    }
  }
  const merged: string[] = [];
  let i = 0;
  let j = 0;
  while (i < first.length || j < second.length) {
    if (i < first.length && j < second.length && first[i] === second[j]) {
      merged.push(first[i]);
      i += 1;
      j += 1;
    } else if (j >= second.length || (i < first.length && common[i + 1][j] >= common[i][j + 1])) {
      merged.push(first[i]);
      i += 1;
    } else {
      // A name the first list holds keeps the first list's entries.
      if (!held.has(second[j])) {
        merged.push(second[j]);
      }
      j += 1;
    }
  }
  return merged;
}

/**
 * The unique names a list's checklist offers: current law's for the value's
 * year first, then today's current law's, then the others in the order the
 * value and the list it came in with hold them.
 */
export function nameListOptions(value: unknown, ...currentLaw: unknown[]): string[] {
  const names = new Set<string>();
  for (const list of [...currentLaw, value]) {
    if (isNameList(list)) {
      for (const name of list) {
        names.add(name);
      }
    }
  }
  return Array.from(names);
}

/**
 * The value a checklist sets: its merged list (see `mergeNameLists`) cut to
 * the ticked names. Where that holds exactly the entries of one of `exact`
 * (the list the row came in with, then current law's), it is that list, in
 * that list's order: a list in another order reads as a change, and one
 * that reads as current law's ends the override, so later law applies.
 */
export function checkedNameList(
  merged: readonly string[],
  checked: ReadonlySet<string>,
  ...exact: unknown[]
): string[] {
  const value = merged.filter((name) => checked.has(name));
  const match = exact.find(
    (list): list is string[] => isNameList(list) && sameEntries(list, value)
  );
  return match ? [...match] : value;
}

/** Whether two lists hold the same names, each as many times, in any order. */
function sameEntries(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) {
    return false;
  }
  const counts = new Map<string, number>();
  for (const name of a) {
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  for (const name of b) {
    const count = counts.get(name) ?? 0;
    if (count === 0) {
      return false;
    }
    counts.set(name, count - 1);
  }
  return true;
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
 * count). See DraftProvision.listOrigin.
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
 * A provision's dated lists, as it came into the draft or report: what its
 * checklists rebuild from (see DraftProvision.listOrigin). One value holds
 * for every date. Undefined when it holds no list of names.
 */
export function nameListOrigin(provision: {
  value?: unknown;
  intervals?: readonly ValueInterval[];
}): ValueInterval[] | undefined {
  const origin =
    provision.intervals && provision.intervals.length > 0
      ? provision.intervals.map((interval) => ({ ...interval }))
      : [
          {
            startDate: '0001-01-01',
            endDate: FOREVER,
            value: provision.value as ValueInterval['value'],
          },
        ];
  return origin.some((interval) => isNameList(interval.value)) ? origin : undefined;
}

/** The list an origin held on a date, if it held one then. */
export function nameListOriginAt(
  origin: readonly ValueInterval[] | undefined,
  date: string
): string[] | undefined {
  if (!origin || origin.length === 0) {
    return undefined;
  }
  const value = new ValueIntervalCollection([...origin]).getValueAtDate(date);
  return isNameList(value) ? value : undefined;
}

/** Every name an origin's lists held, each as often as the list holding it most. */
export function nameListOriginNames(origin: readonly ValueInterval[] | undefined): string[] {
  return namesInLists(...(origin ?? []).map((interval) => interval.value));
}

// Stubs for the failing tests: replaced by the change in the next commit.

export interface NameListLock {
  needed?: readonly string[];
  failAlone?: readonly string[];
}

export const NAME_LIST_LOCKS: Readonly<Record<string, NameListLock>> = {};

export interface NameListChange {
  removed: ReadonlySet<string>;
  added: readonly string[];
}

export function nameListChange(_baseline: unknown, _ticked: unknown): NameListChange {
  return { removed: new Set(), added: [] };
}

export function applyNameListChange(list: readonly string[], _change: NameListChange): string[] {
  return [...list];
}

export interface NameListWindow {
  from: string;
  to: string;
}

export function listsFromYear(_args: {
  intervals: readonly ValueInterval[];
  values: ValuesList | undefined | null;
  baseline: unknown;
  ticked: unknown;
  from: string;
  to: string;
}): ValueInterval[] {
  return [];
}

export function nameListChangeBreaksLock(
  _param: unknown,
  _change: NameListChange,
  _window: NameListWindow
): boolean {
  return false;
}

export interface NameListChangePeriod {
  startDate: string;
  endDate: string;
  baseline: string[];
  value: string[];
}

export function nameListChangePeriods(
  _intervals: readonly ValueInterval[],
  _values: ValuesList | undefined | null,
  _fallback?: unknown
): NameListChangePeriod[] {
  return [];
}

export function nameListChangeStartYear(
  _intervals: readonly ValueInterval[],
  _values: ValuesList | undefined | null,
  _readDate: (year: number) => string,
  _fallback?: unknown
): number | null {
  return null;
}
