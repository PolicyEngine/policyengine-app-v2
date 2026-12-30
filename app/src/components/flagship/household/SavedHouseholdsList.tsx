import { useState } from 'react';
import { useSelector } from 'react-redux';
import type { ListedSavedHousehold, SavedHousehold } from '@/api/savedHouseholdStore';
import { RenameIngredientModal } from '@/components/common/RenameIngredientModal';
import {
  savedHouseholdDescription,
  savedHouseholdName,
  savedHouseholdsNotice,
} from '@/components/flagship/household/savedHouseholdDisplay';
import SavedItemRow, { SavedItemList } from '@/components/flagship/SavedItemRow';
import {
  useDeleteSavedHousehold,
  useRenameSavedHousehold,
  useSavedHouseholds,
} from '@/hooks/useSavedHouseholds';
import { MAX_STORE_NAME_LENGTH } from '@/libs/flagship/storeText';
import type { RootState } from '@/store';

/**
 * The session's saved households, each in the row every saved item has:
 * its name and who it describes, which open its own page, with Rename and
 * Delete. A saved household that cannot open is listed without a page,
 * and can still be renamed or deleted. A failed rename keeps its dialog
 * open with the reason; a failed delete names the household and the
 * reason above the list.
 */
export default function SavedHouseholdsList({
  onOpen,
}: {
  /** Opens a saved household's own page. */
  onOpen: (saved: SavedHousehold) => void;
}) {
  const variables = useSelector((state: RootState) => state.metadata?.variables);
  const { available, savedHouseholds, isLoading, error } = useSavedHouseholds();
  const renameHousehold = useRenameSavedHousehold();
  const deleteHousehold = useDeleteSavedHousehold();
  const [renaming, setRenaming] = useState<ListedSavedHousehold | null>(null);
  const [deleting, setDeleting] = useState<ListedSavedHousehold | null>(null);

  const notice = savedHouseholdsNotice({
    available,
    isLoading,
    error,
    count: savedHouseholds.length,
  });
  if (notice) {
    return notice;
  }

  const openRename = (saved: ListedSavedHousehold) => {
    // An earlier rename's failure belongs to the household it was tried on.
    renameHousehold.reset();
    setRenaming(saved);
  };

  const remove = (saved: ListedSavedHousehold) => {
    setDeleting(saved);
    deleteHousehold.mutate(saved.id);
  };

  return (
    <>
      <SavedItemList
        removalFailure={
          deleteHousehold.isError && deleting
            ? {
                kind: 'delete',
                name: savedHouseholdName(deleting),
                reason: deleteHousehold.error.message,
              }
            : null
        }
      >
        {savedHouseholds.map((saved) => (
          <SavedItemRow
            key={saved.id}
            name={savedHouseholdName(saved)}
            description={savedHouseholdDescription(saved, variables)}
            onOpen={saved.unavailable ? undefined : () => onOpen(saved)}
            onRename={() => openRename(saved)}
            removal={{
              kind: 'delete',
              confirmLabel: 'Delete household',
              onConfirm: () => remove(saved),
            }}
            busy={deleteHousehold.isPending}
          />
        ))}
      </SavedItemList>
      <RenameIngredientModal
        opened={!!renaming}
        onClose={() => setRenaming(null)}
        currentLabel={renaming?.label ?? ''}
        ingredientType="household"
        maxLength={MAX_STORE_NAME_LENGTH}
        isLoading={renameHousehold.isPending}
        submissionError={renameHousehold.error?.message ?? null}
        onRename={async (label) => {
          if (!renaming) {
            return;
          }
          const renamedId = renaming.id;
          try {
            await renameHousehold.mutateAsync({ savedHouseholdId: renamedId, label });
            // Another household's rename may have opened since: it stays open.
            setRenaming((current) => (current?.id === renamedId ? null : current));
          } catch {
            // The dialog shows the reason and stays open.
          }
        }}
      />
    </>
  );
}
