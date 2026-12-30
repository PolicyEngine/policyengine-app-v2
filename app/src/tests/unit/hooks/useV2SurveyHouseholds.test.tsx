import type { ReactNode } from 'react';
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useV2SurveyHouseholds, type SurveyHouseholdsRun } from '@/hooks/useV2SurveyHouseholds';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { V2_OTHER_REPORT_RUN_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  fakeSurveyHouseholdsApi,
  fewSurveyHouseholds,
  surveyHouseholdsEnvelope,
  surveyHouseholdsRefusal,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import {
  US_NATIONWIDE_REPORT_ID,
  US_NATIONWIDE_RUN_ID,
  US_REPORT_YEAR,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';
import { readerApi } from '@/tests/fixtures/hooks/v2ReaderApiMocks';

// The hook sends its request as the page's reader.
vi.mock('@/hooks/useV2Reports', async (importOriginal) => {
  const { READER_API_CLIENT } = await import('@/tests/fixtures/hooks/v2ReaderApiMocks');
  return {
    ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
    useV2ReportClient: () => READER_API_CLIENT,
  };
});

const NATIONWIDE_RUN: SurveyHouseholdsRun = {
  countryId: 'us',
  reportId: US_NATIONWIDE_REPORT_ID,
  runId: US_NATIONWIDE_RUN_ID,
};

interface HookProps {
  run: SurveyHouseholdsRun | null;
  open: boolean;
}

function renderHouseholds(initialProps: HookProps) {
  const queryClient = new QueryClient();
  return renderHook(({ run, open }: HookProps) => useV2SurveyHouseholds(run, { enabled: open }), {
    initialProps,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  });
}

describe('useV2SurveyHouseholds', () => {
  let api: ReturnType<typeof fakeSurveyHouseholdsApi>;

  beforeEach(() => {
    api = fakeSurveyHouseholdsApi();
    readerApi.fetch = api.fetch;
  });

  test('given the tab not open then nothing is asked for', async () => {
    // When
    const { result } = renderHouseholds({ run: NATIONWIDE_RUN, open: false });

    // Then
    expect(result.current.fetchStatus).toBe('idle');
    expect(api.requests()).toHaveLength(0);
  });

  test('given no run yet then nothing is asked for', () => {
    // When
    const { result } = renderHouseholds({ run: null, open: true });

    // Then
    expect(result.current.fetchStatus).toBe('idle');
    expect(api.requests()).toHaveLength(0);
  });

  test('given the tab opened, left and opened again then the run’s households are asked for once', async () => {
    // Given
    const { result, rerender } = renderHouseholds({ run: NATIONWIDE_RUN, open: true });
    await waitFor(() => expect(result.current.data).toEqual(fewSurveyHouseholds()));

    // When
    rerender({ run: NATIONWIDE_RUN, open: false });
    rerender({ run: NATIONWIDE_RUN, open: true });

    // Then
    expect(result.current.data).toEqual(fewSurveyHouseholds());
    expect(result.current.fetchStatus).toBe('idle');
    expect(api.requests()).toHaveLength(1);
  });

  test('given another run, and then a budget window’s year, then each is asked for by its run and year', async () => {
    // Given
    const { result, rerender } = renderHouseholds({ run: NATIONWIDE_RUN, open: true });
    await waitFor(() => expect(result.current.data).toBeDefined());

    // When
    rerender({ run: { ...NATIONWIDE_RUN, runId: V2_OTHER_REPORT_RUN_ID }, open: true });
    await waitFor(() => expect(api.requests()).toHaveLength(2));
    rerender({ run: { ...NATIONWIDE_RUN, year: US_REPORT_YEAR + 1 }, open: true });
    await waitFor(() => expect(api.requests()).toHaveLength(3));

    // Then
    expect(
      api
        .requests()
        .map(({ searchParams }) => [searchParams.get('run_id'), searchParams.get('year')])
    ).toEqual([
      [US_NATIONWIDE_RUN_ID, null],
      [V2_OTHER_REPORT_RUN_ID, null],
      [US_NATIONWIDE_RUN_ID, String(US_REPORT_YEAR + 1)],
    ]);
  });

  test('given a refusal then it fails at once, without asking again', async () => {
    // Given
    api = fakeSurveyHouseholdsApi(() =>
      jsonResponse(surveyHouseholdsRefusal('The file is gone', 'simulation_output_gone'), 410)
    );
    readerApi.fetch = api.fetch;

    // When
    const { result } = renderHouseholds({ run: NATIONWIDE_RUN, open: true });

    // Then
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ status: 410 });
    expect(api.requests()).toHaveLength(1);
  });

  test('given API v2 unavailable for a moment then it is asked again', async () => {
    // Given
    let answered = 0;
    api = fakeSurveyHouseholdsApi(() => {
      answered += 1;
      return answered === 1
        ? jsonResponse(surveyHouseholdsRefusal('V2 report storage is unavailable'), 503)
        : jsonResponse(surveyHouseholdsEnvelope());
    });
    readerApi.fetch = api.fetch;

    // When
    const { result } = renderHouseholds({ run: NATIONWIDE_RUN, open: true });

    // Then
    await waitFor(() => expect(result.current.data).toBeDefined(), { timeout: 4_000 });
    expect(api.requests()).toHaveLength(2);
  });

  test.each([
    {
      event: 'the reader comes back to the window',
      happen: () => {
        focusManager.setFocused(false);
        focusManager.setFocused(true);
      },
    },
    {
      event: 'the connection comes back',
      happen: () => {
        onlineManager.setOnline(false);
        onlineManager.setOnline(true);
      },
    },
    {
      event: 'the tab is left and opened again',
      happen: (openTab: (open: boolean) => void) => {
        openTab(false);
        openTab(true);
      },
    },
  ])('given a refusal when $event then it is not asked for again', async ({ happen }) => {
    // Given
    api = fakeSurveyHouseholdsApi(() =>
      jsonResponse(surveyHouseholdsRefusal('gone', 'simulation_output_gone'), 410)
    );
    readerApi.fetch = api.fetch;
    const { result, rerender } = renderHouseholds({ run: NATIONWIDE_RUN, open: true });
    await waitFor(() => expect(result.current.isError).toBe(true));

    // When
    happen((open) => rerender({ run: NATIONWIDE_RUN, open }));
    await act(async () => {
      // A request goes out a moment later.
      await new Promise((resolve) => {
        setTimeout(resolve, 50);
      });
    });

    // Then
    expect(result.current.isError).toBe(true);
    expect(api.requests()).toHaveLength(1);
    focusManager.setFocused(undefined);
  });
});
