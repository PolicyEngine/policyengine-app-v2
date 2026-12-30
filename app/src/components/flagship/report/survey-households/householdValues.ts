import type { V2SurveyHouseholds } from '@/api/v2SurveyHouseholds';
import type { SelectOption } from '@/components/flagship/OptionSelect';
import {
  WINNERS_LOSERS_CATEGORIES,
  WINNERS_LOSERS_COLORS,
  WINNERS_LOSERS_LABELS,
} from '@/components/flagship/report/charts/distributionalChartUtils';
import { money, signedMoney } from '@/components/flagship/report/household/householdMoney';
import { DECILE_COUNT } from '@/components/flagship/report/survey-households/changeLayout';
import type { SearchableSelectOption } from '@/components/ui/searchable-select';
import { colors } from '@/designTokens';
import { US_STATES } from '@/libs/flagship/calibrationTargets';
import { formatNumber } from '@/utils/formatters';
import { interpolateColor } from '@/utils/visualization/colorScales';

/**
 * What each choice above the charts of survey households gives each
 * household: its place on the income axis, its circle's size and its
 * circle's colour, with the colours' legend, and the text of the card that
 * a circle opens.
 */

/** The households are the US's: no other country's are ever served. */
const COUNTRY_ID = 'us';

export type HouseholdPosition = 'before' | 'after';
export type HouseholdSizeChoice = 'households' | 'people' | 'same';
export type HouseholdColourChoice = 'change' | 'decile' | 'state' | 'people';

const INCOME_BEFORE_LABEL = 'Net income before the reform';
const INCOME_AFTER_LABEL = 'Net income after the reform';

export const HOUSEHOLD_POSITION_OPTIONS: readonly SelectOption<HouseholdPosition>[] = [
  { value: 'before', label: INCOME_BEFORE_LABEL },
  { value: 'after', label: INCOME_AFTER_LABEL },
];

export const HOUSEHOLD_SIZE_OPTIONS: readonly SelectOption<HouseholdSizeChoice>[] = [
  { value: 'households', label: 'Households represented' },
  { value: 'people', label: 'People represented' },
  { value: 'same', label: 'All the same' },
];

const HOUSEHOLD_COLOUR_OPTIONS: readonly SelectOption<HouseholdColourChoice>[] = [
  { value: 'change', label: 'Change in net income' },
  { value: 'decile', label: 'Income decile' },
  { value: 'state', label: 'State' },
  { value: 'people', label: 'People in the household' },
];

const HOUSEHOLD_COLOUR_OPTIONS_IN_ONE_STATE = HOUSEHOLD_COLOUR_OPTIONS.filter(
  ({ value }) => value !== 'state'
);

/**
 * The colours offered: without "State" on a state report (`state`, its
 * code), whose households are all in that one state.
 */
export function householdColourOptions(
  state: string | undefined
): readonly SelectOption<HouseholdColourChoice>[] {
  return state ? HOUSEHOLD_COLOUR_OPTIONS_IN_ONE_STATE : HOUSEHOLD_COLOUR_OPTIONS;
}

/** Each household's net income on the axis. */
export function householdIncomes(
  households: V2SurveyHouseholds,
  position: HouseholdPosition
): number[] {
  return position === 'before'
    ? households.baseline_household_net_income
    : households.reform_household_net_income;
}

/** Each household's size, which its circle's area is in proportion to. */
export function householdSizes(
  households: V2SurveyHouseholds,
  size: HouseholdSizeChoice
): number[] {
  switch (size) {
    case 'households':
      return households.household_weight;
    case 'people':
      return households.household_weight.map(
        (weight, household) => weight * households.household_count_people[household]
      );
    case 'same':
      return households.household_weight.map(() => 1);
  }
}

/** A group of households drawn in one colour, as the legend names it. */
export interface HouseholdColourClass {
  label: string;
  colour: string;
  /** Whether its circles are drawn first, so that they never cover the edges of the others'. */
  isBackground?: boolean;
}

export interface HouseholdColours {
  /** The legend, in its order. */
  classes: HouseholdColourClass[];
  /** Each household's place in `classes`. */
  classOf: Uint8Array;
}

/** The groups of a change but the last, each with the share of net income that a change in it is above: .py's own bounds. */
const CHANGE_GROUPS_BY_LEAST_SHARE = [
  { above: 0.05, category: 'Gain more than 5%' },
  { above: 0.001, category: 'Gain less than 5%' },
  { above: -0.001, category: 'No change' },
  { above: -0.05, category: 'Lose less than 5%' },
] as const;

/** A change as a share of net income before the reform, taken as at least $1: .py's own, in `intra_decile_impact`. */
const changeShare = (before: number, after: number) => (after - before) / Math.max(before, 1);

/** The group of the report's winners and losers chart that a change is in, as .py puts it there. */
function changeCategory(before: number, after: number) {
  const share = changeShare(before, after);
  return (
    CHANGE_GROUPS_BY_LEAST_SHARE.find(({ above }) => share > above)?.category ?? 'Lose more than 5%'
  );
}

/**
 * The winners and losers chart's own colours, but for a darker grey for no
 * change: that chart's grey is faint on a circle a pixel wide.
 */
const CHANGE_CLASSES: HouseholdColourClass[] = WINNERS_LOSERS_CATEGORIES.map((category) => {
  const label = WINNERS_LOSERS_LABELS[category];
  return category === 'No change'
    ? { label, colour: colors.gray[300], isBackground: true }
    : { label, colour: WINNERS_LOSERS_COLORS[category] };
});

const DECILE_CLASSES: HouseholdColourClass[] = Array.from({ length: DECILE_COUNT }, (_, index) => ({
  label: String(index + 1),
  // Each step is about as much darker as the one before it.
  colour: interpolateColor(index, 0, DECILE_COUNT - 1, [
    colors.primary[300],
    colors.primary[400],
    colors.primary[500],
    colors.primary[600],
    colors.primary[700],
    colors.primary[900],
  ]),
}));

/** The model gives a household with a negative net income no decile: it answers -1. */
const hasDecile = (decile: number) => decile >= 1;
/** The class whose households the chart of changes by income decile leaves out: its legend has no use for it. */
export const NEGATIVE_INCOME_CLASS: HouseholdColourClass = {
  label: 'Negative income',
  colour: colors.gray[400],
};

/** What places each household in the chart of changes by income decile. */
export interface HouseholdChanges {
  /**
   * Each household's change in net income, as a percentage of its net income
   * before the reform. Exactly 0 for one that .py counts as having no change,
   * and for no other.
   */
  percents: Float64Array;
  /**
   * Each household's column, from 0 for the first decile. -1 for one that
   * the chart leaves out: its net income was negative before the reform,
   * which gives it no decile.
   */
  columns: Int8Array;
}

export function householdChanges(households: V2SurveyHouseholds): HouseholdChanges {
  const before = households.baseline_household_net_income;
  const after = households.reform_household_net_income;
  return {
    percents: Float64Array.from(before, (income, household) =>
      changeCategory(income, after[household]) === 'No change'
        ? 0
        : changeShare(income, after[household]) * 100
    ),
    columns: Int8Array.from(households.household_income_decile, (decile) =>
      hasDecile(decile) ? decile - 1 : -1
    ),
  };
}

/** The share of each decile, by its households' sizes, whose net income doesn't change; null for one with no size. */
export function unchangedShares(
  { percents, columns }: HouseholdChanges,
  sizes: readonly number[]
): (number | null)[] {
  const totals = Array.from({ length: DECILE_COUNT }, () => 0);
  const unchanged = [...totals];
  columns.forEach((column, household) => {
    if (column >= 0) {
      totals[column] += sizes[household];
      if (percents[household] === 0) {
        unchanged[column] += sizes[household];
      }
    }
  });
  return totals.map((total, column) => (total > 0 ? unchanged[column] / total : null));
}

interface UsState {
  code: string;
  name: string;
}

/** The states and DC by FIPS code, as a district's number starts with it. */
const STATE_BY_FIPS = new Map<number, UsState>(
  US_STATES.map(([fips, code, name]) => [Number(fips), { code, name }])
);

/** A district's number in its state is the last two digits of its GEOID. */
const DISTRICTS_PER_STATE = 100;

/** The state of a district; none for a number no state has, such as the model's default of 0. */
const stateOf = (districtGeoid: number): UsState | undefined =>
  STATE_BY_FIPS.get(Math.floor(districtGeoid / DISTRICTS_PER_STATE));

/**
 * The states and DC, to colour one at a time: 51 colours at once cannot be
 * told apart. Listed by full name; the search also finds one by its code.
 */
export const HIGHLIGHTED_STATE_OPTIONS: SearchableSelectOption[] = US_STATES.map(
  ([, code, name]) => ({ value: code, label: name, keywords: [code] })
).sort((left, right) => left.label.localeCompare(right.label));

/**
 * The others are faint on purpose, and the state dark: a small state's few
 * circles are a pixel or two wide on a phone.
 */
const HIGHLIGHTED_STATE_COLOUR = colors.primary[800];
const OTHER_STATES_CLASS: HouseholdColourClass = {
  label: 'All other households',
  colour: colors.gray[200],
  isBackground: true,
};

/** Households of 1, 2, 3 and 4 people, and of 5 or more. */
const PEOPLE_CLASSES: HouseholdColourClass[] = [
  { label: '1', colour: colors.primary[400] },
  { label: '2', colour: colors.primary[500] },
  { label: '3', colour: colors.primary[600] },
  { label: '4', colour: colors.primary[700] },
  { label: '5 or more', colour: colors.primary[900] },
];

/**
 * Each household's colour, with the colours' legend. By state, only the
 * households of the highlighted state (its code) have a colour.
 */
export function householdColours(
  households: V2SurveyHouseholds,
  colour: HouseholdColourChoice,
  highlightedState: string
): HouseholdColours {
  switch (colour) {
    case 'change':
      return {
        classes: CHANGE_CLASSES,
        classOf: Uint8Array.from(households.baseline_household_net_income, (before, household) =>
          WINNERS_LOSERS_CATEGORIES.indexOf(
            changeCategory(before, households.reform_household_net_income[household])
          )
        ),
      };
    case 'decile':
      return {
        classes: households.household_income_decile.every(hasDecile)
          ? DECILE_CLASSES
          : [...DECILE_CLASSES, NEGATIVE_INCOME_CLASS],
        classOf: Uint8Array.from(households.household_income_decile, (decile) =>
          hasDecile(decile) ? decile - 1 : DECILE_COUNT
        ),
      };
    case 'state': {
      const name = US_STATES.find(([, code]) => code === highlightedState)?.[2] ?? highlightedState;
      return {
        classes: [{ label: name, colour: HIGHLIGHTED_STATE_COLOUR }, OTHER_STATES_CLASS],
        classOf: Uint8Array.from(households.congressional_district_geoid, (districtGeoid) =>
          stateOf(districtGeoid)?.code === highlightedState ? 0 : 1
        ),
      };
    }
    case 'people':
      return {
        classes: PEOPLE_CLASSES,
        classOf: Uint8Array.from(
          households.household_count_people,
          (people) => Math.min(Math.max(people, 1), PEOPLE_CLASSES.length) - 1
        ),
      };
  }
}

/** A state's one district is numbered 0, and DC's delegate's 98. */
const AT_LARGE_DISTRICT = 0;
const DELEGATE_DISTRICT = 98;

/** "Pennsylvania 1", "Delaware At-Large", or "District of Columbia". */
function districtText(districtGeoid: number): string {
  const name = stateOf(districtGeoid)?.name;
  if (!name) {
    return 'Unknown';
  }
  const district = districtGeoid % DISTRICTS_PER_STATE;
  if (district === DELEGATE_DISTRICT || name === 'District of Columbia') {
    return name;
  }
  return district === AT_LARGE_DISTRICT ? `${name} At-Large` : `${name} ${district}`;
}

/** How many households one stands for: never "0" for one that stands for some. */
function representedText(weight: number): string {
  return weight > 0 && weight < 1
    ? 'Fewer than 1'
    : formatNumber(weight, COUNTRY_ID, { maximumFractionDigits: 0 });
}

/**
 * "+$2,000 (+10.0%)". A negative net income has no share to take, and a
 * change that rounds to $0 has one only where the households by percentage
 * change are drawn with it.
 */
function changeText(before: number, after: number): string {
  const change = after - before;
  const amount = signedMoney(change, COUNTRY_ID);
  const isNothing = Math.round(change) === 0 && changeCategory(before, after) === 'No change';
  if (isNothing || before < 0) {
    return amount;
  }
  const percent = Math.abs(changeShare(before, after)) * 100;
  const sign = change > 0 ? '+' : '−';
  return `${amount} (${sign}${percent < 0.1 ? '<0.1' : formatNumber(percent, COUNTRY_ID, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)`;
}

/** One row of a household's card. */
export interface HouseholdCardRow {
  label: string;
  value: string;
}

/** The rows of a household's card. */
export function householdCard(
  households: V2SurveyHouseholds,
  household: number
): HouseholdCardRow[] {
  const before = households.baseline_household_net_income[household];
  const after = households.reform_household_net_income[household];
  const decile = households.household_income_decile[household];
  return [
    {
      label: 'Households represented',
      value: representedText(households.household_weight[household]),
    },
    {
      label: 'People',
      value: formatNumber(households.household_count_people[household], COUNTRY_ID),
    },
    {
      label: 'District',
      value: districtText(households.congressional_district_geoid[household]),
    },
    { label: INCOME_BEFORE_LABEL, value: money(before, COUNTRY_ID) },
    { label: INCOME_AFTER_LABEL, value: money(after, COUNTRY_ID) },
    { label: 'Change', value: changeText(before, after) },
    {
      label: 'Income decile',
      value: hasDecile(decile) ? String(decile) : 'None (negative income)',
    },
  ];
}
