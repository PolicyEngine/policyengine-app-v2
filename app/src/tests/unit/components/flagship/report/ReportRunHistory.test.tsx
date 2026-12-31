import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import type { V2ListedRun } from '@/api/v2ReportRuns';
import ReportRunHistory, {
  MOST_COMPARED_RUNS,
  type ReportRunHistoryProps,
} from '@/components/flagship/report/ReportRunHistory';
import { runDetailsParts } from '@/libs/flagship/reportRunVersions';
import {
  budgetWindowRunItem,
  CURRENT_RUN_ID,
  currentReportRunItem,
  FAILED_RUN_ID,
  reportRunItem,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

const SHOWN_RUN = reportRunItem();
const HISTORY = [
  currentReportRunItem({ status: 'running', completed_at: null }),
  reportRunItem({ id: FAILED_RUN_ID, status: 'failed' }),
  SHOWN_RUN,
];
const SHOWN_FIGURE = '$331.0m annual government cost';
const CURRENT_FIGURE = '$340.2m annual government cost';

/** The history of `runs`, with no figures and nothing drawn for a comparison unless given. */
function renderHistory(properties: Partial<ReportRunHistoryProps> = {}) {
  return render(
    <ReportRunHistory
      countryId="us"
      shownRunId={SHOWN_RUN.id}
      runs={HISTORY}
      runsFailed={false}
      onRetryRuns={vi.fn()}
      figureTitle="Budgetary impact"
      figures={{}}
      renderComparison={() => null}
      {...properties}
    />
  );
}

const historyTable = () => screen.getByRole('table', { name: 'Run history' });

/** Each run's row of the table, newest first, after the row of column names. */
const runRows = () => within(historyTable()).getAllByRole('row').slice(1);

/** Each run's "Run" cell, as it reads. */
const runCells = () => runRows().map((row) => within(row).getAllByRole('cell')[0].textContent);

/** A succeeded run, `daysLater` days after the shown one. */
const laterRun = (index: number, daysLater: number): V2ListedRun =>
  reportRunItem({
    id: `9${index}000000-0000-4000-8000-000000000000`,
    created_at: `2026-11-${String(12 + daysLater).padStart(2, '0')}T12:00:00Z`,
    completed_at: `2026-11-${String(12 + daysLater).padStart(2, '0')}T12:00:00Z`,
  });

describe('ReportRunHistory', () => {
  test('given the runs then every run is listed newest first, marking the shown one', () => {
    // When
    renderHistory();

    // Then
    expect(runCells()).toEqual([
      'November 26, 2026 · Calculating · PolicyEngine.py 4.20.0, policyengine-us 1.410.0',
      'November 12, 2026 · Failed · PolicyEngine.py 4.18.11, policyengine-us 1.400.2',
      'November 12, 2026 · Complete · PolicyEngine.py 4.18.11, policyengine-us 1.400.2 · Shown',
    ]);
    expect(
      within(historyTable())
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Run', 'Budgetary impact', 'Compare versions']);
  });

  test('given a run finished a day after it started then the run details and the history give the same day', () => {
    // Given
    const run = reportRunItem({ completed_at: '2026-11-13T12:00:00Z' });

    // When
    renderHistory({ shownRunId: run.id, runs: [run] });

    // Then
    expect(runDetailsParts(run, 'us')).toContain('Calculated Nov. 13, 2026');
    expect(runCells()[0]).toMatch(/^November 13, 2026 · Complete/);
  });

  test('given the runs still loading then the history says so', () => {
    // When
    renderHistory({ runs: undefined });

    // Then
    expect(screen.getByText('Loading the run history…')).toBeInTheDocument();
  });

  test('given the runs could not be read then the history offers to read them again', async () => {
    // Given
    const user = userEvent.setup();
    const retryRuns = vi.fn();
    renderHistory({ runs: undefined, runsFailed: true, onRetryRuns: retryRuns });

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(screen.getByText('Could not load the run history')).toBeInTheDocument();
    expect(retryRuns).toHaveBeenCalledTimes(1);
  });

  test('given a run that names no versions then the history says they were not recorded', () => {
    // Given
    const windowRun = budgetWindowRunItem({
      country_package_version: null,
      policyengine_version: null,
    });

    // When
    renderHistory({ runs: [windowRun] });

    // Then
    expect(runCells()[0]).toContain('November 12, 2026 · Complete · Versions not recorded');
  });

  test('given links to other runs then each linked run opens by its link, and the current run is marked', async () => {
    // Given
    const user = userEvent.setup();
    const openRun = vi.fn();
    const currentPath = '/us/report/44444444-4444-4444-8444-444444444444';
    renderHistory({
      runs: [currentReportRunItem(), SHOWN_RUN],
      currentRunId: CURRENT_RUN_ID,
      runHref: (run) => (run.id === CURRENT_RUN_ID ? currentPath : undefined),
      onOpenRun: openRun,
    });

    // Then
    expect(runCells()).toEqual([
      'November 26, 2026 · Complete · PolicyEngine.py 4.20.0, policyengine-us 1.410.0 · Current · View',
      'November 12, 2026 · Complete · PolicyEngine.py 4.18.11, policyengine-us 1.400.2 · Shown',
    ]);
    const link = within(historyTable()).getByRole('link', { name: 'View' });
    expect(link).toHaveAttribute('href', currentPath);

    // When
    await user.click(link);

    // Then
    expect(openRun).toHaveBeenCalledWith(currentPath);
  });

  test('given a failed and a running run then their rows have no figure and no box', () => {
    // When
    renderHistory({ figures: { [SHOWN_RUN.id]: { state: 'ready', text: SHOWN_FIGURE } } });

    // Then
    const [running, failed, shown] = runRows();
    for (const row of [running, failed]) {
      expect(within(row).getAllByRole('cell')[1]).toHaveTextContent(/^$/);
      expect(within(row).queryByRole('checkbox')).not.toBeInTheDocument();
    }
    expect(within(shown).getAllByRole('cell')[1]).toHaveTextContent(SHOWN_FIGURE);
    expect(
      within(shown).getByRole('checkbox', {
        name: 'Compare the version of November 12, 2026 · policyengine.py v. 4.18.11',
      })
    ).toBeEnabled();
  });

  test('given a run whose result could not be read then its row says Unavailable and its box is disabled', () => {
    // When
    renderHistory({
      runs: [currentReportRunItem(), SHOWN_RUN],
      figures: {
        [CURRENT_RUN_ID]: { state: 'unavailable' },
        [SHOWN_RUN.id]: { state: 'ready', text: SHOWN_FIGURE },
      },
    });

    // Then
    const [current, shown] = runRows();
    expect(within(current).getAllByRole('cell')[1]).toHaveTextContent('Unavailable');
    expect(within(current).getByRole('checkbox')).toBeDisabled();
    expect(within(shown).getByRole('checkbox')).toBeEnabled();
  });

  test('given one run checked then nothing follows the table', async () => {
    // Given
    const user = userEvent.setup();
    const renderComparison = vi.fn(() => <p>The comparison</p>);
    renderHistory({
      runs: [currentReportRunItem(), SHOWN_RUN],
      figures: {
        [CURRENT_RUN_ID]: { state: 'ready', text: CURRENT_FIGURE },
        [SHOWN_RUN.id]: { state: 'ready', text: SHOWN_FIGURE },
      },
      renderComparison,
    });

    // When
    await user.click(within(runRows()[0]).getByRole('checkbox'));

    // Then
    expect(within(runRows()[0]).getByRole('checkbox')).toBeChecked();
    expect(screen.queryByText(/^Comparing/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Clear' })).not.toBeInTheDocument();
    expect(screen.queryByText('The comparison')).not.toBeInTheDocument();
    expect(renderComparison).not.toHaveBeenCalled();
  });

  test('given two runs checked then Comparing 2 versions, Clear and the comparison follow the table, oldest first', async () => {
    // Given
    const user = userEvent.setup();
    const renderComparison = vi.fn((runs: readonly V2ListedRun[]) => (
      <p>Comparing the runs {runs.map((run) => run.id).join(' and ')}</p>
    ));
    renderHistory({
      runs: [currentReportRunItem(), SHOWN_RUN],
      figures: {
        [CURRENT_RUN_ID]: { state: 'ready', text: CURRENT_FIGURE },
        [SHOWN_RUN.id]: { state: 'ready', text: SHOWN_FIGURE },
      },
      renderComparison,
    });

    // When: the newer run is checked first
    await user.click(within(runRows()[0]).getByRole('checkbox'));
    await user.click(within(runRows()[1]).getByRole('checkbox'));

    // Then
    expect(screen.getByRole('heading', { name: 'Comparing 2 versions' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
    expect(
      screen.getByText(`Comparing the runs ${SHOWN_RUN.id} and ${CURRENT_RUN_ID}`)
    ).toBeInTheDocument();
    expect(
      historyTable().compareDocumentPosition(screen.getByRole('button', { name: 'Clear' }))
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('given five runs checked then every other box is disabled', async () => {
    // Given: six runs that succeeded
    const user = userEvent.setup();
    const runs = [5, 4, 3, 2, 1].map((index) => laterRun(index, index)).concat(SHOWN_RUN);
    renderHistory({
      runs,
      figures: Object.fromEntries(
        runs.map((run) => [run.id, { state: 'ready' as const, text: SHOWN_FIGURE }])
      ),
    });

    // When
    const boxes = within(historyTable()).getAllByRole('checkbox');
    for (const box of boxes.slice(0, MOST_COMPARED_RUNS)) {
      await user.click(box);
    }

    // Then
    expect(MOST_COMPARED_RUNS).toBe(5);
    expect(screen.getByRole('heading', { name: 'Comparing 5 versions' })).toBeInTheDocument();
    expect(boxes.slice(0, 5).every((box) => !(box as HTMLButtonElement).disabled)).toBe(true);
    expect(boxes[5]).toBeDisabled();
    expect(boxes[5]).not.toHaveAttribute('title');
  });

  test('given Clear then no box is checked and the comparison goes', async () => {
    // Given
    const user = userEvent.setup();
    renderHistory({
      runs: [currentReportRunItem(), SHOWN_RUN],
      figures: {
        [CURRENT_RUN_ID]: { state: 'ready', text: CURRENT_FIGURE },
        [SHOWN_RUN.id]: { state: 'ready', text: SHOWN_FIGURE },
      },
      renderComparison: () => <p>The comparison</p>,
    });
    for (const box of within(historyTable()).getAllByRole('checkbox')) {
      await user.click(box);
    }
    expect(screen.getByText('The comparison')).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Clear' }));

    // Then
    expect(
      within(historyTable())
        .getAllByRole('checkbox')
        .every((box) => box.getAttribute('aria-checked') === 'false')
    ).toBe(true);
    expect(screen.queryByText('The comparison')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Comparing/)).not.toBeInTheDocument();
  });
});
