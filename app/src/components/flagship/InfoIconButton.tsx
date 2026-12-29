import { useRef } from 'react';
import { IconInfoCircle } from '@tabler/icons-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui';
import { colors } from '@/designTokens';
import { useInfoTipOpenState } from '@/hooks/useInfoTipOpenState';

/** One of a control's choices, with what it means. */
export interface ExplainedChoice {
  label: string;
  explanation: string;
}

/** How far an arrow key scrolls a list of choices, in pixels. */
const ARROW_KEY_SCROLL: Record<string, number> = { ArrowDown: 40, ArrowUp: -40 };

interface InfoIconButtonProps {
  /** What the icon explains: the button's name and its tip's text. */
  explanation: string;
  /** The control's choices, which the name and the tip then also explain, a row for each. */
  choices?: ExplainedChoice[];
  /** The tip's greatest width, in pixels. */
  tooltipMaxWidth?: number;
}

/**
 * A 14px information icon, set inside the box of the control it explains
 * ("Include contributed", "Add model assumptions"), whose tip says what
 * that control does. It sits outside that control's own button or label,
 * so it does nothing else. The tip looks like a tooltip but opens on hover,
 * on keyboard focus and on a click or a tap (a tooltip alone does not open
 * on a phone); a second click or tap, Escape or a click elsewhere closes it.
 *
 * `useInfoTipOpenState` holds when it is open.
 *
 * On a phone it takes no more of the row than its icon: padding that a
 * negative margin of the same size takes back makes it 24px wide to a
 * finger, reaching only over the 2px gap before the icon, so a tap on the
 * words there still reaches them, and 8px after it. It sets its own 40px
 * height there, the shell's minimum for buttons on a phone, since the
 * shell's rule does not reach a button inside a popover's anchor.
 */
export function InfoIconButton({
  explanation,
  choices = [],
  tooltipMaxWidth = 240,
}: InfoIconButtonProps) {
  const { open, close, togglePinned, anchorHandlers, tipHandlers } = useInfoTipOpenState();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          close();
        }
      }}
    >
      <PopoverAnchor asChild>
        <button
          ref={button}
          type="button"
          aria-label={[
            explanation,
            ...choices.map((choice) => `${choice.label}: ${choice.explanation}`),
          ].join(' ')}
          aria-expanded={open}
          onClick={togglePinned}
          // The focus stays here while the tip is open, so a long list scrolls from here.
          onKeyDown={(event) => {
            if (list.current && ARROW_KEY_SCROLL[event.key]) {
              event.preventDefault();
              list.current.scrollTop += ARROW_KEY_SCROLL[event.key];
            }
          }}
          {...anchorHandlers}
          className="tw:flex tw:shrink-0 tw:cursor-help tw:items-center tw:border-none tw:bg-transparent tw:p-0 tw:max-sm:-mr-[8px] tw:max-sm:-ml-[2px] tw:max-sm:min-h-10 tw:max-sm:pr-[8px] tw:max-sm:pl-[2px]"
          style={{ color: colors.text.secondary }}
        >
          <IconInfoCircle size={14} aria-hidden />
        </button>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        // Off the edges of a phone's screen.
        collisionPadding={8}
        role="tooltip"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        {...tipHandlers}
        // A click on the text leaves the focus where it was.
        onMouseDown={(event) => event.preventDefault()}
        // The button toggles it; a click on the button is not a click elsewhere.
        onInteractOutside={(event) => {
          if (button.current?.contains(event.target as Node)) {
            event.preventDefault();
          }
        }}
        // Drawn as the app's tooltips are: dark, small text, with an arrow.
        className="tw:w-fit tw:rounded-md tw:border-0 tw:bg-foreground tw:px-3 tw:py-1.5 tw:text-xs tw:text-background tw:shadow-none"
        style={{ maxWidth: tooltipMaxWidth }}
      >
        {choices.length === 0 ? (
          <span className="tw:block tw:text-balance">{explanation}</span>
        ) : (
          // Scrolls where the screen has no room for every choice.
          <div
            ref={list}
            className="tw:max-h-[calc(var(--radix-popover-content-available-height)-12px)] tw:overflow-y-auto"
          >
            {explanation}
            <dl className="tw:m-0">
              {choices.map((choice) => (
                <div key={choice.label} className="tw:mt-2">
                  <dt className="tw:font-semibold">{choice.label}</dt>
                  <dd className="tw:m-0">{choice.explanation}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <PopoverPrimitive.Arrow className="tw:fill-foreground" width={10} height={5} />
      </PopoverContent>
    </Popover>
  );
}
