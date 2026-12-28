import { fireEvent, render, screen, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  layoutChanges,
  percentAxis,
} from '@/components/flagship/report/survey-households/changeLayout';
import HouseholdChangeChart from '@/components/flagship/report/survey-households/HouseholdChangeChart';
import {
  householdChanges,
  type HouseholdColourChoice,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import {
  PHONE_CHART,
  recordCanvases,
  stubChartSize,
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
  households = HOUSEHOLDS
) => (
  <HouseholdChangeChart households={households} size={size} colour={colour} highlightedState="TX" />
);

const drawing = () =>
  screen.getByRole('img', { name: /households by change in net income and income decile/i });
const card = () => screen.queryByRole('tooltip', { name: 'Household' });
const legend = () => within(screen.getByRole('list', { name: 'Legend' }));
const rowTexts = (name: string) =>
  within(screen.getByRole('list', { name }))
    .getAllByRole('listitem')
    .map(({ textContent }) => textContent);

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
    for (const tick of ['−20%', '−1%', '+1%', '+10%']) {
      expect(await screen.findByText(tick)).toBeInTheDocument();
    }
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

  test('given almost all of a decile has no change then its share is under 100%', () => {
    // Given
    stubChartSize(PHONE_CHART);
    const households = fewSurveyHouseholds({
      household_count: 2,
      household_weight: [9_999, 1],
      household_count_people: [1, 1],
      congressional_district_geoid: [612, 612],
      household_income_decile: [1, 1],
      baseline_household_net_income: [10_000, 10_000],
      reform_household_net_income: [10_000, 11_000],
    });

    // When
    render(chart('change', 'households', households));

    // Then
    expect(rowTexts('No change (not drawn)')[0]).toBe('99%');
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

    // When
    fireEvent.pointerLeave(drawing(), { pointerType: 'mouse' });

    // Then
    expect(card()).not.toBeInTheDocument();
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
