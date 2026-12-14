import { useId } from 'react';
import { Button, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

/** What the question asks, which also names it for screen readers. */
export const NEW_RUN_QUESTION = 'Show the new results on the link?';

interface ReportNewRunQuestionProps {
  /** Saves the new run as the saved report's current run. */
  onYes: () => void;
  /** Leaves the current run as it is; the page keeps showing the new run. */
  onNotNow: () => void;
  /** The new run is being saved as the current run. */
  saving: boolean;
}

/**
 * Asked once, above the results, when the owner's re-run of a saved report
 * whose owner chooses its current run has succeeded: the page shows the
 * new run (`?run=`), while the report's link still shows its earlier
 * results until the owner makes the new run current (Anthony's decision
 * of 2026-12-10). It goes below the notice that links back to the current
 * results (Anthony's decision of 2026-12-10, 1A).
 */
export default function ReportNewRunQuestion({
  onYes,
  onNotNow,
  saving,
}: ReportNewRunQuestionProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      style={{
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
      }}
    >
      <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
        <Text
          id={titleId}
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
            color: colors.text.primary,
          }}
        >
          {NEW_RUN_QUESTION}
        </Text>
        <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
          The re-run finished. Anyone who opens this report&apos;s link still sees its earlier
          results.
        </Text>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button size="sm" onClick={onYes} disabled={saving}>
            {saving ? 'Saving…' : 'Yes'}
          </Button>
          <Button size="sm" variant="outline" onClick={onNotNow} disabled={saving}>
            Not now
          </Button>
        </div>
      </Stack>
    </section>
  );
}
