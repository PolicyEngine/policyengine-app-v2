import { act, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { savedReportQueryKeys } from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { jsonResponse, requestsTo } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2RunningEconomyReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { meItemOfType } from '@/tests/fixtures/api/v2UserMocks';
import { outputBlock } from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import { ARCHIVE_TEXT } from '@/tests/fixtures/hooks/useArchiveReportMocks';
import { makeAuthValue } from '@/tests/fixtures/libs/auth/authMocks';
import {
  AUTHOR_LABELS,
  ECONOMY_CARD_KEYS,
  newerReport,
  ownReportItem,
  POST_ADDRESS,
  PUBLICATION_PATH,
  publicationItem,
  REPORT_ADDRESS,
  REPORT_PATH,
  REPORT_TITLE,
  SHARED_REPORT_PATH,
  USER_REPORT_PATH,
  VERSIONS_PATH,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import {
  button,
  field,
  openForm,
  openPublishPage,
  press,
  preview,
  previewedCard,
  write,
  writeWhatIsNeeded,
} from '@/tests/fixtures/pages/flagship/publishReportPage';
import { REPORT_PAGE } from '@/tests/fixtures/pages/flagship/renderForAuthor';

vi.mock('@/components/flagship/publishedReport/PublishedReportCard', async () => ({
  PublishedReportCard: (await import('@/tests/fixtures/pages/flagship/cardStandIn')).CardStandIn,
}));

const PUBLISH = `POST ${PUBLICATION_PATH}`;
const SAVE = `PATCH ${PUBLICATION_PATH}`;
const RENAME = `PATCH ${USER_REPORT_PATH}`;
const USE_NEWER_RESULTS = `POST ${VERSIONS_PATH}`;
const TAKE_DOWN = `DELETE ${PUBLICATION_PATH}`;

/** What the address field says when another page has the address. */
const ADDRESS_IN_USE = 'A report already exists at this URL slug';

/** A published report whose owner has since run it again, and chosen the new run. */
const WITH_NEWER_RESULTS = {
  ownReport: ownReportItem({ current_run_id: V2_OTHER_REPORT_RUN_ID }),
  publication: publicationItem(),
  reports: [v2EconomyReport(), newerReport()],
};

/** The setting that shows the page's picture on its research card only. */
const CARD_ONLY = 'Show the image only on the research card';
/** The section that holds the page's cover image, its attribution and that setting. */
const COVER_IMAGE = 'Cover image';
/** The field that attributes the cover image (was "Picture credit"). */
const IMAGE_ATTRIBUTION = 'Image attribution';
/** The side margin that the workspace's shell gives every page but this one's form. */
const SHARED_SIDE_MARGIN_CLASSES = [
  'tw:sm:px-[2%]',
  'tw:md:px-[4%]',
  'tw:lg:px-[6%]',
  'tw:2xl:px-[8%]',
] as const;

describe('PublishReportPage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('who can open it', () => {
    test("given a signed-out reader then they go to the report's page", async () => {
      const { navigation, fetchStub } = openPublishPage({}, makeAuthValue());

      await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(REPORT_PAGE));
      expect(requestsTo(fetchStub, PUBLICATION_PATH)).toHaveLength(0);
    });

    test('given the user\'s account can\'t be read then the page says so, with a way back, and reads it again on "Try again"', async () => {
      let meAnswers = 0;
      const { navigation } = openPublishPage({
        handlers: {
          '/v2/me': () => {
            meAnswers += 1;
            return meAnswers === 1
              ? jsonResponse(v2ErrorBody('The service is unavailable.'), 503)
              : jsonResponse(v2ItemEnvelope(meItemOfType('author')));
          },
        },
      });

      expect(
        await screen.findByText('Could not load your PolicyEngine account')
      ).toBeInTheDocument();
      expect(button('Back to the report')).toBeInTheDocument();
      expect(navigation.replace).not.toHaveBeenCalled();
      await press('Try again');

      expect(await screen.findByLabelText('Title')).toBeInTheDocument();
    });

    test("given a standard user who owns the report then they go to the report's page", async () => {
      const { navigation, fetchStub } = openPublishPage({ userType: 'standard' });

      await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(REPORT_PAGE));
      expect(requestsTo(fetchStub, PUBLICATION_PATH)).toHaveLength(0);
    });

    test("given an author who doesn't own the report then they go to the report's page", async () => {
      const { navigation } = openPublishPage({ ownReport: null });

      await waitFor(() => expect(navigation.replace).toHaveBeenCalledWith(REPORT_PAGE));
      expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
    });
  });

  describe('the address', () => {
    test('given a report with a name then the address has its words and follows the title', async () => {
      await openForm();

      expect(field('Title')).toHaveValue(REPORT_TITLE);
      expect(field('Link')).toHaveValue(REPORT_ADDRESS);
      expect(screen.getByText('policyengine.org/us/research/')).toBeInTheDocument();
      await write('Title', "Utah's credit");
      expect(field('Link')).toHaveValue('utahs-credit');
    });

    test('given an address its author wrote then it takes the form of an address, and a new title leaves it', async () => {
      const { sent } = await openForm();

      await write('Link', 'My Own Page!');
      await userEvent.tab();
      expect(field('Link')).toHaveValue('my-own-page');
      await write('Title', 'Another title');
      expect(field('Link')).toHaveValue('my-own-page');

      await writeWhatIsNeeded();
      await press('Publish');
      await waitFor(() =>
        expect(sent).toContainEqual({
          request: PUBLISH,
          body: expect.objectContaining({ slug: 'my-own-page' }),
        })
      );
    });

    test("given a research post's address, or none, then it can't be published, and the reason shows", async () => {
      await openForm();
      await writeWhatIsNeeded();

      await write('Link', POST_ADDRESS);
      expect(field('Link')).toHaveAccessibleDescription(ADDRESS_IN_USE);
      expect(field('Link')).toBeInvalid();
      expect(button('Publish')).toBeDisabled();
      expect(screen.getByText('Choose another link.')).toBeInTheDocument();

      await userEvent.clear(field('Link'));
      expect(screen.getByText('Write a link.')).toBeInTheDocument();
      expect(button('Publish')).toBeDisabled();

      await write('Link', 'a-free-address');
      expect(button('Publish')).toBeEnabled();
    });

    test('given a published page then a new title leaves its address, and only a changed address is sent', async () => {
      const { sent } = await openForm({ publication: publicationItem() });

      await write('Title', 'Another title');
      expect(field('Link')).toHaveValue(REPORT_ADDRESS);
      expect(
        screen.getByText('The earlier link keeps working when you change it.')
      ).toBeInTheDocument();

      await write('Link', 'a-new-address');
      await press('Save');
      await waitFor(() =>
        expect(sent).toEqual([
          { request: RENAME, body: { name: 'Another title' } },
          { request: SAVE, body: { slug: 'a-new-address' } },
        ])
      );
    });

    test('given an address that another page has then API v2’s refusal shows at the address, until it changes', async () => {
      await openForm({
        answers: {
          [PUBLISH]: () =>
            jsonResponse(
              v2ErrorBody(`Another published report has the slug ${REPORT_ADDRESS}`),
              409
            ),
        },
      });
      await writeWhatIsNeeded();

      await press('Publish');

      await waitFor(() => expect(field('Link')).toHaveAccessibleDescription(ADDRESS_IN_USE));
      expect(field('Link')).toHaveFocus();
      expect(field('Summary')).toHaveValue('Who gains.');
      await write('Link', 'another-address');
      expect(screen.queryByText(ADDRESS_IN_USE)).not.toBeInTheDocument();
    });

    test('given the settings hidden when API v2 refuses the address then they open, at the address', async () => {
      let refuse = () => {};
      await openForm({
        answers: {
          [PUBLISH]: () =>
            new Promise<Response>((resolve) => {
              refuse = () =>
                resolve(
                  jsonResponse(
                    v2ErrorBody(`Another published report has the slug ${REPORT_ADDRESS}`),
                    409
                  )
                );
            }),
        },
      });
      await writeWhatIsNeeded();
      await press('Publish');
      await press('Hide the settings');
      expect(screen.queryByLabelText('Link')).not.toBeInTheDocument();

      await act(async () => refuse());

      await waitFor(() => expect(field('Link')).toHaveFocus());
      expect(field('Link')).toHaveAccessibleDescription(ADDRESS_IN_USE);
    });
  });

  describe('publishing', () => {
    test("given a research post's address with a date in front then it is refused, as the website opens the post there", async () => {
      await openForm();
      await writeWhatIsNeeded();

      await write('Link', `2026-01-15-${POST_ADDRESS}`);
      expect(field('Link')).toHaveAccessibleDescription(ADDRESS_IN_USE);
      expect(button('Publish')).toBeDisabled();

      await write('Link', '2026-01-15-a-free-address');
      expect(button('Publish')).toBeEnabled();
    });

    test('given a summary and an author then "Publish" sends the whole page at the current run', async () => {
      const { sent } = await openForm();
      expect(button('Publish')).toBeDisabled();
      expect(screen.getByText('Write a summary.')).toBeInTheDocument();
      expect(screen.getByText('Choose at least one author.')).toBeInTheDocument();
      // The disabled button names what is missing.
      expect(button('Publish')).toHaveAccessibleDescription(
        'Before you can publish: Write a summary. Choose at least one author.'
      );

      await writeWhatIsNeeded();
      expect(button('Publish')).not.toHaveAccessibleDescription();
      await press('Tags');
      await userEvent.click(screen.getByRole('checkbox', { name: 'California' }));
      await press('Other settings');
      await userEvent.click(screen.getByLabelText('Let readers open older versions'));
      await press('Publish');

      expect(await screen.findByText('Published.')).toBeInTheDocument();
      expect(sent).toEqual([
        {
          request: PUBLISH,
          body: {
            run_id: V2_REPORT_RUN_ID,
            slug: REPORT_ADDRESS,
            summary: 'Who gains.',
            author_ids: ['max-ghenis'],
            tags: ['us-ca'],
            content: ECONOMY_CARD_KEYS.map((key) => outputBlock(key)),
            show_past_versions: true,
            image_credit: null,
            hide_header_image: false,
          },
        },
      ]);
      expect(screen.getByRole('heading', { name: 'Edit public page' })).toBeInTheDocument();
      expect(button('Save')).toBeDisabled();
      expect(screen.getByRole('link', { name: 'Open public page' })).toHaveAttribute(
        'href',
        `/us/research/${REPORT_ADDRESS}`
      );
    });

    test('given an image attribution and the picture shown only on the research card then "Publish" sends both', async () => {
      const { sent } = await openForm();
      await writeWhatIsNeeded();
      await press(COVER_IMAGE);
      await write(IMAGE_ATTRIBUTION, '  Photo by the Library of Congress  ');
      await userEvent.click(screen.getByLabelText(CARD_ONLY));
      await press('Publish');

      expect(await screen.findByText('Published.')).toBeInTheDocument();
      expect(sent).toEqual([
        {
          request: PUBLISH,
          body: expect.objectContaining({
            image_credit: 'Photo by the Library of Congress',
            hide_header_image: true,
          }),
        },
      ]);
      expect(field(IMAGE_ATTRIBUTION)).toHaveAttribute('maxLength', '300');
    });

    test('given two authors then they are sent in the order they were chosen, and offered by last name', async () => {
      const { sent } = await openForm();
      await write('Summary', 'Who gains.');
      await press('Authors');
      // Each author's label, in the order the list offers them: by last name.
      const offered = within(screen.getByRole('group', { name: 'Authors' }))
        .getAllByText(/, /)
        .map((label) => label.textContent);
      expect(offered).toEqual([AUTHOR_LABELS.MAX, AUTHOR_LABELS.NIKHIL]);
      await userEvent.click(screen.getByRole('checkbox', { name: AUTHOR_LABELS.NIKHIL }));
      await userEvent.click(screen.getByRole('checkbox', { name: AUTHOR_LABELS.MAX }));
      // Those chosen show as a list, one per row, in the order they were chosen.
      const chosen = within(screen.getByRole('list', { name: 'Chosen authors' })).getAllByRole(
        'listitem'
      );
      expect(chosen.map((item) => item.textContent)).toEqual([
        AUTHOR_LABELS.NIKHIL,
        AUTHOR_LABELS.MAX,
      ]);
      // The picker keeps its name.
      expect(button('Authors')).toBeInTheDocument();

      await press('Publish');

      await waitFor(() =>
        expect(sent).toEqual([
          {
            request: PUBLISH,
            body: expect.objectContaining({ author_ids: ['nikhil-woodruff', 'max-ghenis'] }),
          },
        ])
      );
    });

    test('given a new title then it is sent before the page, and the reads that show it are made again', async () => {
      const { sent, queryClient } = await openForm();
      const invalidate = vi.spyOn(queryClient, 'invalidateQueries');
      await writeWhatIsNeeded();
      await write('Title', 'A larger credit');

      await press('Publish');

      await screen.findByText('Published.');
      expect(sent.map(({ request }) => request)).toEqual([RENAME, PUBLISH]);
      expect(sent[0].body).toEqual({ name: 'A larger credit' });
      for (const queryKey of [
        savedReportQueryKeys.record,
        savedReportQueryKeys.shared,
        flagshipReportQueryKeys.all,
      ]) {
        expect(invalidate).toHaveBeenCalledWith({ queryKey });
      }
    });

    test('given a title saved before a refusal then trying again sends only the page', async () => {
      const answers: Record<string, () => Response> = {
        [PUBLISH]: () => jsonResponse(v2ErrorBody('Something went wrong'), 500),
      };
      const { sent } = await openForm({ answers });
      await writeWhatIsNeeded();
      await write('Title', 'A larger credit');
      await press('Publish');
      await screen.findByRole('alert');

      delete answers[PUBLISH];
      await press('Publish');

      await screen.findByText('Published.');
      expect(sent.map(({ request }) => request)).toEqual([RENAME, PUBLISH, PUBLISH]);
    });

    test('given a report without a name then a title is needed first', async () => {
      await openForm({ ownReport: ownReportItem({ name: null }) });
      await writeWhatIsNeeded();

      expect(screen.getByText('Write a title.')).toBeInTheDocument();
      expect(button('Publish')).toBeDisabled();
      await write('Title', 'A larger credit');
      expect(button('Publish')).toBeEnabled();
    });

    test.each([
      [403, 'Publishing needs the author or admin user type'],
      [404, 'Saved report not found'],
      [409, 'Saved report is already published'],
      [413, 'The page is too large'],
      [422, 'summary: too long'],
    ])('given a %i answer then its message shows beside the action', async (code, message) => {
      await openForm({ answers: { [PUBLISH]: () => jsonResponse(v2ErrorBody(message), code) } });
      await writeWhatIsNeeded();

      await press('Publish');

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      expect(field('Summary')).toHaveValue('Who gains.');
      expect(button('Publish')).toBeEnabled();
    });
  });

  describe('the authors and tags', () => {
    /** A picker's heading button and the chevron it draws. */
    const chevron = (name: string) => button(name).querySelector('.tabler-icon');

    test('given the settings then authors and tags are each a closed section, its heading pointing right, not a box like a field', async () => {
      await openForm();

      for (const name of ['Authors', 'Tags']) {
        const section = screen.getByRole('region', { name });
        expect(within(section).getByRole('button', { name })).toHaveAttribute(
          'aria-expanded',
          'false'
        );
        expect(chevron(name)).toHaveClass('tabler-icon-chevron-right');
        // Hovered, the heading darkens against the settings' gray-100 panel:
        // its resting background is a class too, as an inline one would
        // override the hover class.
        expect(button(name)).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-200');
        expect(button(name).style.background).toBe('');
        expect(within(section).queryByRole('checkbox')).not.toBeInTheDocument();
        // A section between rules, not inside a bordered box like a field.
        expect(within(section).getByRole('button', { name }).closest('.tw\\:border')).toBeNull();
      }
    });

    test('given its heading pressed then the section opens and counts what is chosen, and pressed again it closes, still listing them', async () => {
      await openForm();

      await press('Authors');
      expect(button('Authors')).toHaveAttribute('aria-expanded', 'true');
      expect(chevron('Authors')).toHaveClass('tabler-icon-chevron-down');
      const authors = within(screen.getByRole('region', { name: 'Authors' }));
      await userEvent.click(authors.getByRole('checkbox', { name: AUTHOR_LABELS.MAX }));
      expect(authors.getByText('1 chosen')).toBeInTheDocument();

      await press('Authors');
      expect(button('Authors')).toHaveAttribute('aria-expanded', 'false');
      expect(authors.queryByRole('checkbox')).not.toBeInTheDocument();
      expect(authors.getByRole('list', { name: 'Chosen authors' })).toHaveTextContent(
        AUTHOR_LABELS.MAX
      );
      expect(authors.getByText('1 chosen')).toBeInTheDocument();
    });

    test('given the settings then the cover image is a closed section like the authors and tags, which opens on the image attribution and the research-card setting', async () => {
      await openForm();

      const section = screen.getByRole('region', { name: COVER_IMAGE });
      expect(within(section).getByRole('button', { name: COVER_IMAGE })).toHaveAttribute(
        'aria-expanded',
        'false'
      );
      expect(chevron(COVER_IMAGE)).toHaveClass('tabler-icon-chevron-right');
      expect(button(COVER_IMAGE)).toHaveClass('tw:bg-transparent', 'tw:hover:bg-gray-200');
      expect(screen.queryByLabelText(IMAGE_ATTRIBUTION)).not.toBeInTheDocument();
      expect(screen.queryByLabelText('Picture credit')).not.toBeInTheDocument();
      expect(screen.queryByLabelText(CARD_ONLY)).not.toBeInTheDocument();
      // It follows the tags, among the sections between rules.
      expect(
        screen.getByRole('region', { name: 'Tags' }).compareDocumentPosition(section) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();

      await press(COVER_IMAGE);
      expect(button(COVER_IMAGE)).toHaveAttribute('aria-expanded', 'true');
      expect(chevron(COVER_IMAGE)).toHaveClass('tabler-icon-chevron-down');
      expect(within(section).getByLabelText(IMAGE_ATTRIBUTION)).toHaveAttribute('maxLength', '300');
      expect(within(section).getByLabelText(CARD_ONLY)).not.toBeChecked();

      await press(COVER_IMAGE);
      expect(button(COVER_IMAGE)).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByLabelText(IMAGE_ATTRIBUTION)).not.toBeInTheDocument();
    });

    test('given the settings then "Let readers open older versions" is in a closed "Other settings" section, after the cover image', async () => {
      await openForm();

      const section = screen.getByRole('region', { name: 'Other settings' });
      expect(button('Other settings')).toHaveAttribute('aria-expanded', 'false');
      expect(chevron('Other settings')).toHaveClass('tabler-icon-chevron-right');
      expect(screen.queryByLabelText('Let readers open older versions')).not.toBeInTheDocument();
      expect(
        screen.getByRole('region', { name: COVER_IMAGE }).compareDocumentPosition(section) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();

      await press('Other settings');
      expect(within(section).getByLabelText('Let readers open older versions')).not.toBeChecked();
    });

    test('given the settings then the page\'s address is named "Link"', async () => {
      await openForm();

      expect(field('Link')).toHaveValue(REPORT_ADDRESS);
      expect(screen.queryByLabelText('Address')).not.toBeInTheDocument();
    });

    test('given the cover image open then the space between its upload button and "Image attribution" is the space between the link and the summary', async () => {
      await openForm();
      await press(COVER_IMAGE);

      /** The closest element holding both, whose gap is the space between them. */
      const sharedParent = (first: HTMLElement, second: HTMLElement) => {
        let parent = first.parentElement!;
        while (!parent.contains(second)) {
          parent = parent.parentElement!;
        }
        return parent;
      };
      const gapOf = (element: HTMLElement) =>
        Array.from(element.classList).filter((name) => name.startsWith('tw:gap-'));

      const uploadButton = button('Upload an image');
      const linkGap = gapOf(sharedParent(field('Link'), field('Summary')));
      expect(linkGap).toEqual(['tw:gap-4']);
      expect(gapOf(sharedParent(uploadButton, field(IMAGE_ATTRIBUTION)))).toEqual(linkGap);
    });
  });

  describe('a report that can’t be published yet', () => {
    test.each([
      [
        'is still calculating',
        [v2RunningEconomyReport()],
        'The report is still calculating. You can publish it once it has results.',
      ],
      [
        'failed',
        [
          v2EconomyReport({
            status: 'failed',
            run: v2EconomyRun({ status: 'failed' }),
            result: null,
          }),
        ],
        "The report's calculation failed. Run it again, then publish it.",
      ],
    ])(
      'given a run that %s then "Publish" is off, with the reason',
      async (_state, reports, reason) => {
        await openForm({ reports });
        await writeWhatIsNeeded();

        expect(screen.getByText(reason)).toBeInTheDocument();
        expect(button('Publish')).toBeDisabled();
        expect(
          screen.getByText('The preview shows once the report has results')
        ).toBeInTheDocument();
      }
    );

    test.each([
      [
        'names only an API v1 report',
        { report_id: null, current_run_id: null, legacy_report_id: 615 },
        "This report was saved in an older format, which can't be published yet.",
      ],
      [
        'has no current run',
        { current_run_id: null },
        'This report has not been calculated yet. Open it to calculate it, then publish it.',
      ],
    ])(
      'given a saved report that %s then it says why, without the form',
      async (_state, row, reason) => {
        openPublishPage({ ownReport: ownReportItem(row) });

        expect(await screen.findByText(reason)).toBeInTheDocument();
        expect(button('Publish')).toBeDisabled();
        expect(button('Publish')).toHaveAccessibleDescription(reason);
        expect(screen.queryByLabelText('Title')).not.toBeInTheDocument();
      }
    );

    test('given a saved report that has no current run then the page without the form keeps the shared side margin, as the other pages have', async () => {
      // When
      openPublishPage({ ownReport: ownReportItem({ current_run_id: null }) });

      // Then
      const heading = await screen.findByRole('heading', { name: 'Publish this report' });
      expect(heading.parentElement).toHaveClass(...SHARED_SIDE_MARGIN_CLASSES);
    });
  });

  describe('editing the public page', () => {
    test('given a change then "Save" sends only the fields that changed', async () => {
      const { sent } = await openForm({ publication: publicationItem() });
      expect(button('Save')).toBeDisabled();

      await write('Summary', 'A shorter one.');
      await press('Save');

      expect(await screen.findByText('Saved.')).toBeInTheDocument();
      expect(sent).toEqual([{ request: SAVE, body: { summary: 'A shorter one.' } }]);
      expect(button('Save')).toBeDisabled();
    });

    test('given its image attribution emptied and the setting turned off then "Save" sends the attribution as null and the setting', async () => {
      const { sent } = await openForm({
        publication: publicationItem({
          image_credit: 'Photo by the Library of Congress',
          hide_header_image: true,
        }),
      });
      await press(COVER_IMAGE);
      expect(field(IMAGE_ATTRIBUTION)).toHaveValue('Photo by the Library of Congress');
      expect(screen.getByLabelText(CARD_ONLY)).toBeChecked();

      await userEvent.clear(field(IMAGE_ATTRIBUTION));
      await userEvent.click(screen.getByLabelText(CARD_ONLY));
      await press('Save');

      expect(await screen.findByText('Saved.')).toBeInTheDocument();
      expect(sent).toEqual([
        { request: SAVE, body: { image_credit: null, hide_header_image: false } },
      ]);
    });

    test('given only a new title then the public page itself is not sent', async () => {
      const { sent } = await openForm({ publication: publicationItem() });

      await write('Title', 'A larger credit');
      await press('Save');

      await screen.findByText('Saved.');
      expect(sent).toEqual([{ request: RENAME, body: { name: 'A larger credit' } }]);
    });

    test('given the answer "Cancel" then the page stays, and given "Take down the page" it goes', async () => {
      const { sent, stored } = await openForm({ publication: publicationItem() });

      await press('Take down the page');
      await press('Cancel');
      expect(sent).toEqual([]);

      await press('Take down the page');
      await press('Take down the page');

      expect(await screen.findByText('The public page is taken down.')).toBeInTheDocument();
      expect(sent).toEqual([{ request: TAKE_DOWN, body: undefined }]);
      expect(stored.publication).toBeNull();
      expect(button('Publish')).toBeEnabled();
      expect(field('Link')).toHaveValue(REPORT_ADDRESS);
    });

    test('given "Take down the page" confirmed twice before the page draws again then it is sent once, and no failure shows', async () => {
      const { sent } = await openForm({ publication: publicationItem() });
      await press('Take down the page');
      const confirm = within(await screen.findByRole('dialog')).getByRole('button', {
        name: 'Take down the page',
      });

      // A double click can reach the dialog's button again while the dialog closes.
      act(() => {
        confirm.click();
        confirm.click();
      });

      expect(await screen.findByText('The public page is taken down.')).toBeInTheDocument();
      expect(sent).toEqual([{ request: TAKE_DOWN, body: undefined }]);
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });
  });

  describe('newer results', () => {
    test('given a newer run that succeeded then the preview stays at the published run until "Use the newer results"', async () => {
      const { sent } = await openForm(WITH_NEWER_RESULTS);

      const card = await previewedCard('budgetary_impact');
      expect(card).toHaveAttribute('data-run', V2_REPORT_RUN_ID);
      expect(card).toHaveAttribute('data-version', V2_REPORT_RUN_ID);

      await userEvent.click(await screen.findByRole('button', { name: 'Use the newer results' }));

      await waitFor(async () =>
        expect(await previewedCard('budgetary_impact')).toHaveAttribute(
          'data-run',
          V2_OTHER_REPORT_RUN_ID
        )
      );
      expect(sent).toEqual([
        { request: USE_NEWER_RESULTS, body: { run_id: V2_OTHER_REPORT_RUN_ID } },
      ]);
      expect(
        screen.queryByRole('button', { name: 'Use the newer results' })
      ).not.toBeInTheDocument();
    });

    test('given text written but not saved then using the newer results keeps it', async () => {
      await openForm(WITH_NEWER_RESULTS);
      await write('Summary', 'Not saved yet.');

      await userEvent.click(await screen.findByRole('button', { name: 'Use the newer results' }));

      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Use the newer results' })
        ).not.toBeInTheDocument()
      );
      expect(field('Summary')).toHaveValue('Not saved yet.');
      expect(button('Save')).toBeEnabled();
    });

    test.each([
      ['the current run is the published one', { publication: publicationItem() }],
      [
        'the current run is one the page showed before',
        {
          ...WITH_NEWER_RESULTS,
          publication: publicationItem({
            versions: [
              publicationItem().versions[0],
              {
                ...publicationItem().versions[0],
                run_id: V2_OTHER_REPORT_RUN_ID,
                published_at: '2026-12-01T15:00:00Z',
              },
            ],
          }),
        },
      ],
      [
        'the newer run is still calculating',
        {
          ...WITH_NEWER_RESULTS,
          reports: [
            v2EconomyReport(),
            v2RunningEconomyReport({
              run: v2EconomyRun({ id: V2_OTHER_REPORT_RUN_ID, status: 'running' }),
            }),
          ],
        },
      ],
    ])('given %s then "Use the newer results" doesn’t show', async (_state, options) => {
      const { queryClient } = await openForm(options);
      await waitFor(() => expect(queryClient.isFetching()).toBe(0));

      expect(
        screen.queryByRole('button', { name: 'Use the newer results' })
      ).not.toBeInTheDocument();
    });
  });

  describe('the preview', () => {
    test("given the author's words then the preview has them, and the owner's own label and description stay out", async () => {
      await openForm({
        reports: [v2EconomyReport({ label: 'My label', description: 'My notes' })],
      });
      await write('Title', 'A larger credit');
      await writeWhatIsNeeded();

      expect(
        await preview().findByRole('heading', { level: 1, name: 'A larger credit' })
      ).toBeInTheDocument();
      expect(preview().getByText('Who gains.')).toBeInTheDocument();
      expect(preview().getAllByRole('link', { name: 'Max Ghenis' })).not.toHaveLength(0);
      await waitFor(async () =>
        expect(await previewedCard('budgetary_impact')).toHaveAttribute(
          'data-label',
          'A larger credit'
        )
      );
      expect(await previewedCard('budgetary_impact')).toHaveAttribute('data-description', '');
    });

    test('given a report its author archived then the preview says so, as the public page will', async () => {
      await openForm({ shared: { archived: true } });
      await write('Title', 'A larger credit');
      await writeWhatIsNeeded();

      expect(await preview().findByText(ARCHIVE_TEXT.PUBLIC_NOTICE)).toBeInTheDocument();
    });

    test('given a report that is not archived then the preview says nothing about archiving', async () => {
      await openForm();
      await write('Title', 'A larger credit');
      await writeWhatIsNeeded();

      expect(
        await preview().findByRole('heading', { level: 1, name: 'A larger credit' })
      ).toBeInTheDocument();
      expect(preview().queryByText(ARCHIVE_TEXT.PUBLIC_NOTICE)).not.toBeInTheDocument();
    });

    test('given the preview narrower than the window, as beside the settings, then it draws the page as a window that narrow would', async () => {
      // No media query matches, as in a desktop window; the preview's column is as wide as a phone.
      const laidOutWidth = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockReturnValue({
          width: 384,
          height: 0,
          top: 0,
          left: 0,
          right: 384,
          bottom: 0,
          x: 0,
          y: 0,
          toJSON: () => ({}),
        });
      try {
        await openForm();

        expect(await preview().findByRole('heading', { level: 1 })).toBeInTheDocument();
        expect(preview().getByTitle('Twitter')).toBeInTheDocument();
        // A desktop window's layout names its share links under "Share"; a phone's has only their icons.
        expect(preview().queryAllByText('Share')).toHaveLength(0);
      } finally {
        laidOutWidth.mockRestore();
      }
    });

    test('given a scrollbar that takes room, as on Windows, then the preview draws the page by its width with its scrollbar, as a window that wide would', async () => {
      // No media query matches, as in a desktop window 1,030 px wide. In the
      // full preview the preview is as wide, and its scrollbar leaves the page
      // inside it 1,013 px, a tablet's width. What this test isolates is where
      // the width is measured: around the scrolling preview, not inside it.
      const laidOutWidth = vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          const holdsPreview = [this, ...this.children].some((element) =>
            element.matches('section[aria-label="Preview"]')
          );
          const width = holdsPreview ? 1030 : 1013;
          return {
            width,
            height: 0,
            top: 0,
            left: 0,
            right: width,
            bottom: 0,
            x: 0,
            y: 0,
          } as DOMRect;
        });
      try {
        await openForm();
        await press('Full preview');

        expect(await preview().findByRole('heading', { level: 1 })).toBeInTheDocument();
        // Only a desktop window's layout names its share links under "Share".
        expect(preview().getByText('Share')).toBeInTheDocument();
      } finally {
        laidOutWidth.mockRestore();
      }
    });

    test('given the preview then the report the app has read keeps its own label', async () => {
      const { queryClient } = await openForm({ reports: [v2EconomyReport({ label: 'My label' })] });
      await previewedCard('budgetary_impact');

      const reads = queryClient.getQueriesData<{ label: string }>({ queryKey: ['v2-report'] });
      // Reads not sent yet, such as one waiting for the public page, hold nothing.
      expect(reads.flatMap(([, report]) => (report ? [report.label] : []))).toEqual(['My label']);
    });

    test('given older versions then the preview lists them only once readers may open them', async () => {
      const [published] = publicationItem().versions;
      await openForm({
        publication: publicationItem({
          versions: [
            published,
            { ...published, run_id: V2_OTHER_REPORT_RUN_ID, published_at: '2026-11-02T15:00:00Z' },
          ],
        }),
      });
      await previewedCard('budgetary_impact');
      expect(
        preview().queryByRole('navigation', { name: 'Versions of this page' })
      ).not.toBeInTheDocument();

      await press('Other settings');
      await userEvent.click(screen.getByLabelText('Let readers open older versions'));

      expect(
        await preview().findByRole('navigation', { name: 'Versions of this page' })
      ).toBeInTheDocument();
    });

    test('given "Full preview" then the settings and the editing controls are hidden, and kept until "Back to editing"', async () => {
      await openForm();
      await write('Summary', 'Who gains.');

      await press('Full preview');
      expect(await previewedCard('budgetary_impact')).toBeInTheDocument();
      expect(screen.queryByLabelText('Summary')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Move Policy changes up' })).toBeNull();
      expect(
        screen.queryByRole('button', { name: 'Add new markdown section at the top' })
      ).toBeNull();
      await press('Back to editing');

      expect(field('Summary')).toHaveValue('Who gains.');
      expect(button('Move Policy changes down')).toBeInTheDocument();
      expect(button('Add new markdown section at the top')).toBeInTheDocument();
    });

    test('given the settings then the button that hides them comes first, at the top of their panel', async () => {
      await openForm();

      const panel = screen.getByRole('complementary', { name: 'Page settings' });
      expect(within(panel).getAllByRole('button')[0]).toBe(button('Hide the settings'));
      await press('Hide the settings');
      const rail = screen.getByRole('complementary', { name: 'Page settings' });
      expect(within(rail).getAllByRole('button')).toEqual([button('Show the settings')]);
    });

    test("given the settings then from 768 px they stay at the left, the content area's full height, and only the preview beside them scrolls", async () => {
      await openForm();

      const panel = screen.getByRole('complementary', { name: 'Page settings' });
      expect(panel.parentElement).toHaveClass('tw:sm:flex-row', 'tw:sm:h-[calc(100%+48px)]');
      expect(panel).toHaveClass('tw:sm:w-96', 'tw:sm:h-full', 'tw:sm:border-r');
      const previewRegion = screen.getByRole('region', { name: 'Preview' });
      expect(previewRegion).toHaveClass('tw:sm:h-full', 'tw:sm:overflow-y-auto');
      // The column the page is laid out by holds the preview, its scrollbar included.
      expect(previewRegion.parentElement).toHaveClass(
        'tw:@container/article',
        'tw:min-w-0',
        'tw:flex-1',
        'tw:sm:h-full'
      );
      await press('Hide the settings');
      expect(screen.getByRole('complementary', { name: 'Page settings' })).toHaveClass(
        'tw:sm:h-full',
        'tw:sm:flex-col'
      );
    });

    test('given "Hide the settings" then they are hidden, and kept until "Show the settings"', async () => {
      await openForm();
      await write('Summary', 'Who gains.');

      await press('Hide the settings');
      expect(screen.queryByLabelText('Summary')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Publish' })).not.toBeInTheDocument();
      expect(await previewedCard('budgetary_impact')).toBeInTheDocument();
      await press('Show the settings');

      expect(field('Summary')).toHaveValue('Who gains.');
      expect(button('Publish')).toBeInTheDocument();
    });

    test('given Option+Tab on a Mac, which moves the focus to buttons in Safari, then the button it reaches is named', async () => {
      const platform = vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel');
      try {
        await openForm();
        await press('Hide the settings');
        expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

        await userEvent.keyboard('{Alt>}{Shift>}{Tab}{/Shift}{/Alt}');
        await userEvent.keyboard('{Alt>}{Tab}{/Alt}');

        expect(button('Show the settings')).toHaveFocus();
        expect(await screen.findByRole('tooltip')).toHaveTextContent('Show the settings');
      } finally {
        platform.mockRestore();
      }
    });

    test('given each button that hides or shows the settings or the full preview then the focus goes to the button that switches back', async () => {
      await openForm();

      await press('Full preview');
      expect(button('Back to editing')).toHaveFocus();
      await press('Back to editing');
      expect(button('Full preview')).toHaveFocus();
      await press('Hide the settings');
      expect(button('Show the settings')).toHaveFocus();
      // A click moved the focus there, not a key: no name shows beside the button.
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      // Nor when a modifier key, as in Cmd+Tab, and the window's return focus it again.
      await userEvent.keyboard('{Meta}');
      act(() => {
        button('Show the settings').blur();
        button('Show the settings').focus();
      });
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      // A key that moves the focus to it names it.
      await userEvent.tab({ shift: true });
      await userEvent.tab();
      expect(button('Show the settings')).toHaveFocus();
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Show the settings');
      await press('Show the settings');
      expect(button('Hide the settings')).toHaveFocus();
    });

    test('given "Back to editing" then the focus moves to "Full preview" without scrolling the page away from where the author was reading', async () => {
      await openForm();
      await press('Full preview');

      const focusCalls = vi.spyOn(HTMLElement.prototype, 'focus');
      try {
        await press('Back to editing');

        expect(button('Full preview')).toHaveFocus();
        expect(focusCalls).toHaveBeenLastCalledWith({ preventScroll: true });
      } finally {
        focusCalls.mockRestore();
      }
    });

    test('given "Back to editing" while a markdown section is being written then its editor has the focus, without scrolling the page', async () => {
      await openForm();
      await press('Add new markdown section at the top');
      await userEvent.paste('Words being written.');
      await press('Full preview');

      const focusCalls = vi.spyOn(HTMLElement.prototype, 'focus');
      try {
        await press('Back to editing');

        expect(screen.getByRole('textbox', { name: 'New markdown section' })).toHaveFocus();
        expect(screen.getByRole('textbox', { name: 'New markdown section' })).toHaveValue(
          'Words being written.'
        );
        expect(focusCalls).toHaveBeenLastCalledWith({ preventScroll: true });
      } finally {
        focusCalls.mockRestore();
      }
    });
  });

  describe('leaving and loading', () => {
    test('given nothing changed then the link back opens the report, and given changes it asks first', async () => {
      const { navigation } = await openForm();
      await press('Back to the report');
      expect(navigation.push).toHaveBeenCalledTimes(1);
      expect(navigation.push).toHaveBeenCalledWith(REPORT_PAGE);

      await write('Summary', 'Who gains.');
      await press('Back to the report');
      await press('Stay here');
      expect(navigation.push).toHaveBeenCalledTimes(1);

      await press('Back to the report');
      await press('Leave');
      expect(navigation.push).toHaveBeenCalledTimes(2);
    });

    test('given changes not saved then the browser asks before the page closes, and not once they are', async () => {
      await openForm({ publication: publicationItem() });
      const closing = () => {
        const event = new Event('beforeunload', { cancelable: true });
        window.dispatchEvent(event);
        return event;
      };
      expect(closing().defaultPrevented).toBe(false);

      await write('Summary', 'Who gains.');
      expect(closing().defaultPrevented).toBe(true);

      await press('Save');
      await screen.findByText('Saved.');
      expect(closing().defaultPrevented).toBe(false);
    });

    test.each([SHARED_REPORT_PATH, PUBLICATION_PATH, REPORT_PATH])(
      'given %s can’t be read then the page says so and reads it again when asked',
      async (path) => {
        let failing = true;
        const { fetchStub } = openPublishPage({
          handlers: undefined,
          answers: {},
        });
        const answer = fetchStub.getMockImplementation()!;
        fetchStub.mockImplementation(async (input, init) => {
          const url = input instanceof Request ? input.url : String(input);
          return failing && new URL(url, 'http://localhost').pathname.endsWith(path)
            ? jsonResponse(v2ErrorBody('Something went wrong'), 500)
            : answer(input, init);
        });

        const retry = await screen.findByRole('button', { name: 'Try again' }, { timeout: 9000 });
        failing = false;
        await userEvent.click(retry);

        expect(await screen.findByLabelText('Title')).toBeInTheDocument();
      },
      12_000
    );
  });
});
