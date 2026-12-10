import type { HouseholdRunMove } from '@/components/flagship/report/household/HouseholdImpactSection';

/** A household on a saved economy report's Household tab, at the run its link shows. */
export interface HouseholdAtRun {
  /** The household's household report. */
  reportId: string;
  /** The run of that household report the household's link shows. */
  runId: string;
}

/** The household runs moved by re-runs of the economy report, by household report ID. */
export type HouseholdRunMoves = Record<string, HouseholdRunMove>;

/**
 * A re-run's new household runs, kept unsaved until the economy report's
 * new run is shown on the report's link: for a saved report whose owner
 * chooses its current run (Anthony's decision of 2026-12-11).
 */
export interface HeldHouseholdRuns {
  /** The economy report's new run, from the same re-run. */
  reportRunId: string;
  /** The households on the tab when the re-run succeeded, at their runs then. */
  households: readonly HouseholdAtRun[];
  /** The re-run's new household runs, by household report ID. */
  runs: Record<string, string>;
}

/**
 * `earlier` with each of `households` moved to its new run in `runs`.
 * Placeholder until the change that follows: it moves nothing.
 */
export function withHouseholdRunMoves(
  earlier: HouseholdRunMoves | undefined,
  _households: readonly HouseholdAtRun[],
  _runs: Record<string, string>
): HouseholdRunMoves {
  return { ...earlier };
}

/**
 * The household runs the Household tab reads. Placeholder until the
 * change that follows: only the saved moves.
 */
export function householdRunMovesShown(
  saved: HouseholdRunMoves | undefined,
  _held: HeldHouseholdRuns | null,
  _shownRunId: string | undefined
): HouseholdRunMoves | undefined {
  return saved;
}
