import { screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import MinimumUserType from '@/components/auth/MinimumUserType';
import PublishReportButton from '@/components/flagship/publishedReport/PublishReportButton';
import type { AuthContextValue } from '@/libs/auth/AuthContext';
import {
  jsonResponse,
  requestsSent,
  requestsTo,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2ErrorBody,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  OWN_REPORT_ID,
  PUBLICATION_PATH,
  publicationItem,
  REPORT_ADDRESS,
  stubAuthorsApi,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import {
  PUBLISH_PAGE,
  renderForAuthor,
  REPORT_PAGE,
} from '@/tests/fixtures/pages/flagship/renderForAuthor';

/** The control that deletes a saved report's public page, and the question it asks first. */
const TAKE_DOWN = 'Take down the public page';
const TAKE_DOWN_QUESTION = 'Take down the public page?';

const OWN_RECORD: FlagshipReportRecord = {
  id: OWN_REPORT_ID,
  countryId: 'us',
  reportId: V2_ECONOMY_REPORT_ID,
  reportRunId: V2_REPORT_RUN_ID,
  apiReportId: null,
} as FlagshipReportRecord;

function renderButton({
  ownRecord = OWN_RECORD,
  session,
}: { ownRecord?: FlagshipReportRecord | null; session?: AuthContextValue } = {}) {
  return renderForAuthor(
    <PublishReportButton countryId="us" userReportId={OWN_REPORT_ID} ownRecord={ownRecord} />,
    { pathname: REPORT_PAGE, session }
  );
}

/**
 * The button beside a view that only an author sees. Once that view shows,
 * the user's type has been read, so the button would have read the public
 * page, and shown, by then.
 */
async function renderBesideAnAuthorsView(ownRecord: FlagshipReportRecord | null) {
  const view = renderForAuthor(
    <>
      <PublishReportButton countryId="us" userReportId={OWN_REPORT_ID} ownRecord={ownRecord} />
      <MinimumUserType minimum="author">
        <p>Shown to an author</p>
      </MinimumUserType>
    </>,
    { pathname: REPORT_PAGE }
  );
  await screen.findByText('Shown to an author');
  await waitFor(() => expect(view.queryClient.isFetching()).toBe(0));
  return view;
}

describe('PublishReportButton', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test.each(['author', 'admin'] as const)(
    'given a report\'s owner who is an %s then "Publish" opens its author\'s page',
    async (userType) => {
      stubAuthorsApi({ userType });
      const { navigation } = renderButton();

      await userEvent.click(await screen.findByRole('button', { name: 'Publish' }));

      expect(navigation.push).toHaveBeenCalledWith(PUBLISH_PAGE);
    }
  );

  test("given a standard user whose report isn't published then nothing shows", async () => {
    const { fetchStub } = stubAuthorsApi({ userType: 'standard' });
    const { queryClient } = renderButton();

    await waitFor(() => expect(requestsTo(fetchStub, PUBLICATION_PATH)).toHaveLength(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  test('given a standard user whose report is published, as an author who was demoted, then they may open the public page and take it down, after a question', async () => {
    const { sent } = stubAuthorsApi({ userType: 'standard', publication: publicationItem() });
    renderButton();

    const takeDown = await screen.findByRole('button', { name: TAKE_DOWN });
    expect(screen.getByRole('link', { name: 'Open public page' })).toHaveAttribute(
      'href',
      `/us/research/${REPORT_ADDRESS}`
    );
    expect(screen.queryByRole('button', { name: 'Edit public page' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    await userEvent.click(takeDown);
    expect(sent).toEqual([]);
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: TAKE_DOWN }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: TAKE_DOWN })).not.toBeInTheDocument()
    );
    expect(sent).toEqual([{ request: `DELETE ${PUBLICATION_PATH}`, body: undefined }]);
    expect(screen.queryByRole('link', { name: 'Open public page' })).not.toBeInTheDocument();
  });

  test('given an author\'s published report then "Take down the public page" follows "Open public page", and "Cancel" sends nothing', async () => {
    const { sent } = stubAuthorsApi({ publication: publicationItem() });
    renderButton();

    const takeDown = await screen.findByRole('button', { name: TAKE_DOWN });
    const publicPage = screen.getByRole('link', { name: 'Open public page' });
    expect(publicPage.compareDocumentPosition(takeDown)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await userEvent.click(takeDown);
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([]);
    expect(screen.getByRole('button', { name: 'Edit public page' })).toBeInTheDocument();
  });

  test('given an author whose page is taken down here then "Publish" shows again', async () => {
    stubAuthorsApi({ publication: publicationItem() });
    renderButton();

    await userEvent.click(await screen.findByRole('button', { name: TAKE_DOWN }));
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: TAKE_DOWN }));

    expect(await screen.findByRole('button', { name: 'Publish' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: TAKE_DOWN })).not.toBeInTheDocument();
  });

  test("given the take-down fails then it says so and the public page's controls stay", async () => {
    stubAuthorsApi({
      userType: 'standard',
      publication: publicationItem(),
      answers: {
        [`DELETE ${PUBLICATION_PATH}`]: () =>
          jsonResponse(v2ErrorBody('Something went wrong'), 500),
      },
    });
    renderButton();

    await userEvent.click(await screen.findByRole('button', { name: TAKE_DOWN }));
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: TAKE_DOWN }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not take down the public page. Try again.'
    );
    expect(screen.getByRole('button', { name: TAKE_DOWN })).toBeEnabled();
    expect(screen.getByRole('link', { name: 'Open public page' })).toBeInTheDocument();
  });

  test('given a signed-out reader then nothing shows and nothing is read', async () => {
    const { fetchStub } = stubAuthorsApi();
    const { queryClient } = renderButton({ session: makeAuthValue() });

    // Any read the button started has been answered.
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(requestsSent(fetchStub)).toEqual([]);
  });

  test("given an author who isn't the report's owner then nothing shows and the public page is not read", async () => {
    const { fetchStub } = stubAuthorsApi();
    await renderBesideAnAuthorsView(null);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(requestsTo(fetchStub, PUBLICATION_PATH)).toHaveLength(0);
  });

  test('given a saved report that names only an API v1 report then nothing shows and the public page is not read', async () => {
    const { fetchStub } = stubAuthorsApi();
    await renderBesideAnAuthorsView({
      ...OWN_RECORD,
      reportId: null,
      reportRunId: null,
      apiReportId: '615',
    });

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(requestsTo(fetchStub, PUBLICATION_PATH)).toHaveLength(0);
  });

  test('given a published report then it offers to edit the page, with a link to the page by its path', async () => {
    stubAuthorsApi({ publication: publicationItem() });
    const { navigation } = renderButton();

    const publicPage = await screen.findByRole('link', { name: 'Open public page' });
    expect(publicPage).toHaveAttribute('href', `/us/research/${REPORT_ADDRESS}`);
    expect(publicPage).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit public page' }));
    expect(navigation.push).toHaveBeenCalledWith(PUBLISH_PAGE);
  });

  test("given the public page can't be read then it says so, and reads it again when asked", async () => {
    const answers: Record<string, () => Response> = {
      [`GET ${PUBLICATION_PATH}`]: () => jsonResponse(v2ErrorBody('Something went wrong'), 500),
    };
    stubAuthorsApi({ publication: publicationItem(), answers });
    renderButton();

    const retry = await screen.findByRole(
      'button',
      { name: 'Could not check the public page. Try again' },
      { timeout: 4000 }
    );
    delete answers[`GET ${PUBLICATION_PATH}`];
    await userEvent.click(retry);

    expect(await screen.findByRole('button', { name: 'Edit public page' })).toBeInTheDocument();
  });
});
