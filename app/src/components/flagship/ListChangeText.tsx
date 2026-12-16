import { useSelector } from 'react-redux';
import { VariableNamesFailed, VariableNamesLoading } from '@/components/flagship/V3VariablesGate';
import { CURRENT_YEAR, FOREVER } from '@/constants';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useNameLabels, type ListWords } from '@/hooks/useNameLabels';
import { dayLabel } from '@/libs/flagship/draftLabels';
import { nameListChangePeriods, type NameListChangePeriod } from '@/libs/flagship/nameList';
import type { RootState } from '@/store';
import type { ValueInterval, ValuesList } from '@/types/subIngredients/valueInterval';

const isYearStart = (date: string) => date.endsWith('-01-01');
const isYearEnd = (date: string) => date.endsWith('-12-31');

/** A period's change in words: "removes SSI from 2026", "removes SSI, 2026 to 2028". */
export function listChangePeriodText(
  period: NameListChangePeriod,
  words: ListWords,
  countryId: string
): string {
  const change = words.changeText(period.baseline, period.value);
  const start = isYearStart(period.startDate)
    ? period.startDate.slice(0, 4)
    : dayLabel(period.startDate, countryId);
  if (period.endDate === FOREVER) {
    return `${change} from ${start}`;
  }
  const end = isYearEnd(period.endDate)
    ? period.endDate.slice(0, 4)
    : dayLabel(period.endDate, countryId);
  return start === end ? `${change} in ${start}` : `${change}, ${start} to ${end}`;
}

/**
 * A reform's list compared with current law, period by period, in words:
 * at each date where either changes, from the reform's first interval on,
 * with neighbouring dates that change it the same way joined.
 */
export function listChangeLines(
  intervals: readonly ValueInterval[],
  values: ValuesList | undefined | null,
  baselineValue: unknown,
  words: ListWords,
  countryId: string
): string[] {
  const periods = nameListChangePeriods(intervals, values, baselineValue);
  return periods.length > 0
    ? periods.map((period) => listChangePeriodText(period, words, countryId))
    : ['no change'];
}

/**
 * What a reform does to a list, by label: "removes Eligibility for TANF
 * non-cash benefit from 2026", a line for each period it changes the list
 * differently. On API v2 it waits for the labels, and says so if they fail.
 * Current law's dated values come from the metadata store, which every
 * page that shows it loads; without them, or with `baselineThroughout`,
 * `baselineValue` holds throughout.
 */
export default function ListChangeText({
  path,
  intervals,
  value,
  baselineValue,
  baselineThroughout = false,
}: {
  path: string;
  /** The reform's dated lists; without them, `value` from this year on. */
  intervals?: readonly ValueInterval[];
  value?: unknown;
  baselineValue?: unknown;
  /**
   * Compare with `baselineValue` on every date, not current law's dated
   * values: a bill already in law, which today's values include, reads
   * against the law before it.
   */
  baselineThroughout?: boolean;
}) {
  const countryId = useCurrentCountry();
  const labels = useNameLabels();
  const storedValues = useSelector((state: RootState) => state.metadata.parameters?.[path]?.values);
  const values = baselineThroughout ? undefined : storedValues;
  if (labels.status === 'loading') {
    return <VariableNamesLoading />;
  }
  if (labels.status === 'error') {
    return <VariableNamesFailed onRetry={labels.retry} />;
  }
  const reform: readonly ValueInterval[] =
    intervals && intervals.length > 0
      ? intervals
      : [
          {
            startDate: `${CURRENT_YEAR}-01-01`,
            endDate: FOREVER,
            value: value as ValueInterval['value'],
          },
        ];
  const words = labels.forList(path, ...reform.map((interval) => interval.value));
  const lines = listChangeLines(reform, values, baselineValue, words, countryId);
  return lines.length === 1 ? (
    <>{lines[0]}</>
  ) : (
    <>
      {lines.map((line) => (
        <span key={line} style={{ display: 'block' }}>
          {line}
        </span>
      ))}
    </>
  );
}

/**
 * A list as its names' labels, comma-separated, such as current law's
 * list beside a change. On API v2 it waits for the labels.
 */
export function ListText({
  path,
  list,
  reformLists = [],
}: {
  path: string;
  list: readonly string[];
  /** The reform's lists for the same parameter, which the labels' rule reads too. */
  reformLists?: unknown[];
}) {
  const labels = useNameLabels();
  if (labels.status === 'loading') {
    return <VariableNamesLoading />;
  }
  if (labels.status === 'error') {
    return <VariableNamesFailed onRetry={labels.retry} />;
  }
  return <>{labels.forList(path, list, ...reformLists).listText(list)}</>;
}
