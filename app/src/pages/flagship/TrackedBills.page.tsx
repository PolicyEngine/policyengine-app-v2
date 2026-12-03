import { useMemo } from 'react';
import { IconScale } from '@tabler/icons-react';
import BillStageBadge from '@/components/flagship/bills/BillStageBadge';
import { billCardStats, LibraryCard } from '@/components/flagship/LibraryCard';
import ScopePicker, { type ScopeOption } from '@/components/flagship/ScopePicker';
import {
  CARD_GRID_STYLE,
  CardGridSkeleton,
  EmptyState,
  ErrorState,
} from '@/components/flagship/states';
import TrackerHomeButton from '@/components/flagship/TrackerHomeButton';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Button, Stack, Text, Title } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useTrackedBills } from '@/hooks/useTrackedBills';
import { billPlace } from '@/libs/flagship/billFilters';
import { introducedLine } from '@/libs/flagship/billOverview';
import {
  ARCHIVE_SESSION,
  billsInView,
  FEDERAL_PLACE,
  groupByPlace,
  resolveSession,
  sessionOptions,
  type BillSessionKey,
} from '@/libs/flagship/billSessions';
import { currencySymbol } from '@/utils/formatters';

const ALL_PLACES = 'all';

/** The state picker's trigger, at the height and border of the app's filter controls. */
const filterControl: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: spacing.xs,
  height: 36,
  padding: `0 ${spacing.md}`,
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.container,
  background: colors.background.primary,
  fontSize: typography.fontSize.sm,
  fontFamily: typography.fontFamily.primary,
  color: colors.text.secondary,
};

/**
 * Tracked bills: the state bills PolicyEngine has analyzed and a reviewer
 * approved, by legislative session (the current one first, earlier ones
 * as an archive) and state. Each card opens the bill's report. A bill is
 * listed once its review PR merges, which publishes it in the tracker.
 * The links carry the view: `?session=2027&state=ga`.
 */
export default function TrackedBillsPage() {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const currency = currencySymbol(countryId);
  const location = useAppLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const { bills, isConfigured, isLoading, isError, retry } = useTrackedBills(countryId);

  const options = useMemo(() => sessionOptions(bills), [bills]);
  const session = resolveSession(params.get('session'), options);
  const sessionBills = useMemo(() => billsInView(bills, session, null), [bills, session]);

  // The state picker lists the session's places; a link to a place the
  // session lacks shows all of them.
  const places = useMemo(() => groupByPlace(sessionBills), [sessionBills]);
  const placeParam = params.get('state')?.toLowerCase() ?? ALL_PLACES;
  const place = places.some((group) => group.key === placeParam) ? placeParam : ALL_PLACES;
  const shownGroups = place === ALL_PLACES ? places : places.filter((group) => group.key === place);

  const go = (nextSession: BillSessionKey, nextPlace: string) => {
    const query = new URLSearchParams();
    query.set('session', String(nextSession));
    if (nextPlace !== ALL_PLACES) {
      query.set('state', nextPlace);
    }
    nav.replace(`/${countryId}/bills?${query.toString()}`);
  };

  const stateOptions: ScopeOption[] = places
    .filter((group) => group.key !== FEDERAL_PLACE)
    .map((group) => ({ code: group.key, label: group.name }));
  const scopes: ScopeOption[] = [
    { code: ALL_PLACES, label: 'All states' },
    ...(places.some((group) => group.key === FEDERAL_PLACE)
      ? [{ code: FEDERAL_PLACE, label: 'Federal' }]
      : []),
  ];
  const counts = Object.fromEntries([
    [ALL_PLACES, sessionBills.length],
    ...places.map((group) => [group.key, group.bills.length]),
  ]);

  const archive = options.find((option) => option.key === ARCHIVE_SESSION);

  return (
    <WorkspaceLayout wide>
      <Stack style={{ gap: spacing.xl }}>
        <Stack
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: spacing.md,
            flexWrap: 'wrap',
          }}
        >
          <Stack style={{ gap: spacing.xs }}>
            <Title order={1} style={{ margin: 0 }}>
              Tracked bills
            </Title>
            <Text style={{ fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
              State bills PolicyEngine has analyzed, each reviewed before it is listed. Pick a
              session and a state, then open a bill’s report.
            </Text>
          </Stack>
          {countryId === 'us' && <TrackerHomeButton />}
        </Stack>

        {countryId !== 'us' && (
          <EmptyState
            icon={<IconScale size={22} />}
            title="PolicyEngine tracks US bills only for now."
          />
        )}

        {countryId === 'us' && (
          <>
            <Stack
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: spacing.md,
                alignItems: 'center',
              }}
            >
              <Stack
                role="tablist"
                aria-label="Session"
                style={{ flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' }}
              >
                {options.map((option) => {
                  const active = option.key === session;
                  return (
                    <button
                      key={String(option.key)}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => go(option.key, ALL_PLACES)}
                      className="tw:max-sm:min-h-10"
                      style={{
                        border: 'none',
                        background: 'none',
                        padding: `0 0 ${spacing.xs}`,
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                        fontSize: typography.fontSize.base,
                        fontFamily: typography.fontFamily.primary,
                        fontWeight: active
                          ? typography.fontWeight.semibold
                          : typography.fontWeight.normal,
                        color: active ? colors.text.primary : colors.text.secondary,
                        borderBottom: `2px solid ${active ? colors.primary[500] : 'transparent'}`,
                      }}
                    >
                      {option.label}
                      {isConfigured && !isLoading && (
                        <span style={{ color: colors.text.secondary }}> · {option.count}</span>
                      )}
                    </button>
                  );
                })}
              </Stack>
              {places.length > 1 && (
                <ScopePicker
                  label="State"
                  value={place}
                  onChange={(next) => go(session, next)}
                  states={stateOptions}
                  scopes={scopes}
                  counts={counts}
                  triggerStyle={filterControl}
                />
              )}
            </Stack>

            {isLoading && <CardGridSkeleton label="Loading bills" withStats />}
            {isError && <ErrorState title="Could not load the bill feed" onRetry={retry} />}
            {!isLoading && !isError && !isConfigured && (
              <EmptyState
                icon={<IconScale size={22} />}
                title="The bill feed is not configured here."
              />
            )}
            {!isLoading && !isError && isConfigured && sessionBills.length === 0 && (
              <EmptyState
                icon={<IconScale size={22} />}
                title={
                  session === ARCHIVE_SESSION
                    ? 'No earlier bill reports.'
                    : `No bill reports from the ${session} sessions yet.`
                }
                action={
                  archive &&
                  session !== ARCHIVE_SESSION && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => go(ARCHIVE_SESSION, ALL_PLACES)}
                    >
                      See {archive.label.toLowerCase()}
                    </Button>
                  )
                }
              />
            )}

            {shownGroups.map((group) => (
              <section
                key={group.key}
                aria-label={group.name}
                style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}
              >
                {place === ALL_PLACES && (
                  <Title order={2} style={{ margin: 0, fontSize: typography.fontSize.lg }}>
                    {group.name}
                    <span
                      style={{
                        color: colors.text.secondary,
                        fontWeight: typography.fontWeight.normal,
                      }}
                    >
                      {' '}
                      · {group.bills.length} {group.bills.length === 1 ? 'report' : 'reports'}
                    </span>
                  </Title>
                )}
                <div style={CARD_GRID_STYLE}>
                  {group.bills.map((bill) => (
                    <LibraryCard
                      key={bill.id}
                      eyebrow={billPlace(bill)}
                      badge={<BillStageBadge status={bill.status} />}
                      title={bill.title}
                      body={bill.summary}
                      detail={introducedLine(bill) || undefined}
                      stats={billCardStats(bill, currency)}
                      onClick={() => nav.push(`/${countryId}/report/bill/${bill.id}`)}
                    />
                  ))}
                </div>
              </section>
            ))}
          </>
        )}
      </Stack>
    </WorkspaceLayout>
  );
}
