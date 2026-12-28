import { QueryClientProvider } from '@tanstack/react-query';
import { renderWithCountry, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ReformsPage from '@/pages/flagship/Reforms.page';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import {
  CURRENT_LAW_HOUSEHOLD_RECORD,
  CURRENT_LAW_RECORD,
  CURRENT_LAW_TEXT,
  currentLawReportRoutes,
  DELETED_REFORM_RECORD,
} from '@/tests/fixtures/components/flagship/currentLawReportsMocks';
import { loadedUsModelAssumptions } from '@/tests/fixtures/hooks/modelAssumptionsMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import type { Reform } from '@/types/ingredients/Reform';

/** App v3 on API v2: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

vi.mock('@/hooks/useV3ModelAssumptions', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/hooks/useV3ModelAssumptions')>()),
  useV3ModelAssumptions: () => loadedUsModelAssumptions(),
}));

const mockFindReforms = vi.fn();
vi.mock('@/api/reformStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/reformStore')>()),
  getReformStore: () => ({ findMine: mockFindReforms }),
}));

/** The person's saved reports, which "Archive" changes. */
let savedReports: FlagshipReportRecord[] = [];
vi.mock('@/api/flagshipReportStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/flagshipReportStore')>()),
  getFlagshipReportStore: () => ({
    findMine: async () => savedReports,
    update: async (reportId: string, changes: Partial<FlagshipReportRecord>) => {
      savedReports = savedReports.map((report) =>
        report.id === reportId ? { ...report, ...changes } : report
      );
      return savedReports.find((report) => report.id === reportId);
    },
  }),
}));

vi.mock('@/hooks/useRunFlagshipReport', () => ({
  useRunFlagshipReport: () => ({ run: vi.fn(), isRunning: false, error: null }),
}));

vi.mock('@/api/billFeed', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/api/billFeed')>()),
  fetchTrackerBills: async () => [],
}));

const SAVED_REFORM: Reform = {
  id: '72727272-7272-4727-8727-727272727272',
  countryId: 'us',
  label: 'A larger standard deduction',
  parameters: [],
  baseline: 'current-law',
  provenance: { source: 'manual' },
  updatedAt: '2026-08-01T00:00:00Z',
};

const NO_SAVED_REFORMS = 'No saved reforms yet.';
const NO_MATCH = 'No reforms match.';

/** Opens Your library with these saved reports, once its reforms are read. */
async function openLibrary(reports: FlagshipReportRecord[], reforms: Reform[] = [SAVED_REFORM]) {
  savedReports = reports;
  mockFindReforms.mockResolvedValue(reforms);
  const view = renderWithCountry(
    <QueryClientProvider client={testQueryClient()}>
      <ReformsPage />
    </QueryClientProvider>,
    'us',
    '/us/reforms?filter=yours'
  );
  await screen.findByText(reforms.length > 0 ? reforms[0].label! : NO_SAVED_REFORMS);
  return view;
}

const findCurrentLawRow = () => screen.findByRole('listitem', { name: CURRENT_LAW_TEXT.NAME });
const queryCurrentLawRow = () => screen.queryByRole('listitem', { name: CURRENT_LAW_TEXT.NAME });

/** Opens the "Current law" row, and answers its list of reports. */
async function openCurrentLaw(user: ReturnType<typeof userEvent.setup>) {
  await user.click(within(await findCurrentLawRow()).getByRole('button', { name: /^Current law/ }));
  return screen.findByRole('region', { name: CURRENT_LAW_TEXT.LIST });
}

const reportRows = (list: HTMLElement) => list.querySelectorAll('[data-report-row]');

describe('ReformsPage, reports that name no saved reform', () => {
  beforeEach(async () => {
    stubPublicApiFetch(currentLawReportRoutes());
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test('given such reports then Your library lists Current law first, with their count, last run and newest status', async () => {
    // When
    await openLibrary([
      CURRENT_LAW_HOUSEHOLD_RECORD,
      CURRENT_LAW_RECORD,
      { ...DELETED_REFORM_RECORD, archived: true },
      { ...DELETED_REFORM_RECORD, id: 'reform-report', reformId: SAVED_REFORM.id },
    ]);

    // Then: the archived report and the saved reform's own aren't counted
    const row = await findCurrentLawRow();
    expect(screen.getAllByRole('listitem')[0]).toBe(row);
    expect(row).toHaveTextContent('No reform · 2 reports · Last run Dec 27, 2026');
    expect(await within(row).findByText('Done')).toBeInTheDocument();
    expect(within(row).getAllByRole('button')).toHaveLength(1);
  });

  test('given one such report then the row counts one report, and given it is archived then there is no row', async () => {
    // When
    const { unmount } = await openLibrary([CURRENT_LAW_RECORD]);

    // Then
    expect(await findCurrentLawRow()).toHaveTextContent('No reform · 1 report · ');

    // When: the same library once the report is archived, beside a saved reform's report
    unmount();
    await openLibrary([
      { ...CURRENT_LAW_RECORD, archived: true },
      { ...DELETED_REFORM_RECORD, reformId: SAVED_REFORM.id },
    ]);

    // Then: the reform's own report has loaded, and Current law isn't listed
    expect(await screen.findByText(/^Last run/)).toBeInTheDocument();
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
  });

  test('given the row is opened then it lists every such report, and All reforms goes back', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD, DELETED_REFORM_RECORD]);

    // When
    const list = await openCurrentLaw(user);

    // Then
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(CURRENT_LAW_TEXT.NAME);
    expect(await within(list).findByText('2026 report')).toBeInTheDocument();
    expect(await within(list).findByText('2026 household report')).toBeInTheDocument();
    expect(await within(list).findByText('2027 report')).toBeInTheDocument();
    expect(within(list).getAllByText(CURRENT_LAW_TEXT.REFORM_NOT_SAVED)).toHaveLength(1);

    // When
    await user.click(screen.getByRole('button', { name: 'All reforms' }));

    // Then
    expect(await findCurrentLawRow()).toBeInTheDocument();
    expect(screen.getByText(SAVED_REFORM.label!)).toBeInTheDocument();
  });

  test('given Archive on a row, and the question answered, then the report leaves the list', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_RECORD, CURRENT_LAW_HOUSEHOLD_RECORD]);
    const list = await openCurrentLaw(user);
    expect(reportRows(list)).toHaveLength(2);

    // When
    await user.click(within(list).getAllByRole('button', { name: 'Archive' })[0]);
    await answerArchiveQuestion(user, 'Archive');

    // Then
    await waitFor(() => expect(reportRows(list)).toHaveLength(1));
    expect(await within(list).findByText('2026 household report')).toBeInTheDocument();
  });

  test('given no saved reforms then the library still says so, under Current law', async () => {
    // When
    await openLibrary([CURRENT_LAW_RECORD], []);

    // Then
    const row = await findCurrentLawRow();
    const message = screen.getByText(NO_SAVED_REFORMS);
    expect(row.compareDocumentPosition(message)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  test('given a search then Current law shows while its words match, with no message that nothing does', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_RECORD]);
    await findCurrentLawRow();
    const search = screen.getByRole('textbox', { name: 'Search reforms' });

    // When
    await user.type(search, 'current');

    // Then
    expect(await findCurrentLawRow()).toBeInTheDocument();
    expect(screen.queryByText(SAVED_REFORM.label!)).not.toBeInTheDocument();
    expect(screen.queryByText(NO_MATCH)).not.toBeInTheDocument();

    // When
    await user.clear(search);
    await user.type(search, 'deduction');

    // Then
    expect(screen.getByText(SAVED_REFORM.label!)).toBeInTheDocument();
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
  });

  test('given no saved reforms and a search that hides Current law then it says nothing matches', async () => {
    // Given
    const user = userEvent.setup();
    await openLibrary([CURRENT_LAW_RECORD], []);
    await findCurrentLawRow();

    // When
    await user.type(screen.getByRole('textbox', { name: 'Search reforms' }), 'deduction');

    // Then
    expect(await screen.findByText(NO_MATCH)).toBeInTheDocument();
    expect(queryCurrentLawRow()).not.toBeInTheDocument();
    expect(screen.queryByText(NO_SAVED_REFORMS)).not.toBeInTheDocument();
  });

  test('given the saved reforms could not be read then Current law is still listed', async () => {
    // Given
    savedReports = [CURRENT_LAW_RECORD];
    mockFindReforms.mockRejectedValue(new Error('Service unavailable'));

    // When
    renderWithCountry(
      <QueryClientProvider client={testQueryClient()}>
        <ReformsPage />
      </QueryClientProvider>,
      'us',
      '/us/reforms?filter=yours'
    );

    // Then
    expect(await screen.findByText('Could not load your reforms')).toBeInTheDocument();
    expect(await findCurrentLawRow()).toBeInTheDocument();
  });
});
