import type { V2ListedRun } from '@/api/v2ReportRuns';

export interface ReportRunHistoryProps {
  countryId: string;
  /** The ID of the run the page shows, marked in the history. */
  shownRunId: string;
  /** The report's runs, newest first; none while they load or after they failed to. */
  runs: readonly V2ListedRun[] | undefined;
  runsFailed: boolean;
  onRetryRuns: () => void;
  /** The run the saved report shows as its current one, marked in the history. */
  currentRunId?: string | null;
  /** The page path of a run the history links to; none for a run it doesn't link. */
  runHref?: (run: V2ListedRun) => string | undefined;
  /** Opens a run's page path in this tab. */
  onOpenRun?: (href: string) => void;
}

/** Not built yet: renders nothing, so the tests written first fail on their assertions. */
export default function ReportRunHistory(_props: ReportRunHistoryProps) {
  return null;
}
