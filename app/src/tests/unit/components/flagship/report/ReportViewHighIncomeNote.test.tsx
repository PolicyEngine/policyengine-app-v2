import type { ComponentProps } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

const NOTE =
  'Estimates for taxes on incomes above $1 million aren’t reliable right now, because the data behind them doesn’t match IRS records of incomes that high. We’re working on a fix.';

function renderReport(
  countryId: 'us' | 'uk',
  props: Partial<ComponentProps<typeof ReportView>> = {}
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="Bigger CTC"
        sourceNote="Hand-built"
        provisions={[]}
        year="2026"
        output={null}
        calibration={null}
        trackRecord={null}
        {...props}
      />
    </QueryClientProvider>,
    countryId
  );
}

describe('ReportView high-income note', () => {
  test('given US results then the overview, the charts and the districts carry it, and the household view does not', async () => {
    // Given
    const user = userEvent.setup();
    renderReport('us', { output: createMockSocietyWideOutput() });
    expect(screen.getByRole('note')).toHaveTextContent(NOTE);

    // When
    await user.click(screen.getByRole('tab', { name: 'Economic impacts' }));

    // Then
    expect(screen.getByRole('note')).toHaveTextContent(NOTE);

    await user.click(screen.getByRole('tab', { name: 'Districts' }));
    expect(screen.getByRole('note')).toHaveTextContent(NOTE);

    await user.click(screen.getByRole('tab', { name: 'Household' }));
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  test('given results for one state then the note shows', () => {
    renderReport('us', { region: 'state/ca', output: createMockSocietyWideOutput() });

    expect(screen.getByRole('note')).toHaveTextContent(NOTE);
  });

  test("given only a bill's stored estimates then the note shows", () => {
    renderReport('us', { storedMetrics: [{ value: '$1.0B', label: 'Annual government cost' }] });

    expect(screen.getByRole('note')).toHaveTextContent(NOTE);
  });

  test('given a view of every year in place of the sections then the note shows', () => {
    renderReport('us', { sectionsOverride: <p>Every year</p> });

    expect(screen.getByRole('note')).toHaveTextContent(NOTE);
  });

  test('given no results yet then there is no note', () => {
    renderReport('us');

    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });

  test('given a UK report then there is no note', () => {
    renderReport('uk', { output: createMockSocietyWideOutput() });

    expect(screen.queryByText(NOTE)).not.toBeInTheDocument();
  });
});
