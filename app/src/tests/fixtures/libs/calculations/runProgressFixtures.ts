import type { CalcStatus, RunStage } from '@/types/calculation';

/** How long the tests' runs typically take: a US nationwide run. */
export const TYPICAL_RUN_MS = 6 * 60 * 1000;

/** What the tests' bars are estimated with. */
export const TYPICAL_RUN_ESTIMATE = { expectedMs: TYPICAL_RUN_MS };

/** When the tests' run was first requested. */
export const RUN_STARTED_AT = Date.UTC(2026, 10, 27, 12, 0, 0);

/** When another run, such as a retry of the tests' run, was first requested. */
export const RETRY_STARTED_AT = RUN_STARTED_AT + 10 * 60 * 1000;

/** The stage ranges production reports, as RunStage. */
export const QUEUED_STAGE: RunStage = { stage: 'queued', floor: 0, max: 24 };
/** A US nationwide run split into regions, loading its data. */
export const SEGMENTED_LOADING_DATA_STAGE: RunStage = { stage: 'loading_data', floor: 3, max: 4 };
/** A US nationwide run split into regions, running them. */
export const SIMULATING_STAGE: RunStage = { stage: 'simulating', floor: 5, max: 96 };
/** A one-piece run, running the reform. */
export const REFORM_STAGE: RunStage = { stage: 'reform', floor: 67, max: 96 };

/** The highest value a queued run's bar can reach. */
export const QUEUED_STAGE_MAX = 24;

/** The time `elapsedMs` after the tests' run was first requested. */
export const runTimeAfter = (elapsedMs: number) => RUN_STARTED_AT + elapsedMs;

/**
 * A measured progress plan's running stage, as the simulation API's
 * gateway reports it: running the regions spans 10–89%, typically takes
 * 4 minutes, and the whole run typically 5 minutes from submission (7 at
 * the 90th percentile).
 */
export const MEASURED_STAGE_FLOOR = 10;
export const MEASURED_STAGE_MAX = 89;
export const MEASURED_STAGE_EXPECTED_MS = 4 * 60 * 1000;
export const MEASURED_RUN_EXPECTED_MS = 5 * 60 * 1000;
export const MEASURED_RUN_P90_MS = 7 * 60 * 1000;

/**
 * The bar in that stage at half its typical length and at its typical
 * length. The clock's curve is 42.5% and 85% there, of a limit of 95%
 * that stands for the stage's ceiling: 10 + 79 × 42.5 / 95 and
 * 10 + 79 × 85 / 95.
 */
export const MEASURED_STAGE_PROGRESS_AT_HALF_ITS_LENGTH = 45.34;
export const MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH = 80.68;

/**
 * A run in its measured stage, as the run's state keeps it: the job
 * submitted at `submittedAt` and the stage started at `stageStartedAt`,
 * both by the browser's clock.
 */
export const measuredSimulatingStage = (stageStartedAt: number, submittedAt: number): RunStage => ({
  stage: 'simulating',
  floor: MEASURED_STAGE_FLOOR,
  max: MEASURED_STAGE_MAX,
  submittedAt,
  stageStartedAt,
  stageExpectedMs: MEASURED_STAGE_EXPECTED_MS,
  expectedDurationMs: MEASURED_RUN_EXPECTED_MS,
  expectedDurationP90Ms: MEASURED_RUN_P90_MS,
});

/**
 * The same stage's fields on a computing answer from API v1, which relays
 * the gateway's job status: the job submitted 150 s and the stage started
 * 120 s before the server answered, from a plan measured on 64 runs.
 */
export const MEASURED_SIMULATING_RESPONSE_FIELDS = {
  stage: 'simulating',
  progress: MEASURED_STAGE_FLOOR,
  progress_max: MEASURED_STAGE_MAX,
  elapsed_seconds: 150,
  stage_elapsed_seconds: 120,
  stage_expected_seconds: MEASURED_STAGE_EXPECTED_MS / 1000,
  expected_duration_seconds: MEASURED_RUN_EXPECTED_MS / 1000,
  expected_duration_p90_seconds: MEASURED_RUN_P90_MS / 1000,
  estimate_sample_count: 64,
};

/**
 * A measured plan's queued stage on an answer 2 s after the job's
 * submission: 0–4%, typically 10 s. The bar there is 4 × (2 / 10 × 85) / 95.
 */
export const MEASURED_QUEUED_RESPONSE_FIELDS = {
  stage: 'queued',
  progress: 0,
  progress_max: 4,
  elapsed_seconds: 2,
  stage_elapsed_seconds: 2,
  stage_expected_seconds: 10,
  expected_duration_seconds: MEASURED_RUN_EXPECTED_MS / 1000,
  expected_duration_p90_seconds: MEASURED_RUN_P90_MS / 1000,
};
export const MEASURED_QUEUED_PROGRESS_AFTER_2_S = 0.72;

/**
 * A default progress plan's running stage on the same answer: the fixed
 * stage percents and the server's elapsed times, with no expected durations.
 */
export const DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS = {
  stage: 'simulating',
  progress: 5,
  progress_max: 96,
  elapsed_seconds: 150,
  stage_elapsed_seconds: 120,
};

/** A society-wide run's cached status while it computes. */
export const mockPendingEconomyStatus = (overrides: Partial<CalcStatus> = {}): CalcStatus => ({
  status: 'pending',
  progress: 10,
  metadata: {
    calcId: 'report-year-98746-2-us-2027',
    calcType: 'societyWide',
    targetType: 'report',
    startedAt: RUN_STARTED_AT,
  },
  ...overrides,
});

/** A society-wide run's cached status once it failed. */
export const mockFailedEconomyStatus = (): CalcStatus => ({
  status: 'error',
  error: { code: 'SOCIETY_WIDE_CALC_ERROR', message: 'The run failed', retryable: true },
  metadata: {
    calcId: 'report-year-98746-2-us-2027',
    calcType: 'societyWide',
    targetType: 'report',
    startedAt: RUN_STARTED_AT,
  },
});
