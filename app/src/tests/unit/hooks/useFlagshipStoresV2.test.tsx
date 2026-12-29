import React from 'react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiV2ReformStore } from '@/api/reformStore';
import { CountryProvider } from '@/contexts/CountryContext';
import {
  cacheSharedReport,
  savedReportQueryKeys,
  setSharedReportRun,
  useReformStore,
  useReportRecordQuery,
  type SharedReport,
} from '@/hooks/useFlagshipStores';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { v2PolicyKey } from '@/libs/queryKeys';
import { fetchMetadataThunk } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  TEST_TAX_BENEFIT_MODEL_ID as V2_MODEL_ID,
  TEST_POLICYENGINE_VERSION as V2_POLICYENGINE_VERSION,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf, requestUrlOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  okResponse,
  pageResponse,
  policyItem,
  reportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';
import { mockReportValidationSnapshot } from '@/tests/fixtures/libs/flagship/reportValidationMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** A parameter the catalog fixture has, with its catalog ID. */
const CTC_AMOUNT = 'gov.irs.deductions.standard.amount.SINGLE';
const V2_PARAMETER_IDS = { CTC_AMOUNT: catalogParametersResult([CTC_AMOUNT]).parameters[0].id };
const V2_POLICY_ID = 'a1b2c3d4-0000-4000-8000-000000000001';

const V2_REFORM_ROW = policyItem({
  id: ASSOCIATION_IDS.REFORM,
  policy_id: V2_POLICY_ID,
  legacy_policy_id: null,
  name: 'CTC to $3,600',
  baseline: 'current-law',
  provenance: { source: 'manual', ref: null, confidence: null },
});

/** The reform's v2 policy, as `/v2/policies` returns it. */
const V2_POLICY_ITEM = {
  id: V2_POLICY_ID,
  country_id: 'us',
  tax_benefit_model_id: V2_MODEL_ID,
  created_at: '2026-10-20T10:00:00Z',
  updated_at: '2026-10-20T10:00:00Z',
  parameter_values: [
    {
      id: 'b0000000-0000-4000-8000-000000000001',
      parameter_id: V2_PARAMETER_IDS.CTC_AMOUNT,
      parameter_name: CTC_AMOUNT,
      value: 3600,
      start_date: '2026-01-01T00:00:00Z',
      end_date: '2100-12-31T00:00:00Z',
    },
  ],
};

const fetchMock = vi.fn();

function requestUrl(input: unknown): URL {
  return requestUrlOf(input instanceof Request ? input : String(input));
}

function publicApiPath(input: unknown): string {
  return publicApiPathOf(input instanceof Request ? input : String(input));
}

function requestMethod(input: unknown, init?: RequestInit): string {
  return input instanceof Request ? input.method : (init?.method ?? 'GET');
}

/** Answers the account's reform list and saves, and the reform's v2 policy. */
function respond(input: unknown, init?: RequestInit): Response {
  const pathname = publicApiPath(input);
  const method = requestMethod(input, init);
  if (method === 'POST' && pathname === '/v2/policies') {
    return okResponse({ item: V2_POLICY_ITEM }, 201);
  }
  if (method === 'POST' && pathname === '/v2/user-policies') {
    return itemResponse(V2_REFORM_ROW, 201);
  }
  if (pathname === `/v2/policies/${V2_POLICY_ID}`) {
    return okResponse({ item: V2_POLICY_ITEM });
  }
  if (pathname === '/v2/model-catalog/parameters') {
    return okResponse(catalogParametersResult(requestUrl(input).searchParams.getAll('name')));
  }
  return pageResponse([V2_REFORM_ROW]);
}

/** The `POST /v2/policies` request a save sent. */
function policyCreationRequest(): Request | undefined {
  return fetchMock.mock.calls
    .map(([input]) => input)
    .find(
      (input): input is Request =>
        input instanceof Request &&
        input.method === 'POST' &&
        publicApiPath(input) === '/v2/policies'
    );
}

function v2PolicyRequests(): number {
  return fetchMock.mock.calls.filter(
    ([input]) => publicApiPath(input) === `/v2/policies/${V2_POLICY_ID}`
  ).length;
}

/** Metadata loaded from the v2 routes, with its catalog identities. */
function seedV2Metadata() {
  const meta = {
    arg: { countryId: 'us', routes: 'v2' },
    requestId: 'v2-store-test',
    requestStatus: 'pending',
  };
  store.dispatch({ type: fetchMetadataThunk.pending.type, meta });
  store.dispatch({
    type: fetchMetadataThunk.fulfilled.type,
    meta: { ...meta, requestStatus: 'fulfilled' },
    payload: {
      country: 'us',
      data: {
        status: 'ok',
        message: null,
        result: {
          parameters: {},
          variables: {},
          entities: {},
          variableModules: {},
          economy_options: { region: [], time_period: [], datasets: [] },
          current_law_id: 2,
          basicInputs: [],
          modelled_policies: { core: {}, filtered: {} },
          version: V2_POLICYENGINE_VERSION,
          v2Catalog: {
            policyengineVersion: V2_POLICYENGINE_VERSION,
            taxBenefitModelId: V2_MODEL_ID,
          },
        },
      },
    },
  });
}

function wrapperFor(
  auth: AuthContextValue,
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
) {
  return ({ children }: { children: React.ReactNode }) => (
    <ReduxProvider store={store}>
      <QueryClientProvider client={queryClient}>
        <CountryProvider value="us">
          <AuthTestProvider value={auth}>{children}</AuthTestProvider>
        </CountryProvider>
      </QueryClientProvider>
    </ReduxProvider>
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (input: unknown, init?: RequestInit) => respond(input, init));
  vi.stubGlobal('fetch', fetchMock);
  seedV2Metadata();
});

afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

describe('useReformStore with v3 on the v2 routes', () => {
  test.each([
    ['signed in', signedInAuthValue()],
    ['signed out', makeAuthValue()],
  ] as const)('given %s in the US then reforms use v2 policies', (_, auth) => {
    // When
    const reforms = renderHook(() => useReformStore(), { wrapper: wrapperFor(auth) }).result
      .current;

    // Then
    expect(reforms).toBeInstanceOf(ApiV2ReformStore);
  });

  test('given v2 metadata then a saved reform loads its catalog IDs and makes its policy', async () => {
    // Given
    const reforms = renderHook(() => useReformStore(), {
      wrapper: wrapperFor(signedInAuthValue()),
    }).result.current;

    // When
    const saved = await reforms.create({
      countryId: 'us',
      label: 'CTC to $3,600',
      parameters: [
        {
          name: CTC_AMOUNT,
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
        },
      ],
      baseline: 'current-law',
      provenance: { source: 'manual' },
    });

    // Then
    const policyCreation = policyCreationRequest();
    expect(policyCreation).toBeDefined();
    expect(requestUrl(policyCreation).searchParams.get('policyengine_version')).toBe(
      V2_POLICYENGINE_VERSION
    );
    expect(await policyCreation!.json()).toMatchObject({
      tax_benefit_model_id: V2_MODEL_ID,
      parameter_values: [{ parameter_id: V2_PARAMETER_IDS.CTC_AMOUNT, value: 3600 }],
    });
    expect(saved.v2PolicyId).toBe(V2_POLICY_ID);
  });

  test("given the browser counts itself offline then a saved reform's policy is still asked for, not waited for", async () => {
    // Given
    const reforms = renderHook(() => useReformStore(), {
      wrapper: wrapperFor(signedInAuthValue()),
    }).result.current;
    onlineManager.setOnline(false);

    // When
    const listing = reforms.findMine('us');

    // Then
    await waitFor(() => expect(v2PolicyRequests()).toBe(1));
    expect((await listing)[0].parameters).toHaveLength(1);
  });

  test('given a saved reform then its API v2 policy is where the report page reads it', async () => {
    // Given
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const reforms = renderHook(() => useReformStore(), {
      wrapper: wrapperFor(signedInAuthValue(), queryClient),
    }).result.current;

    // When
    const saved = await reforms.create({
      countryId: 'us',
      label: 'CTC to $3,600',
      parameters: [
        {
          name: CTC_AMOUNT,
          values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
        },
      ],
      baseline: 'current-law',
      provenance: { source: 'manual' },
    });

    // Then: a run reusing it opens a page that need not read it back
    expect(queryClient.getQueryData(v2PolicyKey('us', saved.v2PolicyId!))).toMatchObject({
      id: V2_POLICY_ID,
    });
  });

  test('given the reform list is loaded again then each v2 policy is fetched only once', async () => {
    // Given
    const reforms = renderHook(() => useReformStore(), {
      wrapper: wrapperFor(signedInAuthValue()),
    }).result.current;

    // When
    const first = await reforms.findMine('us');
    const second = await reforms.findMine('us');

    // Then
    expect(v2PolicyRequests()).toBe(1);
    expect(first[0].parameters).toEqual([
      {
        name: CTC_AMOUNT,
        values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 3600 }],
      },
    ]);
    expect(second[0].parameters).toEqual(first[0].parameters);
  });
});

describe('useReportRecordQuery with an account on the v2 routes', () => {
  test("given a v2 report's ID as the link then no row is looked up by the report it names", async () => {
    // Given: no row has that ID, and one of the account's rows names that report
    fetchMock.mockImplementation(async (input: unknown) =>
      publicApiPath(input) === `/v2/user-reports/${V2_ECONOMY_REPORT_ID}`
        ? errorResponse(404, 'Not found')
        : pageResponse([reportItem({ report_id: V2_ECONOMY_REPORT_ID, legacy_report_id: null })])
    );

    // When
    const { result } = renderHook(() => useReportRecordQuery(V2_ECONOMY_REPORT_ID), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then: with an account a link is a row's ID, never a report's
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
    expect(
      fetchMock.mock.calls.filter(([input]) => publicApiPath(input) === '/v2/user-reports')
    ).toHaveLength(0);
  });
});

describe('setSharedReportRun', () => {
  test("given a saved report's new current run then the cached shared read names it, without the earlier run's pin", () => {
    // Given: the shared read cached with the earlier run and its pin
    const queryClient = new QueryClient();
    cacheSharedReport(queryClient, 'us', {
      id: ASSOCIATION_IDS.REPORT,
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      reportRunId: V2_REPORT_RUN_ID,
      title: 'Larger Child Tax Credit',
      sourceNote: null,
      year: '2026',
      createdAt: '2026-11-01T00:00:00Z',
      validation: mockReportValidationSnapshot,
    });

    // When
    setSharedReportRun(queryClient, 'us', ASSOCIATION_IDS.REPORT, V2_OTHER_REPORT_RUN_ID);

    // Then
    const shared = queryClient.getQueryData<SharedReport>([
      ...savedReportQueryKeys.shared,
      'us',
      ASSOCIATION_IDS.REPORT,
    ]);
    expect(shared?.record).toMatchObject({
      reportRunId: V2_OTHER_REPORT_RUN_ID,
      validation: null,
    });
  });
});
