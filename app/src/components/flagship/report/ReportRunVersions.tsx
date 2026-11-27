import { useState } from 'react';
import type { V2ListedRun } from '@/api/v2ReportRuns';
import { Collapsible, CollapsibleContent, CollapsibleTrigger, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  runDateText,
  runStatusLabel,
  runVersionsText,
  type RunVersions,
} from '@/libs/flagship/reportRunVersions';

/** The run a report page shows, as its version line reads it. */
export type ShownRun = RunVersions & {
  id: string;
  status: V2ListedRun['status'];
  created_at: string;
  completed_at: string | null;
};

interface ReportRunVersionsProps {
  countryId: string;
  shownRun: ShownRun;
  /** The report's runs, newest first; none while they load or after they failed to. */
  runs: readonly V2ListedRun[] | undefined;
  runsFailed: boolean;
  onRetryRuns: () => void;
}

const LINE_STYLE: React.CSSProperties = {
  margin: 0,
  color: colors.primary[100],
  fontSize: typography.fontSize.xs,
};

/** One run of the history: its date, status and versions, and whether it is the one shown. */
function RunHistoryEntry({
  run,
  shown,
  countryId,
}: {
  run: V2ListedRun;
  shown: boolean;
  countryId: string;
}) {
  const parts = [
    runDateText(run.completed_at ?? run.created_at, countryId),
    runStatusLabel(run.status),
    runVersionsText(run, countryId) ?? 'Versions not recorded',
  ];
  return (
    <li style={LINE_STYLE}>
      {parts.join(' · ')}
      {shown && (
        <>
          {' · '}
          <strong style={{ fontWeight: typography.fontWeight.semibold }}>Shown</strong>
        </>
      )}
    </li>
  );
}

/**
 * Under a report's heading: which versions of the model calculated the
 * results shown, and when, with the report's run history to open below
 * it. Every run is listed newest first with its date, status and
 * versions, the one shown marked.
 */
export default function ReportRunVersions({
  countryId,
  shownRun,
  runs,
  runsFailed,
  onRetryRuns,
}: ReportRunVersionsProps) {
  const [open, setOpen] = useState(false);
  const versions = runVersionsText(shownRun, countryId);
  const calculatedOn = runDateText(shownRun.completed_at ?? shownRun.created_at, countryId);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.sm }}>
        <Text style={LINE_STYLE}>
          {versions
            ? `Calculated with ${versions} on ${calculatedOn}`
            : `Calculated on ${calculatedOn}`}
        </Text>
        <CollapsibleTrigger
          style={{
            padding: 0,
            border: 'none',
            background: 'none',
            cursor: 'pointer',
            textDecoration: 'underline',
            ...LINE_STYLE,
          }}
        >
          Run history
        </CollapsibleTrigger>
      </div>
      <CollapsibleContent style={{ marginTop: spacing.sm }}>
        {runs ? (
          <ol
            aria-label="Run history"
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: spacing.xs,
              margin: 0,
              paddingLeft: spacing.lg,
            }}
          >
            {runs.map((run) => (
              <RunHistoryEntry
                key={run.id}
                run={run}
                shown={run.id === shownRun.id}
                countryId={countryId}
              />
            ))}
          </ol>
        ) : runsFailed ? (
          <div style={{ display: 'flex', alignItems: 'baseline', gap: spacing.sm }}>
            <Text style={LINE_STYLE}>Could not load the run history</Text>
            <button
              type="button"
              onClick={onRetryRuns}
              style={{
                padding: 0,
                border: 'none',
                background: 'none',
                cursor: 'pointer',
                textDecoration: 'underline',
                ...LINE_STYLE,
              }}
            >
              Try again
            </button>
          </div>
        ) : (
          <Text style={LINE_STYLE}>Loading the run history…</Text>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
