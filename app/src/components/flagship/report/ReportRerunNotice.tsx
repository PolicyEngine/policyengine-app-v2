import { useId } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import type { V2PackageVersions } from '@/api/v2ReportRuns';
import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import { Button, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { runVersionsText, type RerunOffer } from '@/libs/flagship/reportRunVersions';
import type { RunStage } from '@/types/calculation';

/** Where the page's re-run stands. */
export type ReportRerunState =
  /** None asked for, or the last one finished and its results show. */
  | { status: 'idle' }
  /** Its runs calculate; the earlier results stay on the page meanwhile. */
  | {
      status: 'running';
      force: boolean;
      /** The versions it calculates on; unknown until API v1 answers, if the page never read them. */
      versions?: V2PackageVersions;
      /** One line under the bar, e.g. how many of a budget window's years are done. */
      detail?: string;
      runStage?: RunStage;
      /** When its run started (epoch ms). */
      startedAt?: number;
    }
  /** One of its runs failed, or could not start; the earlier results stay. */
  | { status: 'failed'; force: boolean; message: string };

interface ReportRerunNoticeProps {
  countryId: string;
  offer: RerunOffer;
  rerun: ReportRerunState;
  /** How long a run like this one typically takes, for the progress bar. */
  expectedMs: number;
  onRerun: (options: { force: boolean }) => void;
}

const EARLIER_RESULTS_NOTE = 'The results below are from the earlier run.';

/** The out-of-date notice: what changed, and the one action that brings the results up to date. */
function OutOfDateNotice({
  sentence,
  actionLabel,
  onAction,
}: {
  sentence: string;
  actionLabel: string;
  onAction: () => void;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: spacing.md,
        padding: spacing.lg,
        border: `1px solid ${colors.warning}`,
        borderRadius: spacing.radius.feature,
        // The warning yellow, tinted, as ErrorState marks a warning.
        background: `${colors.warning}1a`,
      }}
    >
      <IconAlertTriangle
        size={20}
        aria-hidden
        color={colors.text.warning}
        style={{ flexShrink: 0, marginTop: 2 }}
      />
      <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
        <Text
          id={titleId}
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
            color: colors.text.primary,
          }}
        >
          These results are out of date
        </Text>
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          A new version of the model has been released since this report was calculated. {sentence}
        </Text>
        <Button size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      </Stack>
    </section>
  );
}

/**
 * Above a report's results: whether they are out of date, and the action
 * that runs the report again. A run on older versions than API v1 runs
 * now is marked out of date, with a re-run, or, when someone else has
 * already run the report on the current versions, that newer result to
 * join. An admin may recalculate a report on the same versions. While a
 * re-run calculates its progress shows here, over the earlier results;
 * if it fails, they stay, with the error and a way to try again.
 */
export default function ReportRerunNotice({
  countryId,
  offer,
  rerun,
  expectedMs,
  onRerun,
}: ReportRerunNoticeProps) {
  if (rerun.status === 'running') {
    return (
      <Stack style={{ gap: spacing.sm }}>
        <RunProgress
          title={
            rerun.versions
              ? `Recalculating on ${runVersionsText(rerun.versions, countryId)}`
              : 'Recalculating on the current version of the model'
          }
          detail={rerun.detail}
          runStage={rerun.runStage}
          expectedMs={expectedMs}
          startedAt={rerun.startedAt}
        />
        <Text style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
          The results below are from the earlier run until the new one finishes.
        </Text>
      </Stack>
    );
  }
  if (rerun.status === 'failed') {
    return (
      <ErrorState
        compact
        title="The re-run failed"
        description={`${rerun.message} ${EARLIER_RESULTS_NOTE}`}
        onRetry={() => onRerun({ force: rerun.force })}
      />
    );
  }
  switch (offer.kind) {
    case 'out_of_date':
      return (
        <OutOfDateNotice
          sentence={`Re-run it to calculate the results on ${runVersionsText(offer.currentVersions, countryId)}.`}
          actionLabel="Re-run on the new version"
          onAction={() => onRerun({ force: false })}
        />
      );
    case 'newer_result': {
      const ready = offer.newerRun.status === 'succeeded';
      return (
        <OutOfDateNotice
          sentence={`Results on ${runVersionsText(offer.currentVersions, countryId)} are ${ready ? 'ready' : 'being calculated'}.`}
          actionLabel="Show the updated results"
          onAction={() => onRerun({ force: false })}
        />
      );
    }
    case 'recalculate':
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            Admin users only: calculate both simulations again on the same version.
          </Text>
          <Button size="sm" variant="outline" onClick={() => onRerun({ force: true })}>
            Recalculate on the same version
          </Button>
        </div>
      );
    default:
      return null;
  }
}
