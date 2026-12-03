import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import ReportAdjustPanel from '@/components/flagship/ReportAdjustPanel';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import { US_INCOME_ELASTICITY } from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  loadedUsModelAssumptions,
  loadingModelAssumptions,
  US_INCOME_ELASTICITY_NAME,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';

/** v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

/** The dynamics category: loaded unless a test says otherwise. */
const mockModelAssumptions = vi.hoisted(() => ({ loading: false }));
vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () =>
    mockModelAssumptions.loading ? loadingModelAssumptions() : loadedUsModelAssumptions(),
}));

const mockRun = vi.fn();
const mockFindMine = vi.fn();
const mockCreate = vi.fn();

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: mockRun, isRunning: false, error: null }),
}));

vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindMine, create: mockCreate }),
}));

const mockPush = vi.fn();

vi.mock('@/contexts/NavigationContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/contexts/NavigationContext')>()),
  useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }),
}));

const CTC_PROVISION: RunReportProvision = {
  path: 'gov.irs.credits.ctc.amount.base[0].amount',
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
};

async function renderPanel(provisions: RunReportProvision[]) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ReportAdjustPanel
        title="CTC expansion"
        sourceNote="Hand-built"
        provisions={provisions}
        year="2026"
      />
    </QueryClientProvider>
  );
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: /open adjust parameters/i }));
  return user;
}

describe('ReportAdjustPanel with v3 on the v2 routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockModelAssumptions.loading = false;
    clearDraftReform();
    mockFindMine.mockResolvedValue([]);
    mockCreate.mockResolvedValue({ id: 'rf-new', label: 'CTC expansion (adjusted)' });
  });

  test("given a report's reform holding a dynamic parameter then the panel moves it into the Model assumptions control", async () => {
    // When: a report run before the switch, its policy setting an elasticity.
    await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET]);

    // Then
    expect(screen.queryByLabelText(`New value for ${US_INCOME_ELASTICITY_NAME}`)).toBeNull();
    expect(screen.getByRole('button', { name: 'Model assumptions (1 set)' })).toBeInTheDocument();
  });

  test('given a dynamic parameter set in the panel then a recompute passes it to the run apart from the reform', async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION]);
    await user.click(screen.getByRole('button', { name: 'Model assumptions' }));
    const sheet = await screen.findByRole('dialog', { name: 'Model assumptions' });
    await user.type(
      within(sheet).getByRole('textbox', { name: 'Search model assumptions' }),
      'income elasticity'
    );
    await user.click(
      await within(sheet).findByRole('button', { name: `Add ${US_INCOME_ELASTICITY_NAME}` })
    );
    await user.keyboard('{Escape}');

    // When
    await user.click(screen.getByRole('button', { name: /recompute/i }));

    // Then
    await waitFor(() => expect(mockRun).toHaveBeenCalledTimes(1));
    const [, , provisions, , , options] = mockRun.mock.calls[0];
    expect(provisions.map((provision: RunReportProvision) => provision.path)).toEqual([
      CTC_PROVISION.path,
    ]);
    expect(options.dynamics).toEqual([expect.objectContaining({ path: US_INCOME_ELASTICITY })]);
  });

  test("given Edit in Build then the panel's dynamics go into the draft's dynamics", async () => {
    // Given
    const user = await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET]);

    // When
    await user.click(screen.getByRole('button', { name: /edit in build/i }));

    // Then
    const draft = getDraftReform();
    expect(draft?.provisions.map((provision) => provision.path)).toEqual([CTC_PROVISION.path]);
    expect(draft?.dynamics).toEqual([
      expect.objectContaining({ path: US_INCOME_ELASTICITY, value: -0.1 }),
    ]);
  });

  test("given the dynamics category is still loading then the report's changes can be neither edited nor taken to Build", async () => {
    // Given: which of the report's changes are dynamic is not known yet.
    mockModelAssumptions.loading = true;

    // When
    await renderPanel([CTC_PROVISION, US_INCOME_ELASTICITY_SET]);

    // Then: no value to change, so nothing to recompute, and nothing to take.
    expect(screen.queryAllByLabelText(/^new value for/i)).toEqual([]);
    expect(screen.getByRole('button', { name: /edit in build/i })).toBeDisabled();
  });
});
