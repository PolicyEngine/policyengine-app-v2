import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  ApiFlagshipReportStore,
  ApiV2FlagshipReportStore,
  findReportRecordByLink,
  getFlagshipReportStore,
  LocalStorageFlagshipReportStore,
  parseReportItem,
  parseSharedReportItem,
  reportLink,
  reportPath,
  type NewFlagshipReport,
} from '@/api/flagshipReportStore';
import { unwrapReport } from '@/libs/flagship/reportSchema';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  V2_SECOND_YEAR_REPORT_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  ASSOCIATION_IDS,
  createTestApiContext,
  errorResponse,
  fetchCall,
  itemResponse,
  LEGACY_IDS,
  pageResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  REPORT_GROWTH_SETTINGS,
  REPORT_GROWTH_SETTINGS_WIRE,
} from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import { mockReportValidationSnapshot } from '@/tests/fixtures/libs/flagship/reportValidationMocks';
import type { SharedReportItem, UserReportItem } from '@/types/v2User';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/**
 * A report run on the v2 routes: it names the v2 economy report, and no v1
 * report. It still carries the reform's changes, as callers' objects did
 * before saved reports stopped keeping a copy of them: the store keeps none.
 */
const newV2Report = {
  countryId: 'us',
  apiReportId: null,
  reportId: V2_ECONOMY_REPORT_ID,
  title: 'CTC to $2,500',
  sourceNote: 'Hand-built draft',
  provisions: [
    {
      path: 'gov.irs.credits.ctc.amount.base[0].amount',
      breadcrumb: 'IRS → Credits → CTC → Amount',
      unit: 'currency-USD',
      baselineValue: 2200,
      value: 2500,
    },
  ],
  year: '2026',
  reformId: null,
  budgetWindowYears: 10,
} as NewFlagshipReport;

/** A copy of the reform's changes, as rows saved before the app stopped writing it still hold. */
const STORED_CHANGES_COPY = [
  {
    path: 'gov.irs.credits.ctc.amount.base[0].amount',
    breadcrumb: 'IRS → Credits → CTC → Amount',
    unit: 'currency-USD',
    baseline_value: 2200,
    value: 2500,
    intervals: null,
  },
];

/**
 * The copy's column, as API v2 answered it whole before it read old rows
 * down to the growth settings of their indexed changes (D1 · 10). The row
 * type declares only those, so the whole copy is cast in.
 */
const STORED_CHANGES_COPY_COLUMN = {
  provisions: STORED_CHANGES_COPY as unknown as UserReportItem['provisions'],
};

/** Someone else's user-report association, shared by its link, that a reader copies. */
const SHARED_ASSOCIATION_ID = '88888888-8888-4888-8888-888888888888';
/**
 * A household report saved at its run: it holds no parameter values, as its
 * page reads the report's policies.
 */
const householdReport: NewFlagshipReport = {
  countryId: 'us',
  apiReportId: null,
  reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
  reportRunId: V2_HOUSEHOLD_REPORT_IDS.RUN,
  title: 'Our household',
  sourceNote: null,
  year: '2026',
  reformId: null,
  budgetWindowYears: null,
};

/** A saved report row naming the v2 economy report. */
const v2ReportRow = (overrides: Parameters<typeof reportItem>[0] = {}) =>
  reportItem({ report_id: V2_ECONOMY_REPORT_ID, legacy_report_id: null, ...overrides });

describe('ApiV2FlagshipReportStore', () => {
  test('given a run on the v2 routes then the row names the v2 report and no v1 report', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        v2ReportRow({
          name: 'CTC to $2,500',
          ...STORED_CHANGES_COPY_COLUMN,
          budget_window_years: 10,
        }),
        201
      )
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.create(newV2Report);

    // Then
    const call = fetchCall(fetchMock);
    expect(call.path).toBe('/v2/user-reports');
    expect(call.body).toEqual({
      country_id: 'us',
      report_id: V2_ECONOMY_REPORT_ID,
      name: 'CTC to $2,500',
      source_note: 'Hand-built draft',
      budget_window_years: 10,
      last_run_at: expect.any(String),
    });
    expect(record).toMatchObject({
      id: ASSOCIATION_IDS.REPORT,
      reportId: V2_ECONOMY_REPORT_ID,
      apiReportId: null,
      budgetWindowYears: 10,
    });
    expect(record).not.toHaveProperty('provisions');
    expect(record).not.toHaveProperty('growthSettings');
  });

  test('given a saved report moved onto a v2 report then the row names it and no v1 report', async () => {
    // Given: a row that named its v1 report, as a transfer finds it
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow()));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      year: '2026',
    });

    // Then: API v2 refuses a null API v1 report number and drops the row's
    // own once it names a v2 report, so none is sent, and the row names no
    // run of the new report until one is given
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`);
    expect(call.body).toEqual({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: null,
      validation: null,
      last_run_at: expect.any(String),
    });
    expect(record).toMatchObject({ reportId: V2_ECONOMY_REPORT_ID, apiReportId: null });
  });

  test("given a new title then the update sends it as the row's name, and only that", async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow({ name: 'A larger credit' })));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, { title: 'A larger credit' });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`);
    expect(call.body).toEqual({ name: 'A larger credit' });
    expect(record.title).toBe('A larger credit');
  });

  test("given showHouseholds then update sends only show_households, and the row's value is its record's", async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow({ show_households: true })));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, { showHouseholds: true });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`);
    expect(call.body).toEqual({ show_households: true });
    expect(record.showHouseholds).toBe(true);
  });

  test('given a saved report archived then the update sends only that, and the record reads it back', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow({ archived: true })));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, { archived: true });

    // Then: its run, its date and its validation pin stay as they are
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`);
    expect(call.body).toEqual({ archived: true });
    expect(record.archived).toBe(true);
  });

  test('given an archived saved report brought back then the update sends archived false, and the record is not archived', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow({ archived: false })));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, { archived: false });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ archived: false });
    expect(record.archived).toBeFalsy();
  });

  test('given a change of the same report then the update sends its saved reforms and source note, and clears those set to null', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () => itemResponse(v2ReportRow()));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, {
      reformId: ASSOCIATION_IDS.REFORM,
      baselineReformId: null,
      sourceNote: 'Hand-built draft',
    });
    await store.update(ASSOCIATION_IDS.REPORT, { reformId: null, sourceNote: null });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({
      user_policy_id: ASSOCIATION_IDS.REFORM,
      baseline_user_policy_id: null,
      source_note: 'Hand-built draft',
    });
    expect(fetchCall(fetchMock, 1).body).toEqual({ user_policy_id: null, source_note: null });
  });

  test('given a run on the v2 routes with an indexed change then the row carries its growth settings and reads them back', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(v2ReportRow({ provisions: REPORT_GROWTH_SETTINGS_WIRE }), 201)
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.create({ ...newV2Report, growthSettings: REPORT_GROWTH_SETTINGS });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({ provisions: REPORT_GROWTH_SETTINGS_WIRE });
    expect(record.growthSettings).toEqual(REPORT_GROWTH_SETTINGS);
  });

  test('given a saved report moved onto a v2 report then the update sends that run’s growth settings, or none', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () => itemResponse(v2ReportRow()));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      growthSettings: REPORT_GROWTH_SETTINGS,
    });
    await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      growthSettings: {},
    });

    // Then
    expect(fetchCall(fetchMock, 0).body).toMatchObject({ provisions: REPORT_GROWTH_SETTINGS_WIRE });
    expect(fetchCall(fetchMock, 1).body).toMatchObject({ provisions: [] });
  });

  test('given a run on the v2 routes with its run then the new row names the report and that run', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(v2ReportRow({ current_run_id: V2_REPORT_RUN_ID }), 201)
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.create({ ...newV2Report, reportRunId: V2_REPORT_RUN_ID });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: V2_REPORT_RUN_ID,
    });
    expect(record.reportRunId).toBe(V2_REPORT_RUN_ID);
  });

  test.each([
    [true, true],
    [false, false],
    [undefined, undefined],
  ])(
    'given a row whose owner_chooses_run is %s then its record says ownerChoosesRun %s',
    async (ownerChoosesRunWire, expected) => {
      // Given
      const { fetchMock, context } = createTestApiContext();
      fetchMock.mockResolvedValue(
        itemResponse(
          v2ReportRow({ current_run_id: V2_REPORT_RUN_ID, owner_chooses_run: ownerChoosesRunWire })
        )
      );
      const store = new ApiV2FlagshipReportStore(context);

      // When
      const record = await store.findById(ASSOCIATION_IDS.REPORT);

      // Then
      expect(record?.ownerChoosesRun).toBe(expected);
    }
  );

  test('given a shared read whose owner chooses its current run then its record says so', () => {
    // Given
    const item = sharedReportItem({
      report_id: V2_ECONOMY_REPORT_ID,
      legacy_report_id: null,
      current_run_id: V2_REPORT_RUN_ID,
      owner_chooses_run: true,
    });

    // When
    const record = unwrapReport(parseSharedReportItem(item));

    // Then
    expect(record.ownerChoosesRun).toBe(true);
  });

  test('given a reader’s copy of a shared report then the new row names the user-report association it is made from', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(v2ReportRow({ current_run_id: V2_REPORT_RUN_ID, owner_chooses_run: true }), 201)
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.create({
      ...newV2Report,
      reportRunId: V2_REPORT_RUN_ID,
      copiedFrom: SHARED_ASSOCIATION_ID,
    });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: V2_REPORT_RUN_ID,
      copied_from_user_report_id: SHARED_ASSOCIATION_ID,
    });
    expect(record.ownerChoosesRun).toBe(true);
  });

  test('given a new row that is no copy then it names no source', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow(), 201));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    await store.create({ ...newV2Report, copiedFrom: null });

    // Then
    expect(fetchCall(fetchMock).body).not.toHaveProperty('copied_from_user_report_id');
  });

  test('given a report holding no parameter values then the new row sends none', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
          current_run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
          legacy_report_id: null,
        }),
        201
      )
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    await store.create(householdReport);

    // Then
    const body = fetchCall(fetchMock).body;
    expect(body).toMatchObject({
      report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      current_run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
    expect(body).not.toHaveProperty('provisions');
  });

  test("given a saved report moved onto a v2 report's run then the update names the report and that run", async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow({ current_run_id: V2_REPORT_RUN_ID })));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
    });

    // Then: API v2 refuses a v1 report number sent as null, and drops the row's itself
    const body = fetchCall(fetchMock).body;
    expect(body).toMatchObject({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: V2_REPORT_RUN_ID,
    });
    expect(body).not.toHaveProperty('legacy_report_id');
    expect(record.reportRunId).toBe(V2_REPORT_RUN_ID);
  });

  test('given a saved report moved onto a new run of its report then the update names that run and drops the validation pin', async () => {
    // Given: a re-run of the saved report's report has succeeded
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(v2ReportRow({ current_run_id: V2_OTHER_REPORT_RUN_ID }))
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, {
      reportRunId: V2_OTHER_REPORT_RUN_ID,
    });

    // Then: the pin described the earlier run; API v2 dated the row when the re-run was asked for
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.body).toEqual({ current_run_id: V2_OTHER_REPORT_RUN_ID, validation: null });
    expect(record.reportRunId).toBe(V2_OTHER_REPORT_RUN_ID);
  });

  test("given a saved report moved onto a budget window then the row names it with the window's size", async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow()));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: null,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      budgetWindowYears: 6,
    });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({
      report_id: V2_BUDGET_WINDOW_REPORT_ID,
      budget_window_years: 6,
    });
  });

  test('given a saved report moved onto a single year then the row keeps no window', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow()));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      budgetWindowYears: null,
    });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({
      report_id: V2_ECONOMY_REPORT_ID,
      budget_window_years: null,
    });
  });

  test('given rows of both kinds then findMine lists both, v2 and not yet migrated', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    const legacyRowId = '66666666-6666-4666-8666-666666666666';
    fetchMock.mockResolvedValue(
      pageResponse([
        v2ReportRow({ created_at: '2026-10-12T09:00:00+00:00' }),
        reportItem({ id: legacyRowId, created_at: '2026-10-12T10:00:00+00:00' }),
      ])
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const records = await store.findMine('us');

    // Then
    expect(
      records.map((record) => [record.id, record.reportId ?? null, record.apiReportId])
    ).toEqual([
      [legacyRowId, null, String(LEGACY_IDS.REPORT)],
      [ASSOCIATION_IDS.REPORT, V2_ECONOMY_REPORT_ID, null],
    ]);
  });

  test('given an archived row then findMine still lists it, marked archived, so each caller chooses whether to leave it out', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(pageResponse([v2ReportRow({ archived: true })]));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const records = await store.findMine('us');

    // Then: a reform's list leaves it out, but a change of another report
    // still counts it as using their saved reform
    expect(records.map((record) => [record.id, record.archived])).toEqual([
      [ASSOCIATION_IDS.REPORT, true],
    ]);
  });

  test('given a row migrated from v1 then the record names both reports', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(v2ReportRow({ legacy_report_id: LEGACY_IDS.REPORT })));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.findById(ASSOCIATION_IDS.REPORT);

    // Then
    expect(record).toMatchObject({
      reportId: V2_ECONOMY_REPORT_ID,
      apiReportId: String(LEGACY_IDS.REPORT),
    });
  });

  test('given a v2 report ID then findByReportId finds no row by it, and asks nothing', async () => {
    // Given: a row naming the report, and one showing the run asked for
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      pageResponse([
        v2ReportRow({ id: '88888888-8888-4888-8888-888888888888' }),
        v2ReportRow({ current_run_id: V2_REPORT_RUN_ID }),
      ])
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.findByReportId(V2_ECONOMY_REPORT_ID, V2_REPORT_RUN_ID);

    // Then: a saved report is found only by its own ID, never by its report
    expect(record).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('given a v1 report number then findByApiReportId asks for the row holding it', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(pageResponse([reportItem()]));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await store.findByApiReportId(String(LEGACY_IDS.REPORT));

    // Then
    expect(record?.apiReportId).toBe(String(LEGACY_IDS.REPORT));
    expect(fetchCall(fetchMock).query.legacy_report_id).toBe(String(LEGACY_IDS.REPORT));
  });
});

describe('getFlagshipReportStore', () => {
  test('given an account on the v2 routes then records are v2 report rows', () => {
    const { context } = createTestApiContext();

    expect(getFlagshipReportStore(context, 'v2')).toBeInstanceOf(ApiV2FlagshipReportStore);
  });

  test("given an account and no routes then the store follows V3_API_ROUTES, here 'v1'", () => {
    const { context } = createTestApiContext();

    expect(getFlagshipReportStore(context)).toBeInstanceOf(ApiFlagshipReportStore);
  });

  test('given no account on either routes then records stay in this browser', () => {
    expect(getFlagshipReportStore(null, 'v2')).toBeInstanceOf(LocalStorageFlagshipReportStore);
  });
});

describe('LocalStorageFlagshipReportStore on the v2 routes', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("given a v2 run of a budget window then the record names the window's report and is found by it", async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();

    // When
    const created = await store.create({
      ...newV2Report,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      budgetWindowYears: 3,
    });

    // Then
    const found = await new LocalStorageFlagshipReportStore().findByReportId(
      V2_BUDGET_WINDOW_REPORT_ID
    );
    expect(found).toEqual(created);
    expect(found).toMatchObject({
      apiReportId: null,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      budgetWindowYears: 3,
    });
  });

  test('given a report holding no parameter values then this browser keeps it, found by its report and run', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();

    // When
    const created = await store.create(householdReport);

    // Then
    const found = await new LocalStorageFlagshipReportStore().findByReportId(
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN
    );
    expect(found).toEqual(created);
    expect(found).toMatchObject({
      reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
      reportRunId: V2_HOUSEHOLD_REPORT_IDS.RUN,
    });
  });
});

describe('LocalStorageFlagshipReportStore updates on the v2 routes', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("given a browser record moved onto a v2 report's run then it keeps that run", async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    const saved = await store.create({ ...newV2Report, reportId: V2_SECOND_YEAR_REPORT_ID });

    // When
    await store.update(saved.id, { reportId: V2_ECONOMY_REPORT_ID, reportRunId: V2_REPORT_RUN_ID });

    // Then
    const reloaded = await new LocalStorageFlagshipReportStore().findById(saved.id);
    expect(reloaded).toMatchObject({
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
    });
  });

  test('given a browser record moved onto a new run of its report then it names that run, is dated by it, and drops its validation pin', async () => {
    // Given: a record pinned to its run
    const store = new LocalStorageFlagshipReportStore();
    const saved = await store.create({ ...newV2Report, reportRunId: V2_REPORT_RUN_ID });
    await store.saveValidation(saved.id, mockReportValidationSnapshot);
    const savedAt = (await store.findById(saved.id))!.createdAt;
    await new Promise((resolve) => setTimeout(resolve, 5));

    // When
    await store.update(saved.id, { reportRunId: V2_OTHER_REPORT_RUN_ID });

    // Then
    const reloaded = await new LocalStorageFlagshipReportStore().findById(saved.id);
    expect(reloaded).toMatchObject({
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_OTHER_REPORT_RUN_ID,
      validation: null,
    });
    expect(Date.parse(reloaded!.createdAt)).toBeGreaterThan(Date.parse(savedAt));
  });

  test('given a browser record moved onto another v2 report with no run then it names no run', async () => {
    // Given: a record showing a run of its report
    const store = new LocalStorageFlagshipReportStore();
    const saved = await store.create({ ...newV2Report, reportRunId: V2_REPORT_RUN_ID });

    // When
    const updated = await store.update(saved.id, { reportId: V2_SECOND_YEAR_REPORT_ID });

    // Then: the old report's run is not the new report's
    const reloaded = await new LocalStorageFlagshipReportStore().findById(saved.id);
    expect(reloaded?.reportId).toBe(V2_SECOND_YEAR_REPORT_ID);
    expect(reloaded?.reportRunId).toBeUndefined();
    expect(updated.reportRunId ?? null).toBeNull();
  });
});

describe('reportLink and findReportRecordByLink', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("given a browser record of a v2 report then its link is the v2 report's ID", async () => {
    const record = await new LocalStorageFlagshipReportStore().create(newV2Report);

    expect(reportLink(record)).toBe(V2_ECONOMY_REPORT_ID);
  });

  test('given a browser record of a v1 report then its link is still the v1 number', async () => {
    const record = await new LocalStorageFlagshipReportStore().create({
      ...newV2Report,
      apiReportId: '4512',
      reportId: undefined,
    });

    expect(reportLink(record)).toBe('4512');
  });

  test("given a v2 report's ID then the browser record of that report is found by it", async () => {
    const store = new LocalStorageFlagshipReportStore();
    const record = await store.create(newV2Report);

    await expect(
      findReportRecordByLink(store, V2_ECONOMY_REPORT_ID, { isAccount: false })
    ).resolves.toEqual(record);
  });

  test("given a v2 report's ID and a run without an account then the browser record of that run is found, not the newest record of the report", async () => {
    // Given: two records of one report, the newer one of another run
    const store = new LocalStorageFlagshipReportStore();
    await store.create({ ...newV2Report, title: 'First run', reportRunId: V2_REPORT_RUN_ID });
    await store.create({
      ...newV2Report,
      title: 'Second run',
      reportRunId: V2_OTHER_REPORT_RUN_ID,
    });

    // When
    const record = await findReportRecordByLink(store, V2_ECONOMY_REPORT_ID, {
      isAccount: false,
      runId: V2_REPORT_RUN_ID,
    });

    // Then
    expect(record?.title).toBe('First run');
  });

  test("given a v2 report's ID and a run no browser record shows then the newest record of the report is found", async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    await store.create({ ...newV2Report, title: 'First run', reportRunId: V2_REPORT_RUN_ID });
    await store.create({ ...newV2Report, title: 'Second run', reportRunId: V2_REPORT_RUN_ID });

    // When
    const record = await findReportRecordByLink(store, V2_ECONOMY_REPORT_ID, {
      isAccount: false,
      runId: V2_OTHER_REPORT_RUN_ID,
    });

    // Then
    expect(record?.title).toBe('Second run');
  });

  test("given a v2 report's ID and an account then only a row with that ID is looked up, never a row naming that report", async () => {
    // Given: no row has the ID, and a row names the report
    const { fetchMock, context } = createTestApiContext();
    fetchMock
      .mockResolvedValueOnce(errorResponse(404, 'Not found'))
      .mockResolvedValueOnce(pageResponse([v2ReportRow()]));
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const record = await findReportRecordByLink(store, V2_ECONOMY_REPORT_ID, { isAccount: true });

    // Then: a link with an account is a row's ID, never a report's
    expect(record).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchCall(fetchMock).path).toBe(`/v2/user-reports/${V2_ECONOMY_REPORT_ID}`);
  });

  test('given the v1 account store and a UUID no row has then nothing else is asked', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValueOnce(errorResponse(404, 'Not found'));
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await findReportRecordByLink(store, V2_ECONOMY_REPORT_ID, { isAccount: true });

    // Then
    expect(record).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('reportPath', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test("given an account row then its page path is the row's ID", () => {
    const row = unwrapReport(
      parseSharedReportItem(
        sharedReportItem({
          report_id: V2_ECONOMY_REPORT_ID,
          current_run_id: V2_REPORT_RUN_ID,
          legacy_report_id: null,
        })
      )
    );

    expect(reportPath('us', row)).toBe(`/us/report/${ASSOCIATION_IDS.REPORT}`);
  });

  test('given a browser record of a v2 report then its page path is the report with its run', async () => {
    const record = await new LocalStorageFlagshipReportStore().create({
      ...newV2Report,
      reportRunId: V2_REPORT_RUN_ID,
    });

    expect(reportPath('us', record)).toBe(
      `/us/report/${V2_ECONOMY_REPORT_ID}?run=${V2_REPORT_RUN_ID}`
    );
  });

  test('given a browser record of a v1 report then its page path is the v1 number', async () => {
    const record = await new LocalStorageFlagshipReportStore().create({
      ...newV2Report,
      apiReportId: '4512',
      reportId: undefined,
    });

    expect(reportPath('us', record)).toBe('/us/report/4512');
  });
});

describe('parseReportItem and whether a saved report is archived', () => {
  test('given an archived row then its record is archived', () => {
    const record = unwrapReport(parseReportItem(v2ReportRow({ archived: true })));

    expect(record.archived).toBe(true);
  });

  test('given a row that is not archived then its record is not archived', () => {
    const record = unwrapReport(parseReportItem(v2ReportRow({ archived: false })));

    expect(record.archived).toBeFalsy();
  });

  test('given a row without the field, as API v1 answers before F3 · 1, then its record is not archived', () => {
    const { archived: _archived, ...rowWithoutField } = v2ReportRow();

    const record = unwrapReport(parseReportItem(rowWithoutField as UserReportItem));

    expect(record.archived).toBeFalsy();
  });
});

describe('parseSharedReportItem', () => {
  test('given a shared report its owner archived then the record is archived', () => {
    const record = unwrapReport(
      parseSharedReportItem(
        sharedReportItem({
          report_id: V2_ECONOMY_REPORT_ID,
          legacy_report_id: null,
          archived: true,
        })
      )
    );

    expect(record.archived).toBe(true);
  });

  test('given a shared read without the field, as API v1 answers before F3 · 1, then the record is not archived', () => {
    const { archived: _archived, ...itemWithoutField } = sharedReportItem({
      report_id: V2_ECONOMY_REPORT_ID,
      legacy_report_id: null,
    });

    const record = unwrapReport(parseSharedReportItem(itemWithoutField as SharedReportItem));

    expect(record.archived).toBeFalsy();
  });

  test('given a shared report with its current run then the record names that run', () => {
    const record = unwrapReport(
      parseSharedReportItem(
        sharedReportItem({
          report_id: V2_ECONOMY_REPORT_ID,
          current_run_id: V2_REPORT_RUN_ID,
          legacy_report_id: null,
        })
      )
    );

    expect(record.reportRunId).toBe(V2_REPORT_RUN_ID);
  });

  test('given a shared report of a v2 report then the record names it', () => {
    const record = unwrapReport(
      parseSharedReportItem(
        sharedReportItem({ report_id: V2_ECONOMY_REPORT_ID, legacy_report_id: null })
      )
    );

    expect(record).toMatchObject({ reportId: V2_ECONOMY_REPORT_ID, apiReportId: null });
  });

  test("given a shared report with its indexed changes' growth settings then the record keeps them", () => {
    const record = unwrapReport(
      parseSharedReportItem(sharedReportItem({ provisions: REPORT_GROWTH_SETTINGS_WIRE }))
    );

    expect(record.growthSettings).toEqual(REPORT_GROWTH_SETTINGS);
  });

  test('given a shared report not yet migrated then the record names its v1 report only', () => {
    const record = unwrapReport(parseSharedReportItem(sharedReportItem()));

    expect(record.apiReportId).toBe(String(LEGACY_IDS.REPORT));
    expect(record.reportId).toBeUndefined();
  });
});

describe('ApiFlagshipReportStore before the switch', () => {
  test('given a row migrated from v1, naming both reports, then its record names only the v1 report', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      pageResponse([v2ReportRow({ legacy_report_id: LEGACY_IDS.REPORT })])
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const [record] = await store.findMine('us');

    // Then
    expect(record.apiReportId).toBe(String(LEGACY_IDS.REPORT));
    expect(record).not.toHaveProperty('reportId');
  });
});

describe('LocalStorageFlagshipReportStore by routes', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('given a record of a v2 report then the v1 routes do not list it, as they cannot open it', async () => {
    // Given
    await new LocalStorageFlagshipReportStore('v2').create(newV2Report);

    // When
    const listedOnV1 = await new LocalStorageFlagshipReportStore('v1').findMine('us');
    const listedOnV2 = await new LocalStorageFlagshipReportStore('v2').findMine('us');

    // Then
    expect(listedOnV1).toEqual([]);
    expect(listedOnV2.map((record) => record.reportId)).toEqual([V2_ECONOMY_REPORT_ID]);
  });
});
