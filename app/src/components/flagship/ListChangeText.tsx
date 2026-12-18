import type { ReactNode } from 'react';
import { useSelector } from 'react-redux';
import BulletedLists from '@/components/flagship/BulletedLists';
import {
  VARIABLE_NAMES_FAILED,
  VariableNamesFailed,
  VariableNamesLoading,
} from '@/components/flagship/V3VariablesGate';
import { FOREVER } from '@/constants';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useNameLabels, type ListWords } from '@/hooks/useNameLabels';
import { dayLabel } from '@/libs/flagship/draftLabels';
import { NO_CHANGE, type NameBlock } from '@/libs/flagship/nameLabels';
import { nameListChangePeriods, type NameListChangePeriod } from '@/libs/flagship/nameList';
import type { RootState } from '@/store';
import type { ValueInterval, ValuesList } from '@/types/subIngredients/valueInterval';

const isYearStart = (date: string) => date.endsWith('-01-01');
const isYearEnd = (date: string) => date.endsWith('-12-31');

/** When a period's change applies: "from 2026", "from 2026 to 2028", "in 2027". */
function periodText(period: NameListChangePeriod, countryId: string): string {
  const start = isYearStart(period.startDate)
    ? period.startDate.slice(0, 4)
    : dayLabel(period.startDate, countryId);
  if (period.endDate === FOREVER) {
    return `from ${start}`;
  }
  const end = isYearEnd(period.endDate)
    ? period.endDate.slice(0, 4)
    : dayLabel(period.endDate, countryId);
  return start === end ? `in ${start}` : `from ${start} to ${end}`;
}

/**
 * A reform's list compared with current law, period by period: what it
 * removes and adds at each date where either changes, from the reform's
 * first interval on, with neighbouring dates that change it the same way
 * joined. Empty when it changes nothing.
 */
export function listChangeBlocks(
  intervals: readonly ValueInterval[],
  values: ValuesList | undefined | null,
  baselineValue: unknown,
  words: ListWords,
  countryId: string
): NameBlock[] {
  return nameListChangePeriods(intervals, values, baselineValue).flatMap((period) =>
    words.change(period.baseline, period.value, periodText(period, countryId))
  );
}

/** Where a long list's button can't go, inside another button, `rest` is 'text' (see BulletedLists). */
type Rest = 'button' | 'text';

/**
 * What a reform does to a list, by label: "Removes from 2026", then each
 * option it removes in a row of its own, for each period it changes the
 * list differently. On API v2 it waits for the labels, and says so if they
 * fail. Current law's dated values come from the metadata store, which
 * every page that shows it loads; without them, `baselineValue` holds
 * throughout.
 */
export default function ListChangeText({
  path,
  intervals,
  baselineValue,
  rest,
}: {
  path: string;
  /** The reform's dated lists. */
  intervals: readonly ValueInterval[];
  baselineValue?: unknown;
  rest?: Rest;
}) {
  const countryId = useCurrentCountry();
  const values = useSelector((state: RootState) => state.metadata.parameters?.[path]?.values);
  return (
    <WithListWords path={path} lists={intervals.map((interval) => interval.value)} rest={rest}>
      {(words) => {
        const blocks = listChangeBlocks(intervals, values, baselineValue, words, countryId);
        return blocks.length > 0 ? <BulletedLists blocks={blocks} rest={rest} /> : NO_CHANGE;
      }}
    </WithListWords>
  );
}

/**
 * A list's options by label, an option a row, such as current law's list
 * beside a change; or, with `comparedWith`, what it takes out of that list
 * and puts in, with no dates. On API v2 it waits for the labels.
 */
export function ListText({
  path,
  list,
  comparedWith,
  otherLists = [],
  rest,
}: {
  path: string;
  list: readonly string[];
  comparedWith?: readonly string[];
  /** The other lists shown for the same parameter, which the labels' rule reads too. */
  otherLists?: readonly unknown[];
  rest?: Rest;
}) {
  return (
    <WithListWords path={path} lists={[list, comparedWith, ...otherLists]} rest={rest}>
      {(words) => <ListBlocks words={words} list={list} comparedWith={comparedWith} rest={rest} />}
    </WithListWords>
  );
}

/** A list, or with `comparedWith` its change, in words already in hand. */
export function ListBlocks({
  words,
  list,
  comparedWith,
  rest,
}: {
  words: ListWords;
  list: readonly string[];
  comparedWith?: readonly string[];
  rest?: Rest;
}) {
  const blocks = comparedWith ? words.change(comparedWith, list) : [{ labels: words.labels(list) }];
  return blocks.length > 0 ? <BulletedLists blocks={blocks} rest={rest} /> : <>{NO_CHANGE}</>;
}

/**
 * Shows a list in its words once the labels are in; until then, that they
 * load or failed. A failure offers to try again, except inside another
 * button, where no button can go: Build's row opens to a checklist that
 * offers it.
 */
function WithListWords({
  path,
  lists,
  rest,
  children,
}: {
  path: string;
  /** Every list shown for the parameter, which the labels' rule reads. */
  lists: readonly unknown[];
  rest?: Rest;
  children: (words: ListWords) => ReactNode;
}) {
  const labels = useNameLabels();
  if (labels.status === 'loading') {
    return <VariableNamesLoading />;
  }
  if (labels.status === 'error') {
    return rest === 'text' ? VARIABLE_NAMES_FAILED : <VariableNamesFailed onRetry={labels.retry} />;
  }
  return <>{children(labels.forList(path, ...lists))}</>;
}
