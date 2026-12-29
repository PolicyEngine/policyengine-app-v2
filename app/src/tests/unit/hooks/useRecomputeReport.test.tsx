import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { Provider as ReduxProvider } from 'react-redux';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ReportNotFoundError } from '@/api/flagshipReportStore';
import { V2ApiError } from '@/api/v2UserClient';
import { CountryProvider } from '@/contexts/CountryContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
import { useRecomputeReport, type RecomputeRequest } from '@/hooks/useRecomputeReport';
import {
  clearDraftAfterRun,
  clearDraftReform,
  getDraftReform,
  loadProvisionsIntoDraft,
  setDraftHousehold,
} from '@/libs/draftReform';
import type { ReportToChange } from '@/libs/flagship/reportToChange';
import { SavedReportMoveError } from '@/libs/flagship/runReport';
import { store } from '@/store';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  FLAT_CTC_PROVISION,
  OTHER_REPORT_RECORD,
  OWN_REPORT_TITLE,
  RENAMED_REPORT_TITLE,
} from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import {
  CHANGED_PARAMETERS,
  CHANGED_PROVISION,
  CHANGED_REPORT_RECORD,
  COMPARED_REPORT_RECORD,
  CREDIT_MAXIMUM_PATH,
  HOUSEHOLD_COPY_REFUSALS,
  HOUSEHOLD_KIND_REFUSAL,
  MATCHING_REFORM,
  MATCHING_REFORM_ID,
  NEW_REFORM_ID,
  NEW_REPORT_LINK,
  NO_REPORT_REFUSAL,
  PUBLISHED_REFUSAL,
  REFORM_EDITED_SINCE,
  REFORM_WITH_CURRENT_LAW_VALUE,
  REPORT_REFORM,
  REPORT_REFORM_ID,
  REPORT_REFORM_NAME,
  REPORT_TO_CHANGE,
  SAME_REFORM_REPORT_RECORD,
  seedCreditMaximumMetadata,
} from '@/tests/fixtures/hooks/useRecomputeReportMocks';
import { PICKED_FAMILY } from '@/tests/fixtures/libs/draftReformHouseholdMocks';

const mockRunFlagshipReport = vi.fn();
vi.mock('@/libs/flagship/runReport', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/runReport')>()),
  runFlagshipReport: (...args: unknown[]) => mockRunFlagshipReport(...args),
}));

const mockHouseholdRun = vi.hoisted(() => ({
  run: vi.fn(),
  isRunning: false,
  error: null as string | null,
}));
vi.mock('@/hooks/useRunHouseholdReport', () => ({
  useRunHouseholdReport: () => mockHouseholdRun,
}));

const mockReformStore = vi.hoisted(() => ({
  findMine: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));
const mockReportStore = vi.hoisted(() => ({
  findMine: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
}));
vi.mock('@/hooks/useFlagshipStores', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipStores')>()),
  useReformStore: () => mockReformStore,
  useFlagshipReportStore: () => ({ store: mockReportStore, isAccount: true, scope: 'test' }),
}));

const mockLoadParameters = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useLoadV3Parameters: () => mockLoadParameters,
}));

/** The owner's change of the credit's value, with nothing else changed. */
const VALUE_CHANGE: RecomputeRequest = {
  provisions: [CHANGED_PROVISION],
  parameters: CHANGED_PARAMETERS,
  year: 2026,
  dynamics: [],
  name: null,
  valuesChanged: true,
};

/** The owner puts every value of a household report back to current law. */
const BACK_TO_CURRENT_LAW: RecomputeRequest = {
  ...VALUE_CHANGE,
  provisions: [],
  parameters: [],
  baselineReformId: null,
};

/** The same report's changes over two years: no value changes. */
const YEARS_CHANGE: RecomputeRequest = {
  ...VALUE_CHANGE,
  provisions: [FLAT_CTC_PROVISION],
  parameters: REPORT_REFORM.parameters,
  windowYears: 2,
  valuesChanged: false,
};

function renderRecompute() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const push = vi.fn();
  const wrapper = ({ children }: { children: React.ReactNode }) => (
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
  return { push, ...renderHook(() => useRecomputeReport(), { wrapper }) };
}

/** What the hook asked runFlagshipReport for, on its nth run. */
const runArguments = (run = 0) => mockRunFlagshipReport.mock.calls[run][0];

/** What the hook asked the household run for. */
const householdRunArguments = () => mockHouseholdRun.run.mock.calls[0][0];

/** Build's draft of the report, on a household. */
const householdDraft = () => {
  loadProvisionsIntoDraft('us', [FLAT_CTC_PROVISION], { report: REPORT_TO_CHANGE });
  setDraftHousehold('us', PICKED_FAMILY);
  return getDraftReform()!;
};

/** API v2 refuses the association's change, after it accepted the new report. */
const refuseTheMove = (status: number, message: string) =>
  mockRunFlagshipReport.mockRejectedValue(
    new SavedReportMoveError(new V2ApiError(status, message))
  );

describe('useRecomputeReport', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearDraftReform();
    seedDeductionMetadata();
    // Every parameter is in the store.
    mockLoadParameters.mockReturnValue(null);
    mockRunFlagshipReport.mockImplementation(async ({ savedReportId }) =>
      savedReportId ? savedReportId : NEW_REPORT_LINK
    );
    mockHouseholdRun.error = null;
    mockHouseholdRun.run.mockResolvedValue(REPORT_TO_CHANGE.link);
    mockReformStore.findMine.mockResolvedValue([REPORT_REFORM]);
    mockReformStore.create.mockImplementation(async (reform) => ({
      ...reform,
      id: NEW_REFORM_ID,
      v2PolicyId: null,
    }));
    mockReformStore.update.mockResolvedValue(REPORT_REFORM);
    mockReportStore.findMine.mockResolvedValue([CHANGED_REPORT_RECORD, OTHER_REPORT_RECORD]);
  });

  describe('given a change of the same report', () => {
    test('given no other report names the saved reform then it takes the new values and keeps its ID, name and date', async () => {
      // Given
      const { result, push } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...VALUE_CHANGE,
          report: REPORT_TO_CHANGE,
          currentLink: REPORT_TO_CHANGE.link,
        })
      );

      // Then: the report moves first, still filed under the same reform
      expect(runArguments()).toMatchObject({
        savedReportId: REPORT_TO_CHANGE.id,
        provisions: [CHANGED_PROVISION],
        savedReportChanges: { reformId: REPORT_REFORM_ID },
      });
      // and then only the reform's values change: no name and no new reform
      expect(mockReformStore.update).toHaveBeenCalledExactlyOnceWith(REPORT_REFORM_ID, {
        parameters: CHANGED_PARAMETERS,
      });
      expect(mockReformStore.create).not.toHaveBeenCalled();
      expect(mockRunFlagshipReport.mock.invocationCallOrder[0]).toBeLessThan(
        mockReformStore.update.mock.invocationCallOrder[0]
      );
      expect(push).not.toHaveBeenCalled();
      expect(result.current.error).toBeNull();
    });

    // An archived report still runs the saved reform's values from its link,
    // so it counts as using the reform, though no list shows it.
    test.each([
      ['as its reform', SAME_REFORM_REPORT_RECORD],
      ['as its comparison', COMPARED_REPORT_RECORD],
      ['as its reform, archived', { ...SAME_REFORM_REPORT_RECORD, archived: true }],
      ['as its comparison, archived', { ...COMPARED_REPORT_RECORD, archived: true }],
    ])(
      'given another report names it %s then it stays and this report names another reform',
      async (_use, otherReport) => {
        // Given
        mockReportStore.findMine.mockResolvedValue([CHANGED_REPORT_RECORD, otherReport]);
        const { result } = renderRecompute();

        // When
        await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

        // Then: a reform with the new values, made before the report names it
        expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({
            countryId: 'us',
            label: `${REPORT_REFORM_NAME} (adjusted)`,
            parameters: CHANGED_PARAMETERS,
          })
        );
        expect(runArguments().savedReportChanges).toEqual({ reformId: NEW_REFORM_ID });
        expect(mockReformStore.create.mock.invocationCallOrder[0]).toBeLessThan(
          mockRunFlagshipReport.mock.invocationCallOrder[0]
        );
        expect(mockReformStore.update).not.toHaveBeenCalled();
      }
    );

    test('given another report names it and a saved reform has the new values then the report names that one', async () => {
      // Given
      mockReportStore.findMine.mockResolvedValue([
        CHANGED_REPORT_RECORD,
        SAME_REFORM_REPORT_RECORD,
      ]);
      mockReformStore.findMine.mockResolvedValue([REPORT_REFORM, MATCHING_REFORM]);
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(runArguments().savedReportChanges).toEqual({ reformId: MATCHING_REFORM_ID });
      expect(mockReformStore.create).not.toHaveBeenCalled();
      expect(mockReformStore.update).not.toHaveBeenCalled();
    });

    test('given the saved reform was edited after the report ran then the edit stays and the report names a new reform', async () => {
      // Given: no other report names it
      mockReformStore.findMine.mockResolvedValue([REFORM_EDITED_SINCE]);
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(mockReformStore.update).not.toHaveBeenCalled();
      expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          label: `${REPORT_REFORM_NAME} (adjusted)`,
          parameters: CHANGED_PARAMETERS,
        })
      );
      expect(runArguments().savedReportChanges).toEqual({ reformId: NEW_REFORM_ID });
    });

    test("given the saved reform also holds a value of current law, which the page hadn't loaded, then it takes the new values", async () => {
      // Given: the owner set it back to current law, so the report no longer runs it
      mockReformStore.findMine.mockResolvedValue([REFORM_WITH_CURRENT_LAW_VALUE]);
      mockLoadParameters.mockImplementation(async () => seedCreditMaximumMetadata());
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(mockLoadParameters).toHaveBeenCalledWith(
        REFORM_WITH_CURRENT_LAW_VALUE.parameters.map(({ name }) => name)
      );
      expect(mockReformStore.update).toHaveBeenCalledExactlyOnceWith(REPORT_REFORM_ID, {
        parameters: CHANGED_PARAMETERS,
      });
      expect(mockReformStore.create).not.toHaveBeenCalled();
    });

    test('given the saved reform also holds a parameter the model no longer has then it takes the new values', async () => {
      // Given: the report was transferred without it, which leaves the reform as it was
      mockReformStore.findMine.mockResolvedValue([REFORM_EDITED_SINCE]);
      const state = store.getState();
      const { result } = renderRecompute();
      const getState = vi.spyOn(store, 'getState').mockReturnValue({
        ...state,
        metadata: { ...state.metadata, v2MissingParameterNames: [CREDIT_MAXIMUM_PATH] },
      });

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));
      getState.mockRestore();

      // Then
      expect(mockReformStore.update).toHaveBeenCalledExactlyOnceWith(REPORT_REFORM_ID, {
        parameters: CHANGED_PARAMETERS,
      });
      expect(mockReformStore.create).not.toHaveBeenCalled();
    });

    test("given the saved reform's values can't be read then nothing is written, and pressing again finishes it", async () => {
      // Given
      mockReformStore.findMine.mockResolvedValueOnce([
        { ...REPORT_REFORM, parameters: [], parametersUnavailable: true },
      ]);
      const { result } = renderRecompute();
      const change = { ...VALUE_CHANGE, report: REPORT_TO_CHANGE };

      // When
      await act(() => result.current.recompute(change));

      // Then
      expect(result.current.error).toBe('Could not update the report. Try again.');
      expect(mockRunFlagshipReport).not.toHaveBeenCalled();
      expect(mockReformStore.create).not.toHaveBeenCalled();

      await act(() => result.current.recompute(change));
      expect(result.current.error).toBeNull();
      expect(mockReformStore.update).toHaveBeenCalledExactlyOnceWith(REPORT_REFORM_ID, {
        parameters: CHANGED_PARAMETERS,
      });
    });

    test('given the saved reform already has the new values then the report keeps it and no reform is written', async () => {
      // Given: another report names it too, and another reform has the same values
      mockReformStore.findMine.mockResolvedValue([
        MATCHING_REFORM,
        { ...REPORT_REFORM, parameters: CHANGED_PARAMETERS },
      ]);
      mockReportStore.findMine.mockResolvedValue([
        CHANGED_REPORT_RECORD,
        SAME_REFORM_REPORT_RECORD,
      ]);
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(runArguments().savedReportChanges).toEqual({ reformId: REPORT_REFORM_ID });
      expect(mockReformStore.update).not.toHaveBeenCalled();
      expect(mockReformStore.create).not.toHaveBeenCalled();
    });

    test.each([
      ["with the report's values", REPORT_REFORM.parameters],
      ['with the new values', CHANGED_PARAMETERS],
    ])(
      'given the saved reform was archived %s then it stays as it is and the report names a new reform',
      async (_values, parameters) => {
        // Given: no other report names it
        mockReformStore.findMine.mockResolvedValue([
          { ...REPORT_REFORM, parameters, archived: true },
        ]);
        const { result } = renderRecompute();

        // When
        await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

        // Then
        expect(mockReformStore.update).not.toHaveBeenCalled();
        expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
          expect.objectContaining({ parameters: CHANGED_PARAMETERS })
        );
        expect(runArguments().savedReportChanges).toEqual({ reformId: NEW_REFORM_ID });
      }
    );

    test('given a run from the draft then the page of its report clears that draft', async () => {
      // Given
      loadProvisionsIntoDraft('us', [FLAT_CTC_PROVISION], { report: REPORT_TO_CHANGE });
      const { result } = renderRecompute();
      await act(() =>
        result.current.recompute({
          ...VALUE_CHANGE,
          report: REPORT_TO_CHANGE,
          fromDraft: true,
          draftStartedAt: getDraftReform()?.startedAt,
        })
      );
      expect(getDraftReform()).not.toBeNull();

      // When
      act(() => clearDraftAfterRun(REPORT_TO_CHANGE.link));

      // Then
      expect(getDraftReform()).toBeNull();
    });

    test('given a draft of the same report left in Build then the draft compares with the changed report', async () => {
      // Given: Build holds the report as it was before this change
      loadProvisionsIntoDraft('us', [FLAT_CTC_PROVISION], { report: REPORT_TO_CHANGE });
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...VALUE_CHANGE,
          region: 'state/ca',
          name: RENAMED_REPORT_TITLE,
          report: REPORT_TO_CHANGE,
        })
      );

      // Then: what it was opened with is the report as it is now, and its own changes stay
      expect(getDraftReform()?.report).toEqual({
        ...REPORT_TO_CHANGE,
        name: RENAMED_REPORT_TITLE,
        region: 'state/ca',
        parameters: CHANGED_PARAMETERS,
      });
      expect(getDraftReform()?.provisions).toEqual([FLAT_CTC_PROVISION]);
    });

    test('given only the years or the population change then no reform is written', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...YEARS_CHANGE, report: REPORT_TO_CHANGE }));
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          windowYears: undefined,
          region: 'state/ca',
          report: REPORT_TO_CHANGE,
        })
      );

      // Then: the report keeps its name and its reform
      expect(runArguments(0)).toMatchObject({ windowYears: 2, savedReportChanges: {} });
      expect(runArguments(1)).toMatchObject({ region: 'state/ca', savedReportChanges: {} });
      expect(mockReformStore.update).not.toHaveBeenCalled();
      expect(mockReformStore.create).not.toHaveBeenCalled();
    });

    test('given a typed name then the report takes it with the change', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          name: RENAMED_REPORT_TITLE,
          report: REPORT_TO_CHANGE,
        })
      );

      // Then
      expect(runArguments().savedReportChanges).toEqual({ title: RENAMED_REPORT_TITLE });
    });

    test('given a comparison chosen in Build then the report names it, or none for current law', async () => {
      // Given
      const { result } = renderRecompute();
      const comparison = { reformId: MATCHING_REFORM_ID, label: 'Credit of $3,000' };

      // When
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          baseline: comparison,
          baselineReformId: MATCHING_REFORM_ID,
          report: REPORT_TO_CHANGE,
        })
      );
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          baselineReformId: null,
          report: REPORT_TO_CHANGE,
        })
      );

      // Then
      expect(runArguments(0)).toMatchObject({
        baseline: comparison,
        savedReportChanges: { baselineReformId: MATCHING_REFORM_ID },
      });
      expect(runArguments(1).savedReportChanges).toEqual({ baselineReformId: null });
    });

    test('given a report of one policy, whose reform its record keeps as the comparison, then a change files it under that reform', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          baselineReformId: null,
          report: { ...REPORT_TO_CHANGE, reformStoredAsComparison: true },
        })
      );

      // Then
      expect(runArguments().savedReportChanges).toEqual({
        reformId: REPORT_REFORM_ID,
        baselineReformId: null,
      });
      expect(mockReformStore.update).not.toHaveBeenCalled();
      expect(mockReformStore.create).not.toHaveBeenCalled();
    });

    test('given a report of one policy whose saved reform was deleted meanwhile then a change names no reform', async () => {
      // Given
      mockReformStore.findMine.mockResolvedValue([MATCHING_REFORM]);
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          baselineReformId: null,
          report: { ...REPORT_TO_CHANGE, reformStoredAsComparison: true },
        })
      );

      // Then: API v2 refuses an update that names a reform its owner doesn't have
      expect(runArguments().savedReportChanges).toEqual({
        reformId: null,
        baselineReformId: null,
      });
    });

    test("given the association's change is refused then the saved reform stays as it was", async () => {
      // Given
      refuseTheMove(503, 'The database is unavailable.');
      const { result, push } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(mockReformStore.update).not.toHaveBeenCalled();
      expect(result.current.error).toBe('Could not update the report. Try again.');
      expect(result.current.working).toBeNull();
      expect(push).not.toHaveBeenCalled();
    });

    test("given the reform's change fails after the association moved then pressing again finishes it", async () => {
      // Given
      mockReformStore.update.mockRejectedValueOnce(
        new V2ApiError(503, 'The database is unavailable.')
      );
      const { result } = renderRecompute();
      const change = { ...VALUE_CHANGE, report: REPORT_TO_CHANGE };
      await act(() => result.current.recompute(change));
      expect(result.current.error).toBe('Could not update the report. Try again.');

      // When
      await act(() => result.current.recompute(change));

      // Then: the same change of the association, and the reform's change
      expect(runArguments(1)).toEqual(
        expect.objectContaining({
          savedReportId: REPORT_TO_CHANGE.id,
          savedReportChanges: runArguments(0).savedReportChanges,
        })
      );
      expect(mockReformStore.update).toHaveBeenCalledTimes(2);
      expect(result.current.error).toBeNull();
    });

    test('given the saved reform is archived while the report is calculated then pressing again names a new reform', async () => {
      // Given: listed when the change starts, archived by the time its new values arrive
      const archivedReform = { ...REPORT_REFORM, parameters: CHANGED_PARAMETERS, archived: true };
      mockReformStore.update.mockImplementation(async () => {
        mockReformStore.findMine.mockResolvedValue([archivedReform]);
        return archivedReform;
      });
      const { result } = renderRecompute();
      const change = { ...VALUE_CHANGE, report: REPORT_TO_CHANGE };
      await act(() => result.current.recompute(change));
      expect(result.current.error).toBe('Could not update the report. Try again.');

      // When
      await act(() => result.current.recompute(change));

      // Then
      expect(mockReformStore.update).toHaveBeenCalledTimes(1);
      expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ parameters: CHANGED_PARAMETERS })
      );
      expect(runArguments(1).savedReportChanges).toEqual({ reformId: NEW_REFORM_ID });
      expect(result.current.error).toBeNull();
    });

    test.each([
      [
        '409 for a published report',
        409,
        PUBLISHED_REFUSAL,
        'Take down the public page to change this report.',
      ],
      [
        '409 for a report with households',
        409,
        HOUSEHOLD_KIND_REFUSAL,
        "This report has households, so it can't become a household report. Create a new report instead.",
      ],
      ['404', 404, NO_REPORT_REFUSAL, 'This report no longer exists. Create a new report instead.'],
      [
        'any other 409',
        409,
        'The association was changed while the household moved.',
        'Could not update the report. Try again.',
      ],
    ])('given %s then it has its own message', async (_refusal, status, refusal, message) => {
      // Given
      refuseTheMove(status, refusal);
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(result.current.error).toBe(message);
    });

    test.each(Object.entries(HOUSEHOLD_COPY_REFUSALS))(
      "given 422 for a household that can't be copied (%s) then the message names the report's new first year",
      async (_reason, refusal) => {
        // Given
        refuseTheMove(422, refusal);
        const { result } = renderRecompute();

        // When
        await act(() =>
          result.current.recompute({
            ...VALUE_CHANGE,
            year: 2027,
            windowYears: 3,
            report: REPORT_TO_CHANGE,
          })
        );

        // Then
        expect(result.current.error).toBe(
          "A household on this report can't be copied into 2027. Create a new report instead."
        );
      }
    );

    test('given 422 for anything else then the message does not blame a household', async () => {
      // Given
      refuseTheMove(422, 'The simulation service cannot run this household report.');
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(result.current.error).toBe('Could not update the report. Try again.');
    });

    test('given a report deleted from this browser meanwhile then the message says it no longer exists', async () => {
      // Given
      mockRunFlagshipReport.mockRejectedValue(new SavedReportMoveError(new ReportNotFoundError()));
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(result.current.error).toBe(
        'This report no longer exists. Create a new report instead.'
      );
    });

    test('given a policy API v2 cannot find then the message does not say the report is gone', async () => {
      // Given: the 404 is the submission's, not the association's
      mockRunFlagshipReport.mockRejectedValue(new V2ApiError(404, 'Policy not found'));
      const { result } = renderRecompute();

      // When
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));

      // Then
      expect(result.current.error).toBe('Could not update the report. Try again.');
    });
  });

  describe('given every value put back to current law', () => {
    test('then the same report runs current law alone, names no saved reform, and its earlier one stays as it was', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...BACK_TO_CURRENT_LAW,
          householdDraft: householdDraft(),
          report: REPORT_TO_CHANGE,
        })
      );

      // Then
      expect(householdRunArguments()).toMatchObject({
        savedReportId: REPORT_TO_CHANGE.id,
        provisions: [],
        reformId: null,
        savedReportChanges: { reformId: null, baselineReformId: null },
      });
      expect(mockReformStore.create).not.toHaveBeenCalled();
      expect(mockReformStore.update).not.toHaveBeenCalled();
    });

    test('then a draft of that report left in Build knows it names no saved reform', async () => {
      // Given
      loadProvisionsIntoDraft('us', [], { label: OWN_REPORT_TITLE, report: REPORT_TO_CHANGE });
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...BACK_TO_CURRENT_LAW,
          householdDraft: householdDraft(),
          report: REPORT_TO_CHANGE,
        })
      );

      // Then
      expect(getDraftReform()?.report).toMatchObject({
        id: REPORT_TO_CHANGE.id,
        reformId: null,
        parameters: [],
      });
    });

    test("then a report whose archived reform's values match current law since names no saved reform either", async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...BACK_TO_CURRENT_LAW,
          householdDraft: householdDraft(),
          valuesChanged: false,
          report: REPORT_TO_CHANGE,
        })
      );

      // Then
      expect(householdRunArguments()).toMatchObject({
        provisions: [],
        reformId: null,
        savedReportChanges: { reformId: null },
      });
    });

    test('then a new report runs current law alone, and no reform is saved', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({
          ...BACK_TO_CURRENT_LAW,
          householdDraft: householdDraft(),
          title: OWN_REPORT_TITLE,
          sourceNote: '',
        })
      );

      // Then
      expect(householdRunArguments()).toMatchObject({
        title: `${OWN_REPORT_TITLE} (adjusted)`,
        provisions: [],
        reformId: null,
      });
      expect(householdRunArguments().savedReportId).toBeUndefined();
      expect(mockReformStore.create).not.toHaveBeenCalled();
    });
  });

  describe('given a report whose name the app gave', () => {
    /** The person's own report of current law alone. */
    const CURRENT_LAW_REPORT: ReportToChange = {
      ...REPORT_TO_CHANGE,
      name: 'Current law',
      reformId: null,
      parameters: [],
    };
    /** The person's reports, the one to change being stored under this name. */
    const storeReportNamed = (title: string) =>
      mockReportStore.findMine.mockResolvedValue([
        { ...CHANGED_REPORT_RECORD, title },
        OTHER_REPORT_RECORD,
      ]);

    test('then "Current law" becomes "Untitled reform" once the report runs a reform, whose saved reform has no name', async () => {
      // Given
      storeReportNamed('Current law');
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...VALUE_CHANGE,
          householdDraft: householdDraft(),
          report: CURRENT_LAW_REPORT,
        })
      );

      // Then
      expect(householdRunArguments()).toMatchObject({
        title: 'Untitled reform',
        savedReportChanges: { title: 'Untitled reform', reformId: NEW_REFORM_ID },
      });
      expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ label: null })
      );
    });

    test('then "Untitled reform" becomes "Current law" once the report runs current law alone', async () => {
      // Given
      storeReportNamed('Untitled reform');
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...BACK_TO_CURRENT_LAW,
          householdDraft: householdDraft(),
          report: { ...REPORT_TO_CHANGE, name: 'Untitled reform' },
        })
      );

      // Then
      expect(householdRunArguments()).toMatchObject({
        title: 'Current law',
        savedReportChanges: { title: 'Current law', reformId: null },
      });
    });

    test.each([
      ['Untitled reform', true],
      ['Current law', false],
    ])(
      'then a new report of current law alone made from "%s" is called "Current law"',
      async (title, ranReform) => {
        // Given
        const { result } = renderRecompute();

        // When
        await act(() =>
          result.current.createReport({
            ...BACK_TO_CURRENT_LAW,
            householdDraft: householdDraft(),
            regionChanged: true,
            title,
            ranReform,
            sourceNote: '',
          })
        );

        // Then
        expect(householdRunArguments().title).toBe('Current law');
      }
    );

    test('then a new report of a reform made from "Current law" is called "Untitled reform", and its saved reform has no name', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({
          ...VALUE_CHANGE,
          householdDraft: householdDraft(),
          title: 'Current law',
          ranReform: false,
          sourceNote: '',
        })
      );

      // Then
      expect(householdRunArguments().title).toBe('Untitled reform');
      expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ label: null })
      );
    });

    test('then a name the person has given the report since the draft was opened stays', async () => {
      // Given
      storeReportNamed('Utah today');
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...VALUE_CHANGE,
          householdDraft: householdDraft(),
          report: CURRENT_LAW_REPORT,
        })
      );

      // Then
      expect(householdRunArguments().savedReportChanges).toEqual({ reformId: NEW_REFORM_ID });
    });
  });

  describe('given a report of a reform that the person named "Current law"', () => {
    test('then a change of its years keeps the name', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...YEARS_CHANGE,
          householdDraft: householdDraft(),
          report: { ...REPORT_TO_CHANGE, name: 'Current law' },
        })
      );

      // Then
      expect(householdRunArguments().title).toBe('Current law');
      expect(householdRunArguments().savedReportChanges).not.toHaveProperty('title');
    });

    test('then a new report made from it takes the name, as from any other', async () => {
      // Given
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({
          ...VALUE_CHANGE,
          householdDraft: householdDraft(),
          title: 'Current law',
          ranReform: true,
          sourceNote: '',
        })
      );

      // Then
      expect(householdRunArguments().title).toBe('Current law (adjusted)');
      expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ label: 'Current law (adjusted)' })
      );
    });
  });

  describe('given a new report', () => {
    test('then it is created under its own reform and name, and the first report and its reform stay as they are', async () => {
      // Given
      const { result, push } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({ ...VALUE_CHANGE, title: OWN_REPORT_TITLE, sourceNote: '' })
      );

      // Then
      expect(runArguments()).toMatchObject({
        title: `${OWN_REPORT_TITLE} (adjusted)`,
        reformId: NEW_REFORM_ID,
      });
      expect(runArguments().savedReportId).toBeUndefined();
      expect(mockReformStore.update).not.toHaveBeenCalled();
      expect(mockReportStore.update).not.toHaveBeenCalled();
      expect(push).toHaveBeenCalledWith(`/us/report/${NEW_REPORT_LINK}`);
    });

    test('given only an archived reform has the new values then it is not used, and a new reform is saved', async () => {
      // Given
      mockReformStore.findMine.mockResolvedValue([
        REPORT_REFORM,
        { ...MATCHING_REFORM, archived: true },
      ]);
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({ ...VALUE_CHANGE, title: OWN_REPORT_TITLE, sourceNote: '' })
      );

      // Then
      expect(mockReformStore.create).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ parameters: CHANGED_PARAMETERS })
      );
      expect(runArguments().reformId).toBe(NEW_REFORM_ID);
    });

    test('given it cannot start then the message says so', async () => {
      // Given
      mockRunFlagshipReport.mockRejectedValue(new V2ApiError(503, 'Unavailable'));
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({ ...VALUE_CHANGE, title: OWN_REPORT_TITLE, sourceNote: '' })
      );

      // Then
      expect(result.current.error).toBe('Could not start the report. Try again.');
    });
  });

  describe("given a draft's household to calculate", () => {
    /** The draft Build runs: the report's changes, on the saved family. */
    test('then a change of the report moves it onto a household report, not a society-wide one', async () => {
      // Given
      mockHouseholdRun.run.mockImplementation(async ({ afterSavedReportMoved }) => {
        await afterSavedReportMoved?.();
        return REPORT_TO_CHANGE.link;
      });
      const draft = householdDraft();
      const { result } = renderRecompute();

      // When
      let link: string | null = null;
      await act(async () => {
        link = await result.current.recompute({
          ...VALUE_CHANGE,
          householdDraft: draft,
          report: REPORT_TO_CHANGE,
        });
      });

      // Then
      expect(link).toBe(REPORT_TO_CHANGE.link);
      expect(mockRunFlagshipReport).not.toHaveBeenCalled();
      expect(mockHouseholdRun.run).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          draft,
          title: OWN_REPORT_TITLE,
          provisions: [CHANGED_PROVISION],
          savedReportId: REPORT_TO_CHANGE.id,
          savedReportChanges: { reformId: REPORT_REFORM_ID },
        })
      );
      expect(mockReformStore.update).toHaveBeenCalledExactlyOnceWith(REPORT_REFORM_ID, {
        parameters: CHANGED_PARAMETERS,
      });
    });

    test('then a draft of the same report left in Build knows the household it now runs on', async () => {
      // Given
      mockHouseholdRun.run.mockResolvedValue(REPORT_TO_CHANGE.link);
      const draft = householdDraft();
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.recompute({
          ...VALUE_CHANGE,
          householdDraft: draft,
          report: REPORT_TO_CHANGE,
        })
      );

      // Then
      expect(getDraftReform()?.report?.household).toEqual(draft.population?.household);
    });

    test('then a new report is a household report of its own', async () => {
      // Given
      mockHouseholdRun.run.mockResolvedValue(NEW_REPORT_LINK);
      const draft = householdDraft();
      const { result } = renderRecompute();

      // When
      await act(() =>
        result.current.createReport({
          ...VALUE_CHANGE,
          householdDraft: draft,
          title: OWN_REPORT_TITLE,
          sourceNote: '',
        })
      );

      // Then
      expect(mockRunFlagshipReport).not.toHaveBeenCalled();
      expect(mockHouseholdRun.run).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          draft,
          title: `${OWN_REPORT_TITLE} (adjusted)`,
          reformId: NEW_REFORM_ID,
        })
      );
      expect(mockHouseholdRun.run.mock.calls[0][0].savedReportId).toBeUndefined();
      expect(mockReformStore.update).not.toHaveBeenCalled();
    });

    test("then the household run's error shows, and not one of an earlier society-wide run", async () => {
      // Given
      mockRunFlagshipReport.mockRejectedValue(new V2ApiError(503, 'Unavailable'));
      mockHouseholdRun.run.mockResolvedValue(null);
      const draft = householdDraft();
      const { result, rerender } = renderRecompute();
      await act(() => result.current.recompute({ ...VALUE_CHANGE, report: REPORT_TO_CHANGE }));
      expect(result.current.error).toBe('Could not update the report. Try again.');

      // When
      const change = { ...VALUE_CHANGE, householdDraft: draft, report: REPORT_TO_CHANGE };
      await act(() => result.current.recompute(change));

      // Then
      expect(result.current.error).toBeNull();
      mockHouseholdRun.error = 'The household report could not start.';
      rerender();
      expect(result.current.error).toBe('The household report could not start.');
    });
  });
});
