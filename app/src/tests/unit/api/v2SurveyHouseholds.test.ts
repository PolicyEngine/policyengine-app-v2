import { afterEach, describe, expect, test, vi } from 'vitest';
import { fetchV2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import {
  jsonResponse,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  fewSurveyHouseholds,
  surveyHouseholdsEnvelope,
  surveyHouseholdsPath,
  surveyHouseholdsRefusal,
} from '@/tests/fixtures/components/flagship/report/survey-households/surveyHouseholdsMocks';
import {
  US_NATIONWIDE_REPORT_ID,
  US_NATIONWIDE_RUN_ID,
  US_REPORT_YEAR,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';

const PATH = surveyHouseholdsPath();

const readHouseholds = (year?: number) =>
  fetchV2SurveyHouseholds('us', US_NATIONWIDE_REPORT_ID, { runId: US_NATIONWIDE_RUN_ID, year });

describe('fetchV2SurveyHouseholds', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('given a report and its run then it answers that run’s households', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [PATH]: () => jsonResponse(surveyHouseholdsEnvelope()),
    });

    // When
    const households = await readHouseholds();

    // Then
    expect(households).toEqual(fewSurveyHouseholds());
    const [request] = requestsTo(fetchStub, PATH);
    expect(Object.fromEntries(request.searchParams)).toEqual({
      country_id: 'us',
      run_id: US_NATIONWIDE_RUN_ID,
    });
  });

  test('given a budget window’s year then the request names the year', async () => {
    // Given
    const fetchStub = stubPublicApiFetch({
      [PATH]: () => jsonResponse(surveyHouseholdsEnvelope()),
    });

    // When
    await readHouseholds(US_REPORT_YEAR);

    // Then
    const [request] = requestsTo(fetchStub, PATH);
    expect(request.searchParams.get('year')).toBe(String(US_REPORT_YEAR));
  });

  test.each([
    'household_weight',
    'household_count_people',
    'congressional_district_geoid',
    'household_income_decile',
    'baseline_household_net_income',
    'reform_household_net_income',
  ] as const)(
    'given a %s list without a value for every household then it fails, naming the list',
    async (list) => {
      // Given
      const households = fewSurveyHouseholds();
      stubPublicApiFetch({
        [PATH]: () =>
          jsonResponse(
            surveyHouseholdsEnvelope(fewSurveyHouseholds({ [list]: households[list].slice(1) }))
          ),
      });

      // Then
      await expect(readHouseholds()).rejects.toThrow(
        `API v2 answered 6 values of ${list} for 7 households.`
      );
    }
  );

  test('given a refusal then it fails with the status, the code and the message', async () => {
    // Given
    stubPublicApiFetch({
      [PATH]: () =>
        jsonResponse(
          surveyHouseholdsRefusal('The file no longer exists', 'simulation_output_gone'),
          410
        ),
    });

    // Then
    await expect(readHouseholds()).rejects.toMatchObject({
      status: 410,
      code: 'simulation_output_gone',
      message: 'The file no longer exists',
    });
  });
});
