import { RunLink } from '@/components/flagship/report/ReportRunVersions';
import { Text } from '@/components/ui';
import { colors, typography } from '@/designTokens';

interface ReportOtherRunNoticeProps {
  /** The page path of the saved report's current results. */
  currentHref: string;
  onOpen: (href: string) => void;
}

/**
 * Above a report opened at a run (`?run=`) other than the one its saved
 * report shows as current: a link back to the current results. It offers
 * nothing else; making another run current is for admin-published
 * reports only (Anthony's decision of 2026-12-02).
 */
export default function ReportOtherRunNotice({ currentHref, onOpen }: ReportOtherRunNoticeProps) {
  return (
    <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
      These are not this report&apos;s current results: they come from another of its calculations.{' '}
      <RunLink href={currentHref} onOpen={onOpen}>
        View the current results
      </RunLink>
    </Text>
  );
}
