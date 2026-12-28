import { useId } from 'react';
import { useMutation, useMutationState, useQueryClient } from '@tanstack/react-query';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { isAccountId } from '@/api/v2Associations';
import SaveFailureNotice, {
  notSavedMessage,
} from '@/components/flagship/report/household/SaveFailureNotice';
import { Stack } from '@/components/ui';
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
 * new position and presses do nothing, so two quick presses can't be
 * stored in the wrong order. A change that fails leaves the switch as it
 * was, with the reason under it.
 *
 * It reads the owner's record under the key the report page reads it, and
 * draws nothing for a report with no account's record: someone else's, or
 * one saved only in this browser, whose link never lists households.
 */
export default function LinkHouseholdsSwitch({
  userReportId,
  onSaveFailed,
}: {
  userReportId: string;
  /** Called when a change fails, also after the switch is gone from the page. */
  onSaveFailed?: () => void;
}) {
  const switchId = useId();
  const queryClient = useQueryClient();
  const { store, scope } = useFlagshipReportStore();
  const record = useReportRecordQuery(userReportId).data;
  // The change and its outcome live in the query client under this key, not
  // in this switch, which is drawn anew each time the settings open.
  const mutationKey = ['report-link-households', scope, userReportId];
  const { mutate: save } = useMutation({
    mutationKey,
    // Without a network connection the change fails and says so, instead of
    // waiting unsent while the switch shows its new position.
    networkMode: 'always',
    mutationFn: (showHouseholds: boolean) => store.update(userReportId, { showHouseholds }),
    onSuccess: ({ showHouseholds }) => {
      queryClient.setQueriesData<FlagshipReportRecord | null>(
        { queryKey: savedReportQueryKeys.record },
        (cached) => (cached?.id === userReportId ? { ...cached, showHouseholds } : cached)
      );
    },
    onError: () => onSaveFailed?.(),
    onSettled: () => {
      // The record is read again: a read that began before the change must
      // not put the old value back, and a change whose answer was lost may
      // have been stored.
      void queryClient.invalidateQueries({ queryKey: savedReportQueryKeys.record });
      // What the link lists may have changed too. The owner's page doesn't
      // use it, so it isn't read again at once: an answer sent before a new
      // run was saved would undo that run on the open page.
      void queryClient.invalidateQueries({
        queryKey: savedReportQueryKeys.shared,
        refetchType: 'none',
      });
    },
  });
  const lastChange = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state: { status, variables, error } }) => ({
      status,
      showHouseholds: variables === true,
      error,
    }),
  }).at(-1);

  if (!record || !isAccountId(record.id)) {
    return null;
  }
  const stored = record.showHouseholds === true;
  const saving = lastChange?.status === 'pending';
  const failed = lastChange?.status === 'error' && lastChange.showHouseholds !== stored;
  return (
    <Stack style={{ gap: spacing.sm }}>
      <div className="tw:flex tw:items-center tw:justify-between tw:gap-4">
        <Label htmlFor={switchId} className="tw:leading-snug">
          Show households to anyone with the link
        </Label>
        {/* Unavailable, not disabled, while it saves: the keyboard's focus stays on it. */}
        <Switch
          id={switchId}
          checked={saving ? lastChange.showHouseholds : stored}
          aria-disabled={saving}
          className="tw:aria-disabled:cursor-not-allowed tw:aria-disabled:opacity-50"
          onCheckedChange={(checked) => {
            if (!saving) {
              save(checked);
            }
          }}
        />
      </div>
      {failed && <SaveFailureNotice message={notSavedMessage(lastChange.error)} />}
    </Stack>
  );
}
