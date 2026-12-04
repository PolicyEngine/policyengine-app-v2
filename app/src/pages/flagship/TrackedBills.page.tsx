import { useMemo, useState } from 'react';
import { IconScale } from '@tabler/icons-react';
import type { TrackedBill } from '@/api/billFeed';
import { CardGridSkeleton, EmptyState, ErrorState } from '@/components/flagship/states';
import SessionContent, {
  resolveSessionView,
  type SessionView,
} from '@/components/flagship/trackedBills/SessionContent';
import SessionSection from '@/components/flagship/trackedBills/SessionSection';
import TrackerHomeButton from '@/components/flagship/TrackerHomeButton';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Stack, Text, Title } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { useAppNavigate } from '@/contexts/NavigationContext';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useTrackedBills } from '@/hooks/useTrackedBills';
import {
  ARCHIVE_SESSION,
  billsInView,
  NO_OPEN_SESSION,
  resolveOpenSession,
  sessionOptions,
  type BillSessionKey,
} from '@/libs/flagship/billSessions';
import { todayIso } from '@/libs/flagship/stateSessions';
import { currencySymbol } from '@/utils/formatters';

/**
 * Tracked bills: the state bills PolicyEngine has analyzed and a reviewer
 * approved, by legislative session. Each session is a section that opens
 * in place, the newest first and open; an open section shows a map of the
 * states' sessions, where picking a state shows its session and its
 * analyses, or a list of every bill in the session, the latest approved
 * first. A bill is listed once its review PR merges, which publishes it
 * in the tracker, and each opens the bill's report.
 *
 * The links carry the view: `?session=2027&view=map&state=ga`
 * (`?session=none` with every section closed).
 */
export default function TrackedBillsPage() {
  const nav = useAppNavigate();
  const countryId = useCurrentCountry();
  const currency = currencySymbol(countryId);
  const location = useAppLocation();
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const { bills, isConfigured, isLoading, isError, retry } = useTrackedBills(countryId);
  // Session statuses are as of the day the page opened, in the reader's time zone.
  const [today] = useState(todayIso);

  const options = useMemo(() => sessionOptions(bills), [bills]);
  const open = resolveOpenSession(params.get('session'), options);
  const view = resolveSessionView(params.get('view'));
  const placeParam = params.get('state')?.toLowerCase() || null;
  const archive = options.find((option) => option.key === ARCHIVE_SESSION);
  const billsBySession = useMemo(
    () => new Map(options.map((option) => [option.key, billsInView(bills, option.key, null)])),
    [bills, options]
  );

  const go = (session: BillSessionKey | null, nextView: SessionView, place: string | null) => {
    const query = new URLSearchParams();
    query.set('session', session === null ? NO_OPEN_SESSION : String(session));
    if (session !== null) {
      query.set('view', nextView);
      if (place) {
        query.set('state', place);
      }
    }
    nav.replace(`/${countryId}/bills?${query.toString()}`);
  };

  const openBill = (bill: TrackedBill) => nav.push(`/${countryId}/report/bill/${bill.id}`);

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
              State bills PolicyEngine has analyzed, each reviewed before it is listed, by
              legislative session. Pick a state on the map or browse the latest in the list, then
              open a bill’s report.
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
            {isLoading && <CardGridSkeleton label="Loading bills" withStats />}
            {isError && <ErrorState title="Could not load the bill feed" onRetry={retry} />}
            {!isLoading && !isError && !isConfigured && (
              <EmptyState
                icon={<IconScale size={22} />}
                title="The bill feed is not configured here."
              />
            )}
            {!isLoading && !isError && isConfigured && (
              <div style={{ borderTop: `1px solid ${colors.border.light}` }}>
                {options.map((option) => {
                  const isOpen = option.key === open;
                  return (
                    <SessionSection
                      key={String(option.key)}
                      id={`session-${option.key}`}
                      label={option.label}
                      count={option.count}
                      open={isOpen}
                      onToggle={() => go(isOpen ? null : option.key, view, placeParam)}
                    >
                      <SessionContent
                        sessionKey={option.key}
                        bills={billsBySession.get(option.key) ?? []}
                        view={view}
                        placeParam={placeParam}
                        today={today}
                        countryId={countryId}
                        currency={currency}
                        archive={archive}
                        onViewChange={(next) => go(option.key, next, placeParam)}
                        onPlaceChange={(place) => go(option.key, view, place)}
                        onOpenSession={(session) => go(session, view, placeParam)}
                        onOpenBill={openBill}
                      />
                    </SessionSection>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Stack>
    </WorkspaceLayout>
  );
}
