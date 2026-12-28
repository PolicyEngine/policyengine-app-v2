import RunProgress from '@/components/flagship/report/RunProgress';
import { ErrorState } from '@/components/flagship/states';

/**
 * What app v3's report section shows around a household's run: its
 * progress and its failure. The saved household report uses only the
 * time a run is expected to take.
 */

/** Both policies run at once; a household new to API v1 takes about three minutes. */
export const HOUSEHOLD_RUN_EXPECTED_MS = 3 * 60 * 1000;

/**
 * A household run on its way. Given when the run started, the bar carries
 * on from then when it mounts again, rather than from 0.
 */
export function HouseholdRunProgress({ startedAt }: { startedAt?: number } = {}) {
  return (
    <RunProgress
      title="Calculating this household"
      expectedMs={HOUSEHOLD_RUN_EXPECTED_MS}
      startedAt={startedAt}
    />
  );
}

/** A household run that failed, with API v1's reason and a way to try again. */
export function HouseholdRunFailure({
  error,
  onRetry,
}: {
  error: Error | null;
  onRetry: () => void;
}) {
  return (
    <ErrorState
      compact
      title="This household could not be calculated"
      description={
        // An API v1 message can carry a long unbroken path.
        error?.message && <span style={{ overflowWrap: 'anywhere' }}>{error.message}</span>
      }
      onRetry={onRetry}
    />
  );
}
