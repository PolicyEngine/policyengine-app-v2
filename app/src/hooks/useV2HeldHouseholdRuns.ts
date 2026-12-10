import { useCallback, useRef, useState } from 'react';
import type { HeldHouseholdRuns, HouseholdAtRun } from '@/libs/flagship/reportHouseholdRunMoves';

export interface UseV2HeldHouseholdRunsInput {
  /**
   * The page's saved report (its user-report association's ID), by which
   * this session keeps what its re-runs read; none before it is known.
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
}

/**
 * For a saved report whose owner chooses its current run: a re-run's new
 * household runs, held unsaved until the report's new run from the same
 * re-run is saved as current (Anthony's decision of 2026-12-11).
 * Placeholder until the change that follows: it keeps the page's earlier
 * behaviour.
 */
export function useV2HeldHouseholdRuns({
  saveHouseholdRuns,
}: UseV2HeldHouseholdRunsInput): V2HeldHouseholdRuns {
  const [held, setHeld] = useState<readonly HeldHouseholdRuns[]>([]);
  const heldNow = useRef(held);
  heldNow.current = held;
  const householdsAtRerunStart = useRef<readonly HouseholdAtRun[]>([]);
  const rememberRerunHouseholds = useCallback((households: readonly HouseholdAtRun[]) => {
    householdsAtRerunStart.current = households;
  }, []);
  const hold = useCallback((runs: Record<string, string>, reportRunId: string) => {
    const households = householdsAtRerunStart.current.filter(
      (household) => runs[household.reportId]
    );
    setHeld((current) => [
      ...current.filter((heldRuns) => heldRuns.reportRunId !== reportRunId),
      { reportRunId, households, runs },
    ]);
  }, []);
  const saveHeld = useCallback(
    (reportRunId: string) => {
      const heldRuns = heldNow.current.find((candidate) => candidate.reportRunId === reportRunId);
      if (!heldRuns) {
        return;
      }
      void saveHouseholdRuns(heldRuns.runs).finally(() =>
        setHeld((current) => current.filter((candidate) => candidate.reportRunId !== reportRunId))
      );
    },
    [saveHouseholdRuns]
  );
  return { held, rememberRerunHouseholds, hold, saveHeld };
}
