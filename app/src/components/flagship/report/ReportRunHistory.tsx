import type { V2ListedRun } from '@/api/v2ReportRuns';
import { RunLink } from '@/components/flagship/report/ReportRunVersions';
import { Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { runDateText, runStatusLabel, runVersionsText } from '@/libs/flagship/reportRunVersions';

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

const ENTRY_STYLE: React.CSSProperties = {
  margin: 0,
  color: colors.text.primary,
  fontSize: typography.fontSize.sm,
};

const STATE_STYLE: React.CSSProperties = {
  margin: 0,
  color: colors.text.secondary,
  fontSize: typography.fontSize.sm,
};

const MARK_STYLE: React.CSSProperties = { fontWeight: typography.fontWeight.semibold };

/**
 * One run of the history: its date, status and versions, whether it is
 * the one shown or the saved report's current one, and a link to it.
 */
function RunHistoryEntry({
  run,
  shown,
  current,
  href,
  onOpen,
  countryId,
}: {
  run: V2ListedRun;
  shown: boolean;
  current: boolean;
  href: string | undefined;
  onOpen: ((href: string) => void) | undefined;
  countryId: string;
}) {
  const parts = [
    runDateText(run.completed_at ?? run.created_at, countryId),
    runStatusLabel(run.status),
    runVersionsText(run, countryId) ?? 'Versions not recorded',
  ];
  return (
    <li style={ENTRY_STYLE}>
      {parts.join(' · ')}
      {shown && (
        <>
          {' · '}
          <strong style={MARK_STYLE}>Shown</strong>
        </>
      )}
      {current && (
        <>
          {' · '}
          <strong style={MARK_STYLE}>Current</strong>
        </>
      )}
      {href && (
        <>
          {' · '}
          <RunLink href={href} onOpen={onOpen}>
            View
          </RunLink>
        </>
      )}
    </li>
  );
}

/**
 * The content of a report's "Run history" tab: every run of the report,
 * newest first, with its date, status and versions, the one shown and the
 * saved report's current one marked, and a link to each run `runHref`
 * names. While the runs load it says so; when they could not be read it
 * offers to read them again.
 */
export default function ReportRunHistory({
  countryId,
  shownRunId,
  runs,
  runsFailed,
  onRetryRuns,
  currentRunId,
  runHref,
  onOpenRun,
}: ReportRunHistoryProps) {
  if (runs) {
    return (
      <ol
        aria-label="Run history"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.sm,
          margin: 0,
          paddingLeft: spacing.lg,
        }}
      >
        {runs.map((run) => (
          <RunHistoryEntry
            key={run.id}
            run={run}
            shown={run.id === shownRunId}
            current={!!currentRunId && run.id === currentRunId}
            href={runHref?.(run)}
            onOpen={onOpenRun}
            countryId={countryId}
          />
        ))}
      </ol>
    );
  }
  if (runsFailed) {
    return (
      <div style={{ display: 'flex', alignItems: 'baseline', gap: spacing.sm }}>
        <Text style={STATE_STYLE}>Could not load the run history</Text>
        <button
          type="button"
          onClick={onRetryRuns}
          style={{
            padding: 0,
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            textDecoration: 'underline',
            ...STATE_STYLE,
          }}
        >
          Try again
        </button>
      </div>
    );
  }
  return <Text style={STATE_STYLE}>Loading the run history…</Text>;
}
