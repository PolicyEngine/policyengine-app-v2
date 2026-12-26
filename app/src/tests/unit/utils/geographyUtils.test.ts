import { describe, expect, it } from 'vitest';
import {
  EXPECTED_COUNTRY_LABELS,
  TEST_COUNTRY_CODES,
} from '@/tests/fixtures/utils/geographyUtilsMocks';
import type { Geography } from '@/types/ingredients/Geography';
import {
  getCountryLabel,
  getRegionType,
  getUKRegionTypeFromGeography,
  isUKLocalLevelGeography,
  isUKLocalLevelRegion,
} from '@/utils/geographyUtils';

describe('geographyUtils', () => {
  describe('getCountryLabel', () => {
    it('given US code then returns United States', () => {
      // When
      const result = getCountryLabel(TEST_COUNTRY_CODES.US);

      // Then
      expect(result).toBe(EXPECTED_COUNTRY_LABELS.US);
    });

    it('given UK code then returns United Kingdom', () => {
      // When
      const result = getCountryLabel(TEST_COUNTRY_CODES.UK);

      // Then
      expect(result).toBe(EXPECTED_COUNTRY_LABELS.UK);
    });

    it('given the code of Canada, which the app no longer offers, then returns Unknown country', () => {
      // When
      const result = getCountryLabel(TEST_COUNTRY_CODES.CA);

      // Then
      expect(result).toBe(EXPECTED_COUNTRY_LABELS.UNKNOWN);
    });

    it('given unknown code then returns Unknown Country', () => {
      // When
      const result = getCountryLabel(TEST_COUNTRY_CODES.UNKNOWN);

      // Then
      expect(result).toBe(EXPECTED_COUNTRY_LABELS.UNKNOWN);
    });
  });

  describe('getRegionType', () => {
    it('given US then returns state', () => {
      // When
      const result = getRegionType(TEST_COUNTRY_CODES.US);

      // Then
      expect(result).toBe('state');
    });

    it('given UK then returns constituency', () => {
      // When
      const result = getRegionType(TEST_COUNTRY_CODES.UK);

      // Then
      expect(result).toBe('constituency');
    });

    it('given CA then returns constituency', () => {
      // When
      const result = getRegionType(TEST_COUNTRY_CODES.CA);

      // Then
      expect(result).toBe('constituency');
    });
  });

  describe('getUKRegionTypeFromGeography', () => {
    it('given UK national geography then returns national', () => {
      // Given
      const geography: Geography = {
        id: 'uk-uk',
        countryId: 'uk',
        scope: 'national',
        geographyId: 'uk',
      };

      // When
      const result = getUKRegionTypeFromGeography(geography);

      // Then
      expect(result).toBe('national');
    });

    it('given UK country-level geography then returns country', () => {
      // Given
      const geography: Geography = {
        id: 'uk-england',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'country/england',
      };

      // When
      const result = getUKRegionTypeFromGeography(geography);

      // Then
      expect(result).toBe('country');
    });

    it('given UK constituency geography then returns constituency', () => {
      // Given
      const geography: Geography = {
        id: 'uk-sheffield-central',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'constituency/Sheffield Central',
      };

      // When
      const result = getUKRegionTypeFromGeography(geography);

      // Then
      expect(result).toBe('constituency');
    });

    it('given UK local authority geography then returns local_authority', () => {
      // Given
      const geography: Geography = {
        id: 'uk-manchester',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'local_authority/Manchester',
      };

      // When
      const result = getUKRegionTypeFromGeography(geography);

      // Then
      expect(result).toBe('local_authority');
    });

    it('given US geography then returns null', () => {
      // Given
      const geography: Geography = {
        id: 'us-ca',
        countryId: 'us',
        scope: 'subnational',
        geographyId: 'state/ca',
      };

      // When
      const result = getUKRegionTypeFromGeography(geography);

      // Then
      expect(result).toBeNull();
    });

    it('given UK geography with unknown prefix then returns null', () => {
      // Given
      const geography: Geography = {
        id: 'uk-unknown',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'unknown/region',
      };

      // When
      const result = getUKRegionTypeFromGeography(geography);

      // Then
      expect(result).toBeNull();
    });
  });

  describe('isUKLocalLevelRegion', () => {
    it('given a constituency or local authority code then returns true', () => {
      expect(isUKLocalLevelRegion('constituency/Bedford')).toBe(true);
      expect(isUKLocalLevelRegion('local_authority/Bedford')).toBe(true);
    });

    it('given the UK, a UK country, or no region then returns false', () => {
      expect(isUKLocalLevelRegion('uk')).toBe(false);
      expect(isUKLocalLevelRegion('country/scotland')).toBe(false);
      expect(isUKLocalLevelRegion(undefined)).toBe(false);
      expect(isUKLocalLevelRegion('')).toBe(false);
    });
  });

  describe('isUKLocalLevelGeography', () => {
    it('given UK national geography then returns false', () => {
      // Given
      const geography: Geography = {
        id: 'uk-uk',
        countryId: 'uk',
        scope: 'national',
        geographyId: 'uk',
      };

      // When
      const result = isUKLocalLevelGeography(geography);

      // Then
      expect(result).toBe(false);
    });

    it('given UK country-level geography then returns false', () => {
      // Given
      const geography: Geography = {
        id: 'uk-england',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'country/england',
      };

      // When
      const result = isUKLocalLevelGeography(geography);

      // Then
      expect(result).toBe(false);
    });

    it('given UK constituency geography then returns true', () => {
      // Given
      const geography: Geography = {
        id: 'uk-sheffield-central',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'constituency/Sheffield Central',
      };

      // When
      const result = isUKLocalLevelGeography(geography);

      // Then
      expect(result).toBe(true);
    });

    it('given UK local authority geography then returns true', () => {
      // Given
      const geography: Geography = {
        id: 'uk-manchester',
        countryId: 'uk',
        scope: 'subnational',
        geographyId: 'local_authority/Manchester',
      };

      // When
      const result = isUKLocalLevelGeography(geography);

      // Then
      expect(result).toBe(true);
    });

    it('given US geography then returns false', () => {
      // Given
      const geography: Geography = {
        id: 'us-ca',
        countryId: 'us',
        scope: 'subnational',
        geographyId: 'state/ca',
      };

      // When
      const result = isUKLocalLevelGeography(geography);

      // Then
      expect(result).toBe(false);
    });
  });
});
