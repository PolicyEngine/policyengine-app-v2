import { colors, spacing } from '@/designTokens';

/** A failed load at the top of a report's overview, in a dashed box. */
export default function LeadError({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        padding: spacing.lg,
        border: `1px dashed ${colors.border.light}`,
        borderRadius: spacing.radius.feature,
      }}
    >
      {children}
    </div>
  );
}
