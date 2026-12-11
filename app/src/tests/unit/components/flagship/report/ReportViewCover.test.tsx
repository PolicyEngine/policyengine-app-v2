import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@test-utils';
import { describe, expect, test } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';

/** A report whose cover has nothing under its title, as a tracked bill's has. */
function renderWithTitleOnly() {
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
      />
    </QueryClientProvider>
  );
}

describe('ReportView cover', () => {
  test('given nothing to show under the title then the cover holds the title alone, with no empty details under it', () => {
    // When
    renderWithTitleOnly();

    // Then
    const title = screen.getByRole('heading', { level: 1, name: 'Bigger CTC' });
    const titleAndDetails = title.closest('header')?.firstElementChild;
    expect(titleAndDetails?.children).toHaveLength(1);
    expect(titleAndDetails?.firstElementChild).toBe(title);
  });
});
