import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

function renderWithRunSlots() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="Bigger CTC"
        sourceNote="Hand-built"
        provisions={[]}
        year="2026"
        output={createMockSocietyWideOutput()}
        calibration={null}
        trackRecord={null}
        coverDetails={<p>Calculated with PolicyEngine.py 4.18.11</p>}
        notice={<section aria-label="These results are out of date" />}
      />
    </QueryClientProvider>
  );
}

describe('ReportView run slots', () => {
  test('given cover details then the report cover shows them under its heading', () => {
    // When
    renderWithRunSlots();

    // Then
    const cover = screen.getByRole('banner');
    expect(within(cover).getByText('Calculated with PolicyEngine.py 4.18.11')).toBeInTheDocument();
  });

  test('given a notice then it shows after the cover and before the report sections', () => {
    // When
    renderWithRunSlots();

    // Then
    const notice = screen.getByRole('region', { name: 'These results are out of date' });
    const sections = screen.getByRole('tablist', { name: 'Report sections' });
    expect(screen.getByRole('banner').compareDocumentPosition(notice)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    expect(notice.compareDocumentPosition(sections)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
