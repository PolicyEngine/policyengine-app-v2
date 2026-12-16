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
}

/** Why the last name can't be unticked. */
export const KEEP_ONE_NAME = 'Keep at least one: the model reads an empty list as none at all.';
/** Why a name the model needs can't be unticked. */
export const NEEDED_NAME = "Can't be removed: without it the model can't calculate this list.";
/** Said in place of a checklist with no names. */
export const NOTHING_TO_REMOVE = 'Current law lists no names here, so there is nothing to remove.';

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
  return `Keep at least one name besides ${names}: the model can't calculate this list with only ${names}.`;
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
    gap: spacing.xs,
    maxHeight: 240,
    overflowY: 'auto',
    padding: `${spacing.xs} ${spacing.sm}`,
    border: `1px solid ${colors.border.light}`,
    borderRadius: spacing.radius.container,
    background: colors.background.primary,
    fontFamily: typography.fontFamily.primary,
    fontSize: typography.fontSize.sm,
  };

  if (labels.status !== 'ready') {
    // On API v2 the names wait for their labels, rather than show codes.
    return (
      <div className="tw:flex tw:flex-col" style={frame}>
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
        className="tw:flex tw:flex-col"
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
      className="tw:flex tw:flex-col"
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
            style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}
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
