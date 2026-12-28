import type { ComponentProps, ReactNode } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import { colors, typography } from '@/designTokens';

interface PickerButtonProps extends Omit<
  ComponentProps<'button'>,
  'aria-label' | 'children' | 'className' | 'style' | 'title'
> {
  icon: ReactNode;
  label: string;
  choice: string;
  /** Keeps the choice on one line this wide, in px, and shortens a longer one. */
  choiceMaxWidth?: number;
  /** Shown when the pointer rests on the choice, such as a shortened one in full. */
  choiceTitle?: string;
  open: boolean;
}

/**
 * The button that opens a picker of a report's run: its year, its population
 * or what it is compared with. The label sits over the choice, so a row of
 * them fits on one line. A choice that doesn't fit goes onto more lines, so
 * two long names never look the same.
 */
export default function PickerButton({
  icon,
  label,
  choice,
  choiceMaxWidth,
  choiceTitle,
  open,
  ...trigger
}: PickerButtonProps) {
  return (
    <button
      type="button"
      {...trigger}
      aria-label={`${label}: ${choice}`}
      className="tw:inline-flex tw:cursor-pointer tw:items-center tw:gap-sm tw:self-stretch tw:rounded-md tw:border tw:border-input tw:bg-white tw:px-3 tw:py-xs tw:text-left tw:text-sm tw:shadow-xs tw:transition-colors tw:hover:border-primary-500"
      style={{
        fontFamily: typography.fontFamily.primary,
        maxWidth: '100%',
        // 44px, as the bar's other controls. FlagshipShell's 40px for menu
        // buttons on phones would win over a class.
        minHeight: 44,
      }}
    >
      <span
        aria-hidden
        style={{ display: 'inline-flex', flexShrink: 0, color: colors.text.tertiary }}
      >
        {icon}
      </span>
      <span className="tw:flex tw:min-w-0 tw:flex-col tw:leading-tight">
        <span
          className="tw:truncate"
          style={{ fontSize: typography.fontSize.xs, color: colors.text.tertiary }}
        >
          {label}
        </span>
        <span
          // A single word wider than the button still ends with "…".
          className={choiceMaxWidth ? 'tw:truncate' : 'tw:overflow-hidden tw:text-ellipsis'}
          // On the button, a screen reader would read it out after the button's name.
          title={choiceTitle}
          style={{
            maxWidth: choiceMaxWidth,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
          }}
        >
          {choice}
        </span>
      </span>
      <IconChevronDown
        size={14}
        aria-hidden
        style={{
          flexShrink: 0,
          color: colors.text.tertiary,
          transform: open ? 'rotate(180deg)' : undefined,
          transition: 'transform 160ms ease',
        }}
      />
    </button>
  );
}
