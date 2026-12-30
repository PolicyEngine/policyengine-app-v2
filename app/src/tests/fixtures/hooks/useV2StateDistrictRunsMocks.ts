import { vi } from 'vitest';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import {
  V2_REFORM_POLICY_ID,
  V2_REFORM_SIMULATION_ID,
  v2EconomyReport,
  v2EconomyRun,
  v2ErrorBody,
  v2ItemEnvelope,
  v2Simulation,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { ALL_US_STATE_CODES } from '@/tests/fixtures/contexts/congressional-district/congressionalDistrictMocks';
import { stateDistricts, stateResult } from '@/tests/fixtures/hooks/useStateDistrictRunsMocks';
import { createMockSocietyWideOutput } from '@/tests/fixtures/pages/reportOutputMocks';
import type { USCongressionalDistrictBreakdownItem } from '@/types/metadata/ReportOutputSocietyWideByCongressionalDistrict';

/** The versions API v2 runs now, which the nationwide run used. */
export const US_CURRENT_VERSIONS = {
  country_package_version: '1.430.0',
  policyengine_version: '6.20.5',
};

/** An older release's versions, which a nationwide run may have used. */
export const US_OLDER_VERSIONS = {
  country_package_version: '1.420.0',
  policyengine_version: '6.17.1',
};

/** A newer release's versions, which API v2 moved to after the page read the nationwide report. */
export const US_NEWER_VERSIONS = {
  country_package_version: '1.440.0',
  policyengine_version: '6.22.2',
};

export const US_NATIONWIDE_REPORT_ID = '9a0b1c2d-3e4f-4a5b-8c6d-7e8f9a0b1c2d';
export const US_NATIONWIDE_RUN_ID = 'a0b1c2d3-e4f5-4a6b-9c7d-8e9f0a1b2c3d';
export const US_REPORT_DYNAMIC_ID = 'b1c2d3e4-f5a6-4b7c-8d9e-9f0a1b2c3d4e';
export const US_REPORT_YEAR = 2026;

/** A US nationwide result: no districts, since the simulation service calculates none for one. */
export const V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS = createMockSocietyWideOutput({
  congressional_district_impact: null,
});

/**
 * A US nationwide report whose run succeeded on the versions API v2 runs
 * now, compared with current law, with one dynamic on both sides.
 */
export function usNationwideReport(
  overrides: Partial<V2EconomyReportItem> = {}
): V2EconomyReportItem {
  return v2EconomyReport({
    id: US_NATIONWIDE_REPORT_ID,
    country_id: 'us',
    region_code: 'us',
    year: US_REPORT_YEAR,
    current_versions: { ...US_CURRENT_VERSIONS },
    baseline_simulation: v2Simulation({ dynamic_id: US_REPORT_DYNAMIC_ID }),
    reform_simulation: v2Simulation({
      id: V2_REFORM_SIMULATION_ID,
      policy_id: V2_REFORM_POLICY_ID,
      dynamic_id: US_REPORT_DYNAMIC_ID,
    }),
    run: v2EconomyRun({ id: US_NATIONWIDE_RUN_ID, ...US_CURRENT_VERSIONS }),
    result: V2_NATIONWIDE_OUTPUT_WITHOUT_DISTRICTS as unknown as V2EconomyReportItem['result'],
    ...overrides,
  });
}

/** The nationwide report read on an older release: its run used older versions than API v2 runs now. */
export function olderUsNationwideReport(): V2EconomyReportItem {
  return usNationwideReport({
    run: v2EconomyRun({ id: US_NATIONWIDE_RUN_ID, ...US_OLDER_VERSIONS }),
  });
}

/** A state report's ID, made from its state's code (`state/ca`). */
export const stateReportIdOf = (state: string) => `state-report-${state.slice('state/'.length)}`;

/** The ID of a state report's run started by its nth create request (from 0). */
export const stateRunIdOf = (state: string, attempt = 0) =>
  `state-run-${state.slice('state/'.length)}-${attempt}`;

/** How a state report's run stands when API v2 answers it. */
export interface StateAnswer {
  status?: 'pending' | 'running' | 'succeeded' | 'failed';
  versions?: typeof US_CURRENT_VERSIONS;
  /** A succeeded run's districts; null for a result without any. */
  districts?: USCongressionalDistrictBreakdownItem[] | null;
  /** A raw succeeded result for answers the district builder cannot represent. */
  result?: V2EconomyReportItem['result'];
  errorMessage?: string;
}

/** API v2 unable to create a state's report, for example while it is unavailable. */
export const REFUSED = 'refused' as const;
export const REFUSAL_MESSAGE = 'API v2 is unavailable.';

/** A state's report as API v2 answers it, at the run its nth create request started. */
export function stateReportAnswer(
  state: string,
  attempt: number,
  {
    status = 'succeeded',
    versions = US_CURRENT_VERSIONS,
    districts = stateDistricts(state),
    result = stateResult(state, districts) as unknown as V2EconomyReportItem['result'],
    errorMessage,
  }: StateAnswer = {}
): V2EconomyReportItem {
  const calculating = status === 'pending' || status === 'running';
  return usNationwideReport({
    id: stateReportIdOf(state),
    region_code: state,
    status,
    run: v2EconomyRun({
      id: stateRunIdOf(state, attempt),
      status,
      ...versions,
      error_message: errorMessage ?? null,
      created_at: new Date().toISOString(),
      completed_at: calculating ? null : new Date().toISOString(),
    }),
    result: status === 'succeeded' ? result : null,
  });
}

export interface FakeV2StateApiOptions {
  /** A state's answer to its nth create request (from 0); its districts at once when not given. */
  create?: (state: string, attempt: number) => StateAnswer | typeof REFUSED;
  /** A state's answer to the nth read of its run (from 0); the create's answer when not given. */
  read?: (state: string, readIndex: number) => StateAnswer;
  /** How long each answer takes, in ms; 1 when not given. */
  delayMs?: number;
}

export interface FakeV2StateApi {
  fetch: (request: Request) => Promise<Response>;
  /** Each create request's body, in the order sent. */
  creates: () => Array<Record<string, unknown>>;
  /** The state each create request named, in the order sent. */
  createdStates: () => string[];
  /** The runs read, by ID, in the order read. */
  readRuns: () => string[];
  /** The most requests in flight at once. */
  maxInFlight: () => number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/**
 * API v2's report routes for a nationwide report's state reports, as the
 * reader's client reaches them: `POST /v2/reports` answers a state's
 * report at its run, and `GET /v2/reports/{id}` answers it again at the
 * run named. Each answer waits a moment, so requests overlap.
 */
export function fakeV2StateApi(options: FakeV2StateApiOptions = {}): FakeV2StateApi {
  const creates: Array<Record<string, unknown>> = [];
  const readRuns: string[] = [];
  const createCounts = new Map<string, number>();
  const readCounts = new Map<string, number>();
  const lastAnswers = new Map<string, StateAnswer>();
  const statesByReportId = new Map(
    ALL_US_STATE_CODES.map((state) => [stateReportIdOf(state), state])
  );
  let inFlight = 0;
  let maxInFlight = 0;

  const answer = async (request: Request): Promise<Response> => {
    const path = publicApiPathOf(request.url);
    if (request.method === 'POST' && path === '/v2/reports') {
      const body = (await request.clone().json()) as Record<string, unknown>;
      creates.push(body);
      const state = String(body.region_code);
      const attempt = createCounts.get(state) ?? 0;
      createCounts.set(state, attempt + 1);
      const created = options.create?.(state, attempt) ?? {};
      if (created === REFUSED) {
        return jsonResponse(v2ErrorBody(REFUSAL_MESSAGE), 503);
      }
      lastAnswers.set(state, created);
      return jsonResponse(v2ItemEnvelope(stateReportAnswer(state, attempt, created)));
    }
    const reportId = path.startsWith('/v2/reports/') ? path.slice('/v2/reports/'.length) : '';
    const state = statesByReportId.get(reportId);
    if (request.method === 'GET' && state) {
      const runId = new URL(request.url).searchParams.get('run_id') ?? '';
      readRuns.push(runId);
      const readIndex = readCounts.get(state) ?? 0;
      readCounts.set(state, readIndex + 1);
      const attempt = (createCounts.get(state) ?? 1) - 1;
      const read = options.read?.(state, readIndex) ?? lastAnswers.get(state) ?? {};
      return jsonResponse(v2ItemEnvelope(stateReportAnswer(state, attempt, read)));
    }
    return jsonResponse(v2ErrorBody(`No stub for ${request.method} ${path}`), 404);
  };

  return {
    fetch: vi.fn(async (request: Request) => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      try {
        await new Promise((resolve) => setTimeout(resolve, options.delayMs ?? 1));
        return await answer(request);
      } finally {
        inFlight -= 1;
      }
    }),
    creates: () => creates,
    createdStates: () => creates.map((body) => String(body.region_code)),
    readRuns: () => readRuns,
    maxInFlight: () => maxInFlight,
  };
}

/**
 * How long a test waits for the 51 states to pass through the four
 * requests in flight: longer than Testing Library's default second, which
 * a slower machine can take.
 */
export const STATE_QUEUE_TIMEOUT_MS = 10_000;

/** Every state's districts, as the map shows them once all are in. */
export const ALL_STATE_DISTRICT_COUNT = ALL_US_STATE_CODES.reduce(
  (count, state) => count + stateDistricts(state).length,
  0
);

/** What the Districts tab says when the nationwide run is on an older version of the model. */
export const OLDER_VERSIONS_DISTRICTS_TEXT =
  /district impacts are calculated only on the current version of the model/i;

/** The button that re-runs the nationwide report and then its state reports. */
export const RERUN_WITH_DISTRICTS_LABEL = 'Re-run the report and its districts';

/** The overview card's copy for a US nationwide report on the API v2 routes. */
export const ON_OPEN_US_CARD_COPY =
  'Compare income changes across districts on a map. Each state’s districts calculate on its own data when you open the tab, in a few minutes.';

/** The overview card's copy that promises nothing. */
export const PLAIN_US_CARD_COPY = 'Compare income changes across districts on a map.';
