import { useId, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Checkbox } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  checkedNameList,
  hasNonSummedListNames,
  lockedNameListItems,
  mergeNameLists,
  nameListOptions,
} from '@/libs/flagship/nameList';
import type { RootState } from '@/store';
import { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { getCurrentValue, isNameList } from '@/utils/parameterValues';

interface ListValueInputProps {
  param: ParameterMetadata;
  value: unknown;
  onChange: (value: string[]) => void;
  /** Current law for the value's year: its names lead the list. */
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
  /** Other names the list has held (in other years), offered too. */
  listNames?: readonly string[];
}

/** Why the last name can't be unticked. */
export const KEEP_ONE_NAME = 'Keep at least one: the model reads an empty list as none at all.';
export const KEEP_ONE_SUMMED_NAME =
  'Keep at least one program besides SSI: the model excludes SSI when summing this list.';

/**
 * A checklist for a list of names, such as the programs that make a
 * family eligible for SNAP: each name current law lists, ticked while
 * the reform keeps it. It offers only names the model already reads in
 * this parameter (see libs/flagship/nameList), so it can't set a name the
 * model would reject. A variable shows its label, with its name beside it.
 */
export default function ListValueInput({
  param,
  value,
  onChange,
  baseline,
  ariaLabel,
  original,
  listNames,
}: ListValueInputProps) {
  const hintId = useId();
  const variables = useSelector((state: RootState) => state.metadata.variables);
  // The value the row opened with, for this parameter: what unticking and
  // ticking again comes back to when no `original` is given.
  const openedRef = useRef<{ key: string | undefined; value: unknown }>({
    key: param.parameter,
    value,
  });
  if (openedRef.current.key !== param.parameter) {
    openedRef.current = { key: param.parameter, value };
  }
  const currentLawValue = getCurrentValue(param.values);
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
  const options = nameListOptions(merged, baseline, currentLawValue);
  const checked = new Set(isNameList(value) ? value : []);
  const lockedItems = lockedNameListItems(checked, param);
  const hasLocked = lockedItems.size > 0;
  const lockHint =
    hasNonSummedListNames(param.parameter) && checked.size > 1
      ? KEEP_ONE_SUMMED_NAME
      : KEEP_ONE_NAME;

  const toggle = (name: string, keep: boolean) => {
    const next = new Set(checked);
    if (keep) {
      next.add(name);
    } else {
      next.delete(name);
    }
    onChange(
      checkedNameList(
        merged,
        next,
        isNameList(original) ? original : openedRef.current.value,
        baseline ?? currentLawValue
      )
    );
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? `New value for ${param.label}`}
      aria-describedby={hasLocked ? hintId : undefined}
      className="tw:flex tw:flex-col"
      style={{
        gap: spacing.xs,
        maxHeight: 240,
        overflowY: 'auto',
        padding: `${spacing.xs} ${spacing.sm}`,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
        fontFamily: typography.fontFamily.primary,
        fontSize: typography.fontSize.sm,
      }}
    >
      {options.map((name) => {
        const isChecked = checked.has(name);
        const locked = isChecked && lockedItems.has(name);
        const label: string | undefined = variables?.[name]?.label;
        return (
          <label
            key={name}
            title={locked ? lockHint : undefined}
            className={locked ? 'tw:cursor-not-allowed' : 'tw:cursor-pointer'}
            style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}
          >
            <Checkbox
              checked={isChecked}
              disabled={locked}
              onCheckedChange={(next) => toggle(name, next === true)}
              className="tw:mt-0.5"
            />
            <span style={{ color: isChecked ? colors.text.primary : colors.text.secondary }}>
              {label && label !== name ? label : name}
              {label && label !== name && (
                <span
                  style={{
                    marginLeft: spacing.xs,
                    fontSize: typography.fontSize.xs,
                    color: colors.text.secondary,
                  }}
                >
                  {name}
                </span>
              )}
            </span>
          </label>
        );
      })}
      {hasLocked && (
        <span
          id={hintId}
          style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
        >
          {lockHint}
        </span>
      )}
    </div>
  );
}
