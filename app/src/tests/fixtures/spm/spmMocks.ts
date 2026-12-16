import { Household } from '@/models/Household';
import { createMockStateWithData } from '@/tests/fixtures/reducers/metadataReducerMocks';
import type { SPMMetadata, SPMProvenance, SPMSelection } from '@/types/spm';

export const SPM_TEST_YEAR = '2026';
export const NATIONAL_SPM: SPMSelection = { geography_kind: 'national' };
export const COUNTY_SPM: SPMSelection = { geography_kind: 'county' };
export const CANONICAL_SPM_METADATA: SPMMetadata = { available: true };
export const RESOLVED_CANONICAL_METADATA = createMockStateWithData({ spm: CANONICAL_SPM_METADATA });
export const RESOLVED_LEGACY_METADATA = createMockStateWithData();
export const SPM_RECEIPT: SPMProvenance = {
  forecast_id: 'test-canonical-forecast',
  forecast_sha256: 'a'.repeat(64),
  scenario: 'test-baseline',
  geography_kind: 'national',
  runtime_versions: { 'policyengine-us': 'test-version' },
  years: { '2026': { source: 'forecast' } },
  geographies: [{ geography_kind: 'national' }],
  composition_method: 'test-classified-adults',
  storage_method: 'test-artifact',
};
export function stateOnlyHousehold() {
  return Household.starter('us', SPM_TEST_YEAR).setGroupVariableAtYear(
    'households',
    'your household',
    'state_name',
    SPM_TEST_YEAR,
    'CA'
  );
}

/** A US household in the state with this two-letter code, with no county. */
export function householdInState(stateCode: string) {
  return Household.starter('us', SPM_TEST_YEAR).setGroupVariableAtYear(
    'households',
    'your household',
    'state_name',
    SPM_TEST_YEAR,
    stateCode
  );
}

/** Counties the county list's tests choose, each with its state and five-digit FIPS code. */
export const LOS_ANGELES_COUNTY = { state: 'CA', fips: '06037', name: 'Los Angeles County' };
export const ALAMEDA_COUNTY = { state: 'CA', fips: '06001', name: 'Alameda County' };
export const NEW_YORK_COUNTY = { state: 'NY', fips: '36061', name: 'New York County' };

/** The county list's counts, from policyengine-us's county_fips_2020.csv.gz. */
export const US_COUNTY_COUNT = 3235;
export const US_STATE_CODE_COUNT = 57;
export const CALIFORNIA_COUNTY_COUNT = 58;

/** What the builder asks for when local thresholds are chosen without a county in the household's state. */
export const SPM_COUNTY_SELECTION_MESSAGE =
  'Choose your state and county to use a local poverty threshold.';

/** The household builder's SPM geography choice: its label and the description under it. */
export const SPM_GEOGRAPHY_LABEL = 'Supplemental Poverty Measure (SPM) geography';
export const SPM_GEOGRAPHY_DESCRIPTION =
  'The Supplemental Poverty Measure counts a household as in poverty when its resources are below a monetary threshold. Use the national threshold, or one adjusted for housing costs in your county. Your choice affects poverty results and some benefits.';
