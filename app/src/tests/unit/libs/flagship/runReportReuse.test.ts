import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord, FlagshipReportStore } from '@/api/flagshipReportStore';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import {
  forgetAccountReportMeta,
  readReportMeta,
  runFlagshipReport,
  type V2ReportRunContext,
} from '@/libs/flagship/runReport';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  HOUSEHOLD_REPORT_POLICY_IDS,
  HOUSEHOLD_REPORT_TITLE,
  HOUSEHOLD_REPORT_YEAR,
  REFORM_PROVISIONS,
  SOCIETY_WIDE_LINKS,
} from '@/tests/fixtures/components/flagship/report/household/societyWideReportSectionMocks';

/**
 * A run asked to reuse the person's own report: API v2 answers the base
 * report it already stores for the same policies, dynamic, place and year,
 * and the run answers the person's user-report association naming it, if
 * they have one, instead of saving another.
 */

const MODEL_ID = 'd0000000-0000-4000-8000-000000000001';
/** Another base report, which a user-report association of the person's names. */
const OTHER_V2_REPORT_ID = '9b9b9b9b-9b9b-4b9b-8b9b-9b9b9b9b9b9b';

const v2Context = (): V2ReportRunContext => ({
  catalog: { policyengineVersion: '4.18.11', taxBenefitModelId: MODEL_ID },
  regions: [{ name: 'us', label: 'the US', type: 'national' }],
  resolveParameterIds: async () => ({}),
});

/** The person's user-report association naming `reportId`, with its own title. */
function ownRecord(id: string, reportId: string): FlagshipReportRecord {
  return {
    id,
    countryId: 'us',
    apiReportId: null,
    reportId,
    reportRunId: V2_REPORT_RUN_ID,
    title: 'My own name for it',
    sourceNote: null,
    year: String(HOUSEHOLD_REPORT_YEAR),
    createdAt: '2026-12-20T10:00:00Z',
  };
}

/** An account store listing `mine`, and answering each create with a new row. */
function accountStore(mine: FlagshipReportRecord[]) {
  return {
    create: vi.fn(
      async (report): Promise<FlagshipReportRecord> => ({
        ...report,
        id: SOCIETY_WIDE_LINKS.NEW,
        createdAt: '2026-12-24T12:00:00Z',
      })
    ),
    findMine: vi.fn(async () => mine),
    findById: vi.fn(),
    findByApiReportId: vi.fn(),
    findByReportId: vi.fn(),
    saveValidation: vi.fn(),
    update: vi.fn(),
  } satisfies FlagshipReportStore;
}

const runArgs = (store: FlagshipReportStore, reuseExistingUserReport?: boolean) => ({
  countryId: 'us' as const,
  title: HOUSEHOLD_REPORT_TITLE,
  sourceNote: '',
  provisions: REFORM_PROVISIONS,
  currentLawId: 2,
  year: HOUSEHOLD_REPORT_YEAR,
  routes: 'v2' as const,
  // The household report's policy, so the run makes none.
  reformV2PolicyId: HOUSEHOLD_REPORT_POLICY_IDS.REFORM,
  accountReportStore: store,
  v2: v2Context(),
  ...(reuseExistingUserReport === undefined ? {} : { reuseExistingUserReport }),
});

describe('runFlagshipReport reusing the person’s own report', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetAccountReportMeta();
    forgetComparisonReports();
    stubPublicApiFetch({
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(v2RunningEconomyReport()), 201),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the person’s association naming the report API v2 answered then it is answered, and nothing is saved', async () => {
    // Given
    const store = accountStore([ownRecord(SOCIETY_WIDE_LINKS.EXISTING, V2_ECONOMY_REPORT_ID)]);
    const onV2RecordsCreated = vi.fn();

    // When
    const link = await runFlagshipReport({ ...runArgs(store, true), onV2RecordsCreated });

    // Then
    expect(link).toBe(SOCIETY_WIDE_LINKS.EXISTING);
    expect(store.findMine).toHaveBeenCalledWith('us');
    expect(store.create).not.toHaveBeenCalled();
    expect(onV2RecordsCreated).not.toHaveBeenCalled();
    // The found report keeps its own title: no run details are kept for it.
    expect(readReportMeta(SOCIETY_WIDE_LINKS.EXISTING)).toBeNull();
  });

  test('given no association of the person’s naming that report then a new one is saved', async () => {
    // Given
    const store = accountStore([ownRecord(SOCIETY_WIDE_LINKS.EXISTING, OTHER_V2_REPORT_ID)]);

    // When
    const link = await runFlagshipReport(runArgs(store, true));

    // Then
    expect(store.findMine).toHaveBeenCalledWith('us');
    expect(link).toBe(SOCIETY_WIDE_LINKS.NEW);
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ reportId: V2_ECONOMY_REPORT_ID, title: HOUSEHOLD_REPORT_TITLE })
    );
  });
});
