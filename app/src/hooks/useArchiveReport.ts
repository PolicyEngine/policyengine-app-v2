import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import {
  savedReportQueryKeys,
  useFlagshipReportStore,
  type SharedReport,
} from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/** Archiving one of the reader's saved reports, as a page or list holds it. */
export interface ArchiveReport {
  /** Archives the record. Nothing in app v3 brings an archived report back. */
  archiveReport: (record: FlagshipReportRecord) => void;
  /** The records whose archives are being saved, in the order they were made; empty when none is. */
  pendingRecordIds: readonly string[];
  /** The record whose archive could not be saved last, until another is tried; none otherwise. */
  failedRecordId: string | null;
}

/** What a page or list says when an archive could not be saved. */
export const ARCHIVE_FAILURE_MESSAGE = 'Could not archive the report. Try again.';

/**
 * Archives one of the reader's saved reports through the store of their
 * saved work: an account row's `archived`, or this browser's record. Once
 * the archive is saved, the page's record and its shared read say so at
 * once, and the lists, the record and the shared read are read again. An
 * archive that fails moves nothing; `failedRecordId` names its record for
 * the caller to say so.
 *
 * One hook serves every row of a list, so an archive can start while
 * another is saving. Each is followed on its own: the mutation's own
 * callbacks run for every archive, where its state follows only the last.
 */
export function useArchiveReport(): ArchiveReport {
  const queryClient = useQueryClient();
  const { store } = useFlagshipReportStore();
  const [pendingRecordIds, setPendingRecordIds] = useState<readonly string[]>([]);
  const [failedRecordId, setFailedRecordId] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: (record: FlagshipReportRecord) => store.update(record.id, { archived: true }),
    onMutate: (record) => {
      setPendingRecordIds((saving) => [...saving, record.id]);
      setFailedRecordId(null);
    },
    onError: (_error, record) => {
      setFailedRecordId(record.id);
    },
    onSettled: (_saved, _error, record) => {
      setPendingRecordIds((saving) => {
        const index = saving.indexOf(record.id);
        return index === -1 ? saving : [...saving.slice(0, index), ...saving.slice(index + 1)];
      });
    },
    onSuccess: async (_saved, record) => {
      queryClient.setQueriesData<FlagshipReportRecord | null>(
        { queryKey: savedReportQueryKeys.record },
        (cached) => (cached?.id === record.id ? { ...cached, archived: true } : cached)
      );
      queryClient.setQueriesData<SharedReport | null>(
        { queryKey: savedReportQueryKeys.shared },
        (shared) =>
          shared?.record.id === record.id
            ? { ...shared, record: { ...shared.record, archived: true } }
            : shared
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: flagshipReportQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: savedReportQueryKeys.record }),
        queryClient.invalidateQueries({ queryKey: savedReportQueryKeys.shared }),
      ]);
    },
  });
  return {
    archiveReport: (record) => mutation.mutate(record),
    pendingRecordIds,
    failedRecordId,
  };
}
