import { useContext, useId, type CSSProperties, type ReactNode } from 'react';
import type { Icon } from '@tabler/icons-react';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { colors, spacing, typography } from '@/designTokens';

/** The frame of every card in a report's Overview, a button or a section. */
export const reportCardStyle: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  minWidth: 0,
  padding: spacing['2xl'],
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.feature,
  background: colors.background.primary,
  fontFamily: typography.fontFamily.primary,
};

/** The row a card's icon and title share. */
export const reportCardTitleStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: spacing.md,
  margin: 0,
  fontSize: typography.fontSize.lg,
  fontWeight: typography.fontWeight.semibold,
  color: colors.text.primary,
};

/** A card's icon, in the color and size every report card gives it. */
export function ReportCardIcon({ icon: CardIcon }: { icon: Icon }) {
  return <CardIcon size={24} stroke={1.5} color={colors.primary[700]} aria-hidden />;
}

/**
 * One titled card of a report's Overview: "Policy changes" on both kinds of
 * report, and a household report's result and inputs. On a published
 * report's page it is a figure.
 */
export default function ReportCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon: Icon;
  children: ReactNode;
}) {
  const headingId = useId();
  const { look } = useContext(ReportLookContext);
  if (look === 'article') {
    return <ReportFigure title={title}>{children}</ReportFigure>;
  }
  return (
    <section aria-labelledby={headingId} style={{ ...reportCardStyle, gap: spacing.md }}>
      <h2 id={headingId} style={reportCardTitleStyle}>
        <ReportCardIcon icon={icon} />
        {title}
      </h2>
      {children}
    </section>
  );
}
