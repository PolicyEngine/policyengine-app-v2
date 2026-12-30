import { useEffect } from 'react';
import { configureStore } from '@reduxjs/toolkit';
import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor, within } from '@test-utils';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdImpactSection from '@/components/flagship/report/household/HouseholdImpactSection';
import metadataReducer from '@/reducers/metadataReducer';
import {
  BASELINE_POLICY_ID,
  BASELINE_RESULT,
  calculationResponse,
  CREATED_HOUSEHOLD_ID,
  HOUSEHOLD_YEAR,
  LOW_EARNER_BASELINE_RESULT,
  LOW_EARNER_REFORM_RESULT,
  NATIONAL_SPM_CONFIG,
  REFORM_POLICY_ID,
  REFORM_RESULT,
  REFORM_RESULT_LOSS,
  RIVERA_FAMILY_LARGER_CREDIT_RESULT,
  RIVERA_FAMILY_RESULT,
  UK_BASELINE_RESULT,
  UK_REFORM_RESULT,
  US_NET_INCOME_METADATA,
} from '@/tests/fixtures/libs/flagship/householdRunMocks';
import { createMockStateWithData } from '@/tests/fixtures/reducers/metadataReducerMocks';
import { chooseCounty, chooseThreshold } from '@/tests/fixtures/spm/spmChoiceActions';
import {
  LOCAL_THRESHOLD,
  LOS_ANGELES_COUNTY,
  NATIONAL_THRESHOLD,
  SPM_RECEIPT,
  SPM_THRESHOLD_LIST_LABEL,
} from '@/tests/fixtures/spm/spmMocks';
import type { MetadataState } from '@/types/metadata';

/** App v3 on API v1's routes: V3_API_ROUTES is 'v1'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v1',
}));

const mockCreateHousehold = vi.fn();
const mockFetchHouseholdCalculation = vi.fn();

vi.mock('@/api/household', () => ({
  createHousehold: (...args: unknown[]) => mockCreateHousehold(...args),
}));
/** How each policy's calculation was made, as its response says it: nothing unless a test sets it. */
const mockCalculationProvenance = vi.fn();
vi.mock('@/api/householdCalculation', () => ({
  fetchHouseholdCalculationWithBundle: async (...args: unknown[]) =>
    calculationResponse(
      await mockFetchHouseholdCalculation(...args),
      mockCalculationProvenance(...args)
    ),
}));

// Saving a calculated household to the user is tested on its own: here only
// what each household passes to it is checked.
const mockSaveCalculatedHousehold = vi.fn();
vi.mock('@/hooks/useFlagshipHousehold', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipHousehold')>()),
  useSaveCalculatedHousehold: (household: unknown) => mockSaveCalculatedHousehold(household),
}));

// The household builder is the v2 builder, tested on its own: here a stand-in
// makes the same calls it makes, so the section's own work is what is tested.
vi.mock('@/components/household/HouseholdBuilderForm', async () => {
  const { default: SPMGeographyChoice } = await import('@/components/household/SPMGeographyChoice');
  const { RESOLVED_CANONICAL_METADATA } = await import('@/tests/fixtures/spm/spmMocks');
  return {
    default: (props: any) => (
      <HouseholdBuilderStandIn
        {...props}
        SPMGeographyChoice={SPMGeographyChoice}
        // Model information loaded for the household's country, with SPM available.
        spmMetadata={{
          ...RESOLVED_CANONICAL_METADATA,
          currentCountry: props.household.countryId,
        }}
      />
    ),
  };
});

/** The builder's stand-in: the real SPM choice, as the builder shows it, and the builder's own calls. */
function HouseholdBuilderStandIn({
  household,
  year,
  maritalStatus,
  numChildren,
  onChange,
  onMaritalStatusChange,
  onNumChildrenChange,
  variablePickerCommon,
  personDisplayNameOf,
  labelInputs,
  SPMGeographyChoice,
  spmMetadata,
}: any) {
  return (
    <div
      aria-label="Household builder"
      data-featured={variablePickerCommon.map((input: any) => input.name).join(' ')}
      data-child-name={personDisplayNameOf?.('your first dependent') ?? 'your first dependent'}
      data-label-inputs={String(!!labelInputs)}
      data-place={['region', 'local_authority', 'brma']
        .map(
          (name) =>
            (Object.values(household.householdData.households ?? {})[0] as any)?.[name]?.[year] ??
            ''
        )
        .join(' ')}
    >
      <SPMGeographyChoice
        household={household}
        year={year}
        metadata={spmMetadata}
        onChange={onChange}
      />
      <span>{`${maritalStatus} · ${numChildren}`}</span>
      <span data-testid="state">
        {String(
          (Object.values(household.householdData.households ?? {})[0] as any)?.state_name?.[year] ??
            ''
        )}
      </span>
      <button type="button" onClick={() => onMaritalStatusChange('married')}>
        Married
      </button>
      <button type="button" onClick={() => onNumChildrenChange(2)}>
        Two children
      </button>
      {/* Like the builder's State field. */}
      <button
        type="button"
        onClick={() =>
          onChange(
            household.setGroupVariableAtYear(
              'households',
              'your household',
              'state_name',
              year,
              'CA'
            )
          )
        }
      >
        Live in California
      </button>
      <button
        type="button"
        onClick={() => {
          const { partnerKey } = household.deriveBuilderComposition(year);
          onChange(household.setPersonVariableAtYear(partnerKey, 'employment_income', year, 20000));
        }}
      >
        Partner earns 20000
      </button>
      {/* Like the builder's amounts: typed freely, committed when the field loses focus. */}
      <input
        aria-label="Your earnings"
        defaultValue=""
        onBlur={(event) =>
          event.currentTarget.value &&
          onChange(
            household.setPersonVariableAtYear(
              'you',
              'employment_income',
              year,
              Number(event.currentTarget.value)
            )
          )
        }
      />
    </div>
  );
}
// The v2 breakdowns, tested on their own: a stand-in shows what each is given.
vi.mock('@/components/flagship/report/household/HouseholdBreakdowns', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/components/flagship/report/household/HouseholdBreakdowns')
  >()),
  default: function BreakdownStandIn({ view, source, variationStartedAt, onVariationOpen }: any) {
    // As the real one: a variation output, opened, starts the household's variation run.
    const variation = view === 'earnings-variation' || view === 'marginal-tax-rates';
    useEffect(() => {
      if (variation) {
        onVariationOpen?.();
      }
    }, [variation, onVariationOpen]);
    return (
      <div
        aria-label="Breakdown"
        data-country={source.countryId}
        data-variation-started={variationStartedAt}
      >
        {[
          view,
          source.householdId,
          source.year,
          source.baselinePolicyId,
          source.reformPolicyId,
          source.baseline.households['your household'].household_net_income[source.year],
          source.reform.households['your household'].household_net_income[source.year],
        ].join(' · ')}
      </div>
    );
  },
  // The run's keeper, tested on its own: a stand-in shows that it is there.
  HouseholdVariationKeeper: ({ source }: any) => (
    <div data-testid="variation-kept">{source.householdId}</div>
  ),
}));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => ({ isValid: true, errors: [] }) },
}));

const storeWithMetadata = (metadata: Partial<MetadataState>) =>
  configureStore({
    reducer: { metadata: metadataReducer },
    preloadedState: { metadata: createMockStateWithData(metadata) },
  });

function renderSection({
  region,
  countryId = 'us',
  added = true,
  metadata,
}: {
  region?: string;
  countryId?: string;
  added?: boolean;
  /** The model information, once it has loaded: none unless a test gives it. */
  metadata?: Partial<MetadataState>;
} = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const section = (
    <QueryClientProvider client={queryClient}>
      <HouseholdImpactSection
        countryId={countryId}
        year={HOUSEHOLD_YEAR}
        region={region}
        baselinePolicyId={BASELINE_POLICY_ID}
        reformPolicyId={REFORM_POLICY_ID}
      />
    </QueryClientProvider>
  );
  const view = render(
    metadata ? <Provider store={storeWithMetadata(metadata)}>{section}</Provider> : section
  );
  // Most tests start from a household already added.
  if (added && (countryId === 'us' || countryId === 'uk')) {
    act(() => screen.getByRole('button', { name: 'Set up household' }).click());
  }
  return view;
}

/** Each policy's calculated household, from the reform's result. */
function calculateWith(reformResult: typeof REFORM_RESULT) {
  mockFetchHouseholdCalculation.mockImplementation(
    async (_country: string, _household: string, policyId: string) =>
      policyId === BASELINE_POLICY_ID ? BASELINE_RESULT : reformResult
  );
}

/** Opens a household, or the comparison, from the row of tiles. */
async function openTile(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  await user.click(
    within(screen.getByRole('tablist', { name: 'Households' })).getByRole('tab', { name })
  );
}

/** A result's headline number over a label. */
const headlineNumber = (result: HTMLElement, label: string) =>
  within(result).getByText(label).previousElementSibling?.textContent;

describe('HouseholdImpactSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCalculationProvenance.mockReset();
    mockCreateHousehold.mockResolvedValue({ result: { household_id: CREATED_HOUSEHOLD_ID } });
    calculateWith(REFORM_RESULT);
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
    Element.prototype.setPointerCapture ??= vi.fn();
    Element.prototype.releasePointerCapture ??= vi.fn();
  });

  afterEach(() => {
    focusManager.setFocused(undefined);
    onlineManager.setOnline(true);
  });

  test('given the section then only a button to add a household shows', () => {
    renderSection({ added: false });

    expect(screen.getByRole('button', { name: 'Set up household' })).toBeInTheDocument();
    expect(screen.queryByRole('generic', { name: 'Household builder' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Calculate' })).not.toBeInTheDocument();
    expect(mockCreateHousehold).not.toHaveBeenCalled();
  });

  test('given Set up household then the builder opens with nothing filled in', async () => {
    renderSection({ region: 'state/ny' });

    expect(screen.getByRole('generic', { name: 'Household builder' })).toHaveTextContent(
      'single · 0'
    );
    // No state, even on a state's report, and no earnings: the reader sets them.
    expect(screen.getByTestId('state')).toHaveTextContent('');
    expect(await screen.findByRole('button', { name: 'Calculate' })).toBeEnabled();
    expect(mockCreateHousehold).not.toHaveBeenCalled();
    expect(screen.queryByRole('region', { name: 'Household impact' })).not.toBeInTheDocument();
  });

  test('given another household then it opens, and each has its own builder and result', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Set up household' }));

    // The new household opens; the first waits behind its tile.
    expect(screen.queryByRole('region', { name: 'Household 1' })).not.toBeInTheDocument();
    const second = screen.getByRole('region', { name: 'Household 2' });
    await user.click(within(second).getByRole('button', { name: 'Married' }));
    await user.click(within(second).getByRole('button', { name: 'Calculate' }));
    expect(
      await within(second).findByRole('region', { name: 'Household impact' })
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole('tablist', { name: 'Households' })).getByRole('tab', {
        name: /^Household 2/,
      })
    ).toHaveTextContent('+$1,000 a year');

    await openTile(user, /^Household 1/);

    // The first household's inputs are its own, with nothing run.
    const first = screen.getByRole('region', { name: 'Household 1' });
    expect(within(first).getByRole('generic', { name: 'Household builder' })).toHaveTextContent(
      'single · 0'
    );
    expect(
      within(first).queryByRole('region', { name: 'Household impact' })
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Household 2' })).not.toBeInTheDocument();
  });

  test('given Calculate then the variation runs in the background, before its tab opens', async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    mockFetchHouseholdCalculation.mockImplementation(
      (_country: string, _household: string, policyId: string) =>
        new Promise((resolve) => {
          const result = policyId === BASELINE_POLICY_ID ? BASELINE_RESULT : REFORM_RESULT;
          const previous = finish;
          finish = () => {
            previous?.();
            resolve(result);
          };
        })
    );
    renderSection();
    expect(screen.queryByTestId('variation-kept')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    // The household is stored and still calculating: its variation runs beside it.
    expect(await screen.findByTestId('variation-kept')).toHaveTextContent(
      String(CREATED_HOUSEHOLD_ID)
    );
    expect(screen.getByRole('status')).toHaveTextContent('Calculating this household');

    finish();
    const result = await screen.findByRole('region', { name: 'Household impact' });
    await user.click(within(result).getByRole('tab', { name: 'Varying earnings' }));
    const startedAt = within(result).getByLabelText('Breakdown').dataset.variationStarted;
    expect(Number(startedAt)).toBeGreaterThan(0);

    // Another tab, then another household: the run is still held.
    await user.click(within(result).getByRole('tab', { name: 'Summary' }));
    await user.click(screen.getByRole('button', { name: 'Set up household' }));
    expect(screen.getByTestId('variation-kept')).toBeInTheDocument();

    await openTile(user, /^Household 1/);
    const back = await screen.findByRole('region', { name: 'Household impact' });
    await user.click(within(back).getByRole('tab', { name: 'Marginal tax rates' }));
    // The same run: its clock from when the household was stored.
    expect(within(back).getByLabelText('Breakdown').dataset.variationStarted).toBe(startedAt);
  });

  test('given changed inputs calculated again then a new variation runs for the new household', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(await screen.findByTestId('variation-kept')).toHaveTextContent(
      String(CREATED_HOUSEHOLD_ID)
    );

    mockCreateHousehold.mockResolvedValue({ result: { household_id: 999 } });
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    await user.click(screen.getByRole('button', { name: 'Married' }));
    await user.click(screen.getByRole('button', { name: 'Calculate again' }));

    await waitFor(() => expect(screen.getByTestId('variation-kept')).toHaveTextContent('999'));
    expect(screen.getAllByTestId('variation-kept')).toHaveLength(1);
  });

  test('given a household renamed then its tile and panel take the name', async () => {
    const user = userEvent.setup();
    renderSection();

    const name = screen.getByRole('textbox', { name: 'Household name' });
    await user.clear(name);
    await user.type(name, 'Family of four{Enter}');

    expect(screen.getByRole('region', { name: 'Family of four' })).toBeInTheDocument();
    expect(
      within(screen.getByRole('tablist', { name: 'Households' })).getByRole('tab', {
        name: /^Family of four/,
      })
    ).toBeInTheDocument();

    // An emptied name goes back to the household's own.
    await user.clear(name);
    await user.tab();
    expect(screen.getByRole('region', { name: 'Household 1' })).toBeInTheDocument();
  });

  test('given two households then Compare all lists each one, calculated or not', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });
    await user.click(screen.getByRole('button', { name: 'Set up household' }));

    // The comparison opens beside the heading, not among the tiles; no tile is selected meanwhile.
    expect(
      within(screen.getByRole('tablist', { name: 'Households' })).queryByText(/Compare all/)
    ).not.toBeInTheDocument();
    const compare = screen.getByRole('button', { name: 'Compare all (2)' });
    expect(compare).toHaveAttribute('aria-pressed', 'false');
    await user.click(compare);
    expect(compare).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('tab', { selected: true })).not.toBeInTheDocument();

    const table = screen.getByRole('table', { name: 'Households compared' });
    expect(within(table).getByRole('row', { name: /Household 1/ })).toHaveTextContent(
      '$72,000$73,000+$1,000'
    );
    expect(within(table).getByRole('row', { name: /Household 2/ })).toHaveTextContent(
      'Not calculated yet'
    );

    // A household's name opens it.
    await user.click(within(table).getByRole('button', { name: 'Household 2' }));
    expect(screen.getByRole('region', { name: 'Household 2' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Households compared' })).not.toBeInTheDocument();
  });

  test('given Compare all pressed again then the household open before it reopens', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Set up household' }));
    await openTile(user, /^Household 1/);

    await user.click(screen.getByRole('button', { name: 'Compare all (2)' }));
    await user.click(screen.getByRole('button', { name: 'Compare all (2)' }));

    expect(screen.getByRole('region', { name: 'Household 1' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Household 1/ })).toHaveAttribute(
      'aria-selected',
      'true'
    );
  });

  test('given one household then no Compare all shows', () => {
    renderSection();

    expect(screen.queryByRole('button', { name: /Compare all/ })).not.toBeInTheDocument();
  });

  test('given an amount still being typed then one click on Calculate again commits it and runs', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));

    // The field keeps focus: the inputs still read as calculated until it commits.
    await user.type(screen.getByRole('textbox', { name: 'Your earnings' }), '80000');
    expect(screen.getByText(/These inputs are calculated/)).toBeInTheDocument();
    // A browser drops a click whose press lands on a disabled button, even if
    // the press's blur enables it: so it is never disabled here, only marked so.
    const again = screen.getByRole('button', { name: 'Calculate again' });
    expect(again).toBeEnabled();
    expect(again).toHaveAttribute('aria-disabled', 'true');
    await user.click(again);

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(2));
  });

  test('given calculated inputs then Calculate again starts no run', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));

    await user.click(screen.getByRole('button', { name: 'Calculate again' }));

    expect(mockCreateHousehold).toHaveBeenCalledTimes(1);
  });

  test('given inputs changed after a result then the result says so and offers to calculate again', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });

    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    await user.click(screen.getByRole('button', { name: 'Married' }));
    await user.click(screen.getByRole('tab', { name: 'Results' }));

    expect(screen.getByText('The inputs changed after this result was calculated.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Calculate again' }));
    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(2));
  });

  test('given Remove then that household goes, and the others keep their inputs', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Set up household' }));
    await user.click(
      within(screen.getByRole('region', { name: 'Household 2' })).getByRole('button', {
        name: 'Married',
      })
    );
    await openTile(user, /^Household 1/);

    await user.click(screen.getByRole('button', { name: 'Remove Household 1' }));

    // The married household remains, opened, with its name and inputs.
    expect(screen.queryByRole('tab', { name: /^Household 1/ })).not.toBeInTheDocument();
    expect(
      within(screen.getByRole('region', { name: 'Household 2' })).getByRole('generic', {
        name: 'Household builder',
      })
    ).toHaveTextContent('married · 0');

    await user.click(screen.getByRole('button', { name: 'Remove Household 2' }));

    expect(screen.getByRole('button', { name: 'Set up household' })).toBeInTheDocument();
  });

  test('given the new household then it earns nothing, on national poverty thresholds', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(await screen.findByRole('button', { name: 'Calculate' }));

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
    const sent = mockCreateHousehold.mock.calls[0][0];
    expect(sent.data.people.you.employment_income).toEqual({ [HOUSEHOLD_YEAR]: 0 });
    expect(JSON.stringify(sent)).toContain('national');
  });

  test('given a US household then the SPM geography choice shows, on national thresholds', () => {
    renderSection();

    expect(screen.getByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })).toHaveTextContent(
      NATIONAL_THRESHOLD
    );
  });

  test('given local thresholds and a county then the household is sent with them', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Live in California' }));
    await chooseThreshold(user, LOCAL_THRESHOLD);
    await chooseCounty(user, LOS_ANGELES_COUNTY.name);
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
    const sent = mockCreateHousehold.mock.calls[0][0];
    expect(sent.spm).toEqual({ geography_kind: 'county' });
    expect(sent.data.households['your household'].county_fips).toEqual({
      [HOUSEHOLD_YEAR]: LOS_ANGELES_COUNTY.fips,
    });
  });

  test('given a calculation with SPM settings then no SPM methodology shows under the result', async () => {
    const user = userEvent.setup();
    mockCalculationProvenance.mockReturnValue({
      spm_config: NATIONAL_SPM_CONFIG,
      spm_provenance: SPM_RECEIPT,
    });
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const result = await screen.findByRole('region', { name: 'Household impact' });
    const pointMethodology = () =>
      within(result).queryByRole('region', { name: 'SPM point calculation methodology' });
    expect(pointMethodology()).not.toBeInTheDocument();
    await user.click(within(result).getByRole('tab', { name: 'Net income' }));
    expect(pointMethodology()).not.toBeInTheDocument();
  });

  test('given Calculate then the run shows its progress, then the change in net income', async () => {
    const user = userEvent.setup();
    let finish!: () => void;
    mockFetchHouseholdCalculation.mockImplementation(
      (_country: string, _household: string, policyId: string) =>
        new Promise((resolve) => {
          const result = policyId === BASELINE_POLICY_ID ? BASELINE_RESULT : REFORM_RESULT;
          const previous = finish;
          finish = () => {
            previous?.();
            resolve(result);
          };
        })
    );
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Calculating this household');
    // While it runs, its results lead, and its tile says it is calculating.
    expect(screen.getByRole('tab', { name: 'Results' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Calculate' })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /^Household 1/ })).toHaveTextContent('Calculating…');

    finish();

    const result = await screen.findByRole('region', { name: 'Household impact' });
    expect(headlineNumber(result, 'Annual net income gain')).toBe('$1,000');
    expect(headlineNumber(result, 'Annual net income after the reform')).toBe('$73,000');
    expect(headlineNumber(result, 'Net income · relative change')).toBe('1.4% increase');
    expect(result).toHaveTextContent('Single · no children · 2026');
  });

  test('given a run then switching away and back keeps its clock, not 0s', async () => {
    const user = userEvent.setup();
    // The run never ends here.
    mockFetchHouseholdCalculation.mockImplementation(() => new Promise(() => {}));
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(await screen.findByRole('status')).toHaveTextContent('0s · 0%');

    await user.click(screen.getByRole('button', { name: 'Set up household' }));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    // A minute later, back on the household that runs.
    const now = Date.now() + 60_000;
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      await openTile(user, /^Household 1/);
      expect(await screen.findByRole('status')).toHaveTextContent('1m 0s · 28%');
    } finally {
      clock.mockRestore();
    }
  });

  test('given a calculated household then it is passed on to be saved to the user', async () => {
    const user = userEvent.setup();
    renderSection();
    expect(mockSaveCalculatedHousehold).toHaveBeenLastCalledWith({
      countryId: 'us',
      household: undefined,
    });

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });

    expect(mockSaveCalculatedHousehold).toHaveBeenLastCalledWith({
      countryId: 'us',
      household: { id: String(CREATED_HOUSEHOLD_ID), name: 'Single · no children' },
    });
  });

  test('given a result then each tax, credit and benefit that changes is listed once', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const parts = await screen.findByRole('table', { name: 'What changes' });
    expect(within(parts).getByRole('row', { name: /Child Tax Credit/ })).toHaveTextContent(
      '$4,400$5,400+$1,000'
    );
    expect(within(parts).getByRole('row', { name: /Net income/ })).toHaveTextContent(
      '$72,000$73,000+$1,000'
    );
    // Neither the tax that the credit lowers, nor one that stays as it is.
    expect(within(parts).queryByRole('row', { name: /income tax/ })).not.toBeInTheDocument();
    // The result leads; the inputs open on their tab, with nothing to run again.
    expect(screen.queryByRole('button', { name: 'Calculate again' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    expect(screen.getByRole('button', { name: 'Calculate again' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByText(/These inputs are calculated/)).toBeInTheDocument();
  });

  test('given a loss then it reads with a minus sign', async () => {
    const user = userEvent.setup();
    calculateWith(REFORM_RESULT_LOSS);
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const result = await screen.findByRole('region', { name: 'Household impact' });
    expect(headlineNumber(result, 'Annual net income loss')).toBe('$900');
    expect(within(result).getByRole('row', { name: /SNAP/ })).toHaveTextContent('−$300');
  });

  test('given a reform that leaves the household alone then it says so', async () => {
    const user = userEvent.setup();
    calculateWith(BASELINE_RESULT);
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    expect(
      await screen.findByText("No change in this household's taxes or benefits.")
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('given a larger Child Tax Credit then the list above the table names it as the table does', async () => {
    const user = userEvent.setup();
    mockFetchHouseholdCalculation.mockImplementation(
      async (_country: string, _household: string, policyId: string) =>
        policyId === BASELINE_POLICY_ID ? RIVERA_FAMILY_RESULT : RIVERA_FAMILY_LARGER_CREDIT_RESULT
    );
    renderSection({ metadata: US_NET_INCOME_METADATA });

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const table = await screen.findByRole('table', { name: 'What changes' });
    expect(within(table).getByRole('row', { name: /Child Tax Credit/ })).toHaveTextContent(
      '+$2,800'
    );
    // Not the two amounts the model splits it into, $2,040 less tax and $760 paid out.
    expect(screen.getByText('What changes').parentElement).toHaveTextContent(
      /^What changesChild Tax Credit\+\$2,800$/
    );
  });

  test('given a result then a switcher offers the v2 breakdowns, each opened only when chosen', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const result = await screen.findByRole('region', { name: 'Household impact' });
    expect(
      within(result)
        .getAllByRole('tab')
        .map((tab) => tab.textContent)
    ).toEqual(['Summary', 'Net income', 'Varying earnings', 'Marginal tax rates']);
    // The summary first, and no breakdown until one is chosen.
    expect(within(result).getByRole('tab', { name: 'Summary' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    expect(within(result).getByRole('table', { name: 'What changes' })).toBeInTheDocument();
    expect(within(result).queryByLabelText('Breakdown')).not.toBeInTheDocument();

    await user.click(within(result).getByRole('tab', { name: 'Varying earnings' }));

    // The headline stays; the breakdown reads this household's run.
    expect(headlineNumber(result, 'Annual net income gain')).toBe('$1,000');
    expect(within(result).getByLabelText('Breakdown')).toHaveTextContent(
      `earnings-variation · ${CREATED_HOUSEHOLD_ID} · ${HOUSEHOLD_YEAR} · ${BASELINE_POLICY_ID} · ${REFORM_POLICY_ID} · 72000 · 73000`
    );
    expect(within(result).queryByRole('table')).not.toBeInTheDocument();

    await user.click(within(result).getByRole('tab', { name: 'Marginal tax rates' }));
    expect(within(result).getByLabelText('Breakdown')).toHaveTextContent(/^marginal-tax-rates/);

    await user.click(within(result).getByRole('tab', { name: 'Summary' }));
    expect(within(result).getByRole('table', { name: 'What changes' })).toBeInTheDocument();
    expect(within(result).queryByLabelText('Breakdown')).not.toBeInTheDocument();
    // Switching outputs runs nothing more for the household.
    expect(mockCreateHousehold).toHaveBeenCalledTimes(1);
    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(2);
  });

  test('given two households then each switches its own breakdowns', async () => {
    const user = userEvent.setup();
    renderSection();
    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('region', { name: 'Household impact' });
    await user.click(screen.getByRole('button', { name: 'Set up household' }));
    const second = screen.getByRole('region', { name: 'Household 2' });
    await user.click(within(second).getByRole('button', { name: 'Calculate' }));
    await within(second).findByRole('region', { name: 'Household impact' });

    await user.click(within(second).getByRole('tab', { name: 'Net income' }));
    expect(within(second).getByLabelText('Breakdown')).toHaveTextContent(/^net-income/);

    await openTile(user, /^Household 1/);
    const first = screen.getByRole('region', { name: 'Household 1' });
    expect(within(first).queryByLabelText('Breakdown')).not.toBeInTheDocument();
    expect(within(first).getByRole('table', { name: 'What changes' })).toBeInTheDocument();
  });

  test('given a bigger credit the household cannot claim then no credit change is shown', async () => {
    const user = userEvent.setup();
    mockFetchHouseholdCalculation.mockImplementation(
      async (_country: string, _household: string, policyId: string) =>
        policyId === BASELINE_POLICY_ID ? LOW_EARNER_BASELINE_RESULT : LOW_EARNER_REFORM_RESULT
    );
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    expect(
      await screen.findByText("No change in this household's taxes or benefits.")
    ).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('given a married couple with children then the builder household is sent', async () => {
    const user = userEvent.setup();
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Married' }));
    await user.click(screen.getByRole('button', { name: 'Two children' }));
    await user.click(screen.getByRole('button', { name: 'Partner earns 20000' }));
    await user.click(await screen.findByRole('button', { name: 'Calculate' }));

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
    const people = mockCreateHousehold.mock.calls[0][0].data.people;
    expect(people['your partner'].employment_income).toEqual({ [HOUSEHOLD_YEAR]: 20000 });
    expect(people['your first dependent']).toBeDefined();
    expect(people['your second dependent']).toBeDefined();
  });

  test('given a failed run then it says so, and trying again shows the result', async () => {
    const user = userEvent.setup();
    mockFetchHouseholdCalculation.mockRejectedValueOnce(new Error('Household calculation failed'));
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This household could not be calculated');
    expect(alert).toHaveTextContent('Household calculation failed');

    await user.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('given a failed run and a fixed input then trying again sends the household as it is now', async () => {
    const user = userEvent.setup();
    mockFetchHouseholdCalculation.mockRejectedValueOnce(new Error('Household calculation failed'));
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('alert');

    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    await user.click(screen.getByRole('button', { name: 'Married' }));
    await user.click(screen.getByRole('button', { name: 'Partner earns 20000' }));
    await user.click(screen.getByRole('tab', { name: 'Results' }));
    await user.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(2));
    const people = mockCreateHousehold.mock.calls[1][0].data.people;
    expect(people['your partner'].employment_income).toEqual({ [HOUSEHOLD_YEAR]: 20000 });
  });

  test('given a failed run then refocusing the page or reconnecting does not run it again', async () => {
    const user = userEvent.setup();
    mockFetchHouseholdCalculation.mockRejectedValueOnce(new Error('Household calculation failed'));
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    await screen.findByRole('alert');

    // The query client refetches on focus and reconnect a tick later.
    await act(async () => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
      onlineManager.setOnline(false);
      onlineManager.setOnline(true);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(mockCreateHousehold).toHaveBeenCalledTimes(1);
  });

  test.each([
    [
      'a timeout',
      new Error('Household calculation timed out after 50 seconds (client-side timeout)'),
      'The calculation took too long.',
    ],
    ['a network failure', new TypeError('Failed to fetch'), 'Could not reach PolicyEngine.'],
  ])('given %s then the alert reads in plain words', async (_kind, error, message) => {
    const user = userEvent.setup();
    // Every ask fails: a timeout is asked once more, and fails again.
    mockFetchHouseholdCalculation.mockRejectedValue(error);
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(message);
    expect(alert).not.toHaveTextContent(error.message);
  });

  test('given a timeout then the calculation is asked once more, and its result shows', async () => {
    const user = userEvent.setup();
    mockFetchHouseholdCalculation.mockRejectedValueOnce(
      new Error('Household calculation timed out after 50 seconds (client-side timeout)')
    );
    renderSection();

    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    // The baseline twice (the timeout, then the second ask) and the reform once.
    expect(mockFetchHouseholdCalculation).toHaveBeenCalledTimes(3);
  });

  test('given a report outside the US and the UK then no household form shows', () => {
    renderSection({ countryId: 'ca' });

    expect(
      screen.getByText('Household impacts are available for US and UK reports.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Set up household' })).not.toBeInTheDocument();
  });

  test('given a US report then a dependent keeps its name', () => {
    renderSection();
    expect(screen.getByRole('generic', { name: 'Household builder' })).toHaveAttribute(
      'data-child-name',
      'your first dependent'
    );
  });

  describe('given a UK report', () => {
    beforeEach(() => {
      mockFetchHouseholdCalculation.mockImplementation(
        async (_country: string, _household: string, policyId: string) =>
          policyId === BASELINE_POLICY_ID ? UK_BASELINE_RESULT : UK_REFORM_RESULT
      );
    });

    test('then a UK household is sent, with no US poverty thresholds, to the UK API', async () => {
      const user = userEvent.setup();
      renderSection({ countryId: 'uk' });

      await user.click(await screen.findByRole('button', { name: 'Calculate' }));

      await waitFor(() => expect(mockCreateHousehold).toHaveBeenCalledTimes(1));
      const sent = mockCreateHousehold.mock.calls[0][0];
      expect(sent.country_id).toBe('uk');
      expect(Object.keys(sent.data).sort()).toEqual(['benunits', 'households', 'people']);
      expect(JSON.stringify(sent)).not.toContain('spm');
      await waitFor(() =>
        expect(mockFetchHouseholdCalculation.mock.calls).toEqual([
          ['uk', String(CREATED_HOUSEHOLD_ID), BASELINE_POLICY_ID],
          ['uk', String(CREATED_HOUSEHOLD_ID), REFORM_POLICY_ID],
        ])
      );
    });

    test('then the result reads in pounds, with UK taxes', async () => {
      const user = userEvent.setup();
      renderSection({ countryId: 'uk' });

      await user.click(await screen.findByRole('button', { name: 'Calculate' }));

      const result = await screen.findByRole('region', { name: 'Household impact' });
      expect(headlineNumber(result, 'Annual net income gain')).toBe('£500');
      expect(headlineNumber(result, 'Annual net income after the reform')).toBe('£25,440');
      expect(headlineNumber(result, 'Net income · relative change')).toBe('2.0% increase');
      const parts = within(result).getByRole('table', { name: 'What changes' });
      expect(within(parts).getByRole('row', { name: /Income Tax/ })).toHaveTextContent(
        '£3,486£2,986+£500'
      );
      expect(result).not.toHaveTextContent('$');
    });

    test('then no SPM geography choice shows', () => {
      renderSection({ countryId: 'uk' });

      expect(
        screen.queryByRole('combobox', { name: SPM_THRESHOLD_LIST_LABEL })
      ).not.toBeInTheDocument();
    });

    test("then the picker features the UK's inputs", () => {
      renderSection({ countryId: 'uk' });
      const featured = screen
        .getByRole('generic', { name: 'Household builder' })
        .getAttribute('data-featured');
      expect(featured).toContain('council_tax_band');
      expect(featured).not.toContain('pre_subsidy_rent');
    });

    test('then a dependant is named a child, and each input is labelled', () => {
      renderSection({ countryId: 'uk' });
      const builder = screen.getByRole('generic', { name: 'Household builder' });
      expect(builder).toHaveAttribute('data-child-name', 'your first child');
      expect(builder).toHaveAttribute('data-label-inputs', 'true');
    });

    test.each([
      ['country/scotland', 'SCOTLAND CITY_OF_EDINBURGH LOTHIAN'],
      ['country/wales', 'WALES CARDIFF CARDIFF'],
      ['country/northern_ireland', 'NORTHERN_IRELAND BELFAST BELFAST'],
    ])("given the report's region %s then the household starts there", (region, place) => {
      renderSection({ countryId: 'uk', region });
      expect(screen.getByRole('generic', { name: 'Household builder' })).toHaveAttribute(
        'data-place',
        place
      );
    });

    test.each([undefined, 'country/england', 'constituency/Bedford'])(
      "given the report's region %s then the household keeps the model's place",
      (region) => {
        renderSection({ countryId: 'uk', region });
        expect(screen.getByRole('generic', { name: 'Household builder' })).toHaveAttribute(
          'data-place',
          '  '
        );
      }
    );

    test("then the breakdowns read the UK household's run", async () => {
      const user = userEvent.setup();
      renderSection({ countryId: 'uk' });
      await user.click(await screen.findByRole('button', { name: 'Calculate' }));
      const result = await screen.findByRole('region', { name: 'Household impact' });

      await user.click(within(result).getByRole('tab', { name: 'Net income' }));

      expect(within(result).getByLabelText('Breakdown')).toHaveAttribute('data-country', 'uk');
    });
  });

  test('given two household setups then only Calculate submits the selected draft once', async () => {
    const user = userEvent.setup();
    renderSection({ added: false });

    for (const name of ['Household 1', 'Household 2']) {
      await user.click(screen.getByRole('button', { name: 'Set up household' }));
      const draft = within(screen.getByRole('region', { name }));
      const builder = draft.getByRole('generic', { name: 'Household builder' });
      expect(builder).toHaveTextContent('single · 0');
      await user.click(draft.getByRole('button', { name: 'Married' }));
      expect(builder).toHaveTextContent('married · 0');
      expect(mockCreateHousehold).not.toHaveBeenCalled();
      expect(mockFetchHouseholdCalculation).not.toHaveBeenCalled();
    }

    await user.click(screen.getByRole('button', { name: 'Calculate' }));
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockCreateHousehold).toHaveBeenCalledOnce();
  });
});
