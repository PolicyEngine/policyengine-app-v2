import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useStore } from 'react-redux';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { ApiReportHouseholdStore } from '@/api/reportHouseholdStore';
import { isAccountId } from '@/api/v2Associations';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { v2ReportRunsQueryKey } from '@/hooks/useV2ReportRuns';
import { useV2ReportClient } from '@/hooks/useV2Reports';
import {
  savedReportSessionKey,
  sessionPageReruns,
  sessionRerunHouseholds,
} from '@/libs/flagship/reportPageSession';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';
import { linkedHouseholdReports, startV2Rerun } from '@/libs/flagship/v2ReportRerun';
import type { RootState } from '@/store';

/**
 * Runs one of the reader's saved reports again from their library: the
 * same report on `/v2/reports`, on the current versions, with the
 * households on it, as the report's own page does (useV2PageRerun). The
 * saved report keeps its record and its link. API v2 answers with the new
 * runs, which are kept for the session, so the report's page follows them
 * when it opens, and makes them current once they succeed: until then it
 * shows the earlier results. A refusal goes to the caller, and leaves the
 * report as it was.
 */
export function useV2LibraryRerun(): (
  record: FlagshipReportRecord & { reportId: string }
) => Promise<void> {
  const client = useV2ReportClient();
  const queryClient = useQueryClient();
  const { account } = useV3SavedWork();
  const appStore = useStore<RootState>();
  return useCallback(
    async (record) => {
      const { id: savedReportId, countryId, reportId } = record;
      // Numbered as the page numbers its own, so that an older request's
      // answer doesn't replace this one's.
      const sessionKey = savedReportSessionKey(record);
      const request = sessionPageReruns.startRequest(sessionKey);
      const households =
        account?.countryId === countryId && isAccountId(savedReportId)
          ? await new ApiReportHouseholdStore(account, savedReportId).list()
          : [];
      const linked = linkedHouseholdReports(countryId, households, appStore.getState().metadata);
      const reportIds = [reportId, ...linked.map((household) => household.reportId)];
      try {
        const { runs, startedAt } = await startV2Rerun({
          countryId,
          reportIds,
          variablesByReport: Object.fromEntries(
            linked.map((household) => [household.reportId, household.variables])
          ),
          force: false,
          client,
          queryClient,
        });
        // The households at their saved runs, which the page moves to the new ones.
        sessionRerunHouseholds.set(
          sessionKey,
          households.map((household) => ({ reportId: household.reportId, runId: household.runId }))
        );
        sessionPageReruns.setFromRequest(sessionKey, request, {
          kind: 'followed',
          runs,
          force: false,
          startedAt,
          // The run the report's link shows as this was sent (SessionPageRerun).
          fromLink:
            isAccountId(savedReportId) && !record.ownerChoosesRun
              ? null
              : (record.reportRunId ?? null),
        });
      } finally {
        // Some requests may have started runs before one was refused.
        for (const rerunReportId of reportIds) {
          void queryClient.invalidateQueries({
            queryKey: v2ReportRunsQueryKey(countryId, rerunReportId),
          });
        }
        void queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.statuses });
      }
    },
    [client, queryClient, account, appStore]
  );
}
