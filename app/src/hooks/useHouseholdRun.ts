import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import { reformPolicyOnly, savedReformName } from '@/components/flagship/reform/BaselinePicker';
import { useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useRunHouseholdReport } from '@/hooks/useRunHouseholdReport';
import { CHANGES_NOTHING_REASON, useSavedReformRunInputs } from '@/hooks/useSavedReformRunInputs';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3Variables } from '@/hooks/useV3Variables';
import type { CountryId } from '@/libs/countries';
import { householdMatchesReportYear } from '@/libs/flagship/copyHouseholdToYear';
import { CURRENT_LAW_REPORT_TITLE } from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import type { Household } from '@/models/Household';

/**
 * A saved household's run, wherever it starts: its own page's run box
 * (HouseholdRunBox) and a new household's page (NewHouseholdView). It holds
 * the choice of current law or one of the saved reforms "Your library"
 * lists, says why the run can't start, and runs the household report on a
 * saved household through Build's own household run (useRunHouseholdReport).
 *
 * Under current law the report is of current law alone; under a saved
 * reform it is that reform against current law, its changes worked out as
 * on the reform's own page (useSavedReformRunInputs).
 */
export function useHouseholdRun({
  countryId,
  household,
  year,
}: {
  countryId: CountryId;
  /** The household as it would run: its inputs must be in `year`. */
  household: Household;
  year: number;
}) {
  // This session's saved reforms, under the key Your library reads them by.
  const reformStore = useReformStore();
  const { scope } = useV3SavedWork();
  const { data: savedReforms } = useQuery({
    queryKey: ['reforms', scope, countryId],
    queryFn: () => reformStore.findMine(countryId),
  });
  // An archived reform is listed nowhere, as in Your library.
  const listedReforms = useMemo(
    () => (savedReforms ?? []).filter((reform) => !reform.archived),
    [savedReforms]
  );
  // A reform saved before dynamics had their own control is offered, as in
  // Build, as its policy alone: API v2's policy check lists its dynamic
  // parameters as missing, but the run sends them as its dynamics.
  const { catalog } = useV3ModelAssumptions();
  const offeredReforms = useMemo(
    () =>
      listedReforms.map((reform) =>
        reformPolicyOnly(reform, (path) => isDynamicParameter(catalog, path))
      ),
    [listedReforms, catalog]
  );
  // None chosen is current law.
  const [chosenReformId, setChosenReformId] = useState<string | undefined>();
  const reform = chosenReformId
    ? (listedReforms.find((listed) => listed.id === chosenReformId) ?? null)
    : null;
  const reformInputs = useSavedReformRunInputs(reform);
  // The model's variables say which variables the report calculates.
  const variables = useV3Variables();
  const runHouseholdReport = useRunHouseholdReport();

  const changesNothing = !!reform && reformInputs.changesNothingIn(year);
  const missingParameters = reform ? reformInputs.missingParameters : [];
  const disabledReason =
    missingParameters.length > 0
      ? `Uses parameters the model no longer has: ${missingParameters.join(', ')}`
      : changesNothing
        ? CHANGES_NOTHING_REASON
        : undefined;
  const disabled =
    runHouseholdReport.isRunning ||
    variables.status !== 'ready' ||
    !householdMatchesReportYear(household, String(year)) ||
    (!!reform &&
      (reformInputs.dynamicsLoading ||
        reformInputs.waiting ||
        reformInputs.failed ||
        !!reform.parametersUnavailable)) ||
    disabledReason !== undefined;

  /**
   * Runs the report on a saved household, under the reform chosen when this
   * was drawn. The run makes the reform's policy from its values, as the
   * reform's own page does, rather than reuse the policy its save stored:
   * that one may predate typed saves, or also set the dynamic parameters
   * sent here.
   */
  const run = (savedHousehold: SavedHousehold) => {
    const { provisions, dynamics } = reformInputs.inputsIn(year);
    return runHouseholdReport.run({
      savedHousehold,
      year,
      title: reform ? savedReformName(reform) : CURRENT_LAW_REPORT_TITLE,
      provisions,
      ...(dynamics.length > 0 ? { dynamics } : {}),
      reformId: reform?.id ?? null,
    });
  };

  return {
    /** The saved reform chosen, or null for current law. */
    reform,
    chooseReform: setChosenReformId,
    /** The saved reforms the reform choice offers. */
    offeredReforms,
    disabled,
    /** Why the run is off, when the chosen reform is the reason. */
    disabledReason,
    isRunning: runHouseholdReport.isRunning,
    /** Why the last run did not start. */
    error: runHouseholdReport.error,
    run,
  };
}

export type HouseholdRun = ReturnType<typeof useHouseholdRun>;
