import { useSelector } from 'react-redux';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import BackToListLink from '@/components/flagship/BackToListLink';
import DeleteConfirmationDialog from '@/components/flagship/DeleteConfirmationDialog';
import HouseholdInputsTable from '@/components/flagship/household/HouseholdInputsTable';
import {
  savedHouseholdDescription,
  savedHouseholdName,
} from '@/components/flagship/household/savedHouseholdDisplay';
import { SavedItemHeading, savedOn } from '@/components/flagship/SavedReformView';
import { Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useDeleteSavedHousehold } from '@/hooks/useSavedHouseholds';
import type { RootState } from '@/store';

/**
 * A saved household's own page, laid out as a saved reform's page is: the
 * way back to the list, its name with who it describes and when it was
 * saved, its inputs, and "Delete this household" last, at the left.
 * Deleted, it goes back to the list.
 */
export default function SavedHouseholdView({
  saved,
  onBack,
}: {
  saved: SavedHousehold;
  /** Back to the list of saved households: "All households", or once deleted. */
  onBack: () => void;
}) {
  const countryId = useCurrentCountry();
  const variables = useSelector((state: RootState) => state.metadata?.variables);
  const deleteHousehold = useDeleteSavedHousehold();
  const name = savedHouseholdName(saved);
  const summary = `${savedHouseholdDescription(saved, variables)} · saved ${savedOn(saved.createdAt, countryId)}`;
  return (
    <Stack style={{ gap: spacing.xl }}>
      <BackToListLink onClick={onBack}>All households</BackToListLink>
      <SavedItemHeading name={name} summary={summary} />
      <HouseholdInputsTable household={saved.household} variables={variables} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
        <div style={{ display: 'flex', justifyContent: 'flex-start' }}>
          <DeleteConfirmationDialog
            name={name}
            confirmLabel="Delete household"
            triggerLabel="Delete this household"
            disabled={deleteHousehold.isPending}
            onConfirm={() => deleteHousehold.mutate(saved.id, { onSuccess: onBack })}
          />
        </div>
        {deleteHousehold.isError && (
          <Text role="alert" style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
            “{name}” could not be deleted. {deleteHousehold.error.message}
          </Text>
        )}
      </div>
    </Stack>
  );
}
