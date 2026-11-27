import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import { useV2ReportYearEconomies } from '@/hooks/useV2Reports';
import { forgetComparisonReports } from '@/libs/flagship/comparisonReports';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_REFORM_POLICY_ID,
  V2_REPORT_REGION,
  V2_SECOND_YEAR_REPORT_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={testQueryClient()}>{children}</QueryClientProvider>;
}

describe('useV2ReportYearEconomies and the year’s report', () => {
  beforeEach(() => {
    forgetComparisonReports();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a year’s report read then its entry carries the report, for the Local areas tab', async () => {
    // Given
    const secondYearReport = v2EconomyReport({ id: V2_SECOND_YEAR_REPORT_ID, year: 2027 });
    stubPublicApiFetch({
      '/v2/reports': () => jsonResponse(v2ItemEnvelope(secondYearReport), 201),
    });

    // When
    const { result } = renderHook(
      () =>
        useV2ReportYearEconomies({
          countryId: 'us',
          reformPolicyId: V2_REFORM_POLICY_ID,
          baselinePolicyId: V2_CURRENT_LAW_POLICY_ID,
          region: V2_REPORT_REGION,
          years: ['2027'],
        }),
      { wrapper }
    );

    // Then
    await waitFor(() => expect(result.current['2027']?.status).toBe('complete'));
    expect(result.current['2027']?.report).toEqual(secondYearReport);
  });
});
