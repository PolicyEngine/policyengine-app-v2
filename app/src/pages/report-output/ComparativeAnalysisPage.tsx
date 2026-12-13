import type { ComponentType } from 'react';
import type { SocietyWideReportOutput as SocietyWideOutput } from '@/api/societyWideCalculation';
import { CongressionalDistrictDataProvider } from '@/contexts/CongressionalDistrictDataContext';
import BudgetaryImpactByProgramSubPage from './budgetary-impact/BudgetaryImpactByProgramSubPage';
import BudgetaryImpactSubPage from './budgetary-impact/BudgetaryImpactSubPage';
import { AbsoluteChangeByDistrict } from './congressional-district/AbsoluteChangeByDistrict';
import { RelativeChangeByDistrict } from './congressional-district/RelativeChangeByDistrict';
import DistributionalImpactIncomeAverageSubPage from './distributional-impact/DistributionalImpactIncomeAverageSubPage';
import DistributionalImpactIncomeRelativeSubPage from './distributional-impact/DistributionalImpactIncomeRelativeSubPage';
import DistributionalImpactWealthAverageSubPage from './distributional-impact/DistributionalImpactWealthAverageSubPage';
import DistributionalImpactWealthRelativeSubPage from './distributional-impact/DistributionalImpactWealthRelativeSubPage';
import WinnersLosersIncomeDecileSubPage from './distributional-impact/WinnersLosersIncomeDecileSubPage';
import WinnersLosersWealthDecileSubPage from './distributional-impact/WinnersLosersWealthDecileSubPage';
import InequalityImpactSubPage from './inequality-impact/InequalityImpactSubPage';
import NotFoundSubPage from './NotFoundSubPage';
import DeepPovertyImpactByAgeSubPage from './poverty-impact/DeepPovertyImpactByAgeSubPage';
import DeepPovertyImpactByGenderSubPage from './poverty-impact/DeepPovertyImpactByGenderSubPage';
import PovertyImpactByAgeSubPage from './poverty-impact/PovertyImpactByAgeSubPage';
import PovertyImpactByGenderSubPage from './poverty-impact/PovertyImpactByGenderSubPage';
import PovertyImpactByRaceSubPage from './poverty-impact/PovertyImpactByRaceSubPage';

interface Props {
  output: SocietyWideOutput;
  runsBlocked?: boolean;
  view?: string;
  /** Reform policy ID, for a nationwide report's state district runs */
  reformPolicyId?: string;
  /** Baseline policy ID, for a nationwide report's state district runs */
  baselinePolicyId?: string;
  /** Year for calculations */
  year?: string;
  /** The report's region: 'us' for nationwide, 'state/ca' for a state, or another region */
  region?: string;
}

interface ViewComponentProps {
  output: SocietyWideOutput;
}

/**
 * Map of view names to their corresponding components
 * Add new views here as they are implemented
 */
const VIEW_MAP: Record<string, ComponentType<ViewComponentProps>> = {
  'budgetary-impact-overall': BudgetaryImpactSubPage,
  'budgetary-impact-by-program': BudgetaryImpactByProgramSubPage,
  'distributional-impact-income-relative': DistributionalImpactIncomeRelativeSubPage,
  'distributional-impact-income-average': DistributionalImpactIncomeAverageSubPage,
  'distributional-impact-wealth-relative': DistributionalImpactWealthRelativeSubPage,
  'distributional-impact-wealth-average': DistributionalImpactWealthAverageSubPage,
  'winners-losers-income-decile': WinnersLosersIncomeDecileSubPage,
  'winners-losers-wealth-decile': WinnersLosersWealthDecileSubPage,
  'poverty-impact-age': PovertyImpactByAgeSubPage,
  'poverty-impact-gender': PovertyImpactByGenderSubPage,
  'poverty-impact-race': PovertyImpactByRaceSubPage,
  'deep-poverty-impact-age': DeepPovertyImpactByAgeSubPage,
  'deep-poverty-impact-gender': DeepPovertyImpactByGenderSubPage,
  'inequality-impact': InequalityImpactSubPage,
  'congressional-district-absolute': AbsoluteChangeByDistrict,
  'congressional-district-relative': RelativeChangeByDistrict,
};

/**
 * Sub-router for Comparative Analysis tab - maps :view URL parameter to specific chart components.
 * Acts as a mini-router to keep SocietyWideReportOutput clean as we add 20+ analysis charts.
 *
 * Wraps content with CongressionalDistrictDataProvider, which gives the
 * congressional district views their labels, scope, policies and year; a
 * nationwide report's two district views share one set of state runs.
 */
export function ComparativeAnalysisPage({
  output,
  runsBlocked,
  view,
  reformPolicyId,
  baselinePolicyId,
  year,
  region,
}: Props) {
  // If no view specified, use a fallback (sidebar auto-navigates to first leaf)
  const effectiveView = view || 'budgetary-impact-overall';

  // Look up component in map
  const ViewComponent = VIEW_MAP[effectiveView];

  // Render content
  const content = ViewComponent ? <ViewComponent output={output} /> : <NotFoundSubPage />;

  // Wrap with CongressionalDistrictDataProvider if we have the required props.
  if (reformPolicyId && baselinePolicyId && year) {
    return (
      <CongressionalDistrictDataProvider
        runsBlocked={runsBlocked}
        reformPolicyId={reformPolicyId}
        baselinePolicyId={baselinePolicyId}
        year={year}
        region={region}
      >
        {content}
      </CongressionalDistrictDataProvider>
    );
  }

  return content;
}
