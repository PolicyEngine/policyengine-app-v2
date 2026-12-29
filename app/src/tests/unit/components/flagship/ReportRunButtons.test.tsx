import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import ReportRunButtons from '@/components/flagship/ReportRunButtons';
import {
  requestsSent,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { ASSOCIATION_IDS, errorResponse, itemResponse } from '@/tests/fixtures/api/v2UserMocks';
import {
  AuthTestProvider,
  makeAuthValue,
  signedInAuthValue,
} from '@/tests/fixtures/libs/auth/authMocks';

const REPORT_ID = ASSOCIATION_IDS.REPORT;
const PUBLICATION_PATH = `/v2/user-reports/${REPORT_ID}/publication`;
const TAKE_DOWN_REASON = 'Take down the public page to change this report.';

/** The owner's read of the report's public page: published, or not (404). */
const publishedRoute = () => itemResponse({ id: 'publication', user_report_id: REPORT_ID });
const notPublishedRoute = () => errorResponse(404, 'Not published');

const onUpdate = vi.fn();
const onCreate = vi.fn();

function renderButtons({
  reportId = REPORT_ID,
  auth = signedInAuthValue(),
  ...props
}: Partial<React.ComponentProps<typeof ReportRunButtons>> & {
  auth?: ReturnType<typeof makeAuthValue>;
} = {}) {
  render(
    <AuthTestProvider value={auth}>
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <ReportRunButtons
          countryId="us"
          reportId={reportId}
          working={null}
          disabled={false}
          onUpdate={onUpdate}
          onCreate={onCreate}
          layout="panel"
          {...props}
        />
      </QueryClientProvider>
    </AuthTestProvider>
  );
}

const updateButton = () => screen.queryByRole('button', { name: 'Update existing report' });
const createButton = () => screen.getByRole('button', { name: 'Create new report' });
/** Each button's words and style ('default' is the accent one), as a reader meets them. */
const buttonsInOrder = () =>
  screen.getAllByRole('button').map((button) => [button.textContent, button.dataset.variant]);

describe('ReportRunButtons', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    stubPublicApiFetch({ [PUBLICATION_PATH]: notPublishedRoute });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a published report then Update existing report is off with its reason, and Create new report is on', async () => {
    // Given
    stubPublicApiFetch({ [PUBLICATION_PATH]: publishedRoute });

    // When
    renderButtons();

    // Then
    expect(await screen.findByText(TAKE_DOWN_REASON)).toBeInTheDocument();
    expect(updateButton()).toBeDisabled();
    expect(updateButton()).toHaveAccessibleDescription(TAKE_DOWN_REASON);
    expect(createButton()).toBeEnabled();
  });

  test('given a report that is not published then each button does what it says', async () => {
    // Given
    const user = userEvent.setup();
    renderButtons();

    // When
    await user.click(updateButton()!);
    await user.click(createButton());

    // Then
    expect(onUpdate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(TAKE_DOWN_REASON)).not.toBeInTheDocument();
  });

  test("given no report of the reader's own then only Create new report shows", async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderButtons({ reportId: null });

    // Then
    expect(updateButton()).not.toBeInTheDocument();
    expect(createButton()).toBeEnabled();
    expect(requestsSent(fetchStub)).toEqual([]);
  });

  test.each([
    ['update', 'Updating report…', 'Create new report'],
    ['create', 'Creating new report…', 'Update existing report'],
  ] as const)(
    'given one of them is working (%s) then both are off, and it says what it does',
    (working, workingText, otherText) => {
      // When
      renderButtons({ working });

      // Then
      expect(screen.getByRole('button', { name: workingText })).toBeDisabled();
      expect(screen.getByRole('button', { name: otherText })).toBeDisabled();
    }
  );

  test('given a signed-out browser, which publishes nothing, then no public page is read', async () => {
    // Given
    const fetchStub = stubPublicApiFetch();

    // When
    renderButtons({ auth: makeAuthValue() });

    // Then
    expect(updateButton()).toBeEnabled();
    expect(requestsSent(fetchStub)).toEqual([]);
  });

  test('given the panel then Create new report is on top, as the main action', () => {
    // When
    renderButtons({ layout: 'panel' });

    // Then
    expect(buttonsInOrder()).toEqual([
      ['Create new report', 'default'],
      ['Update existing report', 'outline'],
    ]);
  });

  test("given Build's bar then Create new report is last, as the main action", () => {
    // When
    renderButtons({ layout: 'bar' });

    // Then
    expect(buttonsInOrder()).toEqual([
      ['Update existing report', 'outline'],
      ['Create new report', 'default'],
    ]);
  });

  test.each([
    ['panel', ['Create new report', 'Update existing report', TAKE_DOWN_REASON]],
    ['bar', [TAKE_DOWN_REASON, 'Update existing report', 'Create new report']],
  ] as const)(
    'given a published report (%s) then its reason is beside Update existing report',
    async (layout, textsInOrder) => {
      // Given
      stubPublicApiFetch({ [PUBLICATION_PATH]: publishedRoute });

      // When
      renderButtons({ layout });

      // Then
      const reason = await screen.findByText(TAKE_DOWN_REASON);
      expect([...reason.parentElement!.children].map((child) => child.textContent)).toEqual(
        textsInOrder
      );
    }
  );
});
