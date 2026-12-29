import { act, fireEvent, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { blogBreakpoints } from '@/components/article/articleStyles';
import { requestsSent } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  v2FinishedBudgetWindowReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  householdReportItem,
  V2_HOUSEHOLD_REPORT_IDS,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  markdownBlock,
  outputBlock,
} from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import {
  ECONOMY_CARD_KEYS,
  ownReportItem,
  PUBLICATION_PATH,
  publicationItem,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import {
  addChart,
  addShownChart,
  blockItem,
  blockNames,
  button,
  chooseChart,
  dragData,
  dragHandle,
  dragOnto,
  dropMarks,
  gapOf,
  inBlock,
  library,
  OPEN_LIBRARY,
  openForm,
  openLibrary,
  press,
  preview,
  previewedCard,
  previewedCards,
  widthOf,
  writeSection,
  writeWhatIsNeeded,
} from '@/tests/fixtures/pages/flagship/publishReportPage';

vi.mock('@/components/flagship/publishedReport/PublishedReportCard', async () => ({
  PublishedReportCard: (await import('@/tests/fixtures/pages/flagship/cardStandIn')).CardStandIn,
}));

const PUBLISH = `POST ${PUBLICATION_PATH}`;
const SAVE = `PATCH ${PUBLICATION_PATH}`;
const BASELINE_CALCULATION_ID = '90000000-0000-4000-8000-000000000001';

const ECONOMY_BLOCK_NAMES = [
  'Policy changes',
  'Headline numbers',
  'Budgetary impact',
  'Income change by decile',
  'Winners and losers',
  'Poverty impact',
  'Inequality impact',
];

type MediaQueryListener = (event: { matches: boolean }) => void;

/**
 * Lets a test narrow the window to a phone's width: the article draws its
 * blocks in another place there, so React draws them again from scratch.
 */
function stubWindowWidths() {
  const listeners: Array<{ query: string; listener: MediaQueryListener }> = [];
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: (_type: string, listener: MediaQueryListener) =>
        listeners.push({ query, listener }),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
  );
  return function narrowToPhoneWidth() {
    act(() => {
      listeners
        .filter(({ query }) => query === `(max-width: ${blogBreakpoints.mobile}px)`)
        .forEach(({ listener }) => listener({ matches: true }));
    });
  };
}

/** What "Publish" sent as the page's blocks. */
async function publishedContent(sent: { request: string; body: unknown }[]) {
  await writeWhatIsNeeded();
  await press('Publish');
  await screen.findByText('Published.');
  const publishing = sent.find(({ request }) => request === PUBLISH);
  return (publishing?.body as { content: unknown[] }).content;
}

describe("PublishReportPage's editing blocks", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('the cards a new page starts with', () => {
    test("given an economy report then it has the report's every card, in the standard order, each at full width", async () => {
      const { sent } = await openForm();

      expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES);
      for (const name of ECONOMY_BLOCK_NAMES) {
        expect(widthOf(name)).toBe('Full width');
      }
      expect(await publishedContent(sent)).toEqual(
        ECONOMY_CARD_KEYS.map((key) => outputBlock(key))
      );
    });

    test("given a report over several years then it has the window's cards", async () => {
      await openForm({
        ownReport: ownReportItem({
          report_id: V2_BUDGET_WINDOW_REPORT_ID,
          current_run_id: V2_BUDGET_WINDOW_RUN_ID,
          budget_window_years: 3,
        }),
        reports: [v2FinishedBudgetWindowReport()],
      });

      expect(blockNames()).toEqual(['Policy changes', 'All years', 'Budget window']);
    });

    test('given a household report then it has its cards, read once', async () => {
      const { fetchStub } = await openForm({
        ownReport: ownReportItem({
          report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
          current_run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
        }),
        reports: [householdReportItem()],
      });

      expect(blockNames()).toEqual([
        'Household impact',
        'What changes',
        'Net income',
        'Household inputs',
        'Policy changes',
      ]);
      expect(await previewedCard('household_result')).toHaveAttribute(
        'data-run',
        V2_HOUSEHOLD_REPORT_IDS.RUN
      );
      expect(
        requestsSent(fetchStub).filter(
          (request) => request === `GET /v2/reports/${V2_HOUSEHOLD_REPORT_IDS.REPORT}`
        )
      ).toHaveLength(1);
    });
  });

  describe('markdown sections', () => {
    test('given sections added at the top and below a card then each is drawn where it was added once confirmed, and sent as written', async () => {
      const { sent } = await openForm();

      await press('Add new markdown section at the top');
      expect(screen.getByRole('textbox', { name: 'New markdown section' })).toHaveFocus();
      // The empty field says what to write; nothing else does.
      expect(screen.getByRole('textbox', { name: 'New markdown section' })).toHaveAttribute(
        'placeholder',
        'Input markdown'
      );
      expect(screen.queryByText(/Write in Markdown/)).not.toBeInTheDocument();
      expect(screen.queryByText('Input markdown')).not.toBeInTheDocument();
      await userEvent.paste('## Costs');
      await press('Confirm');
      await writeSection(
        'Add new markdown section below Budgetary impact',
        'New markdown section',
        'In billions.'
      );

      expect(blockNames().slice(0, 5)).toEqual([
        'Text 1',
        'Policy changes',
        'Headline numbers',
        'Budgetary impact',
        'Text 2',
      ]);
      expect(
        await inBlock('Text 1').findByRole('heading', { level: 2, name: /^Costs/ })
      ).toBeInTheDocument();
      expect(inBlock('Text 2').getByText('In billions.')).toBeInTheDocument();
      const content = await publishedContent(sent);
      expect(content[0]).toEqual(markdownBlock('## Costs'));
      expect(content[4]).toEqual(markdownBlock('In billions.'));
    }, 15_000);

    test('given HTML and a script link in a section then it is drawn as the public page draws texts: the HTML and the link as text', async () => {
      await openForm();

      await writeSection(
        'Add new markdown section at the top',
        'New markdown section',
        'Read <img src="tracker.png"> [this](javascript:alert(1)).'
      );

      const section = await inBlock('Text 1').findByText(/^Read/);
      expect(section).toHaveTextContent('Read <img src="tracker.png"> this.');
      expect(section.querySelector('img')).toBeNull();
      expect(inBlock('Text 1').queryByRole('link', { name: 'this' })).not.toBeInTheDocument();
    });

    test('given a section being written then nothing is drawn or sent until "Confirm", and the page waits for it', async () => {
      const { sent, navigation } = await openForm();
      await writeWhatIsNeeded();

      await press('Add new markdown section at the top');
      expect(button('Confirm')).toBeDisabled();
      await userEvent.paste('Words not yet confirmed.');
      expect(preview().queryByText('Words not yet confirmed.', { selector: 'p' })).toBeNull();
      expect(
        screen.getByText('Confirm or cancel the markdown section you’re writing.')
      ).toBeInTheDocument();
      expect(button('Publish')).toBeDisabled();
      await press('Back to the report');
      await press('Stay here');
      expect(navigation.push).not.toHaveBeenCalled();
      await press('Cancel');

      expect(screen.queryByRole('textbox', { name: 'New markdown section' })).toBeNull();
      expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES);
      expect(button('Publish')).toBeEnabled();
      await press('Publish');
      await screen.findByText('Published.');
      expect(sent.at(-1)?.body).toMatchObject({
        content: ECONOMY_CARD_KEYS.map((key) => outputBlock(key)),
      });
    });

    test("given the window narrowed to a phone's width, or the full preview opened, while a section is written then the editor keeps what was written", async () => {
      const narrowToPhoneWidth = stubWindowWidths();
      await openForm();

      await press('Add new markdown section at the top');
      await userEvent.paste('Words written before the window narrowed.');
      narrowToPhoneWidth();
      expect(screen.getByRole('textbox', { name: 'New markdown section' })).toHaveValue(
        'Words written before the window narrowed.'
      );
      await userEvent.type(
        screen.getByRole('textbox', { name: 'New markdown section' }),
        ' And after.'
      );
      await press('Full preview');
      await press('Back to editing');
      expect(screen.getByRole('textbox', { name: 'New markdown section' })).toHaveValue(
        'Words written before the window narrowed. And after.'
      );
      await press('Confirm');

      expect(
        inBlock('Text 1').getByText('Words written before the window narrowed. And after.')
      ).toBeInTheDocument();
    });

    test('given a section edited then "Cancel" keeps its text, and "Confirm" draws and saves the new one', async () => {
      const { sent } = await openForm({
        publication: publicationItem({
          content: [markdownBlock('Opening words.'), outputBlock('poverty_impact')],
        }),
      });

      await press('Edit Text 1');
      expect(screen.getByRole('textbox', { name: 'Text 1' })).toHaveValue('Opening words.');
      await userEvent.clear(screen.getByRole('textbox', { name: 'Text 1' }));
      await userEvent.paste('Other words.');
      await press('Cancel');
      expect(inBlock('Text 1').getByText('Opening words.')).toBeInTheDocument();

      await press('Edit Text 1');
      expect(screen.getByRole('textbox', { name: 'Text 1' })).toHaveValue('Opening words.');
      await userEvent.clear(screen.getByRole('textbox', { name: 'Text 1' }));
      await userEvent.paste('New words.');
      await press('Confirm');

      expect(await inBlock('Text 1').findByText('New words.')).toBeInTheDocument();
      await press('Save');
      await waitFor(() =>
        expect(sent).toEqual([
          {
            request: SAVE,
            body: { content: [markdownBlock('New words.'), outputBlock('poverty_impact')] },
          },
        ])
      );
    });

    test("given a card of a household's chart then saving a text keeps the household and the chart", async () => {
      const chartCard = outputBlock('household_earnings_chart', {
        household: {
          report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
          run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
          name: 'A couple in Ohio',
        },
        chart: {
          variable: 'marginal_tax_rate',
          across_earnings: { baseline: BASELINE_CALCULATION_ID, reform: null },
          at_own_earnings: null,
        },
      });
      const { sent } = await openForm({
        publication: publicationItem({ content: [markdownBlock('Opening words.'), chartCard] }),
      });

      await press('Edit Text 1');
      await userEvent.clear(screen.getByRole('textbox', { name: 'Text 1' }));
      await userEvent.paste('New words.');
      await press('Confirm');
      await press('Save');

      await waitFor(() =>
        expect(sent).toEqual([
          { request: SAVE, body: { content: [markdownBlock('New words.'), chartCard] } },
        ])
      );
    });
  });

  describe('the library of charts and tables', () => {
    test('given it opens then it lists every kind, shows the first that the page lacks, and adds none twice', async () => {
      await openForm();
      await press('Remove Poverty impact');

      const opened = await openLibrary();

      const kindsOf = (group: string) =>
        within(opened.getByRole('group', { name: group }))
          .getAllByRole('button')
          .map((kind) => kind.textContent);
      expect(kindsOf('Society-wide')).toEqual(
        ECONOMY_BLOCK_NAMES.filter((name) => name !== 'Policy changes')
      );
      expect(kindsOf('Policy')).toEqual(['Policy changes']);
      expect(opened.queryByRole('group', { name: 'Household' })).not.toBeInTheDocument();
      expect(opened.getByRole('button', { name: 'Poverty impact', pressed: true })).toHaveFocus();
      expect(opened.getByRole('figure', { name: 'poverty_impact' })).toBeInTheDocument();
      expect(opened.getByRole('button', { name: 'Add to the page' })).toBeEnabled();

      await chooseChart('Budgetary impact');
      expect(opened.getByRole('figure', { name: 'budgetary_impact' })).toBeInTheDocument();
      expect(opened.queryByRole('figure', { name: 'poverty_impact' })).not.toBeInTheDocument();
      expect(opened.getByRole('button', { name: 'On the page' })).toBeDisabled();
    });

    test.each([
      ['a gap', 'Add chart or table below Budgetary impact'],
      ["a block's controls, on a touch screen", 'Add chart below Budgetary impact'],
    ])(
      'given it is opened from %s then the chart goes there, and "Cancel" gives the focus back',
      async (_place, opener) => {
        await openForm();
        await press('Remove Policy changes');

        await openLibrary(opener);
        await press('Cancel');
        await waitFor(() => expect(button(opener)).toHaveFocus());
        expect(blockNames()).not.toContain('Policy changes');

        await addChart('Policy changes', { opener });
        expect(blockNames().slice(1, 4)).toEqual([
          'Budgetary impact',
          'Policy changes',
          'Income change by decile',
        ]);
        await waitFor(() => expect(button('Move Policy changes up')).toHaveFocus());
      }
    );

    test("given the pointer over a kind's icon then its chart shows beside it, and the kind chosen stays", async () => {
      await openForm();
      await press('Remove Poverty impact');
      const opened = await openLibrary();
      const icon = opened
        .getByRole('button', { name: 'Winners and losers' })
        .querySelector('.tabler-icon-eye')!.parentElement!;

      await userEvent.hover(icon);

      expect(
        await screen.findByRole('tooltip', { name: 'Preview: Winners and losers' })
      ).toBeInTheDocument();
      expect(document.querySelectorAll('[aria-label="winners_and_losers"]')).toHaveLength(
        // One on the page, and one beside the icon.
        2
      );
      expect(library().getByRole('figure', { name: 'poverty_impact' })).toBeInTheDocument();
      expect(
        library().getByRole('button', { name: 'Winners and losers', pressed: false })
      ).toBeInTheDocument();
    });

    test("given the window narrowed to a phone's width while it is open then it stays open, with the kind chosen", async () => {
      const narrowToPhoneWidth = stubWindowWidths();
      await openForm();
      await press('Remove Policy changes');
      await openLibrary('Add chart or table below Budgetary impact');
      await chooseChart('Winners and losers');

      narrowToPhoneWidth();

      expect(
        library().getByRole('button', { name: 'Winners and losers', pressed: true })
      ).toBeInTheDocument();
      await chooseChart('Policy changes');
      await addShownChart();
      expect(blockNames().slice(1, 3)).toEqual(['Budgetary impact', 'Policy changes']);
    });

    test('given markdown being written then nothing opens it', async () => {
      await openForm();
      await press('Add new markdown section at the top');

      expect(button(OPEN_LIBRARY)).toBeDisabled();
      expect(
        screen.queryByRole('button', { name: 'Add chart or table below Budgetary impact' })
      ).not.toBeInTheDocument();
    });
  });

  describe('cards', () => {
    test('given a card removed then it can be added back, at the end', async () => {
      const { sent } = await openForm();

      await press('Remove Policy changes');
      expect(blockNames()).not.toContain('Policy changes');
      expect(previewedCards()).not.toContain('reform_changes');
      await addChart('Policy changes');

      expect(blockNames().at(-1)).toBe('Policy changes');
      expect(
        (await publishedContent(sent)).map((block) => (block as { output: string }).output)
      ).toEqual([...ECONOMY_CARD_KEYS.slice(1), 'reform_changes']);
    });

    test('given a block moved down and another moved up then the page has the new order', async () => {
      const { sent } = await openForm();
      const policyChangesCard = await previewedCard('reform_changes');

      await press('Move Policy changes down');
      // The button pressed keeps the focus, in the block's new place.
      expect(button('Move Policy changes down')).toHaveFocus();
      await press('Move Inequality impact up');

      // A card that moves keeps its drawing: its chart isn't drawn again from scratch.
      expect(await previewedCard('reform_changes')).toBe(policyChangesCard);
      expect(button('Move Policy changes up')).toBeEnabled();
      expect(button('Move Inequality impact up')).toBeEnabled();
      expect(blockNames()).toEqual([
        'Headline numbers',
        'Policy changes',
        'Budgetary impact',
        'Income change by decile',
        'Winners and losers',
        'Inequality impact',
        'Poverty impact',
      ]);
      expect(previewedCards().slice(0, 2)).toEqual(['headline_numbers', 'reform_changes']);
      expect(
        (await publishedContent(sent)).map((block) => (block as { output: string }).output)
      ).toEqual([
        'headline_numbers',
        'reform_changes',
        'budgetary_impact',
        'income_change_by_decile',
        'winners_and_losers',
        'inequality_impact',
        'poverty_impact',
      ]);
    });

    test('given a block moved into the first place, removed, and added back, then the focus stays in the list', async () => {
      await openForm();

      await press('Move Headline numbers up');
      // "Move up" is off in the first place, so the block's other move takes the focus.
      expect(button('Move Headline numbers up')).toBeDisabled();
      expect(button('Move Headline numbers down')).toHaveFocus();

      await press('Remove Headline numbers');
      // The block that takes its place has the focus, on the first control that is on.
      expect(button('Move Policy changes down')).toHaveFocus();

      await press('Remove Inequality impact');
      // With no block after it, the block before it has the focus.
      expect(button('Move Poverty impact up')).toHaveFocus();

      await addChart('Headline numbers');
      // The card added back, at the end, has the focus.
      expect(blockNames().at(-1)).toBe('Headline numbers');
      await waitFor(() => expect(button('Move Headline numbers up')).toHaveFocus());
    });

    test('given a tap on a block or on the gap below it then the focus goes there, so that its controls show without a pointer that hovers', async () => {
      await openForm();

      await userEvent.click(inBlock('Poverty impact').getByRole('figure'));
      expect(blockItem('Poverty impact')).toContainElement(document.activeElement as HTMLElement);
      const gapBelow = button('Add new markdown section below Poverty impact').closest(
        '[data-gap]'
      ) as HTMLElement;
      await userEvent.click(gapBelow);
      expect(gapBelow).toContainElement(document.activeElement as HTMLElement);
    });

    test("given a block's controls then they offer a markdown section below it, for screens without a pointer that hovers over the gaps", async () => {
      await openForm();

      await press('Add text below Poverty impact');

      expect(
        inBlock('Poverty impact').getByRole('textbox', { name: 'New markdown section' })
      ).toHaveFocus();
      await press('Cancel');
      // Back to what opened it, which on a touch screen opens no gap.
      expect(button('Add text below Poverty impact')).toHaveFocus();
    });

    test('given "Add to the page" pressed twice before the preview draws the card then the card is added once', async () => {
      await openForm();
      await press('Remove Policy changes');
      const openedLibrary = await openLibrary();
      await chooseChart('Policy changes');

      const add = openedLibrary.getByRole('button', { name: 'Add to the page' });
      act(() => {
        add.click();
        add.click();
      });

      await waitFor(() =>
        expect(blockNames().filter((name) => name === 'Policy changes')).toHaveLength(1)
      );
      // The card added has the focus, on its first control that is on.
      await waitFor(() => expect(button('Move Policy changes up')).toHaveFocus());
    });

    test('given "Move down" pressed twice before the preview draws the first move then the block moves twice and keeps the focus', async () => {
      await openForm();

      const moveDown = button('Move Policy changes down');
      act(() => {
        moveDown.click();
        moveDown.click();
      });

      expect(blockNames().slice(0, 3)).toEqual([
        'Headline numbers',
        'Budgetary impact',
        'Policy changes',
      ]);
      expect(button('Move Policy changes down')).toHaveFocus();
    });

    test("given a caption's dialog cancelled then the caption stays as it was", async () => {
      await openForm();

      await press('Add caption to Budgetary impact');
      await userEvent.paste('Not kept.');
      await press('Cancel');

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await previewedCard('budgetary_impact')).not.toHaveTextContent('Not kept.');
      expect(button('Add caption to Budgetary impact')).toHaveFocus();
    });

    test('given the pointer over a grip handle then it reads "Drag to move this section", and the browser adds no hover text of its own', async () => {
      await openForm();

      await userEvent.hover(dragHandle('Policy changes'));
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Drag to move this section');
      expect(dragHandle('Policy changes')).not.toHaveAttribute('title');
    });

    test('given a block dragged by its handle onto a gap then it moves there, and is sent in that order', async () => {
      const { sent } = await openForm();

      dragOnto(
        dragHandle('Policy changes'),
        gapOf('Add new markdown section below Budgetary impact')
      );
      expect(blockNames().slice(0, 3)).toEqual([
        'Headline numbers',
        'Budgetary impact',
        'Policy changes',
      ]);
      dragOnto(dragHandle('Poverty impact'), gapOf('Add new markdown section at the top'));

      expect(blockNames()).toEqual([
        'Poverty impact',
        'Headline numbers',
        'Budgetary impact',
        'Policy changes',
        'Income change by decile',
        'Winners and losers',
        'Inequality impact',
      ]);
      expect(
        (await publishedContent(sent)).map((block) => (block as { output: string }).output)
      ).toEqual([
        'poverty_impact',
        'headline_numbers',
        'budgetary_impact',
        'reform_changes',
        'income_change_by_decile',
        'winners_and_losers',
        'inequality_impact',
      ]);
    });

    test("given a block dropped on another's upper or lower half then it goes above or below it", async () => {
      await openForm();
      const frameOf = (name: string) =>
        blockItem(name).querySelector<HTMLElement>('[data-block-frame]')!;

      // In the test's window every block is drawn 0 px high at the top.
      dragOnto(dragHandle('Inequality impact'), frameOf('Headline numbers'), { clientY: -1 });
      dragOnto(dragHandle('Policy changes'), frameOf('Budgetary impact'), { clientY: 1 });

      expect(blockNames().slice(0, 4)).toEqual([
        'Inequality impact',
        'Headline numbers',
        'Budgetary impact',
        'Policy changes',
      ]);
    });

    test('given a block dragged over its own gaps, over what takes no drop, or out of the page, then no mark shows where it would land', async () => {
      await openForm();
      const dataTransfer = dragData();
      const below = gapOf('Add new markdown section below Budgetary impact');
      const takesNoDrop = button(OPEN_LIBRARY);

      fireEvent.dragStart(dragHandle('Poverty impact'), { dataTransfer });
      fireEvent.dragEnter(below, { dataTransfer });
      fireEvent.dragOver(below, { dataTransfer });
      expect(dropMarks()).toHaveLength(1);
      // Safari names no element left for, at each element's edge: the mark stays.
      fireEvent.dragEnter(takesNoDrop, { dataTransfer });
      fireEvent.dragLeave(below, { dataTransfer, relatedTarget: null });
      expect(dropMarks()).toHaveLength(1);
      fireEvent.dragOver(takesNoDrop, { dataTransfer });
      expect(dropMarks()).toHaveLength(0);
      fireEvent.dragOver(gapOf('Add new markdown section below Poverty impact'), {
        dataTransfer,
      });
      expect(dropMarks()).toHaveLength(0);
      fireEvent.dragOver(below, { dataTransfer });
      expect(dropMarks()).toHaveLength(1);
      fireEvent.dragLeave(takesNoDrop, { dataTransfer, relatedTarget: null });
      expect(dropMarks()).toHaveLength(0);
      fireEvent.dragEnd(dragHandle('Poverty impact'), { dataTransfer });
    });

    test('given a drag from elsewhere that entered the page and was dropped in a field, then a block dragged out of the page shows no mark', async () => {
      await openForm();
      const dataTransfer = dragData();
      const below = gapOf('Add new markdown section below Budgetary impact');

      // Text dragged in, which a field took: the page heard no leaving and no end.
      fireEvent.dragEnter(below, { dataTransfer });
      fireEvent.dragStart(dragHandle('Poverty impact'), { dataTransfer });
      fireEvent.dragEnter(below, { dataTransfer });
      fireEvent.dragOver(below, { dataTransfer });
      expect(dropMarks()).toHaveLength(1);
      fireEvent.dragLeave(below, { dataTransfer, relatedTarget: null });

      expect(dropMarks()).toHaveLength(0);
      fireEvent.dragEnd(dragHandle('Poverty impact'), { dataTransfer });
    });

    test('given a caption added in its dialog then it is drawn and sent, and once cleared none is', async () => {
      const { sent } = await openForm({ publication: publicationItem() });

      await userEvent.hover(button('Add caption to Budgetary impact'));
      expect(await screen.findByRole('tooltip')).toHaveTextContent('Add caption');
      await press('Add caption to Budgetary impact');
      const dialog = screen.getByRole('dialog', { name: 'Add caption' });
      expect(dialog).toHaveAccessibleDescription('Budgetary impact');
      expect(within(dialog).getByRole('textbox', { name: 'Caption' })).toHaveFocus();
      await userEvent.paste('In billions of dollars.');
      // Behind the dialog, which hides the page from assistive technology.
      expect(
        screen.getByRole('figure', { name: 'budgetary_impact', hidden: true })
      ).not.toHaveTextContent('In billions');
      await press('Confirm');

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(await previewedCard('budgetary_impact')).toHaveTextContent('In billions of dollars.');
      expect(button('Edit caption of Budgetary impact')).toHaveFocus();
      // The focus came back after a click: no name shows beside the button.
      expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
      await press('Save');
      await screen.findByText('Saved.');
      await press('Edit caption of Budgetary impact');
      const caption = within(screen.getByRole('dialog', { name: 'Edit caption' })).getByRole(
        'textbox',
        { name: 'Caption' }
      );
      expect(caption).toHaveValue('In billions of dollars.');
      await userEvent.clear(caption);
      await press('Confirm');
      expect(button('Add caption to Budgetary impact')).toBeInTheDocument();
      await press('Save');

      await waitFor(() => expect(sent.filter(({ request }) => request === SAVE)).toHaveLength(2));
      const [withCaption, withoutCaption] = sent.map(
        ({ body }) => (body as { content: { caption: string | null }[] }).content[2]
      );
      expect(withCaption).toEqual(
        outputBlock('budgetary_impact', { caption: 'In billions of dollars.' })
      );
      expect(withoutCaption).toEqual(outputBlock('budgetary_impact'));
    });

    test('given a half-width card then the field for its text beside it opens there, and the page needs that text, which is sent with it', async () => {
      const { sent } = await openForm();
      await writeWhatIsNeeded();

      await userEvent.click(inBlock('Poverty impact').getByRole('tab', { name: 'Half width' }));
      expect(screen.getByRole('textbox', { name: 'Text beside the chart' })).toHaveFocus();
      expect(screen.getByRole('textbox', { name: 'Text beside the chart' })).toHaveAttribute(
        'placeholder',
        'Input markdown'
      );
      expect(
        screen.getByText('Write the text beside “Poverty impact”, or make it full width.')
      ).toBeInTheDocument();
      expect(button('Publish')).toBeDisabled();
      await userEvent.paste('Poverty falls most among children.');
      await press('Confirm');

      expect(
        inBlock('Poverty impact').getByText('On a phone, the text goes below the chart.')
      ).toBeInTheDocument();
      expect(button('Publish')).toBeEnabled();
      expect(await previewedCard('poverty_impact')).toHaveAttribute('data-full-width', 'false');
      expect(
        inBlock('Poverty impact').getByText('Poverty falls most among children.')
      ).toBeInTheDocument();
      await press('Publish');
      await screen.findByText('Published.');
      expect((sent[0].body as { content: unknown[] }).content[5]).toEqual(
        outputBlock('poverty_impact', {
          width: 'half',
          side_text: 'Poverty falls most among children.',
        })
      );
    });

    test('given a half-width card moved, then made full width, then its text moves with it and is left below it', async () => {
      const halfWidth = outputBlock('poverty_impact', {
        width: 'half',
        side_text: 'Poverty falls most among children.',
      });
      const { sent } = await openForm({
        publication: publicationItem({
          content: [outputBlock('budgetary_impact'), halfWidth],
        }),
      });

      await press('Move Poverty impact up');
      expect(blockNames()).toEqual(['Poverty impact', 'Budgetary impact']);
      expect(
        inBlock('Poverty impact').getByText('Poverty falls most among children.')
      ).toBeInTheDocument();
      await press('Edit the text beside Poverty impact');
      expect(screen.getByRole('textbox', { name: 'Text beside the chart' })).toHaveValue(
        'Poverty falls most among children.'
      );
      await press('Cancel');
      await userEvent.click(inBlock('Poverty impact').getByRole('tab', { name: 'Full width' }));

      expect(blockNames()).toEqual(['Poverty impact', 'Text 1', 'Budgetary impact']);
      expect(inBlock('Text 1').getByText('Poverty falls most among children.')).toBeInTheDocument();
      expect(
        inBlock('Poverty impact').queryByText('Poverty falls most among children.')
      ).not.toBeInTheDocument();
      await press('Save');
      await waitFor(() =>
        expect(sent).toEqual([
          {
            request: SAVE,
            body: {
              content: [
                outputBlock('poverty_impact'),
                markdownBlock('Poverty falls most among children.'),
                outputBlock('budgetary_impact'),
              ],
            },
          },
        ])
      );
    });

    test('given the text beside a half-width card cancelled, confirmed or cleared then the focus goes to the control for that text', async () => {
      await openForm();

      await userEvent.click(inBlock('Poverty impact').getByRole('tab', { name: 'Half width' }));
      await press('Cancel');
      expect(button('Add text beside Poverty impact')).toHaveFocus();
      await press('Add text beside Poverty impact');
      await userEvent.paste('Poverty falls most among children.');
      await press('Confirm');
      expect(button('Edit the text beside Poverty impact')).toHaveFocus();
      await press('Edit the text beside Poverty impact');
      await press('Cancel');
      expect(button('Edit the text beside Poverty impact')).toHaveFocus();
      await press('Edit the text beside Poverty impact');
      await userEvent.clear(screen.getByRole('textbox', { name: 'Text beside the chart' }));
      await press('Confirm');

      expect(button('Add text beside Poverty impact')).toHaveFocus();
    });

    test('given a half-width card with no text made full width then no text is left', async () => {
      await openForm();

      await userEvent.click(inBlock('Poverty impact').getByRole('tab', { name: 'Half width' }));
      await press('Cancel');
      expect(button('Add text beside Poverty impact')).toBeInTheDocument();
      await userEvent.click(inBlock('Poverty impact').getByRole('tab', { name: 'Full width' }));

      expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES);
    });
  });

  test("given a baseline reform then the preview's cards are compared with it by its name", async () => {
    await openForm({ shared: { baseline_reform: { name: 'Senate version' } } });

    expect(await previewedCard('budgetary_impact')).toHaveAttribute(
      'data-baseline',
      'Senate version'
    );
  });

  test('given the published page then the page opens with its blocks, as stored', async () => {
    await openForm({
      publication: publicationItem({
        content: [
          markdownBlock('Opening words.'),
          outputBlock('poverty_impact', { caption: 'Share.' }),
        ],
      }),
    });

    expect(blockNames()).toEqual(['Text 1', 'Poverty impact']);
    expect(inBlock('Text 1').getByText('Opening words.')).toBeInTheDocument();
    expect(await previewedCard('poverty_impact')).toHaveTextContent('Share.');
    expect(button('Edit caption of Poverty impact')).toBeInTheDocument();
  });
});
