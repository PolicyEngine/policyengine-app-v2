import { useId } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { isAccountId } from '@/api/v2Associations';
import SaveFailureNotice, {
  notSavedMessage,
} from '@/components/flagship/report/household/SaveFailureNotice';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { spacing } from '@/designTokens';
import {
  savedReportQueryKeys,
  useFlagshipReportStore,
  useReportRecordQuery,
} from '@/hooks/useFlagshipStores';

/**
 * Whether anyone holding a saved report's link sees its households, for
 * the report's owner to choose: `show_households` of their user-report
 * association (`userReportId`), off until they turn it on. A press saves
 * that value alone, at once; until API v2 answers, the switch shows the
 * new position and can't be pressed, so two quick presses can't be stored
 * in the wrong order. A change that fails leaves the switch as it was,
 * with the reason beside it.
 *
 * It reads the owner's record under the key the report page reads it, and
 * draws nothing for a report with no account's record: someone else's, or
 * one saved only in this browser, whose link never lists households.
 */
export default function LinkHouseholdsSwitch({ userReportId }: { userReportId: string }) {
  const switchId = useId();
  const queryClient = useQueryClient();
  const { store } = useFlagshipReportStore();
  const record = useReportRecordQuery(userReportId).data;
  const saving = useMutation({
    mutationFn: (showHouseholds: boolean) => store.update(userReportId, { showHouseholds }),
    onSuccess: ({ showHouseholds }) => {
      queryClient.setQueriesData<FlagshipReportRecord | null>(
        { queryKey: savedReportQueryKeys.record },
        (cached) => (cached?.id === userReportId ? { ...cached, showHouseholds } : cached)
      );
      // A read of the record that began before the change must not put the
      // old value back, so it is made again.
      void queryClient.invalidateQueries({ queryKey: savedReportQueryKeys.record });
      // What the link lists has changed too, but not on the owner's tab: the
      // next page to read it reads it again.
      void queryClient.invalidateQueries({
        queryKey: savedReportQueryKeys.shared,
        refetchType: 'none',
      });
    },
  });

  if (!record || !isAccountId(record.id)) {
    return null;
  }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}>
      <div className="tw:flex tw:items-center tw:gap-2">
        <Switch
          id={switchId}
          checked={saving.isPending ? saving.variables : record.showHouseholds === true}
          disabled={saving.isPending}
          onCheckedChange={(checked) => saving.mutate(checked)}
        />
        <Label htmlFor={switchId}>Show households to anyone with the link</Label>
      </div>
      {saving.isError && <SaveFailureNotice message={notSavedMessage(saving.error)} />}
    </div>
  );
}
