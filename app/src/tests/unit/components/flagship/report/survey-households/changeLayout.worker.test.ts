import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  layoutChanges,
  percentAxis,
} from '@/components/flagship/report/survey-households/changeLayout';
import { householdChanges } from '@/components/flagship/report/survey-households/householdValues';
import { fewSurveyHouseholds } from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

describe('changeLayout.worker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    self.onmessage = null;
  });

  test('given a chart’s households then the worker answers with their circles, handing over their memory', async () => {
    // Given
    const households = fewSurveyHouseholds();
    const changes = householdChanges(households);
    const input = {
      ...changes,
      axis: percentAxis(changes),
      sizes: households.household_weight,
      width: 1_000,
      height: 500,
    };
    const answer = vi.spyOn(self, 'postMessage').mockImplementation(() => {});
    await import('@/components/flagship/report/survey-households/changeLayout.worker');

    // When
    self.onmessage?.(new MessageEvent('message', { data: input }));

    // Then
    const circles = layoutChanges(input);
    expect(answer).toHaveBeenCalledExactlyOnceWith(circles, {
      transfer: [circles.x.buffer, circles.y.buffer, circles.radius.buffer],
    });
  });
});
