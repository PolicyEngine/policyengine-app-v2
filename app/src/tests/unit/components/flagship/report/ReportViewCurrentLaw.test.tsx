import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { V2_CURRENT_LAW_POLICY_ID } from '@/api/v2Reports';
import ReportView, { type ReportViewProps } from '@/components/flagship/report/ReportView';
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

/** The notice that a reform changes nothing in the report's year. */
const noChangeNotice = () => screen.queryByRole('region', { name: 'No change in this year' });

function renderReport({
  countryId,
  output,
  currentLawResults,
}: {
  countryId: 'us' | 'uk';
  output: SocietyWideReportOutput;
  currentLawResults?: ReportViewProps['currentLawResults'];
}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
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
          overviewLead={<p>What the reform is</p>}
          runHistory={<p>Two runs</p>}
          pythonCode={<p>import policyengine as pe</p>}
          settings={<p>Link households</p>}
          currentLawResults={currentLawResults}
        />
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>,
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
      const overview = screen.getByRole('tabpanel');
      expect(overview).toHaveTextContent(/^Current law’s figures$/);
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

  test('given no such results then the report is drawn as a reform’s, with the tabs that show changes', () => {
    // When
    renderReport({ countryId: 'us', output: US_CURRENT_LAW_OUTPUT });

    // Then
    expect(tabNames()).toEqual(
      expect.arrayContaining(['Economic impacts', 'Districts', 'Breakdowns'])
    );
    expect(noChangeNotice()).toBeInTheDocument();
    expect(screen.getByText('What the reform is')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Explore economic impacts' })).toBeInTheDocument();
  });
});
