import { describe, expect, test } from 'vitest';
import {
  buildOutcomeMapData,
  canShowCongressionalDistrictImpactCard,
  getDistrictPayloadAvailability,
} from '@/libs/flagship/districtOutcomes';

describe('canShowCongressionalDistrictImpactCard', () => {
  test.each([
    ['us', true],
    ['state/ca', true],
    ['STATE/UT', true],
    ['place/CA-44000', false],
    ['congressional_district/CA-12', false],
  ])('given US region %s then returns %s', (region, expected) => {
    expect(
      canShowCongressionalDistrictImpactCard({
        countryId: 'us',
        reformPolicyId: 'reform-policy',
        baselinePolicyId: 'baseline-policy',
        year: '2026',
        region,
      })
    ).toBe(expected);
  });

  test('given non-US country then returns false', () => {
    expect(
      canShowCongressionalDistrictImpactCard({
        countryId: 'uk',
        reformPolicyId: 'reform-policy',
        baselinePolicyId: 'baseline-policy',
        year: '2026',
        region: 'uk',
      })
    ).toBe(false);
  });
});

describe('buildOutcomeMapData', () => {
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
});

describe('getDistrictPayloadAvailability', () => {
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
