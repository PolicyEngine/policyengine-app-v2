import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

describe('ReportView cover', () => {
  test('given a report then its cover shows its name, what it is compared with, who it ran on and its actions', () => {
    // When
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ReportView
          title="Bigger CTC"
          sourceNote="Hand-built"
          provisions={[]}
          year="2026"
          output={createMockSocietyWideOutput()}
          calibration={null}
          trackRecord={null}
          populationLabel="Nationwide"
          customBaselineLabel="Prior law"
          coverActions={<button type="button">Save to my reports</button>}
        />
      </QueryClientProvider>
    );

    // Then
    const cover = within(screen.getByRole('banner'));
    expect(cover.getByRole('heading', { level: 1, name: 'Bigger CTC' })).toBeInTheDocument();
    expect(cover.getByText('Compared with Prior law')).toBeInTheDocument();
    expect(cover.getByText('Nationwide · 2026')).toBeInTheDocument();
    expect(cover.getByRole('button', { name: 'Save to my reports' })).toBeInTheDocument();
  });
});
