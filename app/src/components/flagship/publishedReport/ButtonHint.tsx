import type { ReactElement } from 'react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui';

/**
 * Whether the person's last action was a key press, by the rule of the WICG
 * `:focus-visible` polyfill: the focus that the page moves after a click is
 * not theirs to see named.
 */
let lastActionWasKey = false;
/** Cmd, Ctrl, Alt and the Windows key, pressed alone (`OS` is the Windows key in older Firefox). */
const MODIFIER_KEYS = new Set(['Meta', 'Control', 'Alt', 'OS']);

/** Whether this is a Mac, where Option (Alt) with Tab moves the focus to buttons in Safari. */
function onMac(): boolean {
  const { userAgentData } = navigator as Navigator & { userAgentData?: { platform: string } };
  return /^mac/i.test(userAgentData?.platform || navigator.platform);
}
if (typeof document !== 'undefined') {
  document.addEventListener(
    'keydown',
    (event) => {
      // A key held with Cmd or Ctrl, or with Alt but on a Mac, such as Cmd+Tab or
      // Alt+Tab to another window, doesn't count: the window's return focuses
      // the button again. On a Mac, Option+Tab moves the focus, and counts.
      const switchesWindow = event.metaKey || event.ctrlKey || (event.altKey && !onMac());
      if (!switchesWindow && !MODIFIER_KEYS.has(event.key)) {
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
