import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportRerunNotice from '@/components/flagship/report/ReportRerunNotice';
import {
  currentReportRunItem,
  currentVersions,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

const EXPECTED_MS = 60_000;
const OUT_OF_DATE_TITLE = 'These results are out of date';

describe('ReportRerunNotice', () => {
  test('given an out-of-date run then it says a new model version was released and offers a re-run', async () => {
    // Given
    const user = userEvent.setup();
    const rerun = vi.fn();
    render(
      <ReportRerunNotice
        countryId="us"
        offer={{ kind: 'out_of_date', currentVersions: currentVersions() }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={rerun}
      />
    );

    // When
    const notice = screen.getByRole('region', { name: OUT_OF_DATE_TITLE });
    await user.click(within(notice).getByRole('button', { name: 'Re-run on the new version' }));

    // Then
    expect(notice).toHaveTextContent(
      'A new version of the model has been released since this report was calculated.'
    );
    expect(notice).toHaveTextContent('PolicyEngine.py 4.20.0, policyengine-us 1.410.0');
    expect(rerun).toHaveBeenCalledWith({ force: false });
  });

  test('given a newer result someone else calculated then it is offered, not shown', async () => {
    // Given
    const user = userEvent.setup();
    const rerun = vi.fn();
    render(
      <ReportRerunNotice
        countryId="us"
        offer={{
          kind: 'newer_result',
          currentVersions: currentVersions(),
          newerRun: currentReportRunItem(),
        }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={rerun}
      />
    );

    // When
    const notice = screen.getByRole('region', { name: OUT_OF_DATE_TITLE });
    await user.click(within(notice).getByRole('button', { name: 'Show the updated results' }));

    // Then
    expect(notice).toHaveTextContent(
      'Results on PolicyEngine.py 4.20.0, policyengine-us 1.410.0 are ready.'
    );
    expect(rerun).toHaveBeenCalledWith({ force: false });
  });

  test('given a newer run still calculating then it says the updated results are on their way', () => {
    // When
    render(
      <ReportRerunNotice
        countryId="us"
        offer={{
          kind: 'newer_result',
          currentVersions: currentVersions(),
          newerRun: currentReportRunItem({ status: 'running' }),
        }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={vi.fn()}
      />
    );

    // Then
    expect(screen.getByRole('region', { name: OUT_OF_DATE_TITLE })).toHaveTextContent(
      'Results on PolicyEngine.py 4.20.0, policyengine-us 1.410.0 are being calculated.'
    );
  });

  test('given an admin and a run on the current versions then a forced recalculation is offered', async () => {
    // Given
    const user = userEvent.setup();
    const rerun = vi.fn();
    render(
      <ReportRerunNotice
        countryId="us"
        offer={{ kind: 'recalculate' }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={rerun}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Recalculate on the same version' }));

    // Then
    expect(screen.queryByRole('region', { name: OUT_OF_DATE_TITLE })).not.toBeInTheDocument();
    expect(screen.getByText(/Admin users only/)).toBeInTheDocument();
    expect(rerun).toHaveBeenCalledWith({ force: true });
  });

  test('given nothing to offer then nothing shows', () => {
    // When
    const { container } = render(
      <ReportRerunNotice
        countryId="us"
        offer={{ kind: 'none' }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={vi.fn()}
      />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });

  test('given a re-run calculating then its progress shows over the earlier results, with no action', () => {
    // When
    render(
      <ReportRerunNotice
        countryId="us"
        offer={{ kind: 'out_of_date', currentVersions: currentVersions() }}
        rerun={{
          status: 'running',
          force: false,
          versions: currentVersions(),
          detail: 'Budget window: 3 of 10 years complete',
        }}
        expectedMs={EXPECTED_MS}
        onRerun={vi.fn()}
      />
    );

    // Then
    const progress = screen.getByRole('status');
    expect(progress).toHaveTextContent(
      'Recalculating on PolicyEngine.py 4.20.0, policyengine-us 1.410.0'
    );
    expect(progress).toHaveTextContent('Budget window: 3 of 10 years complete');
    expect(
      screen.getByText('The results below are from the earlier run until the new one finishes.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test('given a failed re-run then the earlier results stay and it can be tried again the same way', async () => {
    // Given
    const user = userEvent.setup();
    const rerun = vi.fn();
    render(
      <ReportRerunNotice
        countryId="us"
        offer={{ kind: 'recalculate' }}
        rerun={{ status: 'failed', force: true, message: 'The calculation failed (worker_lost).' }}
        expectedMs={EXPECTED_MS}
        onRerun={rerun}
      />
    );

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    const failure = screen.getByRole('alert');
    expect(failure).toHaveTextContent('The re-run failed');
    expect(failure).toHaveTextContent('The calculation failed (worker_lost).');
    expect(failure).toHaveTextContent('The results below are from the earlier run.');
    expect(rerun).toHaveBeenCalledWith({ force: true });
  });
});
