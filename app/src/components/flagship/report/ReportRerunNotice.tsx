import { useId } from 'react';
import { IconAlertTriangle } from '@tabler/icons-react';
import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import { Button, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';
import { runVersionsText, type RerunOffer } from '@/libs/flagship/reportRunVersions';

interface ReportRerunNoticeProps {
  countryId: string;
  /**
   * Whether the reader may run the report again: its owner may, a reader
   * of someone else's shared link may not (Anthony's decision of
   * 2026-12-02), so they see the notice without its action. Nobody may
   * while the report's policies are being checked against the current
   * model, or once they set parameters it no longer has.
   */
  canRerun: boolean;
  /**
   * The page shows the saved report's first run, which hasn't succeeded:
   * the results below are its own so far, not an earlier run's, whether
   * it calculates or has failed.
   */
  firstRun?: boolean;
  /**
   * The run whose results the page shows. A re-run the page started by
   * itself shows its progress only once API v2 names another run: until
   * then, or when API v2 answers with this run, the page has nothing new
   * to wait for.
   */
  shownRunId?: string;
  /**
   * The reader opened another run while the re-run calculates: the page
   * stays on it, so the results below won't be replaced by the new ones.
   */
  openedOtherRun?: boolean;
  offer: RerunOffer;
  rerun: ReportRerunState;
  /** How long a run like this one typically takes, for the progress bar. */
  expectedMs: number;
  onRerun: (options: { force: boolean }) => void;
}

const EARLIER_RESULTS_NOTE = 'The results below are from the earlier run.';
const UNTIL_NEW_RUN_NOTE = 'The results below are from the earlier run until the new one finishes.';
const NEW_VERSION_RELEASED =
  'A new version of the model has been released since this report was calculated.';

/**
 * The out-of-date notice: what changed, and the one action that brings
 * the results up to date, for a reader who may take it.
 */
function OutOfDateNotice({
  sentence,
  action,
}: {
  sentence?: string;
  action?: { label: string; onClick: () => void };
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
          {NEW_VERSION_RELEASED}
          {sentence && ` ${sentence}`}
        </Text>
        {action && (
          <Button size="sm" onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </Stack>
    </section>
  );
}

/**
 * Above a report's results: whether they are out of date, and the action
 * that runs the report again. A run on older versions than API v2 runs
 * now is marked out of date, with a re-run, which joins a run someone
 * else already has on the current versions. An admin may recalculate a
 * report on the same versions. Only a reader who may run the report
 * again (`canRerun`) gets either action. While a re-run calculates its
 * progress shows here, over the earlier results; if it fails, they stay,
 * with the error and a way to try again. A re-run the page started by
 * itself, as its owner opened it out of date, says it is updating the
 * report, once API v2 names its new run; until then the notice shows,
 * without its action.
 */
export default function ReportRerunNotice({
  countryId,
  canRerun,
  firstRun = false,
  shownRunId,
  openedOtherRun = false,
  offer,
  rerun,
  expectedMs,
  onRerun,
}: ReportRerunNoticeProps) {
  if (rerun.status === 'running') {
    const versions = rerun.versions
      ? runVersionsText(rerun.versions, countryId)
      : 'the current version of the model';
    if (rerun.automatic && !firstRun) {
      const namesNewRun = Object.values(rerun.runs ?? {}).some((runId) => runId !== shownRunId);
      // Until then, the run shown is described as it is.
      if (!namesNewRun) {
        return offer.kind === 'out_of_date' ? <OutOfDateNotice /> : null;
      }
      return (
        <Stack style={{ gap: spacing.sm }}>
          <RunProgress
            title="Updating this report to the latest model version"
            detail={rerun.detail}
            expectedMs={expectedMs}
            startedAt={rerun.startedAt}
          />
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            {openedOtherRun
              ? `Calculating on ${versions}. ${NEW_VERSION_RELEASED}`
              : `Calculating on ${versions}. ${NEW_VERSION_RELEASED} ${UNTIL_NEW_RUN_NOTE}`}
          </Text>
        </Stack>
      );
    }
    return (
      <Stack style={{ gap: spacing.sm }}>
        <RunProgress
          title={firstRun ? `Calculating on ${versions}` : `Recalculating on ${versions}`}
          detail={rerun.detail}
          expectedMs={expectedMs}
          startedAt={rerun.startedAt}
        />
        {!firstRun && !openedOtherRun && (
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            {UNTIL_NEW_RUN_NOTE}
          </Text>
        )}
      </Stack>
    );
  }
  if (rerun.status === 'failed') {
    return (
      <ErrorState
        compact
        title={firstRun ? 'The calculation failed' : 'The re-run failed'}
        description={firstRun ? rerun.message : `${rerun.message} ${EARLIER_RESULTS_NOTE}`}
        // Kept from before the report could no longer be run: nothing to try.
        onRetry={canRerun ? () => onRerun({ force: rerun.force }) : undefined}
      />
    );
  }
  switch (offer.kind) {
    case 'out_of_date':
      return canRerun ? (
        <OutOfDateNotice
          sentence={`Re-run it to calculate the results on ${runVersionsText(offer.currentVersions, countryId)}.`}
          action={{ label: 'Re-run on the new version', onClick: () => onRerun({ force: false }) }}
        />
      ) : (
        <OutOfDateNotice />
      );
    case 'recalculate':
      return !canRerun ? null : (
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
