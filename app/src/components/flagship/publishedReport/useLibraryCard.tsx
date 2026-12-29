import type { ReactNode } from 'react';
import type { QueryClient } from '@tanstack/react-query';
import type { V2ReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { LoadingStatus } from '@/components/flagship/report/household/householdResultParts';
import { ErrorState } from '@/components/flagship/states';
import { Text } from '@/components/ui';
import { colors } from '@/designTokens';
import type { PublishableHousehold } from '@/hooks/useReportHouseholdCards';
import { useCalculatedEarningsChart } from '@/hooks/useV2HouseholdVariation';
import type { CountryId } from '@/libs/countries';
import type { ChartKind } from '@/libs/flagship/chartKinds';
import type { CardHousehold, OutputCard } from '@/libs/flagship/outputCards';

/** A household that the page can have cards of. */
export interface LibraryHousehold {
  /** As the page's cards name it; null for a household report's own, which they don't name. */
  household: CardHousehold | null;
  /** The run of it that the page shows. */
  runId: string;
  read: PublishableHousehold['read'];
  /** Whether it has a later run, which "Use the newer results" shows. */
  hasNewerRun: boolean;
}

/** What the library's charts are of. */
export interface LibrarySource {
  countryId: CountryId;
  report: V2ReportItem;
  /**
   * The app's own query cache, which keeps the charts calculated here while
   * the page is open. The preview around the library has a cache of its own.
   */
  queryClient: QueryClient;
  /** The report's households, or a household report's one. */
  households: LibraryHousehold[];
}

export const hasResults = ({ read }: LibraryHousehold) => read.report?.run?.status === 'succeeded';

/** Whether the author chooses what the kind's chart is of. */
export const isChartOfChoice = ({ output, variable }: ChartKind) =>
  output === 'household_earnings_chart' && !variable;

/** What the kind charts across earnings; undefined for one that doesn't. */
export const chartedVariable = (kind: ChartKind, amount: string) =>
  isChartOfChoice(kind) ? amount : kind.variable;

/** A kind, and what the author chose to see it of. */
export interface KindSubject extends Pick<LibrarySource, 'countryId' | 'queryClient'> {
  kind: ChartKind;
  /** The household chosen; undefined for a report without any, which has no kind about one. */
  household: LibraryHousehold | undefined;
  /** What a chart across earnings is of, where its kind doesn't say. */
  amount: string;
}

/**
 * The card of a kind, or what shows in its place until it has one. A chart
 * across earnings is calculated for it, which can take about 20 seconds; API v2
 * keeps each calculation, so one that the report's own page has made, or that
 * was made here before, comes at once.
 */
export function useLibraryCard({
  kind,
  household,
  amount,
  countryId,
  queryClient,
  offersRetry = true,
}: KindSubject & {
  /** False for a picture, where nothing can be pressed: what failed says only why. */
  offersRetry?: boolean;
}): {
  card?: OutputCard;
  inItsPlace?: ReactNode;
} {
  const householdReport =
    kind.ofHousehold && household && hasResults(household) ? household.read.report : undefined;
  const variable = chartedVariable(kind, amount);
  const chart = useCalculatedEarningsChart(
    household && householdReport && variable
      ? { countryId, report: householdReport, runId: household.runId, variable }
      : null,
    queryClient
  );
  const card: OutputCard = {
    key: kind.output,
    title: kind.title,
    household: (kind.ofHousehold && household?.household) || undefined,
  };
  if (!kind.ofHousehold || !household) {
    return { card };
  }
  if (!householdReport) {
    return { inItsPlace: <WithoutResults household={household} offersRetry={offersRetry} /> };
  }
  if (!variable) {
    return { card };
  }
  if (chart.data) {
    return { card: { ...card, chart: chart.data } };
  }
  if (chart.isFetching || !chart.error) {
    return { inItsPlace: <LoadingStatus>Calculating the chart…</LoadingStatus> };
  }
  if (isV2ApiError(chart.error, 409)) {
    return {
      inItsPlace: (
        <ErrorState
          compact
          title={
            household.hasNewerRun
              ? 'Use the newer results to add this chart.'
              : 'Recalculate the report to add this chart.'
          }
        />
      ),
    };
  }
  return {
    inItsPlace: (
      <ErrorState
        compact
        title={chart.error.message}
        onRetry={offersRetry ? () => chart.refetch() : undefined}
      />
    ),
  };
}

/** Why a household has no cards to add. */
function WithoutResults({
  household: { household, read },
  offersRetry,
}: {
  household: LibraryHousehold;
  offersRetry: boolean;
}) {
  const name = household?.name ?? 'The household';
  if (read.report) {
    return (
      <Text size="sm" style={{ margin: 0, color: colors.text.secondary }}>
        {`${name} has no results yet. Open the report to calculate it.`}
      </Text>
    );
  }
  return read.error ? (
    <ErrorState
      compact
      title={`Could not load ${name}`}
      description={read.error.message}
      onRetry={offersRetry ? () => read.refetch() : undefined}
    />
  ) : (
    <LoadingStatus>Reading the household</LoadingStatus>
  );
}
