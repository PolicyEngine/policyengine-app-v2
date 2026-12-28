import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { isAccountId } from '@/api/v2Associations';
import {
  savedReportQueryKeys,
  useFlagshipReportStore,
  type SharedReport,
} from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/**
 * Renames a saved report, and nothing else: its user-report association's
 * name (`PATCH /v2/user-reports/{id}` with only `name`, for an account or
 * the signed-out browser user), or the title of this browser's record.
 * No report, run, policy or dynamic is written.
 *
 * Once the store answers, every cached read of that record shows the name
 * it answered (the report page's cover, open now or cached), and those
 * reads and the lists of reports are made again, without waiting. The
 * shared read is read again only for an account row: a record kept in this
 * browser changed nothing that read serves. A failure goes to the caller,
 * and nothing cached changes.
 *
 * The report page's Modify reform panel and the publish page rename a
 * report this way.
 */
export function useRenameReport(): (
  recordId: string,
  title: string
) => Promise<FlagshipReportRecord> {
  const { store } = useFlagshipReportStore();
  const queryClient = useQueryClient();
  return useCallback(
    async (recordId: string, title: string) => {
      const renamed = await store.update(recordId, { title });
      queryClient.setQueriesData<FlagshipReportRecord | null>(
        { queryKey: savedReportQueryKeys.record },
        (record) => (record?.id === recordId ? { ...record, title: renamed.title } : record)
      );
      queryClient.setQueriesData<SharedReport | null>(
        { queryKey: savedReportQueryKeys.shared },
        (shared) =>
          shared?.record.id === recordId
            ? { ...shared, record: { ...shared.record, title: renamed.title } }
            : shared
      );
      const readsAgain = isAccountId(recordId)
        ? [savedReportQueryKeys.record, savedReportQueryKeys.shared, flagshipReportQueryKeys.all]
        : [savedReportQueryKeys.record, flagshipReportQueryKeys.all];
      for (const queryKey of readsAgain) {
        void queryClient.invalidateQueries({ queryKey });
      }
      return renamed;
    },
    [store, queryClient]
  );
}
