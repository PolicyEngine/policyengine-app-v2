export const TEST_COUNTRY_CODES = {
  US: 'us',
  UK: 'uk',
  // Canada, which the app no longer offers.
  CA: 'ca',
  UNKNOWN: 'zz',
} as const;

export const EXPECTED_COUNTRY_LABELS = {
  US: 'United States',
  UK: 'United Kingdom',
  UNKNOWN: 'Unknown country',
} as const;
