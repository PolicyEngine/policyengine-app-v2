import {
  dynamicParametersBody,
  US_DYNAMIC_PARAMETERS_RESULT,
} from '@/tests/fixtures/api/publicApi/catalogDynamicParametersMocks';
import { jsonResponse, type RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REFORM_POLICY_ID,
  V2_REFORM_SIMULATION_ID,
  V2_REPORT_RUN_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { reportHouseholdRoutes } from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import { V2_DYNAMIC_ID, v2DynamicItem } from '@/tests/fixtures/api/savedDynamicMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  pageResponse,
  policyItem,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  catalogWithCtc,
  reportPath,
  sharedReportPath,
  V2_REFORM_POLICY,
  V2_REPORT_PAGE_ROUTES,
} from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';
import type { UserReportHouseholdItem } from '@/types/v2User';

/**
 * Fixtures for a saved report its owner changes on the API v2 routes: one
 * user-report association that names a base report, and the base report the
 * change makes.
 */

/** The owner's user-report association: the ID in the report's link. */
export const CHANGED_ROW_ID = ASSOCIATION_IDS.REPORT;
export const CHANGED_REPORT_NAME = 'CTC to $3,600';
/** The saved reform the report was run from. */
export const CHANGED_REFORM_ID = ASSOCIATION_IDS.REFORM;
/** The base report the changed settings have, its run and its reform's policy. */
export const CHANGED_BASE_REPORT_ID = 'c0c1c2c3-c4c5-4c6c-8c7c-c8c9cacbcccd';
export const CHANGED_RUN_ID = 'd0d1d2d3-d4d5-4d6d-8d7d-d8d9dadbdcdd';
export const CHANGED_POLICY_ID = 'e0e1e2e3-e4e5-4e6e-8e7e-e8e9eaebeced';
/** The credit's value the owner types. */
export const CHANGED_VALUE = 3000;

export const SAVED_REPORTS_PATH = '/v2/user-reports';
export const CHANGED_ROW_PATH = `${SAVED_REPORTS_PATH}/${CHANGED_ROW_ID}`;
export const CHANGED_REFORM_PATH = `/v2/user-policies/${CHANGED_REFORM_ID}`;

/** Why the earlier report's run failed, with `failed`. */
export const EARLIER_RUN_FAILURE = 'The simulation ran out of memory';

/**
 * The report before the change: its two sides ran with a dynamic when
 * `withDynamic`, its run failed when `failed`, and it is a budget window
 * of `windowYears` years when that is more than one.
 */
function earlierReport({
  withDynamic,
  failed,
  windowYears,
}: {
  withDynamic: boolean;
  failed: boolean;
  windowYears: number;
}) {
  if (windowYears > 1) {
    const runStatus = failed ? 'failed' : 'running';
    const failure = failed ? EARLIER_RUN_FAILURE : null;
    return v2BudgetWindowReport({
      id: V2_ECONOMY_REPORT_ID,
      budget_window_size: windowYears,
      status: runStatus,
      run: v2BudgetWindowRun({
        id: V2_REPORT_RUN_ID,
        status: runStatus,
        error_message: failure,
        years: Array.from({ length: windowYears }, (_, index) =>
          v2BudgetWindowYear(2026 + index, { status: runStatus, error_message: failure })
        ),
      }),
    });
  }
  return v2EconomyReport({
    ...(withDynamic && {
      baseline_simulation: v2Simulation({ dynamic_id: V2_DYNAMIC_ID }),
      reform_simulation: v2Simulation({
        id: V2_REFORM_SIMULATION_ID,
        policy_id: V2_REFORM_POLICY_ID,
        dynamic_id: V2_DYNAMIC_ID,
      }),
    }),
    ...(failed && {
      status: 'failed' as const,
      result: null,
      run: v2EconomyRun({ status: 'failed', error_message: EARLIER_RUN_FAILURE }),
    }),
  });
}

interface SubmittedReport {
  kind: 'economy' | 'budget_window';
  year: number;
  region_code: string;
  budget_window_size?: number;
}

/** The base report API v2 answers for what the app submitted, at its new run. */
function changedReport(submitted: SubmittedReport, calculating: boolean) {
  const reformSimulation = v2Simulation({
    id: 'f0f1f2f3-f4f5-4f6f-8f7f-f8f9fafbfcfd',
    policy_id: CHANGED_POLICY_ID,
  });
  if (submitted.kind === 'budget_window') {
    return v2BudgetWindowReport({
      id: CHANGED_BASE_REPORT_ID,
      year: submitted.year,
      region_code: submitted.region_code,
      budget_window_size: submitted.budget_window_size,
      reform_simulation: reformSimulation,
      run: v2BudgetWindowRun({ id: CHANGED_RUN_ID }),
    });
  }
  return v2EconomyReport({
    id: CHANGED_BASE_REPORT_ID,
    year: submitted.year,
    region_code: submitted.region_code,
    reform_simulation: reformSimulation,
    ...(calculating
      ? {
          status: 'running',
          run: v2EconomyRun({ id: CHANGED_RUN_ID, status: 'running', completed_at: null }),
          result: null,
        }
      : { run: v2EconomyRun({ id: CHANGED_RUN_ID }) }),
  });
}

/** What the owner's writes sent, by what they wrote. */
export interface SentWrites {
  submissions: SubmittedReport[];
  rowPatches: Record<string, unknown>[];
  reformPatches: Record<string, unknown>[];
}

/**
 * The routes of a saved report its owner can change: every write is kept
 * in `writes`, and the association answers what it was last changed to.
 * With `alreadyChanged` it names the changed base report from the start,
 * as after an earlier change. A POST to `/v2/user-reports` answers an
 * error, which no change of the same report may send.
 */
export function changeableReportRoutes({
  writes = { submissions: [], rowPatches: [], reformPatches: [] },
  alreadyChanged = false,
  owner = true,
  withDynamic = false,
  failed = false,
  windowYears = 1,
  calculating = false,
  failSubmission = false,
  households = [],
}: {
  writes?: SentWrites;
  alreadyChanged?: boolean;
  owner?: boolean;
  withDynamic?: boolean;
  failed?: boolean;
  windowYears?: number;
  calculating?: boolean;
  failSubmission?: boolean;
  households?: UserReportHouseholdItem[];
} = {}): Record<string, RouteHandler> {
  const changedPolicy = {
    ...V2_REFORM_POLICY,
    id: CHANGED_POLICY_ID,
    parameter_values: V2_REFORM_POLICY.parameter_values.map((parameterValue) => ({
      ...parameterValue,
      value: CHANGED_VALUE,
    })),
  };
  let row = {
    report_id: alreadyChanged ? CHANGED_BASE_REPORT_ID : V2_ECONOMY_REPORT_ID,
    current_run_id: alreadyChanged ? CHANGED_RUN_ID : V2_REPORT_RUN_ID,
    legacy_report_id: null,
    name: CHANGED_REPORT_NAME,
  };
  const ownRow = () => reportItem({ ...row, user_policy_id: CHANGED_REFORM_ID });
  const lastSubmitted = (): SubmittedReport =>
    writes.submissions.at(-1) ?? { kind: 'economy', year: 2026, region_code: 'state/ca' };
  /** A base report answers only its own run. */
  const readAtRun =
    (runId: string, read: () => unknown): RouteHandler =>
    (url) =>
      [null, runId].includes(url.searchParams.get('run_id'))
        ? jsonResponse(v2ItemEnvelope(read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
  return {
    ...V2_REPORT_PAGE_ROUTES,
    ...reportHouseholdRoutes({ userReportId: CHANGED_ROW_ID, links: households }),
    '/v2/model-catalog/parameters': catalogWithCtc,
    '/v2/model-catalog/dynamic-parameters': () =>
      jsonResponse(dynamicParametersBody(US_DYNAMIC_PARAMETERS_RESULT)),
    [`/v2/dynamics/${V2_DYNAMIC_ID}`]: () =>
      jsonResponse(v2ItemEnvelope(v2DynamicItem(V2_DYNAMIC_ID))),
    '/v2/policies': () => jsonResponse(v2ItemEnvelope(changedPolicy), 201),
    [`/v2/policies/${CHANGED_POLICY_ID}`]: () => jsonResponse(v2ItemEnvelope(changedPolicy)),
    '/v2/user-policies': () =>
      pageResponse([
        policyItem({
          id: CHANGED_REFORM_ID,
          policy_id: V2_REFORM_POLICY_ID,
          legacy_policy_id: null,
          name: CHANGED_REPORT_NAME,
          provenance: { source: 'manual', ref: null, confidence: null },
        }),
      ]),
    [CHANGED_REFORM_PATH]: async (_url, request) => {
      const body = await request.clone().json();
      writes.reformPatches.push(body);
      return itemResponse(
        policyItem({
          id: CHANGED_REFORM_ID,
          legacy_policy_id: null,
          name: CHANGED_REPORT_NAME,
          provenance: { source: 'manual', ref: null, confidence: null },
          ...body,
        })
      );
    },
    '/v2/reports': async (_url, request) => {
      if (failSubmission) {
        return errorResponse(503, 'The simulation service is unavailable.');
      }
      writes.submissions.push(await request.clone().json());
      return jsonResponse(v2ItemEnvelope(changedReport(lastSubmitted(), true)), 202);
    },
    [reportPath(V2_ECONOMY_REPORT_ID)]: readAtRun(V2_REPORT_RUN_ID, () =>
      earlierReport({ withDynamic, failed, windowYears })
    ),
    [reportPath(CHANGED_BASE_REPORT_ID)]: readAtRun(CHANGED_RUN_ID, () =>
      changedReport(lastSubmitted(), calculating)
    ),
    [sharedReportPath(CHANGED_ROW_ID)]: () =>
      jsonResponse(v2ItemEnvelope(sharedReportItem({ ...row }))),
    [SAVED_REPORTS_PATH]: (_url, request) =>
      request.method === 'GET'
        ? pageResponse(owner ? [ownRow()] : [])
        : errorResponse(500, 'No user-report association may be made.'),
    [CHANGED_ROW_PATH]: async (_url, request) => {
      if (!owner) {
        return errorResponse(404, 'Not found');
      }
      if (request.method === 'PATCH') {
        const body = await request.clone().json();
        writes.rowPatches.push(body);
        if (body.report_id === null || body.legacy_report_id === null) {
          // As API v2 answers either reference sent as null.
          return errorResponse(422, 'Invalid API v2 request');
        }
        row = { ...row, ...body };
      }
      return itemResponse(ownRow());
    },
  };
}
