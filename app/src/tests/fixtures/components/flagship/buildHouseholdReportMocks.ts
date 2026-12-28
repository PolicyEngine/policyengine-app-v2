import { UNAUTHENTICATED_USER_HEADER } from '@/api/v2UserClient';
import type { DraftProvision } from '@/libs/draftReform';
import type { ReportToChange } from '@/libs/flagship/reportToChange';
import type { RunReportBaseline, RunReportProvision } from '@/libs/flagship/runReport';
import {
  modelCatalogEnvelope,
  US_MODEL_CATALOG_WITH_SPM,
} from '@/tests/fixtures/api/publicApi/modelCatalogMocks';
import { jsonResponse, type RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import { v2ItemEnvelope } from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import {
  FAMILY_HOUSEHOLD,
  SAVED_HOUSEHOLD_IDS,
  SAVED_HOUSEHOLD_YEAR,
  userHouseholdItem,
  V2_HOUSEHOLD_IDS,
  v2HouseholdItem,
} from '@/tests/fixtures/api/savedHouseholdMocks';
import { householdReportItem } from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  errorResponse,
  itemResponse,
  pageResponse,
  policyItem,
  reportItem,
} from '@/tests/fixtures/api/v2UserMocks';
import {
  changeableReportRoutes,
  CHANGED_BASE_REPORT_ID,
  CHANGED_POLICY_ID,
  CHANGED_REFORM_ID,
  CHANGED_REFORM_PATH,
  CHANGED_REPORT_NAME,
  CHANGED_ROW_ID,
  CHANGED_ROW_PATH,
  CHANGED_RUN_ID,
  SAVED_REPORTS_PATH,
  type SentWrites,
} from '@/tests/fixtures/pages/flagship/reportChangeMocks';
import { CTC_AMOUNT } from '@/tests/fixtures/pages/flagship/reportOnV2RoutesMocks';

/**
 * Fixtures for a household report Build runs from a society-wide report of
 * the person's own: that report's user-report association (CHANGED_ROW_ID),
 * and the household report API v2 makes.
 */

/** The report's reform, as Edit in Build puts it in the draft. */
export const OWN_REPORT_CHANGE: DraftProvision = {
  path: CTC_AMOUNT,
  breadcrumb: 'IRS → Credits → Child tax credit → Base amount',
  unit: 'currency-USD',
  baselineValue: 2000,
  value: 2500,
};

/** The report the draft was opened from, as the draft names it: California's. */
export const OWN_SOCIETY_WIDE_REPORT: ReportToChange = {
  id: CHANGED_ROW_ID,
  link: CHANGED_ROW_ID,
  name: CHANGED_REPORT_NAME,
  reformId: CHANGED_REFORM_ID,
  region: 'state/ca',
  parameters: [
    {
      name: CTC_AMOUNT,
      values: [{ startDate: '2026-01-01', endDate: '2100-12-31', value: 2500 }],
    },
  ],
};

/** What the report is compared with: a saved reform of the person's own, archived since. */
export const ARCHIVED_COMPARISON = {
  reformId: '31313131-3131-4131-8131-313131313131',
  label: 'Put away plan',
  v2PolicyId: CHANGED_POLICY_ID,
} satisfies RunReportBaseline;

/** That saved reform, as API v2 lists it. */
const archivedReformItem = () =>
  policyItem({
    id: ARCHIVED_COMPARISON.reformId,
    policy_id: ARCHIVED_COMPARISON.v2PolicyId,
    legacy_policy_id: null,
    name: ARCHIVED_COMPARISON.label,
    provenance: { source: 'manual', ref: null, confidence: null },
    archived: true,
  });

/** The association a new report makes. */
export const NEW_ROW_ID = '21212121-2121-4121-8121-212121212121';

/** An indexed change, as a run sends it. */
export const INDEXED_PROVISION: RunReportProvision = {
  ...OWN_REPORT_CHANGE,
  growth: 'current_law',
  growthStart: 2027,
};
/** Its growth settings, as a saved report keeps them. */
export const INDEXED_GROWTH_SETTINGS = {
  [CTC_AMOUNT]: { growth: 'current_law', growthStart: 2027 },
};

/** Why API v2 keeps a report with linked households from naming a household report. */
export const HAS_HOUSEHOLDS_REFUSAL = `User-report association ${CHANGED_ROW_ID} has linked households, so it can name only an economy or budget-window report; report ${CHANGED_BASE_REPORT_ID} is a household report`;

/** The household report API v2 answers for a submission, waiting for its run. */
function submittedHouseholdReport() {
  const pending = householdReportItem('pending');
  return {
    ...pending,
    id: CHANGED_BASE_REPORT_ID,
    year: Number(SAVED_HOUSEHOLD_YEAR),
    household_id: V2_HOUSEHOLD_IDS.FAMILY,
    run: { ...pending.run!, id: CHANGED_RUN_ID },
  };
}

export interface SentHouseholdWrites extends SentWrites {
  /** The bodies that made a user-report association. */
  rowPosts: Record<string, unknown>[];
  /** Whose request each submission was: the unauthenticated user's ID; null for nobody's. */
  submittedAs: (string | null)[];
}

export const noHouseholdWrites = (): SentHouseholdWrites => ({
  submissions: [],
  rowPatches: [],
  reformPatches: [],
  rowPosts: [],
  submittedAs: [],
});

/**
 * The routes of Build running a household report from a report of the
 * person's own, whose association can be changed (changeableReportRoutes),
 * or another made. With `hasHouseholds`, API v2 refuses the change; with
 * `failFirstReformWrite`, it is unavailable for the first write of the
 * report's reform. The person's saved reforms are the report's own and
 * ARCHIVED_COMPARISON's.
 */
export function buildHouseholdReportRoutes(
  writes: SentHouseholdWrites,
  {
    hasHouseholds = false,
    failFirstReformWrite = false,
  }: { hasHouseholds?: boolean; failFirstReformWrite?: boolean } = {}
): Record<string, RouteHandler> {
  const routes = changeableReportRoutes({ writes });
  let reformWriteFails = failFirstReformWrite;
  return {
    ...routes,
    // The saved family has SPM settings, which this catalog's model takes.
    '/v2/model-catalog': () => jsonResponse(modelCatalogEnvelope(US_MODEL_CATALOG_WITH_SPM)),
    [`/v2/user-households/${SAVED_HOUSEHOLD_IDS.FAMILY}`]: () => itemResponse(userHouseholdItem()),
    '/v2/user-households': () => pageResponse([userHouseholdItem()]),
    [`/v2/households/${V2_HOUSEHOLD_IDS.FAMILY}`]: () =>
      itemResponse(v2HouseholdItem(FAMILY_HOUSEHOLD, V2_HOUSEHOLD_IDS.FAMILY)),
    [CHANGED_REFORM_PATH]: (url, request) => {
      if (request.method === 'PATCH' && reformWriteFails) {
        reformWriteFails = false;
        return errorResponse(503, 'The database is unavailable.');
      }
      return routes[CHANGED_REFORM_PATH](url, request);
    },
    '/v2/reports': async (url, request) => {
      const submission = await request.clone().json();
      if (submission.kind !== 'household') {
        return routes['/v2/reports'](url, request);
      }
      writes.submissions.push(submission);
      writes.submittedAs.push(request.headers.get(UNAUTHENTICATED_USER_HEADER));
      return jsonResponse(v2ItemEnvelope(submittedHouseholdReport()), 202);
    },
    '/v2/user-policies': async (url, request) => {
      if (request.method === 'GET') {
        const ownReforms = await (await routes['/v2/user-policies'](url, request)).json();
        return pageResponse([...ownReforms.result.items, archivedReformItem()]);
      }
      return itemResponse(policyItem({ ...(await request.clone().json()) }), 201);
    },
    [SAVED_REPORTS_PATH]: async (url, request) => {
      if (request.method === 'GET') {
        return routes[SAVED_REPORTS_PATH](url, request);
      }
      const body = await request.clone().json();
      writes.rowPosts.push(body);
      return itemResponse(reportItem({ ...body, id: NEW_ROW_ID, legacy_report_id: null }), 201);
    },
    [CHANGED_ROW_PATH]: async (url, request) => {
      if (request.method === 'PATCH' && hasHouseholds) {
        writes.rowPatches.push(await request.clone().json());
        return errorResponse(409, HAS_HOUSEHOLDS_REFUSAL);
      }
      return routes[CHANGED_ROW_PATH](url, request);
    },
  };
}
