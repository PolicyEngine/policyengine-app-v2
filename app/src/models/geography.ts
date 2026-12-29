import type { CountryId } from '@/libs/countries';

const COUNTRY_LABELS: Record<CountryId, string> = {
  us: 'United States',
  uk: 'United Kingdom',
};

export function getCountryDisplayName(countryId: CountryId): string {
  return COUNTRY_LABELS[countryId] ?? countryId.toUpperCase();
}
