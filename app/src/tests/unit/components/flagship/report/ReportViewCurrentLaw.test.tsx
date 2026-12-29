import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import ReportView, { type ReportViewProps } from '@/components/flagship/report/ReportView';
import { LocationProvider } from '@/contexts/LocationContext';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import {
  UK_CURRENT_LAW_OUTPUT,
  US_CURRENT_LAW_OUTPUT,
} from '@/tests/fixtures/components/flagship/report/currentLawOverviewMocks';

/** The local areas' background run, which a report of current law alone never starts. */
const localAreaAutoStart = vi.fn<() => null>(() => null);
vi.mock('@/components/flagship/report/UKLocalAreaAutoStart', () => ({
  default: () => localAreaAutoStart(),
}));

// The Household tab waits for the model's variables: here they are loaded.
vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));

/** The notice that a reform changes nothing in the report's year. */
const noChangeNotice = () => screen.queryByRole('region', { name: 'No change in this year' });

function renderReport({
  countryId,
  output,
  currentLawResults,
  search,
}: {
  countryId: 'us' | 'uk';
  output: SocietyWideReportOutput;
  currentLawResults?: ReportViewProps['currentLawResults'];
  /** A fixed address's query, which names the tab to open; the page's own address when unset. */
  search?: string;
}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const report = (
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <ReportView
          title="Current law in 2026"
          sourceNote=""
          provisions={[]}
          year="2026"
          region={countryId}
          reformPolicyId={V2_CURRENT_LAW_POLICY_ID}
          baselinePolicyId={V2_CURRENT_LAW_POLICY_ID}
          output={output}
          calibration={null}
          trackRecord={null}
          overviewLead={<p>The dynamics did not load</p>}
          runHistory={<p>Two runs</p>}
          pythonCode={<p>import policyengine as pe</p>}
          settings={<p>Link households</p>}
          currentLawResults={currentLawResults}
        />
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>
  );
  const pathname = `/${countryId}/report/current-law`;
  render(
    search ? <LocationProvider value={{ pathname, search }}>{report}</LocationProvider> : report,
    countryId
  );
}

const tabNames = () =>
  within(screen.getByRole('tablist', { name: 'Report sections' }))
    .getAllByRole('tab')
    .map((tab) => tab.textContent);

describe('ReportView of current law alone', () => {
  beforeEach(() => {
    localAreaAutoStart.mockClear();
  });

  test.each([
    { country: 'US', countryId: 'us', output: US_CURRENT_LAW_OUTPUT },
    { country: 'UK', countryId: 'uk', output: UK_CURRENT_LAW_OUTPUT },
  ] as const)(
    'given results under current law of a report on the $country then they are its Overview, and no tab shows changes',
    ({ countryId, output }) => {
      // When
      renderReport({ countryId, output, currentLawResults: () => <p>Current law’s figures</p> });

      // Then
      expect(tabNames()).toEqual([
        'Overview',
        'Household',
        'Validation',
        'Python',
        'Run history',
        'Report settings',
      ]);
      // What could not be read is still said, above the figures.
      expect(screen.getByRole('tabpanel')).toHaveTextContent(
        /^The dynamics did not loadCurrent law’s figures$/
      );
      expect(screen.getByRole('button', { name: /open modify reform/i })).toBeInTheDocument();
      expect(noChangeNotice()).not.toBeInTheDocument();
      expect(localAreaAutoStart).not.toHaveBeenCalled();
    }
  );

  test('given results under current law that open a tab then that tab opens', async () => {
    // Given
    renderReport({
      countryId: 'us',
      output: US_CURRENT_LAW_OUTPUT,
      currentLawResults: (openSection) => (
        <button type="button" onClick={() => openSection('validation')}>
          Check the figures
        </button>
      ),
    });

    // When
    await userEvent.click(screen.getByRole('button', { name: 'Check the figures' }));

    // Then
    expect(await screen.findByRole('tab', { selected: true })).toHaveAccessibleName('Validation');
  });

  test.each(['economy', 'districts', 'breakdowns'])(
    'given an address naming the %s tab, which such a report has not, then its Overview opens',
    (tab) => {
      // When
      renderReport({
        countryId: 'us',
        output: US_CURRENT_LAW_OUTPUT,
        currentLawResults: () => <p>Current law’s figures</p>,
        search: `?tab=${tab}`,
      });

      // Then
      expect(screen.getByRole('tab', { selected: true })).toHaveAccessibleName('Overview');
      expect(screen.getByText('Current law’s figures')).toBeInTheDocument();
    }
  );

  test('given its Household and Validation tabs then neither speaks of a reform', async () => {
    // Given
    renderReport({
      countryId: 'us',
      output: US_CURRENT_LAW_OUTPUT,
      currentLawResults: () => <p>Current law’s figures</p>,
    });

    // When
    await userEvent.click(screen.getByRole('tab', { name: 'Household' }));

    // Then
    expect(
      await screen.findByText('See the net income of households that you describe.')
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Validation' }));
    expect(await screen.findByRole('heading', { name: 'External estimates' })).toBeInTheDocument();
    expect(screen.queryByText(/this reform/)).not.toBeInTheDocument();
  });

  test('given no such results then the report is drawn as a reform’s, with the tabs that show changes', () => {
    // When
    renderReport({ countryId: 'us', output: US_CURRENT_LAW_OUTPUT });

    // Then
    expect(tabNames()).toEqual(
      expect.arrayContaining(['Economic impacts', 'Districts', 'Breakdowns'])
    );
    expect(noChangeNotice()).toBeInTheDocument();
    expect(screen.getByText('The dynamics did not load')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explore economic impacts' })).toBeInTheDocument();
  });
});
