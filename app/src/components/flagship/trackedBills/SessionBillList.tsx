import { useState, type ReactNode } from 'react';
import type { TrackedBill } from '@/api/billFeed';
import BillStageBadge from '@/components/flagship/bills/BillStageBadge';
import { billCardStats, LibraryCard } from '@/components/flagship/LibraryCard';
import { CARD_GRID_STYLE } from '@/components/flagship/states';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { billPlace } from '@/libs/flagship/billFilters';
import { introducedLine } from '@/libs/flagship/billOverview';
import { billDateLine } from '@/libs/flagship/billSessions';

/** How many bills the list shows at first, and how many more each "Show more" adds. */
export const LIST_PAGE_SIZE = 20;

interface SessionBillListProps {
  /** The bills to list, newest approval first. */
  bills: TrackedBill[];
  currency: string;
  onOpen: (bill: TrackedBill) => void;
  /** What to show when there are none. */
  empty: ReactNode;
}

/** "Approved January 20, 2027 · Introduced January 12, 2027 by Jane Doe (R-7) · 2027 session". */
function billDetail(bill: TrackedBill): string | undefined {
  return [billDateLine(bill), introducedLine(bill)].filter(Boolean).join(' · ') || undefined;
}

/**
 * A section's list view: every bill PolicyEngine published in the
 * section, across states, the latest approved first, a page at a time.
 * Remount it (a new `key`) to start again from the first page.
 */
export default function SessionBillList({ bills, currency, onOpen, empty }: SessionBillListProps) {
  const [shown, setShown] = useState(LIST_PAGE_SIZE);

  if (bills.length === 0) {
    return <>{empty}</>;
  }

  const visible = bills.slice(0, shown);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}>
      <ul
        aria-label="Bills analyzed"
        style={{ ...CARD_GRID_STYLE, listStyle: 'none', margin: 0, padding: 0 }}
      >
        {visible.map((bill) => (
          <li key={bill.id}>
            <LibraryCard
              eyebrow={billPlace(bill)}
              badge={<BillStageBadge status={bill.status} />}
              title={bill.title}
              body={bill.summary}
              detail={billDetail(bill)}
              stats={billCardStats(bill, currency)}
              onClick={() => onOpen(bill)}
            />
          </li>
        ))}
      </ul>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: spacing.md,
          flexWrap: 'wrap',
        }}
      >
        <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
          Showing {visible.length} of {bills.length}
        </Text>
        {visible.length < bills.length && (
          <Button size="sm" variant="outline" onClick={() => setShown(shown + LIST_PAGE_SIZE)}>
            Show more
          </Button>
        )}
      </div>
    </div>
  );
}
