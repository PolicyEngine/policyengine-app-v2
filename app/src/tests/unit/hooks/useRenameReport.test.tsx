import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { savedReportQueryKeys, type SharedReport } from '@/hooks/useFlagshipStores';
import { useRenameReport } from '@/hooks/useRenameReport';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import {
  OTHER_REPORT_RECORD,
  OWN_REPORT_RECORD,
  RENAMED_REPORT_TITLE,
} from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';

/** The store's update of a saved report. */
const updateSavedReport = vi.fn();

vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useFlagshipReportStore: () => ({
    store: { update: updateSavedReport },
    isAccount: true,
    scope: SESSION_SCOPE,
  }),
}));

const SESSION_SCOPE = 'account:auth0|owner';

/** Where the report page keeps this session's record of a link. */
const recordKey = (link: string) => [...savedReportQueryKeys.record, SESSION_SCOPE, link];
/** Where the report page keeps the shared read of a link. */
const sharedKey = (link: string) => [...savedReportQueryKeys.shared, 'us', link];

const sharedReadOf = (record: FlagshipReportRecord): SharedReport => ({
  record,
  baselineReform: null,
  households: [],
});

/** A cache holding the reads a report page made of the owner's record and of another one. */
function cacheWithReads() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(recordKey(OWN_REPORT_RECORD.id), OWN_REPORT_RECORD);
  queryClient.setQueryData(sharedKey(OWN_REPORT_RECORD.id), sharedReadOf(OWN_REPORT_RECORD));
  queryClient.setQueryData(recordKey(OTHER_REPORT_RECORD.id), OTHER_REPORT_RECORD);
  queryClient.setQueryData(sharedKey(OTHER_REPORT_RECORD.id), sharedReadOf(OTHER_REPORT_RECORD));
  return queryClient;
}

function renderRename(queryClient: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useRenameReport(), { wrapper });
}

describe('useRenameReport', () => {
  beforeEach(() => {
    updateSavedReport.mockReset();
    updateSavedReport.mockImplementation(async (id: string, updates: { title: string }) => ({
      ...OWN_REPORT_RECORD,
      id,
      title: updates.title,
    }));
  });

  test("given a record and a new name then the store's update is sent only the title", async () => {
    // Given
    const { result } = renderRename(cacheWithReads());

    // When
    await act(() => result.current(OWN_REPORT_RECORD.id, RENAMED_REPORT_TITLE));

    // Then
    expect(updateSavedReport).toHaveBeenCalledTimes(1);
    expect(updateSavedReport).toHaveBeenCalledWith(OWN_REPORT_RECORD.id, {
      title: RENAMED_REPORT_TITLE,
    });
  });

  test('given the update succeeds then every cached read of that record shows the new name at once, and the reads are made again', async () => {
    // Given
    const queryClient = cacheWithReads();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderRename(queryClient);

    // When
    await act(() => result.current(OWN_REPORT_RECORD.id, RENAMED_REPORT_TITLE));

    // Then: the reads of that record show the new name, the other record's keep theirs
    expect(
      queryClient.getQueryData<FlagshipReportRecord>(recordKey(OWN_REPORT_RECORD.id))?.title
    ).toBe(RENAMED_REPORT_TITLE);
    expect(
      queryClient.getQueryData<SharedReport>(sharedKey(OWN_REPORT_RECORD.id))?.record.title
    ).toBe(RENAMED_REPORT_TITLE);
    expect(
      queryClient.getQueryData<FlagshipReportRecord>(recordKey(OTHER_REPORT_RECORD.id))?.title
    ).toBe(OTHER_REPORT_RECORD.title);
    expect(
      queryClient.getQueryData<SharedReport>(sharedKey(OTHER_REPORT_RECORD.id))?.record.title
    ).toBe(OTHER_REPORT_RECORD.title);
    for (const queryKey of [
      savedReportQueryKeys.record,
      savedReportQueryKeys.shared,
      flagshipReportQueryKeys.all,
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey });
    }
  });

  test('given the update fails then nothing cached changes and the caller gets the failure', async () => {
    // Given
    const refusal = new Error('Service unavailable');
    updateSavedReport.mockRejectedValue(refusal);
    const queryClient = cacheWithReads();
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
    const { result } = renderRename(queryClient);

    // When
    let failure: unknown = null;
    await act(async () => {
      try {
        await result.current(OWN_REPORT_RECORD.id, RENAMED_REPORT_TITLE);
      } catch (error) {
        failure = error;
      }
    });

    // Then
    expect(failure).toBe(refusal);
    expect(
      queryClient.getQueryData<FlagshipReportRecord>(recordKey(OWN_REPORT_RECORD.id))?.title
    ).toBe(OWN_REPORT_RECORD.title);
    expect(
      queryClient.getQueryData<SharedReport>(sharedKey(OWN_REPORT_RECORD.id))?.record.title
    ).toBe(OWN_REPORT_RECORD.title);
    expect(invalidate).not.toHaveBeenCalled();
  });
});
