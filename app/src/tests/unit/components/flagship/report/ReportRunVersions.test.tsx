import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportRunVersions from '@/components/flagship/report/ReportRunVersions';
import { reportRunItem } from '@/tests/fixtures/api/publicApi/v2ReportRunMocks';

const SHOWN_RUN = reportRunItem();

describe('ReportRunVersions', () => {
  test('given a US report then the sentence names the versions and the date its run was calculated', () => {
    // When
    render(<ReportRunVersions countryId="us" shownRun={SHOWN_RUN} />);

    // Then
    expect(
      screen.getByText(
        'Calculated with PolicyEngine.py 4.18.11, policyengine-us 1.400.2 on November 12, 2026'
      )
    ).toBeInTheDocument();
  });

  test('given a UK report then the date is written the British way', () => {
    // When
    render(<ReportRunVersions countryId="uk" shownRun={SHOWN_RUN} />);

    // Then
    expect(
      screen.getByText(
        'Calculated with PolicyEngine.py 4.18.11, policyengine-uk 1.400.2 on 12 November 2026'
      )
    ).toBeInTheDocument();
  });

  test("given a shown run then the sentence is trimmed to its letters, as every line of a report's cover is", () => {
    // When
    render(<ReportRunVersions countryId="us" shownRun={SHOWN_RUN} />);

    // Then
    const sentence = screen.getByText(/^Calculated with/);
    expect(sentence.style.getPropertyValue('text-box')).toBe('trim-both cap alphabetic');
  });

  test('given a shown run then the sentence offers no list of runs, which the Run history tab holds', () => {
    // When
    render(<ReportRunVersions countryId="us" shownRun={SHOWN_RUN} />);

    // Then
    expect(screen.queryByRole('button', { name: 'Run history' })).not.toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Run history' })).not.toBeInTheDocument();
  });
});
