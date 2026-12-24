import type { FlagshipReportRecord } from '@/api/flagshipReportStore';

/** Renames a saved report. Not built yet: its tests come first. */
export function useRenameReport(): (
  recordId: string,
  title: string
) => Promise<FlagshipReportRecord | null> {
  return async () => null;
}
