import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  ApiFlagshipReportStore,
  ApiV2FlagshipReportStore,
  FLAGSHIP_REPORTS_KEY,
  getFlagshipReportStore,
  LocalStorageFlagshipReportStore,
  NewFlagshipReport,
} from '@/api/flagshipReportStore';
import { BrowserOnlyIdError } from '@/api/v2Associations';
import { V2_MAX_PAGE_SIZE } from '@/api/v2UserClient';
import { validationToWire } from '@/libs/flagship/reportValidation';
import { V2_ECONOMY_REPORT_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_HOUSEHOLD_REPORT_IDS } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  ASSOCIATION_IDS,
  createTestApiContext,
  fetchCall,
  itemResponse,
  pageResponse,
  reportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  CURRENT_LAW_GROWTH,
  CURRENT_LAW_GROWTH_WIRE,
  INDEXED_PARAMETER,
  REPORT_GROWTH_SETTINGS,
  REPORT_GROWTH_SETTINGS_WIRE,
} from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import { mockReportValidationSnapshot } from '@/tests/fixtures/libs/flagship/reportValidationMocks';
import type { UserReportItem } from '@/types/v2User';

const API_REPORT_ID = '4512';
const OTHER_API_REPORT_ID = '9999';
/** Someone else's user-report association, shared by its link, that a reader copies. */
const SHARED_ASSOCIATION_ID = '88888888-8888-4888-8888-888888888888';

/**
 * A run's record as a caller hands it over. It still carries the reform's
 * changes, as callers' objects did before saved reports stopped keeping a
 * copy of them: the stores must keep none.
 */
const newReport = {
  countryId: 'us',
  apiReportId: API_REPORT_ID,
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
} as NewFlagshipReport;

/** A copy of a report's changes, as rows and browser records kept before they were read from the report's policy. */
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

/** When a report first ran, and when it ran again. */
const FIRST_RUN_AT = '2026-10-14T09:00:00.000Z';
const SECOND_RUN_AT = '2026-10-29T10:00:00.000Z';

describe('LocalStorageFlagshipReportStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test("given a run's record then the browser keeps no copy of the reform's changes", async () => {
    // When
    const created = await new LocalStorageFlagshipReportStore().create(newReport);

    // Then
    expect(created).not.toHaveProperty('provisions');
    const [stored] = JSON.parse(localStorage.getItem(FLAGSHIP_REPORTS_KEY)!);
    expect(stored).not.toHaveProperty('provisions');
  });

  test('given a created report then it is found by its API report id', async () => {
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);

    await expect(store.findByApiReportId(API_REPORT_ID)).resolves.toEqual(created);
    await expect(store.findByApiReportId(OTHER_API_REPORT_ID)).resolves.toBeNull();
  });

  test('given reports in two countries then findMine lists one country, newest first', async () => {
    const store = new LocalStorageFlagshipReportStore();
    const older = await store.create(newReport);
    await new Promise((resolve) => setTimeout(resolve, 5));
    const newer = await store.create({ ...newReport, apiReportId: OTHER_API_REPORT_ID });
    await store.create({ ...newReport, countryId: 'uk' });

    const usRecords = await store.findMine('us');

    expect(usRecords.map((record) => record.id)).toEqual([newer.id, older.id]);
  });

  test('given a saved validation then it persists on the record', async () => {
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);

    const updated = await store.saveValidation(created.id, mockReportValidationSnapshot);

    expect(updated.validation).toEqual(mockReportValidationSnapshot);
    const reloaded = await new LocalStorageFlagshipReportStore().findById(created.id);
    expect(reloaded?.validation).toEqual(mockReportValidationSnapshot);
  });

  test('given an unknown record then saving a validation fails', async () => {
    const store = new LocalStorageFlagshipReportStore();

    await expect(store.saveValidation('lfr-missing', mockReportValidationSnapshot)).rejects.toThrow(
      'Report not found'
    );
  });

  test('given a new run then update repoints the record, dated now, unpinned, and keeps its links', async () => {
    // Given: a record pinned to its first run's validation
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(FIRST_RUN_AT));
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create({
      ...newReport,
      reformId: 'rf-local1',
      baselineReformId: 'rf-plan-b',
    });
    await store.saveValidation(created.id, mockReportValidationSnapshot);
    vi.setSystemTime(new Date(SECOND_RUN_AT));

    // When
    const updated = await store.update(created.id, { apiReportId: OTHER_API_REPORT_ID });

    // Then: the record's date is its run's, and the new run is pinned afresh
    expect(updated).toEqual({
      ...created,
      apiReportId: OTHER_API_REPORT_ID,
      createdAt: SECOND_RUN_AT,
      validation: null,
    });
    const reloaded = await new LocalStorageFlagshipReportStore().findById(created.id);
    expect(reloaded).toEqual(updated);
    await expect(store.findByApiReportId(API_REPORT_ID)).resolves.toBeNull();
  });

  test('given the browser refuses the write then update fails and the record stays as it was', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);
    vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    // When / Then
    await expect(store.update(created.id, { apiReportId: OTHER_API_REPORT_ID })).rejects.toThrow(
      'QuotaExceededError'
    );
    vi.restoreAllMocks();
    await expect(store.findById(created.id)).resolves.toEqual(created);
  });

  test('given a field passed as undefined then update keeps what is stored, as the account store does', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);

    // When
    const updated = await store.update(created.id, {
      budgetWindowYears: undefined,
      year: undefined,
    });

    // Then
    expect(updated.year).toBe(newReport.year);
  });

  test("given a record stored with a copy of the reform's changes then it reads without it, and a write drops it", async () => {
    // Given: a record saved before saved reports stopped keeping the copy.
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);
    localStorage.setItem(
      FLAGSHIP_REPORTS_KEY,
      JSON.stringify([{ ...created, schemaVersion: 2, provisions: STORED_CHANGES_COPY }])
    );

    // When
    const read = await store.findById(created.id);
    await store.update(created.id, { apiReportId: OTHER_API_REPORT_ID });

    // Then
    expect(read).not.toHaveProperty('provisions');
    const [stored] = JSON.parse(localStorage.getItem(FLAGSHIP_REPORTS_KEY)!);
    expect(stored).not.toHaveProperty('provisions');
  });

  test('given a record archived then it keeps that, with its run, date and validation as they were', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);
    await store.saveValidation(created.id, mockReportValidationSnapshot);

    // When
    const updated = await store.update(created.id, { archived: true });

    // Then
    expect(updated).toEqual({
      ...created,
      validation: mockReportValidationSnapshot,
      archived: true,
    });
    const reloaded = await new LocalStorageFlagshipReportStore().findById(created.id);
    expect(reloaded?.archived).toBe(true);
  });

  test('given an archived record brought back then it is not archived, and still listed', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create(newReport);
    await store.update(created.id, { archived: true });

    // When
    await store.update(created.id, { archived: false });

    // Then
    const reloaded = await new LocalStorageFlagshipReportStore().findById(created.id);
    expect(reloaded?.archived).toBeFalsy();
    expect((await store.findMine('us')).map((record) => record.id)).toEqual([created.id]);
  });

  test('given an unknown record then update fails', async () => {
    const store = new LocalStorageFlagshipReportStore();

    await expect(store.update('lfr-missing', { apiReportId: OTHER_API_REPORT_ID })).rejects.toThrow(
      'Report not found'
    );
  });

  test('given a run with an indexed change then the browser record keeps its growth settings', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();

    // When
    const created = await store.create({ ...newReport, growthSettings: REPORT_GROWTH_SETTINGS });

    // Then
    expect(created.growthSettings).toEqual(REPORT_GROWTH_SETTINGS);
    const reloaded = await new LocalStorageFlagshipReportStore().findById(created.id);
    expect(reloaded?.growthSettings).toEqual(REPORT_GROWTH_SETTINGS);
  });

  test('given a saved report moved onto a new run then the record keeps that run’s growth settings', async () => {
    // Given
    const store = new LocalStorageFlagshipReportStore();
    const created = await store.create({ ...newReport, growthSettings: REPORT_GROWTH_SETTINGS });

    // When: the new run indexes the value at current law's rate, and a later one indexes nothing
    await store.update(created.id, {
      apiReportId: OTHER_API_REPORT_ID,
      growthSettings: { [INDEXED_PARAMETER]: CURRENT_LAW_GROWTH },
    });
    const movedOnce = await new LocalStorageFlagshipReportStore().findById(created.id);
    await store.update(created.id, { apiReportId: API_REPORT_ID, growthSettings: {} });

    // Then
    expect(movedOnce?.growthSettings).toEqual({ [INDEXED_PARAMETER]: CURRENT_LAW_GROWTH });
    const movedTwice = await new LocalStorageFlagshipReportStore().findById(created.id);
    expect(movedTwice?.growthSettings).toBeUndefined();
  });
});

describe('ApiFlagshipReportStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('given a run then one /v2/user-reports row carries the v3 fields', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          legacy_report_id: Number(API_REPORT_ID),
          name: 'CTC to $2,500',
          source_note: 'Hand-built draft',
          // A row answering the whole copy older rows keep, none of whose changes is indexed.
          ...STORED_CHANGES_COPY_COLUMN,
          user_policy_id: ASSOCIATION_IDS.REFORM,
        }),
        201
      )
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.create({ ...newReport, reformId: ASSOCIATION_IDS.REFORM });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.path).toBe('/v2/user-reports');
    expect(call.body).toEqual({
      country_id: 'us',
      legacy_report_id: Number(API_REPORT_ID),
      name: 'CTC to $2,500',
      source_note: 'Hand-built draft',
      user_policy_id: ASSOCIATION_IDS.REFORM,
      last_run_at: expect.any(String),
    });
    expect(call.body).not.toHaveProperty('user_id');
    expect(call.body).not.toHaveProperty('year');
    expect(record).toMatchObject({
      id: ASSOCIATION_IDS.REPORT,
      apiReportId: API_REPORT_ID,
      title: 'CTC to $2,500',
      sourceNote: 'Hand-built draft',
      reformId: ASSOCIATION_IDS.REFORM,
    });
    expect(record).not.toHaveProperty('provisions');
    expect(record).not.toHaveProperty('growthSettings');
  });

  test("given a new title then the update sends it as the row's name, and only that", async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(reportItem({ name: 'A larger credit' })));
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, { title: 'A larger credit' });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ name: 'A larger credit' });
    expect(record.title).toBe('A larger credit');
  });

  test('given a saved report archived then the update sends only that, and the record reads it back', async () => {
    // Given: on API v1's routes, which E1 · 4 keeps as its undo, the store patches the same row
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(reportItem({ archived: true })));
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, { archived: true });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.body).toEqual({ archived: true });
    expect(record.archived).toBe(true);
  });

  test('given an archived saved report brought back then the update sends archived false', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(reportItem({ archived: false })));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, { archived: false });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ archived: false });
  });

  test('given a budget window then the row carries its years and reads them back', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(reportItem({ budget_window_years: 10 }), 201));
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.create({ ...newReport, budgetWindowYears: 10 });

    // Then
    expect(fetchCall(fetchMock).body.budget_window_years).toBe(10);
    expect(record.budgetWindowYears).toBe(10);
  });

  test('given a reader’s copy of a shared report then the new row names the user-report association it is made from', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({ legacy_report_id: Number(API_REPORT_ID), owner_chooses_run: true }),
        201
      )
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.create({ ...newReport, copiedFrom: SHARED_ASSOCIATION_ID });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({
      legacy_report_id: Number(API_REPORT_ID),
      copied_from_user_report_id: SHARED_ASSOCIATION_ID,
    });
    expect(record.ownerChoosesRun).toBe(true);
  });

  test('given a copy whose source is a record kept in this browser then the new row names no source', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(itemResponse(reportItem(), 201));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.create({ ...newReport, copiedFrom: 'lfr-browser-record' });

    // Then
    expect(fetchCall(fetchMock).body).not.toHaveProperty('copied_from_user_report_id');
  });

  test('given a one-year run then the row has no budget window', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () => itemResponse(reportItem(), 201));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.create({ ...newReport, budgetWindowYears: 1 });
    const record = await store.create({ ...newReport, budgetWindowYears: null });

    // Then
    expect(fetchCall(fetchMock, 0).body).not.toHaveProperty('budget_window_years');
    expect(fetchCall(fetchMock, 1).body).not.toHaveProperty('budget_window_years');
    expect(record).not.toHaveProperty('budgetWindowYears');
  });

  test('given a comparison with a saved reform then the row links it, unless browser-only', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () => itemResponse(reportItem(), 201));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.create({ ...newReport, baselineReformId: ASSOCIATION_IDS.POLICY });
    await store.create({ ...newReport, baselineReformId: 'rf-browser1' });

    // Then
    expect(fetchCall(fetchMock, 0).body.baseline_user_policy_id).toBe(ASSOCIATION_IDS.POLICY);
    expect(fetchCall(fetchMock, 1).body).not.toHaveProperty('baseline_user_policy_id');
  });

  test('given a reform saved in this browser then the account row is not linked to it', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () => itemResponse(reportItem(), 201));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.create({ ...newReport, reformId: ASSOCIATION_IDS.REFORM });
    await store.create({ ...newReport, reformId: 'rf-browser1' });

    // Then
    expect(fetchCall(fetchMock, 0).body.user_policy_id).toBe(ASSOCIATION_IDS.REFORM);
    expect(fetchCall(fetchMock, 1).body).not.toHaveProperty('user_policy_id');
  });

  test('given a UK run while the store is in the US then the row is written in the UK', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext('us');
    fetchMock.mockResolvedValue(itemResponse(reportItem({ country_id: 'uk' }), 201));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.create({ ...newReport, countryId: 'uk' });

    // Then
    const call = fetchCall(fetchMock);
    expect(call.query).toEqual({ country_id: 'uk' });
    expect(call.body.country_id).toBe('uk');
  });

  test('given an API report id then findByApiReportId filters by legacy_report_id', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      pageResponse([reportItem({ legacy_report_id: Number(API_REPORT_ID) })])
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.findByApiReportId(API_REPORT_ID);

    // Then
    expect(fetchCall(fetchMock).query).toEqual({
      country_id: 'us',
      legacy_report_id: API_REPORT_ID,
      limit: '1',
    });
    expect(record?.apiReportId).toBe(API_REPORT_ID);
  });

  test('given a snapshot then saveValidation patches the validation wire format', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    const wire = validationToWire(mockReportValidationSnapshot);
    fetchMock.mockResolvedValue(itemResponse(reportItem({ validation: wire })));
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.saveValidation(ASSOCIATION_IDS.REPORT, mockReportValidationSnapshot);

    // Then
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`);
    expect(call.body).toEqual({ validation: wire });
    expect(record.validation).toEqual(mockReportValidationSnapshot);
  });

  test('given a new run then update repoints the row to it, and nothing else', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          legacy_report_id: Number(OTHER_API_REPORT_ID),
          user_policy_id: ASSOCIATION_IDS.REFORM,
          last_run_at: SECOND_RUN_AT,
        })
      )
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: OTHER_API_REPORT_ID,
    });

    // Then: the row keeps its ID, which is the report's link
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('PATCH');
    expect(call.path).toBe(`/v2/user-reports/${ASSOCIATION_IDS.REPORT}`);
    // The new run is pinned afresh, and the record is dated by it.
    expect(call.body).toEqual({
      legacy_report_id: Number(OTHER_API_REPORT_ID),
      validation: null,
      last_run_at: expect.any(String),
    });
    expect(record).toMatchObject({
      id: ASSOCIATION_IDS.REPORT,
      apiReportId: OTHER_API_REPORT_ID,
      reformId: ASSOCIATION_IDS.REFORM,
      createdAt: SECOND_RUN_AT,
    });
  });

  test('given a change of the same report then the update links the row to its saved reform, unless browser-only', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () => itemResponse(reportItem()));
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, { reformId: ASSOCIATION_IDS.REFORM });
    await store.update(ASSOCIATION_IDS.REPORT, { reformId: 'rf-local1' });

    // Then
    expect(fetchCall(fetchMock).body).toEqual({ user_policy_id: ASSOCIATION_IDS.REFORM });
    expect(fetchCall(fetchMock, 1).body).toEqual({ user_policy_id: null });
  });

  test('given a run with an indexed change then the row carries its growth settings and reads them back', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          legacy_report_id: Number(API_REPORT_ID),
          provisions: REPORT_GROWTH_SETTINGS_WIRE,
        }),
        201
      )
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.create({ ...newReport, growthSettings: REPORT_GROWTH_SETTINGS });

    // Then
    expect(fetchCall(fetchMock).body).toMatchObject({ provisions: REPORT_GROWTH_SETTINGS_WIRE });
    expect(record.growthSettings).toEqual(REPORT_GROWTH_SETTINGS);
  });

  test('given a saved report moved onto a new run then the update sends that run’s growth settings, or none', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockImplementation(async () =>
      itemResponse(reportItem({ legacy_report_id: Number(OTHER_API_REPORT_ID) }))
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: OTHER_API_REPORT_ID,
      growthSettings: REPORT_GROWTH_SETTINGS,
    });
    await store.update(ASSOCIATION_IDS.REPORT, {
      apiReportId: OTHER_API_REPORT_ID,
      growthSettings: {},
    });

    // Then
    expect(fetchCall(fetchMock, 0).body).toMatchObject({ provisions: REPORT_GROWTH_SETTINGS_WIRE });
    expect(fetchCall(fetchMock, 1).body).toMatchObject({ provisions: [] });
  });

  test("given a row's growth settings then only indexed changes read back, each with the settings it has", async () => {
    // Given: a change held fixed, and one saved without its rounding
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          legacy_report_id: Number(API_REPORT_ID),
          provisions: [
            {
              path: INDEXED_PARAMETER,
              growth: 'gov.bls.cpi.cpi_u',
              growth_start: 2027,
              growth_base: 2026,
            },
            { path: 'gov.irs.credits.ctc.amount.base[0].amount', growth: 'fixed' },
            { path: 'gov.irs.credits.eitc.max[0].amount', ...CURRENT_LAW_GROWTH_WIRE },
          ],
        })
      )
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const record = await store.findById(ASSOCIATION_IDS.REPORT);

    // Then
    expect(record?.growthSettings).toEqual({
      [INDEXED_PARAMETER]: { growth: 'gov.bls.cpi.cpi_u', growthStart: 2027, growthBase: 2026 },
      'gov.irs.credits.eitc.max[0].amount': CURRENT_LAW_GROWTH,
    });
  });
});

describe('ApiFlagshipReportStore and a row with a provisions item that is not an object', () => {
  test('given such a row then it reads, with the growth settings of its other items', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      itemResponse(
        reportItem({
          legacy_report_id: Number(API_REPORT_ID),
          provisions: [
            null,
            ...REPORT_GROWTH_SETTINGS_WIRE,
          ] as unknown as UserReportItem['provisions'],
        })
      )
    );
    const store = new ApiFlagshipReportStore(context);

    // When
    const reading = store.findById(ASSOCIATION_IDS.REPORT);

    // Then
    await expect(reading).resolves.toMatchObject({ growthSettings: REPORT_GROWTH_SETTINGS });
  });
});

describe('ApiFlagshipReportStore with records saved in this browser', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('given an lfr- record saved while signed out then signed in it is refused, not read locally', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    const localRecord = await new LocalStorageFlagshipReportStore().create(newReport);
    const store = new ApiFlagshipReportStore(context);

    // When / Then
    await expect(store.findById(localRecord.id)).rejects.toBeInstanceOf(BrowserOnlyIdError);
    await expect(
      store.saveValidation(localRecord.id, mockReportValidationSnapshot)
    ).rejects.toBeInstanceOf(BrowserOnlyIdError);
    await expect(
      store.update(localRecord.id, { apiReportId: OTHER_API_REPORT_ID })
    ).rejects.toBeInstanceOf(BrowserOnlyIdError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('getFlagshipReportStore', () => {
  test('given no account then records stay in localStorage', () => {
    expect(getFlagshipReportStore(null)).toBeInstanceOf(LocalStorageFlagshipReportStore);
  });

  test('given an account on the v1 routes then records are v1 report rows', () => {
    expect(getFlagshipReportStore(createTestApiContext().context, 'v1')).toBeInstanceOf(
      ApiFlagshipReportStore
    );
  });
});

describe('findIncludingHousehold', () => {
  /** The user-report associations of a society-wide report and a household report that include the household. */
  const SOCIETY_WIDE_ROW_ID = '77777777-7777-4777-8777-777777777777';
  const HOUSEHOLD_REPORT_ROW_ID = '88888888-8888-4888-8888-888888888888';
  /** An association that names no report the app can open. */
  const NO_REPORT_ROW_ID = '99999999-9999-4999-8999-999999999999';

  beforeEach(() => {
    localStorage.clear();
  });

  test('given a saved household then the API v2 store lists the reports that include it with one filtered read', async () => {
    // Given
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(
      pageResponse([
        reportItem({
          id: SOCIETY_WIDE_ROW_ID,
          report_id: V2_ECONOMY_REPORT_ID,
          legacy_report_id: null,
          created_at: '2026-12-20T09:00:00+00:00',
        }),
        reportItem({
          id: HOUSEHOLD_REPORT_ROW_ID,
          report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
          legacy_report_id: null,
          created_at: '2026-12-21T09:00:00+00:00',
        }),
        reportItem({ id: NO_REPORT_ROW_ID, report_id: null, legacy_report_id: null }),
      ])
    );
    const store = new ApiV2FlagshipReportStore(context);

    // When
    const records = await store.findIncludingHousehold(ASSOCIATION_IDS.HOUSEHOLD);

    // Then: newest first, and only the rows that name a report
    expect(records.map((record) => [record.id, record.reportId])).toEqual([
      [HOUSEHOLD_REPORT_ROW_ID, V2_HOUSEHOLD_REPORT_IDS.REPORT],
      [SOCIETY_WIDE_ROW_ID, V2_ECONOMY_REPORT_ID],
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const call = fetchCall(fetchMock);
    expect(call.method).toBe('GET');
    expect(call.path).toBe('/v2/user-reports');
    expect(call.query).toEqual({
      country_id: 'us',
      user_household_id: ASSOCIATION_IDS.HOUSEHOLD,
      offset: '0',
      limit: String(V2_MAX_PAGE_SIZE),
    });
  });

  test("given a saved household then the API v1 store and the browser's store list none", async () => {
    // Given: a saved report in the account and one in this browser
    const { fetchMock, context } = createTestApiContext();
    fetchMock.mockResolvedValue(pageResponse([reportItem()]));
    const browserStore = new LocalStorageFlagshipReportStore();
    await browserStore.create(newReport);

    // When
    const accountRecords = await new ApiFlagshipReportStore(context).findIncludingHousehold(
      ASSOCIATION_IDS.HOUSEHOLD
    );
    const browserRecords = await browserStore.findIncludingHousehold(ASSOCIATION_IDS.HOUSEHOLD);

    // Then: neither holds saved households, so neither asks
    expect(accountRecords).toEqual([]);
    expect(browserRecords).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
