import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  QueryObserver,
} from '@tanstack/react-query';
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
import { ASSOCIATION_IDS, errorResponse, itemResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  LINK_HOUSEHOLDS_DESCRIPTION,
  LINK_HOUSEHOLDS_LABEL,
  ownersReportItem,
  stubOwnersReport,
} from '@/tests/fixtures/components/flagship/report/linkHouseholdsSwitchMocks';
import { AuthTestProvider, signedInAuthValue } from '@/tests/fixtures/libs/auth/authMocks';

const API_REFUSAL = 'The report could not be changed.';

/** What the browser's `fetch` throws when no answer arrives. */
const noAnswer = () => new TypeError('Failed to fetch');

/** Where the report page keeps the shared read of the owner's link. */
const SHARED_READ_KEY = [...savedReportQueryKeys.shared, 'us', ASSOCIATION_IDS.REPORT];

function renderSwitch(
  control: 'switch' | 'checkbox',
  userReportId: string,
  auth: AuthContextValue = signedInAuthValue()
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const switchDrawn = (drawing: number) => (
    <QueryClientProvider client={queryClient}>
      <AuthTestProvider value={auth}>
        <LinkHouseholdsSwitch key={drawing} userReportId={userReportId} control={control} />
      </AuthTestProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(switchDrawn(1));
  /** Takes the switch off the page and draws another, as leaving the report and opening it again does. */
  const drawAnew = () => rerender(switchDrawn(2));
  return { queryClient, drawAnew };
}

/** The records of saved reports that the page has read. */
const readRecords = (queryClient: QueryClient) =>
  queryClient
    .getQueriesData<FlagshipReportRecord | null>({ queryKey: savedReportQueryKeys.record })
    .map(([, record]) => record);

// The report's own page has the switch, the publish page the checkbox.
describe.each(['switch', 'checkbox'] as const)('LinkHouseholdsSwitch as a %s', (control) => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    vi.unstubAllGlobals();
  });

  test('given the owner turns the switch on then only that setting is sent, and the switch stays on', async () => {
    // Given
    const user = userEvent.setup();
    let letChangeThrough: () => void = () => {};
    const changeHeld = new Promise<void>((resolve) => {
      letChangeThrough = resolve;
    });
    // The record is read again after the change, but that read never answers
    // here: the switch must not wait for it.
    const requests = stubOwnersReport(
      ownersReportItem(),
      async (storeChange) => {
        await changeHeld;
        return storeChange();
      },
      new Promise(() => {})
    );
    const { queryClient } = renderSwitch(control, ASSOCIATION_IDS.REPORT);
    // The open report page holds the shared read.
    const readSharedReport = vi.fn(async () => null);
    const closePage = new QueryObserver(queryClient, {
      queryKey: SHARED_READ_KEY,
      queryFn: readSharedReport,
    }).subscribe(() => {});
    const linkSwitch = await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL });
    expect(linkSwitch).not.toBeChecked();

    // When: its label is part of the control
    await user.click(screen.getByText(LINK_HOUSEHOLDS_LABEL));

    // Then: while it saves, it shows the new position and a press does nothing.
    // It isn't disabled, which would take the keyboard's focus from it.
    await waitFor(() => expect(linkSwitch).toBeChecked());
    expect(linkSwitch).toHaveAttribute('aria-disabled', 'true');
    expect(linkSwitch).toBeEnabled();
    await user.click(linkSwitch);

    // Then: once saved, it shows what API v2 stored
    letChangeThrough();
    await waitFor(() => expect(linkSwitch).toHaveAttribute('aria-disabled', 'false'));
    expect(linkSwitch).toBeChecked();
    expect(requests).toEqual([
      { method: 'GET', query: { country_id: 'us' }, body: undefined },
      { method: 'PATCH', query: { country_id: 'us' }, body: { show_households: true } },
      { method: 'GET', query: { country_id: 'us' }, body: undefined },
    ]);
    // What the link lists is out of date now, but isn't read again at once:
    // that read could undo a new run that the page saves meanwhile.
    expect(queryClient.getQueryState(SHARED_READ_KEY)?.isInvalidated).toBe(true);
    expect(readSharedReport).toHaveBeenCalledTimes(1);
    closePage();
  });

  test("given the owner's report then a sentence under the switch says what it does", async () => {
    // Given
    stubOwnersReport(ownersReportItem());

    // When
    renderSwitch(control, ASSOCIATION_IDS.REPORT);

    // Then
    expect(
      await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL })
    ).toHaveAccessibleDescription(LINK_HOUSEHOLDS_DESCRIPTION);
    expect(screen.getByText(LINK_HOUSEHOLDS_DESCRIPTION)).toBeVisible();
  });

  test("given the change can't be saved then the switch goes back and says why", async () => {
    // Given
    const user = userEvent.setup();
    stubOwnersReport(ownersReportItem({ show_households: true }), () =>
      errorResponse(503, API_REFUSAL)
    );
    renderSwitch(control, ASSOCIATION_IDS.REPORT);
    const linkSwitch = await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL });
    expect(linkSwitch).toBeChecked();

    // When
    await user.click(linkSwitch);

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent(
      `The change was not saved: ${API_REFUSAL}`
    );
    expect(linkSwitch).toBeChecked();
    expect(linkSwitch).toHaveAttribute('aria-disabled', 'false');
  });

  test('given no network connection then the change fails at once and the switch says why', async () => {
    // Given
    const user = userEvent.setup();
    const requests = stubOwnersReport(ownersReportItem({ show_households: true }), () => {
      throw noAnswer();
    });
    renderSwitch(control, ASSOCIATION_IDS.REPORT);
    const linkSwitch = await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL });
    onlineManager.setOnline(false);

    // When
    await user.click(linkSwitch);

    // Then
    expect(await screen.findByRole('alert')).toHaveTextContent('The change was not saved: ');
    expect(linkSwitch).toBeChecked();

    // Then: the record is read again once the connection is back
    onlineManager.setOnline(true);
    await waitFor(() =>
      expect(requests.map(({ method }) => method)).toEqual(['GET', 'PATCH', 'GET'])
    );
  });

  test('given the change is stored but its answer is lost then the switch shows what is stored', async () => {
    // Given
    const user = userEvent.setup();
    const requests = stubOwnersReport(ownersReportItem(), (storeChange) => {
      storeChange();
      throw noAnswer();
    });
    renderSwitch(control, ASSOCIATION_IDS.REPORT);
    const linkSwitch = await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL });

    // When
    await user.click(linkSwitch);

    // Then: the record is read again, and the change turns out to be saved
    await waitFor(() =>
      expect(requests.map(({ method }) => method)).toEqual(['GET', 'PATCH', 'GET'])
    );
    await waitFor(() => expect(linkSwitch).toHaveAttribute('aria-disabled', 'false'));
    await waitFor(() => expect(linkSwitch).toBeChecked());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('given API v2 answers with another value than was pressed then the switch shows its answer', async () => {
    // Given
    const user = userEvent.setup();
    const requests = stubOwnersReport(
      ownersReportItem(),
      () => itemResponse(ownersReportItem({ show_households: false })),
      new Promise(() => {})
    );
    renderSwitch(control, ASSOCIATION_IDS.REPORT);
    const linkSwitch = await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL });

    // When
    await user.click(linkSwitch);

    // Then
    await waitFor(() => expect(requests).toHaveLength(3));
    await waitFor(() => expect(linkSwitch).toHaveAttribute('aria-disabled', 'false'));
    expect(linkSwitch).not.toBeChecked();
  });

  test('given the switch is drawn anew while the change saves then it still follows the change', async () => {
    // Given
    const user = userEvent.setup();
    let refuseChange: () => void = () => {};
    const changeHeld = new Promise<void>((resolve) => {
      refuseChange = resolve;
    });
    stubOwnersReport(ownersReportItem(), async () => {
      await changeHeld;
      return errorResponse(503, API_REFUSAL);
    });
    const { drawAnew } = renderSwitch(control, ASSOCIATION_IDS.REPORT);
    await user.click(await screen.findByRole(control, { name: LINK_HOUSEHOLDS_LABEL }));

    // When
    drawAnew();

    // Then
    const linkSwitch = screen.getByRole(control, { name: LINK_HOUSEHOLDS_LABEL });
    await waitFor(() => expect(linkSwitch).toBeChecked());
    expect(linkSwitch).toHaveAttribute('aria-disabled', 'true');
    refuseChange();
    expect(await screen.findByRole('alert')).toHaveTextContent(API_REFUSAL);
    expect(linkSwitch).not.toBeChecked();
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
    const { queryClient } = renderSwitch(control, V2_ECONOMY_REPORT_ID, DISABLED_AUTH);

    // Then
    await waitFor(() =>
      expect(readRecords(queryClient)).toEqual([
        expect.objectContaining({ reportId: V2_ECONOMY_REPORT_ID }),
      ])
    );
    expect(screen.queryByRole(control)).not.toBeInTheDocument();
  });
});
