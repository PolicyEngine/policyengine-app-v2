import { vi } from 'vitest';
import {
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { publicApiPathOf, requestUrlOf } from '@/tests/fixtures/api/publicApiRouteMocks';
import { itemResponse, reportItem } from '@/tests/fixtures/api/v2UserMocks';
import type { UserReportItem } from '@/types/v2User';

/** The switch's label, which is also its name for assistive technology. */
export const LINK_HOUSEHOLDS_LABEL = 'Show households to anyone with the link';

/** The sentence under the switch, which assistive technology reads as its description. */
export const LINK_HOUSEHOLDS_DESCRIPTION =
  'When this is on, anyone who opens this report’s link sees the households on its Household tab.';

/** The owner's saved society-wide report on API v2, whose households its link has never shown. */
export function ownersReportItem(overrides: Partial<UserReportItem> = {}): UserReportItem {
  return reportItem({
    report_id: V2_ECONOMY_REPORT_ID,
    current_run_id: V2_REPORT_RUN_ID,
    legacy_report_id: null,
    show_households: false,
    ...overrides,
  });
}

/** A request the app sent about the owner's saved report. */
export interface OwnersReportRequest {
  method: string;
  query: Record<string, string>;
  body: unknown;
}

/**
 * Replaces `fetch` with API v2's reads and changes of one saved report, and
 * refuses every other request. A change is stored, and later reads give it.
 * `answerChange` can answer a change otherwise: `storeChange` stores it and
 * returns API v2's answer. The reads after a change wait for `laterReads`.
 * Returns the requests.
 */
export function stubOwnersReport(
  report: UserReportItem,
  answerChange: (storeChange: () => Response) => Response | Promise<Response> = (storeChange) =>
    storeChange(),
  laterReads: Promise<void> = Promise.resolve()
): OwnersReportRequest[] {
  const requests: OwnersReportRequest[] = [];
  let stored = report;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (publicApiPathOf(input) !== `/v2/user-reports/${report.id}`) {
        throw new Error(`Unexpected request ${method} ${publicApiPathOf(input)}`);
      }
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({
        method,
        query: Object.fromEntries(requestUrlOf(input).searchParams.entries()),
        body,
      });
      if (method === 'PATCH') {
        return answerChange(() => {
          stored = { ...stored, ...body };
          return itemResponse(stored);
        });
      }
      if (requests.some((request) => request.method === 'PATCH')) {
        await laterReads;
      }
      return itemResponse(stored);
    })
  );
  return requests;
}
