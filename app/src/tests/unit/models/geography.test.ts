import { describe, expect, test } from 'vitest';
import { getCountryDisplayName } from '@/models/geography';
import { REMOVED_COUNTRY_AS_COUNTRY_ID } from '@/tests/fixtures/libs/countriesMocks';

describe('geography model helpers', () => {
  test('given an unsupported country display name then it falls back to upper-case', () => {
    expect(getCountryDisplayName('us')).toBe('United States');
    expect(getCountryDisplayName(REMOVED_COUNTRY_AS_COUNTRY_ID)).toBe('CA');
  });
});
