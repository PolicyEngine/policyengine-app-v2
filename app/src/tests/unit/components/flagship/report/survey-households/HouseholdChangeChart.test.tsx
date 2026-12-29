import { act, fireEvent, render, screen, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  layoutChanges,
  percentAxis,
  type ChangeLayoutInput,
} from '@/components/flagship/report/survey-households/changeLayout';
import HouseholdChangeChart from '@/components/flagship/report/survey-households/HouseholdChangeChart';
import {
  householdChanges,
  type HouseholdColourChoice,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import { colors } from '@/designTokens';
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
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import { stubPointerEvents } from '@/tests/fixtures/components/visualization/pointerEventMocks';

const HOUSEHOLDS = fewSurveyHouseholds();
/** Two gain, two lose and two have no change. The seventh has a negative net income, and so no decile. */
const DRAWN_COUNT = 6;

const chart = (
  colour: HouseholdColourChoice = 'change',
  size: HouseholdSizeChoice = 'households',
  households = HOUSEHOLDS,
  highlightedState = 'TX'
) => (
  <HouseholdChangeChart
    households={households}
    size={size}
    colour={colour}
    highlightedState={highlightedState}
  />
);

const drawing = () =>
  screen.getByRole('img', { name: /households? by change in net income and income decile/i });
const card = () => screen.queryByRole('tooltip', { name: 'Household' });
const legend = () => within(screen.getByRole('list', { name: 'Legend' }));
/** The texts under the columns, without the decile that a screen reader hears before a share. */
const rowTexts = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent?.replace(/^Decile \d+: /, ''));

/** The band of the households with no change. */
const band = () => screen.queryByTestId('no-change-band');
const pixels = (length: string) => Number.parseFloat(length);
/** How far down the chart a percentage's mark is. The marks come before the shares, where "0%" is also a text. */
const placeOf = (tick: string) => pixels(screen.getAllByText(tick)[0].parentElement!.style.top);

/** Where the chart draws a household's circle. */
function centreOf(index: number, households = HOUSEHOLDS) {
  const changes = householdChanges(households);
  const { x, y } = layoutChanges({
    ...changes,
    axis: percentAxis(changes),
    sizes: households.household_weight,
    ...PHONE_CHART,
  });
  return { clientX: x[index], clientY: y[index] };
}

describe('HouseholdChangeChart', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('given households then it draws a circle for each with a decile, and for no other', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();

    // When
    render(chart());

    // Then: no change, more than 5% up, less, less than 5% down, more
    await vi.waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([2, 1, 1, 1, 1])
    );
    expect(drawing()).toHaveAccessibleName(
      `${DRAWN_COUNT} households by change in net income and income decile`
    );
  });

  test('given households then the axis has percentages, and each column its decile and its share with no change', async () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart());

    // Then: from the largest loss, 11.1%, to the largest gain, 10%
    const fromTheTop = ['+10%', '+1%', '−1%', '−20%'];
    expect(await screen.findByText(fromTheTop[0])).toBeInTheDocument();
    const places = fromTheTop.map(placeOf);
    expect(places).toEqual([...places].sort((first, second) => first - second));
    expect(new Set(places).size).toBe(fromTheTop.length);
    expect(screen.getByText('+1%').nextElementSibling).toHaveStyle(
      `border-top: 1px solid ${colors.border.light}`
    );
    expect(rowTexts('Income decile')).toEqual(Array.from({ length: 10 }, (_, i) => `${i + 1}`));
    // Decile 8's one household represents nobody, and 2, 4, 6 and 9 have none.
    expect(rowTexts('No change')).toEqual([
      '0%',
      '–',
      '0%',
      '–',
      '0%',
      '–',
      '0%',
      '–',
      '–',
      '100%',
    ]);
  });

  test('given households with no change then a band around 0% has their background color, and a line at each edge', async () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart());

    // Then
    await vi.waitFor(() => expect(band()).toBeInTheDocument());
    expect(band()).toHaveStyle({
      background: colors.gray[50],
      'border-top': `1px solid ${colors.gray[400]}`,
      'border-bottom': `1px solid ${colors.gray[400]}`,
    });
    const top = pixels(band()!.style.top);
    const height = pixels(band()!.style.height);
    expect(height).toBeGreaterThan(0);
    expect(placeOf('0%')).toBeCloseTo(top + height / 2, 3);
    expect(placeOf('+1%')).toBeLessThan(top);
    expect(placeOf('−1%')).toBeGreaterThan(top + height);
    // The band's edges are its lines: 0% has none of its own.
    expect(screen.getAllByText('0%')[0].nextElementSibling).not.toBeInTheDocument();
  });

  test('given a band then a household that loses 1% has its circle at the mark for 1%', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const reformIncomes = [...HOUSEHOLDS.reform_household_net_income];
    reformIncomes[FEW_HOUSEHOLDS.losesALittle] = 118_800;
    const households = fewSurveyHouseholds({ reform_household_net_income: reformIncomes });

    // When
    render(chart('change', 'households', households));

    // Then
    await vi.waitFor(() => expect(band()).toBeInTheDocument());
    const { clientY } = centreOf(FEW_HOUSEHOLDS.losesALittle, households);
    expect(placeOf('−1%')).toBeCloseTo(clientY, 3);
  });

  test('given a household whose net income changes, and no other, then 0% has a darker line and no band', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const households = fewSurveyHouseholds({
      household_count: 1,
      household_weight: [100],
      household_count_people: [1],
      congressional_district_geoid: [612],
      household_income_decile: [1],
      baseline_household_net_income: [10_000],
      reform_household_net_income: [11_000],
    });

    // When
    render(chart('change', 'households', households));

    // Then
    expect(await screen.findByText('+10%')).toBeInTheDocument();
    expect(screen.getAllByText('0%')[0].nextElementSibling).toHaveStyle(
      `border-top: 1px solid ${colors.gray[400]}`
    );
    expect(band()).not.toBeInTheDocument();
    expect(drawing()).toHaveAccessibleName('1 household by change in net income and income decile');
  });

  test('given the size “All the same” then the shares with no change count each household once', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart('change', 'same'));

    // Then
    expect(rowTexts('No change')[7]).toBe('100%');
  });

  test.each([
    { unchanged: 9_999, changed: 1, share: '99%', part: 'almost all' },
    { unchanged: 1, changed: 9_999, share: '1%', part: 'almost none' },
  ])(
    'given $part of a decile has no change then its share is $share',
    ({ unchanged, changed, share }) => {
      // Given
      stubChartSize(PHONE_CHART);
      const households = fewSurveyHouseholds({
        household_count: 2,
        household_weight: [unchanged, changed],
        household_count_people: [1, 1],
        congressional_district_geoid: [612, 612],
        household_income_decile: [1, 1],
        baseline_household_net_income: [10_000, 10_000],
        reform_household_net_income: [10_000, 11_000],
      });

      // When
      render(chart('change', 'households', households));

      // Then
      expect(rowTexts('No change')[0]).toBe(share);
    }
  );

  test('given a screen reader then each share says which decile it is of', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart());

    // Then
    const shares = within(screen.getByRole('list', { name: 'No change' }));
    expect(shares.getAllByRole('listitem')[9]).toHaveTextContent('Decile 10: 100%');
  });

  test('given the deciles hidden beside the shares then each is placed within its share, so that the page is no longer than its content', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart());

    // Then
    const shares = within(screen.getByRole('list', { name: 'No change' }));
    for (const share of shares.getAllByRole('listitem')) {
      expect(share).toHaveStyle({ position: 'relative' });
    }
  });

  test('given a state highlighted, and then another, then only that state’s circles are coloured', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    const others = colors.gray[200];
    const highlighted = colors.primary[800];

    // When
    const { rerender } = render(chart('state'));

    // Then: one of the six is in Texas
    await vi.waitFor(() =>
      expect(canvas.circlesByColour()).toEqual([
        [others, 5],
        [highlighted, 1],
      ])
    );

    // When: Florida's household has a negative net income
    rerender(chart('state', 'households', HOUSEHOLDS, 'FL'));

    // Then
    expect(canvas.circlesByColour().filter(([, circles]) => circles > 0)).toEqual([[others, 6]]);
  });

  test('given another size then the chart’s own worker lays the circles out by it at once, and given another width once that settles', () => {
    // Given
    vi.useFakeTimers();
    const scripts: string[] = [];
    FakeLayoutWorker.started = [];
    vi.stubGlobal(
      'Worker',
      class extends FakeLayoutWorker {
        constructor(script: URL) {
          super();
          scripts.push(script.href);
        }
      }
    );
    const chartSize = stubChartSize(PHONE_CHART);
    const inputOf = (index: number) =>
      FakeLayoutWorker.started[index].input as unknown as ChangeLayoutInput;
    const answer = (index: number) =>
      act(() =>
        FakeLayoutWorker.started[index].onmessage?.({ data: layoutChanges(inputOf(index)) })
      );
    const { rerender } = render(chart());
    expect(scripts[0]).toContain('changeLayout.worker');
    expect(inputOf(0).sizes).toEqual(HOUSEHOLDS.household_weight);
    expect(screen.getByRole('status', { name: 'Drawing households' })).toBeInTheDocument();
    expect(screen.queryByText('−20%')).not.toBeInTheDocument();
    answer(0);
    expect(screen.queryByRole('status', { name: 'Drawing households' })).not.toBeInTheDocument();

    // When
    rerender(chart('change', 'same'));

    // Then
    expect(FakeLayoutWorker.started).toHaveLength(2);
    expect(inputOf(1).sizes).toEqual(HOUSEHOLDS.household_weight.map(() => 1));
    answer(1);

    // When
    const lowestMark = placeOf('−20%');
    chartSize.resize(WIDE_CHART);

    // Then: the marks stay with the circles that are drawn
    expect(placeOf('−20%')).toBe(lowestMark);
    expect(FakeLayoutWorker.started).toHaveLength(2);
    act(() => vi.runAllTimers());
    expect(FakeLayoutWorker.started).toHaveLength(3);
    expect(inputOf(2)).toMatchObject(WIDE_CHART);
    expect(placeOf('−20%')).toBe(lowestMark);
    answer(2);
    expect(placeOf('−20%')).toBeGreaterThan(PHONE_CHART.height);
  });

  test('given a colour then the legend has each of the circles’ colors, and none for a negative net income', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    const { rerender } = render(chart());

    // Then
    expect(legend().getByText('Loss more than 5%')).toBeInTheDocument();
    expect(legend().getByText('No change')).toBeInTheDocument();

    // When
    rerender(chart('decile'));

    // Then
    expect(legend().getByText('10')).toBeInTheDocument();
    expect(legend().queryByText('Negative income')).not.toBeInTheDocument();

    // When
    rerender(chart('state'));

    // Then
    expect(legend().getByText('All other households')).toBeInTheDocument();
  });

  test.each([
    { household: 'loses', index: FEW_HOUSEHOLDS.losesALot, text: '−$5,000 (−11.1%)' },
    { household: 'has no change', index: FEW_HOUSEHOLDS.noChange, text: '$400,000' },
  ])(
    'given a mouse over the circle of a household that $household then a card shows it, until the mouse leaves',
    async ({ index, text }) => {
      // Given
      stubPointerEvents();
      stubChartSize(PHONE_CHART);
      const canvas = recordCanvases();
      render(chart());
      await vi.waitFor(() => expect(canvas.circleCount()).toBe(DRAWN_COUNT));

      // When
      fireEvent.pointerMove(drawing(), {
        pointerType: 'mouse',
        ...centreOf(index),
      });

      // Then
      expect(card()).toHaveTextContent(text);
      expect(screen.getByTestId('household-ring')).toBeInTheDocument();

      // When
      fireEvent.pointerLeave(drawing(), { pointerType: 'mouse' });

      // Then
      expect(card()).not.toBeInTheDocument();
      expect(screen.queryByTestId('household-ring')).not.toBeInTheDocument();
    }
  );

  test('given a tap in the chart’s corner, where a household it leaves out has no circle, then no card opens', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(DRAWN_COUNT));

    // When
    fireEvent.pointerDown(drawing(), { pointerType: 'touch', clientX: 1, clientY: 1 });
    fireEvent.click(drawing(), { clientX: 1, clientY: 1 });

    // Then
    expect(card()).not.toBeInTheDocument();
  });
});
