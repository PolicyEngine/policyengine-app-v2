import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { ArchiveReport } from '@/hooks/useArchiveReport';

/** Stub: offers nothing yet. */
export function ArchiveReportButton(_props: {
  ownRecord: FlagshipReportRecord | null;
  archive: ArchiveReport;
}) {
  return null;
}

/** Stub: says nothing yet. */
export default function ArchivedReportNotice(_props: {
  archived: boolean;
  ownRecord: FlagshipReportRecord | null;
  archive: ArchiveReport;
}) {
  return null;
}
