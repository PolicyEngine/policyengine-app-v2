import type { ComponentProps } from 'react';
import EarningsVariationSubPage from '@/components/flagship/report/household/EarningsVariationSubPage';
import MarginalTaxRatesSubPage from '@/components/flagship/report/household/MarginalTaxRatesSubPage';

/** What both variation pages are given: the household, its policies or its variations. */
type SharedVariationPageProps = Omit<
  ComponentProps<typeof EarningsVariationSubPage>,
  'alsoOfferInputs' | 'hideSpmFootnote' | 'tidyChart'
>;

/**
 * One of app v3's variation pages (Varying earnings, Marginal tax rates),
 * with the settings app v3 gives them whichever API calculated the
 * household: no SPM methodology footnote, a tidied chart, the household's
 * own amounts offered beside the calculated variables, and the currency
 * named in the marginal tax rate explainer. The API v1 path (HouseholdBreakdowns) and the API v2 path
 * (V2HouseholdVariation) both render the pages through it.
 */
export default function HouseholdVariationPage({
  view,
  householdInputs,
  offerUncalculatedVariables,
  selectedVariable,
  onSelectedVariableChange,
  inPlaceOfChart,
  ...pageProps
}: SharedVariationPageProps & {
  view: 'earnings-variation' | 'marginal-tax-rates';
  /** The household's own amount inputs, offered on Varying earnings (issue #1096). */
  householdInputs?: string[];
}) {
  return view === 'earnings-variation' ? (
    <EarningsVariationSubPage
      {...pageProps}
      alsoOfferInputs={householdInputs}
      offerUncalculatedVariables={offerUncalculatedVariables}
      selectedVariable={selectedVariable}
      onSelectedVariableChange={onSelectedVariableChange}
      inPlaceOfChart={inPlaceOfChart}
      hideSpmFootnote
      tidyChart
    />
  ) : (
    <MarginalTaxRatesSubPage {...pageProps} currencyAwareText hideSpmFootnote tidyChart />
  );
}
