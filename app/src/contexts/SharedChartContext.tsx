import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import type { V2ReportItem } from '@/api/v2Reports';
import { useAppLocation } from '@/contexts/LocationContext';
import type { CountryId } from '@/libs/countries';
import {
  offersSharedChart,
  parseSharedChart,
  type SharedChart,
  type SharedChartCard,
} from '@/libs/flagship/sharedCharts';

/** The query parameter of a report's link that names one of its charts. */
export const REPORT_CHART_PARAM = 'chart';

/** The report on the page, as a chart's link and picture name it. */
export interface SharedChartPage {
  countryId: CountryId;
  /** The ID in the page's own link. */
  link: string;
  /** The run that a chart's link names; null when the link alone opens the run on the page. */
  linkRunId: string | null;
  /** The run on the page, whose results the pictures show. */
  runId: string;
  /**
   * The report as API v2 answered it at that run: for a report over several
   * years, the report itself and then its year on the page, once read.
   */
  reports: readonly V2ReportItem[];
  /** The year on the page of a report over several years; null for any other report. */
  shownYear: number | null;
  /** Whether that year is still being read, so that its charts aren't drawn yet. */
  isYearLoading: boolean;
  /** The report's name. */
  reportName: string;
  /** The place and the year, such as "California · 2026". */
  details: string;
}

interface SharedChartValue {
  /** The report whose charts can be shared; null where a page only draws one of its charts. */
  page: SharedChartPage | null;
  /** The chart that the page's address names; null for none, or for one the report doesn't have. */
  named: SharedChart | null;
  /** Scrolls the named chart's card into view, once, unless the reader has opened another year. */
  revealNamed: (card: HTMLElement | null) => void;
}

const NOTHING_NAMED: SharedChartValue = { page: null, named: null, revealNamed: () => undefined };

const SharedChartContext = createContext<SharedChartValue>(NOTHING_NAMED);

/** The report of `page` that has this chart; undefined when none does. */
export function reportOffering(
  { reports, countryId, shownYear }: SharedChartPage,
  chart: SharedChart
): V2ReportItem | undefined {
  // Only the link of a report over several years names a year: the one on the page.
  return chart.year === shownYear
    ? reports.find((report) => offersSharedChart(report, countryId, chart))
    : undefined;
}

/**
 * Lets the charts below be shared, and opens the one that the page's address
 * names. `page` is null until the page's run has finished.
 */
export function SharedChartProvider({
  page,
  children,
}: {
  page: SharedChartPage | null;
  children: ReactNode;
}) {
  const { search } = useAppLocation();
  const revealed = useRef<string | null>(null);
  const chartInAddress = new URLSearchParams(search).get(REPORT_CHART_PARAM);
  // Once drawn, the charts of the year on the page push a card under them away.
  const isSettled = !!page && !page.isYearLoading;
  const revealNamed = useCallback(
    (card: HTMLElement | null) => {
      if (card && isSettled && chartInAddress && revealed.current !== chartInAddress) {
        revealed.current = chartInAddress;
        card.scrollIntoView({ block: 'start' });
      }
    },
    [chartInAddress, isSettled]
  );
  const chart = parseSharedChart(chartInAddress);
  // A reader who opens another year has moved on from the link, also once they come back.
  const hasLeftLinkedYear = !!page && !!chart && chart.year !== page.shownYear;
  useEffect(() => {
    if (hasLeftLinkedYear) {
      revealed.current = chartInAddress;
    }
  }, [chartInAddress, hasLeftLinkedYear]);
  const named = page && chart && reportOffering(page, chart) ? chart : null;
  // A report's page makes `page` anew each time it draws, so there is nothing to keep here.
  const value: SharedChartValue = { page, named, revealNamed };
  return <SharedChartContext.Provider value={value}>{children}</SharedChartContext.Provider>;
}

/** Draws one chart in the positions that `chart` gives, with nothing to share. */
export function NamedChartProvider({
  chart,
  children,
}: {
  chart: SharedChart;
  children: ReactNode;
}) {
  const value = useMemo((): SharedChartValue => ({ ...NOTHING_NAMED, named: chart }), [chart]);
  return <SharedChartContext.Provider value={value}>{children}</SharedChartContext.Provider>;
}

/** The report whose charts the page can share; null on any other page. */
export function useSharedChartPage(): SharedChartPage | null {
  return useContext(SharedChartContext).page;
}

/**
 * A card's part in sharing: the positions its switches start at when the
 * address names this card's chart (none otherwise), and the `ref` that then
 * scrolls the card into view, once. Each output of a household's result is a
 * card of its own, so `household_result` is asked for with the output, the
 * first of its positions; no other card is told apart by it.
 */
export function useSharedChart(
  card: SharedChartCard | undefined,
  householdOutput?: string
): {
  positions: readonly string[];
  ref: ((element: HTMLElement | null) => void) | undefined;
} {
  const { named, revealNamed } = useContext(SharedChartContext);
  return named &&
    named.card === card &&
    (card !== 'household_result' || named.positions[0] === householdOutput)
    ? { positions: named.positions, ref: revealNamed }
    : { positions: [], ref: undefined };
}
