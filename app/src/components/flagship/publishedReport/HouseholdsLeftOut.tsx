import type { ReactNode } from 'react';
import { QueryClientProvider, type MutationKey, type QueryClient } from '@tanstack/react-query';
import HouseholdChartAdder from '@/components/flagship/publishedReport/HouseholdChartAdder';
import LinkHouseholdsSwitch from '@/components/flagship/report/household/LinkHouseholdsSwitch';
import { ErrorState } from '@/components/flagship/states';
import { Text } from '@/components/ui';
import { colors } from '@/designTokens';
import type { PublishableHousehold } from '@/hooks/useReportHouseholdCards';
import type { CountryId } from '@/libs/countries';
import type { CardHousehold, OutputCard } from '@/libs/flagship/outputCards';

/** What the publish page offers about households, under the report's own cards. */
export interface HouseholdsOffered {
  countryId: CountryId;
  userReportId: string;
  /**
   * The app's own query cache. The preview draws its blocks, and this among
   * them, over a cache of its own, but the link's switch changes the record
   * that the report's page reads.
   */
  queryClient: QueryClient;
  /** A society-wide report's households; none for a household report. */
  households: PublishableHousehold[];
  /** Marks this form's requests for a chart in that cache. */
  addChartKey: MutationKey;
}

interface HouseholdsLeftOutProps extends HouseholdsOffered {
  isOnPage: (household: CardHousehold | null, variable: string) => boolean;
  disabled: boolean;
  onAddChart: (card: OutputCard) => void;
  /** The households' cards that the page doesn't have. */
  children: ReactNode;
}

const hasResults = ({ read }: PublishableHousehold) => read.report?.run?.status === 'succeeded';

/** The households whose cards the page can have: those with results. */
export const householdsWithResults = (households: PublishableHousehold[]) =>
  households.filter(hasResults);

/**
 * "Households", in what a society-wide report's page leaves out: whether the
 * report's own link shows them, their cards, and a chart of one of them.
 */
export default function HouseholdsLeftOut({
  countryId,
  userReportId,
  queryClient,
  households,
  addChartKey,
  isOnPage,
  disabled,
  onAddChart,
  children,
}: HouseholdsLeftOutProps) {
  const withResults = householdsWithResults(households);
  return (
    <QueryClientProvider client={queryClient}>
      <div role="group" aria-label="Households" className="tw:flex tw:flex-col tw:gap-sm">
        <Text size="sm" weight="medium" style={{ margin: 0 }}>
          Households
        </Text>
        <LinkHouseholdsSwitch userReportId={userReportId} />
        {children}
        {households.map((household) => (
          <WithoutResults key={household.card.report_id} household={household} />
        ))}
        {withResults.length > 0 && (
          <HouseholdChartAdder
            countryId={countryId}
            households={withResults.map((household) => ({
              household: household.card,
              report: household.read.report!,
              runId: household.card.run_id,
              hasNewerRun: household.hasNewerRun,
            }))}
            addChartKey={addChartKey}
            isOnPage={isOnPage}
            disabled={disabled}
            onAdd={onAddChart}
          />
        )}
      </div>
    </QueryClientProvider>
  );
}

/** Why a household has no cards to add; nothing for one that has them, or is still being read. */
function WithoutResults({ household }: { household: PublishableHousehold }) {
  const { card, read } = household;
  if (!read.report) {
    return read.error ? (
      <ErrorState
        compact
        title={`Could not load ${card.name}`}
        description={read.error.message}
        onRetry={() => read.refetch()}
      />
    ) : null;
  }
  return hasResults(household) ? null : (
    <Text size="sm" style={{ margin: 0, color: colors.text.secondary }}>
      {`${card.name} has no results yet. Open the report to calculate it.`}
    </Text>
  );
}
