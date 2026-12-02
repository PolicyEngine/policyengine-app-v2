import type { TrackedBill } from '@/api/billFeed';

function longDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/** "Jane Doe (R-7)" from a sponsor's party initial and district. */
function sponsorLabel(sponsor: NonNullable<TrackedBill['sponsors']>[number]): string {
  const tag = [sponsor.party?.charAt(0), sponsor.district].filter(Boolean).join('-');
  return tag ? `${sponsor.name} (${tag})` : sponsor.name;
}

/**
 * "Introduced January 12, 2027 by Jane Doe (R-7) and 3 others · 2027-2028
 * Regular Session", from the import's fields; empty for older analyses.
 */
export function introducedLine(bill: TrackedBill): string {
  const sponsors = bill.sponsors ?? [];
  const lead = sponsors.filter((sponsor) => sponsor.primary);
  const named = (lead.length ? lead : sponsors).slice(0, 2);
  const others = sponsors.length - named.length;
  const by = named.length
    ? ` by ${named.map(sponsorLabel).join(' and ')}${
        others > 0 ? ` and ${others} other${others === 1 ? '' : 's'}` : ''
      }`
    : '';
  const parts = [];
  if (bill.introducedDate || by) {
    parts.push(`Introduced${bill.introducedDate ? ` ${longDate(bill.introducedDate)}` : ''}${by}`);
  }
  const session = bill.session?.name ?? (bill.session?.year ? String(bill.session.year) : '');
  if (session) {
    parts.push(/session/i.test(session) ? session : `${session} session`);
  }
  return parts.join(' · ');
}
