import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import ArchivedSection from '@/components/flagship/ArchivedSection';
import type { ArchiveReport } from '@/hooks/useArchiveReport';
import {
  jsonResponse,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  v2EconomyReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import {
  ARCHIVE_TEST_IDS,
  ARCHIVE_TEST_TITLES,
  ARCHIVE_TEXT,
  ARCHIVED_REPORT_RECORD,
  archiveReportMock,
} from '@/tests/fixtures/hooks/useArchiveReportMocks';

/** App v3 after the switch: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockPush = vi.fn();

vi.mock('@/contexts/NavigationContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/contexts/NavigationContext')>();
  return { ...actual, useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }) };
});

/** The saved reform the archived reports were run from, by its ID; any other isn't saved. */
const savedReformName = (reformId: string) =>
  reformId === ARCHIVE_TEST_IDS.REFORM ? 'A larger child tax credit' : undefined;

/** A second archived report, of a reform that was deleted. */
const ORPHANED_REPORT: FlagshipReportRecord = {
  ...ARCHIVED_REPORT_RECORD,
  id: '53535353-5353-4535-8535-535353535353',
  title: ARCHIVE_TEST_TITLES.ORPHANED,
  reformId: 'rf-deleted-reform',
};

function renderSection({
  reports = [ARCHIVED_REPORT_RECORD],
  query = '',
  archive = archiveReportMock(),
}: {
  reports?: FlagshipReportRecord[];
  query?: string;
  archive?: ArchiveReport;
} = {}) {
  stubPublicApiFetch({
    [`/v2/reports/${V2_ECONOMY_REPORT_ID}`]: () =>
      jsonResponse(v2ItemEnvelope({ ...v2EconomyReport({ year: 2027 }), result: undefined })),
  });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ArchivedSection
        countryId="us"
        query={query}
        reports={reports}
        reformName={savedReformName}
        archive={archive}
      />
    </QueryClientProvider>
  );
}

/** Opens the section, which starts closed. */
async function openSection(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Archived' }));
}

describe('ArchivedSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seedDeductionMetadata();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given nothing archived then there is no Archived section', () => {
    // When
    const { container } = renderSection({ reports: [] });

    // Then
    expect(container).toBeEmptyDOMElement();
  });

  test('given an archived report then the section starts closed', () => {
    // When
    renderSection();

    // Then
    expect(screen.getByRole('button', { name: 'Archived' })).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    expect(screen.queryByText(ARCHIVE_TEST_TITLES.ARCHIVED)).not.toBeInTheDocument();
  });

  test('given the section opened then it lists the report under Reports, by its title, with Open and Bring back and nothing else', async () => {
    // Given
    const user = userEvent.setup();
    renderSection();

    // When
    await openSection(user);

    // Then
    const reports = screen.getByRole('region', { name: 'Reports' });
    expect(within(reports).getByText(ARCHIVE_TEST_TITLES.ARCHIVED)).toBeInTheDocument();
    expect(await within(reports).findByText('2027 report')).toBeInTheDocument();
    expect(within(reports).getByRole('button', { name: 'Bring back' })).toBeInTheDocument();
    expect(within(reports).getByRole('button', { name: /view results|open/i })).toBeInTheDocument();
    expect(within(reports).queryByRole('button', { name: 'Archive' })).not.toBeInTheDocument();
    expect(within(reports).queryByRole('button', { name: /re-run/i })).not.toBeInTheDocument();
  });

  test('given Bring back then it brings that report back', async () => {
    // Given
    const user = userEvent.setup();
    const archive = archiveReportMock();
    renderSection({ archive });
    await openSection(user);

    // When
    await user.click(screen.getByRole('button', { name: 'Bring back' }));

    // Then
    expect(archive.setArchived).toHaveBeenCalledWith(ARCHIVED_REPORT_RECORD, false);
  });

  test('given Open then it opens the report at its link', async () => {
    // Given
    const user = userEvent.setup();
    renderSection();
    await openSection(user);

    // When
    await user.click(await screen.findByRole('button', { name: /view results/i }));

    // Then
    expect(mockPush).toHaveBeenCalledWith(`/us/report/${ARCHIVED_REPORT_RECORD.id}`);
  });

  test('given a report whose reform is not saved then its row has no Bring back', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ reports: [ORPHANED_REPORT] });

    // When
    await openSection(user);

    // Then
    expect(screen.getByText(ARCHIVE_TEST_TITLES.ORPHANED)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bring back' })).not.toBeInTheDocument();
  });

  test("given the page's search text then only reports whose titles match stay", async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ reports: [ARCHIVED_REPORT_RECORD, ORPHANED_REPORT], query: 'energy' });

    // When
    await openSection(user);

    // Then
    expect(screen.getByText(ARCHIVE_TEST_TITLES.ORPHANED)).toBeInTheDocument();
    expect(screen.queryByText(ARCHIVE_TEST_TITLES.ARCHIVED)).not.toBeInTheDocument();
  });

  test('given search text that matches no archived report then it says none match', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({ query: 'nothing like this' });

    // When
    await openSection(user);

    // Then
    expect(screen.getByText('No archived reports match.')).toBeInTheDocument();
    expect(screen.queryByText(ARCHIVE_TEST_TITLES.ARCHIVED)).not.toBeInTheDocument();
  });

  test('given a bring-back that failed then the section says so', async () => {
    // Given
    const user = userEvent.setup();
    renderSection({
      archive: archiveReportMock({
        failed: { recordId: ARCHIVED_REPORT_RECORD.id, archived: false },
      }),
    });

    // When
    await openSection(user);

    // Then
    expect(screen.getByRole('alert')).toHaveTextContent(ARCHIVE_TEXT.BRING_BACK_FAILED);
  });
});
