import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import SurveyHouseholdsSection from '@/components/flagship/report/survey-households/SurveyHouseholdsSection';
import { useGeoJSONLoader } from '@/components/visualization/choropleth/useGeoJSONLoader';
import { ReportRerunContext, type ReportRerun } from '@/contexts/ReportRerunContext';
import { V2BudgetWindowContext, V2BudgetWindowRunContext } from '@/contexts/V2BudgetWindowContext';
import { V2ShownReportContext } from '@/contexts/V2ShownReportContext';
import { colors } from '@/designTokens';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  hexMapFile,
  hexMapStates,
} from '@/tests/fixtures/components/flagship/report/survey-households/districtMapMocks';
import {
  PHONE_CHART,
  recordCanvasesApart,
  stubChartSize,
} from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import {
  fakeSurveyHouseholdsApi,
  fewSurveyHouseholds,
  MONTANA_CODE,
  MONTANA_REGION,
  montanaSurveyHouseholds,
  surveyHouseholdsEnvelope,
  surveyHouseholdsPath,
  surveyHouseholdsRefusal,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import { allowSharedSelectPointerEvents } from '@/tests/fixtures/components/ui/searchableSelectMocks';
import {
  olderUsNationwideReport,
  stateReportAnswer,
  stateRunIdOf,
  US_NATIONWIDE_RUN_ID,
  US_REPORT_YEAR,
  usNationwideReport,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';
import { readerApi } from '@/tests/fixtures/hooks/v2ReaderApiMocks';

vi.mock('@/hooks/useV2Reports', async (importOriginal) => {
  const { READER_API_CLIENT } = await import('@/tests/fixtures/hooks/v2ReaderApiMocks');
  return {
    ...(await importOriginal<typeof import('@/hooks/useV2Reports')>()),
    useV2ReportClient: () => READER_API_CLIENT,
  };
});

vi.mock('@/components/visualization/choropleth/useGeoJSONLoader');

const HEX_MAP = hexMapFile();

const OTHER_RUN_ID = 'b7c8d9e0-f1a2-4b3c-8d4e-5f6a7b8c9d0e';

const CIRCLE_EXPLANATION = 'Each circle is one household in the survey.';

const DISTRICT_CHART_EXPLANATION =
  'These are the national survey’s households, about 130 in each district. The Districts tab uses a larger survey, so its figures differ.';

interface SectionOptions {
  shown?: V2EconomyReportItem;
  /** The budget window the shown report is a year of, with the window's run. */
  budgetWindow?: { reportId: string; runId: string };
  rerun?: Partial<ReportRerun>;
  /** A state report's state, by its two-letter code. */
  state?: string;
}

function renderSection({
  shown = usNationwideReport(),
  budgetWindow,
  rerun = {},
  state,
}: SectionOptions = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } });
  const reportRerun: ReportRerun = {
    state: { status: 'idle' },
    rerun: vi.fn(async () => undefined),
    canRerun: true,
    ...rerun,
  };
  const sectionOf = (report: V2EconomyReportItem) => (
    <QueryClientProvider client={queryClient}>
      <V2BudgetWindowContext.Provider value={budgetWindow?.reportId ?? null}>
        <V2BudgetWindowRunContext.Provider value={budgetWindow?.runId ?? null}>
          <ReportRerunContext.Provider value={reportRerun}>
            <V2ShownReportContext.Provider value={{ report }}>
              <SurveyHouseholdsSection open state={state} />
            </V2ShownReportContext.Provider>
          </ReportRerunContext.Provider>
        </V2BudgetWindowRunContext.Provider>
      </V2BudgetWindowContext.Provider>
    </QueryClientProvider>
  );
  const { rerender } = render(sectionOf(shown));
  return { reportRerun, show: (report: V2EconomyReportItem) => rerender(sectionOf(report)) };
}

const answerWith = (answer?: Parameters<typeof fakeSurveyHouseholdsApi>[0]) => {
  const api = fakeSurveyHouseholdsApi(answer);
  readerApi.fetch = api.fetch;
  return api;
};

/** Opens one of the choices above the chart and picks an option. */
async function choose(user: ReturnType<typeof userEvent.setup>, choice: string, option: string) {
  await user.click(screen.getByRole('combobox', { name: choice }));
  await user.click(await screen.findByRole('option', { name: option }));
}

/** The circles of the chart by income: each chart has a canvas of its own. */
const recordIncomeChart = async (canvases: ReturnType<typeof recordCanvasesApart>) =>
  canvases.recordingOf(await screen.findByRole('img', { name: /households by net income/i }));

describe('SurveyHouseholdsSection', () => {
  beforeAll(allowSharedSelectPointerEvents);

  beforeEach(() => {
    stubChartSize(PHONE_CHART);
    vi.mocked(useGeoJSONLoader).mockReturnValue({ geoJSON: HEX_MAP, loading: false, error: null });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given the households not answered yet then the section says they are loading', async () => {
    // Given
    answerWith(() => new Promise<Response>(() => undefined));

    // When
    renderSection();

    // Then
    expect(screen.getByRole('heading', { name: 'Households' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading households' })).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  test('given the households then the section draws one circle for each, with the three choices', async () => {
    // Given
    const canvases = recordCanvasesApart();
    const api = answerWith();

    // When
    renderSection();

    // Then
    const canvas = await recordIncomeChart(canvases);
    await waitFor(() => expect(canvas.circleCount()).toBe(fewSurveyHouseholds().household_count));
    expect(screen.getByRole('combobox', { name: 'Position' })).toHaveTextContent(
      'Net income before the reform'
    );
    expect(screen.getByRole('combobox', { name: 'Size' })).toHaveTextContent(
      'Households represented'
    );
    expect(screen.getByRole('combobox', { name: 'Color' })).toHaveTextContent(
      'Change in net income'
    );
    expect(api.requests()[0].searchParams.get('run_id')).toBe(US_NATIONWIDE_RUN_ID);
    expect(api.requests()[0].searchParams.has('year')).toBe(false);
  });

  test('given the information icon then it says what a circle is, and no sentence stands under the heading', async () => {
    // Given
    const user = userEvent.setup();
    answerWith();
    renderSection();
    expect(screen.queryByText(CIRCLE_EXPLANATION)).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: CIRCLE_EXPLANATION }));

    // Then
    expect(await screen.findByText(CIRCLE_EXPLANATION)).toBeInTheDocument();
  });

  test('given another colour chosen then the circles are drawn again by it', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();
    renderSection();
    const canvas = await recordIncomeChart(canvases);
    await waitFor(() => expect(canvas.circlesByColour()).toHaveLength(5));

    // When
    await choose(user, 'Color', 'People in the household');

    // Then: 1, 2, 3, 4, and 5 or more people
    await waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([2, 1, 1, 1, 2])
    );
  });

  test('given colour by state then a menu names the states, and the one chosen is coloured', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();
    renderSection();
    const canvas = await recordIncomeChart(canvases);
    await waitFor(() => expect(canvas.circlesByColour()).toHaveLength(5));
    expect(screen.queryByRole('combobox', { name: 'State' })).not.toBeInTheDocument();

    // When
    await choose(user, 'Color', 'State');

    // Then: none of the households is in Alabama, the first of the states
    const stateMenu = screen.getByRole('combobox', { name: 'State' });
    expect(stateMenu).toHaveTextContent('Alabama');
    await waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([
        fewSurveyHouseholds().household_count,
      ])
    );

    // When
    await user.click(stateMenu);
    await user.type(screen.getByPlaceholderText('Search states'), 'tx');
    const texas = screen.getByRole('option', { name: 'Texas' });
    // As tall on a phone as the other menus' rows.
    expect(texas).toHaveClass('tw:max-sm:min-h-10', 'tw:cursor-pointer');
    await user.click(texas);

    // Then: first in the legend, and its circles are drawn over the edges of the grey ones
    await waitFor(() =>
      expect(canvas.circlesByColour()).toEqual([
        [colors.gray[200], 6],
        [colors.primary[800], 1],
      ])
    );
    expect(stateMenu).toHaveTextContent('Texas');
    const legends = screen.getAllByRole('list', { name: 'Legend' });
    expect(
      legends.map((legend) =>
        within(legend)
          .getAllByRole('listitem')
          .map(({ textContent }) => textContent)
      )
    ).toEqual([
      ['Texas', 'All other households'],
      ['Texas', 'All other households'],
      ['Texas', 'All other households'],
    ]);

    // When
    await choose(user, 'Color', 'Income decile');
    await choose(user, 'Color', 'State');

    // Then
    expect(screen.getByRole('combobox', { name: 'State' })).toHaveTextContent('Texas');
  });

  test('given another size, and then another position, then every circle is drawn again each time', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();
    renderSection();
    const canvas = await recordIncomeChart(canvases);
    const drawnRadii = () => {
      const calls = vi.mocked(canvas.context.arc).mock.calls;
      return calls.slice(-fewSurveyHouseholds().household_count).map(([, , radius]) => radius);
    };
    await waitFor(() => expect(new Set(drawnRadii()).size).toBeGreaterThan(1));

    // When
    await choose(user, 'Size', 'All the same');

    // Then
    await waitFor(() => expect(new Set(drawnRadii()).size).toBe(1));

    // When
    const drawnBefore = vi.mocked(canvas.context.clearRect).mock.calls.length;
    await choose(user, 'Position', 'Net income after the reform');

    // Then
    await waitFor(() =>
      expect(vi.mocked(canvas.context.clearRect).mock.calls.length).toBeGreaterThan(drawnBefore)
    );
    expect(canvas.circleCount()).toBe(fewSurveyHouseholds().household_count);
  });

  test('given a state highlighted then every chart colours its households alone', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();
    renderSection();
    const charts = [
      await screen.findByRole('img', { name: /households by net income/i }),
      screen.getByRole('img', { name: /households by congressional district/i }),
      screen.getByRole('img', { name: /households by change in net income and income decile/i }),
    ].map(canvases.recordingOf);

    // When
    await choose(user, 'Color', 'State');
    await user.click(screen.getByRole('combobox', { name: 'State' }));
    await user.click(screen.getByRole('option', { name: 'Texas' }));

    // Then: the third chart draws the six with an income decile, of which one is in Texas
    for (const [chart, others] of [6, 6, 5].entries()) {
      await waitFor(() =>
        expect(charts[chart].circlesByColour().map(([, circles]) => circles)).toEqual([others, 1])
      );
    }
  });

  test('given the households then a second chart draws them by congressional district, and its heading’s icon says which survey they are from', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();

    // When
    renderSection();

    // Then
    const districtChart = await screen.findByRole('img', {
      name: '7 households by congressional district',
    });
    await waitFor(() =>
      expect(canvases.recordingOf(districtChart).circleCount()).toBe(
        fewSurveyHouseholds().household_count
      )
    );
    expect(screen.getByRole('heading', { name: 'By congressional district' })).toBeInTheDocument();
    expect(screen.queryByText(DISTRICT_CHART_EXPLANATION)).not.toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: DISTRICT_CHART_EXPLANATION }));

    // Then
    expect(await screen.findByText(DISTRICT_CHART_EXPLANATION)).toBeInTheDocument();
  });

  test('given a state report then Color offers no State, the district chart’s heading has no icon, and that chart draws the state alone', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    const api = answerWith(() => jsonResponse(surveyHouseholdsEnvelope(montanaSurveyHouseholds())));

    // When
    renderSection({ shown: stateReportAnswer(MONTANA_REGION, 0), state: MONTANA_CODE });

    // Then
    const districtChart = await screen.findByRole('img', {
      name: '7 households by congressional district',
    });
    await waitFor(() =>
      expect(canvases.recordingOf(districtChart).circleCount()).toBe(
        montanaSurveyHouseholds().household_count
      )
    );
    expect(api.requests()[0].searchParams.get('run_id')).toBe(stateRunIdOf(MONTANA_REGION));
    expect(screen.getByRole('heading', { name: 'By congressional district' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: DISTRICT_CHART_EXPLANATION })
    ).not.toBeInTheDocument();
    expect(screen.getByText(MONTANA_CODE, { ignore: 'title' })).toBeInTheDocument();
    for (const otherState of hexMapStates().filter((state) => state !== MONTANA_CODE)) {
      expect(screen.queryByText(otherState, { ignore: 'title' })).not.toBeInTheDocument();
    }

    // When
    await user.click(screen.getByRole('combobox', { name: 'Color' }));

    // Then
    expect((await screen.findAllByRole('option')).map((option) => option.textContent)).toEqual([
      'Change in net income',
      'Income decile',
      'People in the household',
    ]);
    expect(screen.queryByRole('combobox', { name: 'State' })).not.toBeInTheDocument();
  });

  test('given one color chosen then both charts are drawn again by it, and another position moves only the circles by income', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();
    renderSection();
    const incomeChart = canvases.recordingOf(
      await screen.findByRole('img', { name: /households by net income/i })
    );
    const districtChart = canvases.recordingOf(
      screen.getByRole('img', { name: /households by congressional district/i })
    );
    const circlesOf = (recording: typeof incomeChart) =>
      recording.circlesByColour().map(([, circles]) => circles);
    const timesDrawn = ({ context }: typeof incomeChart) =>
      vi.mocked(context.clearRect).mock.calls.length;

    // When
    await choose(user, 'Color', 'People in the household');

    // Then: 1, 2, 3, 4, and 5 or more people
    for (const recording of [incomeChart, districtChart]) {
      await waitFor(() => expect(circlesOf(recording)).toEqual([2, 1, 1, 1, 2]));
    }

    // When
    const incomeDrawnBefore = timesDrawn(incomeChart);
    const districtDrawnBefore = timesDrawn(districtChart);
    await choose(user, 'Position', 'Net income after the reform');

    // Then
    await waitFor(() => expect(timesDrawn(incomeChart)).toBeGreaterThan(incomeDrawnBefore));
    expect(timesDrawn(districtChart)).toBe(districtDrawnBefore);
  });

  test('given the households then a third chart draws those with an income decile, and the choices of size and color change it', async () => {
    // Given
    const user = userEvent.setup();
    const canvases = recordCanvasesApart();
    answerWith();

    // When
    renderSection();

    // Then
    const changeChart = await screen.findByRole('img', {
      name: '6 households by change in net income and income decile',
    });
    const recording = canvases.recordingOf(changeChart);
    await waitFor(() => expect(recording.circleCount()).toBe(6));
    expect(screen.getByRole('heading', { name: 'By income decile' })).toBeInTheDocument();

    // When
    await choose(user, 'Color', 'People in the household');

    // Then: 1, 2, 3, 4, and 5 or more people
    await waitFor(() =>
      expect(recording.circlesByColour()).toEqual([
        [colors.primary[400], 1],
        [colors.primary[500], 1],
        [colors.primary[600], 1],
        [colors.primary[700], 1],
        [colors.primary[900], 2],
      ])
    );

    // When
    const unchangedShares = screen.getByRole('list', { name: 'No change' });
    expect(within(unchangedShares).getAllByRole('listitem')[7]).toHaveTextContent('–');
    await choose(user, 'Size', 'All the same');

    // Then
    await waitFor(() =>
      expect(within(unchangedShares).getAllByRole('listitem')[7]).toHaveTextContent('100%')
    );
  });

  test('given another run whose households are already here then every chart starts anew', async () => {
    // Given
    const api = answerWith((url) =>
      jsonResponse(
        surveyHouseholdsEnvelope(
          fewSurveyHouseholds({ run_id: url.searchParams.get('run_id') ?? '' })
        )
      )
    );
    const firstRun = usNationwideReport();
    const { show } = renderSection({ shown: firstRun });
    await screen.findAllByRole('img');
    show(usNationwideReport({ run: { ...firstRun.run!, id: OTHER_RUN_ID } }));
    await waitFor(() => expect(api.requests()).toHaveLength(2));
    const otherRunsCharts = await screen.findAllByRole('img');
    expect(otherRunsCharts).toHaveLength(3);

    // When
    show(firstRun);

    // Then
    expect(screen.getAllByRole('img')).toHaveLength(3);
    for (const chart of otherRunsCharts) {
      expect(chart).not.toBeInTheDocument();
    }
  });

  test('given a budget window’s year then it reads the window’s run for that year', async () => {
    // Given: the year's own report run is not the window's
    const api = answerWith();

    // When
    renderSection({
      shown: usNationwideReport({ id: V2_BUDGET_WINDOW_REPORT_ID }),
      budgetWindow: { reportId: V2_BUDGET_WINDOW_REPORT_ID, runId: V2_BUDGET_WINDOW_RUN_ID },
    });

    // Then
    await waitFor(() => expect(api.requests()).toHaveLength(1));
    const [request] = api.requests();
    expect(request.pathname).toContain(surveyHouseholdsPath(V2_BUDGET_WINDOW_REPORT_ID));
    expect(request.searchParams.get('run_id')).toBe(V2_BUDGET_WINDOW_RUN_ID);
    expect(request.searchParams.get('year')).toBe(String(US_REPORT_YEAR));
  });

  test('given a run whose file is gone then the section says to run the report again, and offers it', async () => {
    // Given
    const user = userEvent.setup();
    answerWith(() => jsonResponse(surveyHouseholdsRefusal('gone', 'simulation_output_gone'), 410));

    // When
    const { reportRerun } = renderSection({ shown: olderUsNationwideReport() });

    // Then
    expect(
      await screen.findByText(
        'This run’s households are no longer stored. Run the report again to see them.'
      )
    ).toBeInTheDocument();

    // When
    await user.click(screen.getByRole('button', { name: 'Re-run the report' }));

    // Then
    expect(reportRerun.rerun).toHaveBeenCalledWith({ force: false });
  });

  test('given a reader who may not run the report again then the section neither asks for another run nor offers one', async () => {
    // Given
    answerWith(() => jsonResponse(surveyHouseholdsRefusal('gone', 'simulation_output_gone'), 410));

    // When
    renderSection({ shown: olderUsNationwideReport(), rerun: { canRerun: false } });

    // Then
    expect(
      await screen.findByText('This run’s households are no longer stored.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Re-run the report' })).not.toBeInTheDocument();
  });

  test('given a run already on the current version then the section neither asks for another run nor offers one, since it would change nothing', async () => {
    // Given
    answerWith(() => jsonResponse(surveyHouseholdsRefusal('gone', 'simulation_output_gone'), 410));

    // When
    renderSection();

    // Then
    expect(
      await screen.findByText('This run’s households are no longer stored.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Re-run the report' })).not.toBeInTheDocument();
  });

  test('given a run whose version stored no households then the section says so', async () => {
    // Given
    answerWith(() =>
      jsonResponse(
        surveyHouseholdsRefusal('household_weight', 'survey_households_not_available'),
        422
      )
    );

    // When
    renderSection({ shown: olderUsNationwideReport() });

    // Then
    expect(
      await screen.findByText(
        'This run’s version of the model didn’t store its households. Run the report again to see them.'
      )
    ).toBeInTheDocument();
  });

  test('given a request API v2 finds malformed then the section says the read failed, not that the run is too old', async () => {
    // Given
    answerWith(() => jsonResponse(surveyHouseholdsRefusal('year is not an integer'), 422));

    // When
    renderSection({ shown: olderUsNationwideReport() });

    // Then
    expect(await screen.findByText('Could not load the households')).toBeInTheDocument();
    expect(screen.queryByText(/didn’t store its households/)).not.toBeInTheDocument();
  });

  test('given a failed read then the section says so, and Try again reads the households', async () => {
    // Given
    const user = userEvent.setup();
    let available = false;
    answerWith(() =>
      available
        ? jsonResponse(surveyHouseholdsEnvelope())
        : jsonResponse(surveyHouseholdsRefusal('V2 report storage is unavailable'), 503)
    );
    renderSection();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load the households');

    // When
    available = true;
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    // Then
    expect(await screen.findByRole('img', { name: /households by net income/i })).toBeVisible();
  });
});
