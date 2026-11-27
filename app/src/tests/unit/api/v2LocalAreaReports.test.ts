import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  findV2ReportsByDatasetIndependentKey,
  isNoLocalAreaDatasetRefusal,
  listV2ReportRuns,
  localAreaBreakdownOfReport,
  localAreaReportsOf,
  submitV2LocalAreaReport,
} from '@/api/v2LocalAreaReports';
import { V2ApiError } from '@/api/v2UserClient';
import { EXPECTED_BREAKDOWN } from '@/tests/fixtures/api/localAreaBreakdownMocks';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  ALL_WITHHELD_LOCAL_AREA_RESULT,
  NEWER_UK_LOCAL_AREA_REPORT_ID,
  NO_LOCAL_AREA_DATASET_MESSAGE,
  OTHER_REFUSAL_MESSAGE,
  UK_BUDGET_WINDOW_REPORT_ID,
  UK_CURRENT_VERSIONS,
  UK_DATASET_INDEPENDENT_KEY,
  UK_LOCAL_AREA_DATASET,
  UK_LOCAL_AREA_REPORT_ID,
  UK_LOCAL_AREA_RUN_ID,
  UK_REPORT_DYNAMIC_ID,
  UK_REPORT_YEAR,
  ukLocalAreaReport,
  ukNationalReport,
  WALES_REPORT_REGION,
  WITHHELD_CONSTITUENCY_CODES,
  WITHHELD_LOCAL_AUTHORITY_CODES,
} from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import {
  V2_REFORM_POLICY_ID,
  v2BudgetWindowReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2ItemsEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';

const REPORTS_PATH = '/v2/reports';
const runsPath = (reportId: string) => `/v2/reports/${reportId}/runs`;

const firstBody = async (
  fetchStub: ReturnType<typeof stubPublicApiFetch>,
  path: string
): Promise<unknown> => {
  const call = fetchStub.mock.calls.find(([input]) =>
    (input instanceof Request ? input.url : String(input)).includes(path)
  );
  const request = call?.[0];
  return request instanceof Request ? request.clone().json() : null;
};

const runListEnvelope = (reportId: string, items: unknown[]) => ({
  status: 'ok',
  message: null,
  result: { report_id: reportId, kind: 'economy', items, current_versions: UK_CURRENT_VERSIONS },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('findV2ReportsByDatasetIndependentKey', () => {
  test('given a key then it lists the country’s reports with that key', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () =>
        jsonResponse(v2ItemsEnvelope([ukLocalAreaReport(), ukNationalReport()])),
    });

    // When
    const reports = await findV2ReportsByDatasetIndependentKey('uk', UK_DATASET_INDEPENDENT_KEY);

    // Then
    const [request] = requestsTo(fetchStub, REPORTS_PATH);
    expect(request.searchParams.get('country_id')).toBe('uk');
    expect(request.searchParams.get('dataset_independent_key')).toBe(UK_DATASET_INDEPENDENT_KEY);
    expect(request.searchParams.has('report_id')).toBe(false);
    expect(reports.map((report) => report.id)).toEqual([
      UK_LOCAL_AREA_REPORT_ID,
      ukNationalReport().id,
    ]);
  });
});

describe('localAreaReportsOf', () => {
  test('given the search’s answer then only its local-area economy reports are kept, in order', () => {
    // Given
    const newerLocalArea = ukLocalAreaReport({ id: NEWER_UK_LOCAL_AREA_REPORT_ID });
    const found = [
      newerLocalArea,
      ukNationalReport(),
      { ...v2BudgetWindowReport(), id: UK_BUDGET_WINDOW_REPORT_ID },
      ukLocalAreaReport(),
    ];

    // When
    const localAreaReports = localAreaReportsOf(found);

    // Then
    expect(localAreaReports.map((report) => report.id)).toEqual([
      NEWER_UK_LOCAL_AREA_REPORT_ID,
      UK_LOCAL_AREA_REPORT_ID,
    ]);
  });
});

describe('listV2ReportRuns', () => {
  test('given a report then it answers every run, newest first', async () => {
    // Given
    const runs = [
      v2EconomyRun({ id: UK_LOCAL_AREA_RUN_ID, status: 'failed' }),
      v2EconomyRun({ status: 'succeeded' }),
    ];
    const fetchStub = stubPublicApiFetch({
      [runsPath(UK_LOCAL_AREA_REPORT_ID)]: () =>
        jsonResponse(runListEnvelope(UK_LOCAL_AREA_REPORT_ID, runs)),
    });

    // When
    const listed = await listV2ReportRuns('uk', UK_LOCAL_AREA_REPORT_ID);

    // Then
    expect(listed).toEqual(runs);
    expect(
      requestsTo(fetchStub, runsPath(UK_LOCAL_AREA_REPORT_ID))[0].searchParams.get('country_id')
    ).toBe('uk');
  });
});

describe('submitV2LocalAreaReport', () => {
  test('given a national report then it posts the same comparison with the local-area data source', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(ukLocalAreaReport()), 201),
    });

    // When
    const report = await submitV2LocalAreaReport(ukNationalReport());

    // Then
    expect(report.id).toBe(UK_LOCAL_AREA_REPORT_ID);
    expect(requestsTo(fetchStub, REPORTS_PATH)[0].searchParams.get('country_id')).toBe('uk');
    expect(await firstBody(fetchStub, REPORTS_PATH)).toEqual({
      kind: 'economy',
      country_id: 'uk',
      year: UK_REPORT_YEAR,
      region_code: 'uk',
      baseline: {},
      reform: { policy_id: V2_REFORM_POLICY_ID },
      include_cliffs: false,
      data_source: 'local_area_dataset',
    });
  });

  test('given a nation’s report whose sides name dynamics then the local-area report names them too', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ItemEnvelope(ukLocalAreaReport()), 201),
    });
    const national = ukNationalReport({
      region_code: WALES_REPORT_REGION,
      baseline_simulation: v2Simulation({ dynamic_id: UK_REPORT_DYNAMIC_ID }),
      reform_simulation: v2Simulation({
        policy_id: V2_REFORM_POLICY_ID,
        dynamic_id: UK_REPORT_DYNAMIC_ID,
      }),
    });

    // When
    await submitV2LocalAreaReport(national);

    // Then
    expect(await firstBody(fetchStub, REPORTS_PATH)).toMatchObject({
      region_code: WALES_REPORT_REGION,
      baseline: { dynamic_id: UK_REPORT_DYNAMIC_ID },
      reform: { policy_id: V2_REFORM_POLICY_ID, dynamic_id: UK_REPORT_DYNAMIC_ID },
    });
  });

  test('given the API refuses the data source then its status and message are the error', async () => {
    // Given
    stubPublicApiFetch({
      [REPORTS_PATH]: () => jsonResponse(v2ErrorBody(NO_LOCAL_AREA_DATASET_MESSAGE), 422),
    });

    // When
    const submission = submitV2LocalAreaReport(ukNationalReport());

    // Then
    await expect(submission).rejects.toMatchObject({
      status: 422,
      message: NO_LOCAL_AREA_DATASET_MESSAGE,
    });
  });
});

describe('isNoLocalAreaDatasetRefusal', () => {
  test('given API v1’s 422 for a release without a local-area dataset then it is that refusal', () => {
    expect(isNoLocalAreaDatasetRefusal(new V2ApiError(422, NO_LOCAL_AREA_DATASET_MESSAGE))).toBe(
      true
    );
  });

  test('given another 422 then it is not that refusal', () => {
    expect(isNoLocalAreaDatasetRefusal(new V2ApiError(422, OTHER_REFUSAL_MESSAGE))).toBe(false);
  });

  test('given the same words with another status then it is not that refusal', () => {
    expect(isNoLocalAreaDatasetRefusal(new V2ApiError(503, NO_LOCAL_AREA_DATASET_MESSAGE))).toBe(
      false
    );
  });
});

describe('localAreaBreakdownOfReport', () => {
  test('given a succeeded local-area report then its areas and withheld codes are the breakdown', () => {
    // When
    const breakdown = localAreaBreakdownOfReport(ukLocalAreaReport());

    // Then
    expect(breakdown).toMatchObject({
      kind: 'local_areas',
      dataset: UK_LOCAL_AREA_DATASET,
      policyengine_version: UK_CURRENT_VERSIONS.policyengine_version,
      constituency_impact: EXPECTED_BREAKDOWN.constituency_impact,
      local_authority_impact: EXPECTED_BREAKDOWN.local_authority_impact,
      constituency_withheld_codes: WITHHELD_CONSTITUENCY_CODES,
      local_authority_withheld_codes: WITHHELD_LOCAL_AUTHORITY_CODES,
    });
  });

  test('given a result whose areas were all withheld then each level is empty, with its codes', () => {
    // When
    const breakdown = localAreaBreakdownOfReport(
      ukLocalAreaReport({ result: ALL_WITHHELD_LOCAL_AREA_RESULT })
    );

    // Then
    expect(breakdown).toMatchObject({
      constituency_impact: { by_constituency: {} },
      local_authority_impact: { by_local_authority: {} },
      constituency_withheld_codes: WITHHELD_CONSTITUENCY_CODES,
    });
  });

  test('given a result without area lists then there is no breakdown', () => {
    // When
    const breakdown = localAreaBreakdownOfReport(ukNationalReport());

    // Then
    expect(breakdown).toBeNull();
  });

  test('given a report whose run has not succeeded then there is no breakdown', () => {
    // When
    const breakdown = localAreaBreakdownOfReport(
      ukLocalAreaReport({
        status: 'running',
        run: v2EconomyRun({ status: 'running' }),
        result: null,
      })
    );

    // Then
    expect(breakdown).toBeNull();
  });
});
