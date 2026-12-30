import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { BillHouseholdExamples } from '@/api/billFeed';
import ReportView from '@/components/flagship/report/ReportView';
import {
  GA_HOUSEHOLD_EXAMPLES,
  MEDIAN_FAMILY_EXAMPLE,
  SINGLE_PARENT_EXAMPLE,
} from '@/tests/fixtures/components/flagship/report/householdExamplesMocks';
import {
  CUSTOM_BASELINE_POLICY_ID,
  HOUSEHOLD_YEAR,
  REFORM_POLICY_ID,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';

const mockTrackHouseholdAdded = vi.fn();

/**
 * App v3 on API v1's routes: V3_API_ROUTES is 'v1', so the model's variables
 * are ready and the household builder shows without waiting for API v2's
 * variable catalog.
 */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

vi.mock('@/utils/analytics', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/analytics')>()),
  trackHouseholdAdded: (...args: unknown[]) => mockTrackHouseholdAdded(...args),
}));
vi.mock('@/api/household', () => ({ createHousehold: vi.fn() }));
vi.mock('@/api/householdCalculation', () => ({ fetchHouseholdCalculationWithBundle: vi.fn() }));
// The v2 household builder, tested on its own, stands in by the household it holds.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: ({ household, year, maritalStatus, numChildren }: any) => (
    <div aria-label="Household builder">
      {`${maritalStatus} · ${numChildren} · ${String(
        (Object.values(household.householdData.households ?? {})[0] as any)?.state_name?.[year] ??
          'no state'
      )}`}
    </div>
  ),
}));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => ({ isValid: true, errors: [] }) },
}));

const OPEN = { name: 'Open in the household builder' };
const POLICIES = { baselinePolicyId: CUSTOM_BASELINE_POLICY_ID, reformPolicyId: REFORM_POLICY_ID };

type ViewProps = {
  baselinePolicyId?: string;
  reformPolicyId?: string;
  householdExamples?: BillHouseholdExamples;
  householdExamplesOpenable?: boolean;
  runsBlocked?: boolean;
};

function reportView(queryClient: QueryClient, props: ViewProps) {
  return (
    <QueryClientProvider client={queryClient}>
      <ReportView
        title="GA HB 111"
        sourceNote=""
        provisions={[]}
        // The report runs a year before the examples: their inputs move to it.
        year={HOUSEHOLD_YEAR}
        region="state/ga"
        output={null}
        pending={<p>Waiting for the full results</p>}
        calibration={null}
        trackRecord={null}
        {...props}
      />
    </QueryClientProvider>
  );
}

function renderReport(props: ViewProps) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(reportView(queryClient, props));
  return {
    ...view,
    rerenderWith: (next: ViewProps) => view.rerender(reportView(queryClient, next)),
  };
}

const card = (label: string) => screen.getByRole('article', { name: label });
const householdTiles = () =>
  within(screen.getByRole('tablist', { name: 'Households' })).getAllByRole('tab');

describe('ReportView household examples', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test('given example households then the overview shows them', () => {
    renderReport({ ...POLICIES, householdExamples: GA_HOUSEHOLD_EXAMPLES });

    expect(
      screen.getByRole('heading', { name: 'How the bill affects three households' })
    ).toBeInTheDocument();
  });

  test('given no example households then the overview has no such section', () => {
    renderReport(POLICIES);

    expect(screen.queryByRole('heading', { name: /How the bill affects/ })).not.toBeInTheDocument();
  });

  test('given examples in the report’s year then the builder line names only the poverty thresholds', () => {
    // When
    renderReport({
      ...POLICIES,
      householdExamples: { ...GA_HOUSEHOLD_EXAMPLES, year: Number(HOUSEHOLD_YEAR) },
    });

    // Then
    expect(
      screen.getByText(
        'The household builder uses national poverty thresholds, so its results may differ from these cards.'
      )
    ).toBeInTheDocument();
  });

  test('given an example opened then the Household tab shows it in the builder, in the report year', async () => {
    // Given
    const user = userEvent.setup();
    renderReport({ ...POLICIES, householdExamples: GA_HOUSEHOLD_EXAMPLES });

    // When
    await user.click(within(card(SINGLE_PARENT_EXAMPLE.label)).getByRole('button', OPEN));

    // Then
    expect(screen.getByRole('tab', { name: 'Household' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('textbox', { name: 'Household name' })).toHaveValue(
      SINGLE_PARENT_EXAMPLE.label
    );
    expect(screen.getByLabelText('Household builder')).toHaveTextContent('single · 2 · GA');
    expect(mockTrackHouseholdAdded).toHaveBeenCalledWith({ countryId: 'us', householdCount: 1 });
  });

  test('given an example opened twice then it is added once, and another example adds a second', async () => {
    // Given
    const user = userEvent.setup();
    renderReport({ ...POLICIES, householdExamples: GA_HOUSEHOLD_EXAMPLES });
    const openFromOverview = async (label: string) => {
      await user.click(screen.getByRole('tab', { name: 'Overview' }));
      await user.click(within(card(label)).getByRole('button', OPEN));
    };

    // When
    await openFromOverview(SINGLE_PARENT_EXAMPLE.label);
    await openFromOverview(SINGLE_PARENT_EXAMPLE.label);
    await openFromOverview(MEDIAN_FAMILY_EXAMPLE.label);

    // Then
    expect(householdTiles()).toHaveLength(2);
    expect(screen.getByLabelText('Household builder')).toHaveTextContent('married · 2 · GA');
  });

  test('given an example added and another open then opening it again shows it', async () => {
    // Given
    const user = userEvent.setup();
    renderReport({ ...POLICIES, householdExamples: GA_HOUSEHOLD_EXAMPLES });
    for (const label of [SINGLE_PARENT_EXAMPLE.label, MEDIAN_FAMILY_EXAMPLE.label]) {
      await user.click(screen.getByRole('tab', { name: 'Overview' }));
      await user.click(within(card(label)).getByRole('button', OPEN));
    }

    // When
    await user.click(screen.getByRole('tab', { name: 'Overview' }));
    await user.click(within(card(SINGLE_PARENT_EXAMPLE.label)).getByRole('button', OPEN));

    // Then
    expect(householdTiles().map((tile) => tile.getAttribute('aria-selected'))).toEqual([
      'true',
      'false',
    ]);
  });

  test('given no policies yet then the household waits for the full results, and opens once they start', async () => {
    // Given
    const user = userEvent.setup();
    const { rerenderWith } = renderReport({ householdExamples: GA_HOUSEHOLD_EXAMPLES });

    // When
    await user.click(within(card(SINGLE_PARENT_EXAMPLE.label)).getByRole('button', OPEN));

    // Then
    expect(
      screen.getByText(`“${SINGLE_PARENT_EXAMPLE.label}” opens in the builder once they do.`)
    ).toBeInTheDocument();
    rerenderWith({ ...POLICIES, householdExamples: GA_HOUSEHOLD_EXAMPLES });
    expect(await screen.findByRole('textbox', { name: 'Household name' })).toHaveValue(
      SINGLE_PARENT_EXAMPLE.label
    );
  });

  test('given the household tab cannot run the bill then the examples offer no builder', () => {
    renderReport({
      ...POLICIES,
      householdExamples: GA_HOUSEHOLD_EXAMPLES,
      householdExamplesOpenable: false,
    });

    expect(screen.queryByRole('button', OPEN)).not.toBeInTheDocument();
  });

  test('given runs are blocked then the examples offer no builder', () => {
    renderReport({ ...POLICIES, householdExamples: GA_HOUSEHOLD_EXAMPLES, runsBlocked: true });

    expect(screen.queryByRole('button', OPEN)).not.toBeInTheDocument();
  });

  test('given an example whose household cannot open then only that card offers no builder', () => {
    renderReport({
      ...POLICIES,
      householdExamples: {
        ...GA_HOUSEHOLD_EXAMPLES,
        examples: [
          { ...SINGLE_PARENT_EXAMPLE, household: { people: { you: {} }, counties: {} } },
          MEDIAN_FAMILY_EXAMPLE,
        ],
      },
    });

    expect(screen.getAllByRole('button', OPEN)).toHaveLength(1);
    expect(
      within(card(SINGLE_PARENT_EXAMPLE.label)).queryByRole('button', OPEN)
    ).not.toBeInTheDocument();
  });
});
