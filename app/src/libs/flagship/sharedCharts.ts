import type { V2ReportItem } from '@/api/v2Reports';
import { congressionalDistrictScope } from '@/contexts/congressional-district/utils';
import { outputCardsFor, type OutputCardKey } from '@/libs/flagship/outputCards';
import { povertyMeasureWords, type PovertyMeasure } from '@/libs/flagship/povertyMeasures';
import { isUKLocalLevelRegion } from '@/utils/geographyUtils';

/**
 * The charts of a report that "Share" posts, and how an address names one:
 * `?chart=poverty_impact.deep.by-gender`, the chart and the position of each
 * of its switches, joined by full stops. For a report over several years,
 * the year shown comes last: `winners_and_losers.2028`.
 *
 * The app's server reads these addresses too, so this module imports nothing
 * that needs a browser.
 */

/** Both maps are one card on a report's page, and no published page has them as an `OutputCardKey`. */
type SharedMap = 'districts_map' | 'local_areas_map';

export type SharedChartCard =
  | Extract<
      OutputCardKey,
      | 'budgetary_impact'
      | 'income_change_by_decile'
      | 'winners_and_losers'
      | 'poverty_impact'
      | 'inequality_impact'
      | 'income_change_by_wealth_decile'
      | 'winners_and_losers_by_wealth_decile'
      | 'budget_by_year'
      | 'household_result'
    >
  | SharedMap;

/** One chart, as its report's page shows it. */
export interface SharedChart {
  card: SharedChartCard;
  /** The position of each of the chart's switches, in the order of `SHARED_CHARTS`. */
  positions: readonly string[];
  /** The year shown of a report over several years; null for any other report. */
  year: number | null;
}

interface SwitchPosition {
  /**
   * What the chart's title says of this position, or how to say it in the
   * report's country; nothing for a position that needs no words.
   */
  words?: string | ((countryId: string) => string);
  /** The switch that a chart in this position has next. */
  next?: ChartSwitch;
}

/** A switch's positions, by their names in an address; or any variable's name. */
type ChartSwitch = Readonly<Record<string, SwitchPosition>> | 'variable';

interface SharedChartEntry {
  /** The report page's tab that the chart is on; a household's result is on several (`sharedChartTab`). */
  tab: 'economy' | 'districts' | null;
  firstSwitch?: ChartSwitch;
}

const INCOME_CHANGE_SWITCH: ChartSwitch = {
  absolute: { words: 'absolute' },
  relative: { words: 'relative' },
};

/** The poverty measure as its switch has it, in the middle of a title. */
const povertyWords = (measure: PovertyMeasure) => (countryId: string) =>
  povertyMeasureWords(countryId, measure).label.toLowerCase();

const DISTRICT_MAP_VIEW: ChartSwitch = {
  absolute: { words: 'absolute income change' },
  relative: { words: 'relative income change' },
  'winner-pct': { words: 'people gaining income' },
  'loser-pct': { words: 'people losing income' },
};

const LOCAL_AREA_MAP_TYPE: ChartSwitch = {
  geographic: {
    next: {
      absolute: { words: 'absolute income change' },
      relative: { words: 'relative income change' },
    },
  },
  hex: {
    next: {
      absolute: { words: 'absolute income change' },
      relative: { words: 'relative income change' },
    },
  },
};

/** Every chart with "Share", with its tab and its switches in order. */
export const SHARED_CHARTS: Readonly<Record<SharedChartCard, SharedChartEntry>> = {
  budgetary_impact: { tab: 'economy' },
  income_change_by_decile: { tab: 'economy', firstSwitch: INCOME_CHANGE_SWITCH },
  winners_and_losers: { tab: 'economy' },
  poverty_impact: {
    tab: 'economy',
    firstSwitch: {
      regular: {
        words: povertyWords('poverty'),
        next: {
          'by-age': { words: 'by age' },
          'by-gender': { words: 'by gender' },
          'by-race': { words: 'by race' },
        },
      },
      deep: {
        words: povertyWords('deep_poverty'),
        next: { 'by-age': { words: 'by age' }, 'by-gender': { words: 'by gender' } },
      },
    },
  },
  inequality_impact: { tab: 'economy' },
  income_change_by_wealth_decile: { tab: 'economy', firstSwitch: INCOME_CHANGE_SWITCH },
  winners_and_losers_by_wealth_decile: { tab: 'economy' },
  budget_by_year: { tab: 'economy' },
  districts_map: {
    tab: 'districts',
    firstSwitch: { geographic: { next: DISTRICT_MAP_VIEW }, hex: { next: DISTRICT_MAP_VIEW } },
  },
  local_areas_map: {
    tab: 'districts',
    firstSwitch: {
      constituencies: { next: LOCAL_AREA_MAP_TYPE },
      'local-authorities': { next: LOCAL_AREA_MAP_TYPE },
    },
  },
  household_result: {
    tab: null,
    firstSwitch: {
      summary: {},
      'net-income': { words: 'net income' },
      'earnings-variation': {
        words: 'varying earnings',
        next: {
          both: { next: 'variable' },
          absolute: { words: 'absolute change', next: 'variable' },
          relative: { words: 'relative change', next: 'variable' },
        },
      },
      'marginal-tax-rates': {
        words: 'marginal tax rates',
        next: { both: {}, difference: { words: 'difference' } },
      },
    },
  },
};

/** The page that a picture is taken of, in CSS pixels, and how many pixels are photographed for each. */
export const CHART_PICTURE_FRAME = { width: 800, height: 420 };
export const CHART_PICTURE_PIXEL_RATIO = 1.5;
/** A picture's own size in pixels: the one that X and Facebook show in full. */
export const CHART_PICTURE_SIZE = { width: 1200, height: 630 };
/** Marks the element that is the picture. */
export const CHART_PICTURE_ATTRIBUTE = 'data-chart-picture';

/** The UK model has names in capital letters, such as `CB_HITC`. */
const VARIABLE_NAME = /^[a-z][a-z0-9_]*$/i;
const YEAR = /^[1-9][0-9]{3}$/;

/** Whether the object has this property itself: `constructor` is no chart's name. */
const has = (properties: object, name: string) => Object.hasOwn(properties, name);

/**
 * Each position of the chart's switches as `SHARED_CHARTS` has it, and what
 * is left of `names` after the last switch; null when a name is missing or
 * isn't one of its switch's positions.
 */
function readPositions(
  card: SharedChartCard,
  names: readonly string[]
): { positions: SwitchPosition[]; rest: readonly string[] } | null {
  const positions: SwitchPosition[] = [];
  let nextSwitch = SHARED_CHARTS[card].firstSwitch;
  while (nextSwitch) {
    const name = names[positions.length];
    if (name === undefined) {
      return null;
    }
    if (nextSwitch === 'variable') {
      if (!VARIABLE_NAME.test(name)) {
        return null;
      }
      positions.push({});
      nextSwitch = undefined;
    } else {
      if (!has(nextSwitch, name)) {
        return null;
      }
      positions.push(nextSwitch[name]);
      nextSwitch = nextSwitch[name].next;
    }
  }
  return { positions, rest: names.slice(positions.length) };
}

/** The chart that an address's `chart` names; null for any text that isn't exactly in that form. */
export function parseSharedChart(value: string | null | undefined): SharedChart | null {
  const [card, ...names] = (value ?? '').split('.');
  if (!has(SHARED_CHARTS, card)) {
    return null;
  }
  const read = readPositions(card as SharedChartCard, names);
  if (!read || read.rest.length > 1 || (read.rest.length === 1 && !YEAR.test(read.rest[0]))) {
    return null;
  }
  return {
    card: card as SharedChartCard,
    positions: names.slice(0, read.positions.length),
    year: read.rest.length === 1 ? Number(read.rest[0]) : null,
  };
}

/** The chart as an address names it: the reverse of `parseSharedChart`. */
export function sharedChartValue({ card, positions, year }: SharedChart): string {
  return [card, ...positions, ...(year === null ? [] : [year])].join('.');
}

/**
 * The year to read a report at for this chart. The chart of a report over
 * several years is one of its years' own results, except "Budget window",
 * which holds all of them.
 */
export function sharedChartReportYear({ card, year }: SharedChart): number | null {
  return card === 'budget_by_year' ? null : year;
}

/**
 * Whether the report has this chart. `report` is as API v2 answers it at
 * one of its runs, for the year that `sharedChartReportYear` says.
 */
export function offersSharedChart(
  report: V2ReportItem,
  countryId: string,
  { card, positions, year }: SharedChart
): boolean {
  if (report.status !== 'succeeded' || !report.run) {
    return false;
  }
  if (report.kind === 'household') {
    // Under one policy there is no change to show, only the household's results.
    const comparesPolicies = ['summary', 'absolute', 'relative', 'difference'];
    return (
      card === 'household_result' &&
      year === null &&
      (!!report.reform_simulation ||
        !positions.slice(0, 2).some((position) => comparesPolicies.includes(position)))
    );
  }
  if (report.kind === 'budget_window') {
    return (
      card === 'budget_by_year' &&
      year !== null &&
      report.year !== null &&
      year >= report.year &&
      year < report.year + report.budget_window_size
    );
  }
  if (year !== null && year !== report.year) {
    return false;
  }
  if (card === 'districts_map') {
    return countryId === 'us' && congressionalDistrictScope(report.region_code) !== null;
  }
  if (card === 'local_areas_map') {
    return countryId === 'uk' && !isUKLocalLevelRegion(report.region_code);
  }
  return (
    outputCardsFor(report, countryId).some((offered) => offered.key === card) &&
    // Only the US results have poverty by race.
    (countryId === 'us' || !positions.includes('by-race'))
  );
}

/** The variable that a household's chart across earnings shows; null for any other chart. */
export function sharedChartVariable({ card, positions }: SharedChart): string | null {
  const [output, , variable] = positions;
  return card === 'household_result' && output === 'earnings-variation' ? variable : null;
}

/**
 * The report page's tab that the chart is on; null for the Overview, which
 * has a household's summary. Each other output of a household's result is on
 * the tab of its name.
 */
export function sharedChartTab({ card, positions }: SharedChart): string | null {
  const [output] = positions;
  return card === 'household_result' && output !== 'summary' ? output : SHARED_CHARTS[card].tab;
}

/** What each map's title starts with: the areas it shows. */
function mapTitle({ card, positions }: SharedChart): string | undefined {
  if (card === 'districts_map') {
    return 'Congressional districts';
  }
  if (card === 'local_areas_map') {
    return positions[0] === 'local-authorities' ? 'Local authorities' : 'Constituencies';
  }
  return undefined;
}

/** The chart's title and how it is set, such as "Poverty impact: deep poverty, by gender". */
export function sharedChartTitle(report: V2ReportItem, chart: SharedChart): string {
  const title =
    mapTitle(chart) ??
    outputCardsFor(report, report.country_id).find((card) => card.key === chart.card)?.title ??
    '';
  const positions = readPositions(chart.card, chart.positions)?.positions ?? [];
  const words = positions.flatMap((position) => {
    const said =
      typeof position.words === 'function' ? position.words(report.country_id) : position.words;
    // "Household net income" already says that it shows net income.
    return said && !title.toLowerCase().endsWith(said) ? [said] : [];
  });
  return words.length > 0 ? `${title}: ${words.join(', ')}` : title;
}

/**
 * The report's own link, opening it at this chart. It names a run only when
 * given one: without it, the link opens the report's current run, whichever
 * that is by then.
 */
export function sharedChartLink({
  origin,
  countryId,
  link,
  runId,
  chart,
}: {
  origin: string;
  countryId: string;
  /** The ID in the report's own link: its user-report association's, except for a report saved only in a browser. */
  link: string;
  runId: string | null;
  chart: SharedChart;
}): string {
  const tab = sharedChartTab(chart);
  const parameters = new URLSearchParams({
    ...(tab ? { tab } : {}),
    chart: sharedChartValue(chart),
    ...(runId ? { run: runId } : {}),
  });
  return `${origin}/${countryId}/report/${link}?${parameters}`;
}

/**
 * The address of the chart's picture. It names the base report and its run,
 * which never change, so it always gives the same picture. A picture has this
 * one address, with the IDs in lower case, whichever way the link has them.
 */
export function chartPicturePath({
  countryId,
  reportId,
  runId,
  chart,
}: {
  countryId: string;
  reportId: string;
  runId: string;
  chart: SharedChart;
}): string {
  const ids = `${reportId}/${runId}`.toLowerCase();
  return `/${countryId}/chart-picture/${ids}/${sharedChartValue(chart)}`;
}
