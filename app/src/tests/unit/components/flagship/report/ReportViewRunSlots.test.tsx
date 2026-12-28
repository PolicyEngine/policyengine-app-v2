import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { describe, expect, test, vi } from 'vitest';
import ReportView from '@/components/flagship/report/ReportView';
import { LocationProvider } from '@/contexts/LocationContext';
import { NavigationProvider } from '@/contexts/NavigationContext';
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
        populationLabel="Utah"
        coverRunDetails={['policyengine.py v. 4.18.11', 'Calculated Nov. 12, 2026']}
        notice={<section aria-label="These results are out of date" />}
      />
    </QueryClientProvider>
  );
}

/**
 * The report at an address (`search`), with run history and settings or none,
 * and the navigation it asks for recorded rather than followed.
 */
function renderWithRunHistory(
  search: string,
  runHistory?: ReactNode,
  sectionsOverride?: ReactNode,
  settings?: ReactNode
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const navigation = { push: vi.fn(), replace: vi.fn(), back: vi.fn() };
  render(
    <QueryClientProvider client={queryClient}>
      <LocationProvider value={{ pathname: '/us/report/3741', search }}>
        <NavigationProvider value={navigation}>
          <ReportView
            title="Bigger CTC"
            sourceNote="Hand-built"
            provisions={[]}
            year="2026"
            output={createMockSocietyWideOutput()}
            calibration={null}
            trackRecord={null}
            runHistory={runHistory}
            sectionsOverride={sectionsOverride}
            settings={settings}
          />
        </NavigationProvider>
      </LocationProvider>
    </QueryClientProvider>
  );
  return navigation;
}

const RUN_LIST = <ol aria-label="Runs of this report" />;
/** A view in place of the report's sections, as a budget window's All years view is. */
const EVERY_YEAR = <p>Every year of the window</p>;

describe('ReportView run slots', () => {
  test("given the run's details then the cover's place and year go on to them, each after an interpunct", () => {
    // When
    renderWithRunSlots();

    // Then
    const cover = screen.getByRole('banner');
    const runDetails = within(cover).getByText(
      'policyengine.py v. 4.18.11 · Calculated Nov. 12, 2026'
    );
    expect(runDetails.parentElement).toHaveTextContent(
      'Utah · 2026 · policyengine.py v. 4.18.11 · Calculated Nov. 12, 2026'
    );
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

  test('given run history then a Run history tab follows the other sections, and opening it changes the address', async () => {
    // Given
    const user = userEvent.setup();
    const navigation = renderWithRunHistory('', RUN_LIST);

    // When
    const tabNames = within(screen.getByRole('tablist', { name: 'Report sections' }))
      .getAllByRole('tab')
      .map((tab) => tab.textContent);
    await user.click(screen.getByRole('tab', { name: 'Run history' }));

    // Then
    expect(tabNames.at(-1)).toBe('Run history');
    expect(tabNames.slice(0, -1)).not.toContain('Run history');
    expect(navigation.push).toHaveBeenCalledWith('/us/report/3741?tab=runs');
  });

  test('given an address opening the Run history tab then the tab shows its heading and the run history', () => {
    // When
    renderWithRunHistory('?tab=runs', RUN_LIST);

    // Then
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Run history');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('heading', { name: 'Run history' })).toBeInTheDocument();
    expect(within(panel).getByRole('list', { name: 'Runs of this report' })).toBeInTheDocument();
  });

  test('given a view in place of the sections and run history then the view shows in an Overview tab, beside a Run history tab', async () => {
    // Given
    const user = userEvent.setup();
    const navigation = renderWithRunHistory('', RUN_LIST, EVERY_YEAR);

    // Then
    expect(
      within(screen.getByRole('tablist', { name: 'Report sections' }))
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toEqual(['Overview', 'Run history']);
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Overview');
    expect(
      within(screen.getByRole('tabpanel')).getByText('Every year of the window')
    ).toBeVisible();

    // When
    await user.click(screen.getByRole('tab', { name: 'Run history' }));

    // Then
    expect(navigation.push).toHaveBeenCalledWith('/us/report/3741?tab=runs');
  });

  test('given a view in place of the sections and an address opening the Run history tab then the tab shows the run history', () => {
    // When
    renderWithRunHistory('?tab=runs', RUN_LIST, EVERY_YEAR);

    // Then
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Run history');
    const panel = screen.getByRole('tabpanel');
    expect(within(panel).getByRole('heading', { name: 'Run history' })).toBeInTheDocument();
    expect(within(panel).getByRole('list', { name: 'Runs of this report' })).toBeInTheDocument();
    expect(screen.queryByText('Every year of the window')).not.toBeInTheDocument();
  });

  test('given a view in place of the sections and no run history then the view shows with no tabs', () => {
    // When
    renderWithRunHistory('?tab=runs', undefined, EVERY_YEAR);

    // Then
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByText('Every year of the window')).toBeVisible();
  });

  test('given a view in place of the sections and only settings then the view shows in an Overview tab, beside the settings', () => {
    // When
    renderWithRunHistory('?tab=settings', undefined, EVERY_YEAR, <p>The settings</p>);

    // Then
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Overview',
      'Report settings',
    ]);
    expect(within(screen.getByRole('tabpanel')).getByText('The settings')).toBeVisible();
    expect(screen.queryByText('Every year of the window')).not.toBeInTheDocument();
  });

  test('given no run history then there is no Run history tab, and an address naming it opens the Overview', () => {
    // When
    renderWithRunHistory('?tab=runs');

    // Then
    expect(screen.queryByRole('tab', { name: 'Run history' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Overview');
  });
});
