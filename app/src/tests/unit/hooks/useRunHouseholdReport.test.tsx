import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CountryProvider } from '@/contexts/CountryContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { savedReportQueryKeys } from '@/hooks/useFlagshipStores';
import { useRunHouseholdReport } from '@/hooks/useRunHouseholdReport';
import { savedHouseholdKeys } from '@/hooks/useSavedHouseholds';
import {
  clearDraftAfterRun,
  clearDraftReform,
  getDraftReform,
  setDraftHousehold,
  setDraftYear,
  startDraftReform,
  type DraftReform,
} from '@/libs/draftReform';
import { savedReportSessionKey, sessionPageReruns } from '@/libs/flagship/reportPageSession';
import { flagshipReportQueryKeys, SavedReportMoveError } from '@/libs/flagship/runReport';
import { store } from '@/store';
import {
  EDITED_FAMILY_HOUSEHOLD,
  SAVED_FAMILY,
  SAVED_HOUSEHOLD_YEAR,
  V2_HOUSEHOLD_IDS,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  HOUSEHOLD_RUN_PROVISIONS,
  HOUSEHOLD_RUN_SCOPE,
  NEW_SAVED_HOUSEHOLD,
  NEW_SAVED_HOUSEHOLD_ID,
  NEW_STORED_HOUSEHOLD_ID,
  PREPARED_DYNAMIC_ID,
  PREPARED_REFORM_POLICY_ID,
  RUN_REFORM_ID,
  SAVED_USER_REPORT,
  SAVED_USER_REPORT_ID,
  SAVED_USER_REPORT_PATH,
  SUBMITTED_HOUSEHOLD_REPORT,
  SUBMITTED_REPORT_ID,
  SUBMITTED_RUN_ID,
} from '@/tests/fixtures/hooks/useRunHouseholdReportMocks';
import {
  DRAFT_HOUSEHOLD_NAME,
  NEW_DRAFT_HOUSEHOLD,
  PICKED_FAMILY,
} from '@/tests/fixtures/libs/draftReformHouseholdMocks';

/** Whether the session has accounts: yes unless a test says otherwise. */
const mockSession = vi.hoisted(() => ({ accounts: true }));

const mockReportStore = { create: vi.fn() };
const mockBrowserReportStore = { create: vi.fn() };
vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useV3SavedWork: () =>
    mockSession.accounts
      ? { account: { client: {}, countryId: 'us' }, scope: 'account:auth0|household-run' }
      : { account: null, scope: 'browser' },
  useFlagshipReportStore: () =>
    mockSession.accounts
      ? { store: mockReportStore, isAccount: true, scope: 'account:auth0|household-run' }
      : { store: mockBrowserReportStore, isAccount: false, scope: 'browser' },
  useResolveV2ParameterIds: () => vi.fn(),
}));

const mockStoreHousehold = vi.fn();
vi.mock('@/api/v2Households', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Households')>()),
  storeV2Household: (...args: unknown[]) => mockStoreHousehold(...args),
}));

const mockHouseholdStore = { get: vi.fn(), save: vi.fn() };
vi.mock('@/api/savedHouseholdStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedHouseholdStore')>()),
  getSavedHouseholdStore: (account: unknown) => (account ? mockHouseholdStore : null),
}));

const mockSubmit = vi.fn();
const mockSaveReport = vi.fn();
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  submitV2HouseholdReport: (...args: unknown[]) => mockSubmit(...args),
  saveV2HouseholdReport: (...args: unknown[]) => mockSaveReport(...args),
}));

/** The API client a report is asked for with. BuildHouseholdReport.test.tsx checks whose request it is. */
const SESSION_CLIENT = expect.objectContaining({ POST: expect.any(Function) });

const mockPrepare = vi.fn();
vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  prepareV2RunRecords: (...args: unknown[]) => mockPrepare(...args),
}));

function renderRun(push = vi.fn()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // The section's "Add a saved household" box reads this list.
  queryClient.setQueryData(savedHouseholdKeys.list(HOUSEHOLD_RUN_SCOPE, 'us'), []);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <ReduxProvider store={store}>
        <CountryProvider value="us">
          <NavigationProvider value={{ push, replace: vi.fn(), back: vi.fn() }}>
            {children}
          </NavigationProvider>
        </CountryProvider>
      </ReduxProvider>
    </QueryClientProvider>
  );
  return { queryClient, ...renderHook(() => useRunHouseholdReport(), { wrapper }) };
}

/** The draft as "Create new report" hands it on: the one in hand. */
function runDraft(): DraftReform {
  return structuredClone(getDraftReform()!);
}

function runRequest(draft: DraftReform, dynamicId: string | null = null) {
  return {
    draft,
    title: SAVED_USER_REPORT.title!,
    provisions: HOUSEHOLD_RUN_PROVISIONS,
    reformId: RUN_REFORM_ID,
    dynamicId,
  };
}

describe('useRunHouseholdReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSession.accounts = true;
    localStorage.clear();
    // An earlier test's report no longer waits to clear the draft.
    clearDraftAfterRun(SAVED_USER_REPORT_ID);
    clearDraftReform();
    mockHouseholdStore.save.mockResolvedValue(NEW_SAVED_HOUSEHOLD);
    mockHouseholdStore.get.mockResolvedValue(SAVED_FAMILY);
    mockPrepare.mockResolvedValue({
      reformPolicyId: PREPARED_REFORM_POLICY_ID,
      baselinePolicyId: null,
      dynamicId: null,
      comparison: undefined,
      policies: [],
    });
    mockSubmit.mockResolvedValue(SUBMITTED_HOUSEHOLD_REPORT);
    mockSaveReport.mockResolvedValue({ record: SAVED_USER_REPORT, path: SAVED_USER_REPORT_PATH });
  });

  test('given a new household then it is saved under its name, the saved households are read again, and the report opens at its user-report association', async () => {
    // Given
    setDraftHousehold('us', {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const push = vi.fn();
    const { result, queryClient } = renderRun(push);

    // When
    await act(() => result.current.run(runRequest(runDraft())));

    // Then
    expect(mockHouseholdStore.save).toHaveBeenCalledWith(
      expect.objectContaining({ label: DRAFT_HOUSEHOLD_NAME })
    );
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        countryId: 'us',
        householdId: NEW_STORED_HOUSEHOLD_ID,
        reformPolicyId: PREPARED_REFORM_POLICY_ID,
        baselinePolicyId: null,
      }),
      SESSION_CLIENT
    );
    expect(
      queryClient.getQueryState(savedHouseholdKeys.list(HOUSEHOLD_RUN_SCOPE, 'us'))?.isInvalidated
    ).toBe(true);
    expect(getDraftReform()?.population.savedHouseholdId).toBe(NEW_SAVED_HOUSEHOLD_ID);
    expect(mockSaveReport).toHaveBeenCalledWith(
      mockReportStore,
      expect.objectContaining({
        countryId: 'us',
        year: SAVED_HOUSEHOLD_YEAR,
        report: { reportId: SUBMITTED_REPORT_ID, runId: SUBMITTED_RUN_ID },
        name: SAVED_USER_REPORT.title,
        reformId: RUN_REFORM_ID,
      })
    );
    expect(push).toHaveBeenCalledWith(SAVED_USER_REPORT_PATH);
    // The report's page clears the draft the run handed over.
    clearDraftAfterRun(SAVED_USER_REPORT_ID);
    expect(getDraftReform()).toBeNull();
  });

  test('given another draft started while the report is calculated then the report opening leaves it', async () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const { result } = renderRun();
    const handedOver = runDraft();
    let answerReport: (report: typeof SUBMITTED_HOUSEHOLD_REPORT) => void = () => {};
    mockSubmit.mockReturnValue(
      new Promise((resolve) => {
        answerReport = resolve;
      })
    );
    let running: Promise<unknown> = Promise.resolve();
    act(() => {
      running = result.current.run(runRequest(handedOver));
    });

    // When: the draft is discarded, another started a minute later, then the report opens
    const later = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(later);
    clearDraftReform();
    startDraftReform('us', 'manual');
    clock.mockRestore();
    await act(async () => {
      answerReport(SUBMITTED_HOUSEHOLD_REPORT);
      await running;
    });
    clearDraftAfterRun(SAVED_USER_REPORT_ID);

    // Then
    expect(getDraftReform()?.startedAt).toBe(later);
    clearDraftReform();
  });

  test('given a saved household that was not changed then it is used as it is, and nothing is saved', async () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const { result } = renderRun();

    // When
    await act(() => result.current.run(runRequest(runDraft())));

    // Then
    expect(mockHouseholdStore.get).toHaveBeenCalledWith(PICKED_FAMILY.savedHouseholdId);
    expect(mockHouseholdStore.save).not.toHaveBeenCalled();
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ householdId: V2_HOUSEHOLD_IDS.FAMILY }),
      SESSION_CLIENT
    );
  });

  test('given a saved household that was changed then it is saved as a new household, and the first stays as it was', async () => {
    // Given
    setDraftHousehold('us', { ...PICKED_FAMILY, household: EDITED_FAMILY_HOUSEHOLD.toJSON() });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const { result } = renderRun();

    // When
    await act(() => result.current.run(runRequest(runDraft())));

    // Then
    expect(mockHouseholdStore.save).toHaveBeenCalledTimes(1);
    expect(mockHouseholdStore.save.mock.calls[0][0].household.toJSON().householdData).toEqual(
      EDITED_FAMILY_HOUSEHOLD.toJSON().householdData
    );
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ householdId: NEW_STORED_HOUSEHOLD_ID }),
      SESSION_CLIENT
    );
    expect(getDraftReform()?.population.savedHouseholdId).toBe(NEW_SAVED_HOUSEHOLD_ID);
  });

  test('given a saved household changed and changed back then the draft holds it as saved, also when the report could not be submitted', async () => {
    // Given
    setDraftHousehold('us', { ...PICKED_FAMILY, edited: true });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    mockSubmit.mockRejectedValueOnce(new Error('API v2 is unavailable'));
    const { result } = renderRun();

    // When
    await act(() => result.current.run(runRequest(runDraft())));

    // Then
    expect(mockHouseholdStore.save).not.toHaveBeenCalled();
    const population = getDraftReform()?.population;
    expect(population?.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
    expect(population?.householdEdited).toBeUndefined();
  });

  test('given the report could not be submitted then a second try uses the household the first saved', async () => {
    // Given
    setDraftHousehold('us', {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    mockSubmit.mockRejectedValueOnce(new Error('API v2 is unavailable'));
    mockHouseholdStore.get.mockResolvedValue(NEW_SAVED_HOUSEHOLD);
    const push = vi.fn();
    const { result } = renderRun(push);

    // When
    await act(() => result.current.run(runRequest(runDraft())));
    await act(() => result.current.run(runRequest(runDraft())));

    // Then
    expect(mockHouseholdStore.save).toHaveBeenCalledTimes(1);
    expect(mockHouseholdStore.get).toHaveBeenCalledWith(NEW_SAVED_HOUSEHOLD_ID);
    expect(mockSubmit).toHaveBeenCalledTimes(2);
    expect(mockSubmit.mock.calls[1][0].householdId).toBe(NEW_STORED_HOUSEHOLD_ID);
    expect(push).toHaveBeenCalledTimes(1);
  });

  test('given the saved household could not be read then the run fails, and no second saved household is made', async () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    mockHouseholdStore.get.mockRejectedValue(new Error('API v2 is unavailable'));
    const push = vi.fn();
    const { result } = renderRun(push);

    // When
    let link: string | null = 'not run';
    await act(async () => {
      link = await result.current.run(runRequest(runDraft()));
    });

    // Then
    expect(link).toBeNull();
    expect(mockHouseholdStore.save).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Could not start the report. Try again.');
    expect(getDraftReform()?.population.savedHouseholdId).toBe(PICKED_FAMILY.savedHouseholdId);
  });

  test('given a saved reform with nothing to run then it refuses, rather than file current law under it', async () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const { result } = renderRun();

    // When
    await act(() => result.current.run({ ...runRequest(runDraft()), provisions: [] }));

    // Then
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(mockSaveReport).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Could not start the report. Try again.');
  });

  test('given no accounts then the household is only stored, and the report is kept in this browser', async () => {
    // Given
    mockSession.accounts = false;
    mockStoreHousehold.mockResolvedValue({ id: NEW_STORED_HOUSEHOLD_ID });
    setDraftHousehold('us', {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const push = vi.fn();
    const { result } = renderRun(push);

    // When
    await act(() => result.current.run(runRequest(runDraft())));

    // Then
    expect(mockStoreHousehold).toHaveBeenCalledTimes(1);
    expect(mockHouseholdStore.save).not.toHaveBeenCalled();
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ householdId: NEW_STORED_HOUSEHOLD_ID }),
      SESSION_CLIENT
    );
    expect(mockSaveReport).toHaveBeenCalledWith(mockBrowserReportStore, expect.anything());
    expect(push).toHaveBeenCalledWith(SAVED_USER_REPORT_PATH);
    expect(getDraftReform()?.population.savedHouseholdId).toBeUndefined();
  });

  test('given a saved household then the report runs on its stored household, saves no household and leaves the draft alone', async () => {
    // Given: Build holds a draft of another household
    setDraftHousehold('us', {
      household: NEW_DRAFT_HOUSEHOLD.toJSON(),
      name: DRAFT_HOUSEHOLD_NAME,
    });
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    const draftBefore = runDraft();
    const push = vi.fn();
    const { result, queryClient } = renderRun(push);

    // When: the saved family's page runs it
    await act(() =>
      result.current.run({
        savedHousehold: SAVED_FAMILY,
        year: Number(SAVED_HOUSEHOLD_YEAR),
        title: SAVED_USER_REPORT.title!,
        provisions: HOUSEHOLD_RUN_PROVISIONS,
        reformId: RUN_REFORM_ID,
      })
    );

    // Then: its stored household, in its year, and nothing of it saved or stored again
    expect(mockPrepare).toHaveBeenCalledWith(
      expect.objectContaining({
        countryId: SAVED_FAMILY.countryId,
        year: Number(SAVED_HOUSEHOLD_YEAR),
        provisions: HOUSEHOLD_RUN_PROVISIONS,
      }),
      expect.anything()
    );
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        countryId: SAVED_FAMILY.countryId,
        householdId: SAVED_FAMILY.householdId,
        reformPolicyId: PREPARED_REFORM_POLICY_ID,
      }),
      SESSION_CLIENT
    );
    expect(mockHouseholdStore.get).not.toHaveBeenCalled();
    expect(mockHouseholdStore.save).not.toHaveBeenCalled();
    expect(mockStoreHousehold).not.toHaveBeenCalled();
    expect(
      queryClient.getQueryState(savedHouseholdKeys.list(HOUSEHOLD_RUN_SCOPE, 'us'))?.isInvalidated
    ).toBe(false);
    // A new report, under the saved reform, opened at its user-report association
    expect(mockSaveReport).toHaveBeenCalledWith(
      mockReportStore,
      expect.objectContaining({
        countryId: SAVED_FAMILY.countryId,
        year: SAVED_HOUSEHOLD_YEAR,
        report: { reportId: SUBMITTED_REPORT_ID, runId: SUBMITTED_RUN_ID },
        name: SAVED_USER_REPORT.title,
        reformId: RUN_REFORM_ID,
        savedReportId: undefined,
      })
    );
    expect(push).toHaveBeenCalledWith(SAVED_USER_REPORT_PATH);
    // Build's draft is as it was, and the report's page does not clear it.
    expect(getDraftReform()).toEqual(draftBefore);
    clearDraftAfterRun(SAVED_USER_REPORT_ID);
    expect(getDraftReform()).toEqual(draftBefore);
  });

  test("given a saved household's run under a saved reform with nothing to run then it refuses, rather than file current law under it", async () => {
    // Given
    const push = vi.fn();
    const { result } = renderRun(push);

    // When
    await act(() =>
      result.current.run({
        savedHousehold: SAVED_FAMILY,
        year: Number(SAVED_HOUSEHOLD_YEAR),
        title: SAVED_USER_REPORT.title!,
        provisions: [],
        reformId: RUN_REFORM_ID,
      })
    );

    // Then
    expect(mockPrepare).not.toHaveBeenCalled();
    expect(mockSubmit).not.toHaveBeenCalled();
    expect(mockSaveReport).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(result.current.error).toBe('Could not start the report. Try again.');
  });

  test('given a dynamic then both sides of the household report run with it', async () => {
    // Given
    setDraftHousehold('us', PICKED_FAMILY);
    setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    mockPrepare.mockResolvedValue({
      reformPolicyId: PREPARED_REFORM_POLICY_ID,
      baselinePolicyId: null,
      dynamicId: PREPARED_DYNAMIC_ID,
      comparison: undefined,
      policies: [],
    });
    const { result } = renderRun();

    // When
    await act(() => result.current.run(runRequest(runDraft(), PREPARED_DYNAMIC_ID)));

    // Then
    expect(mockPrepare.mock.calls[0][0]).toEqual(
      expect.objectContaining({ dynamicId: PREPARED_DYNAMIC_ID })
    );
    expect(mockSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ dynamicId: PREPARED_DYNAMIC_ID }),
      SESSION_CLIENT
    );
  });

  describe('given a saved report to move', () => {
    const REPORT_CHANGES = { reformId: RUN_REFORM_ID };
    const pageKeys = {
      shared: [...savedReportQueryKeys.shared, 'us', SAVED_USER_REPORT_ID],
      record: [...savedReportQueryKeys.record, HOUSEHOLD_RUN_SCOPE, SAVED_USER_REPORT_ID],
    };

    beforeEach(() => {
      setDraftHousehold('us', PICKED_FAMILY);
      setDraftYear(Number(SAVED_HOUSEHOLD_YEAR));
    });

    const moveRequest = () => ({
      ...runRequest(runDraft()),
      savedReportId: SAVED_USER_REPORT_ID,
      savedReportChanges: REPORT_CHANGES,
    });

    test('then it is moved, what follows its move is written, and its page opens on the household report', async () => {
      // Given: the page was open on the report it named before
      const push = vi.fn();
      const { result, queryClient } = renderRun(push);
      queryClient.setQueryData(pageKeys.shared, { record: { reportId: 'the-economy-report' } });
      queryClient.setQueryData(pageKeys.record, { reportId: 'the-economy-report' });
      const pageKey = savedReportSessionKey({
        id: SAVED_USER_REPORT_ID,
        reportId: SUBMITTED_REPORT_ID,
      });
      sessionPageReruns.set(pageKey, { kind: 'failed', message: 'Lost.', force: false });
      const afterSavedReportMoved = vi.fn(async () => undefined);

      // When
      let link: string | null = null;
      await act(async () => {
        link = await result.current.run({ ...moveRequest(), afterSavedReportMoved });
      });

      // Then
      expect(link).toBe(SAVED_USER_REPORT_ID);
      expect(mockSaveReport).toHaveBeenCalledExactlyOnceWith(
        mockReportStore,
        expect.objectContaining({
          savedReportId: SAVED_USER_REPORT_ID,
          savedReportChanges: REPORT_CHANGES,
        })
      );
      expect(mockSaveReport.mock.invocationCallOrder[0]).toBeLessThan(
        afterSavedReportMoved.mock.invocationCallOrder[0]
      );
      expect(afterSavedReportMoved.mock.invocationCallOrder[0]).toBeLessThan(
        push.mock.invocationCallOrder[0]
      );
      expect(push).toHaveBeenCalledExactlyOnceWith(SAVED_USER_REPORT_PATH);
      expect(queryClient.getQueryData(pageKeys.shared)).toMatchObject({
        record: { reportId: SUBMITTED_REPORT_ID, reportRunId: SUBMITTED_RUN_ID },
      });
      expect(queryClient.getQueryData(pageKeys.record)).toEqual(SAVED_USER_REPORT);
      expect(sessionPageReruns.get(pageKey)).toBeUndefined();
      expect(result.current.isRunning).toBe(false);
    });

    test('then a failure of what follows the move opens nothing, but its page and the lists no longer hold the earlier report', async () => {
      // Given
      const push = vi.fn();
      const { result, queryClient } = renderRun(push);
      queryClient.setQueryData(pageKeys.shared, { record: { reportId: 'the-economy-report' } });
      queryClient.setQueryData(pageKeys.record, { reportId: 'the-economy-report' });
      queryClient.setQueryData(flagshipReportQueryKeys.all, []);
      const afterSavedReportMoved = vi.fn().mockRejectedValue(new Error('API v2 is unavailable'));

      // When
      await act(() => result.current.run({ ...moveRequest(), afterSavedReportMoved }));

      // Then
      expect(result.current.error).toBe('Could not start the report. Try again.');
      expect(push).not.toHaveBeenCalled();
      expect(queryClient.getQueryData(pageKeys.shared)).toMatchObject({
        record: { reportId: SUBMITTED_REPORT_ID, reportRunId: SUBMITTED_RUN_ID },
      });
      expect(queryClient.getQueryData(pageKeys.record)).toEqual(SAVED_USER_REPORT);
      expect(queryClient.getQueryState(flagshipReportQueryKeys.all)?.isInvalidated).toBe(true);
      // The draft wasn't handed over: pressing again still has it.
      clearDraftAfterRun(SAVED_USER_REPORT_ID);
      expect(getDraftReform()).not.toBeNull();
    });

    test("then a refused move gives the caller's message, nothing opens, and its page still holds the earlier report", async () => {
      // Given
      mockSaveReport.mockRejectedValue(new SavedReportMoveError(new Error('Refused')));
      const push = vi.fn();
      const { result, queryClient } = renderRun(push);
      const earlierReport = { reportId: 'the-economy-report' };
      queryClient.setQueryData(pageKeys.shared, { record: earlierReport });
      queryClient.setQueryData(pageKeys.record, earlierReport);
      const failureMessage = vi.fn((error: unknown) =>
        error instanceof SavedReportMoveError ? 'The report could not move.' : 'Something else.'
      );

      // When
      let link: string | null = 'not run';
      await act(async () => {
        link = await result.current.run({ ...moveRequest(), failureMessage });
      });

      // Then
      expect(link).toBeNull();
      expect(result.current.error).toBe('The report could not move.');
      expect(push).not.toHaveBeenCalled();
      expect(queryClient.getQueryData(pageKeys.shared)).toEqual({ record: earlierReport });
      expect(queryClient.getQueryData(pageKeys.record)).toEqual(earlierReport);
    });
  });
});
