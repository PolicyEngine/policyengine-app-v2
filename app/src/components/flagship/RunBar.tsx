import type { ReactNode } from 'react';
import { colors, spacing } from '@/designTokens';
import { cn } from '@/lib/utils';

/**
 * The bar at the bottom of a page that describes a run: Build's
 * (DraftRunBar), and a new household's (NewHouseholdView). The choices of
 * what runs at the left, what to do with it at the right, and under them
 * whatever the bar has to say. While a save or a run's start is under way
 * the choices take no input; the actions say for themselves what they do.
 */
export default function RunBar({
  label,
  locked = false,
  choices,
  actions,
  children,
}: {
  /** The bar's name, as a screen reader gives it. */
  label: string;
  /** A save or a run's start is under way: the choices take no input. */
  locked?: boolean;
  choices: ReactNode;
  actions: ReactNode;
  /** What the bar says under its row: notes, reasons and failures. */
  children?: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      // Stuck to the scroll area's very bottom, over the page's own padding
      // (a sticky bar stops at the padding), so nothing shows under it.
      className="tw:-bottom-lg tw:pb-lg tw:sm:-bottom-2xl tw:sm:pb-2xl"
      style={{
        position: 'sticky',
        // Over the page scrolling under it, but under Build's add bar (10),
        // whose search results and policy tree open down over the page.
        zIndex: 5,
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        paddingTop: spacing.md,
        // The page's own grey, so the bar reads as part of the page: only a
        // hairline above it parts what scrolls underneath.
        borderTop: `1px solid ${colors.border.light}`,
        background: colors.gray[50],
      }}
    >
      {/* On a phone the controls are two to a row, and the run takes the last row. */}
      <div
        className="tw:flex tw:flex-wrap tw:items-center tw:justify-between tw:max-sm:flex-col tw:max-sm:items-stretch"
        style={{ gap: spacing.sm }}
      >
        <div
          inert={locked}
          className={cn(
            'tw:flex tw:flex-wrap tw:items-center tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full',
            locked && 'tw:opacity-50'
          )}
          style={{ gap: spacing.sm }}
        >
          {choices}
        </div>
        <div
          className="tw:ml-auto tw:flex tw:flex-wrap tw:items-center tw:max-sm:ml-0 tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
        >
          {actions}
        </div>
      </div>
      {children}
    </section>
  );
}
