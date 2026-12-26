import { Text } from '@/components/ui';
import { colors, typography } from '@/designTokens';

/**
 * Above a saved report's current results, opened by a link that names a run
 * of the report before its owner changed it: that run belongs to the
 * settings the report had then, which its link no longer shows.
 */
export default function ReportChangedNotice() {
  return (
    <Text
      role="status"
      style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}
    >
      This report has changed since this link was made. These are its current results.
    </Text>
  );
}
