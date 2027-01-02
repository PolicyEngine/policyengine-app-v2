import { IconExternalLink, IconX } from '@tabler/icons-react';
import type { TrackedBill } from '@/api/billFeed';
import { AppLink } from '@/components/AppLink';
import BillStageBadge from '@/components/flagship/bills/BillStageBadge';
import { billCardStats } from '@/components/flagship/LibraryCard';
import { Badge, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { billDateLine, FEDERAL_PLACE, placeName } from '@/libs/flagship/billSessions';
import { BILL_STAGE_LABELS, billStage } from '@/libs/flagship/billStage';
import {
  carryoverText,
  END_BASIS_NOTES,
  formatSessionDates,
  formatSessionLength,
  SESSION_STATUS_LABELS,
  sessionFor,
  sessionProgress,
  sessionStatus,
} from '@/libs/flagship/stateSessions';
import { SESSION_STATUS_FILL } from './sessionStatusStyle';

/** Where PolicyEngine takes analysis requests. */
export const ANALYSIS_REQUEST_EMAIL = 'hello@policyengine.org';

/** A mailto link asking for an analysis, its subject naming the state and session. */
export function analysisRequestHref(stateName: string, sessionName: string): string {
  const subject = `Bill analysis request: ${stateName}, ${sessionName}`;
  return `mailto:${ANALYSIS_REQUEST_EMAIL}?subject=${encodeURIComponent(subject)}`;
}

const labelStyle: React.CSSProperties = {
  margin: 0,
  fontSize: typography.fontSize.xs,
  color: colors.text.secondary,
};

const valueStyle: React.CSSProperties = {
  margin: 0,
  fontSize: typography.fontSize.sm,
  color: colors.text.primary,
};

const sectionLabelStyle: React.CSSProperties = {
  margin: 0,
  fontSize: typography.fontSize.xs,
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  fontWeight: typography.fontWeight.semibold,
  color: colors.text.secondary,
};

/** One analyzed bill: its title as the link to its report, stage, approval date and numbers. */
function PanelBill({
  bill,
  countryId,
  currency,
}: {
  bill: TrackedBill;
  countryId: string;
  currency: string;
}) {
  const stage = billStage(bill.status);
  // The tracker's own words when they say more than the stage ("In committee").
  const rawStatus =
    stage && bill.status.trim().toLowerCase() !== BILL_STAGE_LABELS[stage].toLowerCase()
      ? bill.status
      : '';
  const dated = billDateLine(bill);
  const stats = billCardStats(bill, currency);
  return (
    <li
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.xs,
        padding: `${spacing.md} 0`,
        borderTop: `1px solid ${colors.border.light}`,
      }}
    >
      <AppLink
        to={`/${countryId}/report/bill/${bill.id}`}
        className="tw:no-underline tw:hover:underline"
        style={{
          fontSize: typography.fontSize.sm,
          fontWeight: typography.fontWeight.medium,
          color: colors.text.link,
          lineHeight: 1.4,
        }}
      >
        {bill.title}
      </AppLink>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: spacing.sm,
          fontSize: typography.fontSize.xs,
          color: colors.text.secondary,
        }}
      >
        <BillStageBadge status={bill.status} />
        {[rawStatus, dated].filter(Boolean).join(' · ')}
      </div>
      {stats && <div style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.lg }}>{stats}</div>}
    </li>
  );
}

interface StatePanelProps {
  /** A lowercase state code, or FEDERAL_PLACE. */
  place: string;
  /** The session year the section shows. */
  year: number;
  /**
   * The archive's panel. Its analyses are from before the tracker recorded
   * sessions, some of them years earlier, so it lists them as earlier
   * analyses and shows no session of its own.
   */
  archive?: boolean;
  today: string;
  /** The place's analyzed bills in this section, newest first. */
  bills: TrackedBill[];
  countryId: string;
  currency: string;
  onClose: () => void;
}

/**
 * The selected state's session — dates, length, where it is now, whether
 * bills carry over — and PolicyEngine's analyses of its bills in this
 * section, each linking to its report. Federal bills have no session
 * calendar, and the archive's analyses belong to no one session, so
 * their panels list the bills alone.
 */
export default function StatePanel({
  place,
  year,
  archive = false,
  today,
  bills,
  countryId,
  currency,
  onClose,
}: StatePanelProps) {
  const name = placeName(place);
  const federal = place === FEDERAL_PLACE;
  const showSession = !federal && !archive;
  const session = showSession ? sessionFor(place, year) : undefined;
  const status = sessionStatus(session, today);
  const length = formatSessionLength(session);
  const progress = sessionProgress(session, today, year);
  const carryover = session ? carryoverText(session.carryover) : null;
  const endNote = session ? END_BASIS_NOTES[session.endBasis] : undefined;
  const sessionName = session?.name ?? `${year} session`;
  const headingId = `state-panel-${place}`;

  return (
    <section
      aria-labelledby={headingId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.feature,
        background: colors.background.primary,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: spacing.sm }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h3
            id={headingId}
            style={{
              margin: 0,
              fontSize: typography.fontSize.xl,
              fontWeight: typography.fontWeight.semibold,
              color: colors.text.primary,
            }}
          >
            {name}
          </h3>
          <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
            {federal
              ? 'Bills in Congress follow no state session calendar.'
              : archive
                ? 'Earlier analyses'
                : sessionName}
          </Text>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={`Close ${name}`}
          // The size of the app's small icon buttons (Button size "icon-sm"), larger
          // on a phone. A size in `style` would override the phone's class.
          className="tw:size-8 tw:bg-transparent tw:hover:bg-accent tw:max-sm:size-10"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            border: 'none',
            borderRadius: spacing.radius.element,
            color: colors.text.secondary,
            cursor: 'pointer',
          }}
        >
          <IconX size={16} aria-hidden />
        </button>
      </div>

      {showSession && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
            <span
              aria-hidden
              style={{
                width: 10,
                height: 10,
                borderRadius: '50%',
                background: SESSION_STATUS_FILL[status],
                border: `1px solid ${colors.border.medium}`,
              }}
            />
            <Text
              style={{
                fontSize: typography.fontSize.sm,
                fontWeight: typography.fontWeight.medium,
                color: colors.text.primary,
              }}
            >
              {SESSION_STATUS_LABELS[status]}
              {progress && progress !== SESSION_STATUS_LABELS[status] ? ` · ${progress}` : ''}
            </Text>
          </div>

          <dl
            style={{
              display: 'grid',
              gridTemplateColumns: 'auto 1fr',
              columnGap: spacing.lg,
              rowGap: spacing.xs,
              margin: 0,
              alignItems: 'baseline',
            }}
          >
            <dt style={labelStyle}>Dates</dt>
            <dd style={valueStyle}>{formatSessionDates(session)}</dd>
            {length && (
              <>
                <dt style={labelStyle}>Length</dt>
                <dd style={valueStyle}>{length}</dd>
              </>
            )}
          </dl>

          {(endNote || session?.note) && (
            <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
              {[endNote, session?.note].filter(Boolean).join(' ')}
            </Text>
          )}

          {carryover && (
            <div style={{ display: 'flex', alignItems: 'baseline', gap: spacing.sm }}>
              <Badge
                variant="secondary"
                style={
                  session?.carryover
                    ? { background: colors.primary[50], color: colors.primary[700] }
                    : { background: colors.gray[100], color: colors.text.secondary }
                }
              >
                {carryover.label}
              </Badge>
              <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
                {carryover.explanation}
              </Text>
            </div>
          )}

          {session?.sources[0] && (
            <a
              href={session.sources[0]}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: spacing.xs,
                width: 'fit-content',
                fontSize: typography.fontSize.xs,
                color: colors.text.link,
              }}
            >
              Session dates: source
              <IconExternalLink size={12} aria-hidden />
              <span className="tw:sr-only"> (opens in a new tab)</span>
            </a>
          )}
        </>
      )}

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <h4 style={{ ...sectionLabelStyle, marginBottom: spacing.xs }}>
          Analyzed bills{bills.length > 0 ? ` · ${bills.length}` : ''}
        </h4>
        {bills.length > 0 ? (
          <ul
            aria-label={`${name} bills analyzed`}
            style={{ listStyle: 'none', margin: 0, padding: 0 }}
          >
            {bills.map((bill) => (
              <PanelBill key={bill.id} bill={bill} countryId={countryId} currency={currency} />
            ))}
          </ul>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.primary }}>
              {archive
                ? `No earlier PolicyEngine analyses of ${name}’s bills.`
                : `No PolicyEngine analyses of ${name}’s ${year} bills yet.`}
            </Text>
            {/* Requests are for the current sessions, which have their own sections. */}
            {!archive && (
              <a
                href={analysisRequestHref(name, sessionName)}
                style={{
                  width: 'fit-content',
                  fontSize: typography.fontSize.sm,
                  color: colors.text.link,
                }}
              >
                Request an analysis
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
