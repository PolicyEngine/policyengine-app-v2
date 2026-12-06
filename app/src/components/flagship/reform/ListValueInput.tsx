import { useSelector } from 'react-redux';
import { Checkbox } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { canEmptyNameList, checkedNameList, nameListOptions } from '@/libs/flagship/nameList';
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
}

/** Why the last name can't be unticked. */
export const KEEP_ONE_NAME = 'Keep at least one: the model reads an empty list as none at all.';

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
}: ListValueInputProps) {
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const options = nameListOptions(value, baseline, getCurrentValue(param.values));
  const checked = new Set(isNameList(value) ? value : []);
  const keepLast = checked.size === 1 && !canEmptyNameList(param.values);

  const toggle = (name: string, keep: boolean) => {
    const next = new Set(checked);
    if (keep) {
      next.add(name);
    } else {
      next.delete(name);
    }
    onChange(checkedNameList(options, next));
  };

  return (
    <div
      role="group"
      aria-label={ariaLabel ?? `New value for ${param.label}`}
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
        const locked = isChecked && keepLast;
        const label: string | undefined = variables?.[name]?.label;
        return (
          <label
            key={name}
            title={locked ? KEEP_ONE_NAME : undefined}
            className={locked ? 'tw:cursor-not-allowed' : 'tw:cursor-pointer'}
            style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}
          >
            <Checkbox
              checked={isChecked}
              disabled={locked}
              onCheckedChange={(next) => toggle(name, next === true)}
              style={{ marginTop: 2 }}
            />
            <span style={{ color: isChecked ? colors.text.primary : colors.text.secondary }}>
              {label && label !== name ? label : name}
              {label && label !== name && (
                <span
                  style={{
                    marginLeft: spacing.xs,
                    fontSize: typography.fontSize.xs,
                    color: colors.text.tertiary,
                  }}
                >
                  {name}
                </span>
              )}
            </span>
          </label>
        );
      })}
      {keepLast && (
        <span style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}>
          {KEEP_ONE_NAME}
        </span>
      )}
    </div>
  );
}
