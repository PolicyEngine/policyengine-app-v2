import { useId, type ReactNode } from 'react';
import { IconChartBar } from '@tabler/icons-react';
import { BOX_FRAME, BOX_INSET } from '@/components/flagship/boxFrame';
import { Button, Text } from '@/components/ui';
import { spacing, typography } from '@/designTokens';
import { createReportLabel } from '@/libs/flagship/reportButtonLabels';

/**
 * The run box of a saved item's page: a saved reform's ("Create a report
 * for this reform"), shown while it has no report, and a saved household's
 * ("Create a report for this household") are this one box.
 * Its title, then in one row its choices and, at the right, the button
 * that starts the report; on a phone the choices share a row and the
 * button takes the next, as in Build. Nothing is written under the title.
 */
export default function SavedItemRunBox({
  title,
  children,
  currentLawAlone = false,
  running,
  disabled = false,
  disabledReason,
  onRun,
}: {
  title: string;
  /** The run's choices, such as its years and its population. */
  children: ReactNode;
  /** The run is of current law alone: the button says so, as Build's does. */
  currentLawAlone?: boolean;
  /** A run is starting: the button says so, in the words of every such button. */
  running: boolean;
  disabled?: boolean;
  /** Why the run can't start, shown when the pointer rests on the button. */
  disabledReason?: string;
  onRun: () => void;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        padding: BOX_INSET,
        ...BOX_FRAME,
      }}
    >
      <Text
        id={titleId}
        style={{
          margin: 0,
          fontSize: typography.fontSize.base,
          fontWeight: typography.fontWeight.semibold,
        }}
      >
        {title}
      </Text>
      {/* On a phone the choices share a row, and the run takes the next, as in Build. */}
      <div
        className="tw:flex tw:flex-wrap tw:items-center tw:max-sm:flex-col tw:max-sm:items-stretch"
        style={{ gap: spacing.sm }}
      >
        <div
          className="tw:flex tw:flex-wrap tw:items-center tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
        >
          {children}
        </div>
        {/* A disabled button takes no pointer, so what holds it gives the reason. */}
        <span
          className="tw:ml-auto tw:flex tw:max-sm:ml-0 tw:max-sm:w-full"
          title={disabled ? disabledReason : undefined}
        >
          <Button className="tw:h-11 tw:max-sm:w-full" onClick={onRun} disabled={disabled}>
            <IconChartBar size={16} aria-hidden />
            {createReportLabel(running, currentLawAlone)}
          </Button>
        </span>
      </div>
    </section>
  );
}
