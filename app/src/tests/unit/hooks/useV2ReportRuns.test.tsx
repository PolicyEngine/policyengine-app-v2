import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { LocationProvider } from '@/contexts/LocationContext';
import { useIsAdminUser, useV2ReportRuns } from '@/hooks/useV2ReportRuns';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import { getBrowserUserId } from '@/libs/auth/browserUser';
import { useV2SessionCredentials } from '@/libs/auth/useV2UserClient';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  currentReportRunItem,
  reportRunItem,
  reportRunList,
  RERUN_REPORT_ID,
  resultEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';
import { mockMeItem, TEST_ACCESS_TOKEN } from '@/tests/fixtures/api/v2UserMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';

const RUNS_PATH = `/v2/reports/${RERUN_REPORT_ID}/runs`;

function wrapperFor(auth: AuthContextValue, countryId = 'us', pathname = '/us/report/1') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={auth}>
        <LocationProvider value={{ pathname, search: '' }}>
          <CountryProvider value={countryId as 'us'}>{children}</CountryProvider>
        </LocationProvider>
      </AuthTestProvider>
    </QueryClientProvider>
  );
}

/** Answers /v2/me with a user of the given type, and the report's runs. */
function stubMeAs(userType: string) {
  return stubPublicApiFetch({
    '/v2/me': () => jsonResponse(resultEnvelope({ item: { ...mockMeItem, user_type: userType } })),
    [RUNS_PATH]: () => jsonResponse(resultEnvelope(reportRunList([reportRunItem()]))),
  });
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useV2ReportRuns', () => {
  test('given a report then its runs are read, newest first', async () => {
    // Given
    stubPublicApiFetch({
      [RUNS_PATH]: () =>
        jsonResponse(resultEnvelope(reportRunList([currentReportRunItem(), reportRunItem()]))),
    });

    // When
    const { result } = renderHook(() => useV2ReportRuns('us', RERUN_REPORT_ID), {
      wrapper: wrapperFor(makeAuthValue()),
    });

    // Then
    await waitFor(() => expect(result.current.data).toBeDefined());
    expect(result.current.data?.items.map((run) => run.id)).toEqual([
      currentReportRunItem().id,
      reportRunItem().id,
    ]);
  });

  test('given no report yet then nothing is read', () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderHook(() => useV2ReportRuns('us', undefined), { wrapper: wrapperFor(makeAuthValue()) });

    // Then
    expect(requestsTo(fetchStub, RUNS_PATH)).toHaveLength(0);
  });
});

describe('useIsAdminUser', () => {
  test('given a signed-in admin user then the reader is an admin', async () => {
    // Given
    stubMeAs('admin');

    // When
    const { result } = renderHook(() => useIsAdminUser(), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    await waitFor(() => expect(result.current).toBe(true));
  });

  test('given a signed-in standard user then the reader is not an admin', async () => {
    // Given
    const fetchStub = stubMeAs('standard');

    // When
    const { result } = renderHook(() => useIsAdminUser(), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    await waitFor(() => expect(requestsTo(fetchStub, '/v2/me')).toHaveLength(1));
    expect(result.current).toBe(false);
  });

  test('given the sign-in callback page then /v2/me is not asked, so the account is not made there', async () => {
    // Given
    const fetchStub = stubMeAs('admin');

    // When
    const { result } = renderHook(() => useIsAdminUser(), {
      wrapper: wrapperFor(signedInAuthValue(), 'us', '/us/callback'),
    });
    // Long enough for a query to have sent its request.
    await new Promise((resolve) => setTimeout(resolve, 50));

    // Then
    expect(result.current).toBe(false);
    expect(requestsTo(fetchStub, '/v2/me')).toHaveLength(0);
  });

  test('given a signed-out reader then nobody is asked and the reader is not an admin', () => {
    // Given
    const fetchStub = stubMeAs('admin');

    // When
    const { result } = renderHook(() => useIsAdminUser(), { wrapper: wrapperFor(makeAuthValue()) });

    // Then
    expect(result.current).toBe(false);
    expect(requestsTo(fetchStub, '/v2/me')).toHaveLength(0);
  });
});

describe('useV2SessionCredentials', () => {
  test('given a signed-in session then requests carry its access token', async () => {
    // When
    const { result } = renderHook(() => useV2SessionCredentials(), {
      wrapper: wrapperFor(signedInAuthValue()),
    });

    // Then
    expect(result.current.kind).toBe('session');
    if (result.current.kind === 'session') {
      expect(await result.current.getAccessToken()).toBe(TEST_ACCESS_TOKEN);
    }
  });

  test('given a signed-out reader in the US then requests name this browser’s user', () => {
    // When
    const { result } = renderHook(() => useV2SessionCredentials(), {
      wrapper: wrapperFor(makeAuthValue()),
    });

    // Then
    expect(result.current).toEqual({ kind: 'unauthenticated', userId: getBrowserUserId() });
  });

  test('given sign-in turned off then requests carry no credential', () => {
    // When
    const { result } = renderHook(() => useV2SessionCredentials(), {
      wrapper: wrapperFor(makeAuthValue({ status: 'disabled' })),
    });

    // Then
    expect(result.current).toEqual({ kind: 'none' });
  });
});
