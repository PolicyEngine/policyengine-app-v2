import dayjs from 'dayjs';
import { FOREVER } from '@/constants';
import type { DraftProvision } from '@/libs/draftReform';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';
import { humanizeSegment } from './parameterGroups';
import { indexNames } from './uprating';

/** Breakdown members need their parent to make sense alone. */
const MEMBER_SEGMENT = /^([A-Z][A-Z0-9 _]*|\d+)$/;

/**
 * A provision's display name, from its breadcrumb: "Child tax credit
 * amount". Breakdown members and bracket fields borrow their parent —
 * "Amount" alone says nothing.
 */
export function provisionName(provision: Pick<DraftProvision, 'breadcrumb' | 'path'>): string {
  const parts = (provision.breadcrumb || provision.path).split(' → ');
  const last = parts[parts.length - 1] ?? provision.path;
  if (parts.length > 2 && /^Bracket \d+$/.test(parts[parts.length - 2].trim())) {
    return `${humanizeSegment(parts[parts.length - 3])} · ${parts[parts.length - 2]} ${last.toLowerCase()}`;
  }
  return parts.length > 1 && MEMBER_SEGMENT.test(last.trim())
    ? `${humanizeSegment(parts[parts.length - 2])} · ${humanizeSegment(last)}`
    : humanizeSegment(last);
}

/** The child tax credit's base amount: the whole schedule, or its first bracket's amount. */
const CTC_BASE_AMOUNT = /^gov\.irs\.credits\.ctc\.amount\.base(\[0\]\.amount)?$/;

/**
 * A report provision's name, as the report's table and adjust panel say
 * it. The child tax credit's base amount reads as what it is, the
 * maximum credit per child; everything else, the schedule's other fields
 * included, as `provisionName`.
 */
export function reportProvisionName(
  provision: Pick<DraftProvision, 'breadcrumb' | 'path'>
): string {
  return CTC_BASE_AMOUNT.test(provision.path)
    ? 'Maximum credit per child'
    : provisionName(provision);
}

const isYearStart = (date: string) => date.endsWith('-01-01');
const isYearEnd = (date: string) => date.endsWith('-12-31');

/**
 * A day as the country writes it: "Jan 1, 2026" in the US, "1 Jan 2026"
 * in the UK. `long` spells the month out: "January 1, 2026", "1 January 2026".
 */
export function dayLabel(
  date: string | Date | dayjs.Dayjs,
  countryId: string = 'us',
  { long = false }: { long?: boolean } = {}
): string {
  const month = long ? 'MMMM' : 'MMM';
  return dayjs(date).format(countryId === 'uk' ? `D ${month} YYYY` : `${month} D, YYYY`);
}

/** A UK tax year as it is written: 2027 is "2027-28". */
export function taxYearLabel(year: number | string): string {
  const start = Number(year);
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

/**
 * A report's year as the country counts it. US results are for a
 * calendar year ("2027"); UK results are for a fiscal year, April to
 * March, so a UK year reads as the tax year it starts ("2027-28").
 */
export function reportYearLabel(year: number | string, countryId: string = 'us'): string {
  return countryId === 'uk' ? taxYearLabel(year) : String(year);
}

/** A run of report years: "2026–2030" in the US, "2026-27 to 2030-31" in the UK. */
export function reportYearSpanLabel(
  first: number | string,
  last: number | string,
  countryId: string = 'us'
): string {
  return countryId === 'uk'
    ? `${taxYearLabel(first)} to ${taxYearLabel(last)}`
    : `${first}–${last}`;
}

/** Said wherever UK results show: their years are fiscal years. */
export const UK_FISCAL_YEAR_NOTE = 'UK figures are for fiscal years, April to March.';

/**
 * When a change starts or ends, for a table of changes. The UK model
 * reads a year in its tax year (from April), so a change from 1 January
 * applies from that tax year, and one to 31 December applies to the end
 * of that tax year: they read "2027-28", not "1 Jan 2027". Other dates,
 * and every US date, read as the day.
 */
export function changeDateLabel(date: string, countryId: string = 'us'): string {
  if (countryId === 'uk' && (isYearStart(date) || isYearEnd(date))) {
    return taxYearLabel(date.slice(0, 4));
  }
  return dayLabel(date, countryId);
}

/** A change with no end: "2026 onward", or from another day, "Mar 1, 2026 onward". */
export function onwardLabel(startDate: string, countryId: string = 'us'): string {
  const start = isYearStart(startDate) ? startDate.slice(0, 4) : dayLabel(startDate, countryId);
  return `${start} onward`;
}

/** When one change applies: "2027 onward", "2027 only", "2027–2029", or its dates. */
export function periodLabel(
  { startDate, endDate }: Pick<ValueInterval, 'startDate' | 'endDate'>,
  countryId: string = 'us'
) {
  if (endDate === FOREVER) {
    return onwardLabel(startDate, countryId);
  }
  if (isYearStart(startDate) && isYearEnd(endDate)) {
    const [from, to] = [startDate.slice(0, 4), endDate.slice(0, 4)];
    return from === to ? `${from} only` : `${from}–${to}`;
  }
  return `${dayLabel(startDate, countryId)} – ${dayLabel(endDate, countryId)}`;
}

/** ", from 2028 on a 2026 base" — only when growth doesn't start the year after, from that year. */
function timingNote(
  { growthStart, growthBase }: Pick<DraftProvision, 'growthStart' | 'growthBase'>,
  startYear: number
): string {
  if (!growthStart || (growthStart === startYear + 1 && growthBase === startYear)) {
    return '';
  }
  return `, from ${growthStart} on a ${growthBase} base`;
}

/**
 * When a value that rises with an index applies ("2026 onward") and what it
 * is indexed to, with, for hover, a growth that starts late or from another
 * year. Null for any other value.
 */
export function indexedPeriod(
  provision: Pick<DraftProvision, 'growth' | 'growthStart' | 'growthBase'>,
  intervals: readonly ValueInterval[],
  countryId: string = 'us',
  parameters?: ParameterMetadataCollection
): { when: string; indexedTo: string[]; indexedToTitle?: string } | null {
  const indexedTo = indexNames(provision.growth, countryId, parameters);
  if (indexedTo.length === 0 || intervals.length === 0) {
    return null;
  }
  const { startDate } = intervals[0];
  const timing = timingNote(provision, Number(startDate.slice(0, 4)));
  return {
    when: onwardLabel(startDate, countryId),
    indexedTo,
    ...(timing && { indexedToTitle: `${indexedTo.join(', ')}${timing}` }),
  };
}

/**
 * A provision's changes in brief, as its row says them: the new value
 * and when it applies — "$2,500", "2026 only" — or for a schedule, its
 * first and last values and how many steps it takes.
 */
export function summarizeIntervals(
  intervals: ValueInterval[],
  formatScalar: (value: unknown) => string,
  countryId: string = 'us'
): { value: string; when: string } {
  if (intervals.length === 0) {
    return { value: '', when: '' };
  }
  const [first, last] = [intervals[0], intervals[intervals.length - 1]];
  if (intervals.length === 1) {
    return { value: formatScalar(first.value), when: periodLabel(first, countryId) };
  }
  const [from, to] = [formatScalar(first.value), formatScalar(last.value)];
  return {
    value: from === to ? from : `${from} → ${to}`,
    when: `${intervals.length} periods, ${onwardLabel(first.startDate, countryId)}`,
  };
}

/** What an unnamed reform, and its report, is called. */
export const UNTITLED_REFORM = 'Untitled reform';

/** What a report of current law alone is called. */
export const CURRENT_LAW_REPORT_TITLE = 'Current law';

/** What a household with no name is called: in Build's household section and in Your households. */
export const UNTITLED_HOUSEHOLD = 'Untitled household';

/** What an unnamed saved dynamic is called. */
export const UNTITLED_DYNAMIC = 'Untitled dynamic';

/** The longest saved-dynamic name `/v2/user-dynamics` keeps. */
export const SAVED_DYNAMIC_NAME_MAX_LENGTH = 255;

/** What a saved dynamic is called: its name, or "Untitled dynamic" without one. */
export function savedDynamicName(savedDynamic: { label?: string | null }): string {
  return savedDynamic.label?.trim() || UNTITLED_DYNAMIC;
}

/** What unnamed model assumptions are called in Build's assumptions panel. */
export const UNTITLED_ASSUMPTIONS = 'Untitled assumptions';

/** Whether a reform's name is one the app gave it, not the user ("Draft reform" before). */
function isUntitledReform(name: string | null | undefined): boolean {
  const trimmed = (name ?? '').trim();
  return trimmed === '' || trimmed === UNTITLED_REFORM || trimmed === 'Draft reform';
}

/** Whether a report's name is one the app gave it. Only one that ran no reform was called "Current law". */
export function isUntitledReport(name: string | null | undefined, ranReform: boolean): boolean {
  return isUntitledReform(name) || (!ranReform && name?.trim() === CURRENT_LAW_REPORT_TITLE);
}

/** What a report with no name of its own is called: by whether it runs a reform. */
export function unnamedReportTitle(runsReform: boolean): string {
  return runsReform ? UNTITLED_REFORM : CURRENT_LAW_REPORT_TITLE;
}

/**
 * The app's name for a report after a change: "Untitled reform" once it runs
 * a reform, "Current law" once it runs none. Null when the report keeps the
 * name it has: a person gave it, or the report runs a reform as it did.
 */
export function appTitleAfterChange(
  name: string,
  { ranReform, runsReform }: { ranReform: boolean; runsReform: boolean }
): string | null {
  return isUntitledReport(name, ranReform) && !(ranReform && runsReform)
    ? unnamedReportTitle(runsReform)
    : null;
}
