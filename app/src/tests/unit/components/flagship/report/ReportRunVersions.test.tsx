import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportRunVersions from '@/components/flagship/report/ReportRunVersions';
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

describe('ReportRunVersions', () => {
  test('given a US report then the line names the versions and the date its run was calculated', () => {
    // When
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={SHOWN_RUN}
        runs={HISTORY}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    );

    // Then
    expect(
      screen.getByText(
        'Calculated with PolicyEngine.py 4.18.11, policyengine-us 1.400.2 on November 12, 2026'
      )
    ).toBeInTheDocument();
  });

  test('given a UK report then the date is written the British way', () => {
    // When
    render(
      <ReportRunVersions
        countryId="uk"
        shownRun={SHOWN_RUN}
        runs={HISTORY}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    );

    // Then
    expect(
      screen.getByText(
        'Calculated with PolicyEngine.py 4.18.11, policyengine-uk 1.400.2 on 12 November 2026'
      )
    ).toBeInTheDocument();
  });

  test('given the run history opened then every run is listed newest first, marking the shown one', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={SHOWN_RUN}
        runs={HISTORY}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Run history' }));

    // Then
    const entries = within(screen.getByRole('list', { name: 'Run history' })).getAllByRole(
      'listitem'
    );
    expect(entries.map((entry) => entry.textContent)).toEqual([
      'November 26, 2026 · Calculating · PolicyEngine.py 4.20.0, policyengine-us 1.410.0',
      'November 12, 2026 · Failed · PolicyEngine.py 4.18.11, policyengine-us 1.400.2',
      'November 12, 2026 · Complete · PolicyEngine.py 4.18.11, policyengine-us 1.400.2 · Shown',
    ]);
  });

  test('given a run finished a day after it started then the cover and the history give the same date', async () => {
    // Given
    const user = userEvent.setup();
    const run = reportRunItem({ completed_at: '2026-11-13T12:00:00Z' });
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={run}
        runs={[run]}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Run history' }));

    // Then
    expect(
      screen.getByText(
        'Calculated with PolicyEngine.py 4.18.11, policyengine-us 1.400.2 on November 13, 2026'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('listitem')).toHaveTextContent(/^November 13, 2026 · Complete/);
  });

  test('given the runs still loading then the history says so', async () => {
    // Given
    const user = userEvent.setup();
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={SHOWN_RUN}
        runs={undefined}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Run history' }));

    // Then
    expect(screen.getByText('Loading the run history…')).toBeInTheDocument();
  });

  test('given the runs could not be read then the history offers to read them again', async () => {
    // Given
    const user = userEvent.setup();
    const retryRuns = vi.fn();
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={SHOWN_RUN}
        runs={undefined}
        runsFailed
        onRetryRuns={retryRuns}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Run history' }));
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(screen.getByText('Could not load the run history')).toBeInTheDocument();
    expect(retryRuns).toHaveBeenCalledTimes(1);
  });

  test('given a run that names no versions then the history says they were not recorded', async () => {
    // Given
    const user = userEvent.setup();
    const windowRun = budgetWindowRunItem({
      country_package_version: null,
      policyengine_version: null,
    });
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={SHOWN_RUN}
        runs={[windowRun]}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Run history' }));

    // Then
    expect(screen.getByRole('listitem')).toHaveTextContent(
      'November 12, 2026 · Complete · Versions not recorded'
    );
  });

  test('given links to other runs then each linked run opens by its link, and the current run is marked', async () => {
    // Given
    const user = userEvent.setup();
    const openRun = vi.fn();
    const currentPath = '/us/report/44444444-4444-4444-8444-444444444444';
    render(
      <ReportRunVersions
        countryId="us"
        shownRun={SHOWN_RUN}
        runs={[currentReportRunItem(), SHOWN_RUN]}
        runsFailed={false}
        onRetryRuns={vi.fn()}
        currentRunId={CURRENT_RUN_ID}
        runHref={(run) => (run.id === CURRENT_RUN_ID ? currentPath : undefined)}
        onOpenRun={openRun}
      />
    );
    await user.click(screen.getByRole('button', { name: 'Run history' }));
    const history = screen.getByRole('list', { name: 'Run history' });

    // Then
    expect(
      within(history)
        .getAllByRole('listitem')
        .map((entry) => entry.textContent)
    ).toEqual([
      'November 26, 2026 · Complete · PolicyEngine.py 4.20.0, policyengine-us 1.410.0 · Current · View',
      'November 12, 2026 · Complete · PolicyEngine.py 4.18.11, policyengine-us 1.400.2 · Shown',
    ]);
    const link = within(history).getByRole('link', { name: 'View' });
    expect(link).toHaveAttribute('href', currentPath);

    // When
    await user.click(link);

    // Then
    expect(openRun).toHaveBeenCalledWith(currentPath);
  });
});
