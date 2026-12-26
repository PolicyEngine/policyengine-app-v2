import { vi } from 'vitest';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import type { ReportRerun } from '@/contexts/ReportRerunContext';
import type { ReportRerunState } from '@/hooks/useV2PageRerun';
import {
  UK_CURRENT_VERSIONS,
  UK_LOCAL_AREA_RUN_ID,
  ukLocalAreaReport,
  ukNationalReport,
} from '@/tests/fixtures/api/publicApi/v2LocalAreaReportMocks';
import { v2EconomyRun } from '@/tests/fixtures/api/publicApi/v2ReportMocks';

/** An older release's versions, which a national run may have used. */
export const UK_OLDER_VERSIONS = {
  country_package_version: '2.58.0',
  policyengine_version: '6.16.0',
};

/** How often a calculating local-area report is read again, and the error past the time limit. */
export {
  V2_LOCAL_AREA_POLL_INTERVAL_MS as LOCAL_AREA_POLL_INTERVAL_MS,
  V2_LOCAL_AREA_TIME_LIMIT_MESSAGE as LOCAL_AREA_TIME_LIMIT_MESSAGE,
} from '@/hooks/useV2LocalAreaReport';

/** The local-area run a Retry or a create starts on the current versions. */
export const NEW_LOCAL_AREA_RUN_ID = '7d8e9f0a-1b2c-4d3e-b5f0-5b6c7d8e9f0a';

/** The local-area report's run while it calculates. */
export function calculatingLocalAreaReport(runId = UK_LOCAL_AREA_RUN_ID): V2EconomyReportItem {
  return ukLocalAreaReport({
    status: 'running',
    run: v2EconomyRun({
      id: runId,
      status: 'running',
      ...UK_CURRENT_VERSIONS,
      created_at: new Date().toISOString(),
      completed_at: null,
    }),
    result: null,
  });
}

/** The local-area report whose run failed, with its error message. */
export const LOCAL_AREA_FAILURE_MESSAGE = 'The worker ran out of memory.';
export function failedLocalAreaReport(): V2EconomyReportItem {
  return ukLocalAreaReport({
    status: 'failed',
    run: v2EconomyRun({
      id: UK_LOCAL_AREA_RUN_ID,
      status: 'failed',
      ...UK_CURRENT_VERSIONS,
      error_message: LOCAL_AREA_FAILURE_MESSAGE,
    }),
    result: null,
  });
}

/** A local-area report's succeeded run on the given versions. */
export function localAreaRunOn(versions: typeof UK_CURRENT_VERSIONS, id = UK_LOCAL_AREA_RUN_ID) {
  return v2EconomyRun({ id, status: 'succeeded', ...versions });
}

/** The national report read on an older release: its run used older versions than API v2 runs now. */
export function olderNationalReport(): V2EconomyReportItem {
  return ukNationalReport({
    run: v2EconomyRun({ status: 'succeeded', ...UK_OLDER_VERSIONS }),
  });
}

/** A run list as `GET /v2/reports/{id}/runs` answers it. */
export function runListOf(reportId: string, items: ReturnType<typeof v2EconomyRun>[]) {
  return {
    report_id: reportId,
    kind: 'economy' as const,
    items,
    current_versions: { ...UK_CURRENT_VERSIONS },
  };
}

/** The search failing: API v2 unreachable. */
export const SEARCH_FAILURE_MESSAGE = 'Network error: Failed to fetch';

/** A newer release's versions, which API v2 moved to after the page read the national report. */
export const UK_NEWER_VERSIONS = {
  country_package_version: '2.63.0',
  policyengine_version: '6.18.0',
};

/** The local-area report calculating on the newer release's versions. */
export function localAreaReportCalculatingOn(versions: typeof UK_CURRENT_VERSIONS) {
  return ukLocalAreaReport({
    status: 'running',
    run: v2EconomyRun({
      id: NEW_LOCAL_AREA_RUN_ID,
      status: 'running',
      ...versions,
      created_at: new Date().toISOString(),
      completed_at: null,
    }),
    result: null,
  });
}

/** The local-area report whose run on the older release failed. */
export function failedOlderLocalAreaReport(): V2EconomyReportItem {
  return ukLocalAreaReport({
    status: 'failed',
    run: v2EconomyRun({
      id: UK_LOCAL_AREA_RUN_ID,
      status: 'failed',
      ...UK_OLDER_VERSIONS,
      error_message: LOCAL_AREA_FAILURE_MESSAGE,
    }),
    result: null,
  });
}

/** Why the page's re-run of the national report failed after it started. */
export const PAGE_RERUN_FAILURE_MESSAGE = 'The re-run of the national report failed.';

/** The page's re-run, as ReportRerunContext gives it to the saved report's owner, with the given re-run and state. */
export function pageRerun(
  rerun: () => Promise<void> = async () => undefined,
  state: ReportRerunState = { status: 'idle' }
): ReportRerun {
  return { state, rerun: vi.fn(rerun), canRerun: true };
}

/** Why the page refuses a re-run to a reader of someone else's shared report. */
export const NOT_OWNER_RERUN_MESSAGE = 'Only the owner of this saved report can run it again.';

/**
 * The page's re-run as ReportRerunContext gives it to a reader of someone
 * else's shared report, who may not run it again: asking is refused.
 */
export function readerPageRerun(): ReportRerun {
  return {
    state: { status: 'idle' },
    rerun: vi.fn(async () => {
      throw new Error(NOT_OWNER_RERUN_MESSAGE);
    }),
    canRerun: false,
  };
}

/** The page's re-run while its reports calculate. */
export function runningPageRerunState(): ReportRerunState {
  return { status: 'running', force: false, startedAt: Date.now() };
}

/** An earlier page re-run that failed, before the reader asked again. */
export const EARLIER_PAGE_RERUN_FAILURE: ReportRerunState = {
  status: 'failed',
  force: false,
  message: 'An earlier re-run failed.',
};

/** API v2 refusing the page's re-run request. */
export const PAGE_RERUN_REFUSAL_MESSAGE = 'The report could not be run again.';

/** API v2's 409 when the report's run is already under way, naming that run. */
export const RUN_UNDER_WAY_MESSAGE = 'The report is already running.';

/** API v2 unavailable when the tab reads the run a refused re-run named. */
export const NAMED_RUN_READ_FAILURE_MESSAGE = 'API v2 is unavailable (503).';
