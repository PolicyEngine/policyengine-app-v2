import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { archiveFailureMessage, useArchiveReport } from '@/hooks/useArchiveReport';
import { savedReportQueryKeys, type SharedReport } from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import {
  ARCHIVE_TEXT,
  ARCHIVED_REPORT_RECORD,
  LISTED_REPORT_RECORD,
} from '@/tests/fixtures/hooks/useArchiveReportMocks';

/** The store's update of a saved report. */
const updateSavedReport = vi.fn<(id: string, updates: object) => Promise<FlagshipReportRecord>>();

vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useFlagshipReportStore: () => ({
    store: { update: updateSavedReport },
    isAccount: true,
    scope: 'test',
  }),
}));

/** Where the report page reads its owner's record, and anyone's shared read, of the listed report. */
const RECORD_KEY = [...savedReportQueryKeys.record, 'test', LISTED_REPORT_RECORD.id];
const SHARED_KEY = [...savedReportQueryKeys.shared, 'us', LISTED_REPORT_RECORD.id];
const LIST_KEY = flagshipReportQueryKeys.mine('test', 'us');

function renderArchiveHook() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(RECORD_KEY, LISTED_REPORT_RECORD);
  queryClient.setQueryData<SharedReport>(SHARED_KEY, {
    record: { ...LISTED_REPORT_RECORD, reformId: null },
    baselineReform: null,
  });
  queryClient.setQueryData(LIST_KEY, [LISTED_REPORT_RECORD]);
  const invalidated = vi.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useArchiveReport(), { wrapper });
  return { result, queryClient, invalidated };
}

/** A save that the test answers when it chooses. */
function heldSave() {
  let answer!: (record: FlagshipReportRecord) => void;
  let refuse!: (error: Error) => void;
  const promise = new Promise<FlagshipReportRecord>((resolvePromise, rejectPromise) => {
    answer = resolvePromise;
    refuse = rejectPromise;
  });
  return { promise, answer, refuse };
}

/** The query keys a test's invalidations named, each as its first part. */
const invalidatedKeys = (invalidated: { mock: { calls: unknown[][] } }) =>
  invalidated.mock.calls.map(([filters]) => (filters as { queryKey: unknown[] }).queryKey);

describe('useArchiveReport', () => {
  beforeEach(() => {
    updateSavedReport.mockReset();
  });

  test('given a report archived then the store changes only whether it is archived', async () => {
    // Given
    updateSavedReport.mockResolvedValue({ ...LISTED_REPORT_RECORD, archived: true });
    const { result } = renderArchiveHook();

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));

    // Then
    await waitFor(() =>
      expect(updateSavedReport).toHaveBeenCalledWith(LISTED_REPORT_RECORD.id, { archived: true })
    );
  });

  test('given a report archived then the lists, the owner’s record and the shared read are read again', async () => {
    // Given
    updateSavedReport.mockResolvedValue({ ...LISTED_REPORT_RECORD, archived: true });
    const { result, invalidated } = renderArchiveHook();

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));

    // Then
    await waitFor(() =>
      expect(invalidatedKeys(invalidated)).toEqual(
        expect.arrayContaining([
          flagshipReportQueryKeys.all,
          savedReportQueryKeys.record,
          savedReportQueryKeys.shared,
        ])
      )
    );
  });

  test('given a report archived then its page’s record and shared read say so as soon as the store answers', async () => {
    // Given: the page's reads are not answered again yet
    updateSavedReport.mockResolvedValue({ ...LISTED_REPORT_RECORD, archived: true });
    const { result, queryClient, invalidated } = renderArchiveHook();
    invalidated.mockImplementation(async () => undefined);

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));

    // Then
    await waitFor(() =>
      expect(queryClient.getQueryData<FlagshipReportRecord>(RECORD_KEY)?.archived).toBe(true)
    );
    expect(queryClient.getQueryData<SharedReport>(SHARED_KEY)?.record.archived).toBe(true);
  });

  test('given an archived report brought back then the store says it is not archived', async () => {
    // Given
    updateSavedReport.mockResolvedValue({ ...ARCHIVED_REPORT_RECORD, archived: false });
    const { result } = renderArchiveHook();

    // When
    act(() => result.current.setArchived(ARCHIVED_REPORT_RECORD, false));

    // Then
    await waitFor(() =>
      expect(updateSavedReport).toHaveBeenCalledWith(ARCHIVED_REPORT_RECORD.id, {
        archived: false,
      })
    );
  });

  test('given the store refuses then nothing moves: nothing is read again, the cached record stays, and the failure names the report and the way', async () => {
    // Given
    updateSavedReport.mockRejectedValue(new Error('Unavailable'));
    const { result, queryClient, invalidated } = renderArchiveHook();

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));

    // Then
    await waitFor(() =>
      expect(result.current.failed).toEqual({ recordId: LISTED_REPORT_RECORD.id, archived: true })
    );
    expect(invalidated).not.toHaveBeenCalled();
    expect(queryClient.getQueryData<FlagshipReportRecord>(RECORD_KEY)?.archived).toBeUndefined();
    expect(result.current.pendingRecordIds).toEqual([]);
  });

  test('given a save not answered yet then its report is the one pending', async () => {
    // Given
    updateSavedReport.mockImplementation(() => new Promise(() => undefined));
    const { result } = renderArchiveHook();

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));

    // Then
    await waitFor(() => expect(result.current.pendingRecordIds).toEqual([LISTED_REPORT_RECORD.id]));
  });

  test('given a second report changed while the first is saving then each is pending until its own save is answered', async () => {
    // Given
    const firstSave = heldSave();
    const secondSave = heldSave();
    updateSavedReport
      .mockReturnValueOnce(firstSave.promise)
      .mockReturnValueOnce(secondSave.promise);
    const { result } = renderArchiveHook();

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));
    act(() => result.current.setArchived(ARCHIVED_REPORT_RECORD, false));

    // Then
    await waitFor(() =>
      expect(result.current.pendingRecordIds).toEqual([
        LISTED_REPORT_RECORD.id,
        ARCHIVED_REPORT_RECORD.id,
      ])
    );
    await act(async () => firstSave.answer({ ...LISTED_REPORT_RECORD, archived: true }));
    await waitFor(() =>
      expect(result.current.pendingRecordIds).toEqual([ARCHIVED_REPORT_RECORD.id])
    );
  });

  test('given the first of two changes refused after the second started then the failure names the first', async () => {
    // Given
    const firstSave = heldSave();
    const secondSave = heldSave();
    updateSavedReport
      .mockReturnValueOnce(firstSave.promise)
      .mockReturnValueOnce(secondSave.promise);
    const { result } = renderArchiveHook();
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));
    act(() => result.current.setArchived(ARCHIVED_REPORT_RECORD, false));

    // When
    await act(async () => firstSave.refuse(new Error('Unavailable')));

    // Then
    await waitFor(() =>
      expect(result.current.failed).toEqual({ recordId: LISTED_REPORT_RECORD.id, archived: true })
    );
    expect(result.current.pendingRecordIds).toEqual([ARCHIVED_REPORT_RECORD.id]);
  });

  test('given a refused change tried again then the failure is gone while it saves', async () => {
    // Given
    updateSavedReport.mockRejectedValueOnce(new Error('Unavailable'));
    const { result } = renderArchiveHook();
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));
    await waitFor(() => expect(result.current.failed).not.toBeNull());
    updateSavedReport.mockImplementation(() => new Promise(() => undefined));

    // When
    act(() => result.current.setArchived(LISTED_REPORT_RECORD, true));

    // Then
    await waitFor(() => expect(result.current.pendingRecordIds).toEqual([LISTED_REPORT_RECORD.id]));
    expect(result.current.failed).toBeNull();
  });

  test('given each way then the failure says what could not be done', () => {
    expect([archiveFailureMessage(true), archiveFailureMessage(false)]).toEqual([
      ARCHIVE_TEXT.ARCHIVE_FAILED,
      ARCHIVE_TEXT.BRING_BACK_FAILED,
    ]);
  });
});
