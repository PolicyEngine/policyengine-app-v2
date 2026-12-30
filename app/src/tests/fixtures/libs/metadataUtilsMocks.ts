import { transformMetadataPayload } from '@/libs/metadataUtils';
import metadataReducer, { fetchMetadataThunk } from '@/reducers/metadataReducer';
import type { RootState } from '@/store';
import type { MetadataApiPayload } from '@/types/metadata';
import { US_REGION_TYPES } from '@/types/regionTypes';

export const TEST_FIELD_NAMES = {
  STATE_NAME: 'state_name',
  REGION: 'region',
  AGE: 'age',
  EMPLOYMENT_INCOME: 'employment_income',
  BRMA: 'brma',
  LOCAL_AUTHORITY: 'local_authority',
  HOUSEHOLD_INCOME: 'household_income',
} as const;

export const EXPECTED_LABELS = {
  STATE: 'State',
  REGION: 'Region',
  AGE: 'Age',
  EMPLOYMENT_INCOME: 'Employment income',
  BRMA: 'Broad Rental Market Area',
  LOCAL_AUTHORITY: 'Local authority',
  HOUSEHOLD_INCOME: 'Household income',
} as const;

export const TEST_TIME_PERIOD_YEARS = {
  THROUGH_2036: [2036, 2035, 2024],
  // The US API's years today: 2024 to 2035, newest first
  US_THROUGH_2035: [2035, 2034, 2024],
  // The UK API's years today: 2024 to 2032
  UK_2024_TO_2032: [2024, 2025, 2032],
  NONE: [],
} as const;

export const EXPECTED_DATE_RANGES = {
  THROUGH_2036: { minDate: '2024-01-01', maxDate: '2036-12-31' },
  US_THROUGH_2035: { minDate: '2024-01-01', maxDate: '2035-12-31' },
  UK_2024_TO_2032: { minDate: '2024-01-01', maxDate: '2032-12-31' },
  FALLBACK: { minDate: '2024-01-01', maxDate: '2036-12-31' },
} as const;

export const mockMetadataPayload = (overrides?: any): MetadataApiPayload => ({
  status: 'ok',
  message: 'Success',
  result: {
    variables: {
      age: { label: 'Age' },
      state_name: {
        label: 'State',
        possibleValues: [
          { value: 'CA', label: 'California' },
          { value: 'NY', label: 'New York' },
        ],
      },
      region: {
        label: 'Region',
        possibleValues: [
          { value: 'NORTH_EAST', label: 'North East' },
          { value: 'SOUTH', label: 'South' },
        ],
      },
      brma: {
        label: 'BRMA',
        possibleValues: [
          { value: 'LONDON', label: 'London' },
          { value: 'MANCHESTER', label: 'Manchester' },
        ],
      },
      local_authority: {
        label: 'Local Authority',
        possibleValues: [
          { value: 'WESTMINSTER', label: 'Westminster' },
          { value: 'CAMDEN', label: 'Camden' },
        ],
      },
      employment_income: { label: 'Employment Income' },
    },
    parameters: { tax_rate: {} },
    entities: { person: {} },
    variableModules: { household: ['age'] },
    economy_options: {
      region: [{ name: 'us', label: 'United States' }],
      time_period: [{ name: 2024, label: '2024' }],
      datasets: [],
    },
    current_law_id: 1,
    basicInputs: ['age', 'employment_income'],
    modelled_policies: {
      core: { '1': 'Policy 1' },
      filtered: {},
    },
    version: '1.0.0',
    ...overrides,
  },
});

export const mockMinimalPayload = (): MetadataApiPayload => ({
  status: 'ok',
  message: 'Success',
  result: {
    variables: {},
    parameters: {},
    entities: {},
  } as any,
});

// Helper to create a mock RootState with metadata for testing
export const mockStateWithMetadata = (
  overrides?: Partial<MetadataApiPayload['result']>
): Partial<RootState> => {
  const payload = mockMetadataPayload(overrides);
  const metadata = transformMetadataPayload(payload, 'us');

  return {
    metadata: {
      ...metadata,
      loading: false,
      error: null,
      progress: 100,
    },
  } as Partial<RootState>;
};

/** The US model's years as the Public API's metadata lists them: newest first. */
export const US_TIME_PERIODS_NEWEST_FIRST = [2035, 2034, 2033, 2032, 2031, 2030, 2029, 2028].map(
  (year) => ({ name: year, label: String(year) })
);

/** Metadata state whose economy options list the given years. */
export const stateWithTimePeriods = (
  timePeriods: Array<{ name: number; label: string }>
): RootState => {
  const state = mockStateWithMetadata() as RootState;
  return {
    ...state,
    metadata: {
      ...state.metadata,
      economyOptions: { ...state.metadata.economyOptions, time_period: timePeriods },
    },
  };
};

// Helper to create a mock RootState whose metadata offers the given years
export const mockStateWithTimePeriods = (years: readonly number[]): Partial<RootState> =>
  mockStateWithMetadata({
    economy_options: {
      region: [{ name: 'us', label: 'United States', type: US_REGION_TYPES.NATIONAL }],
      time_period: years.map((year) => ({ name: year, label: year.toString() })),
      datasets: [],
    },
  });

// Helper to create the RootState that the app has while the metadata request is in flight
export const mockStateWhileMetadataLoads = (): Partial<RootState> => ({
  metadata: metadataReducer(undefined, fetchMetadataThunk.pending('request', 'us')),
});

/**
 * The places the US model's `state_name` offers beyond the states, with
 * its names for them, as the household form lists them.
 */
export const US_TERRITORY_NAMES = {
  GU: 'Guam',
  MP: 'Northern Mariana Islands',
  PW: 'Palau',
  PR: 'Puerto Rico',
  VI: 'Virgin Islands',
  AA: 'Armed Forces Americas (Except Canada)',
  AE: 'Armed Forces Africa/Canada/Europe/Middle East',
  AP: 'Armed Forces Pacific',
} as const;

/**
 * US metadata whose region options name California and DC, and whose
 * `state_name` offers those two, under its own names, and every territory.
 */
export const mockStateWithUSPlaces = (): RootState =>
  mockStateWithMetadata({
    economy_options: {
      region: [
        { name: 'us', label: 'United States', type: US_REGION_TYPES.NATIONAL },
        { name: 'state/ca', label: 'California', type: US_REGION_TYPES.STATE },
        { name: 'state/dc', label: 'District of Columbia', type: US_REGION_TYPES.STATE },
      ],
      time_period: [{ name: 2026, label: '2026' }],
      datasets: [],
    },
    variables: {
      state_name: {
        label: 'State',
        possibleValues: [
          { value: 'CA', label: 'California (model)' },
          { value: 'DC', label: 'District of Columbia (model)' },
          ...Object.entries(US_TERRITORY_NAMES).map(([value, label]) => ({ value, label })),
        ],
      },
    },
  }) as RootState;

export const verifiedPolicies = {
  programs: [
    { id: 'sample', name: 'Sample benefit', verified_start_year: 2023, verified_end_year: 2026 },
  ],
} satisfies MetadataApiPayload['result']['modelled_policies'];
