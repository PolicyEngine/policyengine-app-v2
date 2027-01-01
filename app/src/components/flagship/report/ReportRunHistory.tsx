import { useState, type CSSProperties, type ReactNode } from 'react';
import type { V2ListedRun } from '@/api/v2ReportRuns';
import { ReportTableScroll, useReportTableStyles } from '@/components/flagship/report/ReportTable';
import { RunLink } from '@/components/flagship/report/RunLink';
import { Button, Checkbox, Skeleton, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import {
  runDateText,
  runKeyTexts,
  runStatusLabel,
  runVersionsText,
} from '@/libs/flagship/reportRunVersions';
import { PHONE_QUERY } from '@/libs/flagship/viewport';

/** The most runs compared at once: each further box is disabled while this many are checked. */
export const MOST_COMPARED_RUNS = 5;

/** A succeeded run's figure: still being read, unreadable, or in the Overview's words. */
export type RunFigure =
  | { state: 'loading' }
  | { state: 'unavailable' }
  | { state: 'ready'; text: string };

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
  /** The figure column's name: the Overview's first headline figure, such as "Budgetary impact". */
  figureTitle: string;
  /** Each succeeded run's figure, by run ID; a run with none is still being read. */
  figures: Readonly<Record<string, RunFigure>>;
  /** Draws the comparison of two or more checked runs, given oldest first. */
  renderComparison: (runs: readonly V2ListedRun[]) => ReactNode;
}

const STATE_STYLE: CSSProperties = {
  margin: 0,
  color: colors.text.secondary,
  fontSize: typography.fontSize.sm,
};

const MARK_STYLE: CSSProperties = { fontWeight: typography.fontWeight.semibold };

const headCell: CSSProperties = {
  padding: `${spacing.sm} ${spacing.md}`,
  textAlign: 'left',
  fontSize: typography.fontSize.sm,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.primary,
  background: colors.gray[50],
  whiteSpace: 'nowrap',
};

const bodyCell: CSSProperties = {
  padding: `${spacing.sm} ${spacing.md}`,
  textAlign: 'left',
  verticalAlign: 'middle',
  fontSize: typography.fontSize.sm,
  color: colors.text.primary,
};

/**
 * A run's text in the history: its date, status and versions, whether it
 * is the one shown or the saved report's current one, and a link to it.
 */
function RunText({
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
    <>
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
    </>
  );
}

/** A run's figure: its words, "Unavailable", a placeholder while it is read, or nothing. */
function FigureText({ figure }: { figure: RunFigure | undefined }) {
  if (!figure) {
    return null;
  }
  if (figure.state === 'loading') {
    return <Skeleton style={{ width: '12rem', height: '1em' }} />;
  }
  return <>{figure.state === 'ready' ? figure.text : 'Unavailable'}</>;
}

/** One run as the history draws it, with what its box needs. */
interface HistoryRow {
  run: V2ListedRun;
  /** Only a succeeded run has a figure and a box. */
  comparable: boolean;
  figure: RunFigure | undefined;
  /** "December 16, 2026 · policyengine.py v. 6.25.2", for the box's name. */
  key: string;
  checked: boolean;
  /** Its box can't be checked: its figure isn't read, or five others are checked. */
  disabled: boolean;
}

/**
 * The content of a report's "Run history" tab: a table of every run of the
 * report, newest first, with its date, status and versions, the one shown
 * and the saved report's current one marked, a link to each run `runHref`
 * names, each succeeded run's figure and a box to compare it. Two to five
 * checked runs are compared below the table, oldest first; checking reads
 * and writes nothing and leaves the address as it is. Below 768 px each run
 * is a block of its own. While the runs load it says so; when they could
 * not be read it offers to read them again.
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
  figureTitle,
  figures,
  renderComparison,
}: ReportRunHistoryProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  const tableStyles = useReportTableStyles();
  const [checkedIds, setCheckedIds] = useState<readonly string[]>([]);

  if (!runs) {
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

  const succeeded = runs.filter((run) => run.status === 'succeeded');
  // Keys among the runs that can be compared, a time added where two would read alike.
  const keyTexts = runKeyTexts(succeeded, countryId);
  const keyById = new Map(succeeded.map((run, index) => [run.id, keyTexts[index]]));
  const checkedRuns = succeeded
    .filter((run) => checkedIds.includes(run.id))
    .sort((first, second) => first.created_at.localeCompare(second.created_at));
  const full = checkedRuns.length >= MOST_COMPARED_RUNS;
  const rows: HistoryRow[] = runs.map((run) => {
    const comparable = run.status === 'succeeded';
    const figure = comparable ? (figures[run.id] ?? { state: 'loading' }) : undefined;
    const checked = comparable && checkedIds.includes(run.id);
    return {
      run,
      comparable,
      figure,
      key: keyById.get(run.id) ?? '',
      checked,
      disabled: !checked && (figure?.state !== 'ready' || full),
    };
  });
  const setChecked = (runId: string, checked: boolean) =>
    setCheckedIds((ids) =>
      checked ? [...ids.filter((id) => id !== runId), runId] : ids.filter((id) => id !== runId)
    );
  const box = (row: HistoryRow) =>
    row.comparable && (
      <Checkbox
        checked={row.checked}
        disabled={row.disabled}
        onCheckedChange={(checked) => setChecked(row.run.id, checked === true)}
        aria-label={`Compare the version of ${row.key}`}
      />
    );
  const runText = (row: HistoryRow) => (
    <RunText
      run={row.run}
      shown={row.run.id === shownRunId}
      current={!!currentRunId && row.run.id === currentRunId}
      href={runHref?.(row.run)}
      onOpen={onOpenRun}
      countryId={countryId}
    />
  );

  const history = phone ? (
    // Each run a block of its own, with the figure beside the column's name.
    <ul aria-label="Run history" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {rows.map((row) => (
        <li
          key={row.run.id}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: spacing.sm,
            padding: `${spacing.md} 0`,
            borderBottom: `1px solid ${colors.border.light}`,
            fontSize: typography.fontSize.sm,
            color: colors.text.primary,
          }}
        >
          <div>{runText(row)}</div>
          {row.comparable && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: spacing.md }}>
                <span style={{ color: colors.text.secondary }}>{figureTitle}</span>
                <span style={{ textAlign: 'right' }}>
                  <FigureText figure={row.figure} />
                </span>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
                {box(row)}
                Compare this version
              </label>
            </>
          )}
        </li>
      ))}
    </ul>
  ) : (
    <ReportTableScroll>
      <table
        aria-label="Run history"
        style={tableStyles.table({
          width: '100%',
          borderCollapse: 'collapse',
          fontFamily: typography.fontFamily.primary,
        })}
      >
        <thead>
          <tr>
            <th scope="col" style={tableStyles.head(headCell)}>
              Run
            </th>
            <th scope="col" style={tableStyles.head(headCell)}>
              {figureTitle}
            </th>
            <th scope="col" style={tableStyles.head({ ...headCell, textAlign: 'center' })}>
              Compare versions
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.run.id}
              style={tableStyles.row(index, { borderTop: `1px solid ${colors.border.light}` })}
            >
              <td style={tableStyles.cell(bodyCell)}>{runText(row)}</td>
              <td style={tableStyles.cell({ ...bodyCell, whiteSpace: 'nowrap' })}>
                <FigureText figure={row.figure} />
              </td>
              <td style={tableStyles.cell({ ...bodyCell, textAlign: 'center' })}>{box(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </ReportTableScroll>
  );

  return (
    <>
      {history}
      {checkedRuns.length > 1 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.lg }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: spacing.md }}>
            <Title order={3} style={{ margin: 0 }}>
              Comparing {checkedRuns.length} versions
            </Title>
            <Button
              variant="link"
              size="xs"
              style={{ padding: 0, height: 'auto' }}
              onClick={() => setCheckedIds([])}
            >
              Clear
            </Button>
          </div>
          {renderComparison(checkedRuns)}
        </div>
      )}
    </>
  );
}
