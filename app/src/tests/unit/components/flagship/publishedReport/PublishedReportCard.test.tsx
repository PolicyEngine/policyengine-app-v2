import { cloneElement, type ReactElement } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  PublishedReportCard,
  type PublishedReportCardProperties,
} from '@/components/flagship/publishedReport/PublishedReportCard';
import { PublishedReportContent } from '@/components/flagship/publishedReport/PublishedReportContent';
import { clearMetadata } from '@/reducers/metadataReducer';
import { store } from '@/store';
import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import {
  catalogVariablesEnvelope,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import {
  jsonResponse,
  requestsSent,
  requestsTo,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REFORM_SIMULATION_ID,
  v2EconomyReport,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import { V2_REFORM_POLICY_ID as HOUSEHOLD_REFORM_POLICY_ID } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  outputBlock,
  PUBLISHED_REPORT_AUTHORS,
  publishedReportItem,
} from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import {
  REPORT_4332_OUTPUT,
  withUKBreakdowns,
} from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';
import { expectPostTable } from '@/tests/fixtures/contexts/reportLookMocks';
import { seedV2ModelCatalog, testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import {
  STORED_V2_HOUSEHOLD_ID,
  storedV2Household,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  cardHousehold,
  chartCalculationRoutes,
  chartOf,
  householdReportReads,
  NAMED_HOUSEHOLD,
  STORED_AXIS_MAXIMUM,
  type CardChart,
  type CardHousehold,
} from '@/tests/fixtures/pages/flagship/publishReportHouseholdMocks';
import {
  catalogWithCtc,
  reportPath,
  V2_REFORM_POLICY,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

vi.mock('@/libs/flagship/v3ApiRoutes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/libs/flagship/v3ApiRoutes')>()),
  V3_API_ROUTES: 'v2',
}));

// jsdom has no layout, so the container hands each chart a fixed size.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    ResponsiveContainer: ({ children }: { children: ReactElement<Record<string, unknown>> }) =>
      cloneElement(children, { width: 700, height: 260 }),
  };
});

type Report = PublishedReportCardProperties['report'];
type ReportResult = ReturnType<typeof v2EconomyReport>['result'];

const US_ECONOMY_REPORT = v2EconomyReport({
  result: REPORT_4332_OUTPUT as unknown as ReportResult,
});

/** Every path a card may read, each answered. */
const READS: Record<string, RouteHandler> = {
  ...V2_REPORT_PAGE_ROUTES,
  '/v2/model-catalog/parameters': catalogWithCtc,
  '/v2/model-catalog/dynamic-parameters': () =>
    jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
  [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope()),
  [`/v2/dynamics/${V2_DYNAMIC_ID}`]: () =>
    jsonResponse(v2ItemEnvelope(v2DynamicItem(V2_DYNAMIC_ID))),
  [`/v2/policies/${HOUSEHOLD_REFORM_POLICY_ID}`]: () =>
    jsonResponse(v2ItemEnvelope({ ...V2_REFORM_POLICY, id: HOUSEHOLD_REFORM_POLICY_ID })),
  [`/v2/households/${STORED_V2_HOUSEHOLD_ID}`]: () =>
    jsonResponse(v2ItemEnvelope(storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data))),
  [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: (url: URL) =>
    jsonResponse(
      v2ItemEnvelope(
        url.searchParams.has('year')
          ? v2EconomyReport({
              id: V2_BUDGET_WINDOW_REPORT_ID,
              year: Number(url.searchParams.get('year')),
            })
          : v2FinishedBudgetWindowReport()
      )
    ),
};

let fetchStub: ReturnType<typeof stubPublicApiFetch>;

/** One card on its page, which gives the card what it reads from around it. */
function renderCard(
  cardKey: string,
  report: Report,
  {
    caption = null,
    baselineName = null,
    household = null,
    chart = null,
  }: {
    caption?: string | null;
    baselineName?: string | null;
    household?: CardHousehold | null;
    chart?: CardChart | null;
  } = {}
) {
  const { saved_report: savedReport } = publishedReportItem();
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <PublishedReportContent
        shown={publishedReportItem({
          country_id: report.country_id as 'us' | 'uk',
          report,
          content: [outputBlock(cardKey, { caption, household, chart })],
          saved_report: {
            ...savedReport,
            baseline_reform: baselineName !== null ? { name: baselineName } : null,
          },
        })}
        authors={PUBLISHED_REPORT_AUTHORS}
        Card={PublishedReportCard}
      />
    </QueryClientProvider>,
    report.country_id as 'us' | 'uk'
  );
}

/** A linked household's card waits for its report, then its inputs, then a chart's calculations. */
const READ_IN_TURN = { timeout: 4000 };

describe('PublishedReportCard', () => {
  beforeEach(async () => {
    fetchStub = stubPublicApiFetch(READS);
    await seedV2ModelCatalog();
  });

  afterEach(() => {
    // Nothing a reader opens may start a calculation.
    expect(requestsSent(fetchStub).filter((request) => !request.startsWith('GET '))).toEqual([]);
    store.dispatch(clearMetadata());
    vi.unstubAllGlobals();
  });

  test.each([
    ['budgetary_impact', 'Budgetary impact'],
    ['income_change_by_decile', 'Income change by decile'],
    ['winners_and_losers', 'Winners and losers'],
    ['poverty_impact', 'Poverty impact'],
    ['inequality_impact', 'Inequality impact'],
    ['headline_numbers', 'Headline numbers'],
  ])('given the economy card %s then it is the figure "%s"', async (cardKey, title) => {
    renderCard(cardKey, US_ECONOMY_REPORT);

    const figure = await screen.findByRole('figure', { name: title });
    expect(within(figure).getAllByText(title)).toHaveLength(1);
    expect(figure.querySelectorAll('img')).toHaveLength(1);
  });

  test.each([
    ['income_change_by_wealth_decile', 'Income change by wealth decile'],
    ['winners_and_losers_by_wealth_decile', 'Winners and losers by wealth decile'],
  ])('given the UK card %s then it is the figure "%s"', async (cardKey, title) => {
    renderCard(
      cardKey,
      v2EconomyReport({
        country_id: 'uk',
        result: withUKBreakdowns(REPORT_4332_OUTPUT) as unknown as ReportResult,
      })
    );

    expect(await screen.findByRole('figure', { name: title })).toBeInTheDocument();
  });

  test('given a caption then its link and emphasis are drawn under the card', async () => {
    renderCard('budgetary_impact', US_ECONOMY_REPORT, {
      caption: 'From *PolicyEngine*, [2026](https://www.policyengine.org/us/research).',
    });

    const figure = await screen.findByRole('figure', { name: 'Budgetary impact' });
    const caption = figure.querySelector('figcaption')!;
    expect(caption).toHaveTextContent('From PolicyEngine, 2026.');
    expect(caption.querySelector('em')).toHaveTextContent('PolicyEngine');
    expect(within(caption).getByRole('link', { name: '2026' })).toHaveAttribute(
      'href',
      'https://www.policyengine.org/us/research'
    );
  });

  test('given the policy changes then the table has the reform’s values, read from its policy', async () => {
    renderCard('reform_changes', US_ECONOMY_REPORT, { caption: 'Per child.' });

    const figure = await screen.findByRole('figure', { name: 'Policy changes' });
    const table = await within(figure).findByRole('table', { name: 'Policy changes' });
    await waitFor(() => expect(table).toHaveTextContent('$2,500'));
    expectPostTable(table);
    expect(figure.querySelector('figcaption')).toHaveTextContent('Per child.');
    expect(requestsSent(fetchStub)).toContain(`GET /v2/policies/${V2_REFORM_POLICY_ID}`);
  });

  test('given a report compared with a named reform then the changes have a column for it', async () => {
    const baselinePolicyId = 'f0000000-0000-4000-8000-000000000001';
    fetchStub = stubPublicApiFetch({
      ...READS,
      [`/v2/policies/${baselinePolicyId}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: baselinePolicyId,
            parameter_values: [{ ...V2_REFORM_POLICY.parameter_values[0], value: 2250 }],
          })
        ),
    });

    renderCard(
      'reform_changes',
      v2EconomyReport({ baseline_simulation: v2Simulation({ policy_id: baselinePolicyId }) }),
      { baselineName: 'A smaller credit' }
    );

    const table = await screen.findByRole('table', { name: 'Policy changes' });
    expect(
      within(table).getByRole('columnheader', { name: /A smaller credit/ })
    ).toBeInTheDocument();
    await waitFor(() => expect(table).toHaveTextContent('$2,250'));
  });

  test("given a household report compared with an unnamed baseline policy, with a dynamic on both sides, then its Model assumptions card names the baseline's column as Policy changes does", async () => {
    const baselinePolicyId = 'f0000000-0000-4000-8000-000000000001';
    fetchStub = stubPublicApiFetch({
      ...READS,
      [`/v2/policies/${baselinePolicyId}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: baselinePolicyId,
            parameter_values: [{ ...V2_REFORM_POLICY.parameter_values[0], value: 2250 }],
          })
        ),
    });
    const report = householdReportItem();
    renderCard('dynamics', {
      ...report,
      baseline_simulation: {
        ...report.baseline_simulation!,
        policy_id: baselinePolicyId,
        dynamic_id: V2_DYNAMIC_ID,
      },
      reform_simulation: { ...report.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
    });

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() =>
      expect(
        within(within(figure).getByRole('table'))
          .getAllByRole('columnheader')
          .map((heading) => heading.textContent)
      ).toContain('Custom baseline policy / After')
    );
  });

  test("given a society-wide report compared with an unnamed baseline policy, with a dynamic, then its Model assumptions card names the baseline's column as Policy changes does", async () => {
    const baselinePolicyId = 'f0000000-0000-4000-8000-000000000001';
    fetchStub = stubPublicApiFetch({
      ...READS,
      [`/v2/policies/${baselinePolicyId}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: baselinePolicyId,
            parameter_values: [{ ...V2_REFORM_POLICY.parameter_values[0], value: 2250 }],
          })
        ),
    });
    renderCard(
      'dynamics',
      v2EconomyReport({
        baseline_simulation: v2Simulation({
          policy_id: baselinePolicyId,
          dynamic_id: V2_DYNAMIC_ID,
        }),
      })
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() =>
      expect(
        within(within(figure).getByRole('table'))
          .getAllByRole('columnheader')
          .map((heading) => heading.textContent)
      ).toContain('Custom baseline policy')
    );
  });

  test("given a household report compared with a saved reform stored with an empty name, with a dynamic on both sides, then its Model assumptions card heads the baseline's column Baseline, as Policy changes does", async () => {
    const baselinePolicyId = 'f0000000-0000-4000-8000-000000000001';
    fetchStub = stubPublicApiFetch({
      ...READS,
      [`/v2/policies/${baselinePolicyId}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: baselinePolicyId,
            parameter_values: [{ ...V2_REFORM_POLICY.parameter_values[0], value: 2250 }],
          })
        ),
    });
    const report = householdReportItem();
    renderCard(
      'dynamics',
      {
        ...report,
        baseline_simulation: {
          ...report.baseline_simulation!,
          policy_id: baselinePolicyId,
          dynamic_id: V2_DYNAMIC_ID,
        },
        reform_simulation: { ...report.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
      },
      { baselineName: '' }
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
    expect(
      within(within(figure).getByRole('table'))
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Default value', 'Baseline / After', 'Start', 'End']);
  });

  test("given a household report named after a saved reform whose baseline has a dynamic and no policy, then its Model assumptions card heads the baseline's column Baseline, as Policy changes does", async () => {
    const report = householdReportItem();
    renderCard(
      'dynamics',
      {
        ...report,
        baseline_simulation: { ...report.baseline_simulation!, dynamic_id: V2_DYNAMIC_ID },
        reform_simulation: { ...report.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
      },
      { baselineName: 'A smaller credit' }
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
    expect(
      within(within(figure).getByRole('table'))
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Default value', 'Baseline / After', 'Start', 'End']);
  });

  test("given a society-wide report named after a saved reform whose baseline has a dynamic and no policy, then its Model assumptions card heads the baseline's column Baseline", async () => {
    renderCard(
      'dynamics',
      v2EconomyReport({ baseline_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }) }),
      { baselineName: 'A smaller credit' }
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
    const headings = within(within(figure).getByRole('table'))
      .getAllByRole('columnheader')
      .map((heading) => heading.textContent);
    expect(headings).toContain('Baseline');
    expect(headings).not.toContain('A smaller credit');
  });

  test('given a report that ran with a dynamic then its card shows the dynamic’s values', async () => {
    renderCard(
      'dynamics',
      v2EconomyReport({
        reform_simulation: v2Simulation({
          id: V2_REFORM_SIMULATION_ID,
          policy_id: V2_REFORM_POLICY_ID,
          dynamic_id: V2_DYNAMIC_ID,
        }),
      })
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
  });

  test('given a report over several years then its years are in one table, and so is its budget', async () => {
    renderCard('budget_by_year', v2FinishedBudgetWindowReport());
    const budget = await screen.findByRole('figure', { name: 'Budget window' });
    expect(await within(budget).findByRole('row', { name: /Total/ })).toHaveTextContent('−$6.0bn');

    renderCard('all_years', v2FinishedBudgetWindowReport());
    const allYears = await screen.findByRole('figure', { name: 'All years' });
    const poverty = await within(allYears).findByRole('row', { name: /^Poverty/ });
    await waitFor(() => expect(poverty).not.toHaveTextContent('Calculating…'));
  });

  test.each([
    ['household_result', 'Household impact'],
    ['household_changes', 'What changes'],
    ['household_net_income', 'Net income'],
    ['household_inputs', 'Household inputs'],
    ['reform_changes', 'Policy changes'],
  ])('given the household card %s then it is the figure "%s"', async (cardKey, title) => {
    renderCard(cardKey, householdReportItem());

    const figure = await screen.findByRole('figure', { name: title });
    await waitFor(() => expect(within(figure).queryByRole('status')).not.toBeInTheDocument());
    expect(within(figure).queryByRole('alert')).not.toBeInTheDocument();
    expect(within(figure).getAllByRole('heading', { name: title })).toHaveLength(1);
    expect(within(figure).queryByRole('tab')).not.toBeInTheDocument();
  });

  test("given the household's inputs then the app's own heading isn't under the card's title", async () => {
    renderCard('household_inputs', householdReportItem());

    const figure = await screen.findByRole('figure', { name: 'Household inputs' });
    expect(
      await within(figure).findByRole('table', { name: 'Household inputs' })
    ).toBeInTheDocument();
    expect(within(figure).getAllByRole('heading')).toHaveLength(1);
  });

  test("given the household's inputs then the household's own come first, then each person's, each group with its year", async () => {
    renderCard('household_inputs', householdReportItem());

    const figure = await screen.findByRole('figure', { name: 'Household inputs' });
    const table = await within(figure).findByRole('table', { name: 'Household inputs' });
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Household details', '2026', 'You', '2026', 'Your first dependent', '2026']);
  });

  test('given a household report whose baseline has a dynamic alone then its Policy changes card shows a Baseline column, as its Model assumptions card does', async () => {
    const report = householdReportItem();
    renderCard('reform_changes', {
      ...report,
      baseline_simulation: { ...report.baseline_simulation!, dynamic_id: V2_DYNAMIC_ID },
    });

    const figure = await screen.findByRole('figure', { name: 'Policy changes' });
    const table = await within(figure).findByRole('table');
    await waitFor(() => expect(table).toHaveTextContent('$2,500'));
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Current law', 'Baseline', 'After', 'Start', 'End']);
  });

  test('given a household report with a current-law baseline and a dynamic on the reform alone then its Model assumptions card has no Baseline column, as its Policy changes card has none', async () => {
    const report = householdReportItem();
    renderCard('dynamics', {
      ...report,
      reform_simulation: { ...report.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
    });

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
    expect(
      within(within(figure).getByRole('table'))
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Default value', 'After', 'Start', 'End']);
  });

  test("given a household report compared with a named reform, with a dynamic on both sides, then its Model assumptions card names the baseline's column as its Policy changes card does", async () => {
    const report = householdReportItem();
    renderCard(
      'dynamics',
      {
        ...report,
        baseline_simulation: {
          ...report.baseline_simulation!,
          policy_id: 'f0000000-0000-4000-8000-000000000001',
          dynamic_id: V2_DYNAMIC_ID,
        },
        reform_simulation: { ...report.reform_simulation!, dynamic_id: V2_DYNAMIC_ID },
      },
      { baselineName: 'A smaller credit' }
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
    expect(
      within(within(figure).getByRole('table'))
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Default value', 'A smaller credit / After', 'Start', 'End']);
  });

  test("given a society-wide report compared with a named reform, with a dynamic, then its Model assumptions card names the baseline's column after it", async () => {
    renderCard(
      'dynamics',
      v2EconomyReport({
        baseline_simulation: v2Simulation({
          policy_id: 'f0000000-0000-4000-8000-000000000001',
          dynamic_id: V2_DYNAMIC_ID,
        }),
      }),
      { baselineName: 'A smaller credit' }
    );

    const figure = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(figure).toHaveTextContent('-5%'));
    expect(
      within(within(figure).getByRole('table'))
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toContain('A smaller credit');
  });

  test('given a household report without a year then its policy card shows each period, and reads no household', async () => {
    // Given: the credit rises in 2026, and again in 2028
    const [creditIncrease] = V2_REFORM_POLICY.parameter_values;
    fetchStub = stubPublicApiFetch({
      ...READS,
      [`/v2/policies/${HOUSEHOLD_REFORM_POLICY_ID}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: HOUSEHOLD_REFORM_POLICY_ID,
            parameter_values: [
              { ...creditIncrease, end_date: '2027-12-31T00:00:00Z' },
              {
                ...creditIncrease,
                id: 'b0000000-0000-4000-8000-000000000002',
                value: 3000,
                start_date: '2028-01-01T00:00:00Z',
              },
            ],
          })
        ),
    });

    // When
    renderCard('reform_changes', { ...householdReportItem(), year: null });

    // Then
    const figure = await screen.findByRole('figure', { name: 'Policy changes' });
    const table = await within(figure).findByRole('table');
    await waitFor(() => expect(table).toHaveTextContent('$2,500'));
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Change', 'Current law', 'After', 'Start', 'End']);
    expect(within(table).getAllByRole('row')[2]).toHaveTextContent('$3,000Jan 1, 2028');
    expect(requestsSent(fetchStub)).not.toContain(`GET /v2/households/${STORED_V2_HOUSEHOLD_ID}`);
  });

  test('given a household report compared with a reform then its policy card names that reform', async () => {
    // Given
    const baselinePolicyId = 'f0000000-0000-4000-8000-000000000001';
    fetchStub = stubPublicApiFetch({
      ...READS,
      [`/v2/policies/${baselinePolicyId}`]: () =>
        jsonResponse(
          v2ItemEnvelope({
            ...V2_REFORM_POLICY,
            id: baselinePolicyId,
            parameter_values: [{ ...V2_REFORM_POLICY.parameter_values[0], value: 2250 }],
          })
        ),
    });
    const report = householdReportItem();

    // When
    renderCard(
      'reform_changes',
      {
        ...report,
        baseline_simulation: { ...report.baseline_simulation!, policy_id: baselinePolicyId },
      },
      { baselineName: 'A smaller credit' }
    );

    // Then
    const table = await within(
      await screen.findByRole('figure', { name: 'Policy changes' })
    ).findByRole('table');
    expect(
      within(table).getByRole('columnheader', { name: 'A smaller credit' })
    ).toBeInTheDocument();
    await waitFor(() => expect(table).toHaveTextContent('$2,250'));
  });

  test("given a household report without a year then its dynamics are shown in the stored household's year", async () => {
    const dynamicReport = (year: number | null) => {
      const report = householdReportItem();
      return {
        ...report,
        year,
        baseline_simulation: { ...report.baseline_simulation!, dynamic_id: V2_DYNAMIC_ID },
      };
    };
    const { unmount } = renderCard('dynamics', dynamicReport(2026));
    const withYear = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(withYear).toHaveTextContent('-5%'));
    const shownWithYear = withYear.textContent;
    unmount();

    renderCard('dynamics', dynamicReport(null));

    const withoutYear = await screen.findByRole('figure', { name: 'Model assumptions' });
    await waitFor(() => expect(withoutYear.textContent).toBe(shownWithYear));
  });

  test('given a household report then its headline and what changes are two cards', async () => {
    renderCard('household_result', householdReportItem());
    const headline = await screen.findByRole('figure', { name: 'Household impact' });
    expect(
      await within(headline).findByText(/^Annual net income (gain|loss)$/)
    ).toBeInTheDocument();
    expect(within(headline).getByText('Annual net income after the reform')).toBeInTheDocument();
    expect(within(headline).queryByRole('table')).not.toBeInTheDocument();

    renderCard('household_changes', householdReportItem());
    const changes = await screen.findByRole('figure', { name: 'What changes' });
    expect(await within(changes).findByRole('table', { name: 'What changes' })).toBeInTheDocument();
    expect(within(changes).queryByText(/^Annual net income/)).not.toBeInTheDocument();
  });

  test('given a household report without a reform then its result is the net income alone', async () => {
    renderCard('household_result', householdReportItem('succeeded', { reform: false }));

    const figure = await screen.findByRole('figure', { name: 'Household net income' });
    expect(await within(figure).findByText('Annual net income')).toBeInTheDocument();
    expect(within(figure).queryByRole('table')).not.toBeInTheDocument();
    expect(within(figure).queryByRole('tab')).not.toBeInTheDocument();
  });

  test("given a card of a linked household then it is drawn from that household's report, at the run the page names", async () => {
    const reportOfHousehold = reportPath(NAMED_HOUSEHOLD.reportId);
    fetchStub = stubPublicApiFetch({ ...READS, ...householdReportReads(NAMED_HOUSEHOLD) });

    renderCard('household_result', US_ECONOMY_REPORT, {
      household: cardHousehold(NAMED_HOUSEHOLD),
    });

    // The household's own amounts, which the society-wide report has none of.
    const amounts = await screen.findByText(/1 child · California/, {}, READ_IN_TURN);
    expect(
      screen.getByRole('figure', { name: 'Household impact: Rivera family' })
    ).toContainElement(amounts);
    expect(
      requestsTo(fetchStub, reportOfHousehold).map((url) => url.searchParams.get('run_id'))
    ).toEqual([NAMED_HOUSEHOLD.runId]);
  });

  test.each([
    ['marginal_tax_rate', 'Marginal tax rates: Rivera family', 'Difference', 4],
    ['snap', 'SNAP across earnings: Rivera family', 'Relative', 2],
  ])(
    'given a stored chart then it is drawn from its calculations, each read by its ID (%s)',
    async (variable, title, lastView, calculationCount) => {
      const chart = chartOf(NAMED_HOUSEHOLD.runId, variable);
      const calculations = chartCalculationRoutes(chart);
      fetchStub = stubPublicApiFetch({
        ...READS,
        ...householdReportReads(NAMED_HOUSEHOLD),
        ...calculations,
      });

      renderCard('household_earnings_chart', US_ECONOMY_REPORT, {
        household: cardHousehold(NAMED_HOUSEHOLD),
        chart,
      });

      const viewChoice = await screen.findByRole('tab', { name: lastView }, READ_IN_TURN);
      const figure = screen.getByRole('figure', { name: title });
      expect(figure).toContainElement(viewChoice);
      // The earnings are the calculation's own, not those the app would vary now.
      expect(
        within(figure).getByText(`$${STORED_AXIS_MAXIMUM.toLocaleString('en-US')}`)
      ).toBeInTheDocument();
      expect(within(figure).queryByText('$200,000')).not.toBeInTheDocument();
      expect(within(figure).queryByRole('button', { name: /^Variable/ })).not.toBeInTheDocument();
      const paths = Object.keys(calculations);
      expect(paths).toHaveLength(calculationCount);
      expect(
        requestsSent(fetchStub)
          .filter((request) => request.includes('household-run-calculations'))
          .sort()
      ).toEqual(paths.map((path) => `GET ${path}`).sort());
    }
  );

  test('given a household that can\'t be read then the card says so, and "Try again" only reads', async () => {
    const reads = householdReportReads(NAMED_HOUSEHOLD);
    const reportOfHousehold = reportPath(NAMED_HOUSEHOLD.reportId);
    let isBroken = true;
    fetchStub = stubPublicApiFetch({
      ...READS,
      ...reads,
      [reportOfHousehold]: (url, request) =>
        isBroken
          ? jsonResponse(v2ErrorBody('The database is not answering'), 500)
          : reads[reportOfHousehold](url, request),
    });

    renderCard('household_result', US_ECONOMY_REPORT, {
      household: cardHousehold(NAMED_HOUSEHOLD),
    });
    const figure = await screen.findByRole('figure', { name: 'Household impact: Rivera family' });
    expect(await within(figure).findByText('Could not load the household')).toBeInTheDocument();
    isBroken = false;
    await userEvent.click(within(figure).getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText(/1 child · California/, {}, READ_IN_TURN)).toBeInTheDocument();
    // `afterEach` checks that nothing but reads was sent.
    expect(requestsTo(fetchStub, reportOfHousehold)).toHaveLength(2);
  });
});
