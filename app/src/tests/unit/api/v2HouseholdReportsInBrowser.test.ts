import { beforeEach, describe, expect, test } from 'vitest';
import { LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { saveV2HouseholdReport } from '@/api/v2HouseholdReports';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';

describe('saveV2HouseholdReport without accounts', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("given a report kept in this browser to move then its record names the household report, and the link holds that report's ID and run", async () => {
    // Given: a society-wide report over five years
    const store = new LocalStorageFlagshipReportStore();
    const kept = await store.create({
      countryId: 'us',
      apiReportId: null,
      reportId: 'the-economy-report',
      reportRunId: 'its-run',
      title: 'Family credit',
      sourceNote: null,
      year: '2026',
      reformId: null,
      budgetWindowYears: 5,
    });

    // When
    const saved = await saveV2HouseholdReport(store, {
      countryId: 'us',
      year: '2026',
      report: { reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT, runId: V2_HOUSEHOLD_REPORT_IDS.RUN },
      name: 'Family credit',
      savedReportId: kept.id,
    });

    // Then
    const records = await store.findMine('us');
    expect(records).toEqual([
      expect.objectContaining({
        id: kept.id,
        title: 'Family credit',
        reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        reportRunId: V2_HOUSEHOLD_REPORT_IDS.RUN,
      }),
    ]);
    expect(records[0].budgetWindowYears ?? null).toBeNull();
    expect(saved.path).toBe(
      `/us/report/${V2_HOUSEHOLD_REPORT_IDS.REPORT}?run=${V2_HOUSEHOLD_REPORT_IDS.RUN}`
    );
  });
});
