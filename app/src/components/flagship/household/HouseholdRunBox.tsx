import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import BaselinePicker, {
  reformPolicyOnly,
  savedReformName,
} from '@/components/flagship/reform/BaselinePicker';
import { YearsPicker } from '@/components/flagship/reform/DraftHeader';
import SavedItemRunBox from '@/components/flagship/SavedItemRunBox';
import { Stack, Text } from '@/components/ui';
import { CURRENT_YEAR } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useReformStore, useV3SavedWork } from '@/hooks/useFlagshipStores';
import { useRunHouseholdReport } from '@/hooks/useRunHouseholdReport';
import { CHANGES_NOTHING_REASON, useSavedReformRunInputs } from '@/hooks/useSavedReformRunInputs';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3Variables } from '@/hooks/useV3Variables';
import {
  householdMatchesReportYear,
  householdSetUpYear,
} from '@/libs/flagship/copyHouseholdToYear';
import { CURRENT_LAW_REPORT_TITLE } from '@/libs/flagship/draftLabels';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { createReportLabel } from '@/libs/flagship/reportButtonLabels';

/**
 * A saved household's run, on its own page: the year, current law or one of
 * the saved reforms "Your library" lists, and a button that runs the
 * household report and opens it, in the run box every saved item's page
 * draws (SavedItemRunBox). The household is the population.
 *
 * Its inputs are stored for one year, so the page runs that year alone;
 * another year runs from Build, which asks before it copies them. Under
 * current law the report is of current law alone; under a saved reform it
 * is that reform against current law, its changes worked out as on the
 * reform's own page (useSavedReformRunInputs). The run goes through Build's
 * own household run (useRunHouseholdReport), on the household as it is
 * stored: it saves nothing but the report.
 */
export default function HouseholdRunBox({ savedHousehold }: { savedHousehold: SavedHousehold }) {
  const { countryId, household } = savedHousehold;
  // A household that names no year shows this one, and can't run.
  const householdYear = Number(householdSetUpYear(household) ?? CURRENT_YEAR);
  const [year, setYear] = useState(householdYear);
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

  const run = () => {
    const { provisions, dynamics } = reformInputs.inputsIn(year);
    // The run makes the reform's policy from these values, as the reform's
    // own page does, rather than reuse the policy its save stored: that one
    // may predate typed saves, or also set the dynamic parameters sent here.
    void runHouseholdReport.run({
      savedHousehold,
      year,
      title: reform ? savedReformName(reform) : CURRENT_LAW_REPORT_TITLE,
      provisions,
      ...(dynamics.length > 0 ? { dynamics } : {}),
      reformId: reform?.id ?? null,
    });
  };

  return (
    <Stack style={{ gap: spacing.sm }}>
      <SavedItemRunBox
        title="Create a report for this household"
        runLabel={reform ? createReportLabel(false) : createReportLabel(false, true)}
        running={runHouseholdReport.isRunning}
        disabled={disabled}
        disabledReason={disabledReason}
        onRun={run}
      >
        <YearsPicker
          year={year}
          windowYears={1}
          yearOptions={[householdYear]}
          windowOptions={[1]}
          onYearChange={setYear}
          onWindowChange={() => undefined}
          windowChoice={false}
        />
        <BaselinePicker
          label="Reform"
          value={reform?.id}
          onChange={setChosenReformId}
          reforms={offeredReforms}
        />
      </SavedItemRunBox>
      {runHouseholdReport.error && (
        <Text role="alert" style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
          {runHouseholdReport.error}
        </Text>
      )}
    </Stack>
  );
}
