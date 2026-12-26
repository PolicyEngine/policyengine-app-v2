import { reportLink, type FlagshipReportRecord } from '@/api/flagshipReportStore';
import { provisionParameters, type RunReportProvision } from '@/libs/flagship/runReport';
import type { Reform } from '@/types/ingredients/Reform';

/** The reader's own saved report, as a change of it names it (useRecomputeReport). */
export interface ReportToChange {
  /** The record's ID: the user-report association, or this browser's record. */
  id: string;
  /** The ID in the report's link (see reportLink). */
  link: string;
  name: string;
  /** The saved reform it was run from; null when it names none. */
  reformId: string | null;
}

/** That report as a draft in Build keeps it, as it was when it was opened there. */
export interface DraftReport extends ReportToChange {
  /** The reform's changes as the report ran them: what tells whether Build changed a value. */
  parameters: Reform['parameters'];
}

/** The reader's own record of a report, under the name its page shows. */
export function reportToChange(record: FlagshipReportRecord, name: string): ReportToChange {
  return { id: record.id, link: reportLink(record), name, reformId: record.reformId ?? null };
}

/** The same with the reform's changes, for a draft in Build that can update the report. */
export function draftReport(
  record: FlagshipReportRecord,
  name: string,
  provisions: Array<Pick<RunReportProvision, 'path' | 'value' | 'intervals'>>
): DraftReport {
  return { ...reportToChange(record, name), parameters: provisionParameters(provisions) };
}
