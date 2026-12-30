import { catalogParametersResult } from '@/tests/fixtures/api/publicApi/catalogParametersMocks';
import {
  jsonResponse,
  stubPublicApiFetch,
  type RouteHandler,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_CREATED_AT,
  V2_ECONOMY_REPORT_ID,
  V2_OTHER_REPORT_RUN_ID,
  V2_REFORM_POLICY_ID,
  V2_REPORT_RUN_ID,
  v2BudgetWindowReport,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { reportHouseholdRoutes } from '@/tests/fixtures/api/reportHouseholdRouteMocks';
import {
  ASSOCIATION_IDS,
  errorResponse,
  itemResponse,
  reportItem,
  sharedReportItem,
} from '@/tests/fixtures/api/v2UserMocks';

/**
 * Fixtures for a report page on the API v2 routes that re-runs an
 * out-of-date report by itself when its owner opens it (D1 · 7).
 */

/** The parameter the reform changes: the Child Tax Credit's base amount. */
export const CTC_AMOUNT = 'gov.irs.credits.ctc.amount.base[0].amount';
/** A parameter the current model no longer has. */
export const REMOVED_PARAMETER = 'gov.irs.credits.ctc.refundable.removed_amount';

/** The versions API v2 runs now: newer than the fixtures' runs. */
export const NEW_VERSIONS = { country_package_version: '1.430.0', policyengine_version: '4.20.0' };
export const NEW_VERSIONS_TEXT = 'PolicyEngine.py 4.20.0, policyengine-us 1.430.0';
/** The cover's details of the stored run, after its place and year, on the fixtures' older .py version. */
export const OLD_LINE = 'policyengine.py v. 4.18.11 · Calculated Oct. 29, 2026';
/** The cover's details of the new run. */
export const NEW_LINE = 'policyengine.py v. 4.20.0 · Calculated Nov. 26, 2026';
export const NEW_RUN_ID = 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b';
export const NEW_WINDOW_RUN_ID = 'f2a3b4c5-d6e7-4f8a-9b0c-1d2e3f4a5b6c';
/** A later re-run's run, after NEW_RUN_ID. */
export const SECOND_NEW_RUN_ID = 'a3b4c5d6-e7f8-4a9b-8c0d-2e3f4a5b6c7d';
/** An earlier run of the budget window, which its run history links to. */
export const EARLIER_WINDOW_RUN_ID = 'b4c5d6e7-f8a9-4b0c-9d1e-3f4a5b6c7d8e';

/** The title, and the region's name, of the notice that the results shown are out of date. */
export const OUT_OF_DATE = `A newer model version, policyengine.py v. ${NEW_VERSIONS.policyengine_version}, is available`;
export const RERUN_BUTTON = 'Refresh results';
/**
 * Matches the name of an out-of-date notice under its title above or the
 * ones it had before ("These results are out of date", "A new model
 * version is available"), so a test that a reader sees none fails while
 * any of them shows.
 */
export const ANY_VERSION_NOTICE = /out of date|new(er)? model version/i;
/** The progress card's title while a re-run the page started by itself calculates. */
export const UPDATING_TITLE = 'Updating this report to the latest model version';
/** A manual re-run's progress card title. */
export const RECALCULATING_TITLE = `Recalculating on ${NEW_VERSIONS_TEXT}`;
/** How long a followed run's reads take to see a change: they repeat every 3 seconds. */
export const FOLLOW_TIMEOUT = { timeout: 6000 };

/** The saved report (a `/v2/user-reports` row) of the economy report, which its link names. */
export const ROW_ID = ASSOCIATION_IDS.REPORT;
/** The saved report of the budget window. */
export const WINDOW_ROW_ID = '77777777-7777-4777-8777-777777777777';

export const runsPath = (reportId: string) => `/v2/reports/${reportId}/runs`;
export const savedReportPath = (rowId: string) => `/v2/user-reports/${rowId}`;
const reportPath = (reportId: string) => `/v2/reports/${reportId}`;
const sharedReportPath = (rowId: string) => `/v2/shared-reports/${rowId}`;

/**
 * The reform's policy as API v2 answers it: `missing_parameters` lists the
 * parameters it sets that the current model no longer has (empty when it
 * has them all), or is null when that could not be checked.
 */
export function reformPolicy(missingParameters: string[] | null = []) {
  return {
    id: V2_REFORM_POLICY_ID,
    country_id: 'us',
    tax_benefit_model_id: 'd0000000-0000-4000-8000-000000000001',
    created_at: '2026-10-20T10:00:00Z',
    updated_at: '2026-10-20T10:00:00Z',
    parameter_values: [
      {
        id: 'b0000000-0000-4000-8000-000000000001',
        parameter_id: 'c0000000-0000-4000-8000-000000000001',
        parameter_name: CTC_AMOUNT,
        value: 2500,
        start_date: '2026-01-01T00:00:00Z',
        end_date: null,
      },
    ],
    missing_parameters: missingParameters,
  };
}

/** The reform's policy and the model catalog's parameters. */
export function policyRoutes(
  missingParameters: string[] | null = []
): Record<string, RouteHandler> {
  return {
    [`/v2/policies/${V2_REFORM_POLICY_ID}`]: () =>
      jsonResponse(v2ItemEnvelope(reformPolicy(missingParameters))),
    '/v2/model-catalog/parameters': (url: URL) =>
      jsonResponse({
        status: 'ok',
        message: null,
        result: catalogParametersResult(url.searchParams.getAll('name')),
      }),
  };
}

/** The report at its saved report's current run, on the fixtures' versions: out of date. */
export const outOfDateReport = () => v2EconomyReport({ current_versions: { ...NEW_VERSIONS } });
/** The same report's current run, which failed, also on the fixtures' versions. */
export const failedOutOfDateReport = () =>
  v2EconomyReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'failed',
    result: null,
    run: v2EconomyRun({ status: 'failed', error_message: 'The worker was lost.' }),
  });

const newRun = (overrides: Parameters<typeof v2EconomyRun>[0] = {}) =>
  v2EconomyRun({
    id: NEW_RUN_ID,
    ...NEW_VERSIONS,
    created_at: '2026-11-26T12:00:00Z',
    started_at: '2026-11-26T12:00:00Z',
    completed_at: '2026-11-26T12:00:00Z',
    ...overrides,
  });
/** The report at its new run, still calculating. */
export const pendingNewReport = () =>
  v2EconomyReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'pending',
    result: null,
    run: newRun({ status: 'pending', completed_at: null }),
  });
/** The report at its new run, which succeeded. */
export const succeededNewReport = () =>
  v2EconomyReport({ current_versions: { ...NEW_VERSIONS }, run: newRun() });
/**
 * The report at its new run, which succeeded on the fixtures' older
 * versions (the simulation service's workers ran those): still out of date.
 */
export const outOfDateNewReport = () =>
  v2EconomyReport({ current_versions: { ...NEW_VERSIONS }, run: v2EconomyRun({ id: NEW_RUN_ID }) });

/** The report at a later re-run's run, which succeeded on the new versions; its cover reads NEW_LINE. */
export const secondNewReport = () =>
  v2EconomyReport({
    current_versions: { ...NEW_VERSIONS },
    run: newRun({ id: SECOND_NEW_RUN_ID }),
  });

/** An earlier run of the report, which the run history links to; its cover reads OLD_LINE. */
export const EARLIER_RUN_ID = V2_OTHER_REPORT_RUN_ID;
export const earlierReport = () =>
  v2EconomyReport({
    current_versions: { ...NEW_VERSIONS },
    run: v2EconomyRun({ id: EARLIER_RUN_ID }),
  });

const runList = (reportId: string, kind: 'economy' | 'budget_window', items: unknown[]) =>
  jsonResponse({
    status: 'ok',
    message: null,
    result: { report_id: reportId, kind, items, current_versions: NEW_VERSIONS },
  });

/** An answer the test holds back until it releases it. */
export interface HeldAnswer {
  released: Promise<void>;
  release: () => void;
}

export function holdAnswer(): HeldAnswer {
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  return { released, release };
}

/**
 * A saved report's routes: its shared read, and its owner's read and
 * update, which stores the current run it is sent. A reader who isn't its
 * owner gets no owner's read (`owner: false`). With `failFirstUpdate`, the
 * first update is refused and stores nothing. With `ownerChoosesRun`, both
 * reads say its current run changes only when its owner chooses (an
 * author's or admin's user-report association, a team report, or a
 * reader's copy of one of those).
 */
function savedReportRoutes({
  rowId,
  reportId,
  currentRunId,
  owner = true,
  failFirstUpdate = false,
  ownerChoosesRun,
}: {
  rowId: string;
  reportId: string;
  currentRunId: string | null;
  owner?: boolean;
  failFirstUpdate?: boolean;
  ownerChoosesRun?: boolean;
}): Record<string, RouteHandler> {
  let storedRunId = currentRunId;
  let updatesToRefuse = failFirstUpdate ? 1 : 0;
  const row = () => ({
    report_id: reportId,
    current_run_id: storedRunId,
    legacy_report_id: null,
    ...(ownerChoosesRun === undefined ? {} : { owner_chooses_run: ownerChoosesRun }),
  });
  return {
    // The households on its Household tab, read as a re-run starts: none.
    ...reportHouseholdRoutes({ userReportId: rowId }),
    [sharedReportPath(rowId)]: () =>
      jsonResponse(v2ItemEnvelope(sharedReportItem({ id: rowId, ...row() }))),
    [savedReportPath(rowId)]: async (_url, request) => {
      if (!owner) {
        return errorResponse(404, 'Not found');
      }
      if (request.method === 'PATCH') {
        if (updatesToRefuse > 0) {
          updatesToRefuse -= 1;
          return errorResponse(503, 'The saved report could not be updated.');
        }
        const body = await request.clone().json();
        if ('current_run_id' in body) {
          storedRunId = body.current_run_id;
        }
      }
      return itemResponse(reportItem({ id: rowId, ...row() }));
    },
  };
}

/**
 * An economy report's routes, with its saved report's: its reads by run
 * (the fixtures' run answers `currentRead`), its run list, which names
 * that run as the newest, and its re-run, whose answer (a report, or a
 * Response for an error) may come later. The saved report's current run
 * is the fixtures' run, unless `currentRunId` says otherwise (null: none).
 * `ownerChoosesRun` is the saved report's `owner_chooses_run`; left out,
 * its reads leave it out.
 */
export function reportRoutes({
  currentRead,
  readByRun = {},
  rerun,
  owner,
  currentRunId = V2_REPORT_RUN_ID,
  failFirstUpdate,
  ownerChoosesRun,
}: {
  currentRead: () => unknown;
  readByRun?: Record<string, () => unknown>;
  rerun?: () => unknown;
  owner?: boolean;
  currentRunId?: string | null;
  failFirstUpdate?: boolean;
  ownerChoosesRun?: boolean;
}): Record<string, RouteHandler> {
  const reads: Record<string, () => unknown> = { [V2_REPORT_RUN_ID]: currentRead, ...readByRun };
  return {
    ...savedReportRoutes({
      rowId: ROW_ID,
      reportId: V2_ECONOMY_REPORT_ID,
      currentRunId,
      owner,
      failFirstUpdate,
      ownerChoosesRun,
    }),
    [reportPath(V2_ECONOMY_REPORT_ID)]: async (url) => {
      const runId = url.searchParams.get('run_id');
      const read = runId ? reads[runId] : undefined;
      return read
        ? jsonResponse(v2ItemEnvelope(await read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(V2_ECONOMY_REPORT_ID)]: async (_url, request) => {
      if (request.method !== 'POST') {
        return runList(V2_ECONOMY_REPORT_ID, 'economy', [v2EconomyRun()]);
      }
      if (!rerun) {
        return jsonResponse(v2ErrorBody('Not expected'), 500);
      }
      const answer = await rerun();
      return answer instanceof Response ? answer : jsonResponse(v2ItemEnvelope(answer), 201);
    },
  };
}

/** A finished window's result: each year's budget figures and their totals. */
const windowResult = () => v2FinishedBudgetWindowReport().result;
const WINDOW_YEARS = [2026, 2027, 2028];

/** The budget window its saved report shows, on the fixtures' versions: out of date. */
export const outOfDateWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'succeeded',
    result: windowResult(),
    run: v2BudgetWindowRun({
      status: 'succeeded',
      completed_at: V2_CREATED_AT,
      years: WINDOW_YEARS.map((windowYear) => v2BudgetWindowYear(windowYear)),
    }),
  });

const newWindowRun = (overrides: Parameters<typeof v2BudgetWindowRun>[0] = {}) =>
  v2BudgetWindowRun({
    id: NEW_WINDOW_RUN_ID,
    status: 'succeeded',
    ...NEW_VERSIONS,
    created_at: '2026-11-26T12:00:00Z',
    started_at: '2026-11-26T12:00:00Z',
    completed_at: '2026-11-26T12:00:00Z',
    years: WINDOW_YEARS.map((windowYear) => v2BudgetWindowYear(windowYear, { ...NEW_VERSIONS })),
    ...overrides,
  });
/** An earlier run of the window, which its run history links to. */
export const earlierWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'succeeded',
    result: windowResult(),
    run: v2BudgetWindowRun({
      id: EARLIER_WINDOW_RUN_ID,
      status: 'succeeded',
      completed_at: V2_CREATED_AT,
      years: WINDOW_YEARS.map((windowYear) => v2BudgetWindowYear(windowYear)),
    }),
  });

/** The window at its new run, which succeeded. */
export const newWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'succeeded',
    result: windowResult(),
    run: newWindowRun(),
  });
/** The window at its new run, still calculating. */
export const pendingNewWindow = () =>
  v2BudgetWindowReport({
    current_versions: { ...NEW_VERSIONS },
    status: 'pending',
    run: newWindowRun({
      status: 'pending',
      completed_at: null,
      years: WINDOW_YEARS.map((windowYear) =>
        v2BudgetWindowYear(windowYear, {
          ...NEW_VERSIONS,
          status: 'pending',
          started_at: null,
          completed_at: null,
        })
      ),
    }),
  });

/**
 * A budget window's routes, with its saved report's, whose current run is
 * the window's run in the fixtures: the window read by run, each year read
 * with `year` as an economy report under the window's ID, the window's run
 * list, and its re-run. With `holdNewRunYears`, the years read at the new
 * run are answered only once the test releases them.
 */
export function windowRoutes({
  readByRun,
  rerun,
  holdNewRunYears,
}: {
  readByRun: Record<string, () => ReturnType<typeof v2BudgetWindowReport>>;
  rerun: () => ReturnType<typeof v2BudgetWindowReport>;
  holdNewRunYears?: HeldAnswer;
}): Record<string, RouteHandler> {
  return {
    ...savedReportRoutes({
      rowId: WINDOW_ROW_ID,
      reportId: V2_BUDGET_WINDOW_REPORT_ID,
      currentRunId: V2_BUDGET_WINDOW_RUN_ID,
    }),
    [reportPath(V2_BUDGET_WINDOW_REPORT_ID)]: async (url) => {
      const runId = url.searchParams.get('run_id');
      const year = url.searchParams.get('year');
      if (year) {
        if (runId === NEW_WINDOW_RUN_ID && holdNewRunYears) {
          await holdNewRunYears.released;
        }
        const versions = runId === NEW_WINDOW_RUN_ID ? NEW_VERSIONS : {};
        return jsonResponse(
          v2ItemEnvelope(
            v2EconomyReport({
              id: V2_BUDGET_WINDOW_REPORT_ID,
              year: Number(year),
              current_versions: { ...NEW_VERSIONS },
              run: v2EconomyRun({ ...versions }),
            })
          )
        );
      }
      const read = runId ? readByRun[runId] : undefined;
      return read
        ? jsonResponse(v2ItemEnvelope(read()))
        : jsonResponse(v2ErrorBody('No such run'), 404);
    },
    [runsPath(V2_BUDGET_WINDOW_REPORT_ID)]: async (_url, request) =>
      request.method === 'POST'
        ? jsonResponse(v2ItemEnvelope(rerun()), 201)
        : runList(V2_BUDGET_WINDOW_REPORT_ID, 'budget_window', []),
  };
}

type FetchStub = ReturnType<typeof stubPublicApiFetch>;

/** The requests the stub received with this method, in order. */
export const requestsWithMethod = (fetchStub: FetchStub, method: string) =>
  fetchStub.mock.calls
    .map(([input, init]) =>
      input instanceof Request
        ? input
        : new Request(new URL(String(input), 'http://localhost'), init)
    )
    .filter((request) => request.method === method);

/** The API paths and bodies of the re-run requests the stub received, in order. */
export const rerunRequests = (fetchStub: FetchStub) =>
  Promise.all(
    requestsWithMethod(fetchStub, 'POST')
      .filter((request) => publicApiPathOf(new URL(request.url)).endsWith('/runs'))
      .map(async (request) => ({
        path: publicApiPathOf(new URL(request.url)),
        body: await request.clone().json(),
      }))
  );

/** The bodies of the updates of a saved report, in order. */
export const savedReportUpdates = (fetchStub: FetchStub, rowId: string) =>
  Promise.all(
    requestsWithMethod(fetchStub, 'PATCH')
      .filter((request) => publicApiPathOf(new URL(request.url)) === savedReportPath(rowId))
      .map((request) => request.clone().json())
  );
