import type { ReactElement } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui';

/**
 * Whether the person's last action was a key press, as browsers decide
 * `:focus-visible`: the focus that the page moves after a click is not theirs
 * to see named.
 */
let lastActionWasKey = false;
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => (lastActionWasKey = true), true);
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
