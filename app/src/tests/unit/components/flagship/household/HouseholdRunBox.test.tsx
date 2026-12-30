import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdRunBox from '@/components/flagship/household/HouseholdRunBox';
import type { HouseholdReportRunRequest } from '@/hooks/useRunHouseholdReport';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { SAVED_FAMILY } from '@/tests/fixtures/api/savedHouseholdMocks';
import {
  EXEMPTION_PATH,
  seedDeductionMetadata,
} from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  ARCHIVED_REFORM,
  EXEMPTION_AS_IT_IS_REFORM,
  EXEMPTION_CURRENT_LAW,
  HOUSEHOLD_REPORT_YEAR,
  LARGER_EXEMPTION_AMOUNT,
  LARGER_EXEMPTION_POLICY_ID,
  LARGER_EXEMPTION_REFORM,
  LARGER_EXEMPTION_WITH_ELASTICITY,
  LARGER_EXEMPTION_WITH_REMOVED_PARAMETER,
  REMOVED_PARAMETER,
  START_FAILED_MESSAGE,
} from '@/tests/fixtures/components/flagship/household/HouseholdRunBoxMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';

vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

vi.mock('@/hooks/useV3Parameters', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Parameters')>()),
  useEnsureV3Parameters: () => ({
    status: 'ready',
    message: null,
    waiting: false,
    retry: () => undefined,
  }),
}));

vi.mock('@/hooks/useV3Variables', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3Variables')>()),
  useV3Variables: () => ({ status: 'ready', message: null, retry: vi.fn() }),
}));

/** Whether the run fails to start, as the hook says when it does. */
const mockRunOutcome = vi.hoisted(() => ({ fails: false }));
const mockRun = vi.fn();
vi.mock('@/hooks/useRunHouseholdReport', async () => {
  const { useState } = await import('react');
  return {
    useRunHouseholdReport: () => {
      const [error, setError] = useState<string | null>(null);
      return {
        run: async (request: HouseholdReportRunRequest) => {
          mockRun(request);
          if (mockRunOutcome.fails) {
            setError(START_FAILED_MESSAGE);
          }
          return null;
        },
        isRunning: false,
        error,
      };
    },
  };
});

const mockFindReforms = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindReforms, create: vi.fn(), update: vi.fn() }),
}));

const BOX_TITLE = 'Create a report for this household';
const CURRENT_LAW_RUN = 'Create current-law report';
const REFORM_RUN = 'Create new report';

/** The box on the saved family, once the saved reforms have been read. */
async function renderBox() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <HouseholdRunBox savedHousehold={SAVED_FAMILY} />
    </QueryClientProvider>
  );
  await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  return { queryClient, box: screen.getByRole('region', { name: BOX_TITLE }) };
}

/** Chooses a saved reform by name in the box's reform choice. */
async function chooseReform(
  user: ReturnType<typeof userEvent.setup>,
  box: HTMLElement,
  reformName: string
) {
  await user.click(within(box).getByRole('button', { name: 'Reform: Current law' }));
  await user.click(await screen.findByRole('option', { name: reformName }));
}

describe('HouseholdRunBox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRunOutcome.fails = false;
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    // The model covers 2025 to 2027; the household is set up for 2026.
    seedDeductionMetadata();
    mockFindReforms.mockResolvedValue([]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
  });

  test('given a saved household then the box offers its year and current law, and runs a report of current law alone on its household', async () => {
    // Given
    const user = userEvent.setup();
    const { box } = await renderBox();
    expect(within(box).getByRole('button', { name: 'Reform: Current law' })).toBeInTheDocument();

    // When
    await user.click(within(box).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun).toHaveBeenCalledWith({
      savedHousehold: SAVED_FAMILY,
      year: HOUSEHOLD_REPORT_YEAR,
      title: 'Current law',
      provisions: [],
      reformId: null,
    });

    // And the year offered is the household's own alone, though the model covers others.
    await user.click(within(box).getByRole('button', { name: `Year: ${HOUSEHOLD_REPORT_YEAR}` }));
    await user.click(await screen.findByRole('combobox', { name: 'Report year' }));
    const years = await screen.findAllByRole('option');
    expect(years.map((option) => option.textContent)).toEqual([String(HOUSEHOLD_REPORT_YEAR)]);
  });

  test('given a saved reform chosen then the run sends its provisions, its name and its ID, and no stored policy', async () => {
    // Given
    mockFindReforms.mockResolvedValue([LARGER_EXEMPTION_REFORM, ARCHIVED_REFORM]);
    const user = userEvent.setup();
    const { box } = await renderBox();

    // When
    await user.click(within(box).getByRole('button', { name: 'Reform: Current law' }));
    expect(screen.queryByRole('option', { name: ARCHIVED_REFORM.label! })).not.toBeInTheDocument();
    await user.click(await screen.findByRole('option', { name: LARGER_EXEMPTION_REFORM.label! }));
    await user.click(within(box).getByRole('button', { name: REFORM_RUN }));

    // Then
    expect(
      within(box).getByRole('button', { name: `Reform: ${LARGER_EXEMPTION_REFORM.label}` })
    ).toBeInTheDocument();
    expect(mockRun).toHaveBeenCalledTimes(1);
    expect(mockRun).toHaveBeenCalledWith({
      savedHousehold: SAVED_FAMILY,
      year: HOUSEHOLD_REPORT_YEAR,
      title: LARGER_EXEMPTION_REFORM.label,
      provisions: [
        expect.objectContaining({
          path: EXEMPTION_PATH,
          baselineValue: EXEMPTION_CURRENT_LAW[2026],
          value: LARGER_EXEMPTION_AMOUNT,
        }),
      ],
      reformId: LARGER_EXEMPTION_REFORM.id,
    });
    // The run makes its policy from these values, as the reform's own page
    // does: the policy its save stored may describe the reform differently.
    expect(mockRun.mock.calls[0][0]).not.toHaveProperty('reformV2PolicyId');
    expect(LARGER_EXEMPTION_REFORM.v2PolicyId).toBe(LARGER_EXEMPTION_POLICY_ID);
  });

  test('given a reform saved with a dynamic parameter then it can be chosen, and the run sends it as a dynamic, apart from the policy', async () => {
    // Given: saved before dynamics had their own control, its stored policy
    // also sets the income elasticity, which API v2's policy check lists as missing
    mockFindReforms.mockResolvedValue([LARGER_EXEMPTION_WITH_ELASTICITY]);
    const user = userEvent.setup();
    const { box } = await renderBox();

    // When
    await user.click(within(box).getByRole('button', { name: 'Reform: Current law' }));
    const option = await screen.findByRole('option', {
      name: LARGER_EXEMPTION_WITH_ELASTICITY.label!,
    });
    expect(option).not.toHaveAttribute('aria-disabled', 'true');
    expect(option).not.toHaveTextContent('Uses parameters the model no longer has');
    await user.click(option);
    await user.click(within(box).getByRole('button', { name: REFORM_RUN }));

    // Then: the policy holds the exemption alone, and no stored policy sets the elasticity twice
    expect(mockRun).toHaveBeenCalledTimes(1);
    const request = mockRun.mock.calls[0][0] as HouseholdReportRunRequest;
    expect(request.provisions.map((provision) => provision.path)).toEqual([EXEMPTION_PATH]);
    expect(request.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
    expect(request).not.toHaveProperty('reformV2PolicyId');
  });

  test('given a reform that uses parameters the model no longer has then the run is refused', async () => {
    // Given: the reform is chosen, and its policy is then found to set a removed parameter
    mockFindReforms.mockResolvedValue([LARGER_EXEMPTION_REFORM]);
    const user = userEvent.setup();
    const { box, queryClient } = await renderBox();
    await chooseReform(user, box, LARGER_EXEMPTION_REFORM.label!);
    mockFindReforms.mockResolvedValue([LARGER_EXEMPTION_WITH_REMOVED_PARAMETER]);
    await act(() => queryClient.invalidateQueries({ queryKey: ['reforms'] }));

    // When
    const run = within(box).getByRole('button', { name: REFORM_RUN });
    await waitFor(() => expect(run).toBeDisabled());
    await user.click(run);

    // Then: the reason is on what holds the button, which a pointer reaches while it is off
    expect(run).not.toHaveAttribute('title');
    expect(
      within(box).getByTitle(`Uses parameters the model no longer has: ${REMOVED_PARAMETER}`)
    ).toContainElement(run);
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given a reform that changes nothing then the run is refused', async () => {
    // Given
    mockFindReforms.mockResolvedValue([EXEMPTION_AS_IT_IS_REFORM]);
    const user = userEvent.setup();
    const { box } = await renderBox();

    // When
    await chooseReform(user, box, EXEMPTION_AS_IT_IS_REFORM.label!);
    const run = within(box).getByRole('button', { name: REFORM_RUN });
    await user.click(run);

    // Then
    expect(run).toBeDisabled();
    expect(run).not.toHaveAttribute('title');
    expect(
      within(box).getByTitle('Adjust at least one value from current law to create a report')
    ).toContainElement(run);
    expect(mockRun).not.toHaveBeenCalled();
  });

  test('given the reform choice then it reads Reform: Current law', async () => {
    // When
    const { box } = await renderBox();

    // Then
    const reformChoice = within(box).getByRole('button', { name: 'Reform: Current law' });
    expect(within(reformChoice).getByText('Reform')).toBeInTheDocument();
    expect(within(reformChoice).getByText('Current law')).toBeInTheDocument();
    expect(within(box).queryByText('Compared with')).not.toBeInTheDocument();
  });

  test('given a start that fails then the box says so', async () => {
    // Given
    mockRunOutcome.fails = true;
    const user = userEvent.setup();
    const { box } = await renderBox();

    // When
    await user.click(within(box).getByRole('button', { name: CURRENT_LAW_RUN }));

    // Then: under the box, not in it
    const failure = await screen.findByRole('alert');
    expect(failure).toHaveTextContent(START_FAILED_MESSAGE);
    expect(box).not.toContainElement(failure);
    expect(box.compareDocumentPosition(failure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
