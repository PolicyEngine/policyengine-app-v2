import { useState } from 'react';
import { onlineManager } from '@tanstack/react-query';
import { fireEvent, screen, userEvent, waitFor, within } from '@test-utils';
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
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { noContentResponse } from '@/tests/fixtures/api/v2UserMocks';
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
const TAKEN_DOWN = 'The public page is taken down.';

const OWN_RECORD: FlagshipReportRecord = {
  id: OWN_REPORT_ID,
  countryId: 'us',
  reportId: V2_ECONOMY_REPORT_ID,
  reportRunId: V2_REPORT_RUN_ID,
  apiReportId: null,
} as FlagshipReportRecord;

function renderButton({
  ownRecord = OWN_RECORD,
  offersPublish,
  session,
}: {
  ownRecord?: FlagshipReportRecord | null;
  offersPublish?: boolean;
  session?: AuthContextValue;
} = {}) {
  return renderForAuthor(
    <PublishReportButton
      countryId="us"
      userReportId={OWN_REPORT_ID}
      ownRecord={ownRecord}
      offersPublish={offersPublish}
    />,
    { pathname: REPORT_PAGE, session }
  );
}

/**
 * A standard owner's published page whose take-down API v2 answers only
 * when the test calls `answerTakeDown`, with 204 or, given `failing`, 500;
 * reads find the page until it is taken down.
 */
function stubHeldTakeDown({ failing = false }: { failing?: boolean } = {}) {
  let answerTakeDown!: () => void;
  const takeDownAnswered = new Promise<void>((resolve) => {
    answerTakeDown = resolve;
  });
  let published = true;
  const { sent } = stubAuthorsApi({
    userType: 'standard',
    handlers: {
      [PUBLICATION_PATH]: async (_url, request) => {
        if (request.method !== 'DELETE') {
          return published
            ? jsonResponse(v2ItemEnvelope(publicationItem()))
            : jsonResponse(v2ErrorBody('Not found'), 404);
        }
        await takeDownAnswered;
        if (failing) {
          return jsonResponse(v2ErrorBody('Something went wrong'), 500);
        }
        published = false;
        return noContentResponse();
      },
    },
  });
  return { answerTakeDown, sent };
}

/** The button, drawn anew whenever "Draw the page again" is pressed, as the economy report's page does when its run finishes. */
function RedrawnButton() {
  const [drawing, setDrawing] = useState(0);
  return (
    <>
      <button type="button" onClick={() => setDrawing((count) => count + 1)}>
        Draw the page again
      </button>
      <PublishReportButton
        key={drawing}
        countryId="us"
        userReportId={OWN_REPORT_ID}
        ownRecord={OWN_RECORD}
      />
    </>
  );
}

/** Opens the take-down's question and confirms it. */
async function confirmTakeDown() {
  await userEvent.click(await screen.findByRole('button', { name: TAKE_DOWN }));
  const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
  await userEvent.click(within(question).getByRole('button', { name: TAKE_DOWN }));
  return question;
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
    onlineManager.setOnline(true);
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

  test('given a standard user whose report is published, as an author who was demoted, then "Take down the public page" shows in place of "Publish", and takes it down after a question', async () => {
    const { sent } = stubAuthorsApi({ userType: 'standard', publication: publicationItem() });
    renderButton();

    const takeDown = await screen.findByRole('button', { name: TAKE_DOWN });
    expect(screen.getAllByRole('button')).toEqual([takeDown]);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    await userEvent.click(takeDown);
    expect(sent).toEqual([]);
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: TAKE_DOWN }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: TAKE_DOWN })).not.toBeInTheDocument()
    );
    expect(sent).toEqual([{ request: `DELETE ${PUBLICATION_PATH}`, body: undefined }]);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    const done = await screen.findByRole('status');
    expect(done).toHaveTextContent(TAKEN_DOWN);
    expect(done).toHaveFocus();
  });

  test('given a standard owner who answers "Cancel" then nothing is sent, the page stays, and the focus goes back to the button', async () => {
    const { sent } = stubAuthorsApi({ userType: 'standard', publication: publicationItem() });
    renderButton();

    // As in Safari, pressing the button doesn't give it the focus.
    fireEvent.click(await screen.findByRole('button', { name: TAKE_DOWN }));
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(sent).toEqual([]);
    expect(screen.getByRole('button', { name: TAKE_DOWN })).toHaveFocus();
  });

  test.each(['author', 'admin'] as const)(
    "given an %s's published report then the report's page offers no take-down: the author's page has it",
    async (userType) => {
      stubAuthorsApi({ userType, publication: publicationItem() });
      renderButton();

      expect(await screen.findByRole('button', { name: 'Edit public page' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: TAKE_DOWN })).not.toBeInTheDocument();
    }
  );

  test('given the take-down fails then the question stays open and says so, and "Cancel" leaves the button', async () => {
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

    expect(await within(question).findByRole('alert')).toHaveTextContent(
      'Could not take down the public page. Try again.'
    );
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: TAKE_DOWN })).toBeEnabled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('given a page already taken down elsewhere, which API v2 answers with 404, then it counts as taken down', async () => {
    // The page's first read finds it; it was gone by the time of the take-down.
    let reads = 0;
    const notFound = () => jsonResponse(v2ErrorBody('Not found'), 404);
    stubAuthorsApi({
      userType: 'standard',
      publication: publicationItem(),
      answers: {
        [`GET ${PUBLICATION_PATH}`]: () =>
          (reads += 1) === 1 ? jsonResponse(v2ItemEnvelope(publicationItem())) : notFound(),
        [`DELETE ${PUBLICATION_PATH}`]: notFound,
      },
    });
    renderButton();

    await userEvent.click(await screen.findByRole('button', { name: TAKE_DOWN }));
    const question = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    await userEvent.click(within(question).getByRole('button', { name: TAKE_DOWN }));

    expect(await screen.findByRole('status')).toHaveTextContent(TAKEN_DOWN);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: TAKE_DOWN })).not.toBeInTheDocument();
  });

  test('while the take-down is being sent then only its confirmation is disabled, and "Cancel" closes the question, giving the focus back to the button, which waits for the answer', async () => {
    const { answerTakeDown } = stubHeldTakeDown();
    renderButton();

    const question = await confirmTakeDown();
    await waitFor(() =>
      expect(within(question).getByRole('button', { name: TAKE_DOWN })).toBeDisabled()
    );
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const waiting = screen.getByRole('button', { name: TAKE_DOWN });
    expect(waiting).toHaveAttribute('aria-disabled', 'true');
    expect(waiting).toHaveFocus();
    answerTakeDown();

    const done = await screen.findByRole('status');
    expect(done).toHaveTextContent(TAKEN_DOWN);
    expect(done).toHaveFocus();
  });

  test('given the question closed while the take-down was being sent, and then it fails, then the question opens again and says so', async () => {
    const { answerTakeDown } = stubHeldTakeDown({ failing: true });
    renderButton();

    const question = await confirmTakeDown();
    await userEvent.click(within(question).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    answerTakeDown();

    const askedAgain = await screen.findByRole('dialog', { name: TAKE_DOWN_QUESTION });
    expect(within(askedAgain).getByRole('alert')).toHaveTextContent(
      'Could not take down the public page. Try again.'
    );
  });

  test('given the browser counts itself offline then the take-down is still sent, not held', async () => {
    const { sent } = stubAuthorsApi({ userType: 'standard', publication: publicationItem() });
    const { queryClient } = renderButton();
    await screen.findByRole('button', { name: TAKE_DOWN });
    onlineManager.setOnline(false);

    await confirmTakeDown();

    await waitFor(() =>
      expect(sent).toEqual([{ request: `DELETE ${PUBLICATION_PATH}`, body: undefined }])
    );
    // The page's read after it, which waits while offline, is answered before the test ends.
    onlineManager.setOnline(true);
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
  });

  test.each([
    ['succeeds', false, TAKEN_DOWN],
    ['fails', true, 'Could not take down the public page. Try again.'],
  ])(
    'given the page drawn again while the take-down is being sent, and it %s, then the new button says so',
    async (_outcome, failing, message) => {
      const { answerTakeDown } = stubHeldTakeDown({ failing });
      renderForAuthor(<RedrawnButton />, { pathname: REPORT_PAGE });

      await confirmTakeDown();
      // The dialog hides the rest of the page from pointers; a run finishing doesn't need one.
      fireEvent.click(screen.getByText('Draw the page again'));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(screen.getByRole('button', { name: TAKE_DOWN })).toHaveAttribute(
        'aria-disabled',
        'true'
      );
      answerTakeDown();

      expect(await screen.findByText(message)).toBeInTheDocument();
    }
  );

  test("given a page taken down, then drawn again with the focus elsewhere, then its note doesn't take the focus again", async () => {
    stubAuthorsApi({ userType: 'standard', publication: publicationItem() });
    renderForAuthor(<RedrawnButton />, { pathname: REPORT_PAGE });

    await confirmTakeDown();
    expect(await screen.findByRole('status')).toHaveFocus();
    (document.activeElement as HTMLElement).blur();
    fireEvent.click(screen.getByText('Draw the page again'));

    expect(await screen.findByRole('status')).toHaveTextContent(TAKEN_DOWN);
    expect(document.body).toHaveFocus();
  });

  test("given a failure the question showed, and the page drawn again, then the question doesn't open by itself", async () => {
    stubAuthorsApi({
      userType: 'standard',
      publication: publicationItem(),
      answers: {
        [`DELETE ${PUBLICATION_PATH}`]: () =>
          jsonResponse(v2ErrorBody('Something went wrong'), 500),
      },
    });
    renderForAuthor(<RedrawnButton />, { pathname: REPORT_PAGE });

    const question = await confirmTakeDown();
    expect(await within(question).findByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Draw the page again'));

    await waitFor(() => expect(question).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: TAKE_DOWN })).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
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

  test("given a report that isn't offered publishing, and has no public page, then its author sees nothing", async () => {
    // Given
    const { fetchStub } = stubAuthorsApi();

    // When
    const { queryClient } = renderButton({ offersPublish: false });

    // Then
    await waitFor(() => expect(requestsTo(fetchStub, PUBLICATION_PATH)).toHaveLength(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  test("given a report that isn't offered publishing, but has a public page, then its author can still edit the page", async () => {
    // Given
    stubAuthorsApi({ publication: publicationItem() });

    // When
    renderButton({ offersPublish: false });

    // Then
    expect(await screen.findByRole('button', { name: 'Edit public page' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open public page' })).toBeInTheDocument();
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
