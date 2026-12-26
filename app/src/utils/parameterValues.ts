/**
 * Helpers for reading and formatting parameter values from metadata.
 * Used by the flagship (v3) Build page, reform editor and reports.
 */

import { isCountryId } from '@/libs/countries';
import { formatDate } from '@/utils/dateUtils';

/** Latest value whose start date is not in the future. */
export function getCurrentValue(values: Record<string, any> | undefined | null): any {
  if (!values) {
    return undefined;
  }
  const today = new Date().toISOString().slice(0, 10);
  const applicable = Object.keys(values)
    .filter((date) => date <= today)
    .sort();
  const key = applicable[applicable.length - 1] ?? Object.keys(values).sort()[0];
  return key !== undefined ? values[key] : undefined;
}

/**
 * Pulls a proposed value out of a natural-language question, when it can
 * be done confidently: "raise the CTC to $3,600" → 3600 for a currency
 * parameter, "cut the rate to 4.45%" → 0.0445 for a /1 parameter.
 * Returns undefined rather than guessing.
 */
export function parseValueFromQuestion(question: string, unit: string | null): number | undefined {
  const matches = [...question.matchAll(/([$£]?)([\d][\d,]*(?:\.\d+)?)(%?)/g)];
  if (matches.length === 0) {
    return undefined;
  }
  // The target amount is almost always the last number mentioned
  const [, currencySign, digits, percentSign] = matches[matches.length - 1];
  const value = Number(digits.replace(/,/g, ''));
  if (Number.isNaN(value)) {
    return undefined;
  }

  if (unit?.startsWith('currency-')) {
    return percentSign ? undefined : value;
  }
  if (unit === '/1') {
    // toPrecision avoids float artifacts like 4.45 / 100 = 0.044500000000000005
    return percentSign ? Number((value / 100).toPrecision(12)) : undefined;
  }
  if (currencySign || percentSign) {
    // Mismatched unit — do not guess
    return undefined;
  }
  return value;
}

/**
 * The money symbol for each spelling of a currency unit the country
 * models use: most UK parameters say "currency-GBP", but a few say
 * "GBP" or "currency_GBP".
 */
export const CURRENCY_UNIT_SYMBOLS: Readonly<Record<string, string>> = {
  'currency-USD': '$',
  currency_USD: '$',
  USD: '$',
  'currency-GBP': '£',
  currency_GBP: '£',
  GBP: '£',
};

/** The money symbol a unit's values carry, or null for a unit that is not money. */
export function currencySymbolForUnit(unit: string | null | undefined): string | null {
  if (!unit) {
    return null;
  }
  return CURRENCY_UNIT_SYMBOLS[unit] ?? (unit.startsWith('currency-') ? '$' : null);
}

/** Units stored as a fraction of 1 and read as a percentage. */
export function isPercentageUnit(unit: string | null | undefined): boolean {
  return unit === '/1' || unit === 'marginal-rate';
}

/**
 * How many decimals a money amount shows: whole pounds or dollars stay
 * whole, and other amounts show pence or cents ("£346.37", not
 * "£346.367"). An amount under 1, such as a rate a mile, keeps up to 3
 * decimals so it does not round away.
 */
export function moneyDigits(amount: number): Intl.NumberFormatOptions {
  if (Number.isInteger(amount)) {
    return { maximumFractionDigits: 0 };
  }
  return Math.abs(amount) < 1
    ? { minimumFractionDigits: 2, maximumFractionDigits: 3 }
    : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
}

/**
 * A list of names: the programs that make a family eligible for SNAP, the
 * income sources a credit counts, the counties in an area. The items are
 * variable names, enum values or codes the model reads by name. Detected
 * by shape, since many such parameters have no "list" unit. Lists of
 * numbers are schedules, which the app doesn't edit as lists.
 */
export function isNameList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/**
 * No limit: a threshold or cap current law leaves unbounded, which
 * metadata sends as the text "Infinity".
 */
export function isUnlimitedValue(value: unknown): boolean {
  return (
    value === 'Infinity' ||
    value === '-Infinity' ||
    value === Number.POSITIVE_INFINITY ||
    value === Number.NEGATIVE_INFINITY
  );
}

/**
 * Numbers, yes/no switches and lists of names: the values a number box,
 * switch or checklist sets. No limit counts as a number: its box sets a
 * limit in its place. A list of names counts when it is empty too: a
 * reform can't drop a name from it, but it is one of the lists the
 * editor offers, as API v2's search file lists it.
 */
export function isEditableValue(value: unknown): boolean {
  return (
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    isUnlimitedValue(value) ||
    isNameList(value)
  );
}

/** What a yes/no value reads as, on its switch and as text. */
export function yesNoText(value: boolean): string {
  return value ? 'True' : 'False';
}

/**
 * How many options a list of names holds, for one row of text, which has
 * no room for the options: "7 options". Where they are written out, they
 * are bulleted (see components/flagship/BulletedLists).
 */
export function nameListCount(list: readonly string[]): string {
  const count = new Set(list).size;
  return count === 0 ? 'No options' : `${count} ${count === 1 ? 'option' : 'options'}`;
}

/**
 * A value whose unit is `date`, which metadata sends as a number such as
 * 20210401, as the country writes dates: "1 April 2021" in the UK,
 * "April 1, 2021" in the US. Without a country it reads 2021-04-01.
 * Undefined when the value is no date.
 */
function formatDateValue(value: unknown, countryId?: string): string | undefined {
  const isoDate = dateValueToIso(value);
  if (!isoDate) {
    return undefined;
  }
  return isCountryId(countryId) ? formatDate(isoDate, 'full-date', countryId) : isoDate;
}

/**
 * A value whose unit is `date` (20210401) as an ISO date, 2021-04-01.
 * Undefined when the value is no date.
 */
export function dateValueToIso(value: unknown): string | undefined {
  const digits = typeof value === 'number' ? String(value) : value;
  const match = typeof digits === 'string' ? /^(\d{4})(\d{2})(\d{2})$/.exec(digits) : null;
  if (!match) {
    return undefined;
  }
  const [year, month, day] = match.slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return undefined;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/** An ISO date, 2021-04-01, as a value whose unit is `date` stores it: 20210401. */
export function isoToDateValue(isoDate: string): number {
  return Number(isoDate.replace(/-/g, ''));
}

/**
 * A parameter value as the app v3 pages show it as text. The country
 * decides how a date reads.
 */
export function formatValue(value: any, unit: string | null, countryId?: string): string {
  if (value === undefined || value === null) {
    return '—';
  }
  if (unit === 'date') {
    const date = formatDateValue(value, countryId);
    if (date) {
      return date;
    }
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  if (isNameList(value)) {
    return nameListCount(value);
  }
  if (Array.isArray(value)) {
    return value.map((item) => formatValue(item, unit, countryId)).join(', ');
  }
  const currency = currencySymbolForUnit(unit);
  if (typeof value === 'number' && currency) {
    // The sign goes before the symbol: "−£500", not "£-500".
    return `${value < 0 ? '−' : ''}${currency}${Math.abs(value).toLocaleString(undefined, moneyDigits(value))}`;
  }
  if (typeof value === 'number' && isPercentageUnit(unit)) {
    return `${Math.round(value * 100 * 100) / 100}%`;
  }
  return String(value);
}

/** A value as the row reads it: True/False, as Build's switch says. */
export function displayValue(value: unknown, unit: string | null, countryId?: string): string {
  return typeof value === 'boolean' ? yesNoText(value) : formatValue(value, unit, countryId);
}

/**
 * What current law reads as where it leaves an amount to a formula.
 * Metadata sends null for an amount not legislated yet, which the
 * country model then sets from a formula.
 */
export const SET_BY_FORMULA = 'Set by formula (not legislated)';

/** The same, where a value box or a narrow cell has no room for the rest. */
export const SET_BY_FORMULA_SHORT = 'Set by formula';

/** Current law as text: null is an amount current law leaves to a formula, not "—". */
export function formatCurrentLaw(value: unknown, unit: string | null, countryId?: string): string {
  return value === null ? SET_BY_FORMULA : displayValue(value, unit, countryId);
}
