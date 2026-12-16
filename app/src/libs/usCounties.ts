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

/** A state's counties, in alphabetical order of name; none without a state, or for a code with none. */
export function countiesOfState(all: USCountiesByState, stateCode: string | null): USCounty[] {
  return (stateCode ? (all[stateCode] ?? []) : []).map(([fips, name]) => ({ fips, name }));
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
