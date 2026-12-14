import fc from 'fast-check';
import { describe, expect, test } from 'vitest';
import {
  canEmptyNameList,
  checkedNameList,
  lockedNameListItems,
  mergeNameLists,
  nameListOptions,
  nameListOrigin,
  nameListOriginAt,
  nameListOriginNames,
  namesInLists,
} from '@/libs/flagship/nameList';

/** SNAP's categorical eligibility programs, as current law lists them. */
const SNAP_PROGRAMS = ['ssi', 'is_tanf_non_cash_eligible', 'tanf'];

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
    const locked = lockedNameListItems(new Set(['ssi', 'tanf']), {
      parameter: 'gov.usda.snap.categorical_eligibility',
      values: { '2009-01-01': SNAP_PROGRAMS },
    });

    expect(locked.has('tanf')).toBe(true);
    expect(locked.has('ssi')).toBe(false);
  });

  test('given SNAP categorical eligibility with all three checked then nothing is locked', () => {
    const locked = lockedNameListItems(new Set(SNAP_PROGRAMS), {
      parameter: 'gov.usda.snap.categorical_eligibility',
      values: { '2009-01-01': SNAP_PROGRAMS },
    });

    expect(locked.size).toBe(0);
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
