import type { FlagshipReportRecord, FlagshipReportStore } from '@/api/flagshipReportStore';
import type { ReformStore } from '@/api/reformStore';
import type { CountryId } from '@/libs/countries';
import type { Reform } from '@/types/ingredients/Reform';
import type { Parameter } from '@/types/subIngredients/parameter';

/**
 * A reader's copy of a report someone shared ("Save to my reports"): a new
 * user-report association of the reader's, with its own ID, naming the
 * same report and run as the shared one. Like a run from Build, it links
 * to user-policy associations of the reader's own for the reform and for a
 * baseline that isn't current law, so Your reforms lists the copy under its
 * reform; the shared read leaves out the owner's.
 */

/** The results a report page shows, which a reader's copy names. */
export interface ReportCopyTarget {
  /** The API v1 report's number, when the page shows an API v1 report. */
  apiReportId: string | null;
  /** The `/v2/reports` record, when the page shows an API v2 report. */
  reportId: string | null;
  /** The run of `reportId` the page shows. */
  reportRunId: string | null;
}

/** A policy the report ran, which a user-policy association of the reader's names. */
export interface ReportCopyPolicy {
  /** An API v1 policy's number on the API v1 routes, a `/v2/policies` ID on the API v2 routes. */
  policyId: string;
  /**
   * Its parameters, once loaded: a user-policy association of the reader's
   * that sets the same ones is reused, as a run from Build reuses one. Null
   * when they are not known; only one naming the same policy is reused then.
   */
  parameters: Parameter[] | null;
  /** The name a new user-policy association for it gets. */
  label: string;
}

/** What a reader's copy of a shared report is made from, as its page knows it. */
export interface ReportCopySource {
  countryId: CountryId;
  target: ReportCopyTarget;
  /** The owner's user-report association, as the shared read gives it. */
  shared: FlagshipReportRecord;
  /** The reform policy; null when the reform runs current law. */
  reform: ReportCopyPolicy | null;
  /** The baseline policy; null for current law. */
  baseline: ReportCopyPolicy | null;
}

export interface ReportCopyStores {
  reportStore: FlagshipReportStore;
  reformStore: ReformStore;
}

export interface SavedReportCopy {
  /** The reader's new user-report association. */
  copy: FlagshipReportRecord;
  /**
   * The reader's user-policy association for the reform, under which Your
   * reforms lists the copy; null when the reform runs current law.
   */
  reform: Reform | null;
}

/** Not built yet: finds nothing. */
export function findReportCopy(
  _records: FlagshipReportRecord[],
  _target: ReportCopyTarget
): FlagshipReportRecord | null {
  return null;
}

/** Not built yet: saves nothing. */
export async function saveReportCopy(
  source: ReportCopySource,
  _stores: ReportCopyStores
): Promise<SavedReportCopy> {
  return { copy: { ...source.shared, id: '' }, reform: null };
}
