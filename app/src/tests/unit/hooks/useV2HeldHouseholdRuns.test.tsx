import { act, renderHook, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useV2HeldHouseholdRuns } from '@/hooks/useV2HeldHouseholdRuns';
import { forgetReportPageSessions } from '@/libs/flagship/reportPageSession';

const SESSION_KEY = 'user-report-association';
const HOUSEHOLD_REPORT_ID = 'household-report';
const SAVED_HOUSEHOLD_RUN = 'household-run-1';
const NEW_HOUSEHOLD_RUN = 'household-run-2';
const LATER_HOUSEHOLD_RUN = 'household-run-3';
const EARLIER_REPORT_RUN = 'report-run-1';
const NEW_REPORT_RUN = 'report-run-2';
const LATER_REPORT_RUN = 'report-run-3';

/** The household on the report, at its saved run as the re-run started. */
const HOUSEHOLD_AT_START = { reportId: HOUSEHOLD_REPORT_ID, runId: SAVED_HOUSEHOLD_RUN };

/** The page's held household runs, saved with `saveHouseholdRuns`. */
function renderHeldRuns(
  saveHouseholdRuns: (runs: Record<string, string>) => Promise<boolean> = vi.fn(async () => true)
) {
  return renderHook(() => useV2HeldHouseholdRuns({ sessionKey: SESSION_KEY, saveHouseholdRuns }));
}

/** A save of household runs whose answer the test gives when it chooses. */
function pendingSave() {
  let answer: (saved: boolean) => void = () => undefined;
  const promise = new Promise<boolean>((resolve) => {
    answer = resolve;
  });
  return { promise, answer: (saved: boolean) => answer(saved) };
}

/** Lets a save's answer, and what follows it, reach the hook. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe('useV2HeldHouseholdRuns', () => {
  beforeEach(() => {
    forgetReportPageSessions();
  });

  test('given the households a re-run read as it started then a page opened again holds its runs with them', () => {
    // Given: the page that started the re-run read its households, then closed
    const firstVisit = renderHeldRuns();
    act(() => firstVisit.result.current.rememberRerunHouseholds([HOUSEHOLD_AT_START]));
    firstVisit.unmount();
    const page = renderHeldRuns();

    // When
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN }, NEW_REPORT_RUN)
    );

    // Then
    expect(page.result.current.held).toEqual([
      {
        reportRunId: NEW_REPORT_RUN,
        households: [HOUSEHOLD_AT_START],
        runs: { [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN },
      },
    ]);
  });

  test('given the held household runs are saved then they are no longer held', async () => {
    // Given
    const saveHouseholdRuns = vi.fn(async () => true);
    const page = renderHeldRuns(saveHouseholdRuns);
    act(() => page.result.current.rememberRerunHouseholds([HOUSEHOLD_AT_START]));
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN }, NEW_REPORT_RUN)
    );

    // When
    act(() => page.result.current.saveHeld(NEW_REPORT_RUN));
    await settle();

    // Then
    expect(saveHouseholdRuns).toHaveBeenCalledWith({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN });
    expect(page.result.current.held).toEqual([]);
  });

  test('given saving the held household runs fails then they stay held', async () => {
    // Given
    const saveHouseholdRuns = vi.fn(async () => false);
    const page = renderHeldRuns(saveHouseholdRuns);
    act(() => page.result.current.rememberRerunHouseholds([HOUSEHOLD_AT_START]));
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN }, NEW_REPORT_RUN)
    );

    // When
    act(() => page.result.current.saveHeld(NEW_REPORT_RUN));
    await settle();

    // Then
    expect(saveHouseholdRuns).toHaveBeenCalledTimes(1);
    expect(page.result.current.held.map((heldRuns) => heldRuns.reportRunId)).toEqual([
      NEW_REPORT_RUN,
    ]);
  });

  test('given saving the held household runs fails then they are marked not saved, and their report run is the one to save again', async () => {
    // Given
    const page = renderHeldRuns(vi.fn(async () => false));
    act(() => page.result.current.rememberRerunHouseholds([HOUSEHOLD_AT_START]));
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN }, NEW_REPORT_RUN)
    );

    // When
    act(() => page.result.current.saveHeld(NEW_REPORT_RUN));
    await settle();

    // Then
    expect(page.result.current.held.map((heldRuns) => heldRuns.saveFailed)).toEqual([true]);
    expect(page.result.current.failedReportRunId).toBe(NEW_REPORT_RUN);
  });

  test('given held household runs not saved and another run saved as current then they wait again and are not saved', async () => {
    // Given: the held runs' save failed
    const saveHouseholdRuns = vi.fn(async () => false);
    const page = renderHeldRuns(saveHouseholdRuns);
    act(() => page.result.current.rememberRerunHouseholds([HOUSEHOLD_AT_START]));
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN }, NEW_REPORT_RUN)
    );
    act(() => page.result.current.saveHeld(NEW_REPORT_RUN));
    await settle();
    expect(page.result.current.failedReportRunId).toBe(NEW_REPORT_RUN);

    // When: the owner shows an earlier run on the link
    act(() => page.result.current.saveHeld(EARLIER_REPORT_RUN));
    await settle();

    // Then
    expect(page.result.current.failedReportRunId).toBeNull();
    expect(page.result.current.held.map((heldRuns) => heldRuns.saveFailed)).toEqual([false]);
    expect(saveHouseholdRuns).toHaveBeenCalledTimes(1);
  });

  test('given a second held run saved while the first one’s household runs still save then its household runs save once the first’s have', async () => {
    // Given: two re-runs' household runs held
    const firstSave = pendingSave();
    const secondSave = pendingSave();
    const saveHouseholdRuns = vi
      .fn<(runs: Record<string, string>) => Promise<boolean>>()
      .mockReturnValueOnce(firstSave.promise)
      .mockReturnValueOnce(secondSave.promise);
    const page = renderHeldRuns(saveHouseholdRuns);
    act(() => page.result.current.rememberRerunHouseholds([HOUSEHOLD_AT_START]));
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: NEW_HOUSEHOLD_RUN }, NEW_REPORT_RUN)
    );
    act(() =>
      page.result.current.hold({ [HOUSEHOLD_REPORT_ID]: LATER_HOUSEHOLD_RUN }, LATER_REPORT_RUN)
    );

    // When
    act(() => page.result.current.saveHeld(NEW_REPORT_RUN));
    act(() => page.result.current.saveHeld(LATER_REPORT_RUN));
    await settle();

    // Then
    expect(saveHouseholdRuns).toHaveBeenCalledTimes(1);

    // When
    await act(async () => {
      firstSave.answer(true);
    });

    // Then
    await waitFor(() => expect(saveHouseholdRuns).toHaveBeenCalledTimes(2));
    expect(saveHouseholdRuns).toHaveBeenLastCalledWith({
      [HOUSEHOLD_REPORT_ID]: LATER_HOUSEHOLD_RUN,
    });
    secondSave.answer(true);
    await settle();
  });
});
