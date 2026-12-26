import { RunLink } from '@/components/flagship/report/RunLink';
import { Button, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

interface ReportOtherRunNoticeProps {
  /** The page path of the saved report's current results. */
  currentHref: string;
  onOpen: (href: string) => void;
  /**
   * Makes the run shown the one the report's link shows: offered only to
   * the owner of a saved report whose owner chooses its current run, for
   * a run that succeeded. None offers nothing more than the link back.
   */
  onShowOnLink?: () => void;
  /** The run shown is being saved as the current run. */
  saving?: boolean;
}

/**
 * Above a report opened at a run (`?run=`) other than the one its saved
 * report shows as current, and above the question about a re-run's new run
 * while the page asks it: a link back to the current results. A standard
 * saved report offers nothing else, as its current run follows its
 * re-runs (Anthony's decision of 2026-12-02 kept making another run
 * current from it). The owner of a saved report whose owner chooses its
 * current run (an author's or admin's user-report association, a team
 * report, or a reader's copy of one of those) also gets a button that
 * makes this run the one the link shows (Anthony's decision of 2026-12-10),
 * except while the page asks whether to show a new run on the link, whose
 * Yes does the same.
 */
export default function ReportOtherRunNotice({
  currentHref,
  onOpen,
  onShowOnLink,
  saving = false,
}: ReportOtherRunNoticeProps) {
  const notice = (
    <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
      These are not this report&apos;s current results: they come from another of its calculations.{' '}
      <RunLink href={currentHref} onOpen={onOpen}>
        View the current results
      </RunLink>
    </Text>
  );
  if (!onShowOnLink) {
    return notice;
  }
  return (
    <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
      {notice}
      <Button size="sm" variant="outline" onClick={onShowOnLink} disabled={saving}>
        {saving ? 'Saving…' : 'Show this run on the link'}
      </Button>
    </Stack>
  );
}
