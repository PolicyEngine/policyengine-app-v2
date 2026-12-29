import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ArchiveConfirmationDialog from '@/components/flagship/ArchiveConfirmationDialog';
import { Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { ARCHIVE_FAILURE_MESSAGE, type ArchiveReport } from '@/hooks/useArchiveReport';

const noticeText = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * "Archive", with the report's other actions, for its owner only
 * (`ownRecord`), while it isn't archived. It asks first, as for a reform,
 * since nothing brings an archived report back.
 */
export function ArchiveReportButton({
  ownRecord,
  archive,
  questionOpen,
  onQuestionOpenChange,
}: {
  /** The reader's own saved report the page shows; none for a reader who isn't its owner. */
  ownRecord: FlagshipReportRecord | null;
  archive: ArchiveReport;
  /**
   * Whether its question is open, kept by a page that draws the button in
   * another place when its layout changes (ArchiveConfirmationDialog's `open`).
   */
  questionOpen?: boolean;
  onQuestionOpenChange?: (open: boolean) => void;
}) {
  if (!ownRecord || ownRecord.archived) {
    return null;
  }
  return (
    <ArchiveConfirmationDialog
      ingredient="report"
      actionRow
      onConfirm={() => archive.archiveReport(ownRecord)}
      disabled={archive.pendingRecordIds.includes(ownRecord.id)}
      open={questionOpen}
      onOpenChange={onQuestionOpenChange}
    />
  );
}

/**
 * That the report is archived, to everyone who opens it, in one short
 * sentence: its owner reads that they archived it, and any other reader
 * that its owner did. Also where an archive the owner tried here failed.
 * Nothing for a report that isn't archived, with nothing failed. Its look
 * follows ReportCopySavedNotice's.
 */
export default function ArchivedReportNotice({
  archived,
  ownRecord,
  archive,
}: {
  /** Whether the report is archived: its owner's record's, or else its shared read's. */
  archived: boolean;
  /** The reader's own saved report the page shows; none for a reader who isn't its owner. */
  ownRecord: FlagshipReportRecord | null;
  archive: ArchiveReport;
}) {
  const failed = !!ownRecord && archive.failedRecordId === ownRecord.id;
  if (!archived && !failed) {
    return null;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
      {archived && (
        <Text role="status" style={noticeText}>
          {ownRecord ? 'You archived this report.' : 'This report was archived by its owner.'}
        </Text>
      )}
      {failed && (
        <Text role="alert" style={{ ...noticeText, color: colors.error }}>
          {ARCHIVE_FAILURE_MESSAGE}
        </Text>
      )}
    </div>
  );
}
