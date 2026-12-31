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
  /** One button to the right of the text. */
  action?: { label: string; onClick: () => void };
}

/**
 * The information box above a report's results: a teal-tinted box with
 * a teal border and an information icon, then its title in the regular
 * weight, any text under it, and at most one button to the right of the
 * text, which moves under it when the box is too narrow for both (Anthony,
 * 2026-12-30: "Make the text not bold" and "Put the refresh button to the
 * right of the text"). Every notice of this look draws it, so a change to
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
        flexWrap: 'wrap',
        alignItems: 'center',
        columnGap: spacing.lg,
        rowGap: spacing.sm,
        padding: `${spacing.md} ${spacing.lg}`,
        border: `1px solid ${colors.primary[200]}`,
        borderRadius: spacing.radius.feature,
        background: colors.primary[50],
      }}
    >
      <div style={{ display: 'flex', gap: spacing.md, minWidth: 0 }}>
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
              fontWeight: typography.fontWeight.normal,
              color: colors.text.primary,
            }}
          >
            {title}
          </Text>
          {children}
        </Stack>
      </div>
      {action && (
        <Button size="sm" onClick={action.onClick}>
          {action.label}
        </Button>
      )}
    </section>
  );
}
