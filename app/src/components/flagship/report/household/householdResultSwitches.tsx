import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { HouseholdBreakdownView } from '@/components/flagship/report/household/HouseholdBreakdowns';
import ShareChartButton from '@/components/flagship/report/ShareChartButton';
import { useSharedChart } from '@/contexts/SharedChartContext';

/** Which of a household result's outputs is open, and how each one's own switch is set. */
export interface HouseholdResultSwitches {
  view: 'summary' | HouseholdBreakdownView;
  /** What "Varying earnings" shows: each policy's amounts, or the change between them. */
  earningsChart: 'both' | 'absolute' | 'relative';
  /** The variable that "Varying earnings" charts, once one is picked, and when it was. */
  earningsVariable: { variable: string; at: number } | null;
  /** What "Marginal tax rates" shows: each policy's rates, or the difference between them. */
  taxRatesChart: 'both' | 'difference';
}

/** What "Varying earnings" charts until the reader picks a variable. */
export const USUAL_EARNINGS_VARIABLE = 'household_net_income';

const USUAL_SWITCHES: Omit<HouseholdResultSwitches, 'view'> = {
  earningsChart: 'both',
  earningsVariable: null,
  taxRatesChart: 'both',
};

/** The outputs that share one calculation across earnings, a picked variable's included. */
const ACROSS_EARNINGS: HouseholdResultSwitches['view'][] = [
  'earnings-variation',
  'marginal-tax-rates',
];

/** The switches once `view` is open: an output that was left for it goes back to how it starts. */
function switchesOnOpening(
  view: HouseholdResultSwitches['view'],
  current: HouseholdResultSwitches
): HouseholdResultSwitches {
  if (view === current.view) {
    return current;
  }
  const keepsVariable = [view, current.view].every((output) => ACROSS_EARNINGS.includes(output));
  return {
    ...USUAL_SWITCHES,
    earningsVariable: keepsVariable ? current.earningsVariable : null,
    view,
  };
}

type SetSwitch = <Name extends keyof HouseholdResultSwitches>(
  name: Name,
  position: HouseholdResultSwitches[Name]
) => void;

const HouseholdResultSwitchesContext = createContext<{
  switches: HouseholdResultSwitches;
  setSwitch: SetSwitch;
} | null>(null);

/** The switches where a link's chart puts them; `positions` are as `SHARED_CHARTS` orders them. */
function switchesOfLink(positions: readonly string[]): Partial<HouseholdResultSwitches> {
  const [view, chart, variable] = positions;
  switch (view) {
    case 'summary':
    case 'net-income':
      return { view };
    case 'earnings-variation':
      return {
        view,
        earningsChart: chart as HouseholdResultSwitches['earningsChart'],
        earningsVariable:
          variable === USUAL_EARNINGS_VARIABLE ? null : { variable, at: Date.now() },
      };
    case 'marginal-tax-rates':
      return { view, taxRatesChart: chart as HouseholdResultSwitches['taxRatesChart'] };
    default:
      return {};
  }
}

/** The open output as a link names it: the reverse of `switchesOfLink`. */
function positionsForLink(switches: HouseholdResultSwitches): string[] {
  const { view, earningsChart, earningsVariable, taxRatesChart } = switches;
  switch (view) {
    case 'earnings-variation':
      return [view, earningsChart, earningsVariable?.variable ?? USUAL_EARNINGS_VARIABLE];
    case 'marginal-tax-rates':
      return [view, taxRatesChart];
    default:
      return [view];
  }
}

/**
 * Holds the switches of a household report's result, so that its "Share"
 * posts them where they are. They start where the page's address says.
 */
export function HouseholdResultSwitchesProvider({
  usualView,
  children,
}: {
  /** The output open first, unless the address names one. */
  usualView: HouseholdResultSwitches['view'];
  children: ReactNode;
}) {
  const { positions } = useSharedChart('household_result');
  const [switches, setSwitches] = useState<HouseholdResultSwitches>(() => ({
    ...USUAL_SWITCHES,
    view: usualView,
    ...switchesOfLink(positions),
  }));
  const setSwitch = useCallback<SetSwitch>(
    (name, position) =>
      setSwitches((current) =>
        name === 'view'
          ? switchesOnOpening(position as HouseholdResultSwitches['view'], current)
          : { ...current, [name]: position }
      ),
    []
  );
  const value = useMemo(() => ({ switches, setSwitch }), [switches, setSwitch]);
  return (
    <HouseholdResultSwitchesContext.Provider value={value}>
      {children}
    </HouseholdResultSwitchesContext.Provider>
  );
}

/**
 * One switch of a household result: the report's, where a provider holds
 * them, else the component's own, as on a society-wide report's "Household"
 * tab.
 */
export function useHouseholdResultSwitch<Name extends keyof HouseholdResultSwitches>(
  name: Name,
  usual: HouseholdResultSwitches[Name]
): [HouseholdResultSwitches[Name], (position: HouseholdResultSwitches[Name]) => void] {
  const held = useContext(HouseholdResultSwitchesContext);
  const [own, setOwn] = useState(usual);
  return held ? [held.switches[name], (position) => held.setSwitch(name, position)] : [own, setOwn];
}

/** "Share" for a household report's result, as it is shown; nothing where no report's result is. */
export function ShareHouseholdResult() {
  const held = useContext(HouseholdResultSwitchesContext);
  return held ? (
    <ShareChartButton card="household_result" positions={positionsForLink(held.switches)} />
  ) : null;
}
