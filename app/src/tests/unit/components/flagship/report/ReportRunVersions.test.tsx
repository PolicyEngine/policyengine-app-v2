import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportRunVersions from '@/components/flagship/report/ReportRunVersions';
import { reportRunItem } from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

const SHOWN_RUN = reportRunItem();

describe('ReportRunVersions', () => {
  test('given a US report then it names the .py version and the day its run was calculated, without the country package', () => {
    // When
    render(<ReportRunVersions countryId="us" shownRun={SHOWN_RUN} />);

    // Then
    expect(
      screen.getByText('policyengine.py v. 4.18.11 · Calculated Nov. 12, 2026')
    ).toBeInTheDocument();
    expect(screen.queryByText(/policyengine-us/)).not.toBeInTheDocument();
  });

  test('given a UK report then the day is written the British way', () => {
    // When
    render(<ReportRunVersions countryId="uk" shownRun={SHOWN_RUN} />);

    // Then
    expect(
      screen.getByText('policyengine.py v. 4.18.11 · Calculated 12 Nov. 2026')
    ).toBeInTheDocument();
  });

  test('given a shown run then it offers no list of runs, which the Run history tab holds', () => {
    // When
    render(<ReportRunVersions countryId="us" shownRun={SHOWN_RUN} />);

    // Then
    expect(screen.queryByRole('button', { name: 'Run history' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Run history' })).not.toBeInTheDocument();
  });
});
