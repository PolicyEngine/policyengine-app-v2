import { vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type { ArchiveReport } from '@/hooks/useArchiveReport';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';

/** The account rows of the reports archived here. */
export const ARCHIVE_TEST_IDS = {
  /** A saved report that isn't archived. */
  LISTED_REPORT: '51515151-5151-4515-8515-515151515151',
  /** A saved report its owner archived. */
  ARCHIVED_REPORT: '52525252-5252-4525-8525-525252525252',
  /** Another saved report that isn't archived. */
  OTHER_LISTED_REPORT: '53535353-5353-4535-8535-535353535353',
  /** The saved reform both were run from. */
  REFORM: 'rf-archive-reform',
} as const;

/** The titles of the saved reports archived here. */
export const ARCHIVE_TEST_TITLES = {
  LISTED: 'A larger child tax credit',
  ARCHIVED: 'A smaller standard deduction',
  OTHER_LISTED: 'A refundable earned income credit',
} as const;

/** What the pages say about an archived report, and when archiving fails. */
export const ARCHIVE_TEXT = {
  OWNER_NOTICE: 'You archived this report.',
  /** Anthony's wording at his visual review (2026-12-28). */
  READER_NOTICE: 'This report was archived by its owner.',
  PUBLIC_NOTICE: 'Its author archived this report.',
  ARCHIVE_FAILED: 'Could not archive the report. Try again.',
  /** The question "Archive" asks first, and its second sentence. */
  QUESTION: 'Archive this report?',
  QUESTION_DETAIL:
    'It will be removed from your library. Its link will remain shareable and accessible.',
} as const;

/** A saved report of an API v2 economy report, run from the saved reform, that isn't archived. */
export const LISTED_REPORT_RECORD: FlagshipReportRecord = {
  id: ARCHIVE_TEST_IDS.LISTED_REPORT,
  countryId: 'us',
  apiReportId: null,
  reportId: V2_ECONOMY_REPORT_ID,
  reportRunId: V2_REPORT_RUN_ID,
  title: ARCHIVE_TEST_TITLES.LISTED,
  sourceNote: null,
  createdAt: '2026-12-20T10:00:00Z',
  reformId: ARCHIVE_TEST_IDS.REFORM,
};

/** The same kind of report, archived by its owner. */
export const ARCHIVED_REPORT_RECORD: FlagshipReportRecord = {
  ...LISTED_REPORT_RECORD,
  id: ARCHIVE_TEST_IDS.ARCHIVED_REPORT,
  title: ARCHIVE_TEST_TITLES.ARCHIVED,
  createdAt: '2026-12-22T10:00:00Z',
  archived: true,
};

/** Another report of the same kind that isn't archived, archived alongside the first. */
export const OTHER_LISTED_REPORT_RECORD: FlagshipReportRecord = {
  ...LISTED_REPORT_RECORD,
  id: ARCHIVE_TEST_IDS.OTHER_LISTED_REPORT,
  title: ARCHIVE_TEST_TITLES.OTHER_LISTED,
  createdAt: '2026-12-21T10:00:00Z',
};

/** The archive hook's result as a page holds it, with its action as a mock. */
export function archiveReportMock(overrides: Partial<ArchiveReport> = {}) {
  return {
    archiveReport: vi.fn<ArchiveReport['archiveReport']>(),
    pendingRecordIds: [],
    failedRecordId: null,
    ...overrides,
  };
}
