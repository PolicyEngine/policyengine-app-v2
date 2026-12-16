import type { RunReportProvision } from '@/libs/flagship/runReport';

/** The Child Tax Credit's base amount, whose change alone the cover names. */
const CTC_BASE_AMOUNT_PREFIX = 'gov.irs.credits.ctc.amount.base';

/**
 * The heading on a report's cover. A reform that changes only the Child
 * Tax Credit's base amount is headed by what it does to the credit:
 * "Increasing", "Reducing" or "Setting the Child Tax Credit" against
 * current law, and "Changing the Child Tax Credit" against a saved reform
 * (`customBaselineLabel`), where current law says nothing of the
 * direction. Any other report is headed by its title.
 */
export function reportCoverHeading(
  provisions: readonly RunReportProvision[],
  customBaselineLabel: string | null | undefined,
  title: string
): string {
  const onlyProvision = provisions.length === 1 ? provisions[0] : null;
  if (!onlyProvision?.path.startsWith(CTC_BASE_AMOUNT_PREFIX)) {
    return title;
  }
  if (customBaselineLabel) {
    return 'Changing the Child Tax Credit';
  }
  const value = Number(onlyProvision.value);
  const currentLaw = Number(onlyProvision.baselineValue);
  const verb = value > currentLaw ? 'Increasing' : value < currentLaw ? 'Reducing' : 'Setting';
  return `${verb} the Child Tax Credit`;
}
