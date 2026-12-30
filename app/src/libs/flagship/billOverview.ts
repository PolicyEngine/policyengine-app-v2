import type { BillSponsor, TrackedBill } from '@/api/billFeed';
import { CALCULATOR_URL } from '@/constants';

/**
 * "January 12, 2027" from an ISO date or timestamp. It reads the first ten
 * characters as a local date, so the day does not shift with the time zone.
 */
export function formatLongDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * "Jane Doe (R-7)" from a sponsor's party initial and district. Without a
 * party there is no tag, since a bare district number reads as nothing;
 * committees ("Ways and Means") never have one.
 */
function sponsorLabel(sponsor: BillSponsor): string {
  const initial = sponsor.entityType === 'organization' ? undefined : sponsor.party?.charAt(0);
  if (!initial) {
    return sponsor.name;
  }
  return `${sponsor.name} (${[initial, sponsor.district].filter(Boolean).join('-')})`;
}

/**
 * The session as readers know it. The tracker stores the OpenStates session
 * identifier ("2027_28", "20272028"), so only a name with a space ("2027-2028
 * Regular Session") is shown as written; otherwise the line reads "2027
 * session" from the session's start year.
 */
function sessionText(session: TrackedBill['session']): string {
  const name = session?.name;
  if (name && /\s/.test(name)) {
    return /session/i.test(name) ? name : `${name} session`;
  }
  if (session?.year) {
    return `${session.year} session`;
  }
  return name && /^\d{4}$/.test(name) ? `${name} session` : '';
}

/**
 * "Introduced January 12, 2027 by Jane Doe (R-7) and 3 others · 2027
 * session", from the import's fields; empty for older analyses.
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
    parts.push(
      `Introduced${bill.introducedDate ? ` ${formatLongDate(bill.introducedDate)}` : ''}${by}`
    );
  }
  const session = sessionText(bill.session);
  if (session) {
    parts.push(session);
  }
  return parts.join(' · ');
}

/** A saved App v3 report's path: country, then the report's UUID. */
const SAVED_REPORT_PATH =
  /^\/[a-z]{2}\/report\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/?$/i;

/** The hosts a saved report's URL may name: the website's and the calculator's. */
const SAVED_REPORT_HOSTS = new Set([
  'policyengine.org',
  'www.policyengine.org',
  'app.policyengine.org',
]);

/**
 * The link to the saved App v3 report the bill's review approved, or null.
 * The tracker stores policyengine.org's report URL, but saved reports open
 * on the calculator (app.policyengine.org), so the link goes there with the
 * same path. Anything else (another host, plain http, another kind of page,
 * a URL that doesn't parse) gets no link, since the feed's text reaches an
 * href.
 */
export function approvedReportHref(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' &&
      SAVED_REPORT_HOSTS.has(parsed.hostname) &&
      SAVED_REPORT_PATH.test(parsed.pathname)
      ? `${CALCULATOR_URL}${parsed.pathname.replace(/\/$/, '')}`
      : null;
  } catch {
    return null;
  }
}
