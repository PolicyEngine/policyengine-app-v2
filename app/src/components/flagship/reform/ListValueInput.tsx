import { useId, useRef } from 'react';
import { useSelector } from 'react-redux';
import { Checkbox } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  checkedNameList,
  hasNonSummedListNames,
  lockedNameListItems,
  nameListOptions,
  nameListTemplate,
  namesInLists,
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
   * Names the list held when it came into the draft or report (a saved
   * reform's), offered even after they are unticked and the row reopens.
   */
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
  listNames,
}: ListValueInputProps) {
  const hintId = useId();
  const variables = useSelector((state: RootState) => state.metadata.variables);
  // Remember every name the list has held, so unticking one leaves it there
  // to tick again. `listNames` carries a saved reform's names past a remount
  // (the row closed and opened again).
  const retainedRef = useRef<{ key: string | undefined; names: string[] }>({
    key: param.parameter,
    names: [],
  });
  if (retainedRef.current.key !== param.parameter) {
    retainedRef.current = { key: param.parameter, names: [] };
  }
  // Each name as many times as a list held it, so ticking a saved name again
  // restores every entry; the checklist shows it once (nameListOptions).
  retainedRef.current.names = namesInLists(retainedRef.current.names, listNames, value);
  const currentLawValue = getCurrentValue(param.values);
  const template = nameListTemplate(retainedRef.current.names, baseline, currentLawValue, value);
  const options = nameListOptions(retainedRef.current.names, baseline, currentLawValue, value);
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
    onChange(checkedNameList(template, next, value));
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
