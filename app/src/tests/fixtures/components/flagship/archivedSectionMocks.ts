import { vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import type ArchivedSection from '@/components/flagship/ArchivedSection';
import { STANDARD_DEDUCTION_SINGLE } from '@/tests/fixtures/api/publicApi/searchFileMocks';
import type { Reform } from '@/types/ingredients/Reform';

/** A saved reform its owner archived. */
export const ARCHIVED_DEDUCTION_REFORM: Reform = {
  id: 'rf-archived-deduction',
  countryId: 'us',
  label: 'A larger standard deduction',
  parameters: [
    {
      name: STANDARD_DEDUCTION_SINGLE,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 20000 }],
    },
  ],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  updatedAt: '2026-08-01T00:00:00Z',
  archived: true,
};

/** The archived reform's two reports, which aren't archived themselves: v1 reports 901 (2026) and 902 (2027). */
export const ARCHIVED_SECTION_REPORTS: FlagshipReportRecord[] = [
  {
    id: 'lfr-archived-1',
    countryId: 'us',
    apiReportId: '901',
    title: 'Standard deduction',
    sourceNote: 'Hand-built',
    createdAt: '2026-10-13T15:00:00Z',
    reformId: ARCHIVED_DEDUCTION_REFORM.id,
  },
  {
    id: 'lfr-archived-2',
    countryId: 'us',
    apiReportId: '902',
    title: 'Standard deduction',
    sourceNote: 'Hand-built',
    createdAt: '2026-10-14T15:00:00Z',
    reformId: ARCHIVED_DEDUCTION_REFORM.id,
  },
];

/** The section's properties: one archived reform with its two reports, and saved dynamics listed. */
export function archivedSectionProps(): Parameters<typeof ArchivedSection>[0] {
  return {
    countryId: 'us',
    query: '',
    reforms: [ARCHIVED_DEDUCTION_REFORM],
    reportsFor: vi.fn((reformId: string) =>
      ARCHIVED_SECTION_REPORTS.filter((report) => report.reformId === reformId)
    ),
    reformName: (reformId: string) =>
      reformId === ARCHIVED_DEDUCTION_REFORM.id ? ARCHIVED_DEDUCTION_REFORM.label : undefined,
    onOpenReform: vi.fn(),
    onBringBackReform: vi.fn(),
    pendingReformId: null,
    failedReformId: null,
    withDynamics: true,
  };
}
