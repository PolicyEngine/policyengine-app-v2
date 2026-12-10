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
 * `earlier` with each of `households` moved to its new run in `runs`: each
 * move replaces the run its link showed, and any run an earlier move
 * replaced or moved to, so a tab still showing one reads the newest. A
 * household with no new run, or already at it, doesn't move.
 */
export function withHouseholdRunMoves(
  earlier: HouseholdRunMoves | undefined,
  households: readonly HouseholdAtRun[],
  runs: Record<string, string>
): HouseholdRunMoves {
  const next: HouseholdRunMoves = { ...earlier };
  for (const household of households) {
    const to = runs[household.reportId];
    if (!to || to === household.runId) {
      continue;
    }
    const before = next[household.reportId];
    const from = new Set([...(before?.from ?? []), ...(before ? [before.to] : [])]);
    from.add(household.runId);
    from.delete(to);
    next[household.reportId] = { from: [...from], to };
  }
  return next;
}

/**
 * The household runs the Household tab reads: the moves saved so far,
 * and, while the page shows the economy report's new run from a re-run
 * whose household runs are held, those runs too. On any other run the
 * held runs don't show, as the report's link shows its households' saved
 * runs.
 */
export function householdRunMovesShown(
  saved: HouseholdRunMoves | undefined,
  held: readonly HeldHouseholdRuns[],
  shownRunId: string | undefined
): HouseholdRunMoves | undefined {
  // Placeholder until the change that follows: one re-run's runs, at its run only.
  const shownHeld = held.find((heldRuns) => heldRuns.reportRunId === shownRunId);
  if (!shownHeld) {
    return saved;
  }
  return withHouseholdRunMoves(saved, shownHeld.households, shownHeld.runs);
}
