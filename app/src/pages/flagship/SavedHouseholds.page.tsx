import { useState } from 'react';
import SavedHouseholdsList from '@/components/flagship/household/SavedHouseholdsList';
import SavedHouseholdView from '@/components/flagship/household/SavedHouseholdView';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Stack, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useSavedHouseholds } from '@/hooks/useSavedHouseholds';

/**
 * App v3's saved households (`/{country}/households`): the list, to rename
 * or delete each, and each household's own page, opened from the list as
 * a saved reform's page opens from Reforms. Saved households live on API
 * v2's `/v2/households` and `/v2/user-households`. Like Reforms, the page
 * waits for the model catalog and loads the model's variables, which the
 * descriptions read, and fills the content area within the shell's side
 * margin.
 */
export default function SavedHouseholdsPage() {
  const { savedHouseholds } = useSavedHouseholds();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // Gone once deleted, or no longer one that opens: the list shows again.
  const selected = savedHouseholds.find((saved) => saved.id === selectedId && !saved.unavailable);

  if (selected && !selected.unavailable) {
    return (
      <WorkspaceLayout>
        <SavedHouseholdView key={selected.id} saved={selected} onBack={() => setSelectedId(null)} />
      </WorkspaceLayout>
    );
  }

  return (
    <WorkspaceLayout>
      <Stack style={{ gap: spacing.xl }}>
        <Stack style={{ gap: spacing.xs }}>
          <Title order={1} style={{ margin: 0 }}>
            Your households
          </Title>
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
          >
            Households you have saved. Choose one when you run a household report.
          </Text>
        </Stack>
        <SavedHouseholdsList onOpen={(saved) => setSelectedId(saved.id)} />
      </Stack>
    </WorkspaceLayout>
  );
}
