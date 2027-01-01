import { describe, expect, test } from 'vitest';
import { povertyImpactFilename } from '@/libs/flagship/povertyMeasures';

describe('povertyMeasures', () => {
  test.each([
    ['us', 'poverty', 'by-race', 'poverty-impact-by-race'],
    ['us', 'deep_poverty', 'by-age', 'deep-poverty-impact-by-age'],
    ['uk', 'poverty', 'by-age', 'relative-poverty-impact-by-age'],
    ['uk', 'deep_poverty', 'by-gender', 'absolute-poverty-impact-by-gender'],
  ] as const)(
    'given %s %s %s then a downloaded file is named for the measure',
    (countryId, measure, breakdown, filename) => {
      expect(povertyImpactFilename(countryId, measure, breakdown)).toBe(filename);
    }
  );
});
