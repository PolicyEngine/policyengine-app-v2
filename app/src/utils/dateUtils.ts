import { countryIds } from '@/libs/countries';

/**
 * Date formatting types available for use across the application
 */
export type DateFormatType =
  | 'short-month-day-year' // e.g., "Jan 1, 2023"
  | 'full-date' // e.g., "January 1, 2023"
  | 'numeric-date' // e.g., "1/1/2023"
  | 'iso-date' // e.g., "2023-01-01"
  | 'year-only'; // e.g., "2023"

/**
 * Convert a Date object to ISO date string (YYYY-MM-DD) in UTC
 * Use for API calls, data storage, and serialization
 * @param value - Date object, ISO string, or null
 * @returns ISO date string (YYYY-MM-DD) in UTC, or empty string if null
 */
export function toISODateString(value: Date | string | null): string {
  if (!value) {
    return '';
  }
  if (typeof value === 'string') {
    return value;
  }
  return value.toISOString().split('T')[0];
}

/**
 * Convert ISO date string to Date object (interprets as UTC)
 * Use for API responses and stored data
 * @param isoString - ISO date string (YYYY-MM-DD)
 * @returns Date object (UTC interpretation), or undefined
 */
export function fromISODateString(isoString: string): Date | undefined {
  if (!isoString) {
    return undefined;
  }
  return new Date(isoString);
}

/**
 * Formats a date string using Intl.DateTimeFormat with UTC timezone
 * @param dateStr - ISO date string (e.g., "2023-01-01")
 * @param formatType - The desired format type
 * @param countryId - Country ID for locale formatting (must be explicitly provided)
 * @param stripTime - Whether to strip time component
 * @returns Formatted date string
 */
export function formatDate(
  dateStr: string,
  formatType: DateFormatType,
  countryId: (typeof countryIds)[number],
  stripTime: boolean = false
): string {
  const date = new Date(dateStr);

  if (stripTime) {
    date.setUTCHours(0, 0, 0, 0);
  }

  const formatOptions = getFormatOptions(formatType);

  return new Intl.DateTimeFormat(`en-${countryId.toUpperCase()}`, {
    ...formatOptions,
    timeZone: 'UTC',
  }).format(date);
}

/**
 * Formats a moment, such as when a report finished, as the country writes
 * dates, on the day it was in the reader's own time zone (`formatDate` reads
 * a date in UTC). A string that is not a date comes back unchanged.
 * @param dateStr - ISO timestamp (e.g., "2026-10-14T15:12:00Z")
 * @param formatType - The desired format type
 * @param countryId - Country ID for locale formatting
 * @returns Formatted date string
 */
export function formatLocalDate(
  dateStr: string,
  formatType: DateFormatType,
  countryId: (typeof countryIds)[number]
): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) {
    return dateStr;
  }
  return new Intl.DateTimeFormat(
    `en-${countryId.toUpperCase()}`,
    getFormatOptions(formatType)
  ).format(date);
}

/**
 * Gets the Intl.DateTimeFormat options for a given format type
 * @param formatType - The desired format type
 * @returns DateTimeFormat options
 */
function getFormatOptions(formatType: DateFormatType): Intl.DateTimeFormatOptions {
  switch (formatType) {
    case 'short-month-day-year':
      return {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      };
    case 'full-date':
      return {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      };
    case 'numeric-date':
      return {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      };
    case 'iso-date':
      return {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      };
    case 'year-only':
      return {
        year: 'numeric',
      };
    default:
      return {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      };
  }
}
