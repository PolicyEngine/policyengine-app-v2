import { describe, expect, test } from 'vitest';
import { latestMatchingReport, type ReportWithBaseline } from '@/libs/flagship/latestReport';
import type { Reform } from '@/types/ingredients/Reform';

const PATH = 'gov.states.ny.tax.income.credits.ctc.amount.minimum';
const VALUES = [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 400 }];
const REFORM = {
  id: 'rf-ny',
  countryId: 'us',
  label: 'NY CTC',
  parameters: [{ name: PATH, values: VALUES }],
  baseline: 'current-law',
  provenance: { source: 'manual' },
} as Reform;

/** The copy of its changes a record saved before the stores dropped it still carries. */
const STORED_CHANGES_COPY = [
  { path: PATH, breadcrumb: '', unit: null, baselineValue: 100, value: 400, intervals: VALUES },
];

/** A v2 report with its reform policy's parameters, as the caller read them from API v2. */
const v2Report = (overrides: Partial<ReportWithBaseline> = {}): ReportWithBaseline =>
  ({
    id: '44444444-4444-4444-8444-444444444444',
    countryId: 'us',
    apiReportId: null,
    reportId: '6f1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
    title: 'NY CTC',
    sourceNote: null,
    provisions: STORED_CHANGES_COPY,
    year: '2026',
    createdAt: '2026-10-14T10:00:00Z',
    reformId: 'rf-ny',
    reformParameters: [{ name: PATH, values: VALUES }],
    ...overrides,
  }) as ReportWithBaseline;

describe('latestMatchingReport and v2 reports', () => {
  test('given a v2 report against current law then it is the reform’s report', () => {
    const report = { ...v2Report(), baselineRanReform: false };

    expect(latestMatchingReport(REFORM, [report], 2026)).toBe(report);
  });

  test('given a v2 report whose baseline ran another policy then it is not the reform’s report', () => {
    expect(latestMatchingReport(REFORM, [{ ...v2Report(), baselineRanReform: true }], 2026)).toBe(
      null
    );
  });
});
