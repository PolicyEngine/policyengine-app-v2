import { IconRefresh } from '@tabler/icons-react';
import { Button } from '@/components/ui';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';
import type { RerunOffer } from '@/libs/flagship/reportRunVersions';

interface RecalculateButtonProps {
  /**
   * Whether the button may show: the reader may run the report again
   * (ReportRerunNotice's `canRerun`), and the page shows the notices where
   * the recalculation's progress and error appear.
   */
  canRerun: boolean;
  offer: RerunOffer;
  rerun: ReportRerunState;
  onRerun: (options: { force: boolean }) => void;
}

/**
 * An admin's recalculation of a report on the versions it already ran on,
 * in the row of buttons with "Publish", to its right: the economy report's
 * cover buttons, the household report's title row (Anthony's decision of
 * 2026-12-22). It shows only while
 * nothing else is offered: while a re-run calculates or after it fails,
 * ReportRerunNotice shows its progress or its error instead.
 */
export default function RecalculateButton({
  canRerun,
  offer,
  rerun,
  onRerun,
}: RecalculateButtonProps) {
  if (!canRerun || offer.kind !== 'recalculate' || rerun.status !== 'idle') {
    return null;
  }
  return (
    <Button variant="secondary" size="sm" onClick={() => onRerun({ force: true })}>
      <IconRefresh aria-hidden />
      Recalculate on the same version
    </Button>
  );
}
