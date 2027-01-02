import { useMemo } from 'react';
import { IconScale } from '@tabler/icons-react';
import { STATE_NAMES, type TrackedBill } from '@/api/billFeed';
import ScopePicker, { type ScopeOption } from '@/components/flagship/ScopePicker';
import { EmptyState } from '@/components/flagship/states';
import { Button, SegmentedControl, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import {
  ARCHIVE_SESSION,
  billPlaceKey,
  FEDERAL_PLACE,
  groupByPlace,
  newestFirst,
  sessionCalendarYear,
  type BillSessionKey,
  type SessionOption,
} from '@/libs/flagship/billSessions';
import SessionBillList from './SessionBillList';
import SessionMapView from './SessionMapView';

export type SessionView = 'map' | 'list';

/** The URL's `view`: the list when it says so, else the map (old links name none). */
export const resolveSessionView = (param: string | null): SessionView =>
  param === 'list' ? 'list' : 'map';

const ALL_PLACES = 'all';

/** The state picker's trigger, at the height and border of the app's filter controls. */
const filterControl: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: spacing.xs,
  height: spacing.component.button.height,
  padding: `0 ${spacing.md}`,
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.container,
  background: colors.background.primary,
  fontSize: typography.fontSize.sm,
  fontFamily: typography.fontFamily.primary,
  color: colors.text.secondary,
};

const VIEW_OPTIONS = [
  { label: 'Map', value: 'map' },
  { label: 'List', value: 'list' },
];

/** Every state and DC as picker options, alphabetical by name. */
const ALL_STATE_OPTIONS: ScopeOption[] = Object.entries(STATE_NAMES)
  .map(([code, label]) => ({ code: code.toLowerCase(), label }))
  .sort((a, b) => a.label.localeCompare(b.label));

interface SessionContentProps {
  sessionKey: BillSessionKey;
  /** The section's published bills. */
  bills: TrackedBill[];
  view: SessionView;
  /** The URL's `state`, lowercase, if any. */
  placeParam: string | null;
  today: string;
  countryId: string;
  currency: string;
  /** The archive section, when there is one, for an empty section to point to. */
  archive?: SessionOption;
  onViewChange: (view: SessionView) => void;
  onPlaceChange: (place: string | null) => void;
  onOpenSession: (session: BillSessionKey) => void;
  onOpenBill: (bill: TrackedBill) => void;
}

/**
 * The open section: a Map | List toggle and the state picker, then the
 * session map with its state panel, or the list of every bill in the
 * section, the latest approved first.
 *
 * The map can select any state, since each has a session to show; the
 * list filters to the states that have bills. A place the view cannot
 * show selects nothing.
 */
export default function SessionContent({
  sessionKey,
  bills,
  view,
  placeParam,
  today,
  countryId,
  currency,
  archive,
  onViewChange,
  onPlaceChange,
  onOpenSession,
  onOpenBill,
}: SessionContentProps) {
  const groups = useMemo(() => groupByPlace(bills), [bills]);
  const year = sessionCalendarYear(sessionKey);
  const hasFederal = groups.some((group) => group.key === FEDERAL_PLACE);

  const place = (() => {
    if (!placeParam) {
      return null;
    }
    if (groups.some((group) => group.key === placeParam)) {
      return placeParam;
    }
    return view === 'map' && Object.hasOwn(STATE_NAMES, placeParam.toUpperCase())
      ? placeParam
      : null;
  })();

  const listed = useMemo(
    () =>
      view === 'list'
        ? bills.filter((bill) => !place || billPlaceKey(bill) === place).sort(newestFirst)
        : [],
    [bills, view, place]
  );

  const stateOptions: ScopeOption[] =
    view === 'map'
      ? ALL_STATE_OPTIONS
      : groups
          .filter((group) => group.key !== FEDERAL_PLACE)
          .map((group) => ({ code: group.key, label: group.name }));
  const scopes: ScopeOption[] = [
    { code: ALL_PLACES, label: 'All states' },
    ...(hasFederal ? [{ code: FEDERAL_PLACE, label: 'Federal' }] : []),
  ];
  const counts = Object.fromEntries([
    [ALL_PLACES, bills.length],
    ...groups.map((group) => [group.key, group.bills.length]),
  ]);

  const emptyTitle =
    sessionKey === ARCHIVE_SESSION
      ? 'No earlier bill reports.'
      : `No bill reports from the ${sessionKey} sessions yet.`;
  const archiveButton = archive && sessionKey !== ARCHIVE_SESSION && (
    <Button size="sm" variant="outline" onClick={() => onOpenSession(ARCHIVE_SESSION)}>
      See {archive.label.toLowerCase()}
    </Button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.lg }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: spacing.md,
        }}
      >
        <div role="group" aria-label="View">
          <SegmentedControl
            value={view}
            onValueChange={(next) => onViewChange(resolveSessionView(next))}
            options={VIEW_OPTIONS}
          />
        </div>
        {(view === 'map' || groups.length > 1) && (
          <ScopePicker
            label="State"
            value={place ?? ALL_PLACES}
            onChange={(next) => onPlaceChange(next === ALL_PLACES ? null : next)}
            states={stateOptions}
            scopes={scopes}
            counts={counts}
            triggerStyle={filterControl}
          />
        )}
      </div>

      {view === 'map' ? (
        <SessionMapView
          year={year}
          archive={sessionKey === ARCHIVE_SESSION}
          today={today}
          groups={groups}
          place={place}
          onSelect={onPlaceChange}
          countryId={countryId}
          currency={currency}
          emptyNote={
            <div
              style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm }}
            >
              <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
                {emptyTitle}
              </Text>
              {archiveButton}
            </div>
          }
        />
      ) : (
        <SessionBillList
          key={`${sessionKey}-${place ?? ALL_PLACES}`}
          bills={listed}
          currency={currency}
          onOpen={onOpenBill}
          empty={
            <EmptyState icon={<IconScale size={22} />} title={emptyTitle} action={archiveButton} />
          }
        />
      )}
    </div>
  );
}
