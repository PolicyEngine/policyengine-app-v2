/** A household on a saved economy report's Household tab, at the run its link shows. */
export interface HouseholdAtRun {
  /** The household's household report. */
  reportId: string;
  /** The run of that household report the household's link shows. */
  runId: string;
}

/**
 * A household report's links moved by re-runs of the economy report: from
 * those runs, to this one. The Household tab reads `to` for a household
 * showing, or opening, any run in `from`.
 */
export interface HouseholdRunMove {
  from: readonly string[];
  to: string;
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
  /**
   * The households the re-run ran, at their saved runs as it started: as
   * the page that started it read them, kept for the session even when the
   * page was opened again while it calculated (useV2HeldHouseholdRuns).
   */
  households: readonly HouseholdAtRun[];
  /** The re-run's new household runs, by household report ID. */
  runs: Record<string, string>;
  /**
   * Their save failed after the report's run from the same re-run was saved
   * as current, which the link still shows: the tab shows the households'
   * saved runs, as the households' failure notice says, until it saves them.
   */
  saveFailed?: boolean;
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
 * The household runs the Household tab reads: the moves saved so far, with
 * each household that has a held run moved to the run that goes with the
 * economy run the page shows. At an economy run whose re-run's household
 * runs are held, that is the held run; at any other economy run, or while
 * the held runs' save has failed, the household's saved run, so a
 * household still showing a held run moves back to it. Each move replaces every other run of the household's that
 * the tab may be showing: its saved runs and every held run.
 */
export function householdRunMovesShown(
  saved: HouseholdRunMoves | undefined,
  held: readonly HeldHouseholdRuns[],
  shownRunId: string | undefined
): HouseholdRunMoves | undefined {
  if (held.length === 0) {
    return saved;
  }
  const shownHeld = held.find(
    (heldRuns) => heldRuns.reportRunId === shownRunId && !heldRuns.saveFailed
  );
  const next: HouseholdRunMoves = { ...saved };
  const householdReportIds = new Set(held.flatMap((heldRuns) => Object.keys(heldRuns.runs)));
  for (const householdReportId of householdReportIds) {
    const savedMove = saved?.[householdReportId];
    const runsAtRerunStart = held.flatMap((heldRuns) =>
      heldRuns.households
        .filter((household) => household.reportId === householdReportId)
        .map((household) => household.runId)
    );
    const savedRunId = savedMove?.to ?? runsAtRerunStart[0];
    const to = shownHeld?.runs[householdReportId] ?? savedRunId;
    if (!to) {
      continue;
    }
    const from = new Set([
      ...(savedMove ? [...savedMove.from, savedMove.to] : []),
      ...runsAtRerunStart,
      ...held.flatMap((heldRuns) => heldRuns.runs[householdReportId] ?? []),
    ]);
    from.delete(to);
    if (from.size > 0) {
      next[householdReportId] = { from: [...from], to };
    }
  }
  return next;
}
