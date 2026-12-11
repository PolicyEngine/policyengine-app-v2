import type { RouteHandler } from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_HOUSEHOLD_REPORT_IDS,
  V2_HOUSEHOLD_RERUN_ID,
} from '@/tests/fixtures/api/v2HouseholdReportMocks';
import {
  errorResponse,
  itemResponse,
  listResponse,
  pageResponse,
} from '@/tests/fixtures/api/v2UserMocks';
import type { UserReportHouseholdItem } from '@/types/v2User';

/** A saved report's households: its links to saved households (`/v2/user-reports/{id}/households`). */
export const reportHouseholdsPath = (userReportId: string) =>
  `/v2/user-reports/${userReportId}/households`;
/** The owner's saved households (`/v2/user-households`), which name the links. */
export const SAVED_HOUSEHOLDS_PATH = '/v2/user-households';

/** A link between a saved household and its saved report. */
export const REPORT_HOUSEHOLD_LINK_ID = '33333333-3333-4333-8333-333333333333';
/** The saved household a link names. */
const LINKED_SAVED_HOUSEHOLD_ID = '55555555-5555-4555-8555-555555555555';
/** The stored household (`/v2/households`) the linked household report calculates. */
const LINKED_STORED_HOUSEHOLD_ID = '66666666-6666-4666-8666-666666666666';

/**
 * A household on a saved economy report's Household tab: by default, the
 * household report in the household report fixtures, at its first run.
 */
export function reportHouseholdLinkItem(
  userReportId: string,
  overrides: Partial<UserReportHouseholdItem> = {}
): UserReportHouseholdItem {
  return {
    id: REPORT_HOUSEHOLD_LINK_ID,
    user_report_id: userReportId,
    user_household_id: LINKED_SAVED_HOUSEHOLD_ID,
    year: 2026,
    report_id: V2_HOUSEHOLD_REPORT_IDS.REPORT,
    current_run_id: V2_HOUSEHOLD_REPORT_IDS.RUN,
    household_id: LINKED_STORED_HOUSEHOLD_ID,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    ...overrides,
  };
}

/** The new run a re-run of the economy report gives the linked household report. */
export const LINKED_HOUSEHOLD_RERUN_ID = V2_HOUSEHOLD_RERUN_ID;

/**
 * The routes by which an economy report's page reads its saved report's
 * households as a re-run starts, and moves each to its new run once the
 * re-run has succeeded: the links (`links`, none by default), each of
 * which stores the current run it is sent, and the owner's saved
 * households, which name them (none: each link is unnamed). The first
 * `failListReads` reads of the links fail, and so do the first
 * `failUpdates` updates of a link.
 */
export function reportHouseholdRoutes({
  userReportId,
  links = [],
  failListReads = 0,
  failUpdates = 0,
}: {
  userReportId: string;
  links?: UserReportHouseholdItem[];
  failListReads?: number;
  failUpdates?: number;
}): Record<string, RouteHandler> {
  const storedLinks = new Map(links.map((link) => [link.id, { ...link }]));
  let listReadsToFail = failListReads;
  let updatesToFail = failUpdates;
  const linksPath = reportHouseholdsPath(userReportId);
  const linkRoute =
    (linkId: string): RouteHandler =>
    async (_url, request) => {
      if (request.method === 'PATCH') {
        if (updatesToFail > 0) {
          updatesToFail -= 1;
          return errorResponse(503, 'The database is unavailable.');
        }
        const body = await request.clone().json();
        storedLinks.set(linkId, { ...storedLinks.get(linkId)!, ...body });
      }
      return itemResponse(storedLinks.get(linkId));
    };
  return {
    [linksPath]: () => {
      if (listReadsToFail > 0) {
        listReadsToFail -= 1;
        return errorResponse(503, 'The database is unavailable.');
      }
      return listResponse([...storedLinks.values()]);
    },
    [SAVED_HOUSEHOLDS_PATH]: () => pageResponse([]),
    ...Object.fromEntries(links.map((link) => [`${linksPath}/${link.id}`, linkRoute(link.id)])),
  };
}
