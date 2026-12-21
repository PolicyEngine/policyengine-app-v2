import type { ReactElement } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui';

/**
 * Whether the person's last action was a key press, as browsers decide
 * `:focus-visible`: the focus that the page moves after a click is not theirs
 * to see named.
 */
let lastActionWasKey = false;
/** The keys that only change what another key does, pressed alone. */
const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'OS']);
if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      // As for `:focus-visible`, a key held with Cmd, Ctrl or Alt, such as Cmd+Tab
      // to another window, doesn't count: the window's return focuses the button.
      if (!event.metaKey && !event.ctrlKey && !event.altKey && !MODIFIER_KEYS.has(event.key)) {
        lastActionWasKey = true;
      }
    },
    true
  );
  document.addEventListener('pointerdown', () => (lastActionWasKey = false), true);
}

/**
 * A button's name, beside it while the pointer is over it, or after a key
 * press moved the focus to it.
 */
export default function ButtonHint({ hint, children }: { hint: string; children: ReactElement }) {
  return (
    <Tooltip>
      <TooltipTrigger
        asChild
        onFocus={(event) => {
          // A focus after a click, or that the page moved after one, opens nothing.
          if (!lastActionWasKey) {
            event.preventDefault();
          }
        }}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  );
}
