import { describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import {
  findReportCopy,
  listedReformId,
  reportCopyPolicies,
  saveReportCopy,
} from '@/libs/flagship/reportCopy';
import {
  BASELINE_PARAMETERS,
  COPY_ASSOCIATION_IDS,
  COPY_V1_REPORT,
  COPY_V2_REPORT,
  fakeReformStore,
  fakeReportStore,
  OWNER_BASELINE_NAME,
  OWNER_VALIDATION_PIN,
  readerReform,
  readerReportRecord,
  REFORM_PARAMETERS,
  SHARED_REPORT_TITLE,
  SHARED_SOURCE_NOTE,
  sharedRecord,
  v1CopySource,
  v2CopySource,
} from '@/tests/fixtures/libs/flagship/reportCopyMocks';
import {
  CPI_U_GROWTH,
  INDEXED_PARAMETER,
} from '@/tests/fixtures/libs/flagship/reportGrowthSettingsMocks';
import {
  INDEXED_CHANGE_BY_YEAR,
  INDEXED_PARAMETERS,
  INDEXED_POLICY_METADATA,
  STANDARD_DEDUCTION_PATH,
} from '@/tests/fixtures/libs/flagship/storedPolicyValueMocks';

describe('saveReportCopy', () => {
  test("given a reader with no user-policy association for the reform then the copy names the same API v2 report and run, linked to a new user-policy association for the report's reform policy", async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();

    // When
    const saved = await saveReportCopy(v2CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then: the reader's user-policy association names the same policy, under the report's title
    expect(reforms.create).toHaveBeenCalledTimes(1);
    expect(reforms.create).toHaveBeenCalledWith(
      expect.objectContaining({
        countryId: 'us',
        label: SHARED_REPORT_TITLE,
        v2PolicyId: COPY_V2_REPORT.REFORM_POLICY_ID,
        parameters: REFORM_PARAMETERS,
        baseline: 'current-law',
      })
    );
    // And the reader's user-report association names the same report and run, linked to it
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({
        countryId: 'us',
        apiReportId: null,
        reportId: COPY_V2_REPORT.REPORT_ID,
        reportRunId: COPY_V2_REPORT.RUN_ID,
        title: SHARED_REPORT_TITLE,
        sourceNote: SHARED_SOURCE_NOTE,
        reformId: COPY_ASSOCIATION_IDS.READER_REFORM,
        baselineReformId: null,
      })
    );
    expect(saved.copy.id).toBe(COPY_ASSOCIATION_IDS.COPY);
    expect(saved.reform?.id).toBe(COPY_ASSOCIATION_IDS.READER_REFORM);
  });

  test("given a shared report then the copy names the owner's user-report association it is made from", async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();

    // When
    await saveReportCopy(v2CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then: API v2 copies whether the owner chooses its runs from that association
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ copiedFrom: COPY_ASSOCIATION_IDS.OWNER_REPORT })
    );
  });

  test('given an API v1 report then the copy names its report number, linked to a user-policy association for its API v1 policy', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();

    // When
    await saveReportCopy(v1CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then
    expect(reforms.create).toHaveBeenCalledTimes(1);
    const [reformCreated] = reforms.create.mock.calls[0];
    expect(reformCreated.policyId).toBe(COPY_V1_REPORT.REFORM_POLICY_NUMBER);
    expect(reformCreated.v2PolicyId ?? null).toBeNull();
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({
        apiReportId: COPY_V1_REPORT.REPORT_NUMBER,
        reportId: null,
        reformId: COPY_ASSOCIATION_IDS.READER_REFORM,
      })
    );
  });

  test('given the reader already has a user-policy association naming the same policy then the copy links to it and creates none', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore([readerReform()]);

    // When
    const saved = await saveReportCopy(v2CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then
    expect(reforms.create).not.toHaveBeenCalled();
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: COPY_ASSOCIATION_IDS.READER_REFORM })
    );
    expect(saved.reform?.label).toBe('My CTC reform');
  });

  test("given the report's policy is indexed and the reader's sets the same value in each year then the copy links to the reader's", async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore([
      readerReform({
        v2PolicyId: 'another-policy',
        parameters: [{ name: STANDARD_DEDUCTION_PATH, values: INDEXED_CHANGE_BY_YEAR }],
      }),
    ]);
    const source = v2CopySource();

    // When
    await saveReportCopy(
      { ...source, reform: { ...source.reform!, parameters: INDEXED_PARAMETERS } },
      {
        reportStore: reports.store,
        reformStore: reforms.store,
        currentLaw: INDEXED_POLICY_METADATA,
      }
    );

    // Then
    expect(reforms.create).not.toHaveBeenCalled();
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: COPY_ASSOCIATION_IDS.READER_REFORM })
    );
  });

  test('given the reader has a user-policy association setting the same parameters through another policy then the copy links to it', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore([
      readerReform({ v2PolicyId: COPY_V2_REPORT.SAME_PARAMETERS_POLICY_ID }),
    ]);

    // When
    await saveReportCopy(v2CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then
    expect(reforms.create).not.toHaveBeenCalled();
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: COPY_ASSOCIATION_IDS.READER_REFORM })
    );
  });

  test('given the reader archived their user-policy association naming the same policy then the copy links to a new one', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore([
      readerReform({ id: COPY_ASSOCIATION_IDS.ARCHIVED_READER_REFORM, archived: true }),
    ]);

    // When
    await saveReportCopy(v2CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then
    expect(reforms.create).toHaveBeenCalledTimes(1);
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: COPY_ASSOCIATION_IDS.READER_REFORM })
    );
  });

  test('given the reader archived their user-policy association setting the same parameters then the copy links to a new one', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore([
      readerReform({
        id: COPY_ASSOCIATION_IDS.ARCHIVED_READER_REFORM,
        v2PolicyId: COPY_V2_REPORT.SAME_PARAMETERS_POLICY_ID,
        archived: true,
      }),
    ]);

    // When
    await saveReportCopy(v2CopySource(), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then
    expect(reforms.create).toHaveBeenCalledTimes(1);
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ reformId: COPY_ASSOCIATION_IDS.READER_REFORM })
    );
  });

  test('given a user-policy association whose changes could not be loaded then the copy does not link to it for a reform it cannot compare', async () => {
    // Given: the reader's association lists with no parameters, and the report's reform policy
    // could not be loaded either
    const reports = fakeReportStore();
    const reforms = fakeReformStore([
      readerReform({
        v2PolicyId: COPY_V2_REPORT.SAME_PARAMETERS_POLICY_ID,
        parameters: [],
        parametersUnavailable: true,
      }),
    ]);

    // When
    await saveReportCopy(
      v2CopySource({
        reform: {
          policyId: COPY_V2_REPORT.REFORM_POLICY_ID,
          parameters: null,
          label: SHARED_REPORT_TITLE,
        },
      }),
      { reportStore: reports.store, reformStore: reforms.store }
    );

    // Then
    expect(reforms.create).toHaveBeenCalledTimes(1);
  });

  test("given a baseline other than current law then the copy links to the reader's user-policy association for it, named as its owner named it", async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();

    // When
    await saveReportCopy(
      v2CopySource({
        baseline: {
          policyId: COPY_V2_REPORT.BASELINE_POLICY_ID,
          parameters: BASELINE_PARAMETERS,
          label: OWNER_BASELINE_NAME,
        },
      }),
      { reportStore: reports.store, reformStore: reforms.store }
    );

    // Then
    expect(reforms.create).toHaveBeenCalledWith(
      expect.objectContaining({
        label: OWNER_BASELINE_NAME,
        v2PolicyId: COPY_V2_REPORT.BASELINE_POLICY_ID,
      })
    );
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({
        reformId: COPY_ASSOCIATION_IDS.READER_REFORM,
        baselineReformId: COPY_ASSOCIATION_IDS.READER_BASELINE,
      })
    );
  });

  test('given a reform that runs current law then the copy links to no user-policy association for it', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();

    // When
    const saved = await saveReportCopy(v2CopySource({ reform: null }), {
      reportStore: reports.store,
      reformStore: reforms.store,
    });

    // Then
    expect(reforms.create).not.toHaveBeenCalled();
    expect(reports.create).toHaveBeenCalledWith(expect.objectContaining({ reformId: null }));
    expect(saved.reform).toBeNull();
  });

  test('given the shared report keeps a budget window and growth settings then the copy keeps them', async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();
    const growthSettings = { [INDEXED_PARAMETER]: CPI_U_GROWTH };

    // When
    await saveReportCopy(
      v2CopySource({ shared: sharedRecord({ budgetWindowYears: 10, growthSettings }) }),
      { reportStore: reports.store, reformStore: reforms.store }
    );

    // Then
    expect(reports.create).toHaveBeenCalledWith(
      expect.objectContaining({ budgetWindowYears: 10, growthSettings })
    );
  });

  test("given the owner pinned the report's validation then the copy keeps the same pin", async () => {
    // Given
    const reports = fakeReportStore();
    const reforms = fakeReformStore();

    // When
    const saved = await saveReportCopy(
      v2CopySource({ shared: sharedRecord({ validation: OWNER_VALIDATION_PIN }) }),
      { reportStore: reports.store, reformStore: reforms.store }
    );

    // Then
    expect(reports.saveValidation).toHaveBeenCalledWith(
      COPY_ASSOCIATION_IDS.COPY,
      OWNER_VALIDATION_PIN
    );
    expect(saved.copy.validation).toEqual(OWNER_VALIDATION_PIN);
  });

  test('given the pin cannot be saved then the copy is still saved', async () => {
    // Given
    const reports = fakeReportStore();
    reports.saveValidation.mockRejectedValueOnce(new Error('Failed to update report'));
    const reforms = fakeReformStore();

    // When
    const saved = await saveReportCopy(
      v2CopySource({ shared: sharedRecord({ validation: OWNER_VALIDATION_PIN }) }),
      { reportStore: reports.store, reformStore: reforms.store }
    );

    // Then
    expect(saved.copy.id).toBe(COPY_ASSOCIATION_IDS.COPY);
  });
});

describe('findReportCopy', () => {
  const TEN_YEAR_WINDOW = 10;
  const ANOTHER_V2_REPORT_ID = '9a9a9a9a-9a9a-4a9a-8a9a-9a9a9a9a9a9a';

  test('given a user-report association of the reader naming the same API v2 report and run then it is their copy', () => {
    // Given
    const records = [readerReportRecord()];

    // When
    const copy = findReportCopy(records, v2CopySource().target);

    // Then
    expect(copy?.id).toBe(COPY_ASSOCIATION_IDS.EARLIER_COPY);
  });

  test('given a user-report association of the reader naming another run of the same API v2 report then it is still their copy', () => {
    // Given: their copy re-ran since they saved it
    const records = [readerReportRecord({ reportRunId: COPY_V2_REPORT.OTHER_RUN_ID })];

    // When
    const copy = findReportCopy(records, v2CopySource().target);

    // Then
    expect(copy?.id).toBe(COPY_ASSOCIATION_IDS.EARLIER_COPY);
  });

  test('given the reader archived their only copy of the report then the reader has no copy, so they can save it again', () => {
    // Given: app v3 lists an archived report nowhere
    const records = [readerReportRecord({ archived: true })];

    // When
    const copy = findReportCopy(records, v2CopySource().target);

    // Then
    expect(copy).toBeNull();
  });

  test('given an archived copy of the report and one that is not then the one that is not archived is their copy', () => {
    // Given: the reader archived one copy, then saved the report again
    const records = [
      readerReportRecord({ id: COPY_ASSOCIATION_IDS.COPY, archived: true }),
      readerReportRecord(),
    ];

    // When
    const copy = findReportCopy(records, v2CopySource().target);

    // Then
    expect(copy?.id).toBe(COPY_ASSOCIATION_IDS.EARLIER_COPY);
  });

  test('given only a user-report association naming another API v2 report then the reader has no copy', () => {
    // Given
    const records = [readerReportRecord({ reportId: ANOTHER_V2_REPORT_ID })];

    // When
    const copy = findReportCopy(records, v2CopySource().target);

    // Then
    expect(copy).toBeNull();
  });

  test('given a user-report association of the reader naming the same API v1 report then it is their copy', () => {
    // Given
    const records = [
      readerReportRecord({
        apiReportId: COPY_V1_REPORT.REPORT_NUMBER,
        reportId: null,
        reportRunId: null,
      }),
    ];

    // When
    const copy = findReportCopy(records, v1CopySource().target);

    // Then
    expect(copy?.id).toBe(COPY_ASSOCIATION_IDS.EARLIER_COPY);
  });

  test('given a user-report association naming another API v1 report then the reader has no copy', () => {
    // Given
    const records = [readerReportRecord({ apiReportId: '616', reportId: null, reportRunId: null })];

    // When
    const copy = findReportCopy(records, v1CopySource().target);

    // Then
    expect(copy).toBeNull();
  });

  test("given the reader's single year naming the same API v1 report as a 10-year budget window then the reader has no copy of the window", () => {
    // Given: API v1 reuses the window's first-year report for a single year
    const records = [
      readerReportRecord({
        apiReportId: COPY_V1_REPORT.REPORT_NUMBER,
        reportId: null,
        reportRunId: null,
        budgetWindowYears: null,
      }),
    ];
    const windowTarget = { ...v1CopySource().target, budgetWindowYears: TEN_YEAR_WINDOW };

    // When
    const copy = findReportCopy(records, windowTarget);

    // Then
    expect(copy).toBeNull();
  });

  test('given the reader has the same API v1 report with the same budget window, or a 1-year window for a single year, then it is their copy', () => {
    // Given
    const sameReport = {
      apiReportId: COPY_V1_REPORT.REPORT_NUMBER,
      reportId: null,
      reportRunId: null,
    };
    const windowTarget = { ...v1CopySource().target, budgetWindowYears: TEN_YEAR_WINDOW };
    const singleYearTarget = v1CopySource().target;

    // When
    const windowCopy = findReportCopy(
      [readerReportRecord({ ...sameReport, budgetWindowYears: TEN_YEAR_WINDOW })],
      windowTarget
    );
    const singleYearCopy = findReportCopy(
      [readerReportRecord({ ...sameReport, budgetWindowYears: 1 })],
      singleYearTarget
    );

    // Then
    expect(windowCopy?.id).toBe(COPY_ASSOCIATION_IDS.EARLIER_COPY);
    expect(singleYearCopy?.id).toBe(COPY_ASSOCIATION_IDS.EARLIER_COPY);
  });
});

describe('reportCopyPolicies', () => {
  const PAGE_TITLE = 'Impact report';
  const policyIds = {
    reformPolicyId: COPY_V2_REPORT.REFORM_POLICY_ID,
    baselinePolicyId: COPY_V2_REPORT.BASELINE_POLICY_ID,
    currentLawId: V2_CURRENT_LAW_POLICY_ID,
    reformPolicy: { id: COPY_V2_REPORT.REFORM_POLICY_ID, parameters: REFORM_PARAMETERS },
    baselinePolicy: {
      id: COPY_V2_REPORT.BASELINE_POLICY_ID,
      label: 'Baseline policy',
      parameters: BASELINE_PARAMETERS,
    },
    title: PAGE_TITLE,
  };

  test("given a baseline other than current law then its user-policy association is named as its owner named it, and the reform's with the report's title", () => {
    // Given
    const shared = { record: sharedRecord(), baselineReform: { name: OWNER_BASELINE_NAME } };

    // When
    const policies = reportCopyPolicies(shared, policyIds);

    // Then
    expect(policies.reform).toEqual({
      policyId: COPY_V2_REPORT.REFORM_POLICY_ID,
      parameters: REFORM_PARAMETERS,
      label: SHARED_REPORT_TITLE,
    });
    expect(policies.baseline).toEqual({
      policyId: COPY_V2_REPORT.BASELINE_POLICY_ID,
      parameters: BASELINE_PARAMETERS,
      label: OWNER_BASELINE_NAME,
    });
  });

  test('given a reform that runs current law and a current-law baseline then the copy names neither', () => {
    // Given
    const shared = { record: sharedRecord(), baselineReform: null };

    // When
    const policies = reportCopyPolicies(shared, {
      ...policyIds,
      reformPolicyId: V2_CURRENT_LAW_POLICY_ID,
      baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
      reformPolicy: undefined,
      baselinePolicy: undefined,
    });

    // Then
    expect(policies).toEqual({ reform: null, baseline: null });
  });

  test("given a shared report with no title and a reform policy that didn't load then the reform's user-policy association takes the page's title and no parameters", () => {
    // Given
    const shared = { record: sharedRecord({ title: '' }), baselineReform: null };

    // When
    const policies = reportCopyPolicies(shared, { ...policyIds, reformPolicy: undefined });

    // Then
    expect(policies.reform).toEqual({
      policyId: COPY_V2_REPORT.REFORM_POLICY_ID,
      parameters: null,
      label: PAGE_TITLE,
    });
  });
});

describe('listedReformId', () => {
  const policy = {
    policyId: COPY_V2_REPORT.REFORM_POLICY_ID,
    parameters: REFORM_PARAMETERS,
    label: SHARED_REPORT_TITLE,
  };
  const { ARCHIVED_READER_REFORM, READER_REFORM } = COPY_ASSOCIATION_IDS;
  const archivedReform = () => readerReform({ id: ARCHIVED_READER_REFORM, archived: true });

  test('given a saved reform that isn’t archived then it stays the one, and no other is read', async () => {
    // Given
    const reforms = fakeReformStore([readerReform()]);

    // When
    const reformId = await listedReformId('us', READER_REFORM, policy, reforms.store);

    // Then
    expect(reformId).toBe(READER_REFORM);
    expect(reforms.findMine).not.toHaveBeenCalled();
    expect(reforms.create).not.toHaveBeenCalled();
  });

  test('given an archived one, and another saved reform with the same policy, then it is the other', async () => {
    // Given
    const reforms = fakeReformStore([archivedReform(), readerReform()]);
    vi.mocked(reforms.store.isArchived).mockResolvedValue(true);

    // When
    const reformId = await listedReformId('us', ARCHIVED_READER_REFORM, policy, reforms.store);

    // Then
    expect(reforms.store.isArchived).toHaveBeenCalledWith(ARCHIVED_READER_REFORM);
    expect(reformId).toBe(READER_REFORM);
    expect(reforms.create).not.toHaveBeenCalled();
  });

  test('given an archived one whose policy is indexed, and another that sets the same value in each year, then it is the other', async () => {
    // Given
    const reforms = fakeReformStore([
      archivedReform(),
      readerReform({ v2PolicyId: 'another-policy', parameters: INDEXED_PARAMETERS }),
    ]);
    vi.mocked(reforms.store.isArchived).mockResolvedValue(true);

    // When
    const reformId = await listedReformId(
      'us',
      ARCHIVED_READER_REFORM,
      {
        ...policy,
        parameters: [{ name: STANDARD_DEDUCTION_PATH, values: INDEXED_CHANGE_BY_YEAR }],
      },
      reforms.store,
      INDEXED_POLICY_METADATA
    );

    // Then
    expect(reformId).toBe(READER_REFORM);
    expect(reforms.create).not.toHaveBeenCalled();
  });

  test('given an archived one and no other then a new saved reform names the policy, under the given name', async () => {
    // Given
    const reforms = fakeReformStore([archivedReform()]);
    vi.mocked(reforms.store.isArchived).mockResolvedValue(true);

    // When
    const reformId = await listedReformId('us', ARCHIVED_READER_REFORM, policy, reforms.store);

    // Then
    expect(reformId).toBe(READER_REFORM);
    expect(reforms.create).toHaveBeenCalledWith(
      expect.objectContaining({
        label: SHARED_REPORT_TITLE,
        v2PolicyId: COPY_V2_REPORT.REFORM_POLICY_ID,
        provenance: { source: 'manual', ref: 'household-report' },
      })
    );
  });

  test('given the report names no saved reform, as once it was deleted, then a new one names the policy', async () => {
    // Given
    const reforms = fakeReformStore();

    // When
    const reformId = await listedReformId('us', null, policy, reforms.store);

    // Then
    expect(reformId).toBe(READER_REFORM);
    expect(reforms.create).toHaveBeenCalledTimes(1);
  });
});
