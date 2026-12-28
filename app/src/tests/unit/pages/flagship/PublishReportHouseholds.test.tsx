import { configure, getConfig, screen, userEvent, waitFor, within } from '@test-utils';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { savedReportQueryKeys } from '@/hooks/useFlagshipStores';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  stubPublicApiFetch,
  stubRequestSignals,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_POLICYENGINE_VERSION,
  v2FinishedBudgetWindowReport,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_CALCULATION_POLICYENGINE_VERSION } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  runCalculationItem,
  runCalculationPairResponse,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { outputBlock } from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import { seedV2ModelCatalog } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  cardHousehold,
  chartBlock,
  chartOf,
  householdBlock,
  householdReportToPublish,
  LATER_UNNAMED_HOUSEHOLD,
  NAMED_HOUSEHOLD,
  notOnReportResponse,
  olderVersionResponse,
  publishedWithHouseholds,
  reportWithHouseholds,
  UNNAMED_HOUSEHOLD,
  type TestHousehold,
} from '@/tests/fixtures/pages/flagship/publishReportHouseholdMocks';
import {
  ownReportItem,
  PUBLICATION_PATH,
  USER_REPORT_PATH,
  VERSIONS_PATH,
  type SentRequest,
  type stubAuthorsApi,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';
import {
  blockNames,
  button,
  openForm,
  openFormAgainAfterHouseholdTab,
  press,
  previewedCard,
  writeWhatIsNeeded,
} from '@/tests/fixtures/pages/flagship/publishReportPage';

vi.mock('@/components/flagship/publishedReport/PublishedReportCard', async () => ({
  PublishedReportCard: (await import('@/tests/fixtures/pages/flagship/cardStandIn')).CardStandIn,
}));

const PUBLISH = `POST ${PUBLICATION_PATH}`;
const SAVE = `PATCH ${PUBLICATION_PATH}`;
const USE_NEWER_RESULTS = `POST ${VERSIONS_PATH}`;
const LINK_SWITCH = 'Show households to anyone with the link';

const ECONOMY_BLOCK_NAMES = [
  'Policy changes',
  'Headline numbers',
  'Budgetary impact',
  'Income change by decile',
  'Winners and losers',
  'Poverty impact',
  'Inequality impact',
];

/** The part of "Left out of the page" about the report's households. */
const householdsPart = () => within(screen.getByRole('group', { name: 'Households' }));

/** The names of the households' cards that it offers to add. */
const offeredHouseholdCards = () =>
  householdsPart()
    .queryAllByRole('button', { name: /^Add .+: / })
    .map((addButton) => addButton.textContent);

/** The row that adds a chart across earnings, once the model's variables are read. */
async function chartRow() {
  await householdsPart().findByRole('button', { name: 'Add chart' });
  return within(householdsPart().getByRole('group', { name: 'Chart across earnings' }));
}

/** What the page sent for `request`: the body of the last one. */
const bodyOf = (sent: SentRequest[], request: string) =>
  sent.filter((asked) => asked.request === request).at(-1)?.body as Record<string, unknown>;

/** The household at the run that a later re-run of the report gave it, as a card names it. */
const atNewerRun = (household: TestHousehold) => ({ run_id: household.newerRunId });

/** Takes the public page down, and answers the question about it. */
async function takeDown() {
  await press('Take down the page');
  await press('Take down the page');
  await screen.findByText('The public page is taken down.');
}

/**
 * The report and its households run again in another tab. Pressing the link's
 * switch has the page read the report's record again, as coming back to it does.
 */
async function runAgainElsewhere(
  stored: ReturnType<typeof stubAuthorsApi>['stored'],
  runHouseholdsAgain: () => void
) {
  stored.ownReport = { ...stored.ownReport!, current_run_id: V2_OTHER_REPORT_RUN_ID };
  runHouseholdsAgain();
  await userEvent.click(await screen.findByRole('switch', { name: LINK_SWITCH }));
}

/** An answer that comes when the test says so, for any number of requests. */
function heldCalculation() {
  const release = Promise.withResolvers<void>();
  return {
    /** Null: the fixture's own answer. */
    answerCalculation: () => release.promise.then(() => null),
    release: release.resolve,
  };
}

/** The chart row on a household report's page, which has no "Households" part. */
const addOwnChart = async () =>
  userEvent.click(await screen.findByRole('button', { name: 'Add chart' }));

const useTheNewerResults = async () =>
  userEvent.click(await screen.findByRole('button', { name: 'Use the newer results' }));

describe("PublishReportPage's households", { timeout: 60_000 }, () => {
  // Most of what these tests wait for comes after several requests in turn.
  const { asyncUtilTimeout } = getConfig();
  beforeAll(() => configure({ asyncUtilTimeout: 10_000 }));
  afterAll(() => configure({ asyncUtilTimeout }));

  beforeEach(async () => {
    stubRequestSignals();
    stubPublicApiFetch();
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test("given a report with households that isn't published then its page has none, and offers each one's cards by name", async () => {
    const { page } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD, UNNAMED_HOUSEHOLD] });

    await openForm(page);

    expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES);
    expect(screen.queryByRole('group', { name: 'Households' })).toBeInTheDocument();
    expect(offeredHouseholdCards()).toEqual([
      'Add Household impact: Rivera family',
      'Add Net income: Rivera family',
      'Add Household inputs: Rivera family',
      'Add Household impact: Household 2',
      'Add Net income: Household 2',
      'Add Household inputs: Household 2',
    ]);
  });

  test('given a report over several years then each household is named with its year', async () => {
    const { page } = reportWithHouseholds({
      households: [NAMED_HOUSEHOLD, { ...UNNAMED_HOUSEHOLD, year: 2027 }],
    });

    await openForm({
      ...page,
      ownReport: ownReportItem({
        report_id: V2_BUDGET_WINDOW_REPORT_ID,
        current_run_id: V2_BUDGET_WINDOW_RUN_ID,
        budget_window_years: 3,
      }),
      reports: [v2FinishedBudgetWindowReport()],
    });

    expect(offeredHouseholdCards()).toEqual([
      'Add Household impact: Rivera family (2026)',
      'Add Net income: Rivera family (2026)',
      'Add Household inputs: Rivera family (2026)',
      'Add Household impact: Household 1 (2027)',
      'Add Net income: Household 1 (2027)',
      'Add Household inputs: Household 1 (2027)',
    ]);
  });

  describe("the link's switch", () => {
    test("given the link's switch pressed then only that setting is sent, and the page has nothing new to save", async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
      });
      const { sent } = await openForm(page);

      await userEvent.click(await screen.findByRole('switch', { name: LINK_SWITCH }));

      await waitFor(() => expect(screen.getByRole('switch', { name: LINK_SWITCH })).toBeEnabled());
      expect(screen.getByRole('switch', { name: LINK_SWITCH })).toBeChecked();
      expect(sent).toEqual([
        { request: `PATCH ${USER_REPORT_PATH}`, body: { show_households: true } },
      ]);
      expect(button('Save')).toBeDisabled();
    });

    test("given the link's switch pressed then the report's own page shows the new position", async () => {
      const { page } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD] });
      const { queryClient } = await openForm(page);

      await userEvent.click(await screen.findByRole('switch', { name: LINK_SWITCH }));

      // The report's page reads its owner's record from this cache.
      await waitFor(() =>
        expect(
          queryClient
            .getQueriesData({ queryKey: savedReportQueryKeys.record })
            .map(([, record]) => record)
        ).toEqual([expect.objectContaining({ showHouseholds: true })])
      );
    });
  });

  describe("a household's cards", () => {
    test('given a household on the page at an earlier run then a card added for it shows that run', async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
      });
      const { sent } = await openForm(page);

      await press('Add Net income: Rivera family');
      await press('Save');

      await screen.findByText('Saved.');
      expect(bodyOf(sent, SAVE)).toEqual({
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD),
          householdBlock('household_net_income', NAMED_HOUSEHOLD),
        ],
      });
    });

    test("given two households then each one's cards are added, removed and moved by name", async () => {
      const { page } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD, UNNAMED_HOUSEHOLD] });
      await openForm(page);

      await press('Add Household impact: Rivera family');
      await press('Add Household impact: Household 2');
      await waitFor(() =>
        expect(blockNames().slice(-2)).toEqual([
          'Household impact: Rivera family',
          'Household impact: Household 2',
        ])
      );
      expect(offeredHouseholdCards()).toEqual([
        'Add Net income: Rivera family',
        'Add Household inputs: Rivera family',
        'Add Net income: Household 2',
        'Add Household inputs: Household 2',
      ]);

      await press('Move Household impact: Household 2 up');
      await waitFor(() =>
        expect(blockNames().slice(-2)).toEqual([
          'Household impact: Household 2',
          'Household impact: Rivera family',
        ])
      );

      await press('Remove Household impact: Rivera family');
      await waitFor(() =>
        expect(blockNames()).toEqual([...ECONOMY_BLOCK_NAMES, 'Household impact: Household 2'])
      );
      expect(offeredHouseholdCards()).toContain('Add Household impact: Rivera family');
    });

    test('given a household whose run failed then it has no cards to add, and the page says so', async () => {
      const { page } = reportWithHouseholds({
        households: [NAMED_HOUSEHOLD, UNNAMED_HOUSEHOLD],
        statuses: { [UNNAMED_HOUSEHOLD.runId]: 'failed' },
      });

      await openForm(page);

      expect(offeredHouseholdCards()).toEqual([
        'Add Household impact: Rivera family',
        'Add Net income: Rivera family',
        'Add Household inputs: Rivera family',
      ]);
      expect(
        householdsPart().getByText(
          'Household 2 has no results yet. Open the report to calculate it.'
        )
      ).toBeInTheDocument();
    });

    test('given a household taken off the report then its cards stay until removed', async () => {
      const { page } = publishedWithHouseholds({
        households: [],
        removed: [NAMED_HOUSEHOLD],
        content: [
          outputBlock('budgetary_impact'),
          householdBlock('household_result', NAMED_HOUSEHOLD),
        ],
        newerRun: true,
      });
      const { sent } = await openForm(page);
      expect(blockNames()).toEqual(['Budgetary impact', 'Household impact: Rivera family']);

      await useTheNewerResults();
      await screen.findByText('The public page shows the newer results.');
      expect(sent).toEqual([
        { request: USE_NEWER_RESULTS, body: { run_id: V2_OTHER_REPORT_RUN_ID } },
      ]);
      expect(blockNames()).toEqual(['Budgetary impact', 'Household impact: Rivera family']);

      await press('Remove Household impact: Rivera family');
      await waitFor(() => expect(blockNames()).toEqual(['Budgetary impact']));
      expect(screen.queryByRole('button', { name: /Rivera family/ })).not.toBeInTheDocument();
    });

    test('given a household renamed then its cards have the new name, as a change to save', async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD, UNNAMED_HOUSEHOLD],
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD, { name: 'The earlier name' }),
          // Its place in the list when it was published: only a name of its own changes a card.
          householdBlock('household_result', UNNAMED_HOUSEHOLD, { name: 'Household 3' }),
        ],
      });

      const { sent } = await openForm(page);

      expect(blockNames()).toEqual([
        'Household impact: Rivera family',
        'Household impact: Household 3',
      ]);
      await press('Save');
      await screen.findByText('Saved.');
      expect(bodyOf(sent, SAVE)).toEqual({
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD),
          householdBlock('household_result', UNNAMED_HOUSEHOLD, { name: 'Household 3' }),
        ],
      });
      expect(button('Save')).toBeDisabled();
    });
  });

  describe('a household renamed since the page was read', () => {
    const publishedHousehold = () => {
      const household: TestHousehold = { ...NAMED_HOUSEHOLD };
      return {
        ...publishedWithHouseholds({
          households: [household],
          content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
        }),
        rename: () => {
          household.ownName = 'Garcia family';
        },
      };
    };

    test('given a household renamed between two visits then the page opens with its new name', async () => {
      const { page, rename } = publishedHousehold();

      await openFormAgainAfterHouseholdTab(page, rename);

      expect(blockNames()).toEqual(['Household impact: Garcia family']);
      expect(button('Save')).toBeEnabled();
      await press('Add Net income: Garcia family');
      await waitFor(() =>
        expect(blockNames()).toEqual([
          'Household impact: Garcia family',
          'Net income: Garcia family',
        ])
      );
    });

    test('given a household renamed while the page is open then all its cards get the new name', async () => {
      const { page, rename, runHouseholdsAgain } = publishedHousehold();
      const { stored } = await openForm(page);
      await press('Add Net income: Rivera family');

      rename();
      await runAgainElsewhere(stored, runHouseholdsAgain);

      await waitFor(() =>
        expect(blockNames()).toEqual([
          'Household impact: Garcia family',
          'Net income: Garcia family',
        ])
      );
      expect(offeredHouseholdCards()).toEqual(['Add Household inputs: Garcia family']);
    });
  });

  describe('a household taken off the report while the page is open', () => {
    const REMOVED_MESSAGE =
      'A household was taken off the report while this page was open. Remove its cards, then try again.';
    const REMOVE_STEP = 'Remove the cards of Rivera family, which is no longer on the report.';

    test('given a public page then a refused "Save" says whose cards to remove', async () => {
      const { page, takeHouseholdsOff } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        content: [outputBlock('budgetary_impact')],
      });
      await openForm({ ...page, answers: { [SAVE]: () => notOnReportResponse(NAMED_HOUSEHOLD) } });
      await press('Add Household impact: Rivera family');
      takeHouseholdsOff();

      await press('Save');

      expect(await screen.findByText(REMOVED_MESSAGE)).toBeInTheDocument();
      expect(screen.getByText(REMOVE_STEP)).toBeInTheDocument();
      expect(button('Save')).toBeDisabled();
    });

    test("given a page that isn't public then nothing is sent, and the page says whose cards to remove", async () => {
      const { page, takeHouseholdsOff } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD] });
      const { sent } = await openForm(page);
      await press('Add Household impact: Rivera family');
      await writeWhatIsNeeded();
      takeHouseholdsOff();

      await press('Publish');

      expect(await screen.findByText(REMOVED_MESSAGE)).toBeInTheDocument();
      expect(screen.getByText(REMOVE_STEP)).toBeInTheDocument();
      expect(sent).toEqual([]);
    });
  });

  test('given an earlier household taken off the report then no two households have the same name', async () => {
    const { page } = publishedWithHouseholds({
      // "Household 2" was the second on the list when the page was published.
      households: [UNNAMED_HOUSEHOLD, LATER_UNNAMED_HOUSEHOLD],
      content: [householdBlock('household_result', UNNAMED_HOUSEHOLD)],
    });

    await openForm(page);

    expect(offeredHouseholdCards()).toEqual([
      'Add Net income: Household 2',
      'Add Household inputs: Household 2',
      'Add Household impact: Household 3',
      'Add Net income: Household 3',
      'Add Household inputs: Household 3',
    ]);
  });

  describe('a chart across earnings', () => {
    test('given a chart added then it is calculated once, and the page is sent with its calculations', async () => {
      const { page, calculated } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD] });
      const { sent } = await openForm(page);

      await userEvent.click((await chartRow()).getByRole('button', { name: 'Add chart' }));
      await waitFor(() =>
        expect(blockNames()).toEqual([...ECONOMY_BLOCK_NAMES, 'Marginal tax rates: Rivera family'])
      );
      await writeWhatIsNeeded();
      await press('Publish');
      await screen.findByText('Published.');

      const content = bodyOf(sent, PUBLISH).content as unknown[];
      expect(content.at(-1)).toEqual(chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate'));
      expect(calculated).toEqual([
        {
          runId: NAMED_HOUSEHOLD.runId,
          variables: ['household_net_income', 'marginal_tax_rate', 'employment_income'],
          acrossEarnings: true,
        },
        {
          runId: NAMED_HOUSEHOLD.runId,
          variables: ['marginal_tax_rate', 'employment_income'],
          acrossEarnings: false,
        },
      ]);
    });

    test('given a chart whose calculation fails then the reason shows and nothing is added', async () => {
      const { page } = reportWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        answerCalculation: () =>
          runCalculationPairResponse(
            runCalculationItem('baseline'),
            runCalculationItem('reform', 'failed')
          ),
      });
      await openForm(page);
      const row = await chartRow();

      await userEvent.click(row.getByRole('button', { name: 'Add chart' }));

      expect(await row.findByRole('alert')).toHaveTextContent('The reform calculation failed.');
      expect(row.getByRole('button', { name: 'Try again' })).toBeEnabled();
      expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES);
    });

    test('given a chart of a run on another version then the page asks for the report to be recalculated', async () => {
      const { page } = reportWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        answerCalculation: olderVersionResponse,
      });
      await openForm(page);
      const row = await chartRow();

      await userEvent.click(row.getByRole('button', { name: 'Add chart' }));

      expect(await row.findByRole('alert')).toHaveTextContent(
        'Recalculate the report to add this chart.'
      );
      expect(row.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
      expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES);
    });
  });

  describe('a chart being calculated', () => {
    test('given a chart that fails during a full preview then its reason shows once back to editing', async () => {
      const answer = Promise.withResolvers<Response>();
      const { page } = reportWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        answerCalculation: () => answer.promise.then((response) => response.clone()),
      });
      await openForm(page);
      const row = await chartRow();
      await userEvent.click(row.getByRole('button', { name: 'Variable: Marginal tax rates' }));
      await userEvent.click(await screen.findByRole('button', { name: /^Net income/ }));
      await userEvent.click(row.getByRole('button', { name: 'Add chart' }));
      await press('Full preview');

      answer.resolve(
        runCalculationPairResponse(
          runCalculationItem('baseline'),
          runCalculationItem('reform', 'failed')
        )
      );
      await press('Back to editing');

      const rowAgain = await chartRow();
      expect(await rowAgain.findByRole('alert')).toHaveTextContent(
        'The reform calculation failed.'
      );
      expect(rowAgain.getByRole('button', { name: 'Variable: Net income' })).toBeInTheDocument();
      expect(rowAgain.getByRole('button', { name: 'Try again' })).toBeEnabled();
    });

    test("given a chart being calculated then the page can't be published until it is added", async () => {
      const { answerCalculation, release } = heldCalculation();
      const { page } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD], answerCalculation });
      await openForm(page);
      await writeWhatIsNeeded();
      await userEvent.click((await chartRow()).getByRole('button', { name: 'Add chart' }));

      expect(button('Publish')).toBeDisabled();
      expect(button('Publish')).toHaveAccessibleDescription(
        expect.stringContaining('Wait for the chart to be calculated.')
      );

      release();
      await waitFor(() => expect(blockNames()).toContain('Marginal tax rates: Rivera family'));
      expect(button('Publish')).toBeEnabled();
    });

    test('given the report run again while a chart is calculated then the page has one run of the household', async () => {
      const { answerCalculation, release } = heldCalculation();
      const { page, runHouseholdsAgain } = reportWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        answerCalculation,
      });
      const { sent, stored } = await openForm(page);
      await writeWhatIsNeeded();
      await userEvent.click((await chartRow()).getByRole('button', { name: 'Add chart' }));
      await runAgainElsewhere(stored, runHouseholdsAgain);
      await waitFor(async () =>
        expect(await previewedCard('budgetary_impact')).toHaveAttribute(
          'data-run',
          V2_OTHER_REPORT_RUN_ID
        )
      );
      await userEvent.click(
        await screen.findByRole('button', { name: 'Add Household impact: Rivera family' })
      );
      release();
      await waitFor(() => expect(blockNames()).toContain('Marginal tax rates: Rivera family'));

      await press('Publish');

      await screen.findByText('Published.');
      expect((bodyOf(sent, PUBLISH).content as unknown[]).slice(-2)).toEqual([
        householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD)),
        chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate', NAMED_HOUSEHOLD.newerRunId),
      ]);
    });

    test('given a chart being calculated then leaving asks first', async () => {
      const { page } = reportWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        answerCalculation: () => new Promise<Response>(() => {}),
      });
      await openForm(page);
      const row = await chartRow();
      await userEvent.click(row.getByRole('button', { name: 'Add chart' }));

      await press('Back to the report');

      expect(await screen.findByText('Leave without saving?')).toBeInTheDocument();
    });
  });

  describe('a household report', () => {
    const OWN_BLOCK_NAMES = [
      'Household impact',
      'Net income',
      'Household inputs',
      'Policy changes',
    ];
    const ownChart = (runId: string) =>
      outputBlock('household_earnings_chart', { chart: chartOf(runId, 'marginal_tax_rate') });

    test('given a household report then a chart is added for its own household, with no other choice about households', async () => {
      const { page } = householdReportToPublish(NAMED_HOUSEHOLD);
      const { sent } = await openForm(page);
      expect(screen.queryByRole('group', { name: 'Households' })).not.toBeInTheDocument();
      expect(screen.queryByRole('switch', { name: LINK_SWITCH })).not.toBeInTheDocument();

      await userEvent.click(await screen.findByRole('button', { name: 'Add chart' }));
      await waitFor(() => expect(blockNames()).toEqual([...OWN_BLOCK_NAMES, 'Marginal tax rates']));
      await writeWhatIsNeeded();
      await press('Publish');
      await screen.findByText('Published.');

      const content = bodyOf(sent, PUBLISH).content as unknown[];
      expect(content.at(-1)).toEqual(ownChart(NAMED_HOUSEHOLD.runId));
    });

    test("given a published chart then it is calculated again on the report's newer run", async () => {
      const { page } = householdReportToPublish(NAMED_HOUSEHOLD, {
        content: [outputBlock('household_result'), ownChart(NAMED_HOUSEHOLD.runId)],
        currentRuns: 'newer',
      });
      const { sent } = await openForm(page);

      await useTheNewerResults();

      await screen.findByText('The public page shows the newer results.');
      expect(sent).toEqual([
        {
          request: USE_NEWER_RESULTS,
          body: {
            run_id: NAMED_HOUSEHOLD.newerRunId,
            content: [outputBlock('household_result'), ownChart(NAMED_HOUSEHOLD.newerRunId)],
          },
        },
      ]);
    });

    test('given the page taken down after a re-run then it is published again with the chart of the newer run', async () => {
      const { page } = householdReportToPublish(NAMED_HOUSEHOLD, {
        content: [outputBlock('household_result'), ownChart(NAMED_HOUSEHOLD.runId)],
        currentRuns: 'newer',
      });
      const { sent } = await openForm(page);
      await takeDown();

      await press('Publish');

      await screen.findByText('Published.');
      expect(bodyOf(sent, PUBLISH)).toMatchObject({
        run_id: NAMED_HOUSEHOLD.newerRunId,
        content: [outputBlock('household_result'), ownChart(NAMED_HOUSEHOLD.newerRunId)],
      });
      expect(button('Save')).toBeDisabled();
    });

    test('given the page taken down while a chart is calculated then it is published again with the chart of the newer run', async () => {
      const { answerCalculation, release } = heldCalculation();
      const { page } = householdReportToPublish(NAMED_HOUSEHOLD, {
        content: [outputBlock('household_result')],
        currentRuns: 'newer',
        answerCalculation,
      });
      const { sent } = await openForm(page);
      await addOwnChart();
      await takeDown();
      release();
      await waitFor(() => expect(blockNames()).toContain('Marginal tax rates'));

      await press('Publish');

      await screen.findByText('Published.');
      expect(bodyOf(sent, PUBLISH)).toMatchObject({
        run_id: NAMED_HOUSEHOLD.newerRunId,
        content: [outputBlock('household_result'), ownChart(NAMED_HOUSEHOLD.newerRunId)],
      });
    });

    test('given a page taken down with a chart of an older version then "Use the newer results" lets another be added', async () => {
      const { page } = householdReportToPublish(NAMED_HOUSEHOLD, {
        content: [ownChart(NAMED_HOUSEHOLD.runId)],
        currentRuns: 'newer',
        answerCalculation: ({ runId }) =>
          runId === NAMED_HOUSEHOLD.runId ? olderVersionResponse() : null,
      });
      await openForm(page);
      await takeDown();
      await addOwnChart();
      expect(
        await screen.findByText('Use the newer results to add this chart.')
      ).toBeInTheDocument();

      await useTheNewerResults();
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Use the newer results' })
        ).not.toBeInTheDocument()
      );
      await addOwnChart();

      await waitFor(() =>
        expect(blockNames()).toEqual(['Marginal tax rates', 'Net income across earnings'])
      );
    });

    test("given a published chart that can't be calculated on the newer run then nothing is sent, and the reason shows", async () => {
      const { page } = householdReportToPublish(NAMED_HOUSEHOLD, {
        content: [ownChart(NAMED_HOUSEHOLD.runId)],
        currentRuns: 'newer',
        answerCalculation: olderVersionResponse,
      });
      const { sent } = await openForm(page);

      await useTheNewerResults();

      expect(
        await screen.findByText('Recalculate the report to use its newer results.')
      ).toBeInTheDocument();
      expect(sent).toEqual([]);
    });
  });

  describe('newer results', () => {
    test("given newer results then each household's card and chart move with the report's run", async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD, UNNAMED_HOUSEHOLD],
        currentRuns: 'newer',
        newerRun: true,
        content: [
          outputBlock('budgetary_impact'),
          householdBlock('household_result', NAMED_HOUSEHOLD),
          chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate'),
          householdBlock('household_net_income', UNNAMED_HOUSEHOLD),
          chartBlock(UNNAMED_HOUSEHOLD, 'snap'),
        ],
      });
      const { sent } = await openForm(page);

      await useTheNewerResults();

      await screen.findByText('The public page shows the newer results.');
      expect(sent).toEqual([
        {
          request: USE_NEWER_RESULTS,
          body: {
            run_id: V2_OTHER_REPORT_RUN_ID,
            content: [
              outputBlock('budgetary_impact'),
              householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD)),
              outputBlock('household_earnings_chart', {
                household: cardHousehold(NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD)),
                chart: chartOf(NAMED_HOUSEHOLD.newerRunId, 'marginal_tax_rate'),
              }),
              householdBlock(
                'household_net_income',
                UNNAMED_HOUSEHOLD,
                atNewerRun(UNNAMED_HOUSEHOLD)
              ),
              chartBlock(UNNAMED_HOUSEHOLD, 'snap', UNNAMED_HOUSEHOLD.newerRunId),
            ],
          },
        },
      ]);
    });

    test('given the page taken down after a re-run then it is published again with every household at its newer run', async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        newerRun: true,
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD),
          chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate'),
        ],
      });
      const { sent } = await openForm(page);
      await takeDown();
      await press('Add Net income: Rivera family');

      await press('Publish');

      await screen.findByText('Published.');
      expect(bodyOf(sent, PUBLISH)).toMatchObject({
        run_id: V2_OTHER_REPORT_RUN_ID,
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD)),
          chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate', NAMED_HOUSEHOLD.newerRunId),
          householdBlock('household_net_income', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD)),
        ],
      });
      expect(button('Save')).toBeDisabled();
    });

    test("given a page published again with a chart that can't be calculated on the newer run then the household keeps one run", async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        newerRun: true,
        answerCalculation: olderVersionResponse,
        content: [chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate')],
      });
      const { sent } = await openForm(page);
      await takeDown();
      await press('Add Net income: Rivera family');

      await press('Publish');

      await screen.findByText(
        'Rivera family keeps its earlier results. Recalculate the report to use its newer results.'
      );
      expect(bodyOf(sent, PUBLISH).content).toEqual([
        chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate'),
        householdBlock('household_net_income', NAMED_HOUSEHOLD),
      ]);
    });

    test("given the report run again while the page is open then its households' newer runs are used", async () => {
      const { page, runHouseholdsAgain } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
      });
      const { sent, stored } = await openForm(page);
      await runAgainElsewhere(stored, runHouseholdsAgain);

      await useTheNewerResults();

      await screen.findByText('The public page shows the newer results.');
      expect(bodyOf(sent, USE_NEWER_RESULTS)).toEqual({
        run_id: V2_OTHER_REPORT_RUN_ID,
        content: [householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD))],
      });
    });

    test('given a household added and not saved then it moves to its newer run with the page', async () => {
      const { page, runHouseholdsAgain } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        content: [outputBlock('budgetary_impact')],
      });
      const { sent, stored } = await openForm(page);
      await press('Add Household impact: Rivera family');
      await runAgainElsewhere(stored, runHouseholdsAgain);
      await useTheNewerResults();
      await waitFor(() =>
        expect(bodyOf(sent, USE_NEWER_RESULTS)).toMatchObject({ run_id: V2_OTHER_REPORT_RUN_ID })
      );

      await waitFor(() => expect(button('Save')).toBeEnabled());
      await press('Save');

      await screen.findByText('Saved.');
      expect(bodyOf(sent, SAVE)).toEqual({
        content: [
          outputBlock('budgetary_impact'),
          householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD)),
        ],
      });
    });

    test("given the report run again before it is published then its households' newer runs are published", async () => {
      const { page, runHouseholdsAgain } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD] });
      const { sent, stored } = await openForm(page);
      await press('Add Household impact: Rivera family');
      await writeWhatIsNeeded();
      await runAgainElsewhere(stored, runHouseholdsAgain);
      await waitFor(async () =>
        expect(await previewedCard('budgetary_impact')).toHaveAttribute(
          'data-run',
          V2_OTHER_REPORT_RUN_ID
        )
      );

      await press('Publish');

      await screen.findByText('Published.');
      const published = bodyOf(sent, PUBLISH);
      expect(published.run_id).toBe(V2_OTHER_REPORT_RUN_ID);
      expect((published.content as unknown[]).at(-1)).toEqual(
        householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD))
      );
    });

    test('given the report run again since the page read it then publishing first shows its new results', async () => {
      const { page, runHouseholdsAgain } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD] });
      const { sent, stored } = await openForm(page);
      await press('Add Household impact: Rivera family');
      await writeWhatIsNeeded();
      stored.ownReport = { ...stored.ownReport!, current_run_id: V2_OTHER_REPORT_RUN_ID };
      runHouseholdsAgain();

      await press('Publish');

      await screen.findByText(
        'The report was run again while this page was open. Check its new results, then try again.'
      );
      expect(sent).toEqual([]);
      await waitFor(async () =>
        expect(await previewedCard('budgetary_impact')).toHaveAttribute(
          'data-run',
          V2_OTHER_REPORT_RUN_ID
        )
      );

      await press('Publish');

      await screen.findByText('Published.');
      const published = bodyOf(sent, PUBLISH);
      expect(published.run_id).toBe(V2_OTHER_REPORT_RUN_ID);
      expect((published.content as unknown[]).at(-1)).toEqual(
        householdBlock('household_result', NAMED_HOUSEHOLD, atNewerRun(NAMED_HOUSEHOLD))
      );
    });

    test('given a page taken down with a household at an older version then "Use the newer results" moves it in the form', async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        newerRun: true,
        answerCalculation: ({ runId }) =>
          runId === NAMED_HOUSEHOLD.runId ? olderVersionResponse() : null,
        content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
      });
      const { sent } = await openForm(page);
      await takeDown();
      const sentBefore = sent.length;
      await userEvent.click((await chartRow()).getByRole('button', { name: 'Add chart' }));
      expect(
        await screen.findByText('Use the newer results to add this chart.')
      ).toBeInTheDocument();
      expect(screen.getByText('The report has newer results than this page.')).toBeInTheDocument();

      await useTheNewerResults();
      await waitFor(() =>
        expect(
          screen.queryByRole('button', { name: 'Use the newer results' })
        ).not.toBeInTheDocument()
      );
      await userEvent.click((await chartRow()).getByRole('button', { name: 'Add chart' }));

      await waitFor(() =>
        expect(blockNames()).toEqual([
          'Household impact: Rivera family',
          'Marginal tax rates: Rivera family',
        ])
      );
      expect(sent).toHaveLength(sentBefore);
    });

    test("given a household only in the form whose chart can't be moved at first then the author can try again", async () => {
      let failing = false;
      const { page, runHouseholdsAgain } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        content: [outputBlock('budgetary_impact')],
        answerCalculation: () =>
          failing
            ? runCalculationPairResponse(
                runCalculationItem('baseline'),
                runCalculationItem('reform', 'failed')
              )
            : null,
      });
      const { sent, stored } = await openForm(page);
      await userEvent.click((await chartRow()).getByRole('button', { name: 'Add chart' }));
      await waitFor(() => expect(blockNames()).toContain('Marginal tax rates: Rivera family'));
      await runAgainElsewhere(stored, runHouseholdsAgain);
      failing = true;
      await useTheNewerResults();
      await screen.findByText(
        'Rivera family keeps its earlier results. The reform calculation failed.'
      );
      const sentBefore = sent.length;
      expect(screen.getByText('The report has newer results than this page.')).toBeInTheDocument();

      failing = false;
      await useTheNewerResults();

      expect(await screen.findByText('This page has the newer results.')).toBeInTheDocument();
      expect(sent).toHaveLength(sentBefore);
      expect(
        screen.queryByRole('button', { name: 'Use the newer results' })
      ).not.toBeInTheDocument();
      await press('Save');
      await screen.findByText('Saved.');
      expect(bodyOf(sent, SAVE)).toEqual({
        content: [
          outputBlock('budgetary_impact'),
          chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate', NAMED_HOUSEHOLD.newerRunId),
        ],
      });
    });

    test("given a page that isn't public moved to newer results then no message says that a public page changed", async () => {
      const { page, runHouseholdsAgain } = reportWithHouseholds({ households: [NAMED_HOUSEHOLD] });
      const { stored } = await openForm(page);
      await press('Add Household impact: Rivera family');
      await runAgainElsewhere(stored, runHouseholdsAgain);

      await useTheNewerResults();

      expect(await screen.findByText('This page has the newer results.')).toBeInTheDocument();
      await press('Remove Household impact: Rivera family');
      await waitFor(() => expect(blockNames()).toEqual(ECONOMY_BLOCK_NAMES));
      expect(
        screen.queryByText('The public page shows the newer results.')
      ).not.toBeInTheDocument();
    });

    test('given a household taken off the report then a page taken down says whose cards to remove', async () => {
      const { page } = publishedWithHouseholds({
        households: [UNNAMED_HOUSEHOLD],
        removed: [NAMED_HOUSEHOLD],
        content: [
          outputBlock('budgetary_impact'),
          householdBlock('household_result', NAMED_HOUSEHOLD),
        ],
      });
      await openForm(page);
      const step = 'Remove the cards of Rivera family, which is no longer on the report.';
      expect(screen.queryByText(step)).not.toBeInTheDocument();

      await takeDown();

      expect(screen.getByText(step)).toBeInTheDocument();
      expect(button('Publish')).toBeDisabled();
      await press('Remove Household impact: Rivera family');
      await waitFor(() => expect(button('Publish')).toBeEnabled());
      expect(screen.queryByText(step)).not.toBeInTheDocument();
    });

    test.each([
      ['the version of the newer results', V2_CALCULATION_POLICYENGINE_VERSION, false],
      ['another version', V2_POLICYENGINE_VERSION, true],
    ])(
      'given a household at its current run, calculated on %s, then the page says that it has no newer results only when that matters',
      async (_version, reportVersion, named) => {
        const { page } = publishedWithHouseholds({
          households: [NAMED_HOUSEHOLD],
          newerRun: true,
          newerRunVersion: reportVersion,
          content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
        });
        const { sent } = await openForm(page);

        await useTheNewerResults();

        await screen.findByText('The public page shows the newer results.');
        expect(sent).toEqual([
          { request: USE_NEWER_RESULTS, body: { run_id: V2_OTHER_REPORT_RUN_ID } },
        ]);
        const notice = 'Rivera family keeps its earlier results. It has no newer ones.';
        expect(screen.queryAllByText(notice)).toHaveLength(named ? 1 : 0);
      }
    );

    test('given only a household ran again then its newer run is saved without a new version', async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
      });
      const { sent } = await openForm(page);

      await useTheNewerResults();

      await screen.findByText('The public page shows the newer results.');
      expect(sent).toEqual([
        {
          request: SAVE,
          body: {
            content: [
              householdBlock('household_result', NAMED_HOUSEHOLD, {
                run_id: NAMED_HOUSEHOLD.newerRunId,
              }),
            ],
          },
        },
      ]);
      expect(
        screen.queryByRole('button', { name: 'Use the newer results' })
      ).not.toBeInTheDocument();
    });

    test("given a chart that can't be calculated on a household's newer run then the household keeps its results, and the page says why", async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        newerRun: true,
        answerCalculation: olderVersionResponse,
        content: [
          householdBlock('household_result', NAMED_HOUSEHOLD),
          chartBlock(NAMED_HOUSEHOLD, 'marginal_tax_rate'),
        ],
      });
      const { sent } = await openForm(page);
      // Said while there is something else to save, too.
      await press('Remove Household impact: Rivera family');

      await useTheNewerResults();

      expect(
        await screen.findByText(
          'Rivera family keeps its earlier results. Recalculate the report to use its newer results.'
        )
      ).toBeInTheDocument();
      expect(sent).toEqual([
        { request: USE_NEWER_RESULTS, body: { run_id: V2_OTHER_REPORT_RUN_ID } },
      ]);
      expect(button('Save')).toBeEnabled();
    });

    test('given newer results used then the page has nothing left to save', async () => {
      const { page } = publishedWithHouseholds({
        households: [NAMED_HOUSEHOLD],
        currentRuns: 'newer',
        newerRun: true,
        content: [householdBlock('household_result', NAMED_HOUSEHOLD)],
      });
      const { sent } = await openForm(page);

      await useTheNewerResults();

      await screen.findByText('The public page shows the newer results.');
      expect(sent).toHaveLength(1);
      expect(blockNames()).toEqual(['Household impact: Rivera family']);
      expect(button('Save')).toBeDisabled();
    });
  });
});
