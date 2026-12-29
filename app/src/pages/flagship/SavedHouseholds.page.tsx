import SavedHouseholdsList from '@/components/flagship/household/SavedHouseholdsList';
import SavedHouseholdView from '@/components/flagship/household/SavedHouseholdView';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Stack, Title } from '@/components/ui';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';

/** Not built yet: the new household's address, `/{country}/households/new`. */
export const NEW_HOUSEHOLD_ID = 'new';

/**
 * App v3's saved households: the list (`/{country}/households`), to rename
 * or delete each, and each household's own page
 * (`/{country}/households/{id}`, the ID of its user-household association),
 * opened from the list. Saved households live on API v2's
 * `/v2/households` and `/v2/user-households`. Like Reforms, the page waits
 * for the model catalog and loads the model's variables, which the
 * descriptions read, and fills the content area within the shell's side
 * margin.
 */
export default function SavedHouseholdsPage({
  savedHouseholdId,
}: {
  /** The household whose own page shows; the list without one. */
  savedHouseholdId?: string;
}) {
  const countryId = useCurrentCountry();
  const navigation = useAppNavigate();
  const listPath = `/${countryId}/households`;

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
        {/* No sentence under the heading, as Reforms has none. */}
        <Title order={1} style={{ margin: 0 }}>
          Your households
        </Title>
        <SavedHouseholdsList
          onOpen={(saved) => navigation.push(`${listPath}/${encodeURIComponent(saved.id)}`)}
        />
      </Stack>
    </WorkspaceLayout>
  );
}
