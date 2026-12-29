import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ReportAdjustPanel from '@/components/flagship/ReportAdjustPanel';
import { clearDraftReform, getDraftReform } from '@/libs/draftReform';
import type { RunReportProvision } from '@/libs/flagship/runReport';
import {
  OWN_REPORT_RECORD,
  OWN_REPORT_TITLE,
} from '@/tests/fixtures/components/flagship/reportAdjustPanelMocks';
import {
  loadedUsModelAssumptions,
  US_INCOME_ELASTICITY_SET,
} from '@/tests/fixtures/hooks/modelAssumptionsMocks';

/** App v3 on API v2's routes: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

const mockPush = vi.fn();
vi.mock('@/contexts/NavigationContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/contexts/NavigationContext')>()),
  useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }),
}));

const OPEN_PANEL = { name: /open modify reform/i };

/** The panel of the reader's own Utah report, which lists no changes. */
function renderPanel({
  currentLawAlone,
  dynamics,
  ownRecord = OWN_REPORT_RECORD,
}: {
  currentLawAlone?: boolean;
  dynamics?: RunReportProvision[];
  ownRecord?: FlagshipReportRecord | null;
}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ReportAdjustPanel
        title={OWN_REPORT_TITLE}
        sourceNote=""
        provisions={[]}
        dynamics={dynamics}
        region="state/ut"
        year="2026"
        ownRecord={ownRecord}
        currentLawAlone={currentLawAlone}
      />
    </QueryClientProvider>
  );
}

describe('ReportAdjustPanel of a report of current law alone', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearDraftReform();
  });

  test('given no changes then the panel shows, and says nothing of removed ones', async () => {
    // Given
    renderPanel({ currentLawAlone: true });

    // When
    await userEvent.click(screen.getByRole('button', OPEN_PANEL));

    // Then
    expect(screen.getByText('0 provisions')).toBeInTheDocument();
    expect(screen.queryByText(/provisions removed/i)).not.toBeInTheDocument();
  });

  test('given Edit in Build then the report opens there with no changes, to add one', async () => {
    // Given
    renderPanel({ currentLawAlone: true });
    await userEvent.click(screen.getByRole('button', OPEN_PANEL));

    // When
    await userEvent.click(screen.getByRole('button', { name: 'Edit in Build' }));

    // Then
    expect(mockPush).toHaveBeenCalledWith('/us/build');
    expect(getDraftReform()).toMatchObject({
      provisions: [],
      year: 2026,
      population: { scope: 'national', region: 'state/ut' },
      report: { id: OWN_REPORT_RECORD.id },
    });
  });

  test("given a new name and no record of the reader's then no report can be created, and the panel says why", async () => {
    // Given
    renderPanel({ currentLawAlone: true, ownRecord: null });
    await userEvent.click(screen.getByRole('button', OPEN_PANEL));

    // When
    await userEvent.type(screen.getByRole('textbox', { name: 'Reform name' }), ' again');

    // Then
    expect(screen.getByRole('button', { name: 'Create new report' })).toBeDisabled();
    expect(screen.getByText(/^Nothing differs from current law/)).toBeInTheDocument();
  });

  test('given a dynamic then the panel lists its values alone, and Edit in Build takes them along', async () => {
    // Given
    renderPanel({ currentLawAlone: true, dynamics: [US_INCOME_ELASTICITY_SET] });
    await userEvent.click(screen.getByRole('button', OPEN_PANEL));
    expect(screen.getByRole('region', { name: 'Model assumptions' })).toBeInTheDocument();
    expect(screen.queryByText(/provisions removed/i)).not.toBeInTheDocument();

    // When
    await userEvent.click(screen.getByRole('button', { name: 'Edit in Build' }));

    // Then
    expect(getDraftReform()).toMatchObject({
      provisions: [],
      dynamics: [{ path: US_INCOME_ELASTICITY_SET.path }],
    });
  });

  test('given any other report that lists no changes then there is no panel, as before', () => {
    // When
    renderPanel({});

    // Then
    expect(screen.queryByRole('button', OPEN_PANEL)).not.toBeInTheDocument();
  });
});
