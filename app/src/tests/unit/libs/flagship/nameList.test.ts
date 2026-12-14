import { describe, expect, test } from 'vitest';
import {
  canEmptyNameList,
  checkedNameList,
  lockedNameListItems,
  nameListOptions,
  nameListTemplate,
  namesInLists,
  provisionListNames,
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

describe('nameListTemplate & checkedNameList', () => {
  test('given names ticked in any order then the value follows the options order', () => {
    expect(checkedNameList(SNAP_PROGRAMS, new Set(['tanf', 'ssi']))).toEqual(['ssi', 'tanf']);
  });

  test("given every current-law name ticked then the value is current law's list exactly", () => {
    expect(checkedNameList(SNAP_PROGRAMS, new Set([...SNAP_PROGRAMS].reverse()))).toEqual(
      SNAP_PROGRAMS
    );
  });

  test('given current law has duplicate occurrences then unticking another name preserves them', () => {
    const credits = ['heat_pump', 'door', 'heat_pump', 'window'];
    const template = nameListTemplate(credits, credits, credits);

    expect(nameListOptions(credits, credits)).toEqual(['heat_pump', 'door', 'window']);
    expect(checkedNameList(template, new Set(['heat_pump', 'door']), credits)).toEqual([
      'heat_pump',
      'door',
      'heat_pump',
    ]);
  });

  test('given a saved value has more occurrences than current law then unticking another name preserves them', () => {
    const currentLaw = ['door', 'fan', 'window'];
    const saved = ['door', 'fan', 'fan', 'window'];
    const template = nameListTemplate(saved, currentLaw, currentLaw);

    expect(checkedNameList(template, new Set(['fan', 'window']), saved)).toEqual([
      'fan',
      'fan',
      'window',
    ]);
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

describe('provisionListNames', () => {
  test('given kept names, a value and dated values then it has every name each held', () => {
    expect(
      provisionListNames({
        listNames: ['ssi', 'state_program'],
        value: ['ssi', 'tanf'],
        intervals: [{ value: ['tanf', 'heat_pump', 'heat_pump'] }],
      })
    ).toEqual(['ssi', 'state_program', 'tanf', 'heat_pump', 'heat_pump']);
  });
});
