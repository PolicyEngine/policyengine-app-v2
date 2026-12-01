import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { MAX_FAILED_POLLS, pollRun, runStageOf } from '@/libs/calculations/polledRun';
import { clockProgress } from '@/libs/calculations/runProgress';
import {
  COMPLETE_RESULT,
  computingRun,
  ERROR_RESPONSE,
  EXPECTED_MS,
  failedRun,
  FAILURE_MESSAGE,
  LOADING_DATA_RESPONSE,
  OK_RESPONSE,
  POLL_FAILURE,
  POLL_OPTIONS,
  QUEUED_RESPONSE,
  REQUEST_FAILURE_MESSAGE,
  STARTED_AT,
  TIME_LIMIT_MESSAGE,
  TIME_LIMIT_MS,
  UNREADABLE_MESSAGE,
  UNREADABLE_RESPONSE,
} from '@/tests/fixtures/libs/calculations/polledRunMocks';
import {
  DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS,
  MEASURED_QUEUED_PROGRESS_AFTER_2_S,
  MEASURED_QUEUED_RESPONSE_FIELDS,
  MEASURED_SIMULATING_RESPONSE_FIELDS,
  MEASURED_STAGE_EXPECTED_MS,
  MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH,
} from '@/tests/fixtures/libs/calculations/runProgressFixtures';

describe('pollRun', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(STARTED_AT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('given a first request still computing then the run starts its clock now', async () => {
    // When
    const run = await pollRun(async () => QUEUED_RESPONSE, undefined, POLL_OPTIONS);

    // Then
    expect(run).toEqual({
      status: 'computing',
      startedAt: STARTED_AT,
      result: null,
      progress: 0,
      stage: undefined,
      queuePosition: QUEUED_RESPONSE.queue_position,
    });
  });

  test('given a run computing for a while then the progress follows the clock', async () => {
    // Given
    const elapsed = EXPECTED_MS / 2;
    vi.setSystemTime(STARTED_AT + elapsed);

    // When
    const run = await pollRun(
      async () => QUEUED_RESPONSE,
      computingRun({ progress: 0 }),
      POLL_OPTIONS
    );

    // Then
    expect(run.progress).toBeCloseTo(clockProgress(elapsed, EXPECTED_MS));
  });

  test('given a measured stage then the progress follows the stage’s typical length', async () => {
    // Given - the stage has run for its typical length; the run was sent a second ago
    vi.setSystemTime(STARTED_AT + 1_000);
    const response = {
      ...QUEUED_RESPONSE,
      ...MEASURED_SIMULATING_RESPONSE_FIELDS,
      stage_elapsed_seconds: MEASURED_STAGE_EXPECTED_MS / 1000,
    };

    // When
    const run = await pollRun(async () => response, computingRun({ progress: 0 }), POLL_OPTIONS);

    // Then
    expect(run.progress).toBeCloseTo(MEASURED_STAGE_PROGRESS_AT_ITS_LENGTH, 1);
  });

  test('given the job submitted before the run was sent then the clock runs from the submission', async () => {
    // Given - another request submitted the job 150 s before this answer; the run was sent a second ago
    vi.setSystemTime(STARTED_AT + 1_000);
    const response = { ...QUEUED_RESPONSE, ...DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS };

    // When
    const run = await pollRun(async () => response, computingRun({ progress: 0 }), POLL_OPTIONS);

    // Then - held inside the stage's fixed range
    expect(run.progress).toBeCloseTo(clockProgress(150_000, EXPECTED_MS));
  });

  test('given a poll without the server’s times after one with them then the run keeps its submission time', async () => {
    // Given - the last poll measured the job's submission 150 s before its answer
    vi.setSystemTime(STARTED_AT + 1_000);
    const timedRun = await pollRun(
      async () => ({ ...QUEUED_RESPONSE, ...DEFAULT_PLAN_SIMULATING_RESPONSE_FIELDS }),
      computingRun({ progress: 0 }),
      POLL_OPTIONS
    );
    vi.setSystemTime(STARTED_AT + 3_000);

    // When
    const run = await pollRun(async () => LOADING_DATA_RESPONSE, timedRun, POLL_OPTIONS);

    // Then
    expect(run.runStage?.submittedAt).toBe(STARTED_AT + 1_000 - 150_000);
  });

  describe('given a run that waits for the server’s time', () => {
    const WAITING_OPTIONS = { ...POLL_OPTIONS, waitsForServerTime: true };

    /** The answer that submits the job, arriving 20 s after the request. */
    const slowSubmittingAnswer = async () => {
      vi.setSystemTime(STARTED_AT + 20_000);
      return QUEUED_RESPONSE;
    };

    test('then an answer without the server’s time gives no progress', async () => {
      // When
      const run = await pollRun(slowSubmittingAnswer, undefined, WAITING_OPTIONS);

      // Then
      expect(run.progress).toBe(0);
    });

    test('then the first answer with it starts inside its stage', async () => {
      // Given
      const submitted = await pollRun(slowSubmittingAnswer, undefined, WAITING_OPTIONS);
      vi.setSystemTime(STARTED_AT + 22_000);

      // When - a measured queued stage, 2 s in
      const run = await pollRun(
        async () => ({ ...QUEUED_RESPONSE, ...MEASURED_QUEUED_RESPONSE_FIELDS }),
        submitted,
        WAITING_OPTIONS
      );

      // Then - not the browser clock's 17% for the 20 s before
      expect(run.progress).toBeCloseTo(MEASURED_QUEUED_PROGRESS_AFTER_2_S, 1);
    });
  });

  test('given the server replaced the job then the progress follows the new job', async () => {
    // Given - a run 600 s in at 86%, its job submitted when the run was sent
    vi.setSystemTime(STARTED_AT + 600_000);
    const previous = computingRun({ progress: 86, runStage: { submittedAt: STARTED_AT } });

    // When - API v1 submitted a new job, queued for 1 s (0–1%)
    const run = await pollRun(
      async () => ({
        ...QUEUED_RESPONSE,
        stage: 'queued',
        progress: 0,
        progress_max: 1,
        elapsed_seconds: 1,
        stage_elapsed_seconds: 1,
      }),
      previous,
      POLL_OPTIONS
    );

    // Then
    expect(run.progress).toBeLessThanOrEqual(1);
  });

  test('given a reported stage then the clock is held inside it', async () => {
    // Given
    vi.setSystemTime(STARTED_AT + EXPECTED_MS);

    // When
    const run = await pollRun(
      async () => LOADING_DATA_RESPONSE,
      computingRun({ progress: 0 }),
      POLL_OPTIONS
    );

    // Then
    expect(run.progress).toBe(LOADING_DATA_RESPONSE.progress_max);
    expect(run.stage).toBe('loading_data');
  });

  test('given a stage that starts lower than the last poll then the progress never moves backwards', async () => {
    // Given
    const previous = computingRun({ progress: 60 });

    // When
    const run = await pollRun(async () => LOADING_DATA_RESPONSE, previous, POLL_OPTIONS);

    // Then
    expect(run.progress).toBe(60);
  });

  test('given a run still computing then its start time is kept', async () => {
    // Given
    vi.setSystemTime(STARTED_AT + 60_000);

    // When
    const run = await pollRun(async () => QUEUED_RESPONSE, computingRun(), POLL_OPTIONS);

    // Then
    expect(run.startedAt).toBe(STARTED_AT);
  });

  test('given a run that failed before then a new request starts a new clock', async () => {
    // Given
    const now = STARTED_AT + 60_000;
    vi.setSystemTime(now);

    // When
    const run = await pollRun(async () => QUEUED_RESPONSE, failedRun(), POLL_OPTIONS);

    // Then
    expect(run.startedAt).toBe(now);
  });

  test('given a run computing past the time limit then it fails with the time limit message', async () => {
    // Given
    vi.setSystemTime(STARTED_AT + TIME_LIMIT_MS + 1);

    // When
    const run = await pollRun(async () => QUEUED_RESPONSE, computingRun(), POLL_OPTIONS);

    // Then
    expect(run).toEqual({
      status: 'error',
      startedAt: STARTED_AT,
      result: null,
      error: TIME_LIMIT_MESSAGE,
    });
  });

  test('given an ok response then the run is complete with its result', async () => {
    // When
    const run = await pollRun(async () => OK_RESPONSE, computingRun(), POLL_OPTIONS);

    // Then
    expect(run).toEqual({ status: 'complete', startedAt: STARTED_AT, result: COMPLETE_RESULT });
  });

  test('given an ok result the run cannot read then it fails with why', async () => {
    // When
    const run = await pollRun(async () => UNREADABLE_RESPONSE, computingRun(), POLL_OPTIONS);

    // Then
    expect(run.status).toBe('error');
    expect(run.error).toBe(UNREADABLE_MESSAGE);
  });

  test('given an error response then the run fails with its error', async () => {
    // When
    const run = await pollRun(async () => ERROR_RESPONSE, computingRun(), POLL_OPTIONS);

    // Then
    expect(run.status).toBe('error');
    expect(run.error).toBe(ERROR_RESPONSE.error);
  });

  test('given an error response with no message then the run fails with the default message', async () => {
    // When
    const run = await pollRun(
      async () => ({ ...ERROR_RESPONSE, error: undefined }),
      computingRun(),
      POLL_OPTIONS
    );

    // Then
    expect(run.error).toBe(FAILURE_MESSAGE);
  });

  test('given a computing run whose polls fail then it keeps computing up to the tolerance', async () => {
    // Given
    let run = computingRun();

    // When
    for (let poll = 0; poll < MAX_FAILED_POLLS; poll++) {
      run = await pollRun(
        async () => {
          throw POLL_FAILURE;
        },
        run,
        POLL_OPTIONS
      );
      // Then
      expect(run.status).toBe('computing');
    }
    expect(run.failedPolls).toBe(MAX_FAILED_POLLS);
  });

  test('given one more failed poll than the tolerance then the run fails with that failure', async () => {
    // Given
    const previous = computingRun({ failedPolls: MAX_FAILED_POLLS });

    // When
    const run = await pollRun(
      async () => {
        throw POLL_FAILURE;
      },
      previous,
      POLL_OPTIONS
    );

    // Then
    expect(run).toEqual({
      status: 'error',
      startedAt: STARTED_AT,
      result: null,
      error: POLL_FAILURE.message,
    });
  });

  test('given a computing poll after failed polls then the count starts again', async () => {
    // When
    const run = await pollRun(
      async () => QUEUED_RESPONSE,
      computingRun({ failedPolls: 2 }),
      POLL_OPTIONS
    );

    // Then
    expect(run.failedPolls).toBeUndefined();
  });

  test('given a first request that fails then the run fails at once', async () => {
    // When
    const run = await pollRun(
      async () => {
        throw POLL_FAILURE;
      },
      undefined,
      POLL_OPTIONS
    );

    // Then
    expect(run.status).toBe('error');
    expect(run.error).toBe(POLL_FAILURE.message);
  });

  test('given a request failure message then a request that fails fails the run with it, not the thrown message', async () => {
    // When
    const run = await pollRun(
      async () => {
        throw POLL_FAILURE;
      },
      computingRun({ failedPolls: MAX_FAILED_POLLS }),
      { ...POLL_OPTIONS, requestFailureMessage: REQUEST_FAILURE_MESSAGE }
    );

    // Then
    expect(run.status).toBe('error');
    expect(run.error).toBe(REQUEST_FAILURE_MESSAGE);
  });
});

describe('runStageOf', () => {
  test('given a response with its stage range then it is the stage', () => {
    expect(runStageOf(LOADING_DATA_RESPONSE)).toEqual({
      stage: 'loading_data',
      floor: 10,
      max: 40,
    });
  });

  test('given a response without a stage range then there is none', () => {
    expect(runStageOf(QUEUED_RESPONSE)).toBeUndefined();
  });
});
