import { CURRENT_YEAR, FOREVER } from '@/constants';
import { CountryId } from '@/libs/countries';
import {
  DraftList,
  DraftProvision,
  provisionChanged,
  provisionIntervals,
  setDraftProvisionIntervals,
  yearReadDate,
} from '@/libs/draftReform';
import { indexingOfProvision } from '@/libs/flagship/storedPolicyValues';
import { ParameterMetadata, ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import {
  effectiveIntervals,
  ValueInterval,
  ValueIntervalCollection,
} from '@/types/subIngredients/valueInterval';

/**
 * How a value set from one year on moves in the years after it.
 *
 * A reform value replaces current law for every year it covers — so
 * setting an indexed amount ($16,100 standard deduction → $18,000)
 * freezes it, while current law would have grown it. Growth makes the
 * later years explicit: held fixed, grown as current law grows, or grown
 * with an inflation index from the model's own metadata.
 */
export type Growth = 'fixed' | 'current_law' | string;

export interface GrowthIndex {
  /** The index's parameter path in the metadata */
  path: string;
  label: string;
  /** What the index measures, in a sentence or two */
  explanation: string;
}

/** One way a value can be indexed, as the menu lists it. */
export interface GrowthOption {
  value: Growth;
  label: string;
  /** What it is; an index the menu does not offer to a new value may have none. */
  explanation?: string;
}

/** Indexes offered where the metadata carries them, most used first. */
const INDEXES: Record<string, GrowthIndex[]> = {
  us: [
    {
      path: 'gov.bls.cpi.cpi_u',
      label: 'CPI-U',
      explanation: 'Prices paid by all urban consumers: the usual measure of US inflation.',
    },
    {
      path: 'gov.bls.cpi.c_cpi_u',
      label: 'Chained CPI-U',
      explanation:
        'The same prices, allowing for people switching away from what gets more expensive. It usually rises more slowly than CPI-U.',
    },
    {
      path: 'gov.irs.uprating',
      label: 'IRS inflation adjustment',
      explanation:
        'What federal tax brackets and the standard deduction rise with: Chained CPI-U, averaged over 12 months.',
    },
    {
      path: 'gov.bls.cpi.cpi_w',
      label: 'CPI-W',
      explanation:
        'Prices paid by urban wage earners and clerical workers. Social Security benefits rise with it.',
    },
    {
      path: 'gov.ssa.nawi',
      label: 'Average wage index',
      explanation:
        "Average US wages. Social Security's limit on taxable earnings rises with it. It usually rises faster than prices.",
    },
  ],
  uk: [
    {
      path: 'gov.economic_assumptions.indices.obr.consumer_price_index',
      label: 'CPI',
      explanation: 'Consumer prices. Many UK benefits rise with it.',
    },
    {
      path: 'gov.economic_assumptions.indices.obr.cpih',
      label: 'CPIH',
      explanation: "Consumer prices, including homeowners' housing costs.",
    },
    {
      path: 'gov.economic_assumptions.indices.obr.rpi',
      label: 'RPI',
      explanation: 'An older measure of consumer prices. It usually rises faster than CPI.',
    },
    {
      path: 'gov.economic_assumptions.indices.obr.average_earnings',
      label: 'Average earnings',
      explanation: 'Average UK pay. It usually rises faster than prices.',
    },
  ],
};

/** What a value that grows as current law's own values do is indexed to. */
const CURRENT_LAW_RATE = "Current law's rate";

/** The two ways of indexing that name no index. */
const NOT_INDEXED: GrowthOption = {
  value: 'fixed',
  label: 'None',
  explanation: 'The amount stays the same every year.',
};
const AS_CURRENT_LAW: GrowthOption = {
  value: 'current_law',
  label: CURRENT_LAW_RATE,
  explanation: "The amount rises by the same percentage as current law's own amount each year.",
};

const MONEY_UNITS = new Set([
  'currency-USD',
  'currency_USD',
  'USD',
  'currency-GBP',
  'currency_GBP',
  'GBP',
]);

/** Only money grows with prices: not rates, switches, ages, counts or years. */
export function canGrow(param: Pick<ParameterMetadata, 'unit'> | undefined): boolean {
  return MONEY_UNITS.has(String(param?.unit));
}

/**
 * Whether current law already grows the parameter: the model projects
 * values for the years ahead. Indexed parameters carry a value for every
 * year to 2100; a law that just schedules a change has one or two.
 */
export function alreadyGrows(param: Pick<ParameterMetadata, 'values'> | undefined): boolean {
  const thisYear = Number(CURRENT_YEAR);
  const years = new Set(
    Object.keys(param?.values ?? {})
      .map((date) => Number(date.slice(0, 4)))
      .filter((year) => year > thisYear)
  );
  return years.size >= 3;
}

/**
 * How a new value on a money parameter is indexed unless the user picks
 * otherwise: at current law's rate where current law indexes it, else not.
 */
export function defaultGrowth(param: ParameterMetadata | undefined): Growth {
  return canGrow(param) && alreadyGrows(param) ? 'current_law' : 'fixed';
}

/**
 * A provision's indexing: the one chosen, else none. Indexing is a choice
 * (the Indexed mode), not a default — a new value holds as set, even for
 * an amount current law indexes. `defaultGrowth` is then what choosing
 * Indexed starts from.
 */
export function growthOf(
  provision: Pick<DraftProvision, 'growth' | 'value' | 'baselineValue' | 'intervals'> | undefined,
  param: ParameterMetadata | undefined
): Growth {
  if (!canGrow(param)) {
    return 'fixed';
  }
  return provision?.growth ?? 'fixed';
}

/** The parameter paths of the indexes a value can grow with in this country. */
export function growthIndexPaths(countryId: string): string[] {
  return (INDEXES[countryId] ?? []).map((index) => index.path);
}

export function availableIndexes(
  countryId: string,
  parameters: ParameterMetadataCollection
): GrowthIndex[] {
  return (INDEXES[countryId] ?? []).filter(
    (index) => Object.keys(parameters[index.path]?.values ?? {}).length > 0
  );
}

/** The menu of how a value is indexed, for the parameters at hand. */
export function growthOptions(
  countryId: string,
  params: Array<ParameterMetadata | undefined>,
  parameters: ParameterMetadataCollection,
  /** How the value is indexed now: listed even when a new value isn't offered it. */
  chosen?: Growth
): GrowthOption[] {
  const money = params.filter(canGrow);
  if (money.length === 0) {
    return [];
  }
  const offered = [
    NOT_INDEXED,
    ...(money.some(alreadyGrows) ? [AS_CURRENT_LAW] : []),
    ...availableIndexes(countryId, parameters).map(({ path, label, explanation }) => ({
      value: path,
      label,
      explanation,
    })),
  ];
  if (!chosen || offered.some((option) => option.value === chosen)) {
    return offered;
  }
  return [
    ...offered,
    chosen === 'current_law'
      ? AS_CURRENT_LAW
      : { value: chosen, label: parameters[chosen]?.label || chosen },
  ];
}

/**
 * What a value grows with, by name, for an "Indexed to" column: "CPI-U", or
 * "Current law's rate". Empty when it is not indexed.
 */
export function indexNames(
  growth: Growth | undefined,
  countryId: string,
  parameters: ParameterMetadataCollection = {}
): string[] {
  if (!growth || growth === 'fixed') {
    return [];
  }
  if (growth === 'current_law') {
    return [CURRENT_LAW_RATE];
  }
  const index = (INDEXES[countryId] ?? []).find((candidate) => candidate.path === growth);
  return [index?.label ?? (parameters[growth]?.label || growth)];
}

const at = (series: ValueIntervalCollection, year: number, countryId: string) => {
  const value = series.getValueAtDate(yearReadDate(year, countryId));
  return typeof value === 'number' ? value : null;
};

export type RoundMode = 'nearest' | 'down' | 'up';

/**
 * How grown values round: to a multiple of `roundTo` — up, down, or to
 * the nearest — as laws round indexed amounts ("rounded to the next
 * lowest multiple of $50").
 */
export interface GrowthRounding {
  roundTo: number;
  round: RoundMode;
}

/** Steps current law's own projections are tested against, largest first. */
const STEPS = [10000, 5000, 1000, 500, 100, 50, 25, 10, 5];

/**
 * The rounding a value starts with: for an amount current law indexes,
 * the step its projected values all land on, rounded down as most indexed
 * amounts are; otherwise whole units — or cents, for an amount with cents.
 */
export function defaultRounding(
  param: ParameterMetadata | undefined,
  amount?: number
): GrowthRounding {
  if (alreadyGrows(param)) {
    const thisYear = Number(CURRENT_YEAR);
    const ahead = Object.entries(param?.values ?? {})
      .filter(([date]) => Number(date.slice(0, 4)) > thisYear)
      .map(([, value]) => value)
      .filter((value): value is number => typeof value === 'number' && value !== 0);
    const step = STEPS.find((candidate) =>
      ahead.every((value) => Math.abs(value / candidate - Math.round(value / candidate)) < 1e-9)
    );
    if (step && ahead.length > 0) {
      return { roundTo: step, round: 'down' };
    }
  }
  return {
    roundTo: amount !== undefined && !Number.isInteger(amount) ? 0.01 : 1,
    round: 'nearest',
  };
}

export function growthRounding(
  chosen: Partial<GrowthRounding> | null | undefined,
  param: ParameterMetadata | undefined,
  amount?: number
): GrowthRounding {
  const fallback = defaultRounding(param, amount);
  return { roundTo: chosen?.roundTo ?? fallback.roundTo, round: chosen?.round ?? fallback.round };
}

export function roundValue(value: number, { roundTo, round }: GrowthRounding): number {
  const steps = value / roundTo;
  // A hair of tolerance, so 2050.0000001 rounds down to 2,050, not 2,000, and
  // a half that a float puts just below one still rounds up, as core rounds it.
  const whole =
    round === 'down'
      ? Math.floor(steps + 1e-9)
      : round === 'up'
        ? Math.ceil(steps - 1e-9)
        : Math.round(steps + 1e-9);
  // To cents, or finer where the multiple itself is, without a float's stray digits.
  const decimals = Math.max(2, String(roundTo).split('.')[1]?.length ?? 0);
  return Number((whole * roundTo).toFixed(decimals));
}

/**
 * When growth applies: the first year the value moves (`start`), and the
 * year whose index level it moves from (`base`). A law that says "$2,500,
 * adjusted for inflation after 2027 from a 2026 base" is start 2028,
 * base 2026. By default it moves the year after it is set, from that year.
 */
export interface GrowthTiming {
  start: number;
  base: number;
}

export function growthTiming(
  startYear: number,
  chosen?: Partial<GrowthTiming> | null
): GrowthTiming {
  // Never before the value's own first year moves; the base before that.
  const start = Math.max(chosen?.start ?? startYear + 1, startYear + 1);
  const base = Math.min(chosen?.base ?? startYear, start - 1);
  return { start, base };
}

/** How a value moves after its year: what it grows with, when, and how it rounds. */
export interface Indexing {
  growth: Growth;
  timing: GrowthTiming;
  rounding: GrowthRounding;
}

/** Whether two values move alike. */
export function sameIndexing(one: Indexing, other: Indexing): boolean {
  return (
    one.growth === other.growth &&
    (one.growth === 'fixed' ||
      (one.timing.start === other.timing.start &&
        one.timing.base === other.timing.base &&
        one.rounding.roundTo === other.rounding.roundTo &&
        one.rounding.round === other.rounding.round))
  );
}

/** The years a series has a level for, to offer as base years. */
export function seriesYears(
  growth: Growth,
  param: ParameterMetadata | undefined,
  parameters: ParameterMetadataCollection
): number[] {
  const values = growth === 'current_law' ? param?.values : parameters[growth]?.values;
  return [...new Set(Object.keys(values ?? {}).map((date) => Number(date.slice(0, 4))))].sort(
    (a, b) => a - b
  );
}

/** The last year a series has a value for; 0 when it has none. */
function lastSeriesYear(values: Record<string, unknown> | undefined): number {
  return Object.keys(values ?? {}).reduce(
    (last, date) => Math.max(last, Number(date.slice(0, 4)) || 0),
    0
  );
}

/**
 * The intervals a value from `startYear` on takes under a growth: one
 * open-ended interval when fixed; else a value a year — the amount itself
 * until growth starts, then the amount scaled by the series' level that
 * year over its level in the base year, rounded as chosen — held from the
 * last year on. That last year is the model's (`lastYear`) or, when the
 * series runs further, the series' own: a budget window can reach past
 * the model's last year, and a value indexed at current law's rate keeps
 * growing as current law does rather than freezing there.
 */
export function grownIntervals(
  value: number,
  startYear: number,
  lastYear: number,
  growth: Growth,
  param: ParameterMetadata | undefined,
  parameters: ParameterMetadataCollection,
  timing: GrowthTiming = growthTiming(startYear),
  rounding: GrowthRounding = defaultRounding(undefined, value),
  countryId: string = 'us'
): ValueInterval[] {
  const fixed = [{ startDate: `${startYear}-01-01`, endDate: FOREVER, value }];
  if (growth === 'fixed') {
    return fixed;
  }
  const seriesValues = growth === 'current_law' ? param?.values : parameters[growth]?.values;
  const endYear = Math.max(lastYear, lastSeriesYear(seriesValues));
  if (endYear <= startYear) {
    return fixed;
  }
  const series = new ValueIntervalCollection(seriesValues ?? {});
  const base = at(series, timing.base, countryId);
  if (!base) {
    return fixed;
  }
  const intervals: ValueInterval[] = [];
  for (let year = startYear; year <= endYear; year++) {
    const level = at(series, year, countryId);
    const heldValue = intervals.at(-1)?.value ?? value;
    intervals.push({
      startDate: `${year}-01-01`,
      endDate: year === endYear ? FOREVER : `${year}-12-31`,
      // A year the series has no level for keeps the value of the year before.
      value:
        year < timing.start
          ? value
          : level === null
            ? heldValue
            : roundValue((value * level) / base, rounding),
    });
  }
  return intervals;
}

/**
 * A parameter's stored values with each indexed one written out as its value
 * in each year, as policyengine-core works it out; years with the same value
 * share one interval, as Build writes them. Where the index's values are not
 * loaded, every value stays as stored: an indexed one that a later value
 * replaces for a while can't be split, since its part after that would start
 * from an amount that isn't known.
 */
export function valuesByYear(
  parameterName: string,
  values: ValueInterval[],
  parameters: ParameterMetadataCollection,
  countryId: string
): ValueInterval[] {
  if (!values.some((interval) => interval.indexing)) {
    return values;
  }
  const param = parameters[parameterName];
  const writtenOut = values.map((interval): ValueInterval[] | null => {
    const settings = indexingOfProvision(interval);
    if (!settings) {
      return [interval];
    }
    const series = settings.growth === 'current_law' ? param : parameters[settings.growth];
    if (Object.keys(series?.values ?? {}).length === 0) {
      return null;
    }
    // A value that has grown before it starts is worked out from before it grew.
    const startYear = Math.min(Number(interval.startDate.slice(0, 4)), settings.growthStart - 1);
    const years: ValueInterval[] = [];
    for (const year of grownIntervals(
      interval.value as number,
      startYear,
      startYear,
      settings.growth,
      param,
      parameters,
      { start: settings.growthStart, base: settings.growthBase },
      { roundTo: settings.growthRoundTo, round: settings.growthRound },
      countryId
    )) {
      const previous = years.at(-1);
      if (previous?.value === year.value) {
        previous.endDate = year.endDate;
      } else {
        years.push(year);
      }
    }
    // Growth moves on 1 January; the value keeps its own first and last day.
    return years
      .filter(
        ({ startDate, endDate }) => startDate <= interval.endDate && endDate >= interval.startDate
      )
      .map((year, position) => ({
        ...year,
        startDate: position === 0 ? interval.startDate : year.startDate,
        endDate: year.endDate < interval.endDate ? year.endDate : interval.endDate,
      }));
  });
  const byYear = writtenOut.filter((intervals) => intervals !== null);
  // A later value replaces the years of an indexed one that it covers.
  return byYear.length === values.length ? effectiveIntervals(byYear.flat()) : values;
}

/**
 * Sets a provision's value from `year` on, moving after it by `growth`
 * and `timing`. Changes before `year` stay; everything from it is rewritten.
 */
export function setValueFromYear({
  countryId,
  provision,
  year,
  value,
  growth,
  timing,
  rounding,
  param,
  parameters,
  lastYear,
  list = 'provisions',
}: {
  countryId: CountryId;
  provision: Omit<DraftProvision, 'intervals'> & { intervals?: ValueInterval[] };
  year: number;
  value: any;
  growth: Growth;
  /** Omitted, the provision's own timing, else the default. */
  timing?: Partial<GrowthTiming>;
  /** Omitted, the provision's own rounding, else the parameter's default. */
  rounding?: Partial<GrowthRounding>;
  param: ParameterMetadata | undefined;
  parameters: ParameterMetadataCollection;
  lastYear: number;
  /** The draft's list the provision is in: the reform's changes unless given. */
  list?: DraftList;
}): void {
  const effective = typeof value === 'number' && canGrow(param) ? growth : 'fixed';
  const when = growthTiming(
    year,
    timing ?? { start: provision.growthStart, base: provision.growthBase }
  );
  const rounded = growthRounding(
    rounding ?? { roundTo: provision.growthRoundTo, round: provision.growthRound },
    param,
    typeof value === 'number' ? value : undefined
  );
  const collection = new ValueIntervalCollection(
    provisionChanged(provision) ? provisionIntervals(provision) : []
  );
  for (const interval of grownIntervals(
    value,
    year,
    lastYear,
    effective,
    param,
    parameters,
    when,
    rounded,
    countryId
  )) {
    collection.addInterval(interval);
  }
  setDraftProvisionIntervals(
    countryId,
    provision,
    collection.getIntervals(),
    canGrow(param) ? effective : undefined,
    effective === 'fixed' ? undefined : { ...when, ...rounded },
    list
  );
}
