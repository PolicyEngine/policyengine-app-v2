import { IconPlus } from '@tabler/icons-react';
import NewHouseholdView from '@/components/flagship/household/NewHouseholdView';
import SavedHouseholdsList from '@/components/flagship/household/SavedHouseholdsList';
import SavedHouseholdView from '@/components/flagship/household/SavedHouseholdView';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Button, Stack, Title } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useSavedHouseholdStore } from '@/hooks/useSavedHouseholds';

/**
 * The new household's address, `/{country}/households/new`: no saved
 * household's ID is this word, since each is a user-household association's.
 */
export const NEW_HOUSEHOLD_ID = 'new';

/**
 * App v3's saved households: the list (`/{country}/households`), to rename
 * or delete each, each household's own page (`/{country}/households/{id}`,
 * the ID of its user-household association), opened from the list, and a
 * new household's page (`/{country}/households/new`), opened from "New
 * household", as "Reforms" opens Build from "New reform". Saved households
 * live on API v2's `/v2/households` and `/v2/user-households`. Like
 * Reforms, the page waits for the model catalog and loads the model's
 * variables, which the descriptions read, and fills the content area within
 * the shell's side margin.
 */
export default function SavedHouseholdsPage({
  savedHouseholdId,
}: {
  /** The household whose own page shows, or `NEW_HOUSEHOLD_ID`; the list without one. */
  savedHouseholdId?: string;
}) {
  const countryId = useCurrentCountry();
  const navigation = useAppNavigate();
  const listPath = `/${countryId}/households`;
  // Without accounts nothing can be saved: the new household's address says
  // so as a saved household's does.
  const { store } = useSavedHouseholdStore();

  if (savedHouseholdId === NEW_HOUSEHOLD_ID && store) {
    return (
      <WorkspaceLayout>
        <NewHouseholdView
          onDiscard={() => navigation.push(listPath)}
          onSaved={() => navigation.replace(listPath)}
        />
      </WorkspaceLayout>
    );
  }

  if (savedHouseholdId) {
    return (
      <WorkspaceLayout>
        <SavedHouseholdView
          key={savedHouseholdId}
          savedHouseholdId={savedHouseholdId}
          onBack={() => navigation.push(listPath)}
          onDeleted={() => navigation.replace(listPath)}
        />
      </WorkspaceLayout>
    );
  }

  return (
    <WorkspaceLayout>
      <Stack style={{ gap: spacing.xl }}>
        {/* No sentence under the heading, as Reforms has none. Its action sits where Reforms' does. */}
        <Stack
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing.md,
            // On a narrow screen the action moves under the title.
            flexWrap: 'wrap',
          }}
        >
          <Title order={1} style={{ margin: 0 }}>
            Your households
          </Title>
          {store && (
            <Button onClick={() => navigation.push(`${listPath}/${NEW_HOUSEHOLD_ID}`)}>
              New household
              <IconPlus size={16} />
            </Button>
          )}
        </Stack>
        <SavedHouseholdsList
          onOpen={(saved) => navigation.push(`${listPath}/${encodeURIComponent(saved.id)}`)}
        />
      </Stack>
    </WorkspaceLayout>
  );
}
