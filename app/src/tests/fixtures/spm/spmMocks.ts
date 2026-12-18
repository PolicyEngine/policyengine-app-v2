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

/**
 * Counties the county list's tests choose, each with its state, five-digit
 * FIPS code, and how the list names it with no state chosen.
 */
export const LOS_ANGELES_COUNTY = {
  state: 'CA',
  fips: '06037',
  name: 'Los Angeles County',
  withState: 'Los Angeles County, California',
};
export const ALAMEDA_COUNTY = {
  state: 'CA',
  fips: '06001',
  name: 'Alameda County',
  withState: 'Alameda County, California',
};
export const NEW_YORK_COUNTY = {
  state: 'NY',
  fips: '36061',
  name: 'New York County',
  withState: 'New York County, New York',
};
/** With no state chosen, the list's first county: Alabama's first by name. */
export const FIRST_COUNTY_WITHOUT_STATE = 'Autauga County, Alabama';

/** The county list's counts, from policyengine-us's county_fips_2020.csv.gz. */
export const US_COUNTY_COUNT = 3235;
export const US_STATE_CODE_COUNT = 57;
export const CALIFORNIA_COUNTY_COUNT = 58;
/**
 * The states and territories the model's State input offers that have
 * counties (all but American Samoa and the U.S. Minor Outlying Islands,
 * which the model has no State for), and the counties under them.
 */
export const MODEL_STATE_COUNT = 55;
export const COUNTIES_IN_MODEL_STATES = 3229;

/** What the builder asks for when local thresholds are chosen without a county in the household's state. */
export const SPM_COUNTY_SELECTION_MESSAGE = 'Select your county to use a local poverty threshold.';

/** The shared drop-down list's placeholder, as the builder's State list shows it. */
export const SELECT_PLACEHOLDER = 'Select';
/** The county list's search box. */
export const COUNTY_SEARCH_PLACEHOLDER = 'Search counties';
/** The threshold list's choices. */
export const NATIONAL_THRESHOLD = 'National threshold';
export const LOCAL_THRESHOLD = 'Local threshold for your county';

/** The household builder's SPM geography choice: its heading and the description under it. */
export const SPM_GEOGRAPHY_LABEL = 'Supplemental Poverty Measure (SPM) geography';
/** The threshold list's own label, above it as "County" is above the county list. */
export const SPM_THRESHOLD_LIST_LABEL = 'Selection';
export const SPM_GEOGRAPHY_DESCRIPTION =
  'The Supplemental Poverty Measure counts a household as in poverty when its resources are below a monetary threshold. Use the national threshold, or one adjusted for housing costs in your county. Your choice affects poverty results and some benefits.';
