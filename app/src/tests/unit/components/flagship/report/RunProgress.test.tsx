import { act, render, screen } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import RunProgress, { runStageCaption } from '@/components/flagship/report/RunProgress';
import { clockProgress, runProgressValue } from '@/libs/calculations/runProgress';
import {
  MEASURED_RUN_P90_MS,
  MEASURED_STAGE_EXPECTED_MS,
  measuredSimulatingStage,
} from '@/tests/fixtures/libs/calculations/runProgressFixtures';

describe('runProgressValue', () => {
  test('given no run stage then the time estimate is the value', () => {
    expect(runProgressValue(40)).toBe(40);
  });

  test('given an estimate behind the stage then the stage start holds the bar', () => {
    expect(runProgressValue(30, { stage: 'reform', floor: 67, max: 96 })).toBe(67);
  });

  test('given an estimate past the stage then the bar waits below the next stage', () => {
    expect(runProgressValue(99, { stage: 'reform', floor: 67, max: 96 })).toBe(96);
  });

  test('given an estimate inside the stage then the estimate is the value', () => {
    expect(runProgressValue(80, { stage: 'reform', floor: 67, max: 96 })).toBe(80);
  });
});

describe('runStageCaption', () => {
  test('given a segmented run then the caption counts the regions', () => {
    expect(runStageCaption({ stage: 'simulating', segments: { completed: 19, total: 20 } })).toBe(
      'Running the regions, 19 of 20 done'
    );
  });

  test('given a stage the app does not know then there is no caption', () => {
    expect(runStageCaption({ stage: 'a_future_stage' })).toBeUndefined();
  });
});

describe('RunProgress', () => {
  test('given a run started before the page opened then the bar picks up at its age, not 0', () => {
    // Started two minutes ago on another page; a typical run takes four.
    render(
      <RunProgress
        title="Calculating the nationwide results"
        progress={0}
        expectedMs={4 * 60_000}
        startedAt={Date.now() - 2 * 60_000}
      />
    );

    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('2m');
    expect(status).toHaveTextContent('43%');
  });

  test('given a run stage then the stage names the line under the title', () => {
    render(
      <RunProgress
        title="Calculating the nationwide results"
        expectedMs={360000}
        progress={10}
        runStage={{ stage: 'reform', floor: 67, max: 96 }}
      />
    );

    expect(screen.getByText('Running the reform')).toBeInTheDocument();
    expect(screen.getByText(/67%/)).toBeInTheDocument();
  });

  test('given a queue detail then it is shown in place of the stage', () => {
    render(
      <RunProgress
        title="Calculating the nationwide results"
        expectedMs={360000}
        progress={1}
        detail="In queue, position 2"
        runStage={{ stage: 'queued', floor: 0, max: 24 }}
      />
    );

    expect(screen.getByText('In queue, position 2')).toBeInTheDocument();
    expect(screen.queryByText('Waiting for a worker')).not.toBeInTheDocument();
  });

  test('given a later stage range that starts lower then the bar does not move backwards', () => {
    const { rerender } = render(
      <RunProgress
        title="Calculating the nationwide results"
        expectedMs={360000}
        progress={20}
        runStage={{ stage: 'queued', floor: 0, max: 24 }}
      />
    );

    rerender(
      <RunProgress
        title="Calculating the nationwide results"
        expectedMs={360000}
        progress={21}
        runStage={{ stage: 'loading_data', floor: 3, max: 4 }}
      />
    );

    expect(screen.getByText(/· 20%/)).toBeInTheDocument();
  });

  test('given a run whose highest value is above its current stage then a new bar starts from that value', () => {
    // Given - a US nationwide run held at 24% while queued, now loading its data (3–4%),
    // shown again after the reader left it
    render(
      <RunProgress
        title="Calculating 2027"
        expectedMs={360000}
        progress={24}
        runStage={{ stage: 'loading_data', floor: 3, max: 4 }}
        startedAt={Date.now() - 30_000}
      />
    );

    // Then
    expect(screen.getByText(/· 24%/)).toBeInTheDocument();
  });

  describe('given the run’s first request is sent after the bar appears', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    test('then its elapsed time keeps counting from when the bar appeared', () => {
      // Given - a bill's bar appears while its reform policy is still being created
      vi.useFakeTimers();
      const barAppearedAt = Date.now();
      const typicalStateRunMs = 190_000;
      const policyCreationMs = 8_000;
      const { rerender } = render(
        <RunProgress title="Calculating the full results" expectedMs={typicalStateRunMs} />
      );
      act(() => vi.advanceTimersByTime(policyCreationMs));

      // When - the run's first request is sent, then 2 seconds pass
      rerender(
        <RunProgress
          title="Calculating the full results"
          expectedMs={typicalStateRunMs}
          progress={0}
          startedAt={barAppearedAt + policyCreationMs}
        />
      );
      act(() => vi.advanceTimersByTime(2_000));

      // Then - the elapsed time does not step back to the request's 2 seconds
      expect(screen.getByRole('status')).toHaveTextContent('10s');
    });
  });

  test('given a run past its typical time then the bar still moves and says it takes longer', () => {
    expect(clockProgress(60_000, 60_000)).toBe(85);
    expect(clockProgress(120_000, 60_000)).toBeGreaterThan(90);
    expect(clockProgress(600_000, 60_000)).toBeLessThan(95);
    render(
      <RunProgress
        title="Calculating this household"
        expectedMs={60_000}
        startedAt={Date.now() - 90_000}
      />
    );
    expect(screen.getByText('Taking longer than usual; still calculating')).toBeInTheDocument();
  });

  describe('given the server’s measured times', () => {
    /** The app's fixed estimate for a US nationwide run, which the server's times replace. */
    const APP_ESTIMATE_MS = 6 * 60_000;

    test('then the bar moves through the stage over the stage’s typical length', () => {
      // Given - the stage has run for its typical length; this browser asked a second ago
      const now = Date.now();
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={APP_ESTIMATE_MS}
          progress={10}
          runStage={measuredSimulatingStage(now - MEASURED_STAGE_EXPECTED_MS, now - 270_000)}
          startedAt={now - 1_000}
        />
      );

      // Then - 10 + 79 × 85 / 95 ≈ 81%
      expect(screen.getByText(/· 81%/)).toBeInTheDocument();
    });

    test('then the elapsed time counts from the job’s submission', () => {
      // Given - another reader's request submitted the job 2 minutes before this browser asked
      const now = Date.now();
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={APP_ESTIMATE_MS}
          progress={5}
          runStage={{ stage: 'simulating', floor: 5, max: 96, submittedAt: now - 125_000 }}
          startedAt={now - 5_000}
        />
      );

      // Then
      expect(screen.getByRole('status')).toHaveTextContent('2m 5s');
    });

    test('then a run past the app’s typical time but not its 90th percentile does not say it takes longer', () => {
      // Given - submitted 6.5 minutes ago, in a stage the app has no caption for; the
      // app's typical run is 6 minutes, the server's 90th percentile 7
      const now = Date.now();
      const submittedAt = now - (APP_ESTIMATE_MS + MEASURED_RUN_P90_MS) / 2;
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={APP_ESTIMATE_MS}
          progress={50}
          runStage={{ ...measuredSimulatingStage(now - 60_000, submittedAt), stage: undefined }}
          startedAt={submittedAt}
        />
      );

      // Then
      expect(screen.queryByText(/longer than usual/)).not.toBeInTheDocument();
    });

    test('then a run past its 90th percentile says it takes longer than usual, with its stage', () => {
      // Given - submitted 8 minutes ago; typically 5, 7 at the 90th percentile
      const now = Date.now();
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={APP_ESTIMATE_MS}
          progress={50}
          runStage={measuredSimulatingStage(now - 60_000, now - 8 * 60_000)}
          startedAt={now - 8 * 60_000}
        />
      );

      // Then
      expect(screen.getByText('Running the regions; taking longer than usual')).toBeInTheDocument();
    });

    test('then the elapsed time counts from the job’s submission even when this browser asked first', () => {
      // Given - this browser asked 10 s ago; the server received the job 8 s ago
      const now = Date.now();
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={APP_ESTIMATE_MS}
          progress={5}
          runStage={{ stage: 'simulating', floor: 5, max: 96, submittedAt: now - 8_000 }}
          startedAt={now - 10_000}
          waitsForServerTime
        />
      );

      // Then
      expect(screen.getByRole('status')).toHaveTextContent('8s ·');
    });
  });

  describe('given an economy run waiting for the server’s time', () => {
    test('then its card shows no bar, time or percentage', () => {
      // Given - the answer that submitted the job, with no server times
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={6 * 60_000}
          progress={0}
          startedAt={Date.now() - 1_000}
          waitsForServerTime
        />
      );

      // Then
      expect(screen.getByText('Calculating the nationwide results')).toBeInTheDocument();
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).not.toHaveTextContent('%');
    });

    test('then a stale start time does not say it takes longer than usual', () => {
      // Given - a saved request time an hour old
      render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={6 * 60_000}
          progress={0}
          startedAt={Date.now() - 60 * 60_000}
          waitsForServerTime
        />
      );

      // Then
      expect(screen.queryByText(/longer than usual/)).not.toBeInTheDocument();
    });

    test('then once the server’s time arrives the bar starts from it, not from the wait', () => {
      // Given - a saved request time an hour old while waiting
      const now = Date.now();
      const { rerender } = render(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={6 * 60_000}
          progress={0}
          startedAt={now - 60 * 60_000}
          waitsForServerTime
        />
      );

      // When - the server says it received the job 10 s ago, running the regions (5–96%)
      rerender(
        <RunProgress
          title="Calculating the nationwide results"
          expectedMs={6 * 60_000}
          progress={0}
          runStage={{ stage: 'simulating', floor: 5, max: 96, submittedAt: now - 10_000 }}
          startedAt={now - 60 * 60_000}
          waitsForServerTime
        />
      );

      // Then - the stage's start, not the hour's 95%
      expect(
        screen.getByRole('progressbar', { name: 'Calculating the nationwide results, about 5%' })
      ).toBeInTheDocument();
    });
  });

  test('given the server replaced the job then the card follows the new job', () => {
    // Given - a measured run 10 minutes in, its bar at 86%
    const now = Date.now();
    const { rerender } = render(
      <RunProgress
        title="Calculating the nationwide results"
        expectedMs={6 * 60_000}
        progress={86}
        runStage={measuredSimulatingStage(now - 300_000, now - 600_000)}
        startedAt={now - 600_000}
        waitsForServerTime
      />
    );

    // When - API v1 submitted a new job a second ago, queued (0–1%)
    rerender(
      <RunProgress
        title="Calculating the nationwide results"
        expectedMs={6 * 60_000}
        progress={0}
        runStage={{ stage: 'queued', floor: 0, max: 1, submittedAt: now - 1_000 }}
        startedAt={now - 600_000}
        waitsForServerTime
      />
    );

    // Then
    expect(screen.getByRole('status')).toHaveTextContent('1s · 0%');
  });
});
