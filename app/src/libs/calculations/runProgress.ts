import type { EconomyCalculationResponse } from '@/api/societyWideCalculation';
import type { CalcStatus, RunStage } from '@/types/calculation';

/**
 * The shared progress model for a society-wide run's bar: the report's own
 * year, its other budget-window years, bill reports, UK local areas and
 * state district runs. A run's query cache entry keeps its start time and
 * the highest value its bar reached at a poll; the bar's value at any
 * moment comes from those, its stage and the clock.
 *
 * Once the server's times arrive, the run's clock is the server's: its
 * elapsed time counts from the job's submission as the server measured
 * it. When the server measured the run's kind from earlier runs, the bar
 * moves through each stage over that stage's typical length, timed by the
 * server; elsewhere the app's fixed durations time it.
 */

/**
 * What a computing run's bar is computed from, as its query cache entry
 * keeps it.
 */
export interface RunProgressState {
  /** When the run was first requested (epoch ms). */
  startedAt: number;
  /** The highest value the bar reached at a poll, 0–100; none before the first. */
  highestProgress?: number;
  /** The stage the API reported at the last poll, when it reports one. */
  runStage?: RunStage;
}

/** How long a run like this one is expected to take, by the app's fixed durations. */
export interface RunDurationEstimate {
  /** The typical duration from the first request, in milliseconds. */
  expectedMs: number;
}

/**
 * The bar by the clock alone: steady to 85% over the typical run, then
 * slowing toward 95%, so a run that takes longer still moves.
 */
export function clockProgress(elapsed: number, expectedMs: number): number {
  if (elapsed <= expectedMs) {
    return (elapsed / expectedMs) * 85;
  }
  return 85 + 10 * (1 - Math.exp(-(elapsed - expectedMs) / expectedMs));
}

/** The value clockProgress approaches and never reaches. */
const CLOCK_PROGRESS_LIMIT = 95;

/** The server's measured times on a computing answer, as API v1 relays them. */
export type ServerRunTimes = Pick<
  EconomyCalculationResponse<unknown>,
  | 'elapsed_seconds'
  | 'stage_elapsed_seconds'
  | 'stage_expected_seconds'
  | 'expected_duration_seconds'
  | 'expected_duration_p90_seconds'
>;

/** The server's measured times as a run's stage keeps them. */
export type RunStageTimes = Pick<
  RunStage,
  | 'submittedAt'
  | 'stageStartedAt'
  | 'stageExpectedMs'
  | 'expectedDurationMs'
  | 'expectedDurationP90Ms'
>;

/** An elapsed time in seconds as milliseconds, when it is a finite number of at least 0. */
function elapsedMs(seconds: unknown): number | undefined {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0
    ? seconds * 1000
    : undefined;
}

/**
 * A typical length in seconds as milliseconds, when it is a finite number
 * above 0: a length of 0 cannot time a bar.
 */
function typicalLengthMs(seconds: unknown): number | undefined {
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds > 0
    ? seconds * 1000
    : undefined;
}

/**
 * The server's measured times on an answer that arrived at `receivedAt`,
 * by the browser's clock: the job's submission and its stage's start are
 * the answer's arrival less the server's elapsed times, so the browser's
 * clock is never compared with the server's. Only the times the server
 * sent, each a usable number.
 */
export function serverRunTimingOf(response: ServerRunTimes, receivedAt: number): RunStageTimes {
  const sinceSubmission = elapsedMs(response.elapsed_seconds);
  const sinceStageStart = elapsedMs(response.stage_elapsed_seconds);
  const times: RunStageTimes = {
    submittedAt: sinceSubmission === undefined ? undefined : receivedAt - sinceSubmission,
    stageStartedAt: sinceStageStart === undefined ? undefined : receivedAt - sinceStageStart,
    stageExpectedMs: typicalLengthMs(response.stage_expected_seconds),
    expectedDurationMs: typicalLengthMs(response.expected_duration_seconds),
    expectedDurationP90Ms: typicalLengthMs(response.expected_duration_p90_seconds),
  };
  return withoutMissingFields(times);
}

/** An object without its fields that are undefined, so a run stage keeps only what it has. */
function withoutMissingFields<Fields extends object>(fields: Fields): Fields {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined)
  ) as Fields;
}

/**
 * A poll's run stage, completed from the same run's last one (`previous`)
 * with the server's figures a poll can come without:
 * - The job's progress plan is fixed at submission, so its typical run and
 *   90th percentile hold for every poll of the run.
 * - A poll that reports the last stage, or no stage, stays in it, keeping
 *   its range and times, when the server measured that stage.
 * - The job's submission is the earliest the run measured: each answer's
 *   arrival less the server's elapsed time differs by how long the answer
 *   took to arrive, so the run's elapsed time never steps back.
 * A last stage the server did not measure lends nothing but its submission
 * time, so runs without measured plans behave as they did before. A poll of
 * a later job (isLaterJob), which the server submitted in the run's place,
 * keeps nothing of the earlier job.
 */
export function runStageAtPoll(
  current: RunStage | undefined,
  previous: RunStage | undefined
): RunStage | undefined {
  if (!previous || isLaterJob(current?.submittedAt, previous.submittedAt)) {
    return current;
  }
  const answered = current ?? {};
  const reportsLastStage =
    answered.stage === undefined ? answered.floor === undefined : answered.stage === previous.stage;
  const lastMeasuredStage =
    reportsLastStage && previous.stageExpectedMs !== undefined
      ? {
          stage: previous.stage,
          floor: previous.floor,
          max: previous.max,
          segments: previous.segments,
          stageStartedAt: previous.stageStartedAt,
          stageExpectedMs: previous.stageExpectedMs,
        }
      : {};
  const runStage: RunStage = withoutMissingFields({
    expectedDurationMs: previous.expectedDurationMs,
    expectedDurationP90Ms: previous.expectedDurationP90Ms,
    ...lastMeasuredStage,
    ...answered,
  });
  const submissionTimes = [previous.submittedAt, answered.submittedAt].filter(
    (time): time is number => typeof time === 'number'
  );
  if (submissionTimes.length > 0) {
    runStage.submittedAt = Math.min(...submissionTimes);
  }
  return Object.keys(runStage).length > 0 ? runStage : undefined;
}

/**
 * How much later a job's submission must be than the run's for it to be
 * another job, one API v1 submitted in the run's place (for example after a
 * deploy changed the model version). An answer's arrival less the server's
 * elapsed time is later than the true submission only by the answer's trip
 * back to the browser: API v1 asks the simulation API for the job's status
 * on every request, so that takes seconds.
 */
const LATER_JOB_AFTER_MS = 30_000;

/** Whether `submittedAt` is a later job's submission than `earlierSubmittedAt`. */
export function isLaterJob(
  submittedAt: number | undefined,
  earlierSubmittedAt: number | undefined
): boolean {
  return (
    typeof submittedAt === 'number' &&
    typeof earlierSubmittedAt === 'number' &&
    submittedAt - earlierSubmittedAt > LATER_JOB_AFTER_MS
  );
}

/** Whether a run's stage carries the server's time: when its job was submitted. */
export function hasServerTime(runStage: RunStage | undefined): boolean {
  return typeof runStage?.submittedAt === 'number';
}

/**
 * How long a run has taken by `now`: since its job's submission as the
 * server measured it, once the server's time has arrived, so every tab
 * and a page opened again show the same time; before that, since the run
 * was first requested.
 */
export function runElapsedMs(
  state: Pick<RunProgressState, 'startedAt' | 'runStage'>,
  now: number
): number {
  return Math.max(0, now - (state.runStage?.submittedAt ?? state.startedAt));
}

/**
 * The bar inside a stage the server measured: from where the stage starts
 * toward its ceiling over the stage's typical length, on the clock's curve
 * (its 95% limit stands for the ceiling), so a stage taking longer than
 * usual slows and waits near its ceiling. None for a stage without its
 * range or measured times.
 */
function measuredStageProgress(runStage: RunStage | undefined, now: number): number | undefined {
  const { floor, max, stageStartedAt, stageExpectedMs } = runStage ?? {};
  if (
    typeof floor !== 'number' ||
    typeof max !== 'number' ||
    typeof stageStartedAt !== 'number' ||
    typeof stageExpectedMs !== 'number'
  ) {
    return undefined;
  }
  const inStage = Math.max(0, now - stageStartedAt);
  return floor + ((max - floor) * clockProgress(inStage, stageExpectedMs)) / CLOCK_PROGRESS_LIMIT;
}

/**
 * The bar's value: the time estimate, held inside the stage the API reports
 * (from where the stage starts to just before the next one), else the
 * estimate alone.
 */
export function runProgressValue(estimate: number, runStage?: RunStage): number {
  if (typeof runStage?.floor !== 'number' || typeof runStage.max !== 'number') {
    return estimate;
  }
  return Math.min(Math.max(estimate, runStage.floor), runStage.max);
}

/**
 * A computing run's bar at `now`, never below the highest value it reached
 * at a poll: in a stage the server measured, the stage's own progress over
 * its typical length (measuredStageProgress); in a measured plan without a
 * stage range, the highest value alone; otherwise the clock since the run
 * started (runElapsedMs), over the server's typical run when it sent one
 * and the app's `estimate` when not, held inside its current stage.
 * For a given state it never decreases as time passes, so a bar computed
 * again, after the reader leaves the run and returns, is never lower than
 * the one shown before.
 */
export function runProgressAt(
  state: RunProgressState,
  now: number,
  estimate: RunDurationEstimate
): number {
  const { runStage } = state;
  const highest = state.highestProgress ?? 0;
  const measured = measuredStageProgress(runStage, now);
  if (measured !== undefined) {
    return Math.max(highest, measured);
  }
  // A measured plan always comes with its stages' ranges, so a poll without
  // one lost them on the way (API v1 leaves out stage fields it cannot read):
  // the bar holds, rather than run ahead on the whole run's clock.
  const measuredPlan =
    typeof runStage?.expectedDurationMs === 'number' ||
    typeof runStage?.stageExpectedMs === 'number';
  const hasRange = typeof runStage?.floor === 'number' && typeof runStage.max === 'number';
  if (measuredPlan && !hasRange) {
    return highest;
  }
  const byStage = runProgressValue(
    clockProgress(runElapsedMs(state, now), runStage?.expectedDurationMs ?? estimate.expectedMs),
    runStage
  );
  return Math.max(highest, byStage);
}

/**
 * The highest value a run's bar has reached by a poll answered at `now`,
 * for the query cache to keep. A bar keeps moving between polls by the
 * last poll's stage, so this counts the bar at `now` by that stage as well
 * as by the stage this poll reports. The last poll's state counts only for
 * the same run, the one with the same start time.
 */
export function highestProgressAtPoll(
  current: Omit<RunProgressState, 'highestProgress'>,
  previous: RunProgressState | undefined,
  now: number,
  estimate: RunDurationEstimate
): number {
  const shownBefore =
    previous?.startedAt === current.startedAt ? runProgressAt(previous, now, estimate) : 0;
  return runProgressAt({ ...current, highestProgress: shownBefore }, now, estimate);
}

/**
 * A society-wide run's progress state from its cached status, while it
 * computes; none for a run not computing.
 */
export function runProgressStateOf(status: CalcStatus | undefined): RunProgressState | undefined {
  // A cached status is read defensively: one without its start time starts a new clock.
  const startedAt = status?.metadata?.startedAt;
  if (status?.status !== 'pending' || typeof startedAt !== 'number') {
    return undefined;
  }
  return { startedAt, highestProgress: status.progress, runStage: status.runStage };
}

/**
 * When a society-wide run was first requested, from its cached status: a
 * run still computing keeps its start time, so its clock carries on across
 * polls and remounts; a new run, or one tried again after it failed,
 * starts `now`.
 */
export function economyRunStartedAt(cached: CalcStatus | undefined, now = Date.now()): number {
  return runProgressStateOf(cached)?.startedAt ?? now;
}
