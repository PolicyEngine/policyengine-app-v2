import { describe, expect, test } from 'vitest';
import {
  buildOutcomeMapData,
  getDistrictPayloadAvailability,
} from '@/pages/report-output/SocietyWideOverview';

describe('SocietyWideOverview district payload helpers', () => {
  test('buildOutcomeMapData reads winner shares from the district payload and tracks gaps', () => {
    const labelLookup = new Map([
      ['AL-01', "Alabama's 1st congressional district"],
      ['AL-02', "Alabama's 2nd congressional district"],
    ]);

    const result = buildOutcomeMapData(
      [{ district: 'AL-01', winner_percentage: 0.6 }, { district: 'AL-02' }],
      'winner',
      labelLookup
    );

    expect(result.points).toEqual([
      {
        geoId: 'AL-01',
        label: "Alabama's 1st congressional district",
        value: 0.6,
      },
    ]);
    expect(result.missingCount).toBe(1);
  });

  test('getDistrictPayloadAvailability tracks coverage and each outcome metric separately', () => {
    const labelLookup = new Map([
      ['AL-01', "Alabama's 1st congressional district"],
      ['AL-02', "Alabama's 2nd congressional district"],
    ]);

    expect(
      getDistrictPayloadAvailability(
        [
          { district: 'AL-01', winner_percentage: 0.6, loser_percentage: 0.2 },
          { district: 'AL-02', winner_percentage: 0.5 },
        ],
        labelLookup,
        null
      )
    ).toEqual({
      expectedDistrictIds: ['AL-01', 'AL-02'],
      hasCompleteCoverage: true,
      hasCompleteWinnerData: true,
      hasCompleteLoserData: false,
    });

    expect(
      getDistrictPayloadAvailability(
        [{ district: 'AL-01', winner_percentage: 0.6, loser_percentage: 0.2 }],
        labelLookup,
        null
      )
    ).toEqual({
      expectedDistrictIds: ['AL-01', 'AL-02'],
      hasCompleteCoverage: false,
      hasCompleteWinnerData: false,
      hasCompleteLoserData: false,
    });
  });
});
