import type { ComponentProps, ReactNode } from 'react';
import { IconChevronDown } from '@tabler/icons-react';
import { colors, typography } from '@/designTokens';

interface PickerButtonProps extends Omit<
  ComponentProps<'button'>,
  'aria-label' | 'children' | 'className' | 'style'
> {
  icon: ReactNode;
  label: string;
  choice: string;
  /**
   * The end of the choice that shows whole when the rest is shortened, where
   * the end is what tells one choice from another: " 12th" of "California's 12th".
   */
  choiceEnd?: string;
  /** The widest the choice gets, in px, where the button has room for more. */
  choiceMaxWidth?: number;
  open: boolean;
}

/**
 * The button that opens a picker of a report's run: its year, its population
 * or what it is compared with. The label sits over the choice, so a row of
 * them fits on one line. Words that don't fit end with "…".
 */
export default function PickerButton({
  icon,
  label,
  choice,
  choiceEnd = '',
  choiceMaxWidth,
  open,
  ...trigger
}: PickerButtonProps) {
  const choiceStart = choice.slice(0, choice.length - choiceEnd.length);
  return (
    <button
      type="button"
      {...trigger}
      aria-label={`${label}: ${choice}`}
      // On a phone, half a row is too narrow for many choices with 12px at
      // each side.
      className="tw:inline-flex tw:h-11 tw:cursor-pointer tw:items-center tw:gap-xs tw:rounded-md tw:border tw:border-input tw:bg-white tw:px-3 tw:text-left tw:text-sm tw:whitespace-nowrap tw:shadow-xs tw:transition-colors tw:hover:border-primary-500 tw:max-sm:px-sm"
      style={{ fontFamily: typography.fontFamily.primary, maxWidth: '100%' }}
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
          className="tw:flex tw:min-w-0"
          style={{
            maxWidth: choiceMaxWidth,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
          }}
        >
          <span className="tw:truncate">{choiceStart}</span>
          {choiceEnd && <span className="tw:shrink-0 tw:whitespace-pre">{choiceEnd}</span>}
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
