import { FOREVER } from '@/constants';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { Parameter } from '@/types/subIngredients/parameter';
import type { ValueIndexing, ValueInterval } from '@/types/subIngredients/valueInterval';

export const STANDARD_DEDUCTION_PATH = 'gov.irs.deductions.standard.amount.SINGLE';
export const CPI_U_PATH = 'gov.bls.cpi.cpi_u';

/** The standard deduction as current law indexes it, and CPI-U, each a round number to grow by. */
export const INDEXED_POLICY_METADATA = {
  [STANDARD_DEDUCTION_PATH]: {
    type: 'parameter',
    parameter: STANDARD_DEDUCTION_PATH,
    label: 'Standard deduction (Single)',
    unit: 'currency-USD',
    values: {
      '2025-01-01': 15750,
      '2026-01-01': 16100,
      '2027-01-01': 16500,
      '2028-01-01': 16950,
      '2029-01-01': 17400,
    },
  },
  [CPI_U_PATH]: {
    type: 'parameter',
    parameter: CPI_U_PATH,
    label: 'CPI-U',
    unit: null,
    values: { '2026-01-01': 100, '2027-01-01': 103, '2028-01-01': 106.09, '2029-01-01': 110 },
  },
} as unknown as ParameterMetadataCollection;

const { [CPI_U_PATH]: _index, ...withoutIndex } = INDEXED_POLICY_METADATA;
/** The same parameters where CPI-U's values are not loaded. */
export const METADATA_WITHOUT_INDEX: ParameterMetadataCollection = withoutIndex;

/** $18,000 held in 2026 and 2027, then grown with CPI-U from its 2026 level, down to $50. */
export const CPI_INDEXING: ValueIndexing = {
  index: { parameter: CPI_U_PATH },
  grow_from: { base: { period: 2026, first_year: 2028 } },
  rounding: { type: 'downwards', interval: 50 },
};

/** CPI_INDEXING as Build names its settings. */
export const CPI_GROWTH_SETTINGS = {
  growth: CPI_U_PATH,
  growthBase: 2026,
  growthStart: 2028,
  growthRoundTo: 50,
  growthRound: 'down',
};

/** The change as API v1 stores it: no end, and one value with its indexing. */
export const INDEXED_POLICY_JSON = {
  [STANDARD_DEDUCTION_PATH]: {
    '2026-01-01.onward': { value: 18000, indexing: CPI_INDEXING },
  },
};

/** The change as the app keeps it. */
export const INDEXED_CHANGE: ValueInterval = {
  startDate: '2026-01-01',
  endDate: FOREVER,
  value: 18000,
  indexing: CPI_INDEXING,
};

export const INDEXED_PARAMETERS: Parameter[] = [
  { name: STANDARD_DEDUCTION_PATH, values: [INDEXED_CHANGE] },
];

/** $20,000 for 2028 only: a value inside INDEXED_CHANGE's dates. */
export const HELD_IN_2028: ValueInterval = {
  startDate: '2028-01-01',
  endDate: '2028-12-31',
  value: 20000,
};

/**
 * INDEXED_CHANGE from 2029, after HELD_IN_2028, as core writes the part of an
 * indexed value that resumes (`separate_overlapping_changes`): `value` is the
 * amount it has grown from since 2026, not its value in 2029.
 */
export const RESUMED_CHANGE: ValueInterval = {
  startDate: '2029-01-01',
  endDate: FOREVER,
  value: 18000,
  indexing: {
    ...CPI_INDEXING,
    grow_from: { base: { period: 2026, value: 18000, first_year: 2028 } },
  },
};

/** INDEXED_CHANGE and HELD_IN_2028 as stored: ranges that don't overlap. */
export const INTERRUPTED_POLICY_JSON = {
  [STANDARD_DEDUCTION_PATH]: {
    '2026-01-01.2027-12-31': { value: 18000, indexing: CPI_INDEXING },
    '2028-01-01.2028-12-31': 20000,
    '2029-01-01.onward': { value: 18000, indexing: RESUMED_CHANGE.indexing },
  },
};

/** The values core gives that policy. */
export const INTERRUPTED_CHANGE_BY_YEAR: ValueInterval[] = [
  { startDate: '2026-01-01', endDate: '2027-12-31', value: 18000 },
  HELD_IN_2028,
  { startDate: '2029-01-01', endDate: FOREVER, value: 19800 },
];

/**
 * The value core gives INDEXED_CHANGE each year: 18,000 × 106.09 ÷ 100, then
 * × 110 ÷ 100, down to $50. Years with the same value share one interval, as
 * Build writes them.
 */
export const INDEXED_CHANGE_BY_YEAR: ValueInterval[] = [
  { startDate: '2026-01-01', endDate: '2027-12-31', value: 18000 },
  { startDate: '2028-01-01', endDate: '2028-12-31', value: 19050 },
  { startDate: '2029-01-01', endDate: FOREVER, value: 19800 },
];
