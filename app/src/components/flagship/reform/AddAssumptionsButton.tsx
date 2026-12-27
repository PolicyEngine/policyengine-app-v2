import { IconPlus } from '@tabler/icons-react';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';
import { buttonVariants } from '@/components/ui';
import { typography } from '@/designTokens';
import { cn } from '@/lib/utils';
import { useQuietButtonVariant } from './useQuietButtonVariant';

/** What model assumptions are, beside the words that add them. */
const MODEL_ASSUMPTIONS_EXPLANATION =
  'Optional settings for how the model simulates the reform, such as how much people change their work hours in response to it.';

interface AddAssumptionsButtonProps {
  onClick: () => void;
  disabled?: boolean;
  /** Whether it is as wide as its row, as in the report's panel, rather than as its words. */
  fillsRow?: boolean;
}

/**
 * "Add model assumptions", in Build's run bar and in a report's Modify
 * reform panel: styled as Discard, as tall as the controls beside it, and
 * from 768px an information icon that says what model assumptions are.
 *
 * The icon is a button of its own, so the two share a box drawn as one
 * button. The words' button covers all of the box but the icon.
 */
export default function AddAssumptionsButton({
  onClick,
  disabled = false,
  fillsRow = false,
}: AddAssumptionsButtonProps) {
  const variant = useQuietButtonVariant();
  return (
    <div
      data-variant={variant}
      className={cn(
        buttonVariants({ variant }),
        // Half a phone's row is narrower than the words, which wrap there.
        'tw:relative tw:h-11 tw:min-w-0 tw:shrink tw:px-3 tw:whitespace-normal',
        'tw:has-[:disabled]:pointer-events-none tw:has-[:disabled]:opacity-50',
        fillsRow && 'tw:w-full'
      )}
    >
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        className="tw:min-w-0 tw:cursor-pointer tw:border-none tw:bg-transparent tw:p-0 tw:text-center tw:text-sm tw:leading-tight tw:outline-none tw:after:absolute tw:after:inset-0 tw:after:rounded-md tw:focus-visible:after:ring-[3px] tw:focus-visible:after:ring-ring/50"
        style={{
          fontFamily: typography.fontFamily.primary,
          fontWeight: typography.fontWeight.medium,
          color: 'inherit',
        }}
      >
        {/* The plus sign is part of the text, on one line with the last word,
            so where the words wrap all of it stays in the middle. */}
        Add model{' '}
        <span className="tw:whitespace-nowrap">
          assumptions
          <IconPlus size={16} aria-hidden className="tw:ml-sm tw:inline tw:align-[-3px]" />
        </span>
      </button>
      {/* Over the words' button, so a click on the icon reaches the icon. */}
      <span className="tw:relative tw:hidden tw:sm:flex">
        <InfoIconButton explanation={MODEL_ASSUMPTIONS_EXPLANATION} tooltipMaxWidth={260} />
      </span>
    </div>
  );
}
