import type { ComponentProps } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, userEvent, waitFor } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ApiReportHouseholdStore } from '@/api/reportHouseholdStore';
import {
  V2HouseholdReportFailedError,
  type V2HouseholdReportRequest,
} from '@/api/v2HouseholdReports';
import type { V2HouseholdRunCalculationRequest } from '@/api/v2HouseholdRunCalculations';
import HouseholdImpactSection from '@/components/flagship/report/household/HouseholdImpactSection';
import { ReportCalculationRoutesContext } from '@/contexts/ReportCalculationRoutesContext';
import { householdTabVariables } from '@/libs/flagship/householdTabVariables';
import { Household } from '@/models/Household';
import { store } from '@/store';
import {
  calculationOutput,
  V2_REFORM_POLICY_ID,
} from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  householdReportItem,
  runCalculationItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { createTestApiContext } from '@/tests/fixtures/api/v2UserMocks';
import { HOUSEHOLD_YEAR } from '@/tests/fixtures/libs/flagship/householdRunMocks';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  TRACT_GEOID,
  US_SINGLE_PARENT_WITH_NUMERIC_TRACT_DOCUMENT,
  US_SINGLE_PARENT_WITH_ZERO_TRACT,
  US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT,
  ZERO_TRACT_REFUSED_MESSAGE,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import type {
  V2HouseholdCreateBody,
  V2HouseholdDocument,
  V2HouseholdEntityRecord,
} from '@/types/v2Households';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockStoreHousehold = vi.fn();
const mockFetchHousehold = vi.fn();
const mockCalculate = vi.fn();
vi.mock('@/api/v2Households', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2Households')>()),
  storeV2HouseholdBody: (...args: unknown[]) => mockStoreHousehold(...args),
  fetchV2Household: (...args: unknown[]) => mockFetchHousehold(...args),
}));
vi.mock('@/api/v2HouseholdRunCalculations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdRunCalculations')>()),
  calculateV2HouseholdRunSides: (...args: unknown[]) => mockCalculate(...args),
}));
const mockSubmitReport = vi.fn();
const mockWaitForReport = vi.fn();
vi.mock('@/api/v2HouseholdReports', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/v2HouseholdReports')>()),
  submitV2HouseholdReport: (...args: unknown[]) => mockSubmitReport(...args),
  waitForV2HouseholdReport: (...args: unknown[]) => mockWaitForReport(...args),
}));

// Saving a calculated household to the user is tested on its own: here only
// what the section passes to it is checked.
const mockSaveCalculatedHousehold = vi.fn();
vi.mock('@/hooks/useFlagshipHousehold', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useFlagshipHousehold')>()),
  useSaveCalculatedHousehold: (household: unknown) => mockSaveCalculatedHousehold(household),
}));

// The household builder is tested on its own: here it only offers a few changes to the inputs.
vi.mock('@/components/household/HouseholdBuilderForm', () => ({
  default: ({
    household,
    year,
    onChange,
  }: {
    household: Household;
    year: string;
    onChange: (household: Household) => void;
  }) => {
    const earn = (amount: number) =>
      onChange(household.setPersonVariableAtYear('you', 'employment_income', year, amount));
    return (
      <div aria-label="Household builder">
        <button type="button" onClick={() => earn(40000)}>
          Earn 40,000
        </button>
        <button type="button" onClick={() => earn(0)}>
          Earn 0
        </button>
        <button
          type="button"
          onClick={() =>
            onChange(
              household.setGroupVariableAtYear(
                'households',
                'your household',
                'tract_geoid',
                year,
                TRACT_GEOID
              )
            )
          }
        >
          Set tract code
        </button>
      </div>
    );
  },
}));
vi.mock('@/utils/HouseholdValidation', () => ({
  HouseholdValidation: { isReadyForSimulation: () => ({ isValid: true, errors: [] }) },
}));

/** Each US collection of a stored household, beside the name the calculation gives it. */
const US_COLLECTIONS = [
  ['household', 'households'],
  ['family', 'families'],
  ['tax_unit', 'tax_units'],
  ['spm_unit', 'spm_units'],
  ['marital_unit', 'marital_units'],
] as const;

/**
 * A stored household as the simulation service calculates it: people and
 * groups keyed by their record IDs, each group with its members and the
 * household with its net income for the year.
 */
function calculatedSituation(document: V2HouseholdDocument, netIncome: number) {
  const groupsOf = document as unknown as Record<string, V2HouseholdEntityRecord[] | undefined>;
  const situation: Record<string, unknown> = {
    people: Object.fromEntries(document.people.map((person) => [person.id, person.values])),
  };
  for (const [collection, calculatedName] of US_COLLECTIONS) {
    situation[calculatedName] = Object.fromEntries(
      (groupsOf[collection] ?? []).map((group) => [
        group.id,
        {
          ...group.values,
          members: document.people
            .filter((person) => person.memberships[collection] === group.id)
            .map((person) => person.id),
          ...(collection === 'household'
            ? { household_net_income: { [HOUSEHOLD_YEAR]: netIncome } }
            : {}),
        },
      ])
    );
  }
  return situation;
}

/** A household its shared link lists, with the report that calculated it. */
const LISTED_HOUSEHOLD = {
  id: 'listed-household-link',
  name: 'Single parent',
  year: Number(HOUSEHOLD_YEAR),
  householdId: STORED_V2_HOUSEHOLD_ID,
  reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
  runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
};
/** What a result says once the inputs differ from the ones it is for. */
const INPUTS_CHANGED = /The inputs changed after this result was calculated/;
const READ_FAILED_MESSAGE = 'The report is temporarily unavailable.';
const RUN_FAILED_MESSAGE = 'The household function failed.';

/** The household the section stored or lists, as `/v2/households` answers with it. */
let storedDocument: V2HouseholdDocument;

/** The section as the report page renders it, with more of its props when a test gives them. */
function showSection(props: Partial<ComponentProps<typeof HouseholdImpactSection>> = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  // On an API v2 report's page, whose households calculate on API v2.
  render(
    <QueryClientProvider client={queryClient}>
      <ReportCalculationRoutesContext.Provider value="v2">
        <HouseholdImpactSection
          countryId="us"
          year={HOUSEHOLD_YEAR}
          baselinePolicyId={String(store.getState().metadata.currentLawId)}
          reformPolicyId={V2_REFORM_POLICY_ID}
          {...props}
        />
      </ReportCalculationRoutesContext.Provider>
    </QueryClientProvider>
  );
}

/** The section with a new household set up. */
function renderSection() {
  showSection();
  act(() => screen.getByRole('button', { name: 'Set up household' }).click());
}

describe('HouseholdImpactSection with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockStoreHousehold.mockImplementation(async (body: V2HouseholdCreateBody) => {
      storedDocument = body.household_data;
      return storedV2Household('us', storedDocument);
    });
    mockFetchHousehold.mockImplementation(async () => storedV2Household('us', storedDocument));
    mockSubmitReport.mockImplementation(async () => householdReportItem('pending'));
    mockWaitForReport.mockImplementation(async () => ({
      ...householdReportItem('succeeded'),
      result: {
        baseline: calculationOutput({ household: calculatedSituation(storedDocument, 12_000) }),
        reform: calculationOutput({ household: calculatedSituation(storedDocument, 13_000) }),
      },
    }));
    mockCalculate.mockImplementation(async () => ({
      baseline: runCalculationItem('baseline'),
      reform: runCalculationItem('reform'),
    }));
    // Radix Select scrolls its options and captures the pointer, which jsdom lacks.
    Element.prototype.scrollIntoView ??= vi.fn();
    Element.prototype.hasPointerCapture ??= vi.fn(() => false);
  });

  test("given Calculate then the household is stored once, one household report compares the two policies, and the variation across earnings of the report's run starts", async () => {
    // Given
    const user = userEvent.setup();
    renderSection();

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockStoreHousehold).toHaveBeenCalledOnce();
    expect(mockSubmitReport).toHaveBeenCalledOnce();
    expect(mockSubmitReport.mock.calls[0][0] as V2HouseholdReportRequest).toEqual({
      countryId: 'us',
      householdId: STORED_V2_HOUSEHOLD_ID,
      baselinePolicyId: null,
      reformPolicyId: V2_REFORM_POLICY_ID,
      variables: householdTabVariables('us', HOUSEHOLD_YEAR, store.getState().metadata),
    });
    await waitFor(() => expect(mockCalculate).toHaveBeenCalledOnce());
    const [variation] = mockCalculate.mock.calls.map(
      ([request]) => request as V2HouseholdRunCalculationRequest
    );
    expect(variation).toEqual(
      expect.objectContaining({
        reportId: V2_HOUSEHOLD_REPORT_IDS.REPORT,
        runId: V2_HOUSEHOLD_REPORT_IDS.RUN,
        axes: expect.any(Array),
      })
    );
  });

  test('given a calculated household then it is saved to the user by its v2 ID', async () => {
    // Given
    const user = userEvent.setup();
    renderSection();

    // When
    await user.click(screen.getByRole('button', { name: 'Calculate' }));

    // Then
    await screen.findByRole('region', { name: 'Household impact' });
    expect(mockSaveCalculatedHousehold).toHaveBeenLastCalledWith({
      countryId: 'us',
      household: { id: STORED_V2_HOUSEHOLD_ID, name: expect.any(String) },
    });
  });

  test('given a tract GEOID of 0 then Calculate and "Try again" show why and send nothing, and the corrected household runs', async () => {
    // Given
    const user = userEvent.setup();
    const prepare = vi.spyOn(Household.prototype, 'toV1CreationPayload');
    try {
      showSection({
        requestedHousehold: {
          id: 'zero-tract',
          name: 'Single parent',
          household: US_SINGLE_PARENT_WITH_ZERO_TRACT,
        },
      });

      // When
      await user.click(await screen.findByRole('button', { name: 'Calculate' }));

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
      expect(screen.queryByText(/Describe this household/)).not.toBeInTheDocument();

      // When
      prepare.mockClear();
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then: the household was prepared, and refused, again
      expect(prepare).toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
      expect(mockStoreHousehold).not.toHaveBeenCalled();
      expect(mockSubmitReport).not.toHaveBeenCalled();

      // When: the tract is corrected
      await user.click(screen.getByRole('tab', { name: 'Inputs' }));
      await user.click(screen.getByRole('button', { name: 'Set tract code' }));
      await user.click(screen.getByRole('tab', { name: 'Results' }));

      // Then: the error is gone before another Calculate, which runs it
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await user.click(screen.getByRole('tab', { name: 'Inputs' }));
      await user.click(screen.getByRole('button', { name: 'Calculate' }));
      expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
      expect(mockStoreHousehold).toHaveBeenCalledOnce();
      expect(mockSubmitReport).toHaveBeenCalledOnce();
    } finally {
      prepare.mockRestore();
    }
  });

  test('given a listed household stored with a tract GEOID of 0 then it opens with its stored result, which a refused edit hides only until it is undone', async () => {
    // Given
    const user = userEvent.setup();
    storedDocument = US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT;

    // When
    showSection({ savedHouseholds: { shared: [LISTED_HOUSEHOLD] } });

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockWaitForReport).toHaveBeenCalledWith(
      'us',
      V2_HOUSEHOLD_REPORT_IDS.REPORT,
      V2_HOUSEHOLD_REPORT_IDS.RUN,
      expect.anything()
    );
    expect(screen.queryByText(INPUTS_CHANGED)).not.toBeInTheDocument();

    // When: an edit of it is refused
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    await user.click(screen.getByRole('button', { name: 'Earn 40,000' }));
    await user.click(screen.getByRole('button', { name: 'Calculate again' }));

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);

    // When: the edit is undone
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    await user.click(screen.getByRole('button', { name: 'Earn 0' }));
    await user.click(screen.getByRole('tab', { name: 'Results' }));

    // Then
    expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.queryByText(INPUTS_CHANGED)).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(mockStoreHousehold).not.toHaveBeenCalled();
    expect(mockSubmitReport).not.toHaveBeenCalled();
  });

  test('given a listed household with a tract GEOID of 0 whose report could not be read then "Try again" reads it again', async () => {
    // Given
    const user = userEvent.setup();
    storedDocument = US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT;
    mockWaitForReport.mockRejectedValueOnce(new Error(READ_FAILED_MESSAGE));
    showSection({ savedHouseholds: { shared: [LISTED_HOUSEHOLD] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(READ_FAILED_MESSAGE);

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(await screen.findByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(mockWaitForReport).toHaveBeenCalledTimes(2);
    expect(mockStoreHousehold).not.toHaveBeenCalled();
    expect(mockSubmitReport).not.toHaveBeenCalled();
  });

  test('given a listed household with a tract GEOID of 0 whose run failed then "Try again" shows why it can\'t run again', async () => {
    // Given
    const user = userEvent.setup();
    storedDocument = US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT;
    mockWaitForReport.mockRejectedValueOnce(new V2HouseholdReportFailedError(RUN_FAILED_MESSAGE));
    showSection({ savedHouseholds: { shared: [LISTED_HOUSEHOLD] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(RUN_FAILED_MESSAGE);

    // When
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(screen.getByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
    expect(mockWaitForReport).toHaveBeenCalledOnce();
    expect(mockStoreHousehold).not.toHaveBeenCalled();
  });

  test('given a listed household whose tract GEOID is stored as a number then its code is the same household', async () => {
    // Given
    const user = userEvent.setup();
    storedDocument = US_SINGLE_PARENT_WITH_NUMERIC_TRACT_DOCUMENT;
    showSection({ savedHouseholds: { shared: [LISTED_HOUSEHOLD] } });
    await screen.findByRole('region', { name: 'Household impact' });

    // When
    await user.click(screen.getByRole('tab', { name: 'Inputs' }));
    await user.click(screen.getByRole('button', { name: 'Set tract code' }));
    await user.click(screen.getByRole('tab', { name: 'Results' }));

    // Then
    expect(screen.getByRole('region', { name: 'Household impact' })).toBeInTheDocument();
    expect(screen.queryByText(INPUTS_CHANGED)).not.toBeInTheDocument();
  });

  test('given unreadable policies then Calculate sends one household report with the usual variables', async () => {
    const hooks = await import('@/hooks/useFlagshipHousehold');
    const read = vi.spyOn(hooks, 'useFlagshipHouseholdPolicies').mockReturnValue({
      policies: [],
      isLoading: false,
      error: new Error('Policy unavailable'),
    });
    try {
      renderSection();
      await userEvent.setup().click(screen.getByRole('button', { name: 'Calculate' }));
      await screen.findByRole('region', { name: 'Household impact' });
      expect(mockSubmitReport).toHaveBeenCalledOnce();
      expect(mockSubmitReport.mock.calls[0][0].variables).toEqual(
        householdTabVariables('us', HOUSEHOLD_YEAR, store.getState().metadata)
      );
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    } finally {
      read.mockRestore();
    }
  });

  test('given pending policies then Calculate waits and sends the household only once', async () => {
    const hooks = await import('@/hooks/useFlagshipHousehold');
    const { useState } = await import('react');
    let finish!: () => void;
    function useRead() {
      const [isLoading, setLoading] = useState(true);
      finish = () => setLoading(false);
      return { policies: [], isLoading, error: null };
    }
    const read = vi.spyOn(hooks, 'useFlagshipHouseholdPolicies').mockImplementation(useRead);
    try {
      renderSection();
      await userEvent.setup().click(screen.getByRole('button', { name: 'Calculate' }));
      expect(mockStoreHousehold).not.toHaveBeenCalled();
      expect(mockSubmitReport).not.toHaveBeenCalled();
      act(() => finish());
      await screen.findByRole('region', { name: 'Household impact' });
      expect(mockStoreHousehold).toHaveBeenCalledOnce();
      expect(mockSubmitReport).toHaveBeenCalledOnce();
    } finally {
      read.mockRestore();
    }
  });

  test('given invalid builder inputs on a shared report then retrying a failed run shows the refused tract without another read', async () => {
    // Given
    const user = userEvent.setup();
    const { HouseholdValidation } = await import('@/utils/HouseholdValidation');
    const validation = vi
      .spyOn(HouseholdValidation, 'isReadyForSimulation')
      .mockReturnValue({ isValid: false, errors: [], warnings: [] });
    try {
      storedDocument = US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT;
      mockWaitForReport.mockRejectedValueOnce(new V2HouseholdReportFailedError(RUN_FAILED_MESSAGE));
      showSection({ savedHouseholds: { shared: [LISTED_HOUSEHOLD] } });
      expect(await screen.findByRole('alert')).toHaveTextContent(RUN_FAILED_MESSAGE);

      // When
      await user.click(screen.getByRole('button', { name: 'Try again' }));

      // Then
      expect(screen.getByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
      expect(mockWaitForReport).toHaveBeenCalledOnce();
      expect(mockStoreHousehold).not.toHaveBeenCalled();
      expect(mockSubmitReport).not.toHaveBeenCalled();
    } finally {
      validation.mockRestore();
    }
  });

  function listedReport(owner: boolean) {
    const { context, fetchMock } = createTestApiContext();
    const list = vi
      .spyOn(ApiReportHouseholdStore.prototype, 'list')
      .mockResolvedValue([
        { ...LISTED_HOUSEHOLD, savedHouseholdId: 'saved-household', isCopy: false },
      ]);
    showSection({
      savedHouseholds: owner
        ? { owner: { account: context, userReportId: 'own-report' } }
        : { shared: [LISTED_HOUSEHOLD] },
    });
    return { list, fetchMock };
  }

  test.each(['shared', 'owner'])(
    'given a failed run on the %s report then two retries after a tract correction still refuse the original household without a poverty threshold',
    async (report) => {
      // Given
      const user = userEvent.setup();
      storedDocument = { ...US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT };
      if ('spm' in storedDocument) {
        delete storedDocument.spm;
      }
      const { HouseholdValidation } = await import('@/utils/HouseholdValidation');
      const actual = await vi.importActual<typeof import('@/utils/HouseholdValidation')>(
        '@/utils/HouseholdValidation'
      );
      const { RESOLVED_CANONICAL_METADATA } = await import('@/tests/fixtures/spm/spmMocks');
      const validation = vi
        .spyOn(HouseholdValidation, 'isReadyForSimulation')
        .mockImplementation((household, country, year) =>
          actual.HouseholdValidation.isReadyForSimulation(household, country, year, {
            ...RESOLVED_CANONICAL_METADATA,
            currentCountry: country,
          })
        );
      mockWaitForReport.mockRejectedValueOnce(new V2HouseholdReportFailedError(RUN_FAILED_MESSAGE));
      const { list, fetchMock } = listedReport(report === 'owner');
      try {
        expect(await screen.findByRole('alert')).toHaveTextContent(RUN_FAILED_MESSAGE);
        await user.click(screen.getByRole('tab', { name: 'Inputs' }));
        await user.click(screen.getByRole('button', { name: 'Set tract code' }));
        expect(screen.getByRole('button', { name: 'Calculate' })).toHaveAttribute(
          'aria-disabled',
          'true'
        );
        await user.click(screen.getByRole('tab', { name: 'Results' }));

        // When / Then
        for (let press = 0; press < 2; press++) {
          await user.click(screen.getByRole('button', { name: 'Try again' }));
          expect(mockStoreHousehold).not.toHaveBeenCalled();
          expect(mockSubmitReport).not.toHaveBeenCalled();
          expect(mockWaitForReport).toHaveBeenCalledOnce();
          expect(fetchMock).not.toHaveBeenCalled();
          expect(screen.getByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
        }
      } finally {
        validation.mockRestore();
        list.mockRestore();
      }
    }
  );

  test('given a refused edit on the owner’s report then nothing is placed on it', async () => {
    // Given
    const user = userEvent.setup();
    storedDocument = US_SINGLE_PARENT_WITH_ZERO_TRACT_DOCUMENT;
    const { list, fetchMock } = listedReport(true);
    try {
      await screen.findByRole('region', { name: 'Household impact' });

      // When
      await user.click(screen.getByRole('tab', { name: 'Inputs' }));
      await user.click(screen.getByRole('button', { name: 'Earn 40,000' }));
      await user.click(screen.getByRole('button', { name: 'Calculate again' }));

      // Then
      expect(await screen.findByRole('alert')).toHaveTextContent(ZERO_TRACT_REFUSED_MESSAGE);
      expect(mockStoreHousehold).not.toHaveBeenCalled();
      expect(mockSubmitReport).not.toHaveBeenCalled();
      expect(mockWaitForReport).toHaveBeenCalledOnce();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      list.mockRestore();
    }
  });
});
