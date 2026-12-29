import { useState } from 'react';
import { useSelector } from 'react-redux';
import { WINDOW_YEARS, YearsPicker } from '@/components/flagship/reform/DraftHeader';
import PopulationPicker from '@/components/flagship/reform/PopulationPicker';
import SavedItemRunBox from '@/components/flagship/SavedItemRunBox';
import { createReportLabel } from '@/libs/flagship/reportButtonLabels';
import { windowSizeChoices, windowSizeWithin } from '@/libs/flagship/supportedYears';
import { getLastSupportedYear, getTaxYears } from '@/libs/metadataUtils';
import { RootState } from '@/store';

/** What a run from the box simulates. */
export interface ReformRun {
  /** The year the report scores in full: where a window starts. */
  year: number;
  /** The years of budget from `year`: 1 for the year alone. */
  windowYears: number;
  /** The population's region; empty for the whole country. */
  region: string;
}

/**
 * A saved reform's run, while it has no report: Build's year and
 * population choices, and a button that runs the report, in the run box
 * every saved item's page draws (SavedItemRunBox). It starts in the
 * reform's own year, for one year, on the whole country. It offers no
 * comparison: the run is against current law.
 */
export default function ReformRunBox({
  countryId,
  initialYear,
  disabled,
  disabledReason,
  running,
  onRun,
}: {
  countryId: string;
  /** The year it starts on: the reform's own. */
  initialYear: number;
  disabled: boolean;
  /** Why the run can't start, on the button. */
  disabledReason?: string;
  /** A run is starting. */
  running: boolean;
  onRun: (run: ReformRun) => void;
}) {
  const [year, setYear] = useState(initialYear);
  const [chosenWindowYears, setChosenWindowYears] = useState(1);
  const [region, setRegion] = useState('');
  const regions = useSelector((state: RootState) => state.metadata.economyOptions.region);
  const taxYears = useSelector(getTaxYears);
  const lastSupportedYear = useSelector(getLastSupportedYear);
  const yearOptions =
    taxYears.length > 0 ? taxYears.map((taxYear) => Number(taxYear.value)) : [year];
  // As in Build: no window runs past the last year the model covers.
  const windowYears = windowSizeWithin(chosenWindowYears, year, lastSupportedYear);

  return (
    <SavedItemRunBox
      title="Create a report for this reform"
      runLabel={createReportLabel(false)}
      running={running}
      disabled={disabled}
      disabledReason={disabledReason}
      onRun={() => onRun({ year, windowYears, region })}
    >
      <YearsPicker
        year={year}
        windowYears={windowYears}
        yearOptions={yearOptions}
        windowOptions={windowSizeChoices(WINDOW_YEARS, year, lastSupportedYear)}
        onYearChange={setYear}
        onWindowChange={setChosenWindowYears}
      />
      <PopulationPicker
        value={region}
        onChange={(next) => setRegion(next ?? '')}
        regions={regions}
        countryId={countryId}
      />
    </SavedItemRunBox>
  );
}
