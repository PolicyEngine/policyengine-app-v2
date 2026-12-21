import dayjs from 'dayjs';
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

/**
 * What the model can't calculate without, for the lists where removing
 * names makes a household's calculation fail (policyengine-core's `add()`
 * returns nothing when it has no variables to add, and some formulas take
 * names out of a list before adding, or need a name's result to work out
 * that same result). Found by trying every removal on the model versions
 * API v1 runs, with the scripts the pull request that added this table
 * names; each entry lists what they printed.
 */
export interface NameListLock {
  /** Names whose removal on its own fails: each stays ticked. */
  needed?: readonly string[];
  /** Names that fail when only they are left: at least one other name stays ticked. */
  failAlone?: readonly string[];
}

/** The lists the editor keeps names ticked in, by parameter path. */
export const NAME_LIST_LOCKS: Readonly<Record<string, NameListLock>> = {
  // The US (policyengine-us 2.2.3).
  'gov.irs.ald.deductions': {
    failAlone: [
      'puerto_rico_income',
      'qualified_adoption_assistance_expense',
      'self_employed_health_insurance_ald',
      'self_employed_pension_contribution_ald',
      'self_employment_tax_ald',
      'specified_possession_income',
      'student_loan_interest_ald',
      'us_bonds_for_higher_ed',
    ],
  },
  'gov.irs.ald.student_loan_interest.magi.excluded_alds': {
    needed: ['student_loan_interest_ald'],
    failAlone: ['puerto_rico_income'],
  },
  'gov.irs.credits.non_refundable': { failAlone: ['non_refundable_ctc'] },
  'gov.irs.credits.residential_clean_energy.elements': {
    failAlone: ['fuel_cell_property_expenditures'],
  },
  'gov.irs.deductions.deductions_if_itemizing': {
    failAlone: ['qualified_business_income_deduction'],
  },
  'gov.irs.deductions.deductions_if_not_itemizing': {
    failAlone: ['qualified_business_income_deduction'],
  },
  // From singletons.py: fails for a household in Utah, not in Pennsylvania.
  'gov.irs.deductions.itemized_deductions': { failAlone: ['salt_deduction'] },
  'gov.irs.gross_income.sources': { failAlone: ['taxable_unemployment_compensation'] },
  'gov.irs.social_security.taxability.income.revoked_deductions': {
    needed: ['student_loan_interest_ald'],
    failAlone: [
      'puerto_rico_income',
      'qualified_adoption_assistance_expense',
      'specified_possession_income',
      'taxable_social_security',
      'us_bonds_for_higher_ed',
    ],
  },
  // From singletons.py: current law doesn't list the rebate in 2026.
  'gov.states.az.tax.income.credits.refundable': { failAlone: ['az_families_tax_rebate'] },
  'gov.states.ky.tax.income.credits.non_refundable': {
    needed: ['ky_personal_tax_credits'],
    failAlone: ['ky_family_size_tax_credit'],
  },
  'gov.usda.snap.categorical_eligibility': { failAlone: ['ssi'] },
  'gov.usda.snap.income.deductions.allowed': {
    failAlone: ['snap_excess_shelter_expense_deduction'],
  },
  // The UK (policyengine-uk 3.0.1).
  'gov.hmrc.income_tax.adjusted_net_income_components': {
    failAlone: [
      'taxable_employment_income',
      'taxable_miscellaneous_income',
      'taxable_pension_income',
      'taxable_self_employment_income',
      'taxable_social_security_income',
    ],
  },
  // uk_singleton.py finds the same.
  'gov.hmrc.income_tax.bases.taxable_self_employment_income_deductions': {
    failAlone: ['loss_relief'],
  },
  'gov.hmrc.income_tax.earned_taxable_income_exclusions': {
    failAlone: ['received_allowances_earned_income'],
  },
  'gov.hmrc.income_tax.step_6_tax_reductions': {
    failAlone: [
      'marriage_allowance_tax_reduction',
      'pension_tax_allowance',
      'property_finance_cost_relief',
    ],
  },
};

/** Why a name stays ticked. */
export type NameListLockReason =
  /** Removing it fails on its own. */
  | { kind: 'needed' }
  /** Every name left would be one of these, which fail alone. */
  | { kind: 'alone'; names: readonly string[] }
  /** The list would be empty, which current law never sets. */
  | { kind: 'empty' };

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
 * The lock a list a reform would write breaks, if any: `list` is the
 * reform's list for some dates, `currentLaw` current law's on those dates.
 * A needed name in `alreadyMissing` (one a saved list lacks before any
 * edit) isn't counted against the list.
 */
export function brokenNameListLock(
  path: string | undefined,
  list: readonly string[],
  currentLaw: readonly string[],
  values: ValuesList | undefined | null,
  alreadyMissing: readonly string[] = []
): NameListLockReason | null {
  const lock = (path && NAME_LIST_LOCKS[path]) || {};
  if (
    (lock.needed ?? []).some(
      (name) => currentLaw.includes(name) && !list.includes(name) && !alreadyMissing.includes(name)
    )
  ) {
    return { kind: 'needed' };
  }
  if (list.length === 0) {
    return canEmptyNameList(values) ? null : { kind: 'empty' };
  }
  const failAlone = lock.failAlone ?? [];
  if (failAlone.length > 0 && list.every((name) => failAlone.includes(name))) {
    return { kind: 'alone', names: failAlone };
  }
  return null;
}

/** What a checklist changes: the names it unticks, and those it adds (see `listsFromYear`). */
export interface NameListChange {
  removed: ReadonlySet<string>;
  /** Each entry the ticked list holds that the checklist's current law doesn't, in its order. */
  added: readonly string[];
}

/**
 * The change a ticked list makes to the list the checklist shows as
 * current law: the names it leaves out, and the entries it holds that
 * current law doesn't.
 */
export function nameListChange(baseline: unknown, ticked: unknown): NameListChange {
  const shown = isNameList(baseline) ? baseline : [];
  const kept = isNameList(ticked) ? ticked : [];
  return {
    removed: new Set(shown.filter((name) => !kept.includes(name))),
    added: kept.filter((name) => !shown.includes(name)),
  };
}

/** A list with a change made: without the names removed, with the names added at its end. */
export function applyNameListChange(list: readonly string[], change: NameListChange): string[] {
  return [
    ...list.filter((name) => !change.removed.has(name)),
    // An added name the list already holds isn't added twice.
    ...change.added.filter((name) => !list.includes(name)),
  ];
}

/** Whether two values are the same, by content (lists are compared entry by entry). */
const sameValues = (first: unknown, second: unknown) =>
  first === second || JSON.stringify(first) === JSON.stringify(second);

const dayBefore = (date: string) => dayjs(date).subtract(1, 'day').format('YYYY-MM-DD');
const dayAfter = (date: string) => dayjs(date).add(1, 'day').format('YYYY-MM-DD');

/** A dated list a change writes, with current law's list on the same dates. */
export interface WrittenNameList extends ValueInterval {
  value: string[];
  currentLaw: string[];
}

/**
 * Current law's lists between `from` and `to`, each on its own dates: a
 * new one on every date current law changes. Without current law's values,
 * `fallback` holds for every date. Dates where current law holds no list
 * of names are left out, and so is a period of one day (a range ending on
 * the day current law changes the list), which the app's dated values
 * can't hold: the change holds to the day before.
 */
export function currentLawLists(
  values: ValuesList | undefined | null,
  from: string,
  to: string,
  fallback?: unknown
): Array<{ startDate: string; endDate: string; value: string[] }> {
  const law: ValuesList =
    values && Object.keys(values).length > 0
      ? values
      : { '0001-01-01': fallback as ValuesList[string] };
  const dates = Object.keys(law).sort();
  const starts = [from, ...dates.filter((date) => date > from && date <= to)];
  return starts.flatMap((startDate, index) => {
    const endDate = index + 1 < starts.length ? dayBefore(starts[index + 1]) : to;
    const key = dates.filter((date) => date <= startDate).pop();
    const value = key === undefined ? undefined : law[key];
    return isNameList(value) && startDate < endDate ? [{ startDate, endDate, value }] : [];
  });
}

/**
 * The lists a change writes from `from` to `to`: each list current law
 * takes on those dates, changed (`applyNameListChange`). A list that
 * equals current law's is left out, so current law holds there.
 */
export function writtenNameLists(
  values: ValuesList | undefined | null,
  change: NameListChange,
  from: string,
  to: string,
  fallback?: unknown
): WrittenNameList[] {
  return currentLawLists(values, from, to, fallback).flatMap((period) => {
    const value = applyNameListChange(period.value, change);
    return sameValues(value, period.value)
      ? []
      : [{ startDate: period.startDate, endDate: period.endDate, value, currentLaw: period.value }];
  });
}

/** Intervals in date order, with neighbours that hold the same value joined. */
function joinedIntervals(intervals: ValueInterval[]): ValueInterval[] {
  const sorted = [...intervals].sort((first, second) =>
    first.startDate.localeCompare(second.startDate)
  );
  return sorted.reduce<ValueInterval[]>((joined, interval) => {
    const last = joined[joined.length - 1];
    if (
      last &&
      dayAfter(last.endDate) === interval.startDate &&
      sameValues(last.value, interval.value)
    ) {
      joined[joined.length - 1] = { ...last, endDate: interval.endDate };
    } else {
      joined.push({ ...interval });
    }
    return joined;
  }, []);
}

/**
 * A reform's dated values for a list after a checklist changes it, from
 * `from` to `to`: one year of Build (1 January to 2100), one range of
 * Custom dates, or one period of the Adjust panel.
 *
 * The names removed are the names of the checklist's current law
 * (`baseline`) that the ticked list leaves out; the names added, the
 * ticked names `baseline` doesn't hold. Each list current law takes
 * between `from` and `to` becomes one interval: that list without the
 * names removed, with the names added at its end. An interval that equals
 * current law is left out, and the reform's intervals before `from` and
 * after `to` stay as they are. So a removal keeps later changes in the
 * law, and ticking every name again leaves no change there.
 */
export function listsFromYear({
  intervals,
  values,
  baseline,
  ticked,
  from,
  to,
}: {
  /** The reform's dated values now: none where it doesn't change the list. */
  intervals: readonly ValueInterval[];
  /** Current law's dated values. */
  values: ValuesList | undefined | null;
  /** The list the checklist shows as current law. */
  baseline: unknown;
  ticked: unknown;
  from: string;
  to: string;
}): ValueInterval[] {
  const kept = intervals.flatMap((interval) => {
    if (interval.endDate < from || interval.startDate > to) {
      return [interval];
    }
    return [
      ...(interval.startDate < from ? [{ ...interval, endDate: dayBefore(from) }] : []),
      ...(interval.endDate > to ? [{ ...interval, startDate: dayAfter(to) }] : []),
    ];
  });
  const written = writtenNameLists(
    values,
    nameListChange(baseline, ticked),
    from,
    to,
    baseline
  ).map(({ startDate, endDate, value }) => ({ startDate, endDate, value }));
  // A piece of one day can't be held either: that day keeps current law.
  return joinedIntervals([...kept, ...written]).filter(
    (interval) => interval.startDate < interval.endDate
  );
}

/** Where a checklist's change applies, for its locks: `from` to `to`. */
export interface NameListWindow {
  from: string;
  to: string;
}

/**
 * The names a checklist keeps ticked, each with why: unticking it would
 * make some list the change writes (see `listsFromYear`) break a lock.
 * Without a window, the ticked list itself is the one checked, against
 * `baseline`.
 */
export function lockedNameListItems(
  ticked: readonly string[],
  param: Pick<ParameterMetadata, 'parameter' | 'values'> | undefined,
  baseline?: unknown,
  window?: NameListWindow
): ReadonlyMap<string, NameListLockReason> {
  const locked = new Map<string, NameListLockReason>();
  const shown = isNameList(baseline) ? baseline : ticked;
  // A needed name the list lacks already locks none of the others: only
  // the names whose own removal breaks a lock stay ticked.
  const alreadyMissing = (NAME_LIST_LOCKS[param?.parameter ?? '']?.needed ?? []).filter(
    (name) => !ticked.includes(name)
  );
  for (const name of new Set(ticked)) {
    const rest = ticked.filter((other) => other !== name);
    const lists = window
      ? writtenNameLists(param?.values, nameListChange(shown, rest), window.from, window.to, shown)
      : [{ value: rest, currentLaw: [...shown] }];
    for (const list of lists) {
      const broken = brokenNameListLock(
        param?.parameter,
        list.value,
        list.currentLaw,
        param?.values,
        alreadyMissing
      );
      if (broken) {
        locked.set(name, broken);
        break;
      }
    }
  }
  return locked;
}

/** The first list a change writes that breaks a lock: from which date, and why. */
export interface NameListChangeLock {
  date: string;
  reason: NameListLockReason;
}

/**
 * The first lock a change would break if it applied from `from` to `to`
 * (see `listsFromYear`), or null.
 */
export function nameListChangeLock(
  param: Pick<ParameterMetadata, 'parameter' | 'values'> | undefined,
  change: NameListChange,
  window: NameListWindow,
  fallback?: unknown
): NameListChangeLock | null {
  // The checklist never unticks a needed name, so one the change removes
  // was missing from the saved list already, and locks nothing here.
  const alreadyMissing = (NAME_LIST_LOCKS[param?.parameter ?? '']?.needed ?? []).filter((name) =>
    change.removed.has(name)
  );
  for (const list of writtenNameLists(param?.values, change, window.from, window.to, fallback)) {
    const reason = brokenNameListLock(
      param?.parameter,
      list.value,
      list.currentLaw,
      param?.values,
      alreadyMissing
    );
    if (reason) {
      return { date: list.startDate, reason };
    }
  }
  return null;
}

/**
 * Whether a change would break a lock if it applied from `from` to `to`:
 * "Applies from" doesn't offer such a year.
 */
export function nameListChangeBreaksLock(
  param: Pick<ParameterMetadata, 'parameter' | 'values'> | undefined,
  change: NameListChange,
  window: NameListWindow
): boolean {
  return nameListChangeLock(param, change, window) !== null;
}

/**
 * Whether a checklist showing `list` as current law can show the whole
 * change: `list` holds every name it removes and none it adds. Where it
 * can't, the change written from there would lose those names.
 */
export function nameListChangeFits(list: readonly string[], change: NameListChange): boolean {
  return (
    [...change.removed].every((name) => list.includes(name)) &&
    change.added.every((name) => !list.includes(name))
  );
}

/** One stretch of dates with the same change to a list, as a row describes it. */
export interface NameListChangePeriod {
  startDate: string;
  endDate: string;
  baseline: string[];
  value: string[];
}

/**
 * How a reform's list compares with current law, period by period: at
 * each date where either changes, from the reform's first interval on.
 * Neighbouring dates with the same change join; dates where the reform
 * holds current law's list are left out.
 */
export function nameListChangePeriods(
  intervals: readonly ValueInterval[],
  values: ValuesList | undefined | null,
  fallback?: unknown
): NameListChangePeriod[] {
  const sorted = [...intervals].sort((first, second) =>
    first.startDate.localeCompare(second.startDate)
  );
  if (sorted.length === 0) {
    return [];
  }
  const law: ValuesList =
    values && Object.keys(values).length > 0
      ? values
      : { '0001-01-01': fallback as ValuesList[string] };
  const lawCollection = new ValueIntervalCollection(law);
  const first = sorted[0].startDate;
  const last = sorted.reduce(
    (end, interval) => (interval.endDate > end ? interval.endDate : end),
    first
  );
  const dates = [
    ...new Set([
      ...sorted.flatMap((interval) => [interval.startDate, dayAfter(interval.endDate)]),
      ...Object.keys(law),
    ]),
  ]
    .filter((date) => date >= first && date <= last)
    .sort();
  const periods: NameListChangePeriod[] = [];
  dates.forEach((startDate, index) => {
    const endDate = index + 1 < dates.length ? dayBefore(dates[index + 1]) : last;
    const interval = sorted.find(
      (candidate) => candidate.startDate <= startDate && candidate.endDate >= startDate
    );
    const lawValue = lawCollection.getValueAtDate(startDate);
    const baseline = isNameList(lawValue) ? lawValue : [];
    const value = interval && isNameList(interval.value) ? interval.value : baseline;
    if (sameNames(baseline, value)) {
      return;
    }
    const previous = periods[periods.length - 1];
    if (
      previous &&
      dayAfter(previous.endDate) === startDate &&
      sameChange(previous.baseline, previous.value, baseline, value)
    ) {
      previous.endDate = endDate;
      return;
    }
    periods.push({ startDate, endDate, baseline: [...baseline], value: [...value] });
  });
  return periods;
}

/** Names a reform takes out of a list, or puts in, over the same dates. */
export interface NameListChangeSpan {
  kind: 'removed' | 'added';
  startDate: string;
  endDate: string;
  names: string[];
}

/**
 * A reform's change to a list, name by name: the dates each name is out of
 * the list, or in it, where current law differs, however the other names
 * change meanwhile. Names that go (or come) over the same dates are one
 * span; the spans run by date, names removed before names added.
 */
export function nameListChangeSpans(
  periods: readonly NameListChangePeriod[]
): NameListChangeSpan[] {
  const runs: { kind: NameListChangeSpan['kind']; name: string; from: string; to: string }[] = [];
  for (const { startDate, endDate, baseline, value } of periods) {
    const changed = {
      removed: baseline.filter((name) => !value.includes(name)),
      added: value.filter((name) => !baseline.includes(name)),
    };
    for (const kind of ['removed', 'added'] as const) {
      for (const name of new Set(changed[kind])) {
        // The name's run up to the day before goes on; otherwise a new one starts.
        const run = runs.find(
          (candidate) =>
            candidate.kind === kind &&
            candidate.name === name &&
            dayAfter(candidate.to) === startDate
        );
        if (run) {
          run.to = endDate;
        } else {
          runs.push({ kind, name, from: startDate, to: endDate });
        }
      }
    }
  }
  const spans = new Map<string, NameListChangeSpan>();
  for (const { kind, name, from, to } of runs) {
    const key = `${kind}|${from}|${to}`;
    const span = spans.get(key);
    if (span) {
      span.names.push(name);
    } else {
      spans.set(key, { kind, startDate: from, endDate: to, names: [name] });
    }
  }
  return [...spans.values()].sort(byDateThenKind);
}

/** Orders spans by their dates, and of those over the same dates, names removed first. */
export function byDateThenKind(
  first: Pick<NameListChangeSpan, 'kind' | 'startDate' | 'endDate'>,
  second: Pick<NameListChangeSpan, 'kind' | 'startDate' | 'endDate'>
): number {
  return (
    first.startDate.localeCompare(second.startDate) ||
    first.endDate.localeCompare(second.endDate) ||
    (first.kind === second.kind ? 0 : first.kind === 'removed' ? -1 : 1)
  );
}

/** Whether two lists hold the same names, in any order. */
export function sameNames(first: readonly string[], second: readonly string[]): boolean {
  const firstNames = new Set(first);
  const secondNames = new Set(second);
  return (
    firstNames.size === secondNames.size && [...firstNames].every((name) => secondNames.has(name))
  );
}

/** Whether two comparisons remove the same names and add the same names. */
function sameChange(
  firstBaseline: readonly string[],
  firstValue: readonly string[],
  secondBaseline: readonly string[],
  secondValue: readonly string[]
): boolean {
  const first = nameListChange(firstBaseline, firstValue);
  const second = nameListChange(secondBaseline, secondValue);
  return sameNames([...first.removed], [...second.removed]) && sameNames(first.added, second.added);
}

/**
 * The year a reform's change to a list runs from, when its dated lists
 * are exactly what one change from 1 January of that year on writes (see
 * `listsFromYear`): its row opens on one value from that year, though it
 * holds a list for each list current law takes. Null when they differ,
 * such as for a change over custom dates. `readDate` is the date a year's
 * value is read on (`yearReadDate`).
 */
export function nameListChangeStartYear(
  intervals: readonly ValueInterval[],
  values: ValuesList | undefined | null,
  readDate: (year: number) => string,
  fallback?: unknown
): number | null {
  const sorted = [...intervals].sort((first, second) =>
    first.startDate.localeCompare(second.startDate)
  );
  if (sorted.length === 0 || !sorted.every((interval) => isNameList(interval.value))) {
    return null;
  }
  const year = Number(sorted[0].startDate.slice(0, 4));
  const law: ValuesList =
    values && Object.keys(values).length > 0
      ? values
      : { '0001-01-01': fallback as ValuesList[string] };
  const baseline = new ValueIntervalCollection(law).getValueAtDate(readDate(year));
  const reform = new ValueIntervalCollection(law);
  sorted.forEach((interval) => reform.addInterval(interval));
  const ticked = reform.getValueAtDate(readDate(year));
  if (!isNameList(baseline) || !isNameList(ticked)) {
    return null;
  }
  const written = listsFromYear({
    intervals: [],
    values,
    baseline,
    ticked,
    from: `${year}-01-01`,
    to: FOREVER,
  });
  return sameValues(written, sorted) ? year : null;
}
