import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useV2SaveCurrentRun } from '@/hooks/useV2SaveCurrentRun';

const ROW_ID = '99999999-9999-4999-8999-999999999999';
const CURRENT_RUN_ID = 'c0c0c0c0-c0c0-4c0c-8c0c-c0c0c0c0c0c0';
const CHOSEN_RUN_ID = 'e0e0e0e0-e0e0-4e0e-8e0e-e0e0e0e0e0e0';

/** The store's update of the saved report, which answers only when the test settles it. */
const updateSavedReport = vi.fn(() => new Promise<never>(() => undefined));

vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useFlagshipReportStore: () => ({ store: { update: updateSavedReport }, isAccount: true }),
}));

const savedReport = {
  id: ROW_ID,
  countryId: 'us',
  reportRunId: CURRENT_RUN_ID,
} as FlagshipReportRecord;

/** The hook on a page holding `record`, which shows `currentRunId` as the current run. */
const savingAt = ({
  record,
  currentRunId,
}: {
  record: FlagshipReportRecord;
  currentRunId: string | null;
}) => useV2SaveCurrentRun({ countryId: 'us', link: ROW_ID, record, currentRunId });

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <LocationProvider
        value={{ pathname: `/us/report/${ROW_ID}`, search: `?run=${CHOSEN_RUN_ID}` }}
      >
        <NavigationProvider value={{ push: vi.fn(), replace: vi.fn(), back: vi.fn() }}>
          {children}
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
}

describe('useV2SaveCurrentRun', () => {
  beforeEach(() => {
    updateSavedReport.mockReset();
    updateSavedReport.mockImplementation(() => new Promise<never>(() => undefined));
  });

  test('given a save of the run the saved report already shows follows an unfinished save then nothing shows as saving', () => {
    // Given
    const { result } = renderHook(
      () => useV2SaveCurrentRun({ countryId: 'us', link: ROW_ID, record: savedReport }),
      { wrapper }
    );
    act(() => result.current.save(CHOSEN_RUN_ID));
    expect(result.current.savingRunId).toBe(CHOSEN_RUN_ID);

    // When
    act(() => result.current.save(CURRENT_RUN_ID));

    // Then
    expect(result.current.savingRunId).toBeNull();
  });

  test('given a run saved before the saved report is read again then saving its earlier current run sends that save', async () => {
    // Given: the record the page holds still names the earlier current run,
    // while the page shows the saved run as current
    updateSavedReport.mockImplementation(() => Promise.resolve(savedReport as never));
    const { result, rerender } = renderHook(savingAt, {
      wrapper,
      initialProps: { record: savedReport, currentRunId: CURRENT_RUN_ID },
    });
    await act(async () => result.current.save(CHOSEN_RUN_ID));
    rerender({ record: savedReport, currentRunId: CHOSEN_RUN_ID });

    // When
    await act(async () => result.current.save(CURRENT_RUN_ID));

    // Then
    expect(updateSavedReport.mock.calls).toEqual([
      [ROW_ID, { reportRunId: CHOSEN_RUN_ID }],
      [ROW_ID, { reportRunId: CURRENT_RUN_ID }],
    ]);
  });

  test('given the saved report is read again and names its earlier current run then saving the run saved before sends that save again', async () => {
    // Given: after the save, another tab made the earlier run current again
    updateSavedReport.mockImplementation(() => Promise.resolve(savedReport as never));
    const { result, rerender } = renderHook(savingAt, {
      wrapper,
      initialProps: { record: savedReport, currentRunId: CURRENT_RUN_ID },
    });
    await act(async () => result.current.save(CHOSEN_RUN_ID));
    rerender({ record: { ...savedReport }, currentRunId: CURRENT_RUN_ID });

    // When
    await act(async () => result.current.save(CHOSEN_RUN_ID));

    // Then
    expect(updateSavedReport.mock.calls).toEqual([
      [ROW_ID, { reportRunId: CHOSEN_RUN_ID }],
      [ROW_ID, { reportRunId: CHOSEN_RUN_ID }],
    ]);
  });
});
