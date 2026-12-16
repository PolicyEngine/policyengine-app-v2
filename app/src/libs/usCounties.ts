/**
 * US counties by state, for the household builder's county choice. The
 * lists come from policyengine-us (see data/usCounties/README.md); they are
 * the same whichever API the app reads, so they need no model information.
 */
import { useEffect, useState } from 'react';
import STATE_FIPS from '@/data/usCounties/state_fips_2020.json';

export interface USCounty {
  /** The county's five-digit FIPS code: its state's two digits, then its own three. */
  fips: string;
  name: string;
}

/** Each state's counties, keyed by the state's two-letter code, as [FIPS code, name] pairs. */
export type USCountiesByState = Record<string, string[][]>;

/** A county as the county list offers it. */
export interface USCountyChoice extends USCounty {
  /** Its state's two-letter code, as the model's State input (`state_name`) takes it. */
  state: string;
  /** What the list shows: the county's name, then its state's with no State chosen. */
  label: string;
}

/**
 * The full names of the states and territories the model's State input
 * (`state_name`) offers and the county lists hold, as the model names them.
 * American Samoa (AS) and the U.S. Minor Outlying Islands (UM) have counties
 * in the lists but no State in the model, so they have no name here.
 */
export const US_STATE_NAMES: Record<string, string> = {
  AL: 'Alabama',
  AK: 'Alaska',
  AZ: 'Arizona',
  AR: 'Arkansas',
  CA: 'California',
  CO: 'Colorado',
  CT: 'Connecticut',
  DC: 'District of Columbia',
  DE: 'Delaware',
  FL: 'Florida',
  GA: 'Georgia',
  HI: 'Hawaii',
  ID: 'Idaho',
  IL: 'Illinois',
  IN: 'Indiana',
  IA: 'Iowa',
  KS: 'Kansas',
  KY: 'Kentucky',
  LA: 'Louisiana',
  ME: 'Maine',
  MD: 'Maryland',
  MA: 'Massachusetts',
  MI: 'Michigan',
  MN: 'Minnesota',
  MS: 'Mississippi',
  MO: 'Missouri',
  MT: 'Montana',
  NE: 'Nebraska',
  NV: 'Nevada',
  NH: 'New Hampshire',
  NJ: 'New Jersey',
  NM: 'New Mexico',
  NY: 'New York',
  NC: 'North Carolina',
  ND: 'North Dakota',
  OH: 'Ohio',
  OK: 'Oklahoma',
  OR: 'Oregon',
  PA: 'Pennsylvania',
  RI: 'Rhode Island',
  SC: 'South Carolina',
  SD: 'South Dakota',
  TN: 'Tennessee',
  TX: 'Texas',
  UT: 'Utah',
  VT: 'Vermont',
  VA: 'Virginia',
  WA: 'Washington',
  WV: 'West Virginia',
  WI: 'Wisconsin',
  WY: 'Wyoming',
  GU: 'Guam',
  MP: 'Northern Mariana Islands',
  PR: 'Puerto Rico',
  VI: 'Virgin Islands',
};

const STATE_FIPS_BY_CODE: Record<string, string> = STATE_FIPS;

let loading: Promise<USCountiesByState> | null = null;
let loaded: USCountiesByState | null = null;

/**
 * Every state's counties (95 KB), loaded the first time a county list is
 * shown, then kept. A failed load is tried again on the next call.
 */
export function loadUSCounties(): Promise<USCountiesByState> {
  if (!loading) {
    const attempt = import('@/data/usCounties/counties_2020.json').then((module) => {
      loaded = module.default satisfies USCountiesByState;
      return loaded;
    });
    loading = attempt;
    attempt.catch(() => {
      if (loading === attempt) {
        loading = null;
      }
    });
  }
  return loading;
}

const choicesByList = new WeakMap<USCountiesByState, Map<string, USCountyChoice[]>>();

/**
 * The county list's choices. With a state: its counties, in alphabetical
 * order of name (none for a code with none). Without one: every county in a
 * state the model's State input offers, in alphabetical order of the state's
 * full name, each named with it ("Los Angeles County, California"). Each
 * list is made once and kept.
 */
export function countyChoices(all: USCountiesByState, stateCode: string | null): USCountyChoice[] {
  let lists = choicesByList.get(all);
  if (!lists) {
    lists = new Map();
    choicesByList.set(all, lists);
  }
  const key = stateCode ?? '';
  let choices = lists.get(key);
  if (!choices) {
    choices = stateCode
      ? (all[stateCode] ?? []).map(([fips, name]) => ({
          fips,
          name,
          state: stateCode,
          label: name,
        }))
      : Object.keys(US_STATE_NAMES)
          .sort((left, right) => US_STATE_NAMES[left].localeCompare(US_STATE_NAMES[right]))
          .flatMap((state) =>
            (all[state] ?? []).map(([fips, name]) => ({
              fips,
              name,
              state,
              label: `${name}, ${US_STATE_NAMES[state]}`,
            }))
          );
    lists.set(key, choices);
  }
  return choices;
}

/** Whether a county's five-digit FIPS code is one of the state's, by the state's two digits. */
export function isCountyInState(countyFips: string, stateCode: string | null): boolean {
  const statePrefix = stateCode ? STATE_FIPS_BY_CODE[stateCode] : undefined;
  return (
    statePrefix !== undefined && /^\d{5}$/.test(countyFips) && countyFips.startsWith(statePrefix)
  );
}

/**
 * Every state's counties once `wanted` is true: null while they load, and
 * `failed` if they could not be.
 */
export function useUSCounties(wanted: boolean): {
  counties: USCountiesByState | null;
  failed: boolean;
} {
  const [counties, setCounties] = useState<USCountiesByState | null>(loaded);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!wanted || counties) {
      return;
    }
    let current = true;
    loadUSCounties().then(
      (all) => {
        if (current) {
          setCounties(all);
          setFailed(false);
        }
      },
      () => {
        if (current) {
          setFailed(true);
        }
      }
    );
    return () => {
      current = false;
    };
  }, [wanted, counties]);
  return { counties, failed };
}
