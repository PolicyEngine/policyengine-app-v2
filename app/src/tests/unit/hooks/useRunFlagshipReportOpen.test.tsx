import type { ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useRunFlagshipReport } from '@/hooks/useRunFlagshipReport';
import { store } from '@/store';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  HOUSEHOLD_REPORT_TITLE,
  HOUSEHOLD_REPORT_YEAR,
  NOT_CURRENT_RUN_ID,
  REFORM_PROVISIONS,
  SOCIETY_WIDE_LINKS,
} from '@/tests/fixtures/components/flagship/report/household/societyWideReportSectionMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { AuthTestProvider, makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

/**
 * A run that the caller opens itself (`open: false`), as a household
 * report's society-wide section does once the household is on the new
 * report, and one that asks for the person's own copy of the identical
 * report (`reuseExistingUserReport`).
 */

const mockRunFlagshipReport = vi.fn();

vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  runFlagshipReport: (...args: unknown[]) => mockRunFlagshipReport(...args),
}));

function renderRun(push = vi.fn()) {
  const queryClient = testQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value="us">
          <AuthTestProvider value={makeAuthValue({ status: 'disabled' })}>
            <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
              {children}
            </NavigationProvider>
          </AuthTestProvider>
        </CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useRunFlagshipReport(), { wrapper });
}

describe('useRunFlagshipReport for a caller that opens the report itself', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
    mockRunFlagshipReport.mockResolvedValue(SOCIETY_WIDE_LINKS.NEW);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given open: false then the run answers the link, opens nothing, and is no longer running', async () => {
    // Given
    const push = vi.fn();
    const { result } = renderRun(push);

    // When
    let link: string | null = null;
    await act(async () => {
      link = await result.current.run(
        HOUSEHOLD_REPORT_TITLE,
        '',
        REFORM_PROVISIONS,
        null,
        HOUSEHOLD_REPORT_YEAR,
        { open: false }
      );
    });

    // Then
    expect(link).toBe(SOCIETY_WIDE_LINKS.NEW);
    expect(push).not.toHaveBeenCalled();
    expect(result.current.isRunning).toBe(false);
  });

  test('given reuseExistingUserReport then the run asks for the person’s own copy of the report', async () => {
    // Given
    const { result } = renderRun();

    // When
    await act(() =>
      result.current.run(
        HOUSEHOLD_REPORT_TITLE,
        '',
        REFORM_PROVISIONS,
        null,
        HOUSEHOLD_REPORT_YEAR,
        {
          reuseExistingUserReport: true,
          open: false,
        }
      )
    );

    // Then
    expect(mockRunFlagshipReport.mock.calls[0][0].reuseExistingUserReport).toBe(true);
  });

  describe('given a reused association that stores another run as current', () => {
    beforeEach(() => {
      mockRunFlagshipReport.mockImplementation(
        async (args: { onV2UserReportReused?: (reused: { pathRunId: string | null }) => void }) => {
          args.onV2UserReportReused?.({ pathRunId: NOT_CURRENT_RUN_ID });
          return SOCIETY_WIDE_LINKS.EXISTING;
        }
      );
    });

    test('then the report opens at the run API v2 answered', async () => {
      // Given
      const push = vi.fn();
      const { result } = renderRun(push);

      // When
      await act(() =>
        result.current.run(
          HOUSEHOLD_REPORT_TITLE,
          '',
          REFORM_PROVISIONS,
          null,
          HOUSEHOLD_REPORT_YEAR,
          { reuseExistingUserReport: true }
        )
      );

      // Then
      expect(push).toHaveBeenCalledWith(
        `/us/report/${SOCIETY_WIDE_LINKS.EXISTING}?run=${NOT_CURRENT_RUN_ID}`
      );
    });

    test('then with open: false the caller is given the link and that run', async () => {
      // Given
      const onReportLink = vi.fn();
      const { result } = renderRun();

      // When
      await act(() =>
        result.current.run(
          HOUSEHOLD_REPORT_TITLE,
          '',
          REFORM_PROVISIONS,
          null,
          HOUSEHOLD_REPORT_YEAR,
          { reuseExistingUserReport: true, open: false, onReportLink }
        )
      );

      // Then
      expect(onReportLink).toHaveBeenCalledWith({
        userReportId: SOCIETY_WIDE_LINKS.EXISTING,
        pathRunId: NOT_CURRENT_RUN_ID,
      });
    });
  });
});
