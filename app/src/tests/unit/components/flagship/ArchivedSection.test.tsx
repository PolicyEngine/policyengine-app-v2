import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ArchivedSection from '@/components/flagship/ArchivedSection';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  OTHER_SAVED_DYNAMIC_ROW_ID,
  savedDynamic,
  UNNAMED_SAVED_DYNAMIC,
} from '@/tests/fixtures/api/savedDynamicMocks';
import {
  ARCHIVED_DEDUCTION_REFORM,
  archivedSectionProps,
} from '@/tests/fixtures/components/flagship/archivedSectionMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

// The reports' v1 records: each done, in the year its record keeps.
vi.mock('@/api/report', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/report')>()),
  fetchReportById: async (_countryId: string, reportId: string) => ({
    id: reportId,
    status: 'complete',
    year: reportId === '901' ? '2026' : '2027',
    finished_at: '2026-10-14T15:12:00Z',
    simulation_1_id: `sim-${reportId}`,
  }),
}));
vi.mock('@/api/simulation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/simulation')>()),
  fetchSimulationById: async () => ({ policy_id: '2' }),
}));

const mockFindMine = vi.fn();
const mockUpdate = vi.fn();
vi.mock('@/api/savedDynamicStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/savedDynamicStore')>()),
  getSavedDynamicStore: () => ({
    findMine: mockFindMine,
    update: mockUpdate,
  }),
}));

const DYNAMIC_PARAMETERS_PATH = '/v2/model-catalog/dynamic-parameters';

/** A saved dynamic its owner archived. */
const ARCHIVED_DYNAMIC = savedDynamic({
  id: OTHER_SAVED_DYNAMIC_ROW_ID,
  label: 'Long-run elasticities',
  archived: true,
});

function renderSection(overrides: Partial<Parameters<typeof ArchivedSection>[0]> = {}) {
  const queryClient = testQueryClient();
  const view = renderWithCountry(
    <QueryClientProvider client={queryClient}>
      <ArchivedSection {...archivedSectionProps()} {...overrides} />
    </QueryClientProvider>,
    'us',
    '/us/reforms?filter=yours'
  );
  return { ...view, queryClient };
}

/** Opens the section, closed at first, and gives it. */
async function openSection(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Archived' }));
  return screen.getByRole('region', { name: 'Archived' });
}

describe('ArchivedSection', () => {
  beforeEach(async () => {
    stubPublicApiFetch({
      [DYNAMIC_PARAMETERS_PATH]: () =>
        jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    });
    await seedV2ModelCatalog();
    mockFindMine.mockReset();
    mockUpdate.mockReset();
    mockFindMine.mockResolvedValue([savedDynamic(), ARCHIVED_DYNAMIC]);
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given nothing archived then the section is not drawn', async () => {
    // Given
    mockFindMine.mockResolvedValue([savedDynamic(), UNNAMED_SAVED_DYNAMIC]);

    // When
    const { container, queryClient } = renderSection({ reforms: [] });

    // Then
    await waitFor(() => expect(mockFindMine).toHaveBeenCalledWith('us'));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(container).toBeEmptyDOMElement();
  });

  test('given dynamics are not listed then neither is an archived one, and none are read', async () => {
    // When
    const { container } = renderSection({ reforms: [], withDynamics: false });

    // Then
    expect(container).toBeEmptyDOMElement();
    expect(mockFindMine).not.toHaveBeenCalled();
  });

  test('given an archived reform and an archived dynamic then the section is closed at first, and opened lists "Reforms" before "Dynamics"', async () => {
    // Given
    const user = userEvent.setup();
    renderSection();
    const toggle = await screen.findByRole('button', { name: 'Archived' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('heading', { name: 'Reforms' })).not.toBeInTheDocument();

    // When
    const section = await openSection(user);

    // Then
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const groups = within(section)
      .getAllByRole('heading', { level: 3 })
      .map((heading) => heading.textContent);
    expect(groups).toEqual(['Reforms', 'Dynamics']);
  });

  test('given an archived reform then its row offers Open reform and Bring back, with its reports under it', async () => {
    // Given
    const user = userEvent.setup();
    const props = archivedSectionProps();
    renderSection(props);
    const section = await openSection(user);
    const row = within(section).getByRole('listitem', { name: ARCHIVED_DEDUCTION_REFORM.label! });

    // Then: its reports, as on its page
    const reports = within(row).getByRole('region', { name: 'Reports that include this reform' });
    expect(await within(reports).findByText('2026 report')).toBeInTheDocument();
    expect(await within(reports).findByText('2027 report')).toBeInTheDocument();
    expect(props.reportsFor).toHaveBeenCalledWith(ARCHIVED_DEDUCTION_REFORM.id);
    expect(within(reports).queryByRole('button', { name: /re-run/i })).not.toBeInTheDocument();

    // When
    await user.click(within(row).getByRole('button', { name: 'Open reform' }));
    await user.click(within(row).getByRole('button', { name: 'Bring back' }));

    // Then
    expect(props.onOpenReform).toHaveBeenCalledWith(ARCHIVED_DEDUCTION_REFORM);
    expect(props.onBringBackReform).toHaveBeenCalledWith(ARCHIVED_DEDUCTION_REFORM);
  });

  test('given a reform being brought back then its Bring back waits', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ pendingReformId: ARCHIVED_DEDUCTION_REFORM.id });

    // When
    const section = await openSection(user);

    // Then
    const row = within(section).getByRole('listitem', { name: ARCHIVED_DEDUCTION_REFORM.label! });
    expect(within(row).getByRole('button', { name: 'Bring back' })).toBeDisabled();
  });

  test("given a reform's bring back failed then its row says so", async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ failedReformId: ARCHIVED_DEDUCTION_REFORM.id });

    // When
    const section = await openSection(user);

    // Then
    const row = within(section).getByRole('listitem', { name: ARCHIVED_DEDUCTION_REFORM.label! });
    expect(within(row).getByRole('alert')).toHaveTextContent(
      'Could not bring the reform back. Try again.'
    );
  });

  test('given an archived dynamic then its row shows its parameters, and Bring back un-archives it and reads the list again', async () => {
    // Given
    const user = userEvent.setup();
    mockUpdate.mockResolvedValue({ ...ARCHIVED_DYNAMIC, archived: false });
    renderSection();
    const section = await openSection(user);
    const row = within(section).getByRole('listitem', { name: 'Long-run elasticities' });
    expect(await within(row).findByText('Income elasticity of labor supply')).toBeInTheDocument();
    expect(within(row).queryByRole('button', { name: /rename/i })).not.toBeInTheDocument();
    const readsBefore = mockFindMine.mock.calls.length;

    // When
    await user.click(within(row).getByRole('button', { name: 'Bring back' }));

    // Then
    expect(mockUpdate).toHaveBeenCalledWith(OTHER_SAVED_DYNAMIC_ROW_ID, { archived: false });
    await waitFor(() => expect(mockFindMine.mock.calls.length).toBeGreaterThan(readsBefore));
  });

  test("given a dynamic's bring back fails then its row says so", async () => {
    // Given
    const user = userEvent.setup();
    mockUpdate.mockRejectedValue(new Error('Service unavailable'));
    renderSection();
    const section = await openSection(user);
    const row = within(section).getByRole('listitem', { name: 'Long-run elasticities' });

    // When
    await user.click(within(row).getByRole('button', { name: 'Bring back' }));

    // Then
    expect(await within(row).findByRole('alert')).toHaveTextContent(
      'Could not bring the dynamic back. Try again.'
    );
  });

  test('given a search then each group keeps only what matches', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ query: 'deduction' });

    // When
    const section = await openSection(user);

    // Then
    expect(
      within(section).getByRole('listitem', { name: ARCHIVED_DEDUCTION_REFORM.label! })
    ).toBeInTheDocument();
    expect(within(section).queryByRole('heading', { name: 'Dynamics' })).not.toBeInTheDocument();
    expect(
      within(section).queryByRole('listitem', { name: 'Long-run elasticities' })
    ).not.toBeInTheDocument();
  });

  test("given a search for a dynamic's parameter then its group keeps it and the reforms' goes", async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ query: 'income elasticity' });

    // When
    const section = await openSection(user);

    // Then
    expect(
      await within(section).findByRole('listitem', { name: 'Long-run elasticities' })
    ).toBeInTheDocument();
    expect(within(section).queryByRole('heading', { name: 'Reforms' })).not.toBeInTheDocument();
  });

  test('given a search nothing archived matches then the section says so', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ query: 'housing benefit' });

    // When
    const section = await openSection(user);

    // Then
    expect(within(section).getByText('Nothing archived matches.')).toBeInTheDocument();
    expect(within(section).queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });
});
