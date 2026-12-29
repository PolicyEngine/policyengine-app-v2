import { useId } from 'react';
import { IconChartBar } from '@tabler/icons-react';
import { isAccountId } from '@/api/v2Associations';
import { usePublication } from '@/api/v2Publications';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { PUBLISHED_REPORT_REASON } from '@/hooks/useRecomputeReport';
import { cn } from '@/lib/utils';
import { useAuthStatus } from '@/libs/auth/AuthContext';
import { createReportLabel } from '@/libs/flagship/reportButtonLabels';

interface ReportRunButtonsProps {
  countryId: string;
  /** The reader's own saved report that the settings came from; null when there is none to update. */
  reportId: string | null;
  /** Which of the two is under way. */
  working: 'update' | 'create' | null;
  /** The settings can't be calculated: both are off. */
  disabled: boolean;
  /** Why they are off, when hovered; nothing when unset. */
  title?: string;
  onUpdate: () => void;
  onCreate: () => void;
  /** The settings change nothing in current law: the report is of current law alone. */
  currentLawAlone?: boolean;
  /**
   * In Modify reform ('panel') "Create new report" is above "Update
   * existing report"; in Build's bar ('bar') it is the last button of the
   * row, and on a phone each has a row of its own.
   */
  layout: 'panel' | 'bar';
}

/**
 * The buttons that calculate a report with changed settings, wherever they
 * are changed: "Update existing report" changes the reader's own report,
 * under the same link, and "Create new report" makes another one and
 * leaves that one as it is (Anthony, 2026-12-26). The second is the main
 * action (Anthony, 2026-12-28), and the only one without a report of the
 * reader's own.
 *
 * A published report can't be changed under its readers: "Update existing
 * report" is off, with the reason beside it. Only a signed-in owner can have
 * published, so nothing is read for anyone else, and the button stays on
 * until the read says otherwise: API v2 refuses the change either way.
 */
export default function ReportRunButtons({
  countryId,
  reportId,
  working,
  disabled,
  title,
  onUpdate,
  onCreate,
  currentLawAlone = false,
  layout,
}: ReportRunButtonsProps) {
  const { status } = useAuthStatus();
  const { data: publication } = usePublication(countryId, reportId ?? '', {
    enabled: status === 'signed_in' && isAccountId(reportId),
  });
  const reasonId = useId();
  const published = !!reportId && !!publication;
  const className = layout === 'panel' ? 'tw:h-11' : 'tw:max-sm:col-span-2';
  const off = disabled || working !== null;

  const update = reportId ? (
    <Button
      key="update"
      variant="outline"
      className={className}
      onClick={onUpdate}
      disabled={off || published}
      title={title}
      aria-describedby={published ? reasonId : undefined}
    >
      <IconChartBar size={16} />
      {working === 'update' ? 'Updating report…' : 'Update existing report'}
    </Button>
  ) : null;
  const create = (
    <Button key="create" className={className} onClick={onCreate} disabled={off} title={title}>
      <IconChartBar size={16} />
      {createReportLabel(working === 'create', currentLawAlone)}
    </Button>
  );
  const reason = published ? (
    <Text
      key="reason"
      id={reasonId}
      className={cn(layout === 'bar' && 'tw:max-sm:col-span-2')}
      style={{
        margin: 0,
        fontSize: typography.fontSize.xs,
        color: colors.text.secondary,
        ...(layout === 'panel' && { marginBottom: spacing.xs }),
      }}
    >
      {PUBLISHED_REPORT_REASON}
    </Text>
  ) : null;

  return layout === 'panel' ? (
    <>
      {create}
      {update}
      {reason}
    </>
  ) : (
    <>
      {reason}
      {update}
      {create}
    </>
  );
}
