import { IconArchive, IconArchiveOff } from '@tabler/icons-react';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { archiveFailureMessage, type ArchiveReport } from '@/hooks/useArchiveReport';

const noticeText = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
} as const;

/**
 * "Archive", with the report's other actions, for its owner only
 * (`ownRecord`), while it isn't archived. An archived report is brought
 * back from its notice (ArchivedReportNotice).
 */
export function ArchiveReportButton({
  ownRecord,
  archive,
}: {
  /** The reader's own saved report the page shows; none for a reader who isn't its owner. */
  ownRecord: FlagshipReportRecord | null;
  archive: ArchiveReport;
}) {
  if (!ownRecord || ownRecord.archived) {
    return null;
  }
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={() => archive.setArchived(ownRecord, true)}
      disabled={archive.pendingRecordIds.includes(ownRecord.id)}
    >
      <IconArchive size={14} aria-hidden />
      Archive
    </Button>
  );
}

/**
 * That the report is archived, to everyone who opens it: its owner reads
 * where it is now, with "Bring back"; any other reader reads that its
 * owner archived it. Also where an archive or bring-back the owner tried
 * here failed. Nothing for a report that isn't archived, with nothing
 * failed. Its look follows ReportCopySavedNotice's.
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
  const failed = ownRecord && archive.failed?.recordId === ownRecord.id ? archive.failed : null;
  if (!archived && !failed) {
    return null;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
      {archived && (
        <div
          role="status"
          style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}
        >
          <Text style={{ ...noticeText, flex: 1, minWidth: 0 }}>
            {ownRecord
              ? 'You archived this report. It’s under Archived in Your library, and anyone with its link can still open it.'
              : 'Its owner archived this report.'}
          </Text>
          {ownRecord && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => archive.setArchived(ownRecord, false)}
              disabled={archive.pendingRecordIds.includes(ownRecord.id)}
              style={{ flexShrink: 0 }}
            >
              <IconArchiveOff size={14} aria-hidden />
              Bring back
            </Button>
          )}
        </div>
      )}
      {failed && (
        <Text role="alert" style={{ ...noticeText, color: colors.error }}>
          {archiveFailureMessage(failed.archived)}
        </Text>
      )}
    </div>
  );
}
