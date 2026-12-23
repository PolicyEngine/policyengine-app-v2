import type { FlagshipReportRecord } from '@/api/flagshipReportStore';

/** Archives or brings back one of this session's report records. */
export interface ArchiveReport {
  /** Archives the record (`archived` true), or brings it back (false). */
  setArchived: (record: FlagshipReportRecord, archived: boolean) => void;
  /** The record being archived or brought back, until its save ends; none otherwise. */
  pendingRecordId: string | null;
  /** The last save that failed, until another starts: its record, and which way it went. */
  failed: { recordId: string; archived: boolean } | null;
}

/** What a page says when archiving (`archived` true) or bringing back failed. */
export function archiveFailureMessage(_archived: boolean): string {
  return '';
}

/** Stub: archives nothing yet. */
export function useArchiveReport(): ArchiveReport {
  return { setArchived: () => undefined, pendingRecordId: null, failed: null };
}
