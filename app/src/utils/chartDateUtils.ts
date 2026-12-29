import {
  CHART_DISPLAY_EXTENSION_DATE,
  DEFAULT_CHART_END_DATE,
  DEFAULT_CHART_START_DATE,
} from '@/constants/chartConstants';

/**
 * Filters out invalid dates and dates beyond display extension
 * @param dates - Array of ISO date strings
 * @returns Filtered array of valid dates
 */
export function filterValidChartDates(dates: string[]): string[] {
  return dates.filter((date) => date !== '0000-01-01' && date < CHART_DISPLAY_EXTENSION_DATE);
}

/**
 * Gets all unique dates from base and reform collections, sorted
 * @param baseDates - Array of dates from base/current law data
 * @param reformDates - Array of dates from reform data
 * @returns Sorted array of unique dates
 */
export function getAllChartDates(baseDates: string[], reformDates: string[]): string[] {
  const allDates = [...baseDates, ...reformDates];
  const uniqueDates = Array.from(new Set(allDates));
  return uniqueDates.sort();
}

/**
 * Gets the boundary dates for chart x-axis
 * @returns Object with minDate and maxDate for chart boundaries
 */
export function getChartBoundaryDates(): {
  minDate: string;
  maxDate: string;
} {
  return {
    minDate: DEFAULT_CHART_START_DATE,
    maxDate: DEFAULT_CHART_END_DATE,
  };
}
