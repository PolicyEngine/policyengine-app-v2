import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import { jsonResponse } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import {
  DISTRICTS,
  STATE_CODES,
} from '@/tests/fixtures/components/flagship/report/survey-households/districtMapMocks';
import {
  stateReportIdOf,
  stateRunIdOf,
  US_NATIONWIDE_REPORT_ID,
  US_NATIONWIDE_RUN_ID,
  US_REPORT_YEAR,
} from '@/tests/fixtures/hooks/useV2StateDistrictRunsMocks';
import sampledHouseholds from './sampledHouseholds.json';

/** The households of the national dataset, `populace_us_2024`: one row each in a nationwide report's answer. */
export const NATIONAL_HOUSEHOLD_COUNT = 57_240;

/**
 * A few households with a value of every kind the page tells apart: a gain
 * and a loss of each size, no change, a negative net income, a household
 * that represents nobody, and an at-large district.
 */
export const FEW_HOUSEHOLDS = {
  gainsALot: 0,
  gainsALittle: 1,
  noChange: 2,
  losesALittle: 3,
  losesALot: 4,
  negativeIncome: 5,
  representsNobody: 6,
} as const;

export function fewSurveyHouseholds(
  overrides: Partial<V2SurveyHouseholds> = {}
): V2SurveyHouseholds {
  return {
    report_id: US_NATIONWIDE_REPORT_ID,
    run_id: US_NATIONWIDE_RUN_ID,
    year: US_REPORT_YEAR,
    household_count: 7,
    household_weight: [2_400.4, 1_000, 500, 800, 1_200, 0.3, 0],
    household_count_people: [4, 1, 2, 3, 7, 1, 5],
    // California 12, New York 3, Alaska (at large), DC (a delegate), Texas 7, Florida 28, Washington 7
    congressional_district_geoid: [612, 3603, 200, 1198, 4807, 1228, 5307],
    household_income_decile: [1, 5, 10, 7, 3, -1, 8],
    baseline_household_net_income: [20_000.4, 60_000, 400_000, 120_000, 45_000, -5_000, 150_000],
    reform_household_net_income: [22_000.6, 61_000, 400_000, 119_000, 40_000, -5_000, 150_000],
    ...overrides,
  };
}

/** A Montana report's region, and its state's code as the hex map writes it. */
export const MONTANA_REGION = 'state/mt';
export const MONTANA_CODE = STATE_CODES.montana;

/** The colours a state report's charts offer, in the order "Color" lists them: none by state. */
export const STATE_REPORT_COLOUR_LABELS = [
  'Change in net income',
  'Income decile',
  'People in the household',
];

/** The households of Montana's first district in `montanaSurveyHouseholds`; the others are in its second. */
export const MONTANA_FIRST_DISTRICT_HOUSEHOLDS = [0, 2, 4, 6] as const;

/**
 * A Montana report's households, as API v2 answers a state report's run:
 * every one in one of Montana's two districts.
 */
export function montanaSurveyHouseholds(): V2SurveyHouseholds {
  return fewSurveyHouseholds({
    report_id: stateReportIdOf(MONTANA_REGION),
    run_id: stateRunIdOf(MONTANA_REGION),
    congressional_district_geoid: Array.from({ length: 7 }, (_, household) =>
      (MONTANA_FIRST_DISTRICT_HOUSEHOLDS as readonly number[]).includes(household)
        ? DISTRICTS.montana1
        : DISTRICTS.montana2
    ),
  });
}

/** The route's path, for a stub of API v2. */
export const surveyHouseholdsPath = (reportId = US_NATIONWIDE_REPORT_ID) =>
  `/v2/reports/${reportId}/survey-households`;

/** The route's answer. */
export const surveyHouseholdsEnvelope = (households = fewSurveyHouseholds()) => ({
  status: 'ok',
  message: null,
  result: households,
});

/** The route's refusal, which names its reason with a code. */
export const surveyHouseholdsRefusal = (message: string, code?: string) => ({
  status: 'error',
  message,
  ...(code ? { code } : {}),
});

/** API v2's survey-households route, with the requests it was sent: `answer` answers each. */
export function fakeSurveyHouseholdsApi(
  answer: (url: URL) => Response | Promise<Response> = () =>
    jsonResponse(surveyHouseholdsEnvelope())
) {
  const requests: URL[] = [];
  return {
    fetch: async (request: Request) => {
      const url = new URL(request.url);
      if (!publicApiPathOf(url).endsWith('/survey-households')) {
        return jsonResponse({ status: 'error', message: `No stub for ${url.pathname}` }, 404);
      }
      requests.push(url);
      return answer(url);
    },
    requests: () => requests,
  };
}

/** The same numbers in the same order on every run: a linear congruential generator from 0 up to 1. */
function repeatableRandom(): () => number {
  let state = 1;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

/**
 * As many households as the national dataset has, built from a published
 * sample of it: `data/households_sample.json` in PolicyEngine/policyengine-30s
 * (MIT licence), at commit aae18c9e753a92cbcfdde5fb8ec41f869545ee29. The
 * sample's 6,976 different households are repeated until there are enough,
 * each repeat with a net income up to 10% away and a smaller weight, since
 * most of the dataset's households have a small one. The sample gives each
 * household's children and not its people: every household gets one adult or
 * two here.
 */
export function nationalSurveyHouseholds(count = NATIONAL_HOUSEHOLD_COUNT): V2SurveyHouseholds {
  const sampleSize = sampledHouseholds.household_weight.length;
  const random = repeatableRandom();
  const households = fewSurveyHouseholds({
    household_count: count,
    household_weight: [],
    household_count_people: [],
    congressional_district_geoid: [],
    household_income_decile: [],
    baseline_household_net_income: [],
    reform_household_net_income: [],
  });
  for (let index = 0; index < count; index += 1) {
    const sampled = index % sampleSize;
    const isRepeat = index >= sampleSize;
    const incomeFactor = isRepeat ? 0.9 + 0.2 * random() : 1;
    const weightFactor = isRepeat ? random() ** 2.5 : 1;
    const netIncome = sampledHouseholds.baseline_household_net_income[sampled] * incomeFactor;
    households.household_weight.push(sampledHouseholds.household_weight[sampled] * weightFactor);
    households.household_count_people.push(sampledHouseholds.children[sampled] + 1 + (index % 2));
    households.congressional_district_geoid.push(
      sampledHouseholds.congressional_district_geoid[sampled]
    );
    households.household_income_decile.push(sampledHouseholds.household_income_decile[sampled]);
    households.baseline_household_net_income.push(netIncome);
    households.reform_household_net_income.push(
      netIncome + sampledHouseholds.net_income_change[sampled]
    );
  }
  return households;
}
