import SavedHouseholdsList from '@/components/flagship/household/SavedHouseholdsList';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Stack, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/**
 * App v3's list of saved households (`/{country}/households`), to open in
 * Build, rename or delete. Saved households live on API v2's
 * `/v2/households` and `/v2/user-households`. Like Reforms, the page waits
 * for the model catalog and loads the model's variables, which the list's
 * descriptions read, and fills the content area within the shell's side
 * margin.
 */
export default function SavedHouseholdsPage() {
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
        <SavedHouseholdsList />
      </Stack>
    </WorkspaceLayout>
  );
}
