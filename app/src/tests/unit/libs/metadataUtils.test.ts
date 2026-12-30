import { describe, expect, it } from 'vitest';
import {
  getDateRange,
  getFieldLabel,
  getFieldOptions,
  getLastSupportedYear,
  getStateLabels,
  isDropdownField,
  transformMetadataPayload,
} from '@/libs/metadataUtils';
import type { RootState } from '@/store';
import { US_LAST_SUPPORTED_YEAR } from '@/tests/fixtures/libs/flagship/supportedYearsMocks';
import {
  EXPECTED_DATE_RANGES,
  EXPECTED_LABELS,
  mockMetadataPayload,
  mockMinimalPayload,
  mockStateWhileMetadataLoads,
  mockStateWithMetadata,
  mockStateWithTimePeriods,
  mockStateWithUSPlaces,
  stateWithTimePeriods,
  TEST_FIELD_NAMES,
  TEST_TIME_PERIOD_YEARS,
  US_TERRITORY_NAMES,
  US_TIME_PERIODS_NEWEST_FIRST,
  verifiedPolicies,
} from '@/tests/fixtures/libs/metadataUtilsMocks';

describe('metadataUtils', () => {
  describe('isDropdownField', () => {
    it('given state_name with possibleValues then returns true', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, TEST_FIELD_NAMES.STATE_NAME);

      // Then
      expect(result).toBe(true);
    });

    it('given region with possibleValues then returns true', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, TEST_FIELD_NAMES.REGION);

      // Then
      expect(result).toBe(true);
    });

    it('given brma with possibleValues then returns true', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, TEST_FIELD_NAMES.BRMA);

      // Then
      expect(result).toBe(true);
    });

    it('given local_authority with possibleValues then returns true', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, TEST_FIELD_NAMES.LOCAL_AUTHORITY);

      // Then
      expect(result).toBe(true);
    });

    it('given age without possibleValues then returns false', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, TEST_FIELD_NAMES.AGE);

      // Then
      expect(result).toBe(false);
    });

    it('given employment_income without possibleValues then returns false', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, TEST_FIELD_NAMES.EMPLOYMENT_INCOME);

      // Then
      expect(result).toBe(false);
    });

    it('given unknown field then returns false', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;

      // When
      const result = isDropdownField(state, 'unknown_field');

      // Then
      expect(result).toBe(false);
    });
  });

  describe('getFieldOptions', () => {
    it('given field with possibleValues then returns options array', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;
      const fieldName = TEST_FIELD_NAMES.STATE_NAME;

      // When
      const result = getFieldOptions(state, fieldName);

      // Then
      expect(result).toEqual([
        { value: 'CA', label: 'California' },
        { value: 'NY', label: 'New York' },
      ]);
    });

    it('given field without possibleValues then returns empty array', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;
      const fieldName = TEST_FIELD_NAMES.AGE;

      // When
      const result = getFieldOptions(state, fieldName);

      // Then
      expect(result).toEqual([]);
    });

    it('given region field then returns region options from possibleValues', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;
      const fieldName = TEST_FIELD_NAMES.REGION;

      // When
      const result = getFieldOptions(state, fieldName);

      // Then
      expect(result).toEqual([
        { value: 'NORTH_EAST', label: 'North East' },
        { value: 'SOUTH', label: 'South' },
      ]);
    });

    it('given nonexistent field then returns empty array', () => {
      // Given
      const state = mockStateWithMetadata() as RootState;
      const fieldName = 'nonexistent_field';

      // When
      const result = getFieldOptions(state, fieldName);

      // Then
      expect(result).toEqual([]);
    });
  });

  describe('getFieldLabel', () => {
    it('given state_name then returns State', () => {
      expect(getFieldLabel(TEST_FIELD_NAMES.STATE_NAME)).toBe(EXPECTED_LABELS.STATE);
    });

    it('given region then returns Region', () => {
      expect(getFieldLabel(TEST_FIELD_NAMES.REGION)).toBe(EXPECTED_LABELS.REGION);
    });

    it('given age then returns Age', () => {
      expect(getFieldLabel(TEST_FIELD_NAMES.AGE)).toBe(EXPECTED_LABELS.AGE);
    });

    it('given employment_income then returns Employment income', () => {
      expect(getFieldLabel(TEST_FIELD_NAMES.EMPLOYMENT_INCOME)).toBe(
        EXPECTED_LABELS.EMPLOYMENT_INCOME
      );
    });

    it('given brma then returns Broad Rental Market Area', () => {
      expect(getFieldLabel(TEST_FIELD_NAMES.BRMA)).toBe(EXPECTED_LABELS.BRMA);
    });

    it('given unmapped field then converts it to sentence case', () => {
      expect(getFieldLabel(TEST_FIELD_NAMES.HOUSEHOLD_INCOME)).toBe(
        EXPECTED_LABELS.HOUSEHOLD_INCOME
      );
    });

    it('given snake_case then converts to sentence case', () => {
      expect(getFieldLabel('some_field_name')).toBe('Some field name');
    });
  });

  describe('transformMetadataPayload', () => {
    it('given valid payload then transforms correctly', () => {
      // Given
      const payload = mockMetadataPayload();

      // When
      const result = transformMetadataPayload(payload, 'us');

      // Then
      expect(result.currentCountry).toBe('us');
      expect(result.currentLawId).toBe(1);
      expect(result.basicInputs).toEqual(['age', 'employment_income']);
      expect(result.version).toBe('1.0.0');
      expect(result.parameterTree).toBeNull();
      expect(result.variables).toHaveProperty('age');
      expect(result.variables).toHaveProperty('state_name');
      expect(result.variables.state_name.possibleValues).toBeDefined();
    });

    it('given missing economy_options then uses default', () => {
      // Given
      const payload = mockMinimalPayload();

      // When
      const result = transformMetadataPayload(payload, 'us');

      // Then
      expect(result.economyOptions).toEqual({
        region: [],
        time_period: [],
        datasets: [],
      });
    });

    it('given missing basicInputs then uses empty array', () => {
      // Given
      const payload = mockMinimalPayload();

      // When
      const result = transformMetadataPayload(payload, 'us');

      // Then
      expect(result.basicInputs).toEqual([]);
    });

    it('given missing currentLawId then uses 0', () => {
      // Given
      const payload = mockMinimalPayload();

      // When
      const result = transformMetadataPayload(payload, 'us');

      // Then
      expect(result.currentLawId).toBe(0);
    });

    it('given missing modelledPolicies then uses empty core and filtered', () => {
      // Given
      const payload = mockMinimalPayload();

      // When
      const result = transformMetadataPayload(payload, 'us');

      // Then
      expect(result.modelledPolicies).toEqual({
        core: {},
        filtered: {},
      });
    });

    it('given parameterTree in payload then sets to null', () => {
      // Given
      const payload = mockMinimalPayload();

      // When
      const result = transformMetadataPayload(payload, 'us');

      // Then
      expect(result.parameterTree).toBeNull();
    });
  });

  describe('getDateRange', () => {
    it('given years through 2036 in metadata then the range runs from the first to the last year', () => {
      // Given
      const state = mockStateWithTimePeriods(TEST_TIME_PERIOD_YEARS.THROUGH_2036) as RootState;

      // When
      const result = getDateRange(state);

      // Then
      expect(result).toEqual(EXPECTED_DATE_RANGES.THROUGH_2036);
    });

    it('given metadata that ends in 2035 then the range ends in 2035, not the fallback', () => {
      // Given
      const state = mockStateWithTimePeriods(TEST_TIME_PERIOD_YEARS.US_THROUGH_2035) as RootState;

      // When
      const result = getDateRange(state);

      // Then
      expect(result).toEqual(EXPECTED_DATE_RANGES.US_THROUGH_2035);
    });

    it('given metadata from 2024 to 2032 then the range starts in 2024 and ends in 2032', () => {
      // Given
      const state = mockStateWithTimePeriods(TEST_TIME_PERIOD_YEARS.UK_2024_TO_2032) as RootState;

      // When
      const result = getDateRange(state);

      // Then
      expect(result).toEqual(EXPECTED_DATE_RANGES.UK_2024_TO_2032);
    });

    it('given no time periods yet then falls back to 2024 through 2036', () => {
      // Given
      const state = mockStateWithTimePeriods(TEST_TIME_PERIOD_YEARS.NONE) as RootState;

      // When
      const result = getDateRange(state);

      // Then
      expect(result).toEqual(EXPECTED_DATE_RANGES.FALLBACK);
    });

    it('given the metadata request is still in flight then falls back to 2024 through 2036', () => {
      // Given
      const state = mockStateWhileMetadataLoads() as RootState;

      // When
      const result = getDateRange(state);

      // Then
      expect(result).toEqual(EXPECTED_DATE_RANGES.FALLBACK);
    });
  });
});

describe('getLastSupportedYear', () => {
  it('given the time periods in any order then it is the latest year', () => {
    expect(getLastSupportedYear(stateWithTimePeriods(US_TIME_PERIODS_NEWEST_FIRST))).toBe(
      US_LAST_SUPPORTED_YEAR
    );
  });

  it('given no time periods yet then no last year is known', () => {
    expect(getLastSupportedYear(stateWithTimePeriods([]))).toBeNull();
  });
});

describe('getStateLabels', () => {
  it("given the region options and state_name then each territory has the model's name", () => {
    // Given
    const state = mockStateWithUSPlaces();

    // When
    const labels = getStateLabels(state);

    // Then
    expect(labels).toEqual({
      ca: 'California',
      dc: 'District of Columbia',
      gu: US_TERRITORY_NAMES.GU,
      mp: US_TERRITORY_NAMES.MP,
      pw: US_TERRITORY_NAMES.PW,
      vi: US_TERRITORY_NAMES.VI,
      aa: US_TERRITORY_NAMES.AA,
      ae: US_TERRITORY_NAMES.AE,
      ap: US_TERRITORY_NAMES.AP,
    });
  });

  it('given a place whose household report fails then it has no name', () => {
    // Given
    const state = mockStateWithUSPlaces();

    // When
    const labels = getStateLabels(state);

    // Then
    expect(labels).not.toHaveProperty('pr');
  });

  it('given only the region options then only the states are named', () => {
    // Given
    const state = mockStateWithUSPlaces();
    const withoutVariables = { ...state, metadata: { ...state.metadata, variables: {} } };

    // When
    const labels = getStateLabels(withoutVariables);

    // Then
    expect(labels).toEqual({ ca: 'California', dc: 'District of Columbia' });
  });
});

it('preserves both verification years when transforming program metadata', () => {
  const payload = mockMetadataPayload({ modelled_policies: verifiedPolicies });
  expect(transformMetadataPayload(payload, 'us').modelledPolicies).toEqual(verifiedPolicies);
});
