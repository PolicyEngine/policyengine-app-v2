import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import CurrentLawReportsView from '@/components/flagship/CurrentLawReportsView';
import { stubPublicApiFetch } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { answerArchiveQuestion } from '@/tests/fixtures/components/flagship/archiveQuestion';
import {
  CURRENT_LAW_ASSOCIATION_IDS,
  CURRENT_LAW_HOUSEHOLD_RECORD,
  CURRENT_LAW_TEXT,
  currentLawReportRoutes,
  DELETED_REFORM_RECORD,
} from '@/tests/fixtures/components/flagship/currentLawReportsMocks';
import { seedDeductionMetadata } from '@/tests/fixtures/components/flagship/draftEditorFixtures';
import { archiveReportMock } from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';

/** App v3 on API v2: V3_API_ROUTES is 'v2'. */
vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

const mockPush = vi.fn();

vi.mock('@/contexts/NavigationContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/contexts/NavigationContext')>()),
  useAppNavigate: () => ({ push: mockPush, replace: vi.fn(), back: vi.fn() }),
}));

function renderView(archive = archiveReportMock()) {
  render(
    <QueryClientProvider client={testQueryClient()}>
      <CurrentLawReportsView
        lead={<span>All reforms</span>}
        countryId="us"
        reports={[CURRENT_LAW_HOUSEHOLD_RECORD, DELETED_REFORM_RECORD]}
        archive={archive}
      />
    </QueryClientProvider>
  );
  return archive;
}

/** The view's rows, once both reports are read. */
async function reportRows(): Promise<HTMLElement[]> {
  const list = screen.getByRole('region', { name: CURRENT_LAW_TEXT.LIST });
  await waitFor(() => expect(within(list).getAllByText('Done')).toHaveLength(2));
  return [...list.querySelectorAll<HTMLElement>('[data-report-row]')];
}

describe('CurrentLawReportsView', () => {
  beforeEach(() => {
    mockPush.mockReset();
    seedDeductionMetadata();
    stubPublicApiFetch(currentLawReportRoutes());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given reports that name no saved reform then each is a row that opens it and archives it, with no re-run', async () => {
    // When
    renderView();

    // Then: the reports ran on versions older than the loaded one, which a reform's list re-runs
    const rows = await reportRows();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(CURRENT_LAW_TEXT.NAME);
    expect(screen.getByText('All reforms')).toBeInTheDocument();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('2026 household report');
    expect(rows[1]).toHaveTextContent('2027 report');
    for (const row of rows) {
      expect(
        within(row)
          .getAllByRole('button')
          .map((button) => button.textContent)
      ).toEqual(['View results', 'Archive']);
    }
  });

  test("given a row's button then the report opens at its user-report association's link", async () => {
    // Given
    const user = userEvent.setup();
    renderView();
    const rows = await reportRows();

    // When
    await user.click(within(rows[0]).getByRole('button', { name: 'View results' }));
    await user.click(within(rows[1]).getByRole('button', { name: 'View results' }));

    // Then
    expect(mockPush.mock.calls).toEqual([
      [`/us/report/${CURRENT_LAW_ASSOCIATION_IDS.HOUSEHOLD}`],
      [`/us/report/${CURRENT_LAW_ASSOCIATION_IDS.DELETED_REFORM}`],
    ]);
  });

  test('given Archive on a row, and the question answered, then that report is archived', async () => {
    // Given
    const user = userEvent.setup();
    const archive = renderView();
    const rows = await reportRows();

    // When
    await user.click(within(rows[0]).getByRole('button', { name: 'Archive' }));
    await answerArchiveQuestion(user, 'Archive');

    // Then
    expect(archive.archiveReport).toHaveBeenCalledTimes(1);
    expect(archive.archiveReport).toHaveBeenCalledWith(CURRENT_LAW_HOUSEHOLD_RECORD);
  });
});
