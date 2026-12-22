import { IconInfoCircle } from '@tabler/icons-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui';
import { colors } from '@/designTokens';

interface InfoIconButtonProps {
  /** What the icon explains: the button's name and its tooltip's text. */
  explanation: string;
  /** The tooltip's greatest width, in pixels. */
  tooltipMaxWidth?: number;
}

/**
 * A 14px information icon, set inside the box of the control it explains,
 * whose tooltip says what that control does ("Include contributed", "Add
 * model assumptions"). It sits outside that control's own button or label,
 * so a tap on it opens the tooltip and nothing else. On a phone it takes no
 * more of the row than its icon: the shell's 40px minimum width does not
 * apply, and padding that a negative margin of the same size takes back
 * makes it 24px wide to a finger.
 */
export function InfoIconButton({ explanation, tooltipMaxWidth = 240 }: InfoIconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={explanation}
          className="tw:flex tw:shrink-0 tw:cursor-help tw:items-center tw:border-none tw:bg-transparent tw:p-0 tw:max-sm:-mx-[5px] tw:max-sm:min-w-0! tw:max-sm:px-[5px]"
          style={{ color: colors.text.secondary }}
        >
          <IconInfoCircle size={14} aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" style={{ maxWidth: tooltipMaxWidth }}>
        {explanation}
      </TooltipContent>
    </Tooltip>
  );
}
