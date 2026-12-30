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
  HOUSEHOLD_REPORT_REFORM_ID,
  HOUSEHOLD_REPORT_TITLE,
  HOUSEHOLD_REPORT_YEAR,
  NOT_CURRENT_RUN_ID,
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
/** A saved reform the person's library lists, in place of an archived one. */
const LISTED_REFORM_ID = 'c7c7c7c7-c7c7-4c7c-8c7c-c7c7c7c7c7c7';
/** Another base report, which a user-report association of the person's names. */
const OTHER_V2_REPORT_ID = '9b9b9b9b-9b9b-4b9b-8b9b-9b9b9b9b9b9b';

const v2Context = (): V2ReportRunContext => ({
  catalog: { policyengineVersion: '4.18.11', taxBenefitModelId: MODEL_ID },
  regions: [{ name: 'us', label: 'the US', type: 'national' }],
  resolveParameterIds: async () => ({}),
});

/**
 * The person's user-report association naming `reportId`, with its own
 * title, storing `currentRunId` (the run API v2 answers, unless given) as
 * the run its page shows.
 */
function ownRecord(
  id: string,
  reportId: string,
  currentRunId: string = V2_REPORT_RUN_ID
): FlagshipReportRecord {
  return {
    id,
    countryId: 'us',
    apiReportId: null,
    reportId,
    reportRunId: currentRunId,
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
    findIncludingHousehold: vi.fn(),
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

  test('given the person’s association storing the run API v2 answered then its page path names no run', async () => {
    // Given
    const store = accountStore([ownRecord(SOCIETY_WIDE_LINKS.EXISTING, V2_ECONOMY_REPORT_ID)]);
    const onV2UserReportReused = vi.fn();

    // When
    await runFlagshipReport({ ...runArgs(store, true), onV2UserReportReused });

    // Then
    expect(onV2UserReportReused).toHaveBeenCalledWith({ pathRunId: null });
  });

  test('given the person’s association storing another run as current then its page path names the run API v2 answered', async () => {
    // Given
    const store = accountStore([
      ownRecord(SOCIETY_WIDE_LINKS.EXISTING, V2_ECONOMY_REPORT_ID, NOT_CURRENT_RUN_ID),
    ]);
    const onV2UserReportReused = vi.fn();

    // When
    const link = await runFlagshipReport({ ...runArgs(store, true), onV2UserReportReused });

    // Then
    expect(link).toBe(SOCIETY_WIDE_LINKS.EXISTING);
    expect(onV2UserReportReused).toHaveBeenCalledWith({ pathRunId: V2_REPORT_RUN_ID });
    expect(store.create).not.toHaveBeenCalled();
  });

  test('given the person’s associations cannot be read then the run fails, and nothing is saved', async () => {
    // Given
    const store = accountStore([]);
    store.findMine.mockRejectedValue(new Error('Saved reports are temporarily unavailable.'));

    // When
    const run = runFlagshipReport(runArgs(store, true));

    // Then
    await expect(run).rejects.toThrow('Saved reports are temporarily unavailable.');
    expect(store.create).not.toHaveBeenCalled();
  });

  test('given the person archived their association naming the report then a new one is saved', async () => {
    // Given
    const store = accountStore([
      { ...ownRecord(SOCIETY_WIDE_LINKS.EXISTING, V2_ECONOMY_REPORT_ID), archived: true },
    ]);

    // When
    const link = await runFlagshipReport(runArgs(store, true));

    // Then
    expect(link).toBe(SOCIETY_WIDE_LINKS.NEW);
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ reportId: V2_ECONOMY_REPORT_ID })
    );
  });

  test('given the caller says which saved reform a new report goes under then the new association names it', async () => {
    // Given
    const store = accountStore([]);

    // When
    await runFlagshipReport({
      ...runArgs(store, true),
      reformId: HOUSEHOLD_REPORT_REFORM_ID,
      reformForNewReport: async () => LISTED_REFORM_ID,
    });

    // Then
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: LISTED_REFORM_ID })
    );
  });

  test('given the person already has the identical report then no saved reform is asked for', async () => {
    // Given
    const store = accountStore([ownRecord(SOCIETY_WIDE_LINKS.EXISTING, V2_ECONOMY_REPORT_ID)]);
    const reformForNewReport = vi.fn(async () => LISTED_REFORM_ID);

    // When
    const link = await runFlagshipReport({ ...runArgs(store, true), reformForNewReport });

    // Then
    expect(link).toBe(SOCIETY_WIDE_LINKS.EXISTING);
    expect(reformForNewReport).not.toHaveBeenCalled();
  });

  test('given that saved reform cannot be read then the run fails, and no association is saved', async () => {
    // Given
    const store = accountStore([]);

    // When
    const run = runFlagshipReport({
      ...runArgs(store, true),
      reformForNewReport: () => Promise.reject(new Error('Saved reforms are unavailable.')),
    });

    // Then
    await expect(run).rejects.toThrow('Saved reforms are unavailable.');
    expect(store.create).not.toHaveBeenCalled();
  });
});
