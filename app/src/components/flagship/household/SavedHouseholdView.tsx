import { useState, type ReactNode } from 'react';
import { useSelector } from 'react-redux';
import { SavedHouseholdUnavailableError, type SavedHousehold } from '@/api/savedHouseholdStore';
import { isAccountId } from '@/api/v2Associations';
import BackToListLink from '@/components/flagship/BackToListLink';
import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import HouseholdRunBox from '@/components/flagship/household/HouseholdRunBox';
import {
  SAVED_HOUSEHOLDS_UNAVAILABLE,
  savedHouseholdDescription,
  savedHouseholdName,
} from '@/components/flagship/household/savedHouseholdDisplay';
import { SavedItemHeading, savedOn } from '@/components/flagship/SavedReformView';
import { Spinner, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import {
  useDeleteSavedHousehold,
  useSavedHousehold,
  useSavedHouseholdStore,
} from '@/hooks/useSavedHouseholds';
import type { RootState } from '@/store';

const quietText = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
};

/**
 * A saved household's own page (`/{country}/households/{id}`, the ID of
 * its user-household association), laid out as a saved reform's page is:
 * the way back to the list, its name with who it describes and when it
 * was saved, its inputs, its run box ("Create a report for this
 * household"), and "Delete this household" last, at the left.
 * Deleted, the list's address takes the page's place. At an address no
 * saved household has, or one that cannot open here, it says so.
 */
export default function SavedHouseholdView({
  savedHouseholdId,
  onBack,
  onDeleted,
}: {
  savedHouseholdId: string;
  /** "All households": the list of saved households. */
  onBack: () => void;
  /** Once deleted: the list, in this page's place. */
  onDeleted: () => void;
}) {
  const { store } = useSavedHouseholdStore();
  // Only a user-household association's ID (a UUID) can name a saved household.
  const savedHouseholdIdOrNone = isAccountId(savedHouseholdId) ? savedHouseholdId : undefined;
  const query = useSavedHousehold(savedHouseholdIdOrNone);
  const deleteHousehold = useDeleteSavedHousehold();
  // A delete reads the household again, and finds none, before the list
  // takes this page's place: the household stays on screen until then.
  const [loaded, setLoaded] = useState<SavedHousehold | null>(null);
  if (query.data && query.data !== loaded) {
    setLoaded(query.data);
  }
  const leaving = deleteHousehold.isPending || deleteHousehold.isSuccess;
  const saved = query.data ?? (leaving ? loaded : null);

  const back = <BackToListLink onClick={onBack}>All households</BackToListLink>;
  if (saved) {
    return (
      <Stack style={{ gap: spacing.xl }}>
        {back}
        <SavedHouseholdContent
          saved={saved}
          deleting={deleteHousehold.isPending}
          onDelete={() => deleteHousehold.mutate(saved.id, { onSuccess: onDeleted })}
          deleteError={deleteHousehold.isError ? deleteHousehold.error.message : null}
        />
      </Stack>
    );
  }

  let notice: ReactNode;
  if (!store) {
    notice = <Text style={quietText}>{SAVED_HOUSEHOLDS_UNAVAILABLE}</Text>;
  } else if (!savedHouseholdIdOrNone) {
    notice = <Text style={quietText}>This household is not among your saved households.</Text>;
  } else if (query.isPending) {
    notice = (
      <div role="status" style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}>
        <Spinner size="sm" />
        <Text style={quietText}>Loading the household...</Text>
      </div>
    );
  } else if (query.error instanceof SavedHouseholdUnavailableError) {
    notice = <Text style={quietText}>This household cannot be opened here.</Text>;
  } else if (query.error) {
    notice = (
      <Text role="alert" style={{ ...quietText, color: colors.error }}>
        This household could not be loaded. {query.error.message}
      </Text>
    );
  } else {
    notice = <Text style={quietText}>This household is not among your saved households.</Text>;
  }
  return (
    <Stack style={{ gap: spacing.xl }}>
      {back}
      {notice}
    </Stack>
  );
}

/** The household's heading, its inputs, its run box and "Delete this household". */
function SavedHouseholdContent({
  saved,
  deleting,
  onDelete,
  deleteError,
}: {
  saved: SavedHousehold;
  deleting: boolean;
  onDelete: () => void;
  /** Why the last delete failed, or null. */
  deleteError: string | null;
}) {
  const countryId = useCurrentCountry();
  const variables = useSelector((state: RootState) => state.metadata?.variables);
  const name = savedHouseholdName(saved);
  const summary = `${savedHouseholdDescription(saved, variables)} · saved ${savedOn(saved.createdAt, countryId)}`;
  return (
    <>
      <SavedItemHeading name={name} summary={summary} />
      <HouseholdInputsTable household={saved.household} variables={variables} />
      <HouseholdRunBox savedHousehold={saved} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <DeleteConfirmationDialog
            name={name}
            confirmLabel="Delete household"
            triggerLabel="Delete this household"
            disabled={deleting}
            onConfirm={onDelete}
          />
        </div>
        {deleteError !== null && (
          <Text role="alert" style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
            “{name}” could not be deleted. {deleteError}
          </Text>
        )}
      </div>
    </>
  );
}
