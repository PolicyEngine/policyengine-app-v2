import type { V2PackageVersions } from '@/api/v2ReportRuns';
import InfoNotice from '@/components/flagship/report/InfoNotice';
import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';
import { Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';
import {
  modelVersionText,
  runVersionsText,
  type RerunOffer,
} from '@/libs/flagship/reportRunVersions';

interface ReportRerunNoticeProps {
  countryId: string;
  /**
   * Whether the reader may run the report again: its owner may, a reader
   * of someone else's shared link may not (Anthony's decision of
   * 2026-12-02), so they see no out-of-date notice (Anthony, 2026-12-30:
   * "Let's make the box _and_ button only visible to the owner"). Nobody
   * may while the report's policies are being checked against the current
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
 * The out-of-date notice: the information box that names the newer model
 * version API v2 runs now ("A newer model version, policyengine.py v.
 * 6.25.3, is available", Anthony, 2026-12-30), with the action that brings
 * the results up to date when it is given.
 */
function OutOfDateNotice({
  currentVersions,
  action,
}: {
  currentVersions: V2PackageVersions;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <InfoNotice
      title={`A newer model version, ${modelVersionText(currentVersions.policyengine_version)}, is available`}
      action={action}
    />
  );
}

/**
 * Above a report's results: whether they are out of date, and the action
 * that runs the report again. For a run on older versions than API v2
 * runs now, a reader who may run the report again (`canRerun`) is told
 * which newer model version is available, with "Refresh results": a
 * re-run, which joins a run someone else already has on the current
 * versions. Any other
 * reader is told nothing, and sees the results as they are. An admin's
 * recalculation of a report on the same versions is a button in the row
 * with "Publish" (RecalculateButton), whose progress and error show here.
 * While a re-run calculates its progress shows here, over the earlier
 * results; if it fails, they stay, with the error and a way to try again.
 * A re-run the page started by itself, as its owner opened it out of date,
 * says it is updating the report, once API v2 names its new run; until
 * then the notice shows, without its action.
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
        return offer.kind === 'out_of_date' ? (
          <OutOfDateNotice currentVersions={offer.currentVersions} />
        ) : null;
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
          currentVersions={offer.currentVersions}
          action={{ label: 'Refresh results', onClick: () => onRerun({ force: false }) }}
        />
      ) : null;
    default:
      // An admin's recalculation on the same versions ('recalculate') is a
      // button in the row with "Publish" (RecalculateButton), not a notice.
      return null;
  }
}
