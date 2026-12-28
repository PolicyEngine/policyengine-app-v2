import { act, renderHook, waitFor } from '@test-utils';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import {
  layoutSwarm,
  type SwarmInput,
} from '@/components/flagship/report/survey-households/swarmLayout';
import { useSwarmLayout } from '@/components/flagship/report/survey-households/useSwarmLayout';
import {
  FakeLayoutWorker,
  PHONE_CHART,
  WIDE_CHART,
} from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import { fewSurveyHouseholds } from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

const HOUSEHOLDS = fewSurveyHouseholds();
const BY_WEIGHT_ON_A_PHONE: SwarmInput = {
  incomes: HOUSEHOLDS.baseline_household_net_income,
  sizes: HOUSEHOLDS.household_weight,
  ...PHONE_CHART,
};

const renderLayout = (initialInput: SwarmInput | null) =>
  renderHook(({ input }: { input: SwarmInput | null }) => useSwarmLayout(input), {
    initialProps: { input: initialInput },
  });

describe('useSwarmLayout', () => {
  beforeEach(() => {
    FakeLayoutWorker.started = [];
    vi.stubGlobal('Worker', FakeLayoutWorker);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  test('given a chart with no size yet then nothing is laid out', () => {
    // When
    const { result } = renderLayout(null);

    // Then
    expect(result.current).toBeNull();
    expect(FakeLayoutWorker.started).toHaveLength(0);
  });

  test('given a chart then a worker lays its circles out, and then ends', () => {
    // Given
    const { result } = renderLayout(BY_WEIGHT_ON_A_PHONE);
    const [worker] = FakeLayoutWorker.started;
    expect(result.current).toBeNull();

    // When
    act(() => worker.answer());

    // Then
    expect(result.current?.input).toBe(BY_WEIGHT_ON_A_PHONE);
    expect(result.current?.circles).toEqual(layoutSwarm(BY_WEIGHT_ON_A_PHONE));
    expect(worker.ended).toBe(true);
  });

  test('given another size chosen before the first layout is ready then the first ends, and the last layout stays until the new one', () => {
    // Given
    const { result, rerender } = renderLayout(BY_WEIGHT_ON_A_PHONE);
    act(() => FakeLayoutWorker.started[0].answer());
    const allTheSame = { ...BY_WEIGHT_ON_A_PHONE, sizes: HOUSEHOLDS.household_weight.map(() => 1) };
    const byPeople = { ...BY_WEIGHT_ON_A_PHONE, sizes: HOUSEHOLDS.household_count_people };

    // When
    rerender({ input: allTheSame });
    rerender({ input: byPeople });

    // Then
    const [, second, third] = FakeLayoutWorker.started;
    expect(second.ended).toBe(true);
    expect(result.current?.input).toBe(BY_WEIGHT_ON_A_PHONE);

    // When
    act(() => third.answer());

    // Then
    expect(result.current?.input).toBe(byPeople);
  });

  test('given a chart that keeps changing size then it is laid out once, at the size it settles on', () => {
    // Given
    vi.useFakeTimers();
    const { rerender } = renderLayout(BY_WEIGHT_ON_A_PHONE);
    act(() => FakeLayoutWorker.started[0].answer());

    // When
    for (const width of [500, 700, 900]) {
      rerender({ input: { ...BY_WEIGHT_ON_A_PHONE, width } });
      act(() => void vi.advanceTimersByTime(50));
    }
    const settled = { ...BY_WEIGHT_ON_A_PHONE, ...WIDE_CHART };
    rerender({ input: settled });
    act(() => void vi.advanceTimersByTime(1_000));

    // Then
    expect(FakeLayoutWorker.started).toHaveLength(2);
    expect(FakeLayoutWorker.started[1].input).toBe(settled);
  });

  test('given a worker that cannot load then the page lays the circles out itself', async () => {
    // Given
    const { result } = renderLayout(BY_WEIGHT_ON_A_PHONE);

    // When
    act(() => FakeLayoutWorker.started[0].fail());

    // Then
    await waitFor(() => expect(result.current?.circles).toEqual(layoutSwarm(BY_WEIGHT_ON_A_PHONE)));
  });

  test('given a browser that refuses to start a worker then the page lays the circles out itself', async () => {
    // Given
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          throw new Error('Workers are not allowed here');
        }
      }
    );

    // When
    const { result } = renderLayout(BY_WEIGHT_ON_A_PHONE);

    // Then
    await waitFor(() => expect(result.current?.circles).toEqual(layoutSwarm(BY_WEIGHT_ON_A_PHONE)));
  });

  test('given a browser without workers then the page lays the circles out itself', async () => {
    // Given
    vi.stubGlobal('Worker', undefined);

    // When
    const { result } = renderLayout(BY_WEIGHT_ON_A_PHONE);

    // Then
    await waitFor(() => expect(result.current?.circles).toEqual(layoutSwarm(BY_WEIGHT_ON_A_PHONE)));
  });

  test('given the chart leaves the page then its worker ends', () => {
    // Given
    const { unmount } = renderLayout(BY_WEIGHT_ON_A_PHONE);

    // When
    unmount();

    // Then
    expect(FakeLayoutWorker.started[0].ended).toBe(true);
  });
});
