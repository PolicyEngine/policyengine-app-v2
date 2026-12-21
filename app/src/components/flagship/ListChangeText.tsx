import type { ReactNode } from 'react';
import { useSelector } from 'react-redux';
import BulletedLists, { type ListRest } from '@/components/flagship/BulletedLists';
import {
  VARIABLE_NAMES_FAILED,
  VariableNamesFailed,
  VariableNamesLoading,
} from '@/components/flagship/V3VariablesGate';
import { FOREVER } from '@/constants';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useNameLabels, type ListWords, type NameLabels } from '@/hooks/useNameLabels';
import { dayLabel } from '@/libs/flagship/draftLabels';
import { CHANGE_HEADINGS, NO_CHANGE, type NameBlock } from '@/libs/flagship/nameLabels';
import {
  byDateThenKind,
  nameListChangePeriods,
  nameListChangeSpans,
  type NameListChangeSpan,
} from '@/libs/flagship/nameList';
import type { RootState } from '@/store';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import type { ValueInterval } from '@/types/subIngredients/valueInterval';

const isYearStart = (date: string) => date.endsWith('-01-01');
const isYearEnd = (date: string) => date.endsWith('-12-31');

/**
 * When a change applies: "from 2026", "from 2026 to 2028", "in 2027", or,
 * where it starts or ends within a year, both dates as days: "from Jul 1,
 * 2026 to Dec 31, 2026", or "on Dec 31, 2026" for a single day.
 */
function spanText(span: NameListChangeSpan, countryId: string): string {
  const open = span.endDate === FOREVER;
  const wholeYears = isYearStart(span.startDate) && (open || isYearEnd(span.endDate));
  const written = (date: string) => (wholeYears ? date.slice(0, 4) : dayLabel(date, countryId));
  const start = written(span.startDate);
  if (open) {
    return `from ${start}`;
  }
  const end = written(span.endDate);
  if (start === end) {
    return wholeYears ? `in ${start}` : `on ${start}`;
  }
  return `from ${start} to ${end}`;
}

/** A list a reform changes. */
export interface ChangedList {
  path: string;
  /** Its name, where several lists show together. */
  name?: string;
  /** The reform's dated lists. */
  intervals: readonly ValueInterval[];
  /** Current law's list, for a parameter whose dated values aren't loaded. */
  baselineValue?: unknown;
}

/**
 * What a reform does to one or more lists, compared with current law on
 * every date: the options it removes under "Removed from 2026", the ones
 * it adds under "Added from 2026", each option once for the dates it is
 * out or in. Several lists share a heading, each under its name. Empty
 * when the reform changes nothing.
 */
export function listChangeBlocks(
  lists: readonly ChangedList[],
  parameters: ParameterMetadataCollection | undefined | null,
  nameLabels: NameLabels,
  countryId: string
): NameBlock[] {
  return lists
    .flatMap(({ path, name, intervals, baselineValue }) => {
      const words = nameLabels.forList(path, ...intervals.map((interval) => interval.value));
      return nameListChangeSpans(
        nameListChangePeriods(intervals, parameters?.[path]?.values, baselineValue)
      ).map((span) => ({ span, name, words }));
    })
    .sort((first, second) => byDateThenKind(first.span, second.span))
    .map(({ span, name, words }) => ({
      heading: `${CHANGE_HEADINGS[span.kind]} ${spanText(span, countryId)}`,
      listName: name,
      labels: words.labels(span.names),
    }));
}

/**
 * What a reform does to lists, by label, in full (see listChangeBlocks):
 * Build's "New value", and its changes in Custom dates. On API v2 it waits
 * for the labels, and says so if they fail, with a button to try again,
 * except `inButton` (most of Build's rows are buttons, which open to a
 * checklist that offers it). Current law's dated values come from the
 * metadata store, which every page that shows it loads; without them, a
 * list's `baselineValue` holds throughout.
 */
export default function ListChangeText({
  lists,
  inButton = false,
}: {
  lists: readonly ChangedList[];
  inButton?: boolean;
}) {
  const countryId = useCurrentCountry();
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  return (
    <WithNameLabels rest={inButton ? 'text' : 'button'}>
      {(nameLabels) => {
        const blocks = listChangeBlocks(lists, parameters, nameLabels, countryId);
        return blocks.length > 0 ? <BulletedLists blocks={blocks} rest="all" /> : NO_CHANGE;
      }}
    </WithNameLabels>
  );
}

/** 'text' in Build's rows, which take no button of a list's own. */
type Rest = Exclude<ListRest, 'all'>;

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
    <WithNameLabels rest={rest}>
      {(nameLabels) => (
        <ListBlocks
          words={nameLabels.forList(path, list, comparedWith, ...otherLists)}
          list={list}
          comparedWith={comparedWith}
          rest={rest}
        />
      )}
    </WithNameLabels>
  );
}

/** A list, or with `comparedWith` its whole change, in words already in hand. */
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
  if (!comparedWith) {
    return <BulletedLists blocks={[{ labels: words.labels(list) }]} rest={rest} />;
  }
  const change = words.change(comparedWith, list);
  return change.length > 0 ? <BulletedLists blocks={change} rest="all" /> : <>{NO_CHANGE}</>;
}

/**
 * Shows lists once the names' labels are in; until then, that they load or
 * failed. A failure offers to try again, except where a button can't go
 * (`rest` 'text').
 */
function WithNameLabels({
  rest,
  children,
}: {
  rest?: Rest;
  children: (nameLabels: NameLabels) => ReactNode;
}) {
  const nameLabels = useNameLabels();
  if (nameLabels.status === 'loading') {
    return <VariableNamesLoading />;
  }
  if (nameLabels.status === 'error') {
    return rest === 'text' ? (
      VARIABLE_NAMES_FAILED
    ) : (
      <VariableNamesFailed onRetry={nameLabels.retry} />
    );
  }
  return <>{children(nameLabels)}</>;
}
