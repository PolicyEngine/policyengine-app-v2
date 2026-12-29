import { describe, expect, test } from 'vitest';
import { FOREVER } from '@/constants';
import { provisionAdjusts } from '@/libs/draftReform';
import {
  alreadyGrows,
  canGrow,
  defaultRounding,
  grownIntervals,
  growthIndexPaths,
  growthOf,
  growthOptions,
  growthTiming,
  indexNames,
  roundValue,
  valuesByYear,
} from '@/libs/flagship/uprating';
import {
  CPI_INDEXING,
  CPI_U_PATH,
  HELD_IN_2028,
  INDEXED_CHANGE,
  INDEXED_CHANGE_BY_YEAR,
  INDEXED_POLICY_METADATA,
  METADATA_WITHOUT_INDEX,
  RESUMED_CHANGE,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';
import { ParameterMetadata, ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

const param = (unit: string, values: Record<string, number>) =>
  ({ parameter: 'gov.x', label: 'x', type: 'parameter', unit, values }) as ParameterMetadata;

const INDEXED_VALUES = { '2026-01-01': 16100, '2027-01-01': 16500, '2028-01-01': 16950 };
const INDEXED = param('currency-USD', INDEXED_VALUES);
const SCHEDULED = param('currency-USD', { '2025-01-01': 2000, '2028-01-01': 2500 });
const PARAMETERS: ParameterMetadataCollection = {
  'gov.bls.cpi.cpi_u': param('currency-USD', {
    '2026-01-01': 100,
    '2027-01-01': 103,
    '2028-01-01': 106.09,
  }),
};

describe('who can grow', () => {
  test('given money then yes; rates, switches, ages and counts no', () => {
    expect(canGrow(param('currency-USD', {}))).toBe(true);
    expect(canGrow(param('currency-GBP', {}))).toBe(true);
    for (const unit of ['/1', 'bool', 'year', 'child', 'person']) {
      expect(canGrow(param(unit, {}))).toBe(false);
    }
  });

  test('given projections for the years ahead then current law already grows it', () => {
    expect(alreadyGrows(INDEXED)).toBe(false); // two years ahead of 2026 is not enough
    expect(alreadyGrows(param('currency-USD', { ...INDEXED_VALUES, '2029-01-01': 17400 }))).toBe(
      true
    );
    expect(alreadyGrows(SCHEDULED)).toBe(false);
  });
});

describe('growthOptions', () => {
  test('given no money among the parameters then there is nothing to offer', () => {
    expect(growthOptions('us', [param('/1', {})], PARAMETERS)).toEqual([]);
  });

  test('given money then hold, and the indexes the metadata carries', () => {
    expect(growthOptions('us', [SCHEDULED], PARAMETERS).map((option) => option.label)).toEqual([
      'None',
      'CPI-U',
    ]);
  });

  test.each(['us', 'uk'])('given %s then every way of indexing says what it is', (countryId) => {
    // Given: an amount current law indexes, and every index the country offers
    const currentLaw = param('currency-USD', { ...INDEXED_VALUES, '2029-01-01': 17400 });
    const paths = growthIndexPaths(countryId);
    const parameters = Object.fromEntries(paths.map((path) => [path, SCHEDULED]));

    // When
    const options = growthOptions(countryId, [currentLaw], parameters);

    // Then
    expect(options).toHaveLength(paths.length + 2);
    expect(options.filter((option) => !option.explanation)).toEqual([]);
  });
});

describe('grownIntervals', () => {
  test('given an index then each later year scales with it, the last held on', () => {
    expect(grownIntervals(1000, 2026, 2028, 'gov.bls.cpi.cpi_u', SCHEDULED, PARAMETERS)).toEqual([
      { startDate: '2026-01-01', endDate: '2026-12-31', value: 1000 },
      { startDate: '2027-01-01', endDate: '2027-12-31', value: 1030 },
      { startDate: '2028-01-01', endDate: FOREVER, value: 1061 },
    ]);
  });

  test('given current law then the new value follows its projected growth', () => {
    const intervals = grownIntervals(18000, 2026, 2028, 'current_law', INDEXED, PARAMETERS);

    expect(intervals.map((interval) => interval.value)).toEqual([18000, 18447, 18950]);
  });

  test('given fixed then one value from the year on', () => {
    expect(grownIntervals(18000, 2026, 2028, 'fixed', INDEXED, PARAMETERS)).toEqual([
      { startDate: '2026-01-01', endDate: FOREVER, value: 18000 },
    ]);
  });
});

describe('growthOptions with an index the menu does not offer', () => {
  const OTHER_INDEX = 'gov.example.index';
  const withOtherIndex = {
    ...PARAMETERS,
    [OTHER_INDEX]: { ...param('/1', { '2026-01-01': 1 }), label: 'Example index' },
  };
  const labels = (chosen: string, parameters: ParameterMetadataCollection = withOtherIndex) =>
    growthOptions('us', [SCHEDULED], parameters, chosen).map((option) => option.label);

  test('given a change that grows with one then the menu lists it too, by its name', () => {
    expect(labels(OTHER_INDEX)).toEqual(['None', 'CPI-U', 'Example index']);
    expect(labels(OTHER_INDEX, PARAMETERS)).toEqual(['None', 'CPI-U', OTHER_INDEX]);
  });

  test("given a change that grows at current law's rate, where current law does not grow, then the menu lists it", () => {
    expect(labels('current_law')).toEqual(['None', 'CPI-U', "Current law's rate"]);
  });

  test('given a change that grows with an offered index then the menu is the usual one', () => {
    expect(labels('gov.bls.cpi.cpi_u')).toEqual(['None', 'CPI-U']);
  });
});

describe('indexNames', () => {
  test.each([
    ['one the menu offers', 'gov.bls.cpi.cpi_u', ['CPI-U']],
    ["current law's own growth", 'current_law', ["Current law's rate"]],
    ['a value that holds', 'fixed', []],
    ['no growth', undefined, []],
    ['one the menu does not offer', 'gov.other.index', ['Other index']],
    ['one whose name is not loaded', 'gov.unloaded.index', ['gov.unloaded.index']],
  ])('given %s then it says what the value grows with', (_index, growth, expected) => {
    const parameters = {
      'gov.other.index': { ...param('index', {}), label: 'Other index' },
    } as unknown as ParameterMetadataCollection;

    expect(indexNames(growth, 'us', parameters)).toEqual(expected);
  });
});

describe('roundValue as core rounds', () => {
  test('given a multiple finer than a cent then the value keeps its decimals', () => {
    expect(roundValue(0.12345, { roundTo: 0.001, round: 'nearest' })).toBe(0.123);
  });

  test('given a half that a float puts just below one then it still rounds up', () => {
    // 1.005 ÷ 0.01 is 100.49999999999999 in a float.
    expect(roundValue(1.005, { roundTo: 0.01, round: 'nearest' })).toBe(1.01);
  });
});

describe('valuesByYear', () => {
  const yearly = (change = {}, parameters = INDEXED_POLICY_METADATA) =>
    valuesByYear(STANDARD_DEDUCTION_PATH, [{ ...INDEXED_CHANGE, ...change }], parameters, 'us');

  test('given an indexed change then it has the value core gives each year', () => {
    expect(yearly()).toEqual(INDEXED_CHANGE_BY_YEAR);
  });

  test('given changes that are not indexed then they stay as they are', () => {
    const plain = [{ startDate: '2026-01-01', endDate: FOREVER, value: 18000 }];

    expect(valuesByYear(STANDARD_DEDUCTION_PATH, plain, INDEXED_POLICY_METADATA, 'us')).toEqual(
      plain
    );
  });

  test('given a change within a year and an end then it keeps its own first and last day', () => {
    expect(yearly({ startDate: '2026-07-01', endDate: '2028-06-30' })).toEqual([
      { startDate: '2026-07-01', endDate: '2027-12-31', value: 18000 },
      { startDate: '2028-01-01', endDate: '2028-06-30', value: 19050 },
    ]);
  });

  test('given a later value then it replaces the years of the indexed one that it covers', () => {
    const later = { startDate: '2028-01-01', endDate: '2028-12-31', value: 30000 };

    expect(
      valuesByYear(STANDARD_DEDUCTION_PATH, [INDEXED_CHANGE, later], INDEXED_POLICY_METADATA, 'us')
    ).toEqual([INDEXED_CHANGE_BY_YEAR[0], later, INDEXED_CHANGE_BY_YEAR[2]]);
  });

  test('given a value inside its dates and an index whose values are not loaded then every value stays as stored', () => {
    const stored = [INDEXED_CHANGE, HELD_IN_2028];

    expect(valuesByYear(STANDARD_DEDUCTION_PATH, stored, METADATA_WITHOUT_INDEX, 'us')).toEqual(
      stored
    );
  });

  test.each([
    ['in a year the index grows', '2029-01-01', 19800],
    ['within a year', '2028-07-01', 19050],
    ["after the index's last year", '2032-01-01', 19800],
  ])(
    'given a part that resumes %s then it starts at the value it had grown to',
    (_when, startDate, value) => {
      const [first] = valuesByYear(
        STANDARD_DEDUCTION_PATH,
        [{ ...RESUMED_CHANGE, startDate }],
        INDEXED_POLICY_METADATA,
        'us'
      );

      expect(first).toMatchObject({ startDate, value });
    }
  );

  test("given a part that resumes and first grew in the index's last year then it starts at the value it had grown to", () => {
    const grewIn2029 = {
      ...RESUMED_CHANGE,
      startDate: '2032-01-01',
      indexing: {
        ...CPI_INDEXING,
        grow_from: { base: { period: 2026, value: 18000, first_year: 2029 } },
      },
    };

    expect(
      valuesByYear(STANDARD_DEDUCTION_PATH, [grewIn2029], INDEXED_POLICY_METADATA, 'us')
    ).toEqual([{ startDate: '2032-01-01', endDate: FOREVER, value: 19800 }]);
  });

  test('given a year in which the index has no value then the value of the year before holds', () => {
    const cpi = INDEXED_POLICY_METADATA[CPI_U_PATH];
    const missingIn2029 = {
      ...INDEXED_POLICY_METADATA,
      [CPI_U_PATH]: { ...cpi, values: { ...cpi.values, '2029-01-01': null } },
    } as unknown as ParameterMetadataCollection;

    expect(yearly({}, missingIn2029)).toEqual([
      INDEXED_CHANGE_BY_YEAR[0],
      { startDate: '2028-01-01', endDate: FOREVER, value: 19050 },
    ]);
  });

  test("given no index and no timing then it grows at current law's rate from its own year", () => {
    // 18,000 × 16,500 ÷ 16,100 = 18,447.2; × 16,950 = 18,950.3; × 17,400 = 19,453.4
    expect(
      yearly({ indexing: { rounding: { type: 'nearest', interval: 1 } } }).map(
        (interval) => interval.value
      )
    ).toEqual([18000, 18447, 18950, 19453]);
  });

  test("given a UK change then the index is read on 30 April, as core's UK example is", () => {
    const allowance = 'gov.dwp.example.amount';
    const priceIndex = 'gov.economic_assumptions.indices.obr.consumer_price_index';

    expect(
      valuesByYear(
        allowance,
        [
          {
            startDate: '2026-01-01',
            endDate: FOREVER,
            value: 1040,
            indexing: {
              index: { parameter: priceIndex },
              grow_from: { base: { period: 2026, first_year: 2027 } },
              rounding: { type: 'nearest', interval: 1 },
            },
          },
        ],
        {
          [allowance]: param('currency-GBP', { '2026-04-01': 1000 }),
          [priceIndex]: param('/1', {
            '2026-01-01': 100,
            '2026-04-06': 104,
            '2027-04-06': 107,
            '2028-04-06': 109,
          }),
        },
        'uk'
      ).map((interval) => interval.value)
    ).toEqual([1040, 1070, 1090]);
  });

  test('given an index whose values are not loaded then the change stays indexed, not held fixed', () => {
    const { [CPI_U_PATH]: _index, ...withoutIndex } = INDEXED_POLICY_METADATA;

    expect(yearly({}, withoutIndex)).toEqual([{ ...INDEXED_CHANGE, indexing: CPI_INDEXING }]);
  });
});

describe('grownIntervals past the last modelled year', () => {
  // Current law projects the amount to 2031, past the model's last year (2028).
  const LONG_VALUES = {
    '2026-01-01': 1700,
    '2027-01-01': 1800,
    '2029-01-01': 1900,
    '2030-01-01': 2000,
    '2031-01-01': 2100,
  };
  const LONG = param('currency-USD', LONG_VALUES);
  const BY_HUNDREDS = { roundTo: 100, round: 'down' as const };

  test('given a series that runs past the last modelled year then the value grows to its end', () => {
    const intervals = grownIntervals(
      3400,
      2026,
      2028,
      'current_law',
      LONG,
      PARAMETERS,
      growthTiming(2026),
      BY_HUNDREDS
    );

    // A budget window can reach past 2028: those years grow too, not hold.
    expect(intervals.at(-1)).toEqual({ startDate: '2031-01-01', endDate: FOREVER, value: 4200 });
  });

  test("given current law's rate on current law's own value then it is current law in every year", () => {
    // Set from 2029, after the model's last year, at current law's $1,900.
    const intervals = grownIntervals(
      1900,
      2029,
      2028,
      'current_law',
      LONG,
      PARAMETERS,
      growthTiming(2029),
      BY_HUNDREDS
    );

    expect(provisionAdjusts({ value: 1900, baselineValue: 1900, intervals }, LONG_VALUES)).toBe(
      false
    );
  });
});

describe('growthOf', () => {
  const indexed = param('currency-USD', { ...INDEXED_VALUES, '2029-01-01': 17400 });

  test('given a new value on an amount current law indexes then none, until Indexed is chosen', () => {
    expect(growthOf(undefined, indexed)).toBe('fixed');
    expect(growthOf({ value: 17400, baselineValue: 17400 }, indexed)).toBe('fixed');
  });

  test('given an amount current law holds then none', () => {
    expect(growthOf(undefined, SCHEDULED)).toBe('fixed');
  });

  test('given a value set before indexing existed then none, the fixed value it holds', () => {
    expect(growthOf({ value: 18000, baselineValue: 16100 }, indexed)).toBe('fixed');
  });

  test('given a chosen indexing then it holds; a rate is never indexed', () => {
    expect(growthOf({ growth: 'gov.bls.cpi.cpi_u', value: 1, baselineValue: 1 }, indexed)).toBe(
      'gov.bls.cpi.cpi_u'
    );
    expect(
      growthOf({ growth: 'gov.bls.cpi.cpi_u', value: 1, baselineValue: 1 }, param('/1', {}))
    ).toBe('fixed');
  });

  test("given an indexed amount then current law's rate is on offer", () => {
    expect(growthOptions('us', [indexed], PARAMETERS).map((option) => option.label)).toEqual([
      'None',
      "Current law's rate",
      'CPI-U',
    ]);
  });
});

describe('growth timing', () => {
  const CPI = 'gov.bls.cpi.cpi_u';

  test('given no choice then it moves the year after it is set, from that year', () => {
    expect(growthTiming(2026)).toEqual({ start: 2027, base: 2026 });
  });

  test('given a start before the value moves then it waits until the year after', () => {
    expect(growthTiming(2026, { start: 2025, base: 2020 })).toEqual({ start: 2027, base: 2020 });
    expect(growthTiming(2026, { start: 2028, base: 2030 })).toEqual({ start: 2028, base: 2027 });
  });

  test('given a later start then the amount holds until it', () => {
    const values = grownIntervals(1000, 2026, 2028, CPI, SCHEDULED, PARAMETERS, {
      start: 2028,
      base: 2026,
    }).map((interval) => interval.value);

    expect(values).toEqual([1000, 1000, 1061]);
  });

  test('given an earlier base year then the first growth carries the years since it', () => {
    const values = grownIntervals(1000, 2027, 2028, CPI, SCHEDULED, PARAMETERS, {
      start: 2028,
      base: 2026,
    }).map((interval) => interval.value);

    // 2028 is 106.09 over the 2026 base of 100: two years of growth at once.
    expect(values).toEqual([1000, 1061]);
  });
});

describe('rounding', () => {
  test('given a step and a direction then values land on its multiples', () => {
    expect(roundValue(17437, { roundTo: 50, round: 'down' })).toBe(17400);
    expect(roundValue(17437, { roundTo: 50, round: 'nearest' })).toBe(17450);
    expect(roundValue(17401, { roundTo: 50, round: 'up' })).toBe(17450);
    expect(roundValue(17400, { roundTo: 50, round: 'down' })).toBe(17400);
    expect(roundValue(12.346, { roundTo: 0.01, round: 'nearest' })).toBe(12.35);
  });

  test('given an amount current law indexes then the step its projections land on, rounded down', () => {
    const indexed = param('currency-USD', {
      '2026-01-01': 16100,
      '2027-01-01': 16550,
      '2028-01-01': 16950,
      '2029-01-01': 17400,
    });

    expect(defaultRounding(indexed)).toEqual({ roundTo: 50, round: 'down' });
  });

  test('given an amount current law holds then whole units, or cents for cents', () => {
    expect(defaultRounding(SCHEDULED, 2500)).toEqual({ roundTo: 1, round: 'nearest' });
    expect(defaultRounding(SCHEDULED, 2.75)).toEqual({ roundTo: 0.01, round: 'nearest' });
  });

  test('given a rounding then the grown years round, the amount itself does not', () => {
    const values = grownIntervals(
      1005,
      2026,
      2027,
      'gov.bls.cpi.cpi_u',
      SCHEDULED,
      PARAMETERS,
      growthTiming(2026),
      { roundTo: 100, round: 'down' }
    ).map((interval) => interval.value);

    // The index runs to 2028, so the value grows to then, past the model's 2027.
    expect(values).toEqual([1005, 1000, 1000]);
  });
});
