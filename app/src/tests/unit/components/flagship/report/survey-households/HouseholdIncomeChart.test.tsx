import { act, fireEvent, render, screen, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import HouseholdIncomeChart from '@/components/flagship/report/survey-households/HouseholdIncomeChart';
import type {
  HouseholdColourChoice,
  HouseholdPosition,
  HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import { layoutSwarm } from '@/components/flagship/report/survey-households/swarmLayout';
import {
  FakeLayoutWorker,
  PHONE_CHART,
  recordCanvases,
  stubChartSize,
  WIDE_CHART,
} from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import {
  FEW_HOUSEHOLDS,
  fewSurveyHouseholds,
  NATIONAL_HOUSEHOLD_COUNT,
  nationalSurveyHouseholds,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import { stubPointerEvents } from '@/tests/fixtures/components/visualization/pointerEventMocks';

const HOUSEHOLDS = fewSurveyHouseholds();

interface Choices {
  position?: HouseholdPosition;
  size?: HouseholdSizeChoice;
  colour?: HouseholdColourChoice;
  highlightedState?: string;
}

const chart = (
  {
    position = 'before',
    size = 'households',
    colour = 'change',
    highlightedState = 'TX',
  }: Choices = {},
  households = HOUSEHOLDS
) => (
  <HouseholdIncomeChart
    households={households}
    position={position}
    size={size}
    colour={colour}
    highlightedState={highlightedState}
  />
);

/** Where the chart draws a household's circle, by its net income before the reform. */
function centreOf(index: number, { width, height } = PHONE_CHART) {
  const { x, y } = layoutSwarm({
    incomes: HOUSEHOLDS.baseline_household_net_income,
    sizes: HOUSEHOLDS.household_weight,
    width,
    height,
  });
  return { clientX: x[index], clientY: y[index] };
}

const drawing = () => screen.getByRole('img', { name: /households by net income/i });

describe('HouseholdIncomeChart', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test.each([PHONE_CHART, WIDE_CHART])(
    'given the national dataset in a chart $width px wide then it draws one circle for each household',
    async (size) => {
      // Given
      stubChartSize(size);
      const canvas = recordCanvases();

      // When
      render(chart({}, nationalSurveyHouseholds()));

      // Then
      await vi.waitFor(() => expect(canvas.circleCount()).toBe(NATIONAL_HOUSEHOLD_COUNT));
    }
  );

  test('given the chart then its axis has the design’s ticks', async () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart());

    // Then
    for (const tick of ['−$10k', '$0', '$10k', '$25k', '$50k', '$100k', '$250k', '$500k', '$1M']) {
      expect(await screen.findByText(tick)).toBeInTheDocument();
    }
  });

  test('given another colour then the circles are drawn again in its colours, with its legend', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    const { rerender } = render(chart());
    await vi.waitFor(() => expect(canvas.circlesByColour()).toHaveLength(5));
    expect(
      within(screen.getByRole('list', { name: 'Legend' })).getByText('Loss more than 5%')
    ).toBeInTheDocument();

    // When
    rerender(chart({ colour: 'people' }));

    // Then
    await vi.waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([2, 1, 1, 1, 2])
    );
    const legend = within(screen.getByRole('list', { name: 'Legend' }));
    expect(legend.getByText('5 or more')).toBeInTheDocument();
    expect(legend.queryByText('Loss more than 5%')).not.toBeInTheDocument();
  });

  test('given a mouse over a circle then a card shows that household, until the mouse leaves', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));

    // When
    fireEvent.pointerMove(drawing(), {
      pointerType: 'mouse',
      ...centreOf(FEW_HOUSEHOLDS.losesALot),
    });

    // Then
    const card = screen.getByRole('tooltip', { name: 'Household' });
    expect(card).toHaveTextContent('Texas, district 7');
    expect(card).toHaveTextContent('−$5,000 (−11.1%)');

    // When
    fireEvent.pointerLeave(drawing(), { pointerType: 'mouse' });

    // Then
    expect(screen.queryByRole('tooltip', { name: 'Household' })).not.toBeInTheDocument();
  });

  test('given a finger dragged over the circles, as to scroll the page, then no card shows', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));

    // When
    fireEvent.pointerMove(drawing(), {
      pointerType: 'touch',
      ...centreOf(FEW_HOUSEHOLDS.losesALot),
    });

    // Then
    expect(screen.queryByRole('tooltip', { name: 'Household' })).not.toBeInTheDocument();
  });

  test('given a tap near a circle then its card shows, and a tap far from every circle closes it', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));
    const centre = centreOf(FEW_HOUSEHOLDS.noChange);

    const nearby = { ...centre, clientY: centre.clientY + 28 };

    // When
    fireEvent.pointerDown(drawing(), { pointerType: 'touch', ...nearby });
    fireEvent.click(drawing(), nearby);

    // Then
    expect(screen.getByRole('tooltip', { name: 'Household' })).toHaveTextContent(
      'Alaska, at large'
    );

    // When
    fireEvent.click(drawing(), { clientX: centre.clientX, clientY: 5 });

    // Then
    expect(screen.queryByRole('tooltip', { name: 'Household' })).not.toBeInTheDocument();
  });

  test.each(['mouse', 'pen'])(
    'given a %s clicked farther from a circle than its card shows from then no card shows',
    async (pointerType) => {
      // Given
      stubPointerEvents();
      stubChartSize(PHONE_CHART);
      const canvas = recordCanvases();
      render(chart());
      await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));
      const centre = centreOf(FEW_HOUSEHOLDS.noChange);
      const place = { clientX: centre.clientX, clientY: centre.clientY + 28 };

      // When
      fireEvent.pointerDown(drawing(), { pointerType, ...place });
      // Older browsers' click is a plain mouse event, without the pointer's type.
      fireEvent.click(drawing(), place);

      // Then
      expect(screen.queryByRole('tooltip', { name: 'Household' })).not.toBeInTheDocument();
    }
  );

  test('given a card open when the position changes then the card closes, since the circles move', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    const { rerender } = render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));
    fireEvent.click(drawing(), centreOf(FEW_HOUSEHOLDS.noChange));
    expect(screen.getByRole('tooltip', { name: 'Household' })).toBeInTheDocument();

    // When
    rerender(chart({ position: 'after' }));

    // Then
    await vi.waitFor(() =>
      expect(screen.queryByRole('tooltip', { name: 'Household' })).not.toBeInTheDocument()
    );
  });

  test('given another state highlighted then the circles change colour where they are, with no new layout', async () => {
    // Given
    vi.useFakeTimers();
    FakeLayoutWorker.started = [];
    vi.stubGlobal('Worker', FakeLayoutWorker);
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    const { rerender } = render(chart({ colour: 'state', highlightedState: 'AL' }));
    act(() => FakeLayoutWorker.started[0].answer());
    expect(canvas.circlesByColour()).toHaveLength(1);

    // When
    rerender(chart({ colour: 'state', highlightedState: 'TX' }));
    // Longer than a new layout waits before it starts.
    act(() => void vi.advanceTimersByTime(1_000));

    // Then
    expect(canvas.circlesByColour()).toHaveLength(2);
    expect(FakeLayoutWorker.started).toHaveLength(1);
  });

  test('given a narrower window then every household is drawn again', async () => {
    // Given
    const { resize } = stubChartSize(WIDE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count));
    const drawnBefore = vi.mocked(canvas.context.clearRect).mock.calls.length;

    // When
    resize(PHONE_CHART);

    // Then
    await vi.waitFor(() =>
      expect(vi.mocked(canvas.context.clearRect).mock.calls.length).toBeGreaterThan(drawnBefore)
    );
    expect(canvas.circleCount()).toBe(HOUSEHOLDS.household_count);
  });
});
