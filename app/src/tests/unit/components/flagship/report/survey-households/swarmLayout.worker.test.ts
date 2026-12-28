import { afterEach, describe, expect, test, vi } from 'vitest';
import { layoutSwarm } from '@/components/flagship/report/survey-households/swarmLayout';
import { PHONE_CHART } from '@/tests/fixtures/components/flagship/report/survey-households/householdChartMocks';
import { fewSurveyHouseholds } from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

describe('swarmLayout.worker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    self.onmessage = null;
  });

  test('given a chart’s households then the worker answers with their circles, handing over their memory', async () => {
    // Given
    const households = fewSurveyHouseholds();
    const input = {
      incomes: households.baseline_household_net_income,
      sizes: households.household_weight,
      ...PHONE_CHART,
    };
    const answer = vi.spyOn(self, 'postMessage').mockImplementation(() => {});
    await import('@/components/flagship/report/survey-households/swarmLayout.worker');

    // When
    self.onmessage?.(new MessageEvent('message', { data: input }));

    // Then
    const circles = layoutSwarm(input);
    expect(answer).toHaveBeenCalledExactlyOnceWith(circles, {
      transfer: [circles.x.buffer, circles.y.buffer, circles.radius.buffer],
    });
  });
});
