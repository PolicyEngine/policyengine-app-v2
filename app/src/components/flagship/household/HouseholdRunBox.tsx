import { useState } from 'react';
import type { SavedHousehold } from '@/api/savedHouseholdStore';
import BaselinePicker from '@/components/flagship/reform/BaselinePicker';
import { YearsPicker } from '@/components/flagship/reform/DraftHeader';
import SavedItemRunBox from '@/components/flagship/SavedItemRunBox';
import { Stack, Text } from '@/components/ui';
import { CURRENT_YEAR } from '@/constants';
import { colors, spacing, typography } from '@/designTokens';
import { useHouseholdRun, type HouseholdRun } from '@/hooks/useHouseholdRun';
import { householdSetUpYear } from '@/libs/flagship/copyHouseholdToYear';

/**
 * A saved household's run, on its own page: the year, current law or one of
 * the saved reforms "Your library" lists, and a button that runs the
 * household report and opens it, in the run box every saved item's page
 * draws (SavedItemRunBox). The household is the population.
 *
 * Its inputs are stored for one year, so the page runs that year alone;
 * another year runs from Build, which asks before it copies them. The run
 * (useHouseholdRun) goes through Build's own household run, on the
 * household as it is stored: it saves nothing but the report.
 */
export default function HouseholdRunBox({ savedHousehold }: { savedHousehold: SavedHousehold }) {
  const { countryId, household } = savedHousehold;
  // A household that names no year shows this one, and can't run.
  const householdYear = Number(householdSetUpYear(household) ?? CURRENT_YEAR);
  const [year, setYear] = useState(householdYear);
  const householdRun = useHouseholdRun({ countryId, household, year });

  return (
    <Stack style={{ gap: spacing.sm }}>
      <SavedItemRunBox
        title="Create a report for this household"
        currentLawAlone={!householdRun.reform}
        running={householdRun.isRunning}
        disabled={householdRun.disabled}
        disabledReason={householdRun.disabledReason}
        onRun={() => void householdRun.run(savedHousehold)}
      >
        <HouseholdRunChoices
          year={year}
          yearOptions={[householdYear]}
          onYearChange={setYear}
          householdRun={householdRun}
        />
      </SavedItemRunBox>
      {householdRun.error && (
        <Text role="alert" style={{ fontSize: typography.fontSize.sm, color: colors.error }}>
          {householdRun.error}
        </Text>
      )}
    </Stack>
  );
}

/**
 * A household run's two choices, in the run box and in a new household's
 * bar: the year ("Year"), and the reform ("Reform": current law or a saved
 * reform). A household report runs one year, so there is no window.
 */
export function HouseholdRunChoices({
  year,
  yearOptions,
  onYearChange,
  householdRun,
}: {
  year: number;
  yearOptions: number[];
  onYearChange: (year: number) => void;
  householdRun: HouseholdRun;
}) {
  return (
    <>
      <YearsPicker
        year={year}
        windowYears={1}
        yearOptions={yearOptions}
        windowOptions={[1]}
        onYearChange={onYearChange}
        onWindowChange={() => undefined}
        windowChoice={false}
      />
      <BaselinePicker
        label="Reform"
        value={householdRun.reform?.id}
        onChange={householdRun.chooseReform}
        reforms={householdRun.offeredReforms}
      />
    </>
  );
}
