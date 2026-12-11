import { IconBookmark, IconBookmarkFilled } from '@tabler/icons-react';
import { TRIMMED_TO_LETTERS } from '@/components/flagship/report/coverText';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { ReportCopyState } from '@/hooks/useReportCopy';

interface ReportCopyButtonProps {
  /** The page's useReportCopy state; the page renders this only when it's `shown`. */
  reportCopy: ReportCopyState;
}

/** The button, with any message left-aligned under it. */
const COLUMN_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'flex-start',
  gap: spacing.xs,
};

const ERROR_STYLE: React.CSSProperties = {
  ...TRIMMED_TO_LETTERS,
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.inverse,
};

/**
 * On a shared report's cover, for a reader who doesn't own it: "Save to my
 * reports", which saves their own copy and opens it, or, when they already
 * have a copy of the same report (findReportCopy), "In your reports", which
 * opens that copy. Nothing shows until the reader's own reports are read, so the
 * label never switches under them; if they can't be read, "Try again"
 * reads them again, and nothing is saved until they are.
 */
export default function ReportCopyButton({ reportCopy }: ReportCopyButtonProps) {
  if (!reportCopy.shown) {
    return null;
  }
  if (reportCopy.checkFailed) {
    return (
      <div style={COLUMN_STYLE}>
        <Button variant="secondary" size="sm" onClick={reportCopy.checkAgain}>
          Try again
        </Button>
        <Text role="alert" style={ERROR_STYLE}>
          Could not check your reports.
        </Text>
      </div>
    );
  }
  if (reportCopy.existingCopy) {
    return (
      <div style={COLUMN_STYLE}>
        <Button variant="secondary" size="sm" onClick={reportCopy.openExisting}>
          <IconBookmarkFilled aria-hidden />
          In your reports
        </Button>
      </div>
    );
  }
  return (
    <div style={COLUMN_STYLE}>
      <Button
        variant="secondary"
        size="sm"
        onClick={reportCopy.save}
        disabled={reportCopy.savePending}
      >
        <IconBookmark aria-hidden />
        {reportCopy.saving ? 'Saving…' : 'Save to my reports'}
      </Button>
      {reportCopy.failed && (
        <Text role="alert" style={ERROR_STYLE}>
          Could not save the report. Try again.
        </Text>
      )}
    </div>
  );
}
