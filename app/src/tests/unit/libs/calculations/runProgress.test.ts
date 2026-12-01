import { describe, expect, test } from 'vitest';
import {
  clockProgress,
  economyRunStartedAt,
  highestProgressAtPoll,
  runElapsedMs,
  runProgressAt,
  runStageAtPoll,
  serverRunTimingOf,
} from '@/libs/calculations/runProgress';
import {
  DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS,
  MEASURED_RUN_EXPECTED_MS,
  MEASURED_RUN_P90_MS,
  MEASURED_SIMULATING_RESPONSE_FIELDS,
  MEASURED_STAGE_EXPECTED_MS,
  MEASURED_STAGE_MAX,
  MEASURED_STAGE_PROGRESS_AT_HALF_ITS_LENGTH,
  MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH,
  measuredSimulatingStage,
  mockFailedEconomyStatus,
  mockPendingEconomyStatus,
  QUEUED_STAGE,
  QUEUED_STAGE_MAX,
  RETRY_STARTED_AT,
  RUN_STARTED_AT,
  runTimeAfter,
  SEGMENTED_LOADING_DATA_STAGE,
  SIMULATING_STAGE,
  TYPICAL_RUN_ESTIMATE,
  TYPICAL_RUN_MS,
} from '@/tests/fixtures/libs/calculations/runProgressFixtures';

describe('runProgressAt', () => {
  test('given a run inside its stage then the bar follows the clock from its first request', () => {
    // When
    const progress = runProgressAt(
      { startedAt: RUN_STARTED_AT, runStage: SIMULATING_STAGE },
      runTimeAfter(TYPICAL_RUN_MS / 2),
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(progress).toBeCloseTo(clockProgress(TYPICAL_RUN_MS / 2, TYPICAL_RUN_MS));
  });

  test('given a highest value above the current stage then the bar keeps that value', () => {
    // Given - a US nationwide run held at 24% while queued, now loading its data (3–4%)
    const state = {
      startedAt: RUN_STARTED_AT,
      highestProgress: QUEUED_STAGE_MAX,
      runStage: SEGMENTED_LOADING_DATA_STAGE,
    };

    // When
    const progress = runProgressAt(state, runTimeAfter(TYPICAL_RUN_MS / 3), TYPICAL_RUN_ESTIMATE);

    // Then
    expect(progress).toBe(QUEUED_STAGE_MAX);
  });

  test('given time passes then the bar never decreases', () => {
    // Given
    const state = { startedAt: RUN_STARTED_AT, highestProgress: 12, runStage: SIMULATING_STAGE };
    const elapsedTimes = [
      0,
      1_000,
      60_000,
      TYPICAL_RUN_MS,
      3 * TYPICAL_RUN_MS,
      30 * TYPICAL_RUN_MS,
    ];

    // When
    const values = elapsedTimes.map((elapsedMs) =>
      runProgressAt(state, runTimeAfter(elapsedMs), TYPICAL_RUN_ESTIMATE)
    );

    // Then
    values.slice(1).forEach((value, index) => expect(value).toBeGreaterThanOrEqual(values[index]));
  });

  test('given a start time later than now then the bar starts at its stage', () => {
    // When
    const progress = runProgressAt(
      { startedAt: RUN_STARTED_AT, runStage: SIMULATING_STAGE },
      runTimeAfter(-5_000),
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(progress).toBe(SIMULATING_STAGE.floor);
  });
});

describe('highestProgressAtPoll', () => {
  test('given a first poll then the highest value is the bar by its stage', () => {
    // When
    const highest = highestProgressAtPoll(
      { startedAt: RUN_STARTED_AT, runStage: SIMULATING_STAGE },
      undefined,
      runTimeAfter(TYPICAL_RUN_MS / 2),
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(highest).toBeCloseTo(clockProgress(TYPICAL_RUN_MS / 2, TYPICAL_RUN_MS));
  });

  test('given a stage that starts lower than the last one then the value shown so far is kept', () => {
    // Given - the bar reached the queued stage's ceiling before this poll
    const previous = { startedAt: RUN_STARTED_AT, highestProgress: 20, runStage: QUEUED_STAGE };

    // When - this poll reports the data loading (3–4%)
    const highest = highestProgressAtPoll(
      { startedAt: RUN_STARTED_AT, runStage: SEGMENTED_LOADING_DATA_STAGE },
      previous,
      runTimeAfter(TYPICAL_RUN_MS / 2),
      TYPICAL_RUN_ESTIMATE
    );

    // Then - the bar ticked up to 24% by the queued stage's range between the polls
    expect(highest).toBe(QUEUED_STAGE_MAX);
  });

  test('given a bar that moved between polls then the next poll keeps at least that value', () => {
    // Given
    const previous = { startedAt: RUN_STARTED_AT, highestProgress: 10, runStage: SIMULATING_STAGE };
    const shownBeforePoll = runProgressAt(
      previous,
      runTimeAfter(TYPICAL_RUN_MS / 2 - 1_000),
      TYPICAL_RUN_ESTIMATE
    );

    // When - the next poll has no stage range
    const highest = highestProgressAtPoll(
      { startedAt: RUN_STARTED_AT },
      previous,
      runTimeAfter(TYPICAL_RUN_MS / 2),
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(highest).toBeGreaterThanOrEqual(shownBeforePoll);
  });

  test('given the last state is another run then its value does not carry over', () => {
    // Given - the last state is from a run that failed and was tried again
    const previous = { startedAt: RUN_STARTED_AT, highestProgress: 80, runStage: SIMULATING_STAGE };

    // When
    const highest = highestProgressAtPoll(
      { startedAt: RETRY_STARTED_AT, runStage: QUEUED_STAGE },
      previous,
      RETRY_STARTED_AT + 1_000,
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(highest).toBeCloseTo(clockProgress(1_000, TYPICAL_RUN_MS));
  });
});

describe('economyRunStartedAt', () => {
  const NOW = runTimeAfter(TYPICAL_RUN_MS);

  test('given a run still computing then it keeps its first request time', () => {
    expect(economyRunStartedAt(mockPendingEconomyStatus(), NOW)).toBe(RUN_STARTED_AT);
  });

  test('given a run that failed then trying it again starts now', () => {
    expect(economyRunStartedAt(mockFailedEconomyStatus(), NOW)).toBe(NOW);
  });

  test('given no run yet then it starts now', () => {
    expect(economyRunStartedAt(undefined, NOW)).toBe(NOW);
  });
});

describe('serverRunTimingOf', () => {
  // When the browser received the server's answer.
  const ANSWER_RECEIVED_AT = runTimeAfter(30_000);

  test('given a measured plan then the server times become times by the browser clock', () => {
    // When
    const timing = serverRunTimingOf(MEASURED_SIMULATING_RESPONSE_FIELDS, ANSWER_RECEIVED_AT);

    // Then - the answer's arrival less each elapsed time; durations in milliseconds
    expect(timing).toEqual({
      submittedAt: ANSWER_RECEIVED_AT - 150_000,
      stageStartedAt: ANSWER_RECEIVED_AT - 120_000,
      stageExpectedMs: MEASURED_STAGE_EXPECTED_MS,
      expectedDurationMs: MEASURED_RUN_EXPECTED_MS,
      expectedDurationP90Ms: MEASURED_RUN_P90_MS,
    });
  });

  test('given a default plan then only the elapsed times are read', () => {
    // When
    const timing = serverRunTimingOf(DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS, ANSWER_RECEIVED_AT);

    // Then
    expect(timing).toEqual({
      submittedAt: ANSWER_RECEIVED_AT - 150_000,
      stageStartedAt: ANSWER_RECEIVED_AT - 120_000,
    });
  });

  test('given an answer without the server times then there is no timing', () => {
    expect(serverRunTimingOf({}, ANSWER_RECEIVED_AT)).toEqual({});
  });

  test('given unusable server times then each is left out', () => {
    // Given - a negative elapsed time, a typical length of 0, which cannot time
    // a stage, and values that are not finite numbers
    const unusable = {
      elapsed_seconds: -1,
      stage_elapsed_seconds: Number.POSITIVE_INFINITY,
      stage_expected_seconds: 0,
      expected_duration_seconds: Number.NaN,
      expected_duration_p90_seconds: '420' as unknown as number,
    };

    // Then
    expect(serverRunTimingOf(unusable, ANSWER_RECEIVED_AT)).toEqual({});
  });
});

describe('runProgressAt in a measured stage', () => {
  // The stage started 30 s into the run; the job was submitted 1 s into it.
  const STAGE_STARTED_AT = runTimeAfter(30_000);
  const SUBMITTED_AT = runTimeAfter(1_000);
  const measuredRun = {
    startedAt: RUN_STARTED_AT,
    runStage: measuredSimulatingStage(STAGE_STARTED_AT, SUBMITTED_AT),
  };

  test('given half the stage’s typical length then the bar is that far along the stage’s curve', () => {
    // When
    const progress = runProgressAt(
      measuredRun,
      STAGE_STARTED_AT + MEASURED_STAGE_EXPECTED_MS / 2,
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(progress).toBeCloseTo(MEASURED_STAGE_PROGRESS_AT_HALF_ITS_LENGTH, 1);
  });

  test('given the stage’s typical length then the bar is near the stage’s ceiling', () => {
    // When
    const progress = runProgressAt(
      measuredRun,
      STAGE_STARTED_AT + MEASURED_STAGE_EXPECTED_MS,
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(progress).toBeCloseTo(MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH, 1);
  });

  test('given a stage taking far longer than usual then the bar waits just below its ceiling', () => {
    // When
    const progress = runProgressAt(
      measuredRun,
      STAGE_STARTED_AT + 10 * MEASURED_STAGE_EXPECTED_MS,
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(progress).toBeGreaterThan(MEASURED_STAGE_MAX - 1);
    expect(progress).toBeLessThan(MEASURED_STAGE_MAX);
  });

  test('given a measured stage then the app’s fixed duration does not time the bar', () => {
    // Given
    const now = STAGE_STARTED_AT + MEASURED_STAGE_EXPECTED_MS / 2;

    // When
    const withTheTypicalRun = runProgressAt(measuredRun, now, TYPICAL_RUN_ESTIMATE);
    const withAMinuteRun = runProgressAt(measuredRun, now, { expectedMs: 60_000 });

    // Then
    expect(withAMinuteRun).toBe(withTheTypicalRun);
  });

  test('given a highest value above the measured stage’s position then the bar keeps it', () => {
    // When
    const progress = runProgressAt(
      { ...measuredRun, highestProgress: 60 },
      STAGE_STARTED_AT + MEASURED_STAGE_EXPECTED_MS / 2,
      TYPICAL_RUN_ESTIMATE
    );

    // Then
    expect(progress).toBe(60);
  });
});

describe('runProgressAt with the server’s times and no measured stage', () => {
  test('given the job submitted before this browser’s first request then the clock runs from the submission', () => {
    // Given - another reader's request submitted the job half a typical run ago
    const state = {
      startedAt: RUN_STARTED_AT,
      runStage: { ...SIMULATING_STAGE, submittedAt: runTimeAfter(-TYPICAL_RUN_MS / 2) },
    };

    // When
    const progress = runProgressAt(state, RUN_STARTED_AT, TYPICAL_RUN_ESTIMATE);

    // Then
    expect(progress).toBeCloseTo(clockProgress(TYPICAL_RUN_MS / 2, TYPICAL_RUN_MS));
  });

  test('given the job submitted after the first request then the clock runs from the submission', () => {
    // Given - the request reached the server 2 seconds after this browser sent it
    const state = {
      startedAt: RUN_STARTED_AT,
      runStage: { ...SIMULATING_STAGE, submittedAt: runTimeAfter(2_000) },
    };

    // When
    const progress = runProgressAt(state, runTimeAfter(TYPICAL_RUN_MS / 2), TYPICAL_RUN_ESTIMATE);

    // Then
    expect(progress).toBeCloseTo(clockProgress(TYPICAL_RUN_MS / 2 - 2_000, TYPICAL_RUN_MS));
  });

  test('given the server’s expected duration without a stage’s then it times the clock in place of the app’s', () => {
    // Given - the server's typical run is twice the app's
    const state = {
      startedAt: RUN_STARTED_AT,
      runStage: { ...SIMULATING_STAGE, expectedDurationMs: 2 * TYPICAL_RUN_MS },
    };

    // When
    const progress = runProgressAt(state, runTimeAfter(TYPICAL_RUN_MS), TYPICAL_RUN_ESTIMATE);

    // Then
    expect(progress).toBeCloseTo(clockProgress(TYPICAL_RUN_MS, 2 * TYPICAL_RUN_MS));
  });
});

describe('runElapsedMs', () => {
  test('given no server times then the elapsed time is since the first request', () => {
    expect(runElapsedMs({ startedAt: RUN_STARTED_AT }, runTimeAfter(5_000))).toBe(5_000);
  });

  test('given the job submitted before the first request then the elapsed time is since the submission', () => {
    // Given
    const state = { startedAt: RUN_STARTED_AT, runStage: { submittedAt: runTimeAfter(-120_000) } };

    // Then
    expect(runElapsedMs(state, runTimeAfter(5_000))).toBe(125_000);
  });

  test('given the job submitted after the first request then the elapsed time is since the submission', () => {
    // Given - a saved request time earlier than the job, such as one stamped before a resubmission
    const state = { startedAt: RUN_STARTED_AT, runStage: { submittedAt: runTimeAfter(1_500) } };

    // Then
    expect(runElapsedMs(state, runTimeAfter(5_000))).toBe(3_500);
  });
});

describe('runStageAtPoll', () => {
  const LAST_STAGE_STARTED_AT = runTimeAfter(30_000);
  const SUBMITTED_AT = runTimeAfter(1_000);
  const lastMeasuredStage = measuredSimulatingStage(LAST_STAGE_STARTED_AT, SUBMITTED_AT);

  test('given a poll in the same stage without its measured times then the stage keeps them', () => {
    // When - the answer carries the stage and its range alone
    const runStage = runStageAtPoll(
      { stage: 'simulating', floor: lastMeasuredStage.floor, max: lastMeasuredStage.max },
      lastMeasuredStage
    );

    // Then
    expect(runStage).toEqual(lastMeasuredStage);
  });

  test('given a poll in a new stage then the last stage’s range and times do not carry over', () => {
    // Given
    const outputsStage = {
      stage: 'outputs',
      floor: 90,
      max: 99,
      stageStartedAt: runTimeAfter(200_000),
      stageExpectedMs: 20_000,
    };

    // When
    const runStage = runStageAtPoll(outputsStage, lastMeasuredStage);

    // Then - the new stage, with the run's submission and typical lengths
    expect(runStage).toEqual({
      ...outputsStage,
      submittedAt: SUBMITTED_AT,
      expectedDurationMs: MEASURED_RUN_EXPECTED_MS,
      expectedDurationP90Ms: MEASURED_RUN_P90_MS,
    });
  });

  test('given a last stage without measured times then a poll without a stage keeps nothing of it', () => {
    // Given - a default plan's stage, as before the server measured anything
    const lastStage = { stage: 'simulating', floor: 5, max: 96 };

    // When
    const runStage = runStageAtPoll(undefined, lastStage);

    // Then
    expect(runStage).toBeUndefined();
  });
});

describe('a job the server replaced during the run', () => {
  const SUBMITTED_AT = runTimeAfter(1_000);
  const lastMeasuredStage = measuredSimulatingStage(runTimeAfter(30_000), SUBMITTED_AT);

  test('given a poll of a job submitted more than 30 s after the run’s then nothing of the earlier job carries over', () => {
    // Given - API v1 submitted a new job 10 minutes into the run
    const newJobQueued = { stage: 'queued', floor: 0, max: 1, submittedAt: runTimeAfter(600_000) };

    // When
    const runStage = runStageAtPoll(newJobQueued, lastMeasuredStage);

    // Then
    expect(runStage).toEqual(newJobQueued);
  });

  test('given a poll whose submission is less than 30 s later then it is the same job', () => {
    // Given - an answer that took 20 s longer to arrive than the last one
    const sameJob = { stage: 'simulating', floor: 10, max: 89, submittedAt: runTimeAfter(21_000) };

    // When
    const runStage = runStageAtPoll(sameJob, lastMeasuredStage);

    // Then - the earliest submission stays
    expect(runStage?.submittedAt).toBe(SUBMITTED_AT);
  });
});

describe('runProgressAt in a measured plan without a stage range', () => {
  test('given a poll without the stage’s range then the bar does not move by the whole run’s clock', () => {
    // Given - a second tab's first poll, 400 s into a run that typically takes 300 s,
    // whose stage fields were dropped on the way
    const state = {
      startedAt: RUN_STARTED_AT,
      runStage: {
        submittedAt: runTimeAfter(-400_000),
        stageStartedAt: runTimeAfter(-100_000),
        stageExpectedMs: 40_000,
        expectedDurationMs: MEASURED_RUN_EXPECTED_MS,
        expectedDurationP90Ms: MEASURED_RUN_P90_MS,
      },
    };

    // When
    const progress = runProgressAt(state, RUN_STARTED_AT, TYPICAL_RUN_ESTIMATE);

    // Then - not 88% by the whole run's clock
    expect(progress).toBe(0);
  });
});
