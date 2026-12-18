import { useSelector } from 'react-redux';
import { VariableNamesFailed, VariableNamesLoading } from '@/components/flagship/V3VariablesGate';
import { FOREVER } from '@/constants';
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
 * page that shows it loads; without them, `baselineValue` holds throughout.
 */
export default function ListChangeText({
  path,
  intervals,
  baselineValue,
}: {
  path: string;
  /** The reform's dated lists. */
  intervals: readonly ValueInterval[];
  baselineValue?: unknown;
}) {
  const countryId = useCurrentCountry();
  const labels = useNameLabels();
  const values = useSelector((state: RootState) => state.metadata.parameters?.[path]?.values);
  if (labels.status === 'loading') {
    return <VariableNamesLoading />;
  }
  if (labels.status === 'error') {
    return <VariableNamesFailed onRetry={labels.retry} />;
  }
  const words = labels.forList(path, ...intervals.map((interval) => interval.value));
  const lines = listChangeLines(intervals, values, baselineValue, words, countryId);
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
 * list beside a change; or, with `comparedWith`, what it takes out of that
 * list and puts in ("removes …; adds …"), with no dates. On API v2 it
 * waits for the labels.
 */
export function ListText({
  path,
  list,
  comparedWith,
  otherLists = [],
}: {
  path: string;
  list: readonly string[];
  comparedWith?: readonly string[];
  /** The other lists shown for the same parameter, which the labels' rule reads too. */
  otherLists?: readonly unknown[];
}) {
  const labels = useNameLabels();
  if (labels.status === 'loading') {
    return <VariableNamesLoading />;
  }
  if (labels.status === 'error') {
    return <VariableNamesFailed onRetry={labels.retry} />;
  }
  const words = labels.forList(path, list, comparedWith, ...otherLists);
  return <>{comparedWith ? words.changeText(comparedWith, list) : words.listText(list)}</>;
}
