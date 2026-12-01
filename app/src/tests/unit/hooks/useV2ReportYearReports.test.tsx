import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useV2WindowYearEconomies } from '@/hooks/useV2Reports';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  v2BudgetWindowReport,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={testQueryClient()}>{children}</QueryClientProvider>;
}

describe('useV2WindowYearEconomies and the year’s report', () => {
  beforeEach(() => {
    forgetComparisonReports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a year read then its entry carries the year as an economy report, for the Local areas tab', async () => {
    // Given: API v2 answers a budget window's year as an economy report under the window's ID.
    const yearReport = v2EconomyReport({ id: V2_BUDGET_WINDOW_REPORT_ID, year: 2026 });
    stubPublicApiFetch({
      [`/v2/reports/${V2_BUDGET_WINDOW_REPORT_ID}`]: () => jsonResponse(v2ItemEnvelope(yearReport)),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2WindowYearEconomies({
          countryId: 'us',
          window: v2BudgetWindowReport(),
          years: ['2026'],
          retryWindow: vi.fn(),
        }),
      { wrapper }
    );

    // Then
    await waitFor(() => expect(result.current['2026']?.status).toBe('complete'));
    expect(result.current['2026']?.report).toEqual(yearReport);
  });
});
