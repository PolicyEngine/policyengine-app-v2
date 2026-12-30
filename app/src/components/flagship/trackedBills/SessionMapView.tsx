import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import { STATE_NAMES, type TrackedBill } from '@/api/billFeed';
import { Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { FEDERAL_PLACE, type PlaceGroup } from '@/libs/flagship/billSessions';
import {
  formatShortDate,
  SESSION_STATUS_LABELS,
  sessionFor,
  sessionProgress,
  sessionStatus,
  type SessionStatus,
} from '@/libs/flagship/stateSessions';
import SessionMapSkeleton from './SessionMapSkeleton';
import { LEGEND_STATUSES, SESSION_STATUS_FILL } from './sessionStatusStyle';
import StatePanel from './StatePanel';

// The map module (react-simple-maps, d3) loads after the page's first paint.
const SessionMap = lazy(() => import('./SessionMap'));

/** The 50 states and DC, as the map keys them. */
const MAP_CODES = Object.keys(STATE_NAMES);

interface SessionMapViewProps {
  /** The session year the map shows. */
  year: number;
  /** The archive section, whose state panel lists earlier analyses with no session. */
  archive?: boolean;
  today: string;
  /** The section's bills by place, states alphabetical and federal last. */
  groups: PlaceGroup<TrackedBill>[];
  /** The selected place: a lowercase state code, FEDERAL_PLACE, or none. */
  place: string | null;
  onSelect: (place: string | null) => void;
  countryId: string;
  currency: string;
  /** What to say under the map when the section has no analyses yet. */
  emptyNote: ReactNode;
}

const legendLabel = (statuses: SessionStatus[], year: number) =>
  statuses.length > 1 ? `No ${year} session or dates not set` : SESSION_STATUS_LABELS[statuses[0]];

/**
 * A section's map view: the session map with its legend and the states
 * that have analyses as buttons under it, and beside it (below it on a
 * narrow screen) the selected state's panel.
 */
export default function SessionMapView({
  year,
  archive = false,
  today,
  groups,
  place,
  onSelect,
  countryId,
  currency,
  emptyNote,
}: SessionMapViewProps) {
  const { statuses, progress } = useMemo(() => {
    const byCode: Record<string, SessionStatus> = {};
    const lines: Record<string, string> = {};
    for (const code of MAP_CODES) {
      const session = sessionFor(code, year);
      byCode[code] = sessionStatus(session, today);
      lines[code] = sessionProgress(session, today, year);
    }
    return { statuses: byCode, progress: lines };
  }, [year, today]);

  const counts = useMemo(
    () =>
      Object.fromEntries(
        groups
          .filter((group) => group.key !== FEDERAL_PLACE)
          .map((group) => [group.key.toUpperCase(), group.bills.length])
      ),
    [groups]
  );

  const legendCounts = (keys: SessionStatus[]) =>
    MAP_CODES.filter((code) => keys.includes(statuses[code])).length;

  const selectedGroup = place ? groups.find((group) => group.key === place) : undefined;

  return (
    <div className="tw:grid tw:items-start tw:gap-4 tw:lg:grid-cols-[minmax(0,1fr)_360px]">
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.md,
          padding: spacing.lg,
          border: `1px solid ${colors.border.light}`,
          borderRadius: spacing.radius.feature,
          background: colors.background.primary,
          minWidth: 0,
        }}
      >
        <Suspense fallback={<SessionMapSkeleton />}>
          <SessionMap
            year={year}
            statuses={statuses}
            progress={progress}
            counts={counts}
            selected={place && place !== FEDERAL_PLACE ? place.toUpperCase() : null}
            onSelect={(code) => onSelect(code.toLowerCase())}
            archive={archive}
          />
        </Suspense>

        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.xs }}>
          <Text style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}>
            Session status on {formatShortDate(today, true)}
          </Text>
          <ul
            aria-label="Map legend"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: `${spacing.xs} ${spacing.lg}`,
              listStyle: 'none',
              margin: 0,
              padding: 0,
            }}
          >
            {LEGEND_STATUSES.map((keys) => (
              <li
                key={keys.join('-')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: spacing.xs,
                  fontSize: typography.fontSize.xs,
                  color: colors.text.primary,
                }}
              >
                <span
                  aria-hidden
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: spacing.radius.chip,
                    background: SESSION_STATUS_FILL[keys[0]],
                    border: `1px solid ${colors.border.medium}`,
                  }}
                />
                {legendLabel(keys, year)}
                <span style={{ color: colors.text.secondary }}>{legendCounts(keys)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: spacing.sm,
            paddingTop: spacing.md,
            borderTop: `1px solid ${colors.border.light}`,
          }}
        >
          {groups.length > 0 ? (
            <>
              <Text
                id={`analysis-chips-${year}`}
                style={{ fontSize: typography.fontSize.xs, color: colors.text.secondary }}
              >
                States with analyses:
              </Text>
              <div
                role="group"
                aria-labelledby={`analysis-chips-${year}`}
                style={{ display: 'flex', flexWrap: 'wrap', gap: spacing.xs }}
              >
                {groups.map((group) => {
                  const active = group.key === place;
                  const federal = group.key === FEDERAL_PLACE;
                  const count = group.bills.length;
                  return (
                    <button
                      key={group.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onSelect(group.key)}
                      className="tw:rounded-full tw:max-sm:min-h-10"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: spacing.xs,
                        padding: `${spacing.xs} ${spacing.sm}`,
                        border: `1px solid ${active ? colors.primary[600] : colors.border.light}`,
                        background: active ? colors.primary[50] : colors.background.primary,
                        cursor: 'pointer',
                        fontFamily: typography.fontFamily.primary,
                        fontSize: typography.fontSize.xs,
                        fontWeight: typography.fontWeight.medium,
                        color: colors.text.primary,
                      }}
                    >
                      {federal ? 'Federal' : group.key.toUpperCase()}
                      {/* Read as "GA (Georgia) 3 analyses"; seen as "GA 3". */}
                      {!federal && <span className="tw:sr-only"> ({group.name}) </span>}
                      <span style={{ color: colors.primary[700] }}>{count}</span>
                      <span className="tw:sr-only">{count === 1 ? ' analysis' : ' analyses'}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            emptyNote
          )}
        </div>
      </div>

      {place ? (
        <StatePanel
          key={place}
          place={place}
          year={year}
          archive={archive}
          today={today}
          bills={selectedGroup?.bills ?? []}
          countryId={countryId}
          currency={currency}
          onClose={() => onSelect(null)}
        />
      ) : (
        <div
          style={{
            padding: spacing.lg,
            border: `1px dashed ${colors.border.medium}`,
            borderRadius: spacing.radius.feature,
          }}
        >
          <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
            {archive
              ? 'Select a state on the map or in the list under it to see PolicyEngine’s earlier analyses of its bills.'
              : `Select a state on the map or in the list under it to see its ${year} session and the bills PolicyEngine has analyzed.`}
          </Text>
        </div>
      )}
    </div>
  );
}
