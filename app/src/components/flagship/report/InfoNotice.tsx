import { useId, type ReactNode } from 'react';
import { IconInfoCircle } from '@tabler/icons-react';
import { Button, Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';

interface InfoNoticeProps {
  title: string;
  /** Names the region; without it, its title does. */
  label?: string;
  /** Text under the title. */
  children?: ReactNode;
  /** One button under the text. */
  action?: { label: string; onClick: () => void };
}

/**
 * The information box above a report's results: a teal-tinted box with
 * a teal border and an information icon, then its title, any text, and
 * at most one button. Every notice of this look draws it, so a change to
 * the look applies to them all.
 */
export default function InfoNotice({ title, label, children, action }: InfoNoticeProps) {
  const titleId = useId();
  return (
    <section
      aria-label={label}
      aria-labelledby={label ? undefined : titleId}
      style={{
        display: 'flex',
        gap: spacing.md,
        padding: `${spacing.md} ${spacing.lg}`,
        border: `1px solid ${colors.primary[200]}`,
        borderRadius: spacing.radius.feature,
        background: colors.primary[50],
      }}
    >
      <IconInfoCircle
        size={18}
        aria-hidden
        style={{ flexShrink: 0, marginTop: 2, color: colors.primary[600] }}
      />
      <Stack style={{ gap: spacing.xs, minWidth: 0 }}>
        <Text
          id={titleId}
          style={{
            margin: 0,
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.semibold,
            color: colors.text.primary,
          }}
        >
          {title}
        </Text>
        {children}
        {action && (
          <Button
            size="sm"
            onClick={action.onClick}
            // 8px under the text: the column's 4px gap and 4px more.
            style={{ alignSelf: 'flex-start', marginTop: spacing.xs }}
          >
            {action.label}
          </Button>
        )}
      </Stack>
    </section>
  );
}
