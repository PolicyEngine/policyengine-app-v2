import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import { FOREVER } from '@/constants';
import {
  applyNameListChange,
  canEmptyNameList,
  checkedNameList,
  listsFromYear,
  lockedNameListItems,
  mergeNameLists,
  NAME_LIST_LOCKS,
  nameListChange,
  nameListChangeBreaksLock,
  nameListChangeLock,
  nameListChangePeriods,
  nameListChangeSpans,
  nameListChangeStartYear,
  nameListOptions,
  nameListOrigin,
  nameListOriginAt,
  nameListOriginNames,
  namesInLists,
} from '@/libs/flagship/nameList';
import {
  ValueIntervalCollection,
  type ValueInterval,
  type ValuesList,
} from '@/types/subIngredients/valueInterval';

/** SNAP's categorical eligibility programs, as current law lists them. */
const SNAP_PROGRAMS = ['ssi', 'is_tanf_non_cash_eligible', 'tanf'];
const SNAP_PATH = 'gov.usda.snap.categorical_eligibility';

/** The deductions if itemizing, as current law lists them in 2026 and from 2029. */
const ITEMIZING_PATH = 'gov.irs.deductions.deductions_if_itemizing';
const ITEMIZING_2026 = [
  'qualified_business_income_deduction',
  'wagering_losses_deduction',
  'itemized_taxable_income_deductions',
  'tip_income_deduction',
  'overtime_income_deduction',
  'senior_deduction',
  'auto_loan_interest_deduction',
];
const ITEMIZING_2029 = [
  'qualified_business_income_deduction',
  'wagering_losses_deduction',
  'itemized_taxable_income_deductions',
];
const ITEMIZING_VALUES = { '2026-01-01': ITEMIZING_2026, '2029-01-01': ITEMIZING_2029 };

describe('nameListOptions', () => {
  test('given current law then the checklist offers its names in its order', () => {
    expect(nameListOptions(['ssi', 'tanf'], SNAP_PROGRAMS)).toEqual(SNAP_PROGRAMS);
  });

  test("given the year's current law and today's then the year's names lead", () => {
    const earlier = ['DACA', 'TPS'];
    const today = ['DACA', 'UNDOCUMENTED', 'TPS'];

    expect(nameListOptions(earlier, earlier, today)).toEqual(['DACA', 'TPS', 'UNDOCUMENTED']);
  });

  test('given a saved value with a name current law no longer lists then it is offered last', () => {
    expect(nameListOptions(['ssi', 'old_program'], SNAP_PROGRAMS)).toEqual([
      ...SNAP_PROGRAMS,
      'old_program',
    ]);
  });

  test('given values that are not lists of names then they add nothing', () => {
    expect(nameListOptions(undefined, null, 5, [1, 2])).toEqual([]);
  });
});

describe('mergeNameLists & checkedNameList', () => {
  test('given names ticked in any order then the value follows the merged order', () => {
    expect(checkedNameList(SNAP_PROGRAMS, new Set(['tanf', 'ssi']))).toEqual(['ssi', 'tanf']);
  });

  test("given a reform drops a current-law name and it is ticked again then the value is current law's list exactly", () => {
    const merged = mergeNameLists(['ssi', 'tanf'], SNAP_PROGRAMS);

    expect(merged).toEqual(SNAP_PROGRAMS);
    expect(checkedNameList(merged, new Set([...SNAP_PROGRAMS].reverse()))).toEqual(SNAP_PROGRAMS);
  });

  test('given current law has duplicate occurrences then unticking another name preserves them', () => {
    const credits = ['heat_pump', 'door', 'heat_pump', 'window'];

    expect(nameListOptions(credits, credits)).toEqual(['heat_pump', 'door', 'window']);
    expect(
      checkedNameList(mergeNameLists(credits, credits), new Set(['heat_pump', 'door']))
    ).toEqual(['heat_pump', 'door', 'heat_pump']);
  });

  test('given a saved value has more occurrences than current law then unticking another name preserves them', () => {
    const currentLaw = ['door', 'fan', 'window'];
    const saved = ['door', 'fan', 'fan', 'window'];

    expect(checkedNameList(mergeNameLists(saved, currentLaw), new Set(['fan', 'window']))).toEqual([
      'fan',
      'fan',
      'window',
    ]);
  });

  test("given a saved list's own names sit between others then ticking one again puts every entry back in place", () => {
    const saved = ['door', 'heat_pump', 'fan', 'heat_pump'];
    // heat_pump unticked: the value as it stands, then the list it came in with, then current law.
    const merged = mergeNameLists(['door', 'fan'], saved, ['door', 'window']);

    expect(checkedNameList(merged, new Set(['door', 'heat_pump', 'fan']))).toEqual(saved);
  });

  test("given another period held a name more often then ticking it again gives this period's count", () => {
    // This period came in with one heat_pump; another period of the same list held two.
    const merged = mergeNameLists(
      ['door'],
      ['door', 'heat_pump'],
      ['door', 'window'],
      ['door', 'heat_pump', 'heat_pump']
    );

    expect(checkedNameList(merged, new Set(['door', 'heat_pump']))).toEqual(['door', 'heat_pump']);
  });

  test('given the value holds a name more often than the list it came in with then a toggle leaves its entries', () => {
    const merged = mergeNameLists(['door', 'door', 'door', 'fan'], ['door', 'door', 'fan']);

    expect(checkedNameList(merged, new Set(['door']))).toEqual(['door', 'door', 'door']);
  });

  test("given a saved list in another order than current law then ticking its missing name gives current law's list", () => {
    // In another order, the list would read as a change and keep current law's later values out.
    const saved = ['tanf', 'ssi'];
    const merged = mergeNameLists(saved, saved, SNAP_PROGRAMS, SNAP_PROGRAMS);

    expect(checkedNameList(merged, new Set(SNAP_PROGRAMS), saved, SNAP_PROGRAMS)).toEqual(
      SNAP_PROGRAMS
    );
  });

  test('given the ticked names hold exactly the list a row came in with then the value is that list', () => {
    const saved = ['tanf', 'ssi'];

    expect(checkedNameList(['ssi', 'tanf'], new Set(saved), saved, SNAP_PROGRAMS)).toEqual(saved);
  });

  test('given values that are not lists of names then they add nothing', () => {
    expect(mergeNameLists(undefined, 5, [1, 2], ['ssi'], null)).toEqual(['ssi']);
  });
});

describe('mergeNameLists invariants', () => {
  /** Lists of a few names, repeats allowed, as a list parameter can hold them. */
  const NAMES = ['a', 'b', 'c', 'd', 'e'];
  const nameList = fc.array(fc.constantFrom(...NAMES), { maxLength: 7 });
  const namesOf = (list: readonly string[]) => new Set(list);
  const countOf = (list: readonly string[], name: string) =>
    list.filter((entry) => entry === name).length;

  test('given any lists then each name comes as often as the first list holding it holds it', () => {
    fc.assert(
      fc.property(fc.array(nameList, { maxLength: 4 }), (lists) => {
        const merged = mergeNameLists(...lists);
        for (const name of namesOf(lists.flat())) {
          const first = lists.find((list) => list.includes(name))!;
          expect(countOf(merged, name)).toBe(countOf(first, name));
        }
        expect(merged.every((name) => lists.some((list) => list.includes(name)))).toBe(true);
      })
    );
  });

  test("given any lists then the first list's names keep its order and the next list's new names keep theirs", () => {
    fc.assert(
      fc.property(nameList, nameList, nameList, (first, second, third) => {
        const merged = mergeNameLists(first, second, third);
        const firstNames = namesOf(first);
        expect(checkedNameList(merged, firstNames)).toEqual(first);
        const secondOnly = new Set(second.filter((name) => !firstNames.has(name)));
        expect(checkedNameList(merged, secondOnly)).toEqual(
          second.filter((name) => secondOnly.has(name))
        );
      })
    );
  });

  test('given names unticked and ticked again, in any order, then the list is the one it came in with', () => {
    fc.assert(
      fc.property(
        nameList,
        nameList,
        fc.array(fc.constantFrom(...NAMES), { maxLength: 8 }),
        (original, currentLaw, toggles) => {
          // Each toggle flips one of the original's names, as the checklist does.
          let value = [...original];
          for (const name of toggles.filter((toggle) => original.includes(toggle))) {
            const checked = namesOf(value);
            if (checked.has(name)) {
              checked.delete(name);
            } else {
              checked.add(name);
            }
            value = checkedNameList(
              mergeNameLists(value, original, currentLaw, currentLaw),
              checked
            );
          }
          // Every name ticked again: the original, in its order and count.
          const merged = mergeNameLists(value, original, currentLaw, currentLaw);
          expect(checkedNameList(merged, namesOf(original))).toEqual(original);
        }
      )
    );
  });

  test("given a saved list that drops current-law names, in any order, then ticking them all again gives current law's list", () => {
    const savedFromLaw = nameList.chain((currentLaw) =>
      fc.subarray([...namesOf(currentLaw)]).chain((kept) =>
        fc
          .shuffledSubarray(
            currentLaw.filter((name) => kept.includes(name)),
            { minLength: currentLaw.filter((name) => kept.includes(name)).length }
          )
          .map((saved) => ({ currentLaw, saved }))
      )
    );
    fc.assert(
      fc.property(savedFromLaw, ({ currentLaw, saved }) => {
        const merged = mergeNameLists(saved, saved, currentLaw, currentLaw);
        const value = checkedNameList(merged, namesOf(currentLaw), saved, currentLaw);
        // The list it came in with where that already holds every entry; current law's otherwise.
        const holdsAll = saved.length === currentLaw.length;
        expect(value).toEqual(holdsAll ? saved : currentLaw);
      })
    );
  });
});

describe('canEmptyNameList', () => {
  test('given current law never sets an empty list then a reform cannot empty it', () => {
    expect(canEmptyNameList({ '2009-01-01': SNAP_PROGRAMS })).toBe(false);
    expect(canEmptyNameList(undefined)).toBe(false);
  });

  test('given current law sets an empty list on some date then a reform can too', () => {
    expect(canEmptyNameList({ '2020-01-01': [], '2024-01-01': ['ia_qbi_deduction'] })).toBe(true);
  });
});

describe('lockedNameListItems', () => {
  test('given SNAP categorical eligibility with only ssi and tanf then tanf is locked while ssi can toggle', () => {
    const locked = lockedNameListItems(['ssi', 'tanf'], {
      parameter: SNAP_PATH,
      values: { '2009-01-01': SNAP_PROGRAMS },
    });

    expect(locked.get('tanf')).toEqual({ kind: 'alone', names: ['ssi'] });
    expect(locked.has('ssi')).toBe(false);
  });

  test('given SNAP categorical eligibility with all three checked then nothing is locked', () => {
    const locked = lockedNameListItems(SNAP_PROGRAMS, {
      parameter: SNAP_PATH,
      values: { '2009-01-01': SNAP_PROGRAMS },
    });

    expect(locked.size).toBe(0);
  });

  test('given a saved list already lacking a needed name then the other names are not locked for it', () => {
    const kentuckyPath = 'gov.states.ky.tax.income.credits.non_refundable';
    const kentuckyLaw = [
      'ky_personal_tax_credits',
      'ky_tuition_tax_credit',
      'ky_family_size_tax_credit',
      'ky_cdcc',
    ];
    // A saved policy without the personal tax credits, which the model needs.
    const ticked = ['ky_tuition_tax_credit', 'ky_family_size_tax_credit', 'ky_cdcc'];

    const locked = lockedNameListItems(
      ticked,
      { parameter: kentuckyPath, values: { '2026-01-01': kentuckyLaw } },
      kentuckyLaw,
      { from: '2026-01-01', to: FOREVER }
    );

    expect(locked.size).toBe(0);
  });

  test('given one name is left then it is locked, as current law never empties the list', () => {
    const locked = lockedNameListItems(['tanf'], {
      parameter: SNAP_PATH,
      values: { '2009-01-01': SNAP_PROGRAMS },
    });

    expect(locked.get('tanf')).toEqual({ kind: 'empty' });
  });

  test("given a change from 2026 then a name is locked where a later year's list would break a lock", () => {
    // From 2029 current law keeps three names; unticking the itemized
    // deductions there would leave the QBI deduction alone.
    const param = { parameter: ITEMIZING_PATH, values: ITEMIZING_VALUES };
    const ticked = ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction');

    const fromChecklistYear = lockedNameListItems(ticked, param, ITEMIZING_2026);
    const fromWindow = lockedNameListItems(ticked, param, ITEMIZING_2026, {
      from: '2026-01-01',
      to: FOREVER,
    });

    // 2026's list keeps other names, so the year alone locks nothing.
    expect(fromChecklistYear.has('itemized_taxable_income_deductions')).toBe(false);
    expect(fromWindow.get('itemized_taxable_income_deductions')).toEqual({
      kind: 'alone',
      names: NAME_LIST_LOCKS[ITEMIZING_PATH].failAlone,
    });
    // A name current law ends after 2028 can go: 2029's list doesn't hold it.
    expect(fromWindow.has('tip_income_deduction')).toBe(false);
  });

  test('given a change that a later year would break then that year is said to break a lock', () => {
    const param = { parameter: ITEMIZING_PATH, values: ITEMIZING_VALUES };
    const change = nameListChange(ITEMIZING_2029, ['qualified_business_income_deduction']);

    expect(nameListChangeBreaksLock(param, change, { from: '2029-01-01', to: FOREVER })).toBe(true);
    expect(
      nameListChangeBreaksLock(param, nameListChange(ITEMIZING_2029, ITEMIZING_2029.slice(1)), {
        from: '2029-01-01',
        to: FOREVER,
      })
    ).toBe(false);
  });
});

describe('NAME_LIST_LOCKS', () => {
  const OTHER_NAME = 'a_name_no_lock_holds';
  const OTHER_NAME_TOO = 'another_name_no_lock_holds';
  const entries = Object.entries(NAME_LIST_LOCKS);

  test('given the checks then the table holds a lock for SNAP, the itemizing deductions and the UK', () => {
    expect(NAME_LIST_LOCKS[SNAP_PATH]).toEqual({ failAlone: ['ssi'] });
    expect(NAME_LIST_LOCKS[ITEMIZING_PATH]?.failAlone).toContain(
      'qualified_business_income_deduction'
    );
    expect(entries.length).toBeGreaterThanOrEqual(16);
  });

  const withNeeded = entries.filter(([, lock]) => (lock.needed ?? []).length > 0);
  const withFailAlone = entries.filter(([, lock]) => (lock.failAlone ?? []).length > 0);

  test.each(withNeeded)('given %s then each name it needs stays ticked', (path, lock) => {
    const law = [...(lock.needed ?? []), ...(lock.failAlone ?? []), OTHER_NAME, OTHER_NAME_TOO];
    const param = { parameter: path, values: { '2026-01-01': law } };

    const locked = lockedNameListItems(law, param, law);

    for (const name of lock.needed ?? []) {
      expect(locked.get(name)).toEqual({ kind: 'needed' });
    }
  });

  test.each(withFailAlone)(
    'given %s then a name stays ticked when only names that fail alone would be left',
    (path, lock) => {
      const failAlone = lock.failAlone ?? [];
      const law = [...failAlone, OTHER_NAME, OTHER_NAME_TOO];
      const param = { parameter: path, values: { '2026-01-01': law } };

      // Every name that fails alone, and one other: that other can't go.
      const locked = lockedNameListItems([...failAlone, OTHER_NAME], param, law);
      // With two others, either can go.
      const roomy = lockedNameListItems(law, param, law);

      expect(locked.get(OTHER_NAME)).toEqual({ kind: 'alone', names: failAlone });
      expect(roomy.has(OTHER_NAME)).toBe(false);
      expect(roomy.has(OTHER_NAME_TOO)).toBe(false);
    }
  );
});

describe('listsFromYear', () => {
  test('given a range ending on the day current law changes the list then no one-day interval is written', () => {
    const law = { '2026-01-01': ['aa', 'bb', 'cc', 'dd'], '2029-01-01': ['aa', 'bb'] };

    const intervals = listsFromYear({
      intervals: [],
      values: law,
      baseline: law['2026-01-01'],
      ticked: ['bb', 'cc', 'dd'],
      from: '2026-01-01',
      to: '2029-01-01',
    });

    // The app's dated values hold no interval that starts and ends on one day.
    expect(intervals).toEqual([
      { startDate: '2026-01-01', endDate: '2028-12-31', value: ['bb', 'cc', 'dd'] },
    ]);
    const reform = new ValueIntervalCollection(law);
    expect(() => intervals.forEach((interval) => reform.addInterval(interval))).not.toThrow();
  });

  test('given a name removed in 2026 then each later list current law takes loses it too', () => {
    const intervals = listsFromYear({
      intervals: [],
      values: ITEMIZING_VALUES,
      baseline: ITEMIZING_2026,
      ticked: ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction'),
      from: '2026-01-01',
      to: FOREVER,
    });

    expect(intervals).toEqual([
      {
        startDate: '2026-01-01',
        endDate: '2028-12-31',
        value: ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction'),
      },
      {
        startDate: '2029-01-01',
        endDate: FOREVER,
        value: ['qualified_business_income_deduction', 'itemized_taxable_income_deductions'],
      },
    ]);
  });

  test('given every name ticked again then the reform leaves current law there', () => {
    const removed = listsFromYear({
      intervals: [],
      values: ITEMIZING_VALUES,
      baseline: ITEMIZING_2026,
      ticked: ITEMIZING_2026.slice(1),
      from: '2026-01-01',
      to: FOREVER,
    });

    expect(
      listsFromYear({
        intervals: removed,
        values: ITEMIZING_VALUES,
        baseline: ITEMIZING_2026,
        ticked: ITEMIZING_2026,
        from: '2026-01-01',
        to: FOREVER,
      })
    ).toEqual([]);
  });

  test('given a range then the reform keeps its lists before and after it', () => {
    const intervals = listsFromYear({
      intervals: [{ startDate: '2026-01-01', endDate: FOREVER, value: ['ssi'] }],
      values: { '2009-01-01': SNAP_PROGRAMS },
      baseline: SNAP_PROGRAMS,
      ticked: ['ssi', 'tanf'],
      from: '2027-01-01',
      to: '2027-12-31',
    });

    expect(intervals).toEqual([
      { startDate: '2026-01-01', endDate: '2026-12-31', value: ['ssi'] },
      { startDate: '2027-01-01', endDate: '2027-12-31', value: ['ssi', 'tanf'] },
      { startDate: '2028-01-01', endDate: FOREVER, value: ['ssi'] },
    ]);
  });

  test('given a UK name current law gains before 30 April then it is never added to the months before', () => {
    // The checklist shows current law on 30 April, which holds the new name.
    const values = {
      '2020-01-01': ['carers_allowance', 'jsa_contrib'],
      '2026-04-06': ['carers_allowance', 'jsa_contrib', 'new_benefit'],
    };

    const intervals = listsFromYear({
      intervals: [],
      values,
      baseline: values['2026-04-06'],
      ticked: ['jsa_contrib', 'new_benefit'],
      from: '2026-01-01',
      to: FOREVER,
    });

    expect(intervals).toEqual([
      { startDate: '2026-01-01', endDate: '2026-04-05', value: ['jsa_contrib'] },
      { startDate: '2026-04-06', endDate: FOREVER, value: ['jsa_contrib', 'new_benefit'] },
    ]);
  });

  test('given a saved name the list already holds later then it is not added twice', () => {
    // A saved reform added `state_program`; current law gains it in 2028.
    const values = {
      '2009-01-01': SNAP_PROGRAMS,
      '2028-01-01': [...SNAP_PROGRAMS, 'state_program'],
    };

    const intervals = listsFromYear({
      intervals: [],
      values,
      baseline: SNAP_PROGRAMS,
      ticked: ['ssi', 'tanf', 'state_program'],
      from: '2026-01-01',
      to: FOREVER,
    });

    // From 2028 current law holds it: the same list, so one interval.
    expect(intervals).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: ['ssi', 'tanf', 'state_program'] },
    ]);
  });

  test('given "Applies from" moves to 2029 then the same change is written from 2029, not the old list', () => {
    const in2026 = ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction');
    const change = nameListChange(ITEMIZING_2026, in2026);

    const intervals = listsFromYear({
      intervals: [],
      values: ITEMIZING_VALUES,
      baseline: ITEMIZING_2029,
      ticked: applyNameListChange(ITEMIZING_2029, change),
      from: '2029-01-01',
      to: FOREVER,
    });

    expect(intervals).toEqual([
      {
        startDate: '2029-01-01',
        endDate: FOREVER,
        value: ['qualified_business_income_deduction', 'itemized_taxable_income_deductions'],
      },
    ]);
  });
});

describe('nameListChangeLock', () => {
  test('given a saved list already lacking a needed name then a change to other names breaks no lock', () => {
    const kentuckyPath = 'gov.states.ky.tax.income.credits.non_refundable';
    const kentuckyLaw = [
      'ky_personal_tax_credits',
      'ky_tuition_tax_credit',
      'ky_family_size_tax_credit',
      'ky_cdcc',
    ];
    // Saved without the personal tax credits; the family size credit unticked now.
    const ticked = ['ky_tuition_tax_credit', 'ky_cdcc'];

    const lock = nameListChangeLock(
      { parameter: kentuckyPath, values: { '2026-01-01': kentuckyLaw } },
      nameListChange(kentuckyLaw, ticked),
      { from: '2026-01-01', to: FOREVER },
      kentuckyLaw
    );

    expect(lock).toBeNull();
  });
});

describe('nameListChangeStartYear', () => {
  const readDate = (year: number) => `${year}-01-01`;

  test('given the lists one change from a year writes then that is its year', () => {
    const intervals = listsFromYear({
      intervals: [],
      values: ITEMIZING_VALUES,
      baseline: ITEMIZING_2026,
      ticked: ITEMIZING_2026.slice(1),
      from: '2026-01-01',
      to: FOREVER,
    });

    expect(nameListChangeStartYear(intervals, ITEMIZING_VALUES, readDate)).toBe(2026);
  });

  test("given one list to 2100, as Max's editor wrote it, then it is no change from a year", () => {
    const intervals = [
      { startDate: '2026-01-01', endDate: FOREVER, value: ITEMIZING_2026.slice(1) },
    ];

    expect(nameListChangeStartYear(intervals, ITEMIZING_VALUES, readDate)).toBeNull();
  });
});

describe('nameListChangePeriods', () => {
  test('given one change through a change in the law then it reads as one period', () => {
    const intervals = listsFromYear({
      intervals: [],
      values: ITEMIZING_VALUES,
      baseline: ITEMIZING_2026,
      ticked: ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction'),
      from: '2026-01-01',
      to: FOREVER,
    });

    const periods = nameListChangePeriods(intervals, ITEMIZING_VALUES);

    expect(periods.map(({ startDate, endDate }) => [startDate, endDate])).toEqual([
      ['2026-01-01', FOREVER],
    ]);
  });

  test("given one list to 2100, as Max's editor wrote it, then the years after the law changes read apart", () => {
    const intervals = [
      {
        startDate: '2026-01-01',
        endDate: FOREVER,
        value: ITEMIZING_2026.filter((name) => name !== 'wagering_losses_deduction'),
      },
    ];

    const periods = nameListChangePeriods(intervals, ITEMIZING_VALUES);

    expect(periods).toHaveLength(2);
    expect(periods[0]).toMatchObject({ startDate: '2026-01-01', endDate: '2028-12-31' });
    expect(nameListChange(periods[0].baseline, periods[0].value)).toEqual({
      removed: new Set(['wagering_losses_deduction']),
      added: [],
    });
    expect(periods[1]).toMatchObject({ startDate: '2029-01-01', endDate: FOREVER });
    expect(nameListChange(periods[1].baseline, periods[1].value).added).toEqual([
      'tip_income_deduction',
      'overtime_income_deduction',
      'senior_deduction',
      'auto_loan_interest_deduction',
    ]);
  });
});

describe('nameListChangeSpans', () => {
  const COUNTIES = ['Allen', 'Barber', 'Chase'];
  const spansOf = (intervals: ValueInterval[], values: ValuesList = { '2020-01-01': COUNTIES }) =>
    nameListChangeSpans(nameListChangePeriods(intervals, values));

  test('given a second name removed later then each name has one span, from its own year', () => {
    expect(
      spansOf([
        { startDate: '2026-01-01', endDate: '2027-12-31', value: ['Barber', 'Chase'] },
        { startDate: '2028-01-01', endDate: FOREVER, value: ['Chase'] },
      ])
    ).toEqual([
      { kind: 'removed', startDate: '2026-01-01', endDate: FOREVER, names: ['Allen'] },
      { kind: 'removed', startDate: '2028-01-01', endDate: FOREVER, names: ['Barber'] },
    ]);
  });

  test('given names removed over the same dates then they share a span, before the names added then', () => {
    expect(
      spansOf([{ startDate: '2026-01-01', endDate: FOREVER, value: ['Dawson', 'Chase'] }])
    ).toEqual([
      { kind: 'removed', startDate: '2026-01-01', endDate: FOREVER, names: ['Allen', 'Barber'] },
      { kind: 'added', startDate: '2026-01-01', endDate: FOREVER, names: ['Dawson'] },
    ]);
  });

  test('given a name back for a year then removed again then it has a span for each time', () => {
    expect(
      spansOf([
        { startDate: '2026-01-01', endDate: '2026-12-31', value: ['Barber', 'Chase'] },
        { startDate: '2028-01-01', endDate: FOREVER, value: ['Barber', 'Chase'] },
      ])
    ).toEqual([
      { kind: 'removed', startDate: '2026-01-01', endDate: '2026-12-31', names: ['Allen'] },
      { kind: 'removed', startDate: '2028-01-01', endDate: FOREVER, names: ['Allen'] },
    ]);
  });

  test('given the law changes another name then a removed name keeps one span through it', () => {
    expect(
      spansOf([{ startDate: '2026-01-01', endDate: FOREVER, value: ['Barber', 'Chase'] }], {
        '2020-01-01': COUNTIES,
        '2029-01-01': ['Allen', 'Barber'],
      })
    ).toEqual([
      { kind: 'removed', startDate: '2026-01-01', endDate: FOREVER, names: ['Allen'] },
      { kind: 'added', startDate: '2029-01-01', endDate: FOREVER, names: ['Chase'] },
    ]);
  });

  test('given a list that holds a name twice then its span names it once', () => {
    expect(
      spansOf([{ startDate: '2026-01-01', endDate: FOREVER, value: ['Barber'] }], {
        '2020-01-01': ['Allen', 'Barber', 'Allen'],
      })
    ).toEqual([{ kind: 'removed', startDate: '2026-01-01', endDate: FOREVER, names: ['Allen'] }]);
  });
});

describe('namesInLists', () => {
  test('given several lists then every name comes once, in the order first seen', () => {
    expect(namesInLists(['ssi', 'tanf'], ['tanf', 'state_program'], ['ssi'])).toEqual([
      'ssi',
      'tanf',
      'state_program',
    ]);
  });

  test('given values that are not lists of names then they add nothing', () => {
    expect(namesInLists(2000, undefined, null, [1, 2], ['ssi'])).toEqual(['ssi']);
  });

  test('given a list holds a name twice then it comes as often as the list holding it most', () => {
    expect(namesInLists(['door', 'heat_pump'], ['heat_pump', 'door', 'heat_pump'])).toEqual([
      'door',
      'heat_pump',
      'heat_pump',
    ]);
  });
});

describe('nameListOrigin', () => {
  test('given one value then it holds for every date', () => {
    const origin = nameListOrigin({ value: ['ssi', 'tanf'] });

    expect(origin).toEqual([
      { startDate: '0001-01-01', endDate: '2100-12-31', value: ['ssi', 'tanf'] },
    ]);
    expect(nameListOriginAt(origin, '1990-01-01')).toEqual(['ssi', 'tanf']);
  });

  test("given dated lists then each date reads its own list, and the names are every list's", () => {
    const origin = nameListOrigin({
      value: ['door', 'heat_pump'],
      intervals: [
        { startDate: '2026-01-01', endDate: '2026-12-31', value: ['door', 'heat_pump'] },
        {
          startDate: '2027-01-01',
          endDate: '2100-12-31',
          value: ['door', 'heat_pump', 'heat_pump'],
        },
      ],
    });

    expect(nameListOriginAt(origin, '2026-06-01')).toEqual(['door', 'heat_pump']);
    expect(nameListOriginAt(origin, '2027-01-01')).toEqual(['door', 'heat_pump', 'heat_pump']);
    expect(nameListOriginAt(origin, '2025-01-01')).toBeUndefined();
    expect(nameListOriginNames(origin)).toEqual(['door', 'heat_pump', 'heat_pump']);
  });

  test('given no list of names then there is no origin', () => {
    expect(nameListOrigin({ value: 3000 })).toBeUndefined();
    expect(nameListOriginAt(undefined, '2026-01-01')).toBeUndefined();
  });
});
