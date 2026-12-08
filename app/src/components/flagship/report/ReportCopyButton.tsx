import { IconBookmark, IconBookmarkFilled } from '@tabler/icons-react';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useReportCopy } from '@/hooks/useReportCopy';
import type { ReportCopySource } from '@/libs/flagship/reportCopy';

interface ReportCopyButtonProps {
  /** The page's link: the ID of the user-report association someone shared. */
  link: string | undefined;
  /** What a copy is made from; null until the page knows it. */
  source: ReportCopySource | null;
}

/**
 * On a shared report's cover, for a reader who doesn't own it: "Save to my
 * reports", which saves their own copy and opens it, or, when they already
 * have a copy of the same report and run, "In your reports", which opens
 * that copy. Nothing shows until the reader's own reports are read, so the
 * label never switches under them.
 */
export default function ReportCopyButton({ link, source }: ReportCopyButtonProps) {
  const reportCopy = useReportCopy(link, source);
  if (!reportCopy.offered || reportCopy.checking) {
    return null;
  }
  if (reportCopy.existingCopy) {
    return (
      <Button variant="secondary" size="sm" onClick={reportCopy.openExisting}>
        <IconBookmarkFilled aria-hidden />
        In your reports
      </Button>
    );
  }
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-end',
        gap: spacing.xs,
      }}
    >
      <Button variant="secondary" size="sm" onClick={reportCopy.save} disabled={reportCopy.saving}>
        <IconBookmark aria-hidden />
        {reportCopy.saving ? 'Saving…' : 'Save to my reports'}
      </Button>
      {reportCopy.failed && (
        <Text
          role="alert"
          style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.inverse }}
        >
          Could not save the report. Try again.
        </Text>
      )}
    </div>
  );
}
