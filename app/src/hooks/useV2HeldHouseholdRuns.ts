import { useCallback, useRef, useState } from 'react';
import type { HeldHouseholdRuns, HouseholdAtRun } from '@/libs/flagship/reportHouseholdRunMoves';
import { sessionRerunHouseholds } from '@/libs/flagship/reportPageSession';

export interface UseV2HeldHouseholdRunsInput {
  /**
   * The page's saved report with the report it names
   * (savedReportSessionKey), by which this session keeps what its re-runs
   * read; none before it is known.
   */
  sessionKey: string | undefined;
  /**
   * Saves household runs, by household report ID, as the households'
   * current runs; resolves true once every one is saved.
   */
  saveHouseholdRuns: (runs: Record<string, string>) => Promise<boolean>;
}

export interface V2HeldHouseholdRuns {
  /** The household runs held, unsaved, by the report's new run from the same re-run. */
  held: readonly HeldHouseholdRuns[];
  /** Keeps the households a re-run read as it started, at their saved runs then. */
  rememberRerunHouseholds: (households: readonly HouseholdAtRun[]) => void;
  /** Holds a succeeded re-run's household runs with the report's new run from it. */
  hold: (runs: Record<string, string>, reportRunId: string) => void;
  /** Saves the household runs held with a report run, once that run is saved as current. */
  saveHeld: (reportRunId: string) => void;
  /**
   * The report run, saved as current and still the last one saved, whose
   * held household runs could not all be saved; the households' failure
   * notice saves them again with `saveHeld`.
   */
  failedReportRunId: string | null;
}

/**
 * For a saved report whose owner chooses its current run: each re-run's
 * new household runs, held unsaved with the report's new run from the same
 * re-run until that run is saved as current, and then saved as the
 * households' current runs (Anthony's decision of 2026-12-11).
 *
 * The households a re-run read as it started are kept for this session by
 * the page's saved report, so a page opened again while the re-run
 * calculates holds its runs with them. Held runs are saved one re-run at a
 * time, in the order their report runs were saved, so the last one saved
 * is the one the households keep. Runs whose save failed stay held, marked
 * not saved: the Household tab shows the households' saved runs at every
 * economy run, and the households' failure notice saves them again
 * (`failedReportRunId`). Once another run is saved as current, they wait
 * again, unmarked, as the link no longer shows the report run they go
 * with.
 */
export function useV2HeldHouseholdRuns({
  sessionKey,
  saveHouseholdRuns,
}: UseV2HeldHouseholdRunsInput): V2HeldHouseholdRuns {
  const [held, setHeld] = useState<readonly HeldHouseholdRuns[]>([]);
  // The latest held runs and save, for a save that ends after the page closed.
  const heldNow = useRef(held);
  heldNow.current = held;
  const save = useRef(saveHouseholdRuns);
  save.current = saveHouseholdRuns;
  const savesInOrder = useRef<Promise<unknown>>(Promise.resolve());
  // The report run last saved as current: a failed save of another's held
  // runs, answered later, leaves them waiting rather than not saved.
  const lastSavedReportRun = useRef<string | null>(null);
  const rememberRerunHouseholds = useCallback(
    (households: readonly HouseholdAtRun[]) => {
      if (sessionKey) {
        sessionRerunHouseholds.set(sessionKey, households);
      }
    },
    [sessionKey]
  );
  const hold = useCallback(
    (runs: Record<string, string>, reportRunId: string) => {
      const households = (sessionKey ? sessionRerunHouseholds.get(sessionKey) : []).filter(
        (household) => runs[household.reportId]
      );
      setHeld((current) => [
        ...current.filter((heldRuns) => heldRuns.reportRunId !== reportRunId),
        { reportRunId, households, runs },
      ]);
    },
    [sessionKey]
  );
  const saveHeld = useCallback((reportRunId: string) => {
    lastSavedReportRun.current = reportRunId;
    setHeld((current) =>
      current.some((candidate) => candidate.saveFailed && candidate.reportRunId !== reportRunId)
        ? current.map((candidate) =>
            candidate.saveFailed && candidate.reportRunId !== reportRunId
              ? { ...candidate, saveFailed: false }
              : candidate
          )
        : current
    );
    const heldRuns = heldNow.current.find((candidate) => candidate.reportRunId === reportRunId);
    if (!heldRuns) {
      return;
    }
    const saved = savesInOrder.current.then(() => save.current(heldRuns.runs)).catch(() => false);
    savesInOrder.current = saved;
    void saved.then((allSaved) =>
      setHeld((current) =>
        allSaved
          ? current.filter((candidate) => candidate.reportRunId !== reportRunId)
          : current.map((candidate) =>
              candidate.reportRunId === reportRunId
                ? { ...candidate, saveFailed: lastSavedReportRun.current === reportRunId }
                : candidate
            )
      )
    );
  }, []);
  const failedReportRunId = held.find((candidate) => candidate.saveFailed)?.reportRunId ?? null;
  return { held, rememberRerunHouseholds, hold, saveHeld, failedReportRunId };
}
