import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import {
  savedReportQueryKeys,
  useFlagshipReportStore,
  type SharedReport,
} from '@/hooks/useFlagshipStores';
import { flagshipReportQueryKeys } from '@/libs/flagship/runReport';

/** Archiving or bringing back one of the reader's saved reports, as a page or list holds it. */
export interface ArchiveReport {
  /** Archives the record (`archived` true) or brings it back (false). */
  setArchived: (record: FlagshipReportRecord, archived: boolean) => void;
  /** The records whose changes are being saved, in the order they were made; empty when none is. */
  pendingRecordIds: readonly string[];
  /** The last change that could not be saved, until another is tried; none otherwise. */
  failed: ArchiveFailure | null;
}

/** A change that could not be saved: which record, and which way. */
export interface ArchiveFailure {
  recordId: string;
  archived: boolean;
}

/** What a page or list says when a change could not be saved. */
export function archiveFailureMessage(archived: boolean): string {
  return archived
    ? 'Could not archive the report. Try again.'
    : 'Could not bring the report back. Try again.';
}

/** The record as it reads archived or not: only true is kept, as the stores read it. */
function withArchived(record: FlagshipReportRecord, archived: boolean): FlagshipReportRecord {
  const { archived: _previous, ...rest } = record;
  return archived ? { ...rest, archived: true } : rest;
}

/**
 * Archives one of the reader's saved reports, or brings it back, through
 * the store of their saved work: an account row's `archived`, or this
 * browser's record. Once the change is saved, the page's record and its
 * shared read say so at once, and the lists, the record and the shared
 * read are read again. A change that fails moves nothing; `failed` names
 * it for the caller to say so.
 *
 * One hook serves every row of a list, so a change can start while
 * another is saving. Each is followed on its own: the mutation's own
 * callbacks run for every change, where its state follows only the last.
 */
export function useArchiveReport(): ArchiveReport {
  const queryClient = useQueryClient();
  const { store } = useFlagshipReportStore();
  const [pendingRecordIds, setPendingRecordIds] = useState<readonly string[]>([]);
  const [failed, setFailed] = useState<ArchiveFailure | null>(null);
  const mutation = useMutation({
    mutationFn: ({ record, archived }: { record: FlagshipReportRecord; archived: boolean }) =>
      store.update(record.id, { archived }),
    onMutate: ({ record }) => {
      setPendingRecordIds((saving) => [...saving, record.id]);
      setFailed(null);
    },
    onError: (_error, { record, archived }) => {
      setFailed({ recordId: record.id, archived });
    },
    onSettled: (_saved, _error, { record }) => {
      setPendingRecordIds((saving) => {
        const index = saving.indexOf(record.id);
        return index === -1 ? saving : [...saving.slice(0, index), ...saving.slice(index + 1)];
      });
    },
    onSuccess: async (_saved, { record, archived }) => {
      queryClient.setQueriesData<FlagshipReportRecord | null>(
        { queryKey: savedReportQueryKeys.record },
        (cached) => (cached?.id === record.id ? withArchived(cached, archived) : cached)
      );
      queryClient.setQueriesData<SharedReport | null>(
        { queryKey: savedReportQueryKeys.shared },
        (shared) =>
          shared?.record.id === record.id
            ? { ...shared, record: withArchived(shared.record, archived) }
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
    setArchived: (record, archived) => mutation.mutate({ record, archived }),
    pendingRecordIds,
    failed,
  };
}
