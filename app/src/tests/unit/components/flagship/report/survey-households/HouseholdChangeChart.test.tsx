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
/** Two gain and two lose. Two have no change, and one a negative net income. */
const CHANGED_COUNT = 4;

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

/** Where the chart draws a household's circle. */
function centreOf(index: number) {
  const changes = householdChanges(HOUSEHOLDS);
  const { x, y } = layoutChanges({
    ...changes,
    axis: percentAxis(changes),
    sizes: HOUSEHOLDS.household_weight,
    ...PHONE_CHART,
  });
  return { clientX: x[index], clientY: y[index] };
}

describe('HouseholdChangeChart', { timeout: 30_000 }, () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('given households then it draws a circle for each whose net income changes, and for no other', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();

    // When
    render(chart());

    // Then: more than 5% up, less, less than 5% down, more
    await vi.waitFor(() =>
      expect(canvas.circlesByColour().map(([, circles]) => circles)).toEqual([1, 1, 1, 1])
    );
    expect(drawing()).toHaveAccessibleName(
      `${CHANGED_COUNT} households by change in net income and income decile`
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
    const places = fromTheTop.map((tick) =>
      Number.parseFloat(screen.getByText(tick).parentElement!.style.top)
    );
    expect(places).toEqual([...places].sort((first, second) => first - second));
    expect(new Set(places).size).toBe(fromTheTop.length);
    // The axis comes before the shares, where "0%" is also a text.
    const ruleOf = (tick: string) => screen.getAllByText(tick)[0].nextElementSibling;
    expect(ruleOf('0%')).toHaveStyle(`border-top: 1px solid ${colors.gray[400]}`);
    expect(ruleOf('+1%')).toHaveStyle(`border-top: 1px solid ${colors.border.light}`);
    expect(rowTexts('Income decile')).toEqual(Array.from({ length: 10 }, (_, i) => `${i + 1}`));
    // Decile 8's one household represents nobody, and 2, 4, 6 and 9 have none.
    expect(rowTexts('No change (not drawn)')).toEqual([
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

  test('given the size “All the same” then the shares with no change count each household once', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart('change', 'same'));

    // Then
    expect(rowTexts('No change (not drawn)')[7]).toBe('100%');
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
      expect(rowTexts('No change (not drawn)')[0]).toBe(share);
      expect(drawing()).toHaveAccessibleName(
        '1 household by change in net income and income decile'
      );
    }
  );

  test('given a screen reader then each share says which decile it is of', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    render(chart());

    // Then
    const shares = within(screen.getByRole('list', { name: 'No change (not drawn)' }));
    expect(shares.getAllByRole('listitem')[9]).toHaveTextContent('Decile 10: 100%');
  });

  test('given a state highlighted, and then another, then only that state’s circles are coloured', async () => {
    // Given
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    const others = colors.gray[200];
    const highlighted = colors.primary[800];

    // When
    const { rerender } = render(chart('state'));

    // Then: one of the four that change is in Texas
    await vi.waitFor(() =>
      expect(canvas.circlesByColour()).toEqual([
        [others, 3],
        [highlighted, 1],
      ])
    );

    // When: Alaska's household has no change
    rerender(chart('state', 'households', HOUSEHOLDS, 'AK'));

    // Then
    expect(canvas.circlesByColour().filter(([, circles]) => circles > 0)).toEqual([[others, 4]]);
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
    answer(0);
    expect(screen.queryByRole('status', { name: 'Drawing households' })).not.toBeInTheDocument();

    // When
    rerender(chart('change', 'same'));

    // Then
    expect(FakeLayoutWorker.started).toHaveLength(2);
    expect(inputOf(1).sizes).toEqual(HOUSEHOLDS.household_weight.map(() => 1));
    answer(1);

    // When
    chartSize.resize(WIDE_CHART);

    // Then
    expect(FakeLayoutWorker.started).toHaveLength(2);
    act(() => vi.runAllTimers());
    expect(FakeLayoutWorker.started).toHaveLength(3);
    expect(inputOf(2)).toMatchObject(WIDE_CHART);
  });

  test('given a colour then the legend has none for the households that the chart leaves out', () => {
    // Given
    stubChartSize(PHONE_CHART);

    // When
    const { rerender } = render(chart());

    // Then
    expect(legend().getByText('Loss more than 5%')).toBeInTheDocument();
    expect(legend().queryByText('No change')).not.toBeInTheDocument();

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

  test('given a mouse over a circle then a card shows that household, until the mouse leaves', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(CHANGED_COUNT));

    // When
    fireEvent.pointerMove(drawing(), {
      pointerType: 'mouse',
      ...centreOf(FEW_HOUSEHOLDS.losesALot),
    });

    // Then
    expect(card()).toHaveTextContent('−$5,000 (−11.1%)');
    expect(screen.getByTestId('household-ring')).toBeInTheDocument();

    // When
    fireEvent.pointerLeave(drawing(), { pointerType: 'mouse' });

    // Then
    expect(card()).not.toBeInTheDocument();
    expect(screen.queryByTestId('household-ring')).not.toBeInTheDocument();
  });

  test('given a tap in the chart’s corner, where a household it leaves out has no circle, then no card opens', async () => {
    // Given
    stubPointerEvents();
    stubChartSize(PHONE_CHART);
    const canvas = recordCanvases();
    render(chart());
    await vi.waitFor(() => expect(canvas.circleCount()).toBe(CHANGED_COUNT));

    // When
    fireEvent.pointerDown(drawing(), { pointerType: 'touch', clientX: 1, clientY: 1 });
    fireEvent.click(drawing(), { clientX: 1, clientY: 1 });

    // Then
    expect(card()).not.toBeInTheDocument();
  });
});
