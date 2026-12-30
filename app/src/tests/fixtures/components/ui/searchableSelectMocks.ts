import type { SearchableSelectOption } from '@/components/ui';

/** jsdom has no pointer capture, which the shared drop-down list (Radix Select) uses to open. */
export function allowSharedSelectPointerEvents(): void {
  Object.defineProperties(HTMLElement.prototype, {
    hasPointerCapture: { configurable: true, value: () => false },
    setPointerCapture: { configurable: true, value: () => {} },
    releasePointerCapture: { configurable: true, value: () => {} },
  });
}

export const COUNTY_SEARCH = 'Search counties';
export const NO_MATCHING_COUNTY = 'No matching county';

/** Three counties of one state, by name, as a state's own county list names them. */
export const CALIFORNIA_COUNTY_OPTIONS: SearchableSelectOption[] = [
  { value: '06001', label: 'Alameda County' },
  { value: '06003', label: 'Alpine County' },
  { value: '06037', label: 'Los Angeles County' },
];

/**
 * Counties as the list of every county names them, each with its state's
 * code and name to search by, in order of their state's full name.
 */
export const COUNTIES_WITH_STATES: SearchableSelectOption[] = [
  { value: '06037', label: 'Los Angeles County, California', keywords: ['CA', 'California'] },
  { value: '12086', label: 'Miami-Dade County, Florida', keywords: ['FL', 'Florida'] },
  { value: '17031', label: 'Cook County, Illinois', keywords: ['IL', 'Illinois'] },
  { value: '19141', label: "O'Brien County, Iowa", keywords: ['IA', 'Iowa'] },
  {
    value: '22053',
    label: 'Jefferson Davis Parish, Louisiana',
    keywords: ['LA', 'Louisiana'],
  },
  { value: '22097', label: 'St. Landry Parish, Louisiana', keywords: ['LA', 'Louisiana'] },
  { value: '22103', label: 'St. Tammany Parish, Louisiana', keywords: ['LA', 'Louisiana'] },
  { value: '24033', label: "Prince George's County, Maryland", keywords: ['MD', 'Maryland'] },
  { value: '27137', label: 'St. Louis County, Minnesota', keywords: ['MN', 'Minnesota'] },
  { value: '29189', label: 'St. Louis County, Missouri', keywords: ['MO', 'Missouri'] },
  { value: '35013', label: 'Doña Ana County, New Mexico', keywords: ['NM', 'New Mexico'] },
  { value: '36045', label: 'Jefferson County, New York', keywords: ['NY', 'New York'] },
  { value: '36047', label: 'Kings County, New York', keywords: ['NY', 'New York'] },
  { value: '48201', label: 'Harris County, Texas', keywords: ['TX', 'Texas'] },
  { value: '51099', label: 'King George County, Virginia', keywords: ['VA', 'Virginia'] },
  { value: '53033', label: 'King County, Washington', keywords: ['WA', 'Washington'] },
];
