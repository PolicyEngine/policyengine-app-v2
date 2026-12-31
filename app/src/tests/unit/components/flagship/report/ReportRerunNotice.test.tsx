import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportRerunNotice from '@/components/flagship/report/ReportRerunNotice';
import {
  CURRENT_COUNTRY_PACKAGE_VERSION,
  CURRENT_POLICYENGINE_VERSION,
  currentVersions,
} from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

const EXPECTED_MS = 60_000;
const OUT_OF_DATE_TITLE = `A newer model version, policyengine.py v. ${CURRENT_POLICYENGINE_VERSION}, is available`;
const REFRESH_BUTTON = 'Refresh results';

describe('ReportRerunNotice', () => {
  test('given an out-of-date run then the information box names the newer .py version and offers to refresh the results', async () => {
    // Given
    const user = userEvent.setup();
    const rerun = vi.fn();
    render(
      <ReportRerunNotice
        countryId="us"
        canRerun
        offer={{ kind: 'out_of_date', currentVersions: currentVersions() }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={rerun}
      />
    );

    // When
    const notice = screen.getByRole('region', { name: OUT_OF_DATE_TITLE });
    await user.click(within(notice).getByRole('button', { name: REFRESH_BUTTON }));

    // Then
    expect(notice.querySelector('.tabler-icon-info-circle')).toBeInTheDocument();
    expect(notice.querySelector('.tabler-icon-alert-triangle')).not.toBeInTheDocument();
    expect(notice).not.toHaveTextContent('A new version of the model has been released');
    expect(notice).not.toHaveTextContent(CURRENT_COUNTRY_PACKAGE_VERSION);
    expect(rerun).toHaveBeenCalledWith({ force: false });
  });

  test("given an admin and a run on the current versions then nothing shows: the recalculation sits beside the page's title (RecalculateButton)", () => {
    // When
    const { container } = render(
      <ReportRerunNotice
        countryId="us"
        canRerun
        offer={{ kind: 'recalculate' }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={vi.fn()}
      />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });

  test('given nothing to offer then nothing shows', () => {
    // When
    const { container } = render(
      <ReportRerunNotice
        countryId="us"
        canRerun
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
        canRerun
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
        canRerun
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

  test('given a reader who may not re-run the report and an out-of-date run then it draws no notice', () => {
    // When
    const { container } = render(
      <ReportRerunNotice
        countryId="us"
        canRerun={false}
        offer={{ kind: 'out_of_date', currentVersions: currentVersions() }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={vi.fn()}
      />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });

  test('given an admin who may not re-run the report then no recalculation is offered', () => {
    // When
    const { container } = render(
      <ReportRerunNotice
        countryId="us"
        canRerun={false}
        offer={{ kind: 'recalculate' }}
        rerun={{ status: 'idle' }}
        expectedMs={EXPECTED_MS}
        onRerun={vi.fn()}
      />
    );

    // Then
    expect(container).toBeEmptyDOMElement();
  });
});
