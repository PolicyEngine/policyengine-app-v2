import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import BulletedLists, { OptionDot } from '@/components/flagship/BulletedLists';
import { measureTextWidth } from '@/components/flagship/report/charts/barLayout';
import { VariableNamesFailed, VariableNamesLoading } from '@/components/flagship/V3VariablesGate';
import { Checkbox } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useNameLabels, type ListWords } from '@/hooks/useNameLabels';
import { blocksText, NO_OPTIONS, type NameBlock } from '@/libs/flagship/nameLabels';
import {
  checkedNameList,
  lockedNameListItems,
  mergeNameLists,
  nameListOptions,
  type NameListLockReason,
  type NameListWindow,
} from '@/libs/flagship/nameList';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { getCurrentValue, isNameList } from '@/utils/parameterValues';

interface ListValueInputProps {
  param: ParameterMetadata;
  value: unknown;
  onChange: (value: string[]) => void;
  /**
   * The list the checklist shows as current law: current law on its date
   * (its year's, its range's or its period's start). Without it, today's.
   */
  baseline?: unknown;
  /** The list's name, where no labelled wrapper names it. */
  ariaLabel?: string;
  /**
   * The list this value came in with (a saved reform's or a report's, for
   * this value's year or period). Unticking a name and ticking it again
   * gives back its entries, in this list's order and count, even after the
   * row closes and opens again. Without it, the value the row opened with.
   */
  original?: unknown;
  /** Other names the list has held (in other years): they set a name's count, never a row. */
  listNames?: readonly string[];
  /**
   * The dates the change applies to, from `from` to `to`: a name stays
   * ticked if unticking it would break a lock on any of them (see
   * `listsFromYear`). Without them, only the ticked list is checked.
   */
  dates?: NameListWindow;
  /**
   * The checklist sits beside current law's list (see ListsSideBySide): it
   * takes that list's width, and while the two sit side by side it shows
   * every row, so each option stays level with current law's. Stacked, on a
   * narrower row, it scrolls as it does on its own.
   */
  beside?: BesideLayout;
}

/** Why the last name can't be unticked. */
export const KEEP_ONE_NAME = 'Keep at least one: the model reads an empty list as none at all.';
/** Why a name the model needs can't be unticked. */
export const NEEDED_NAME = "Can't be removed: without it the model can't calculate this list.";

/**
 * Why a name stays ticked: a sentence, and, where the model can't calculate
 * the list with only some options, those options under it. One such option
 * is named in the sentence.
 */
export function lockReason(
  reason: NameListLockReason,
  words: ListWords
): NameBlock & { heading: string } {
  if (reason.kind === 'needed') {
    return { heading: NEEDED_NAME, labels: [] };
  }
  if (reason.kind === 'empty') {
    return { heading: KEEP_ONE_NAME, labels: [] };
  }
  const labels = words.labels(reason.names);
  return labels.length === 1
    ? {
        heading: `Keep at least one option besides ${labels[0]}: the model can't calculate this list with only ${labels[0]}.`,
        labels: [],
      }
    : {
        heading:
          "Keep at least one option besides these. The model can't calculate this list with only these options:",
        labels,
      };
}

/**
 * How current law's list and the checklist beside it lay out (see
 * ListsSideBySide): one width for both, so each option sits level with its
 * own, and whether they stack.
 */
export interface BesideLayout {
  /** Side by side, each box's width; stacked, each is a scrollbar wider (see besideBoxWidth). */
  width: number;
  /** Stacked, on a row too narrow for both, each long list scrolls. */
  stacked: boolean;
}

/** The narrowest current law's list and the checklist beside it get. */
export const BESIDE_WIDTH = 320;
/** The gap between current law's list and the checklist beside it. */
export const BESIDE_GAP = 16;
/**
 * Room for a scrollbar that takes width (Windows, Linux, a Mac with a
 * mouse): stacked boxes scroll, so each gets this much more.
 */
const SCROLLBAR_ROOM = 16;
/**
 * How much wider than they need stacked boxes' container must grow before
 * they go back side by side: the page's own scrollbar can come and go as
 * they stack, narrowing the row by nearly its own width (Build's margins
 * scale with the window), and at 17 px or more it outgrows SCROLLBAR_ROOM.
 * This covers scrollbars up to about 40 px.
 */
const UNSTACK_SLACK = 40;
/**
 * A row's width other than its label: the frame's border and padding, then
 * the box (or current law's dot) and the gap after it.
 */
const ROW_CHROME = 2 + 2 * parseFloat(spacing.sm) + 16 + parseFloat(spacing.sm);

/**
 * The width of current law's list and of the checklist beside it, side by
 * side: wide enough that no option wraps, BESIDE_WIDTH at least. Labels are measured
 * as the charts measure text, with a little room for rounding: no more,
 * since wider boxes stack sooner.
 */
export function besideListWidth(labels: readonly string[]): number {
  const fontSize = parseFloat(typography.fontSize.sm);
  const widest = Math.max(0, ...labels.map((label) => measureTextWidth(label, fontSize)));
  return Math.max(BESIDE_WIDTH, Math.ceil(widest * 1.01) + ROW_CHROME + 2);
}

/**
 * A checklist's frame, which current law's list beside it shares. On its
 * own a long checklist scrolls; beside current law's list it takes that
 * list's width (at most its field's), and scrolls only once stacked under
 * it.
 */
function listFrame(beside: BesideLayout | undefined): React.CSSProperties {
  const scrolls = !beside || beside.stacked;
  return {
    gap: spacing.xs,
    padding: `${spacing.xs} ${spacing.sm}`,
    border: `1px solid ${colors.border.light}`,
    borderRadius: spacing.radius.container,
    boxSizing: 'border-box',
    fontFamily: typography.fontFamily.primary,
    fontSize: typography.fontSize.sm,
    ...(beside ? { width: besideBoxWidth(beside), maxWidth: '100%' } : {}),
    ...(scrolls ? { maxHeight: 240, overflowY: 'auto' } : {}),
  };
}

/** A box's width beside current law: once stacked, where it may scroll, wider by a scrollbar. */
export function besideBoxWidth(beside: BesideLayout): number {
  return beside.stacked ? beside.width + SCROLLBAR_ROOM : beside.width;
}

/** How wide a pair is: both boxes and the gap, or stacked, one box. */
export function besidePairWidth(beside: BesideLayout): number {
  return beside.stacked ? besideBoxWidth(beside) : 2 * beside.width + BESIDE_GAP;
}

/** A frame's classes: a column of rows. */
const FRAME_CLASS = 'tw:flex tw:flex-col';

/** A parameter's lists, whose names a pair of boxes may show. */
export interface ShownLists {
  path: string;
  lists: readonly unknown[];
}

/**
 * The container for current law's list and its checklist, side by side
 * (Build's opened row, and Custom dates), or for several such pairs, each
 * in a BesideRow: one width for every box, from every label any may show
 * (see besideListWidth). The container measures itself, since that width
 * depends on the labels: narrower than two lists and the gap, each pair
 * stacks and each long list scrolls. In a row that wraps, it stays beside
 * the dates on its left while one box fits there, stacking rather than
 * moving below them. `shown` are the lists whose names the boxes may show.
 */
export function ListsSideBySide({
  shown,
  children,
}: {
  shown: readonly ShownLists[];
  children: (beside: BesideLayout) => React.ReactNode;
}) {
  const labels = useNameLabels();
  const labelKey =
    labels.status === 'ready'
      ? shown
          .flatMap(({ path, lists }) => {
            const names = new Set(lists.flatMap((list) => (isNameList(list) ? list : [])));
            return [...names].map(labels.forList(path, ...lists).label);
          })
          .join('\n')
      : '';
  // Measured once for each set of labels, not on every tick of a box.
  const width = useMemo(() => besideListWidth(labelKey ? labelKey.split('\n') : []), [labelKey]);
  const pairWidth = besidePairWidth({ width, stacked: false });
  const containerRef = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }
    const measure = () => {
      const available = container.getBoundingClientRect().width;
      // Nothing laid out (hidden, or no layout at all): side by side. Once
      // stacked, they go back only with UNSTACK_SLACK to spare, so a page
      // scrollbar that the stacking shows or hides can't flip them.
      setStacked(
        (wasStacked) =>
          available > 0 && available < pairWidth - 0.5 + (wasStacked ? UNSTACK_SLACK : 0)
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [pairWidth]);
  return (
    <div
      ref={containerRef}
      data-list-pair
      // Its basis is one stacked box, stacked or not, so it wraps below the
      // dates only where not even that fits beside them, as on a phone.
      style={{ flex: `1 1 ${besideBoxWidth({ width, stacked: true })}px`, minWidth: 0 }}
    >
      {children({ width, stacked })}
    </div>
  );
}

/** Current law's list and its checklist: side by side, or one under the other (see ListsSideBySide). */
export function BesideRow({
  beside,
  children,
}: {
  beside: BesideLayout;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: beside.stacked ? 'column' : 'row',
        // Stacked, each field takes the container's width, so on a phone
        // its box shrinks to fit (its width is at most 100%).
        alignItems: beside.stacked ? 'stretch' : 'flex-start',
        gap: `${spacing.md} ${BESIDE_GAP}px`,
      }}
    >
      {children}
    </div>
  );
}

/** A checklist's row: its box, then its label. Current law's lines lay out alike. */
const LIST_ROW: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: spacing.sm,
};

/**
 * Current law's list beside its checklist (Build's opened row, in New
 * value and Custom dates): an option
 * a line, by label, in the order the checklist leads with (current law's
 * own), in the checklist's frame, width and row layout, so each option
 * sits level with its own box. Each line's hover text is its code, as on
 * the checklist. `value` and `original` are the checklist's, so a name
 * reads by the same label in both.
 */
export function CurrentLawNameList({
  path,
  list,
  value,
  original,
  label,
  beside,
}: {
  path: string;
  list: readonly string[];
  value?: unknown;
  original?: unknown;
  /** The list's accessible name: the field's heading. */
  label: string;
  /** Its width beside the checklist, and whether the two stack. */
  beside: BesideLayout;
}) {
  const labels = useNameLabels();
  const frame: React.CSSProperties = {
    ...listFrame(beside),
    margin: 0,
    listStyle: 'none',
    // The quiet box current law reads in, with the checklist's border width.
    borderColor: colors.gray[100],
    background: colors.gray[100],
    color: colors.text.secondary,
  };
  if (labels.status !== 'ready') {
    return (
      <div className={FRAME_CLASS} style={frame}>
        {labels.status === 'loading' ? (
          <VariableNamesLoading />
        ) : (
          <VariableNamesFailed onRetry={labels.retry} />
        )}
      </div>
    );
  }
  const words = labels.forList(path, value, list, original);
  const names = nameListOptions(undefined, list);
  if (names.length === 0) {
    return (
      <div className={FRAME_CLASS} style={frame}>
        {NO_OPTIONS}
      </div>
    );
  }
  return (
    <ul
      aria-label={label}
      // Once stacked it scrolls, and its entries take no focus, so the list
      // itself does: otherwise Safari's keyboard readers can't scroll it.
      // Side by side it doesn't scroll, and takes none.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={beside.stacked ? 0 : undefined}
      className={FRAME_CLASS}
      style={frame}
    >
      {names.map((name) => (
        <li key={name} title={name} style={LIST_ROW}>
          {/* The checkbox's place, holding a dot: the line starts where a label does. */}
          <span
            aria-hidden
            className="tw:mt-0.5 tw:flex tw:size-4 tw:shrink-0 tw:items-center tw:justify-center"
          >
            <OptionDot />
          </span>
          <span>{words.label(name)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * A checklist for a list of names, such as the programs that make a
 * family eligible for SNAP: each name the list holds, ticked while the
 * reform keeps it. It shows only the names the value, the checklist's
 * current law (`baseline`) or the list its row came in with holds, so it
 * can't add a name current law lacks on its date. Each name reads by its
 * label (see useNameLabels), with its code in the row's hover text; a
 * name that stays ticked says why there too.
 */
export default function ListValueInput({
  param,
  value,
  onChange,
  baseline,
  ariaLabel,
  original,
  listNames,
  dates,
  beside,
}: ListValueInputProps) {
  const hintId = useId();
  const labels = useNameLabels();
  // The value the row opened with, for this parameter and these dates:
  // what unticking and ticking again comes back to when no `original` is given.
  const openedKey = `${param.parameter}|${dates?.from ?? ''}`;
  const openedRef = useRef<{ key: string; value: unknown }>({ key: openedKey, value });
  if (openedRef.current.key !== openedKey) {
    openedRef.current = { key: openedKey, value };
  }
  const currentLawValue = getCurrentValue(param.values);
  const shownLaw = baseline ?? currentLawValue;
  const cameWith = isNameList(original) ? original : openedRef.current.value;
  // Every name the checklist can set, in the order and count the value takes
  // (see mergeNameLists): the value's own first, so a toggle leaves the other
  // names as they are.
  const merged = mergeNameLists(
    value,
    original,
    openedRef.current.value,
    baseline,
    currentLawValue,
    listNames ? [...listNames] : undefined
  );
  // A row for each name the value, current law on the checklist's date or
  // the list the row came in with holds: never one it would have to add.
  const shown = new Set(
    [value, shownLaw, cameWith].flatMap((list) => (isNameList(list) ? list : []))
  );
  // Current law's names on the checklist's date lead, in its order (see nameListOptions).
  const options = nameListOptions(merged, baseline, currentLawValue).filter((name) =>
    shown.has(name)
  );
  const ticked = isNameList(value) ? value : [];
  const checked = new Set(ticked);
  const locks = lockedNameListItems(ticked, param, shownLaw, dates);
  const words = labels.forList(param.parameter, value, shownLaw, cameWith);
  const lockedShown = options.filter((name) => checked.has(name) && locks.has(name));
  // Each reason once, however many options it keeps ticked.
  const hints = [
    ...new Map(
      lockedShown
        .map((name) => lockReason(locks.get(name)!, words))
        .map((reason) => [blocksText([reason]), reason])
    ).values(),
  ];

  const toggle = (name: string, keep: boolean) => {
    const next = new Set(checked);
    if (keep) {
      next.add(name);
    } else {
      next.delete(name);
    }
    onChange(checkedNameList(merged, next, cameWith, shownLaw));
  };

  const frame: React.CSSProperties = {
    ...listFrame(beside),
    background: colors.background.primary,
  };

  if (labels.status !== 'ready') {
    // On API v2 the names wait for their labels, rather than show codes.
    return (
      <div className={FRAME_CLASS} style={frame}>
        {labels.status === 'loading' ? (
          <VariableNamesLoading />
        ) : (
          <VariableNamesFailed onRetry={labels.retry} />
        )}
      </div>
    );
  }

  if (options.length === 0) {
    return (
      <div
        role="group"
        aria-label={ariaLabel ?? `New value for ${param.label}`}
        className={FRAME_CLASS}
        style={{ ...frame, color: colors.text.secondary }}
      >
        {NO_OPTIONS}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? `New value for ${param.label}`}
      aria-describedby={hints.length > 0 ? hintId : undefined}
      className={FRAME_CLASS}
      style={frame}
    >
      {options.map((name) => {
        const isChecked = checked.has(name);
        const lock = isChecked ? locks.get(name) : undefined;
        return (
          <label
            key={name}
            // The code, and for a name that stays ticked, why.
            title={lock ? `${name}\n${blocksText([lockReason(lock, words)])}` : name}
            className={lock ? 'tw:cursor-not-allowed' : 'tw:cursor-pointer'}
            style={LIST_ROW}
          >
            <Checkbox
              checked={isChecked}
              disabled={Boolean(lock)}
              onCheckedChange={(next) => toggle(name, next === true)}
              className="tw:mt-0.5"
            />
            <span style={{ color: isChecked ? colors.text.primary : colors.text.secondary }}>
              {words.label(name)}
            </span>
          </label>
        );
      })}
      {hints.length > 0 && (
        <span
          id={hintId}
          style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
        >
          <BulletedLists blocks={hints} />
        </span>
      )}
    </div>
  );
}
