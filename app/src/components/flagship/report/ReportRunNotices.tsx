import type { ReactNode } from 'react';
import MissingParametersNotice from '@/components/flagship/MissingParametersNotice';
import ReportOtherRunNotice from '@/components/flagship/report/ReportOtherRunNotice';
import ReportRerunNotice from '@/components/flagship/report/ReportRerunNotice';
import { ErrorState } from '@/components/flagship/states';
import { Stack } from '@/components/ui';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import { spacing } from '@/designTokens';
import type { V2SaveCurrentRun } from '@/hooks/useV2SaveCurrentRun';
import type { RerunOffer } from '@/libs/flagship/reportRunVersions';

interface ReportRunNoticesProps {
  /**
   * First, above the run notices, e.g. a reader's "Saved to your reports"
   * (ReportCopySavedNotice), so it sits 8px from them like the others.
   */
  leadingNotice?: ReactNode;
  countryId: string;
  /**
   * The page path of the saved report's current results, when the page
   * shows another of its runs (`?run=`); none when it shows the current one.
   */
  currentRunHref: string | null;
  onOpenRun: (href: string) => void;
  /** The reader's saved report could not be read: whether they own it is unknown. */
  ownerUnknown: boolean;
  onRetryOwner: () => void;
  /** The save of a re-run's run as the saved report's current one. */
  saveCurrentRun: V2SaveCurrentRun;
  /**
   * An economy report's page: a re-run's new runs of the households on its
   * Household tab could not all be saved as theirs; `retry` saves them.
   */
  unsavedHouseholdRuns?: { retry: () => void } | null;
  /** The run whose results the page shows. */
  shownRunId: string | undefined;
  /** Parameters the report's policies set that the current model no longer has. */
  missingParameters: readonly string[];
  /** Whether the reader may run the report again (ReportRerunNotice's `canRerun`). */
  mayRerun: boolean;
  /** The page shows the saved report's first run (ReportRerunNotice's `firstRun`). */
  firstRun: boolean;
  /** The reader opened another run while the re-run calculates. */
  openedOtherRun: boolean;
  offer: RerunOffer;
  reportRerun: ReportRerun;
  /** How long a run like this one typically takes, for the progress bar. */
  expectedMs: number;
}

/**
 * Above an API v2 report's results, on an economy, budget-window or
 * household report page: a link back to the current results when the page
 * shows another run, whether the reader's ownership is unknown, a re-run
 * whose new run could not be saved as current (or, on an economy report's
 * page, whose households' new runs could not be), parameters the current
 * model no longer has, and the re-run notice (ReportRerunNotice).
 */
export default function ReportRunNotices({
  leadingNotice,
  countryId,
  currentRunHref,
  onOpenRun,
  ownerUnknown,
  onRetryOwner,
  saveCurrentRun,
  unsavedHouseholdRuns,
  shownRunId,
  missingParameters,
  mayRerun,
  firstRun,
  openedOtherRun,
  offer,
  reportRerun,
  expectedMs,
}: ReportRunNoticesProps) {
  return (
    <Stack style={{ gap: spacing.sm }}>
      {leadingNotice}
      {currentRunHref && <ReportOtherRunNotice currentHref={currentRunHref} onOpen={onOpenRun} />}
      {ownerUnknown && (
        <ErrorState
          compact
          title="Could not check whether this saved report is yours"
          description="Running it again waits until that is known."
          onRetry={onRetryOwner}
        />
      )}
      {saveCurrentRun.failedRunId &&
        (saveCurrentRun.failedRunId === shownRunId ? (
          <ErrorState
            compact
            title="Could not save these results to the report"
            description="They show here, but the report opens on its earlier results until they are saved."
            onRetry={() => saveCurrentRun.retry()}
          />
        ) : (
          // The reader opened another run since: the unsaved results aren't
          // the ones shown, and saving them again leaves the link on the run
          // shown.
          <ErrorState
            compact
            title="Could not save the new results to the report"
            description="The re-run finished, but the report opens on its earlier results until its new results are saved."
            onRetry={() => saveCurrentRun.retry({ leaveLink: true })}
          />
        ))}
      {unsavedHouseholdRuns && (
        <ErrorState
          compact
          title="Could not save the households' new results"
          description="The households on the Household tab open on their earlier results until their new results are saved."
          onRetry={unsavedHouseholdRuns.retry}
        />
      )}
      {/* Beside the out-of-date notice, on every tab, as it says why that
          notice offers no re-run (app v3's API v1 page shows it on the
          overview only, with no re-run to explain). */}
      {missingParameters.length > 0 && (
        <MissingParametersNotice subject="This report" parameterPaths={[...missingParameters]}>
          Its stored results are shown as they were calculated.
        </MissingParametersNotice>
      )}
      <ReportRerunNotice
        countryId={countryId}
        canRerun={mayRerun}
        firstRun={firstRun}
        shownRunId={shownRunId}
        openedOtherRun={openedOtherRun}
        offer={offer}
        rerun={reportRerun.state}
        expectedMs={expectedMs}
        // A refusal shows in the notice, from the re-run's state.
        onRerun={(options) => void reportRerun.rerun(options).catch(() => undefined)}
      />
    </Stack>
  );
}
