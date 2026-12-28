import { describe, expect, test } from 'vitest';
import {
  hasParameterDependencies,
  loadParameterDependencies,
  normalizeParameterPath,
  ParameterDependencyMap,
  readersOfPath,
  variablesReachedByPaths,
} from '@/libs/flagship/parameterDependencies';
import {
  CTC_AMOUNT_FOLDER_PATH,
  CTC_BASE_AMOUNT_PATH,
  CTC_FULLY_REFUNDABLE_PATH,
  mockParameterDependencyMap as map,
  OLD_UK_NATIONAL_INSURANCE_PATHS,
  SNAP_STANDARD_DEDUCTION_PATH,
  STANDARD_DEDUCTION_PATH,
  UK_ABOLITION_SWITCH_PATH,
  UK_DISABILITY_THRESHOLD_PATHS,
  UK_NATIONAL_INSURANCE_SCALE_PATHS,
  UK_PARAMETERS_READ_THROUGH_THE_SYSTEM,
  UK_UC_HEALTH_ELEMENT_PATHS,
  UNTRACED_BRACKET_PATH,
} from '@/tests/fixtures/libs/flagship/parameterDependenciesMocks';

describe('normalizeParameterPath', () => {
  test('given a bracket path then it cuts at the first index', () => {
    expect(normalizeParameterPath(CTC_BASE_AMOUNT_PATH)).toBe('gov.irs.credits.ctc.amount.base');
  });

  test('given a plain path then it is unchanged', () => {
    expect(normalizeParameterPath(SNAP_STANDARD_DEDUCTION_PATH)).toBe(SNAP_STANDARD_DEDUCTION_PATH);
  });
});

describe('readersOfPath', () => {
  test('given a bracket leaf then the scale node readers return', () => {
    expect(readersOfPath(CTC_BASE_AMOUNT_PATH, map)).toEqual(['ctc_child_individual_maximum']);
  });

  test('given a folder path then readers of every descendant return', () => {
    expect(readersOfPath(CTC_AMOUNT_FOLDER_PATH, map)).toEqual([
      'ctc_adult_individual_maximum',
      'ctc_child_individual_maximum',
    ]);
  });

  test('given the most specific ancestor then it wins over shorter ones', () => {
    const nested: ParameterDependencyMap = {
      ...map,
      readers: { 'gov.a': ['broad'], 'gov.a.b': ['narrow'] },
    };
    expect(readersOfPath('gov.a.b.c', nested)).toEqual(['narrow']);
  });

  test('given an unknown path then nothing returns', () => {
    expect(readersOfPath(UNTRACED_BRACKET_PATH, map)).toEqual([]);
  });
});

describe('variablesReachedByPaths', () => {
  test('given a CTC amount path then the walk reaches ctc and refundable_ctc with depths', () => {
    const reached = variablesReachedByPaths([CTC_BASE_AMOUNT_PATH], map);
    expect(reached).toEqual([
      { variable: 'ctc_child_individual_maximum', depth: 0, via: CTC_BASE_AMOUNT_PATH },
      { variable: 'ctc_individual_maximum', depth: 1, via: 'ctc_child_individual_maximum' },
      { variable: 'ctc_maximum', depth: 2, via: 'ctc_individual_maximum' },
      { variable: 'ctc', depth: 3, via: 'ctc_maximum' },
      { variable: 'refundable_ctc', depth: 3, via: 'ctc_maximum' },
      { variable: 'income_tax', depth: 4, via: 'ctc' },
      { variable: 'household_net_income', depth: 5, via: 'income_tax' },
    ]);
  });

  test('given a max depth then deeper variables are cut', () => {
    const reached = variablesReachedByPaths([CTC_BASE_AMOUNT_PATH], map, 2);
    expect(reached.map((r) => r.variable)).toEqual([
      'ctc_child_individual_maximum',
      'ctc_individual_maximum',
      'ctc_maximum',
    ]);
  });

  test('given two paths reaching the same variable then it keeps the shortest depth', () => {
    const reached = variablesReachedByPaths([CTC_BASE_AMOUNT_PATH, CTC_FULLY_REFUNDABLE_PATH], map);
    expect(reached.find((r) => r.variable === 'refundable_ctc')).toEqual({
      variable: 'refundable_ctc',
      depth: 0,
      via: CTC_FULLY_REFUNDABLE_PATH,
    });
  });

  test('given unrelated paths then nothing is reached', () => {
    expect(variablesReachedByPaths([STANDARD_DEDUCTION_PATH], map)).toEqual([]);
  });
});

describe('each country has its own traced map', () => {
  test.each(['us', 'uk'])('given %s then it has a traced map', (countryId) => {
    expect(hasParameterDependencies(countryId)).toBe(true);
  });

  test('given a country without a traced model then it has none', () => {
    expect(hasParameterDependencies('ca')).toBe(false);
  });

  test("given a name an object inherits then it is not a country's map", async () => {
    expect(hasParameterDependencies('constructor')).toBe(false);
    await expect(loadParameterDependencies('constructor')).rejects.toThrow(
      'No traced parameter map for constructor.'
    );
  });

  test("given the UK then the map is traced from policyengine-uk, with the UK's parameters", async () => {
    const map = await loadParameterDependencies('uk');

    expect(map.model.package).toBe('policyengine-uk');
    expect(readersOfPath('gov.dwp.universal_credit.elements.child.amount', map)).toContain(
      'uc_individual_child_element'
    );
  });

  test('given the UK then National Insurance is listed by its scales', async () => {
    const { readers } = await loadParameterDependencies('uk');

    for (const scalePath of UK_NATIONAL_INSURANCE_SCALE_PATHS) {
      expect(readers[scalePath] ?? [], scalePath).not.toEqual([]);
    }
    expect(OLD_UK_NATIONAL_INSURANCE_PATHS.filter((oldPath) => oldPath in readers)).toEqual([]);
  });

  test('given the UK then few folders are listed', async () => {
    const paths = Object.keys((await loadParameterDependencies('uk')).readers);

    const folders = paths.filter((path) => paths.some((other) => other.startsWith(`${path}.`)));

    expect(folders.length, folders.join(', ')).toBeLessThan(10);
  });

  test('given the UK then parameters read through the tax-benefit system have readers', async () => {
    const map = await loadParameterDependencies('uk');

    for (const path of UK_PARAMETERS_READ_THROUGH_THE_SYSTEM) {
      expect(readersOfPath(path, map), path).not.toEqual([]);
    }
  });

  test('given the UK then every amount of the Universal Credit health element has a reader', async () => {
    const map = await loadParameterDependencies('uk');

    for (const path of UK_UC_HEALTH_ELEMENT_PATHS) {
      expect(readersOfPath(path, map), path).toContain('uc_LCWRA_element');
    }
  });

  test('given the UK then the input that chooses the new-claimant health element leads to it', async () => {
    const { consumers } = await loadParameterDependencies('uk');

    expect(consumers.uc_receives_new_claimant_health_element ?? []).toContain('uc_LCWRA_element');
  });

  test('given the UK then the disability points thresholds have readers', async () => {
    const map = await loadParameterDependencies('uk');

    for (const path of UK_DISABILITY_THRESHOLD_PATHS) {
      expect(readersOfPath(path, map), path).not.toEqual([]);
    }
  });

  test('given the UK then abolishing a variable reaches no reader', async () => {
    const map = await loadParameterDependencies('uk');

    expect(readersOfPath(UK_ABOLITION_SWITCH_PATH, map)).toEqual([]);
  });

  test('given the US then the map is traced from policyengine-us, as the validation surfaces read it', async () => {
    expect((await loadParameterDependencies('us')).model.package).toBe('policyengine-us');
  });

  test('given no country then no map loads, so no caller is given the US map by default', async () => {
    // @ts-expect-error Every caller names its country.
    await expect(loadParameterDependencies()).rejects.toThrow(
      'No traced parameter map for undefined.'
    );
  });
});
