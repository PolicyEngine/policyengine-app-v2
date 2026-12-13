import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { rerunSettings } from '@/libs/flagship/reportRerun';
import { forgetAccountReportMeta } from '@/libs/flagship/runReport';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_SAVED_BASELINE_POLICY_ID,
  v2EconomyReport,
  v2ItemsEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID } from '@/tests/fixtures/api/savedDynamicMocks';
import type { Reform } from '@/types/ingredients/Reform';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const SAVED_BASELINE_REFORM_ID = '55555555-5555-4555-8555-555555555555';

const v2Record = (overrides: Partial<FlagshipReportRecord> = {}): FlagshipReportRecord => ({
  id: '44444444-4444-4444-8444-444444444444',
  countryId: 'us',
  apiReportId: null,
  reportId: V2_ECONOMY_REPORT_ID,
  title: 'Bigger CTC',
  sourceNote: null,
  createdAt: '2026-10-01T00:00:00Z',
  reformId: 'rf-bigger-ctc',
  ...overrides,
});

const stubSummary = (summary: object) =>
  stubPublicApiFetch({ '/v2/reports': () => jsonResponse(v2ItemsEnvelope([summary])) });

describe('rerunSettings for a v2 report', () => {
  beforeEach(() => {
    localStorage.clear();
    forgetAccountReportMeta();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a v2 report in a state then it runs again in that year and region, from its summary', async () => {
    // Given
    const fetchStub = stubSummary({ ...v2EconomyReport({ year: 2028 }), result: undefined });

    // When
    const settings = await rerunSettings('us', v2Record({ budgetWindowYears: 10 }));

    // Then
    expect(settings).toEqual({
      year: 2028,
      region: 'state/ca',
      windowYears: 10,
      baseline: undefined,
    });
    expect(requestsTo(fetchStub, '/us/report/null')).toHaveLength(0);
  });

  test('given a v2 report the whole country then it runs again nationwide', async () => {
    // Given
    stubSummary({
      ...v2EconomyReport({ region_code: 'us' }),
      result: undefined,
    });

    // When
    const settings = await rerunSettings('us', v2Record());

    // Then
    expect(settings.region).toBeUndefined();
  });

  test('given a v2 report whose sides ran with a dynamic then it runs again with that dynamic', async () => {
    // Given
    stubSummary({
      ...v2EconomyReport({
        baseline_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }),
        reform_simulation: v2Simulation({
          id: 'b2000000-0000-4000-8000-000000000002',
          policy_id: 'a1000000-0000-4000-8000-000000000001',
          dynamic_id: V2_DYNAMIC_ID,
        }),
      }),
      result: undefined,
    });

    // When
    const settings = await rerunSettings('us', v2Record());

    // Then
    expect(settings.dynamicId).toBe(V2_DYNAMIC_ID);
  });

  test('given a v2 report that ran with no dynamic then it runs again with none', async () => {
    // Given
    stubSummary({ ...v2EconomyReport(), result: undefined });

    // When
    const settings = await rerunSettings('us', v2Record());

    // Then
    expect(settings).not.toHaveProperty('dynamicId');
  });

  test("given a v2 report compared with a saved reform then it runs against that reform's v2 policy", async () => {
    // Given
    stubSummary({
      ...v2EconomyReport({
        baseline_simulation: v2Simulation({ policy_id: V2_SAVED_BASELINE_POLICY_ID }),
      }),
      result: undefined,
    });
    const savedReform = { id: SAVED_BASELINE_REFORM_ID, label: 'My baseline' } as Reform;

    // When
    const settings = await rerunSettings(
      'us',
      v2Record({ baselineReformId: SAVED_BASELINE_REFORM_ID }),
      { savedReform: () => savedReform }
    );

    // Then
    expect(settings.baseline).toEqual({
      reformId: SAVED_BASELINE_REFORM_ID,
      label: 'My baseline',
      v2PolicyId: V2_SAVED_BASELINE_POLICY_ID,
    });
  });

  test('given a v2 report compared with a policy its record no longer names then it keeps that comparison', async () => {
    // Given
    stubSummary({
      ...v2EconomyReport({
        baseline_simulation: v2Simulation({ policy_id: V2_SAVED_BASELINE_POLICY_ID }),
      }),
      result: undefined,
    });

    // When
    const settings = await rerunSettings('us', v2Record());

    // Then
    expect(settings.baseline).toEqual({
      reformId: null,
      label: 'a saved reform',
      v2PolicyId: V2_SAVED_BASELINE_POLICY_ID,
    });
  });
});
