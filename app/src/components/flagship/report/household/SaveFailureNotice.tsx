import { Text } from '@/components/ui';
import { colors, typography } from '@/designTokens';

/** What the page says when API v2 did not store a change to the saved report. */
export const notSavedMessage = (error: unknown) =>
  `The change was not saved: ${error instanceof Error ? error.message : String(error)}`;

/** A failed change to the saved report, on the Household tab or in the report's settings. */
export default function SaveFailureNotice({ message }: { message: string }) {
  return (
    <Text role="alert" style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.error }}>
      {message}
    </Text>
  );
}
