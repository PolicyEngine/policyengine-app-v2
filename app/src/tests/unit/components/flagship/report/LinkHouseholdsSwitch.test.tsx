import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  LocalStorageFlagshipReportStore,
  type FlagshipReportRecord,
} from '@/api/flagshipReportStore';
import LinkHouseholdsSwitch from '@/components/flagship/report/household/LinkHouseholdsSwitch';
import { savedReportQueryKeys } from '@/hooks/useFlagshipStores';
import { DISABLED_AUTH, type AuthContextValue } from '@/libs/auth/AuthContext';
import { V2_ECONOMY_REPORT_ID } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  ASSOCIATION_IDS,
  deferredResponse,
  errorResponse,
  itemResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  LINK_HOUSEHOLDS_LABEL,
  ownersReportItem,
  stubOwnersReport,
} from '@/tests/fixtures/components/flagship/report/linkHouseholdsSwitchMocks';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

const API_REFUSAL = 'The report could not be changed.';

/** Where the report page keeps the shared read of the owner's link. */
const SHARED_READ_KEY = [...savedReportQueryKeys.shared, 'us', ASSOCIATION_IDS.REPORT];

function renderSwitch(userReportId: string, auth: AuthContextValue = signedInAuthValue()) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={auth}>
        <LinkHouseholdsSwitch userReportId={userReportId} />
      </AuthTestProvider>
    </QueryClientProvider>
  );
  return queryClient;
}

/** The records of saved reports that the page has read. */
const readRecords = (queryClient: QueryClient) =>
  queryClient
    .getQueriesData<FlagshipReportRecord | null>({ queryKey: savedReportQueryKeys.record })
    .map(([, record]) => record);

describe('LinkHouseholdsSwitch', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the owner turns the switch on then only that setting is sent, and the switch stays on', async () => {
    // Given
    const user = userEvent.setup();
    const { response, answer } = deferredResponse();
    const requests = stubOwnersReport(ownersReportItem(), () => response);
    const queryClient = renderSwitch(ASSOCIATION_IDS.REPORT);
    queryClient.setQueryData(SHARED_READ_KEY, null);
    const linkSwitch = await screen.findByRole('switch', { name: LINK_HOUSEHOLDS_LABEL });
    expect(linkSwitch).not.toBeChecked();

    // When: its label is part of the control
    await user.click(screen.getByText(LINK_HOUSEHOLDS_LABEL));

    // Then: while it saves, it shows the new position and can't be pressed again
    await waitFor(() => expect(linkSwitch).toBeChecked());
    expect(linkSwitch).toBeDisabled();
    await user.click(linkSwitch);

    // Then: once saved, it shows what API v2 stored
    answer(itemResponse(ownersReportItem({ show_households: true })));
    await waitFor(() => expect(linkSwitch).toBeEnabled());
    expect(linkSwitch).toBeChecked();
    expect(requests.filter(({ method }) => method === 'PATCH')).toEqual([
      { method: 'PATCH', query: { country_id: 'us' }, body: { show_households: true } },
    ]);
    // The page's shared read of the link is read again when it is next shown.
    expect(queryClient.getQueryState(SHARED_READ_KEY)?.isInvalidated).toBe(true);
  });

  test("given the change can't be saved then the switch goes back and says why", async () => {
    // Given
    const user = userEvent.setup();
    stubOwnersReport(ownersReportItem({ show_households: true }), () =>
      errorResponse(503, API_REFUSAL)
    );
    renderSwitch(ASSOCIATION_IDS.REPORT);
    const linkSwitch = await screen.findByRole('switch', { name: LINK_HOUSEHOLDS_LABEL });
    expect(linkSwitch).toBeChecked();

    // When
    await user.click(linkSwitch);

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `The change was not saved: ${API_REFUSAL}`
    );
    expect(linkSwitch).toBeChecked();
    expect(linkSwitch).toBeEnabled();
  });

  test('given a report saved only in this browser then there is no switch', async () => {
    // Given
    await new LocalStorageFlagshipReportStore().create({
      countryId: 'us',
      apiReportId: null,
      reportId: V2_ECONOMY_REPORT_ID,
      title: 'CTC to $2,500',
      sourceNote: null,
      year: '2026',
    });

    // When
    const queryClient = renderSwitch(V2_ECONOMY_REPORT_ID, DISABLED_AUTH);

    // Then
    await waitFor(() =>
      expect(readRecords(queryClient)).toEqual([
        expect.objectContaining({ reportId: V2_ECONOMY_REPORT_ID }),
      ])
    );
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
