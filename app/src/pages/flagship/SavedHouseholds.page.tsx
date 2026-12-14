import SavedHouseholdsList from '@/components/flagship/household/SavedHouseholdsList';
import { Stack, Text, Title } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/**
 * App v3's list of saved households (API v2's `/v2/households` and
 * `/v2/user-households`), to rename or delete. No route renders this page
 * yet: `pages/flagship/householdEntryPoints.ts` says what that takes.
 */
export default function SavedHouseholdsPage() {
  return (
    <Stack className="tw:w-full tw:max-w-4xl" style={{ gap: spacing.xl }}>
      <Stack style={{ gap: spacing.xs }}>
        <Title order={1} style={{ margin: 0 }}>
          Your households
        </Title>
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          Households you have saved. Choose one when you run a household report.
        </Text>
      </Stack>
      <SavedHouseholdsList />
    </Stack>
  );
}
