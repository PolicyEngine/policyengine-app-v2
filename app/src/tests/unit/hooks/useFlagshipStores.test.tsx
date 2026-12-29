import React from 'react';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiFlagshipReportStore, LocalStorageFlagshipReportStore } from '@/api/flagshipReportStore';
import { ApiReformStore, LocalStorageReformStore } from '@/api/reformStore';
import { UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import { CountryProvider } from '@/contexts/CountryContext';
import {
  useFlagshipReportStore,
  useReformStore,
  useReportRecordQuery,
  useSharedReport,
  useV3SavedWork,
} from '@/hooks/useFlagshipStores';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import type { CountryId } from '@/libs/countries';
import { store } from '@/store';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  LEGACY_IDS,
  okResponse,
  pageResponse,
  policyItem,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
  TEST_AUTH0_SUBJECT,
} from '@/tests/fixtures/libs/auth/authMocks';
import { REMOVED_COUNTRY_AS_COUNTRY_ID } from '@/tests/fixtures/libs/countriesMocks';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

/** A household the owner saved on the shared report's Household tab, and its household report. */
const SHARED_HOUSEHOLD = {
  LINK: '33333333-3333-4333-8333-333333333333',
  REPORT: '55555555-5555-4555-8555-555555555555',
  RUN: 'abababab-abab-4bab-8bab-abababababab',
  HOUSEHOLD: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
} as const;

const REFORM_POLICY_ID = 95762;
const REFORM_ROW = policyItem({
  id: ASSOCIATION_IDS.REFORM,
  legacy_policy_id: REFORM_POLICY_ID,
  name: 'CTC to $3,600',
  baseline: 'current-law',
  provenance: { source: 'chat', ref: null, confidence: null },
});

const fetchMock = vi.fn();

/** Answers the account's reform list and the reform's v1 policy. */
function respond(url: string): Response {
  if (publicApiPathOf(url) === `/us/policy/${REFORM_POLICY_ID}`) {
    return okResponse({
      policy_json: { 'gov.irs.credits.ctc.amount.base[0]': { '2026-01-01.2100-12-31': 3600 } },
    });
  }
  return pageResponse([REFORM_ROW]);
}

function v1PolicyRequests(): number {
  return fetchMock.mock.calls.filter(([url]) => String(url).includes('/us/policy/')).length;
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) => respond(url));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  onlineManager.setOnline(true);
});

function wrapperFor(auth: AuthContextValue, countryId: CountryId = 'us') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <ReduxProvider store={store}>
      <QueryClientProvider client={queryClient}>
        <CountryProvider value={countryId}>
          <AuthTestProvider value={auth}>{children}</AuthTestProvider>
        </CountryProvider>
      </QueryClientProvider>
    </ReduxProvider>
  );
}

describe('v3 store choice', () => {
  test('given a signed-in session then reforms and reports go to the account, scoped by subject', () => {
    // Given
    const wrapper = wrapperFor(signedInAuthValue());

    // When
    const reforms = renderHook(() => useReformStore(), { wrapper }).result.current;
    const reports = renderHook(() => useFlagshipReportStore(), { wrapper }).result.current;
    const savedWork = renderHook(() => useV3SavedWork(), { wrapper }).result.current;

    // Then
    expect(reforms).toBeInstanceOf(ApiReformStore);
    expect(reports.store).toBeInstanceOf(ApiFlagshipReportStore);
    expect(reports.isAccount).toBe(true);
    expect(savedWork.scope).toBe(`account:${TEST_AUTH0_SUBJECT}`);
  });

  test("given signed out then saved work goes to the API as this browser's user", async () => {
    // Given
    localStorage.clear();
    const browserUserId = getBrowserUserId();
    const wrapper = wrapperFor(makeAuthValue());

    // When
    const reforms = renderHook(() => useReformStore(), { wrapper }).result.current;
    const reports = renderHook(() => useFlagshipReportStore(), { wrapper }).result.current;
    await reforms.findMine('us');

    // Then
    expect(reforms).toBeInstanceOf(ApiReformStore);
    expect(reports.store).toBeInstanceOf(ApiFlagshipReportStore);
    expect(reports.isAccount).toBe(true);
    expect(reports.scope).toBe(`browser-user:${browserUserId}`);
    const headers = fetchMock.mock.calls[0][1].headers as Record<string, string>;
    expect(headers[UNAUTHENTICATED_USER_HEADER]).toBe(browserUserId);
    expect(headers.Authorization).toBeUndefined();
  });

  test.each([
    ['sign-in off', makeAuthValue({ status: 'disabled' }), 'uk'],
    ['signed out outside the US and UK', makeAuthValue(), REMOVED_COUNTRY_AS_COUNTRY_ID],
    ['signed in outside the US and UK', signedInAuthValue(), REMOVED_COUNTRY_AS_COUNTRY_ID],
  ] as const)('given %s then reforms and reports stay in this browser', (_, auth, countryId) => {
    // Given
    const wrapper = wrapperFor(auth, countryId);

    // When
    const reforms = renderHook(() => useReformStore(), { wrapper }).result.current;
    const reports = renderHook(() => useFlagshipReportStore(), { wrapper }).result.current;

    // Then
    expect(reforms).toBeInstanceOf(LocalStorageReformStore);
    expect(reports.store).toBeInstanceOf(LocalStorageFlagshipReportStore);
    expect(reports.scope).toBe('browser');
  });

  test.each([
    ['sign-in off', makeAuthValue({ status: 'disabled' }), 'us'],
    ['signed out outside the US and UK', makeAuthValue(), REMOVED_COUNTRY_AS_COUNTRY_ID],
  ] as const)('given %s then no browser user ID is made', (_, auth, countryId) => {
    // Given
    localStorage.clear();
    const wrapper = wrapperFor(auth, countryId);

    // When
    renderHook(() => useFlagshipReportStore(), { wrapper });
    renderHook(() => useReformStore(), { wrapper });

    // Then: nothing is saved to the API, so nothing identifies this browser
    expect(localStorage.getItem('pe-browser-user-id')).toBeNull();
  });
});

describe('useReformStore', () => {
  test('given the reform list is loaded again then each v1 policy is fetched only once', async () => {
    // Given
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <ReduxProvider store={store}>
        <QueryClientProvider client={queryClient}>
          <CountryProvider value="us">
            <AuthTestProvider value={signedInAuthValue()}>{children}</AuthTestProvider>
          </CountryProvider>
        </QueryClientProvider>
      </ReduxProvider>
    );
    const reformStore = renderHook(() => useReformStore(), { wrapper }).result.current;

    // When
    const first = await reformStore.findMine('us');
    const second = await reformStore.findMine('us');

    // Then
    expect(first[0].parameters).toHaveLength(1);
    expect(second[0].parameters).toEqual(first[0].parameters);
    expect(v1PolicyRequests()).toBe(1);
  });

  test("given the browser counts itself offline then a saved reform's v1 policy is still asked for, not waited for", async () => {
    // Given
    const reformStore = renderHook(() => useReformStore(), {
      wrapper: wrapperFor(signedInAuthValue()),
    }).result.current;
    onlineManager.setOnline(false);

    // When
    const listing = reformStore.findMine('us');

    // Then
    await waitFor(() => expect(v1PolicyRequests()).toBe(1));
    expect((await listing)[0].parameters).toHaveLength(1);
  });
});

describe('useReportRecordQuery', () => {
  test('given a run kept in this browser then its record names the reform it was run from', async () => {
    // Given
    localStorage.clear();
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: '615',
      title: 'CTC expansion',
      sourceNote: null,
      year: '2026',
      reformId: 'rf-ran',
    });

    // When: sign-in off, so records are this browser's
    const { result } = renderHook(() => useReportRecordQuery('615').data, {
      wrapper: wrapperFor(makeAuthValue({ status: 'disabled' })),
    });

    // Then
    await waitFor(() => expect(result.current?.reformId).toBe('rf-ran'));
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('useReportRecordQuery by link', () => {
  test("given a signed-in session and its saved report's link then it reads the account's row", async () => {
    // Given
    fetchMock.mockImplementation(async (url: string) =>
      publicApiPathOf(url) === `/v2/user-reports/${ASSOCIATION_IDS.REPORT}`
        ? itemResponse(reportItem({ user_policy_id: ASSOCIATION_IDS.REFORM }))
        : errorResponse(404, 'not found')
    );

    // When
    const { result } = renderHook(() => useReportRecordQuery(ASSOCIATION_IDS.REPORT), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    await waitFor(() => expect(result.current.data?.reformId).toBe(ASSOCIATION_IDS.REFORM));
  });

  test("given someone else's saved report then this session has no record of it", async () => {
    // Given: the owner routes answer 404 for another user's row
    fetchMock.mockResolvedValue(errorResponse(404, 'not found'));

    // When
    const { result } = renderHook(() => useReportRecordQuery(ASSOCIATION_IDS.REPORT), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });
});

describe('useSharedReport', () => {
  test("given a saved report's link then anyone reads it with no credential", async () => {
    // Given
    fetchMock.mockImplementation(async () =>
      itemResponse(sharedReportItem({ baseline_reform: { name: 'Plan B' } }))
    );

    // When: even a signed-in session reads it without its token
    const { result } = renderHook(() => useSharedReport(ASSOCIATION_IDS.REPORT), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(result.current.data?.record).toMatchObject({
      id: ASSOCIATION_IDS.REPORT,
      apiReportId: String(LEGACY_IDS.REPORT),
      title: 'CTC to $3,600',
      reformId: null,
      baselineReformId: null,
    });
    expect(result.current.data?.baselineReform).toEqual({ name: 'Plan B' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(publicApiPathOf(url)).toBe(`/v2/shared-reports/${ASSOCIATION_IDS.REPORT}`);
    expect(init.headers).toEqual({ Accept: 'application/json' });
  });

  test("given a saved report with households on its Household tab then the shared read lists them, in the tab's terms", async () => {
    // Given
    fetchMock.mockImplementation(async () =>
      itemResponse(
        sharedReportItem({
          households: [
            {
              id: SHARED_HOUSEHOLD.LINK,
              name: 'Our family',
              year: 2026,
              report_id: SHARED_HOUSEHOLD.REPORT,
              current_run_id: SHARED_HOUSEHOLD.RUN,
              household_id: SHARED_HOUSEHOLD.HOUSEHOLD,
            },
          ],
        })
      )
    );

    // When
    const { result } = renderHook(() => useSharedReport(ASSOCIATION_IDS.REPORT), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    await waitFor(() => expect(result.current.data).toBeTruthy());
    expect(result.current.data?.households).toEqual([
      {
        id: SHARED_HOUSEHOLD.LINK,
        name: 'Our family',
        year: 2026,
        householdId: SHARED_HOUSEHOLD.HOUSEHOLD,
        reportId: SHARED_HOUSEHOLD.REPORT,
        runId: SHARED_HOUSEHOLD.RUN,
      },
    ]);
  });

  test("given a v1 report's number then nothing is asked: only saved reports are shared", async () => {
    // When
    const { result } = renderHook(() => useSharedReport(String(LEGACY_IDS.REPORT)), {
      wrapper: wrapperFor(makeAuthValue({ status: 'disabled' })),
    });

    // Then
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result.current.fetchStatus).toBe('idle');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
