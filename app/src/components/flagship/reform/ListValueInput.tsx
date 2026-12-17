import { useId, useRef } from 'react';
import { VariableNamesFailed, VariableNamesLoading } from '@/components/flagship/V3VariablesGate';
import { Checkbox } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useNameLabels, type ListWords } from '@/hooks/useNameLabels';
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
   * The checklist sits beside current law's list (see CurrentLawNameList):
   * it takes that list's width, and while the two sit side by side it shows
   * every row, so each option stays level with current law's. Stacked, on a
   * narrower row, it scrolls as it does on its own (see BESIDE_SCROLL).
   */
  besideCurrentLaw?: boolean;
}

/** Why the last name can't be unticked. */
export const KEEP_ONE_NAME = 'Keep at least one: the model reads an empty list as none at all.';
/** Why a name the model needs can't be unticked. */
export const NEEDED_NAME = "Can't be removed: without it the model can't calculate this list.";
/** Said in place of a checklist with no options. */
export const NOTHING_TO_REMOVE =
  'Current law lists no options here, so there is nothing to remove.';

/** A list of labels as a reader says it: "A", "A and B", "A, B and C". */
function joinedLabels(labels: readonly string[]): string {
  return labels.length <= 1
    ? (labels[0] ?? '')
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

/** Why a name stays ticked, in words. */
export function lockReasonText(reason: NameListLockReason, words: ListWords): string {
  if (reason.kind === 'needed') {
    return NEEDED_NAME;
  }
  if (reason.kind === 'empty') {
    return KEEP_ONE_NAME;
  }
  const names = joinedLabels(reason.names.map(words.label));
  return `Keep at least one option besides ${names}: the model can't calculate this list with only ${names}.`;
}

/**
 * The width of a checklist and of current law's list beside it: one
 * width, so a label wraps alike in both and each option sits level with
 * its own.
 */
export const BESIDE_WIDTH = 320;
/** The gap between current law's list and the checklist beside it. */
export const BESIDE_GAP = 16;
/**
 * How wide the container holding current law's list and the checklist
 * must be for them to sit side by side: two lists and the gap. The
 * classes below say it as a number, since Tailwind reads them as written.
 */
export const BESIDE_PAIR_WIDTH = 2 * BESIDE_WIDTH + BESIDE_GAP;
/**
 * Side by side (their container at least BESIDE_PAIR_WIDTH wide) both
 * lists show every row, so each option stays level with its own; stacked,
 * on a narrower row, each long list scrolls as a checklist does on its own.
 */
const BESIDE_SCROLL =
  'tw:max-h-60 tw:overflow-y-auto tw:@min-[656px]:max-h-none tw:@min-[656px]:overflow-visible';

/**
 * A checklist's frame, which current law's list beside it shares. On its
 * own a long checklist scrolls; beside current law's list it takes that
 * list's width (at most its field's), and scrolls only once stacked under
 * it (see BESIDE_SCROLL).
 */
function listFrame(besideCurrentLaw: boolean): React.CSSProperties {
  return {
    gap: spacing.xs,
    padding: `${spacing.xs} ${spacing.sm}`,
    border: `1px solid ${colors.border.light}`,
    borderRadius: spacing.radius.container,
    boxSizing: 'border-box',
    fontFamily: typography.fontFamily.primary,
    fontSize: typography.fontSize.sm,
    ...(besideCurrentLaw
      ? { width: BESIDE_WIDTH, maxWidth: '100%' }
      : { maxHeight: 240, overflowY: 'auto' }),
  };
}

/** A frame's classes: a column, which beside current law scrolls only once stacked. */
const frameClass = (besideCurrentLaw: boolean) =>
  besideCurrentLaw ? `tw:flex tw:flex-col ${BESIDE_SCROLL}` : 'tw:flex tw:flex-col';

/** A checklist's row: its box, then its label. Current law's lines lay out alike. */
const LIST_ROW: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: spacing.sm,
};

/**
 * Current law's list beside its checklist (Build's opened row): an option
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
}: {
  path: string;
  list: readonly string[];
  value?: unknown;
  original?: unknown;
  /** The list's accessible name: the field's heading. */
  label: string;
}) {
  const labels = useNameLabels();
  const frame: React.CSSProperties = {
    ...listFrame(true),
    margin: 0,
    listStyle: 'none',
    // The quiet box current law reads in, with the checklist's border width.
    borderColor: colors.gray[100],
    background: colors.gray[100],
    color: colors.text.secondary,
  };
  if (labels.status !== 'ready') {
    return (
      <div className={frameClass(true)} style={frame}>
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
      <div className={frameClass(true)} style={frame}>
        {words.listText([])}
      </div>
    );
  }
  return (
    <ul
      aria-label={label}
      // Once stacked it scrolls, and its entries take no focus, so the list
      // itself does: otherwise Safari's keyboard readers can't scroll it.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      className={frameClass(true)}
      style={frame}
    >
      {names.map((name) => (
        <li key={name} title={name} style={LIST_ROW}>
          {/* The checkbox's place, holding a dot: the line starts where a label does. */}
          <span
            aria-hidden
            className="tw:mt-0.5 tw:flex tw:size-4 tw:shrink-0 tw:items-center tw:justify-center"
          >
            <span
              style={{ width: 5, height: 5, borderRadius: '50%', background: colors.gray[400] }}
            />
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
  besideCurrentLaw = false,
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
  const hints = [...new Set(lockedShown.map((name) => lockReasonText(locks.get(name)!, words)))];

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
    ...listFrame(besideCurrentLaw),
    background: colors.background.primary,
  };

  if (labels.status !== 'ready') {
    // On API v2 the names wait for their labels, rather than show codes.
    return (
      <div className={frameClass(besideCurrentLaw)} style={frame}>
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
        className={frameClass(besideCurrentLaw)}
        style={{ ...frame, color: colors.text.secondary }}
      >
        {NOTHING_TO_REMOVE}
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? `New value for ${param.label}`}
      aria-describedby={hints.length > 0 ? hintId : undefined}
      className={frameClass(besideCurrentLaw)}
      style={frame}
    >
      {options.map((name) => {
        const isChecked = checked.has(name);
        const lock = isChecked ? locks.get(name) : undefined;
        return (
          <label
            key={name}
            // The code, and for a name that stays ticked, why.
            title={lock ? `${name}\n${lockReasonText(lock, words)}` : name}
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
          {hints.join(' ')}
        </span>
      )}
    </div>
  );
}
