import type { EconomyCalculationResponse } from '@/api/societyWideCalculation';
import type { RunStage } from '@/types/calculation';
import {
  hasServerTime,
  isLaterJob,
  runProgressAt,
  runStageAtPoll,
  serverRunTimingOf,
  type ServerRunTimes,
} from './runProgress';

/**
 * Failed polls in a row (for example a 502 from a gateway) that a computing
 * run outlasts. The job may still run on the server, so the run keeps
 * polling and fails only on the next failure after these.
 */
export const MAX_FAILED_POLLS = 3;

/**
 * An economy run that the app polls itself, outside CalcOrchestrator, as
 * the query cache holds it: the UK local-area breakdown, and each state's
 * run for a nationwide report's congressional districts.
 */
export interface PolledRun<Result> {
  status: 'computing' | 'complete' | 'error';
  /** When this run was first sent (epoch ms), for the time estimate and the time limit. */
  startedAt: number;
  /** The run's result, once it is complete. */
  result: Result | null;
  /**
   * 0–100 while computing: the stage's progress over its typical length
   * when the server measured it, else the time estimate, held inside the
   * stage the API reports.
   */
  progress?: number;
  /** The run's stage from the API, e.g. `loading_data`, when it reports one. */
  stage?: string;
  /**
   * While computing: the run's stage, its range and the server's times, as
   * the last poll left them (runStageAtPoll), when the API reports any.
   */
  runStage?: RunStage;
  queuePosition?: number;
  error?: string;
  /** Failed polls in a row while computing, up to MAX_FAILED_POLLS. */
  failedPolls?: number;
}

export interface PollRunOptions<Result, Kept> {
  /** How long a run like this one typically takes, for the clock. */
  expectedMs: number;
  /** How long the run may compute, from its first request, before it fails with Retry. */
  timeLimitMs: number;
  /** The error once the run computes past `timeLimitMs`. */
  timeLimitMessage: string;
  /** The error when the run fails without saying why. */
  failureMessage: string;
  /** The error when the run's request itself fails; the thrown message when not given. */
  requestFailureMessage?: string;
  /** An ok result as the run keeps it, or why the run cannot use it. */
  readResult: (result: Result) => { result: Kept } | { error: string };
  /**
   * A run whose bar waits for the server's time: its progress is 0 until an
   * answer carries it, so nothing counts from the browser's clock before.
   */
  waitsForServerTime?: boolean;
}

/**
 * The API's stage, its range and the server's measured times, for an
 * answer that arrived at `receivedAt`, as a RunStage, as
 * SocietyWideCalcStrategy reads them; none when the answer has none.
 */
export function runStageOf(
  response: Pick<EconomyCalculationResponse<unknown>, 'stage' | 'progress' | 'progress_max'> &
    ServerRunTimes,
  receivedAt = Date.now()
): RunStage | undefined {
  const runStage: RunStage = serverRunTimingOf(response, receivedAt);
  if (typeof response.stage === 'string') {
    runStage.stage = response.stage;
  }
  if (typeof response.progress === 'number' && typeof response.progress_max === 'number') {
    runStage.floor = response.progress;
    runStage.max = Math.max(response.progress, response.progress_max);
  }
  return Object.keys(runStage).length > 0 ? runStage : undefined;
}

/**
 * When a run was first sent: a run still computing keeps its start time,
 * so its clock and time limit carry on across polls (and across views); a
 * new run, or one tried again after it failed, starts now.
 */
export function runStartedAt(previous: PolledRun<unknown> | undefined): number {
  return previous?.status === 'computing' ? previous.startedAt : Date.now();
}

function runFromResponse<Result, Kept>(
  response: EconomyCalculationResponse<Result>,
  startedAt: number,
  previous: PolledRun<Kept> | undefined,
  options: PollRunOptions<Result, Kept>
): PolledRun<Kept> {
  if (response.status === 'computing') {
    const now = Date.now();
    if (now - startedAt > options.timeLimitMs) {
      return { status: 'error', startedAt, result: null, error: options.timeLimitMessage };
    }
    const previousRunStage = previous?.status === 'computing' ? previous.runStage : undefined;
    const runStage = runStageAtPoll(runStageOf(response, now), previousRunStage);
    // The last poll's value counts only for the same job, not an earlier one
    // the server replaced (isLaterJob).
    const sameJob =
      previous?.status === 'computing' &&
      !isLaterJob(runStage?.submittedAt, previousRunStage?.submittedAt);
    return {
      status: 'computing',
      startedAt,
      result: null,
      // The bar is shown only as it stands at each poll, so it never moves
      // backwards as long as it keeps the last poll's value.
      progress:
        options.waitsForServerTime && !hasServerTime(runStage)
          ? 0
          : runProgressAt(
              {
                startedAt,
                highestProgress: sameJob ? previous?.progress : undefined,
                runStage,
              },
              now,
              { expectedMs: options.expectedMs }
            ),
      stage: typeof response.stage === 'string' ? response.stage : undefined,
      runStage,
      queuePosition: response.queue_position,
    };
  }
  if (response.status === 'ok' && response.result) {
    const read = options.readResult(response.result);
    if ('error' in read) {
      return { status: 'error', startedAt, result: null, error: read.error };
    }
    return { status: 'complete', startedAt, result: read.result };
  }
  return {
    status: 'error',
    startedAt,
    result: null,
    error: response.error || options.failureMessage,
  };
}

/**
 * Sends one poll of an economy run and answers with the run's next state.
 * A computing run's progress follows its stage's typical length when the
 * server measured it, else the clock (`expectedMs`), held inside the stage
 * the API reports and never moving backwards, and the run fails
 * once it computes for longer than `timeLimitMs`. A computing run outlasts
 * MAX_FAILED_POLLS failed requests in a row; a first request that fails
 * fails the run at once. It never rejects: a failure is a run in error.
 */
export async function pollRun<Result, Kept>(
  request: () => Promise<EconomyCalculationResponse<Result>>,
  previous: PolledRun<Kept> | undefined,
  options: PollRunOptions<Result, Kept>
): Promise<PolledRun<Kept>> {
  const startedAt = runStartedAt(previous);
  try {
    return runFromResponse(await request(), startedAt, previous, options);
  } catch (error) {
    // A computing run outlasts a few failed polls: its job may still run.
    const failedPolls = (previous?.failedPolls ?? 0) + 1;
    if (previous?.status === 'computing' && failedPolls <= MAX_FAILED_POLLS) {
      return { ...previous, failedPolls };
    }
    return {
      status: 'error',
      startedAt,
      result: null,
      error:
        options.requestFailureMessage ??
        (error instanceof Error ? error.message : options.failureMessage),
    };
  }
}
