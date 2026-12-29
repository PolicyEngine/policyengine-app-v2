import { afterEach, describe, expect, test, vi } from 'vitest';
import {
  districtCells,
  layoutDistricts,
} from '@/components/flagship/report/survey-households/districtLayout';
import { hexMapFile } from '@/tests/fixtures/components/flagship/report/survey-households/districtMapMocks';
import { fewSurveyHouseholds } from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';

describe('districtLayout.worker', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    self.onmessage = null;
  });

  test('given a chart’s households and cells then the worker answers with their circles, handing over their memory', async () => {
    // Given
    const households = fewSurveyHouseholds();
    const input = {
      cells: districtCells(hexMapFile()).cells,
      districts: households.congressional_district_geoid,
      sizes: households.household_weight,
    };
    const answer = vi.spyOn(self, 'postMessage').mockImplementation(() => {});
    await import('@/components/flagship/report/survey-households/districtLayout.worker');

    // When
    self.onmessage?.(new MessageEvent('message', { data: input }));

    // Then
    const circles = layoutDistricts(input);
    expect(answer).toHaveBeenCalledExactlyOnceWith(circles, {
      transfer: [circles.x.buffer, circles.y.buffer, circles.radius.buffer],
    });
  });
});
