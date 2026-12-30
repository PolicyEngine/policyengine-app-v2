import type { components } from '@/api/publicApi/schema';
import type { V2HouseholdReportItem } from '@/api/v2HouseholdReports';
import type { V2HouseholdRunCalculationItem } from '@/api/v2HouseholdRunCalculations';
import {
  catalogVariablesEnvelope,
  US_CATALOG_VARIABLES_RESULT,
  VARIABLES_PATH,
} from '@/tests/fixtures/api/publicApi/catalogVariablesMocks';
import { jsonResponse, type RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REPORT_RUN_ID,
  V2_REPORT_YEAR,
  v2EconomyReport,
  v2ErrorBody,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  reportHouseholdLinkItem,
  reportHouseholdRoutes,
  reportHouseholdsPath,
  SAVED_HOUSEHOLDS_PATH,
} from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import { calculationOutput } from '@/tests/fixtures/api/v2HouseholdCalculationMocks';
import {
  householdReportItem,
  runCalculationItem,
  runCalculationPairResponse,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import { householdItem, pageResponse } from '@/tests/fixtures/api/v2UserMocks';
import { outputBlock } from '@/tests/fixtures/components/flagship/publishedReport/publishedReportMocks';
import {
  storedV2Household,
  US_SINGLE_PARENT_CALCULATED_SITUATION,
  US_SINGLE_PARENT_V2_BODY,
} from '@/tests/fixtures/models/household/v2DocumentCodecMocks';
import {
  newerReport,
  OWN_REPORT_ID,
  ownReportItem,
  publicationItem,
  type stubAuthorsApi,
} from '@/tests/fixtures/pages/flagship/publishReportMocks';

/**
 * Fixtures for a published page that shows its report's households: two
 * households on a saved society-wide report, the household report of each at
 * two runs, and the calculations of their charts across earnings.
 */

type Schemas = components['schemas'];
export type CardHousehold = Schemas['CardHouseholdItem'];
export type CardChart = Schemas['CardChartItem'];
type AuthorsApiOptions = NonNullable<Parameters<typeof stubAuthorsApi>[0]>;

export interface TestHousehold {
  /** Its owner's name for it; null when it has none. */
  ownName: string | null;
  /** What the publish page calls it: its own name, or its place in the report's list. */
  shownName: string;
  linkId: string;
  savedHouseholdId: string;
  storedHouseholdId: string;
  reportId: string;
  /** The run that the pages in these tests are published at. */
  runId: string;
  /** The run that a later re-run of the report gave it. */
  newerRunId: string;
  /** The year it is on the report for, when that isn't the report's first. */
  year?: number;
}

export const NAMED_HOUSEHOLD: TestHousehold = {
  ownName: 'Rivera family',
  shownName: 'Rivera family',
  linkId: 'a1000000-0000-4000-8000-000000000001',
  savedHouseholdId: 'a1000000-0000-4000-8000-000000000002',
  storedHouseholdId: 'a1000000-0000-4000-8000-000000000003',
  reportId: 'a1000000-0000-4000-8000-000000000004',
  runId: 'a1000000-0000-4000-8000-000000000005',
  newerRunId: 'a1000000-0000-4000-8000-000000000006',
};
/** The second household on the report's list, which its owner never named. */
export const UNNAMED_HOUSEHOLD: TestHousehold = {
  ownName: null,
  shownName: 'Household 2',
  linkId: 'b2000000-0000-4000-8000-000000000001',
  savedHouseholdId: 'b2000000-0000-4000-8000-000000000002',
  storedHouseholdId: 'b2000000-0000-4000-8000-000000000003',
  reportId: 'b2000000-0000-4000-8000-000000000004',
  runId: 'b2000000-0000-4000-8000-000000000005',
  newerRunId: 'b2000000-0000-4000-8000-000000000006',
};

/** A third household, which its owner never named either. */
export const LATER_UNNAMED_HOUSEHOLD: TestHousehold = {
  ownName: null,
  shownName: 'Household 3',
  linkId: 'c3000000-0000-4000-8000-000000000001',
  savedHouseholdId: 'c3000000-0000-4000-8000-000000000002',
  storedHouseholdId: 'c3000000-0000-4000-8000-000000000003',
  reportId: 'c3000000-0000-4000-8000-000000000004',
  runId: 'c3000000-0000-4000-8000-000000000005',
  newerRunId: 'c3000000-0000-4000-8000-000000000006',
};

const RUN_CREATED_AT = '2026-12-03T10:00:00Z';
const NEWER_RUN_CREATED_AT = '2026-12-20T10:00:00Z';

/** A household's report at one of its two runs, in `status`. */
export function householdReportAt(
  household: TestHousehold,
  runId: string = household.runId,
  status: V2HouseholdReportItem['status'] = 'succeeded'
): V2HouseholdReportItem {
  const item = householdReportItem(status);
  return {
    ...item,
    id: household.reportId,
    household_id: household.storedHouseholdId,
    run: item.run && {
      ...item.run,
      id: runId,
      created_at: runId === household.newerRunId ? NEWER_RUN_CREATED_AT : RUN_CREATED_AT,
    },
  };
}

/** A household as a card names it. */
export const cardHousehold = (
  household: TestHousehold,
  overrides: Partial<CardHousehold> = {}
): CardHousehold => ({
  report_id: household.reportId,
  run_id: household.runId,
  name: household.shownName,
  ...overrides,
});

/** One of the four calculations a chart may draw, by the run it was made of. */
const calculationId = (
  runId: string,
  side: 'baseline' | 'reform',
  variables: readonly string[],
  acrossEarnings: boolean
) => [runId, side, acrossEarnings ? 'across-earnings' : 'at-own-earnings', ...variables].join('.');

/** What the Household tab's own charts are calculated for, at each point. */
const SHARED_VARIABLES = ['household_net_income', 'marginal_tax_rate', 'employment_income'];
const OWN_RATE_VARIABLES = ['marginal_tax_rate', 'employment_income'];

/** A chart of a household's run, by the calculations that `householdsApi` answers for it. */
export function chartOf(runId: string, variable: string): CardChart {
  const variables = SHARED_VARIABLES.includes(variable)
    ? SHARED_VARIABLES
    : [...SHARED_VARIABLES, variable];
  return {
    variable,
    across_earnings: {
      baseline: calculationId(runId, 'baseline', variables, true),
      reform: calculationId(runId, 'reform', variables, true),
    },
    at_own_earnings:
      variable === 'marginal_tax_rate'
        ? {
            baseline: calculationId(runId, 'baseline', OWN_RATE_VARIABLES, false),
            reform: calculationId(runId, 'reform', OWN_RATE_VARIABLES, false),
          }
        : null,
  };
}

const STORED_AXIS_POINTS = 5;
/** Not the maximum that the app would vary these earnings to (200,000), so a chart shows whose it draws. */
export const STORED_AXIS_MAXIMUM = 80000;

/**
 * API v2's reads of a chart's calculations, by their IDs. Each side's are
 * across the earnings of the household's one adult, from 0 to
 * STORED_AXIS_MAXIMUM, except those at the household's own earnings.
 */
export function chartCalculationRoutes(chart: CardChart): Record<string, RouteHandler> {
  const year = String(V2_REPORT_YEAR);
  const pointsOf = (valueAt: (point: number) => number) => ({
    [year]: Array.from({ length: STORED_AXIS_POINTS }, (_, point) => valueAt(point)),
  });
  const calculation = (id: string, side: 'baseline' | 'reform', acrossEarnings: boolean) => {
    const rate = side === 'baseline' ? 0.2 : 0.3;
    const adult = US_SINGLE_PARENT_CALCULATED_SITUATION.people['person-1'];
    // The small US model's SNAP is an amount of the household.
    const household = US_SINGLE_PARENT_CALCULATED_SITUATION.households['household-1'];
    return {
      ...runCalculationItem(side, 'succeeded', {
        axes: acrossEarnings
          ? [
              [
                {
                  name: 'employment_income',
                  period: year,
                  min: 0,
                  max: STORED_AXIS_MAXIMUM,
                  count: STORED_AXIS_POINTS,
                  index: 0,
                },
              ],
            ]
          : null,
      }),
      id,
      result: calculationOutput({
        household: {
          ...US_SINGLE_PARENT_CALCULATED_SITUATION,
          people: {
            ...US_SINGLE_PARENT_CALCULATED_SITUATION.people,
            'person-1': {
              ...adult,
              employment_income: acrossEarnings
                ? pointsOf((point) => (point * STORED_AXIS_MAXIMUM) / (STORED_AXIS_POINTS - 1))
                : adult.employment_income,
              marginal_tax_rate: acrossEarnings
                ? pointsOf((point) => rate + point / 100)
                : { [year]: rate },
            },
          },
          households: {
            'household-1': {
              ...household,
              snap: acrossEarnings ? pointsOf((point) => 3000 - point * 500) : { [year]: 3000 },
            },
          },
        } as never,
      }),
    };
  };
  const routesOf = (sides: CardChart['across_earnings'], acrossEarnings: boolean) =>
    (['baseline', 'reform'] as const).flatMap((side) => {
      const id = sides[side];
      return id
        ? [
            [
              `/v2/household-run-calculations/${id}`,
              () => jsonResponse(v2ItemEnvelope(calculation(id, side, acrossEarnings))),
            ] as const,
          ]
        : [];
    });
  return Object.fromEntries([
    ...routesOf(chart.across_earnings, true),
    ...(chart.at_own_earnings ? routesOf(chart.at_own_earnings, false) : []),
  ]);
}

/** A household's card on a page. */
export const householdBlock = (
  output: string,
  household: TestHousehold,
  overrides: Partial<CardHousehold> = {}
) => outputBlock(output, { household: cardHousehold(household, overrides) });

/** A chart of a household on a page, at the run its cards show unless `runId` says otherwise. */
export const chartBlock = (
  household: TestHousehold,
  variable: string,
  runId: string = household.runId
) =>
  outputBlock('household_earnings_chart', {
    household: cardHousehold(household, { run_id: runId }),
    chart: chartOf(runId, variable),
  });

/** A chart's calculations that a test asked API v2 for. */
export interface CalculationRequest {
  runId: string;
  variables: string[];
  acrossEarnings: boolean;
}

export const calculationsPath = (reportId: string, runId: string) =>
  `/v2/reports/${reportId}/runs/${runId}/household-calculations`;

/** Every variable of the small US model, and the two that the charts start with. */
const VARIABLES = {
  ...US_CATALOG_VARIABLES_RESULT,
  variables: [
    ...US_CATALOG_VARIABLES_RESULT.variables,
    {
      ...US_CATALOG_VARIABLES_RESULT.variables.find(({ name }) => name === 'snap')!,
      id: 'variable-household_net_income',
      name: 'household_net_income',
      label: 'Net income',
    },
  ],
};

/** API v2's reads of one household: its report at the run asked for, and its inputs. */
export function householdReportReads(
  household: TestHousehold,
  statuses: Record<string, V2HouseholdReportItem['status']> = {}
): Record<string, RouteHandler> {
  return {
    [`/v2/reports/${household.reportId}`]: (url) => {
      const runId = url.searchParams.get('run_id') ?? household.runId;
      return jsonResponse(
        v2ItemEnvelope(householdReportAt(household, runId, statuses[runId] ?? 'succeeded'))
      );
    },
    [`/v2/households/${household.storedHouseholdId}`]: () =>
      jsonResponse(
        v2ItemEnvelope({
          ...storedV2Household('us', US_SINGLE_PARENT_V2_BODY.household_data),
          id: household.storedHouseholdId,
        })
      ),
  };
}

interface HouseholdsApiOptions {
  /** The households on the report's Household tab, in its order. */
  households: TestHousehold[];
  /** Whether the report's owner ran its households again since: each one's current run. */
  currentRuns?: 'published' | 'newer';
  /** The state of a run that isn't finished or failed, by its ID. */
  statuses?: Record<string, V2HouseholdReportItem['status']>;
  /** API v2's answer to a request for a chart, in place of finished calculations. */
  answerCalculation?: (request: CalculationRequest) => Response | null | Promise<Response | null>;
  /** Households that the report no longer has, whose reports can still be read. */
  removed?: TestHousehold[];
}

/**
 * API v2's answers about a report's households: the list and its names, each
 * household report at the run asked for, and the calculations of a chart,
 * finished at once. Each request for calculations is kept in `calculated`.
 */
export function householdsApi({
  households,
  currentRuns = 'published',
  statuses = {},
  answerCalculation = () => null,
  removed = [],
}: HouseholdsApiOptions) {
  const calculated: CalculationRequest[] = [];
  const readable = [...households, ...removed];
  const listAt = (runs: 'published' | 'newer') =>
    reportHouseholdRoutes({
      userReportId: OWN_REPORT_ID,
      links: households.map((household) =>
        reportHouseholdLinkItem(OWN_REPORT_ID, {
          id: household.linkId,
          user_household_id: household.savedHouseholdId,
          report_id: household.reportId,
          current_run_id: runs === 'newer' ? household.newerRunId : household.runId,
          household_id: household.storedHouseholdId,
          ...(household.year ? { year: household.year } : {}),
        })
      ),
    });
  const handlers: Record<string, RouteHandler> = {
    ...listAt(currentRuns),
    [SAVED_HOUSEHOLDS_PATH]: () =>
      pageResponse(
        households.map((household) =>
          householdItem({
            id: household.savedHouseholdId,
            household_id: household.storedHouseholdId,
            name: household.ownName,
          })
        )
      ),
    [VARIABLES_PATH]: () => jsonResponse(catalogVariablesEnvelope(VARIABLES)),
  };
  for (const household of readable) {
    Object.assign(handlers, householdReportReads(household, statuses));
    for (const runId of [household.runId, household.newerRunId]) {
      handlers[calculationsPath(household.reportId, runId)] = async (_url, request) => {
        const { variables, axes } = (await request.json()) as {
          variables: string[];
          axes: V2HouseholdRunCalculationItem['axes'];
        };
        const asked = { runId, variables, acrossEarnings: axes !== null };
        calculated.push(asked);
        const side = (name: 'baseline' | 'reform') => ({
          ...runCalculationItem(name, 'succeeded', { variables, axes }),
          id: calculationId(runId, name, variables, axes !== null),
        });
        return (
          (await answerCalculation(asked)) ??
          runCalculationPairResponse(side('baseline'), side('reform'))
        );
      };
    }
  }
  // The page's requests find each route as it is when they are sent.
  const listPath = reportHouseholdsPath(OWN_REPORT_ID);
  let list = handlers[listPath];
  handlers[listPath] = (...request) => list(...request);
  return {
    handlers,
    calculated,
    /** The households run again with their report, in another tab. */
    runHouseholdsAgain: () => {
      list = listAt('newer')[listPath];
    },
    /** Every household taken off the report, in another tab. */
    takeHouseholdsOff: () => {
      list = reportHouseholdRoutes({ userReportId: OWN_REPORT_ID })[listPath];
    },
  };
}

/** API v2's refusal to calculate a chart of a run that another .py version calculated. */
export const OLDER_VERSION_REFUSAL =
  'The report run was calculated on another version; re-run the report first';
export const olderVersionResponse = () => jsonResponse(v2ErrorBody(OLDER_VERSION_REFUSAL), 409);

/** API v2's refusal of a page with a household that isn't on its report. */
export const notOnReportResponse = (household: TestHousehold) =>
  jsonResponse(
    v2ErrorBody(`Household report ${household.reportId} isn't on this saved report`),
    404
  );

/** A report that isn't published, with these households on it. */
export function reportWithHouseholds(options: HouseholdsApiOptions) {
  const { handlers, ...api } = householdsApi(options);
  const page = {
    reports: [v2EconomyReport(), newerReport()],
    handlers,
  } satisfies AuthorsApiOptions;
  return { page, ...api };
}

/** The same report, published with `content`; `newerRun` says it has been run again since. */
export function publishedWithHouseholds(
  options: HouseholdsApiOptions & {
    content: Schemas['PublicationItem']['content'];
    newerRun?: boolean;
    /** The PolicyEngine.py version that calculated the report's newer run. */
    newerRunVersion?: string;
  }
) {
  const { handlers, ...api } = householdsApi(options);
  const newer = newerReport();
  if (options.newerRunVersion) {
    newer.run!.policyengine_version = options.newerRunVersion;
  }
  const page = {
    publication: publicationItem({ content: options.content }),
    ownReport: ownReportItem({
      report_id: V2_ECONOMY_REPORT_ID,
      current_run_id: options.newerRun ? V2_OTHER_REPORT_RUN_ID : V2_REPORT_RUN_ID,
    }),
    reports: [v2EconomyReport(), newer],
    handlers,
  } satisfies AuthorsApiOptions;
  return { page, ...api };
}

/**
 * A household report of one of these households, with nothing of a
 * society-wide report: published with `content`, or not published yet.
 */
export function householdReportToPublish(
  household: TestHousehold,
  {
    content,
    currentRuns = 'published',
    answerCalculation,
  }: Pick<HouseholdsApiOptions, 'currentRuns' | 'answerCalculation'> & {
    content?: Schemas['PublicationItem']['content'];
  } = {}
) {
  const { handlers, calculated } = householdsApi({
    households: [],
    removed: [household],
    answerCalculation,
  });
  const page = {
    publication: content
      ? publicationItem({
          content,
          versions: [{ ...publicationItem().versions[0], run_id: household.runId }],
        })
      : null,
    ownReport: ownReportItem({
      report_id: household.reportId,
      current_run_id: currentRuns === 'newer' ? household.newerRunId : household.runId,
    }),
    handlers,
  } satisfies AuthorsApiOptions;
  return { page, calculated };
}
