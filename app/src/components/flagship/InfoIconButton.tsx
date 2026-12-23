import { useEffect, useRef, useState } from 'react';
import { IconInfoCircle } from '@tabler/icons-react';
import { Popover as PopoverPrimitive } from 'radix-ui';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui';
import { colors } from '@/designTokens';

interface InfoIconButtonProps {
  /** What the icon explains: the button's name and its tip's text. */
  explanation: string;
  /** The tip's greatest width, in pixels. */
  tooltipMaxWidth?: number;
}

/** How long a mouse that leaves the icon or its tip has to reach the other. */
const HOVER_CLOSE_DELAY_MS = 150;

/**
 * A 14px information icon, set inside the box of the control it explains
 * ("Include contributed", "Add model assumptions"), whose tip says what
 * that control does. It sits outside that control's own button or label,
 * so it does nothing else. The tip looks like a tooltip but opens on hover,
 * on keyboard focus and on a click or a tap (a tooltip alone does not open
 * on a phone); a second click or tap, Escape or a click elsewhere closes it.
 *
 * The mouse, keyboard focus and a click or tap each hold the tip open on
 * their own, so the mouse leaving does not close a tip that focus opened.
 * A mouse that leaves the icon has a moment to reach the tip, which stays
 * open while the mouse is on it.
 *
 * On a phone it takes no more of the row than its icon: padding that a
 * negative margin of the same size takes back makes it 24px wide to a
 * finger, reaching only over the 2px gap before the icon, so a tap on the
 * words there still reaches them, and 8px after it. It sets its own 40px
 * height there, the shell's minimum for buttons on a phone, since the
 * shell's rule does not reach a button inside a popover's anchor.
 */
export function InfoIconButton({ explanation, tooltipMaxWidth = 240 }: InfoIconButtonProps) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const pendingHoverEnd = useRef<ReturnType<typeof setTimeout>>(undefined);
  const cancelPendingHoverEnd = () => clearTimeout(pendingHoverEnd.current);
  const startHover = () => {
    cancelPendingHoverEnd();
    setHovered(true);
  };
  const endHoverAfterDelay = () => {
    cancelPendingHoverEnd();
    pendingHoverEnd.current = setTimeout(() => setHovered(false), HOVER_CLOSE_DELAY_MS);
  };
  const close = () => {
    cancelPendingHoverEnd();
    setHovered(false);
    setFocused(false);
    setPinned(false);
  };
  useEffect(() => cancelPendingHoverEnd, []);
  const open = hovered || focused || pinned;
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
          aria-label={explanation}
          aria-expanded={open}
          onClick={() => {
            // A mouse hovers before it clicks, and keyboard focus comes before
            // Enter: the first click keeps the tip open, the second closes it.
            if (pinned) {
              close();
            } else {
              setPinned(true);
            }
          }}
          onPointerEnter={(event) => event.pointerType === 'mouse' && startHover()}
          onPointerLeave={(event) => event.pointerType === 'mouse' && endHoverAfterDelay()}
          onFocus={(event) => {
            // Keyboard focus only: a click or a tap focuses the button too, and pins it.
            if (event.currentTarget.matches?.(':focus-visible')) {
              setFocused(true);
            }
          }}
          onBlur={() => setFocused(false)}
          className="tw:flex tw:shrink-0 tw:cursor-help tw:items-center tw:border-none tw:bg-transparent tw:p-0 tw:max-sm:-mr-[8px] tw:max-sm:-ml-[2px] tw:max-sm:min-h-10 tw:max-sm:pr-[8px] tw:max-sm:pl-[2px]"
          style={{ color: colors.text.secondary }}
        >
          <IconInfoCircle size={14} aria-hidden />
        </button>
      </PopoverAnchor>
      <PopoverContent
        side="top"
        role="tooltip"
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onPointerEnter={(event) => event.pointerType === 'mouse' && startHover()}
        onPointerLeave={(event) => event.pointerType === 'mouse' && endHoverAfterDelay()}
        // The button toggles it; a click on the button is not a click elsewhere.
        onInteractOutside={(event) => {
          if (button.current?.contains(event.target as Node)) {
            event.preventDefault();
          }
        }}
        // Drawn as the app's tooltips are: dark, small text, with an arrow.
        className="tw:w-fit tw:rounded-md tw:border-0 tw:bg-foreground tw:px-3 tw:py-1.5 tw:text-xs tw:text-balance tw:text-background tw:shadow-none"
        style={{ maxWidth: tooltipMaxWidth }}
      >
        {explanation}
        <PopoverPrimitive.Arrow className="tw:fill-foreground" width={10} height={5} />
      </PopoverContent>
    </Popover>
  );
}
