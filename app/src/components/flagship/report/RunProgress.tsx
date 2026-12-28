import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Progress, Spinner, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  clockProgress,
  hasServerTime,
  isLaterJob,
  runElapsedMs,
  runProgressAt,
  runProgressValue,
} from '@/libs/calculations/runProgress';
import { formatElapsed } from '@/libs/flagship/reportStages';
import type { RunStage } from '@/types/calculation';

/**
 * When the run started — `startedAt` when known and no later than the
 * mount (a run begun on another page), else when the component mounted —
 * and the time now, ticking each second. A run whose first request is sent
 * after its bar appears, such as a bill's while its reform policy is
 * created, counts from the mount, so its elapsed time never steps back.
 */
function useRunClock(startedAt?: number): { started: number; now: number } {
  const [mounted] = useState(() => Date.now());
  const started =
    typeof startedAt === 'number' && Number.isFinite(startedAt) && startedAt <= mounted
      ? startedAt
      : mounted;
  const [now, setNow] = useState(mounted);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return { started, now };
}

/**
 * When a report's run started (epoch ms): the latest of the stamps given
 * (the run's details this browser saved, and the API's record of it). A
 * report asked for again, its earlier run lost or failed, starts its clock
 * over, not from when it was first created.
 */
export function runStartedAt(...stamps: Array<string | null | undefined>): number | undefined {
  const times = stamps
    .map((stamp) => (stamp ? Date.parse(stamp) : Number.NaN))
    .filter((time) => Number.isFinite(time));
  return times.length > 0 ? Math.max(...times) : undefined;
}

/** The run's card. */
const CARD_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  width: '100%',
  maxWidth: 640,
  gap: spacing.sm,
  padding: spacing.lg,
  border: `1px solid ${colors.border.light}`,
  borderRadius: 12,
  background: colors.background.primary,
};

/**
 * The wait before a run has a bar: the report and its status still
 * loading. A spinner, not a card, so nothing stands empty on the page
 * until the run's own card arrives.
 */
export function RunLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: spacing.sm,
        padding: `${spacing['3xl']} 0`,
      }}
    >
      <Spinner size="md" aria-hidden />
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
        {label}…
      </Text>
    </div>
  );
}

/** Where a report page's results will be, while its run is all there is to show. */
export function RunWait({ children }: { children: ReactNode }) {
  return <Stack style={{ padding: `${spacing['2xl']} 0`, alignItems: 'center' }}>{children}</Stack>;
}

/** One line per stage the API reports; an unknown stage gets no line. */
export function runStageCaption(runStage?: RunStage): string | undefined {
  switch (runStage?.stage) {
    case 'queued':
      return 'Waiting for a worker';
    case 'loading_data':
      return 'Loading the data';
    case 'baseline':
      return 'Running current law';
    case 'reform':
      return 'Running the reform';
    case 'simulating':
      return runStage.segments
        ? `Running the regions, ${runStage.segments.completed} of ${runStage.segments.total} done`
        : 'Running the regions';
    case 'outputs':
      return 'Calculating the results';
    default:
      return undefined;
  }
}

/**
 * A society-wide run in progress, as a bar: what is running, how long it
 * has taken, and how far along it is. With the run's start time, the bar is
 * the shared progress model's value (runProgressAt): the stage's progress
 * over its typical length when the server measured it, else the clock since
 * the run started, held inside the stage the API reports; never below
 * `progress`, the highest value the run reached at a poll. Without one, the
 * bar is `progress` (or the clock since the bar appeared), held inside the
 * stage. The time taken counts from the job's submission once the server's
 * time has arrived (runElapsedMs). The stage names the line under the
 * title; past the 90th percentile of runs like this one, when the server
 * sent it, the line also says the run takes longer than usual. The bar
 * never moves backwards, except when the server replaces the run's job:
 * the bar and the time taken then start again with the new job, as a page
 * opened again would show them.
 *
 * An economy run's card (`waitsForServerTime`) shows no bar, time or
 * percentage until the server's time arrives: a spinner stands in their
 * place, and nothing the browser's clock gave before counts after.
 *
 * Give each run its own instance (`key`), so one run's highest value does
 * not carry over to another's bar.
 */
export default function RunProgress({
  title,
  progress,
  runStage,
  detail,
  expectedMs,
  note,
  startedAt,
  waitsForServerTime = false,
}: {
  /** e.g. "Calculating the nationwide results" */
  title: string;
  /**
   * 0–100, from the calculation status: with `startedAt`, the highest value
   * the run's bar reached at a poll; absent, the bar follows the clock.
   */
  progress?: number;
  /** The run's stage from the API, when it reports one. */
  runStage?: RunStage;
  /** One line under the title, e.g. a queue position. */
  detail?: string;
  /** How long a run like this one typically takes. */
  expectedMs: number;
  /** Extra copy under the bar, e.g. that later visits load from the cache. */
  note?: string;
  /**
   * When the run started (epoch ms), when known. A run started earlier, then
   * opened again, picks up where its clock is rather than at 0.
   */
  startedAt?: number;
  /** An economy run: no bar, time or percentage until `runStage` has the server's time. */
  waitsForServerTime?: boolean;
}) {
  const { started, now } = useRunClock(startedAt);
  const elapsed = runElapsedMs({ startedAt: started, runStage }, now);
  const estimate =
    typeof startedAt === 'number'
      ? runProgressAt({ startedAt: started, highestProgress: progress, runStage }, now, {
          expectedMs,
        })
      : runProgressValue(progress ?? clockProgress(elapsed, expectedMs), runStage);
  // The highest value shown so far: a stage's range can start lower than an
  // earlier estimate (a queued run's path is not known yet).
  const shown = useRef(0);
  // The job the value shown belongs to: a later job, which the server
  // submitted in the run's place (isLaterJob), starts the bar again.
  const shownJobSubmittedAt = useRef<number | undefined>(undefined);
  const waiting = waitsForServerTime && !hasServerTime(runStage);
  if (!waiting) {
    if (isLaterJob(runStage?.submittedAt, shownJobSubmittedAt.current)) {
      shown.current = 0;
    }
    shownJobSubmittedAt.current = runStage?.submittedAt ?? shownJobSubmittedAt.current;
    shown.current = Math.max(shown.current, estimate);
  }
  const value = shown.current;
  const percent = Math.max(0, Math.min(Math.round(value), 99));
  const stageLine = runStageCaption(runStage);
  const slowRunMs = runStage?.expectedDurationP90Ms;
  // Past the server's 90th percentile, when it sent one; else, as without
  // the server's times, past the typical time with no stage to name.
  const takingLonger =
    !waiting &&
    (typeof slowRunMs === 'number' ? elapsed > slowRunMs : !stageLine && elapsed > expectedMs);
  const line =
    detail ??
    (takingLonger
      ? stageLine
        ? `${stageLine}; taking longer than usual`
        : 'Taking longer than usual; still calculating'
      : stageLine);

  return (
    <Stack role="status" aria-live="polite" style={CARD_STYLE}>
      <Stack style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.md }}>
        <Text
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
          }}
        >
          {title}
        </Text>
        {!waiting && (
          <Text
            style={{
              margin: 0,
              marginLeft: 'auto',
              fontSize: typography.fontSize.xs,
              color: colors.text.secondary,
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
            }}
          >
            {formatElapsed(elapsed)} · {percent}%
          </Text>
        )}
      </Stack>
      {waiting ? (
        <Spinner size="sm" aria-hidden />
      ) : (
        <Progress value={value} aria-label={`${title}, about ${percent}%`} className="tw:h-2" />
      )}
      {line && (
        <Text style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.primary }}>
          {line}
        </Text>
      )}
      {note && (
        <Text style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
          {note}
        </Text>
      )}
    </Stack>
  );
}
