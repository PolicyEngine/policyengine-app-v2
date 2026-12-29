import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
} from 'react';

/** How long a mouse that leaves the icon or its tip has to reach the other. */
const HOVER_CLOSE_DELAY_MS = 150;

/**
 * Whether an (i) icon's tip is open. The mouse, keyboard focus and a click or
 * tap each hold it open on their own, so the mouse leaving does not close a
 * tip that focus opened. A mouse that leaves the icon has a moment to reach
 * the tip, which stays open while the mouse is on it.
 *
 * The icon's button takes `anchorHandlers` and calls `togglePinned` on a
 * click; the tip takes `tipHandlers`. Escape or a click elsewhere, which the
 * popover reports, calls `close`.
 */
export function useInfoTipOpenState() {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [pinned, setPinned] = useState(false);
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
  const close = useCallback(() => {
    clearTimeout(pendingHoverEnd.current);
    setHovered(false);
    setFocused(false);
    setPinned(false);
  }, []);
  useEffect(() => cancelPendingHoverEnd, []);

  // The mouse only: a tap also enters and leaves, and pins the tip instead.
  const tipHandlers = {
    onPointerEnter: (event: PointerEvent) => event.pointerType === 'mouse' && startHover(),
    onPointerLeave: (event: PointerEvent) => event.pointerType === 'mouse' && endHoverAfterDelay(),
  };
  return {
    open: hovered || focused || pinned,
    close,
    // A mouse hovers before it clicks, and keyboard focus comes before
    // Enter: the first click keeps the tip open, the second closes it.
    togglePinned: () => {
      if (pinned) {
        close();
      } else {
        setPinned(true);
      }
    },
    anchorHandlers: {
      ...tipHandlers,
      onFocus: (event: FocusEvent) => {
        // Keyboard focus only: a click or a tap focuses the button too, and pins it.
        if (event.currentTarget.matches?.(':focus-visible')) {
          setFocused(true);
        }
      },
      onBlur: () => setFocused(false),
    },
    tipHandlers,
  };
}
