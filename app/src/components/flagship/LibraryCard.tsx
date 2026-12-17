import { IconExternalLink } from '@tabler/icons-react';
import type { TrackedBill } from '@/api/billFeed';
import { Stack, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { formatBudgetaryImpact } from '@/utils/formatPowers';

/**
 * The card the Reforms library and the Tracked bills section list: an
 * eyebrow with an optional badge and link, a title, a short body and a
 * row of headline numbers. The whole card is one button.
 */

/** Small-caps muted eyebrow — the one structural label cards carry. */
function Eyebrow({ children }: { children: React.ReactNode }) {
  return (
    <Text
      style={{
        fontSize: 11,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        color: colors.text.secondary,
        fontWeight: typography.fontWeight.semibold,
      }}
    >
      {children}
    </Text>
  );
}

function clamp(lines: number): React.CSSProperties {
  return {
    display: '-webkit-box',
    WebkitLineClamp: lines,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  };
}

export function LibraryCard({
  eyebrow,
  badge,
  title,
  body,
  detail,
  stats,
  linkUrl,
  onClick,
}: {
  eyebrow: string;
  /** Beside the eyebrow, e.g. a bill's stage. */
  badge?: React.ReactNode;
  title: string;
  body: string;
  /** A quiet line under the body, e.g. who introduced a bill and when. */
  detail?: string;
  stats?: React.ReactNode;
  linkUrl?: string;
  onClick: () => void;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        height: '100%',
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: 12,
        background: colors.background.primary,
        cursor: 'pointer',
        textAlign: 'left',
        fontFamily: typography.fontFamily.primary,
        transition: 'border-color 120ms, box-shadow 120ms, transform 120ms',
        boxSizing: 'border-box',
      }}
      onMouseEnter={(event) => {
        event.currentTarget.style.borderColor = colors.primary[500];
        event.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.06)';
        event.currentTarget.style.transform = 'translateY(-1px)';
      }}
      onMouseLeave={(event) => {
        event.currentTarget.style.borderColor = colors.border.light;
        event.currentTarget.style.boxShadow = 'none';
        event.currentTarget.style.transform = 'none';
      }}
    >
      <Stack style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
        <Eyebrow>{eyebrow}</Eyebrow>
        {badge}
        <div style={{ flex: 1 }} />
        {linkUrl && (
          <a
            href={linkUrl}
            target="_blank"
            rel="noreferrer"
            aria-label="Bill text"
            onClick={(event) => event.stopPropagation()}
            // A fingertip wide on a phone, without moving the card's lines.
            className="tw:max-sm:-my-3 tw:max-sm:-mr-3 tw:max-sm:size-10 tw:max-sm:items-center tw:max-sm:justify-center"
            style={{ display: 'inline-flex', color: colors.text.secondary }}
          >
            <IconExternalLink size={13} />
          </a>
        )}
      </Stack>
      <Text
        style={{
          fontSize: typography.fontSize.base,
          fontWeight: typography.fontWeight.medium,
          color: colors.text.primary,
          lineHeight: 1.35,
          ...clamp(2),
        }}
      >
        {title}
      </Text>
      {body && (
        <Text
          style={{
            fontSize: typography.fontSize.sm,
            color: colors.text.secondary,
            lineHeight: 1.5,
            ...clamp(2),
          }}
        >
          {body}
        </Text>
      )}
      {detail && (
        <Text
          style={{
            fontSize: typography.fontSize.xs,
            color: colors.text.secondary,
            lineHeight: 1.5,
            ...clamp(2),
          }}
        >
          {detail}
        </Text>
      )}
      {stats && (
        <div
          style={{
            marginTop: 'auto',
            paddingTop: spacing.sm,
            borderTop: `1px solid ${colors.border.light}`,
            display: 'flex',
            gap: spacing.lg,
            flexWrap: 'wrap',
          }}
        >
          {stats}
        </div>
      )}
    </div>
  );
}

/** One headline number on a card: value in teal, quiet label after. */
export function CardStat({ value, label }: { value: string; label: string }) {
  return (
    <Text style={{ fontSize: typography.fontSize.sm, whiteSpace: 'nowrap' }}>
      <span style={{ color: colors.primary[700], fontWeight: typography.fontWeight.semibold }}>
        {value}
      </span>{' '}
      <span style={{ color: colors.text.secondary }}>{label}</span>
    </Text>
  );
}

/**
 * A bill card's headline numbers: the change in revenue and in the poverty
 * rate, from the tracker's stored run; none when it has neither.
 */
export function billCardStats(bill: TrackedBill, currency: string): React.ReactNode {
  const stats: React.ReactNode[] = [];
  const revenue = bill.impacts?.revenue;
  if (typeof revenue === 'number') {
    const { display, label } = formatBudgetaryImpact(revenue);
    stats.push(
      <CardStat
        key="revenue"
        value={`${revenue < 0 ? '\u2212' : '+'}${currency}${display}${label ? ` ${label}` : ''}`}
        label="revenue"
      />
    );
  }
  const poverty = bill.impacts?.povertyPercentChange;
  if (typeof poverty === 'number') {
    stats.push(
      <CardStat
        key="poverty"
        value={`${poverty > 0 ? '+' : '\u2212'}${Math.abs(poverty).toFixed(1)}%`}
        label="poverty"
      />
    );
  }
  return stats.length > 0 ? stats : undefined;
}
