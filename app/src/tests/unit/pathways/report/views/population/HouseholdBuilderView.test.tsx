import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import HouseholdBuilderView from '@/pathways/report/views/population/HouseholdBuilderView';
import {
  populationWithUnsendableTractGeoid,
  UNSENDABLE_TRACT_GEOID_ERROR,
} from '@/tests/fixtures/pathways/report/views/HouseholdBuilderViewMocks';
import { SPM_TEST_YEAR } from '@/tests/fixtures/spm/spmMocks';
import { reviewMetadata } from '@/tests/fixtures/spm/spmReviewMocks';

vi.mock('react-redux', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react-redux')>()),
  useSelector: (selector: (state: any) => unknown) => selector({ metadata: reviewMetadata }),
}));
vi.mock('@/hooks/useReportYear', () => ({ useReportYear: () => SPM_TEST_YEAR }));

const mockFetch = vi.fn();
const clients: QueryClient[] = [];

function renderBuilder(onSubmitSuccess: () => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  clients.push(client);

  render(
    <QueryClientProvider client={client}>
      <HouseholdBuilderView
        population={populationWithUnsendableTractGeoid}
        countryId="us"
        onSubmitSuccess={onSubmitSuccess}
      />
    </QueryClientProvider>
  );
}

describe('HouseholdBuilderView save errors', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', mockFetch);
    mockFetch.mockReset();
  });

  afterEach(() => {
    clients.splice(0).forEach((client) => client.clear());
    vi.unstubAllGlobals();
  });

  test('given a geography id the payload cannot send then shows its error as a save error', async () => {
    // Given
    const user = userEvent.setup();
    const onSubmitSuccess = vi.fn();
    renderBuilder(onSubmitSuccess);
    const save = screen.getByRole('button', { name: 'Save household' });
    await waitFor(() => expect(save).toBeEnabled());

    // When
    await user.click(save);

    // Then
    expect(await screen.findByText(UNSENDABLE_TRACT_GEOID_ERROR.message)).toBeVisible();
    expect(screen.getByText('Unable to save household')).toBeVisible();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(onSubmitSuccess).not.toHaveBeenCalled();
    expect(save).toBeEnabled();
  });
});
