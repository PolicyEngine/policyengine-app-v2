import { useId, useState } from 'react';
import { IconChartBar } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import { WINDOW_YEARS, YearsPicker } from '@/components/flagship/reform/DraftHeader';
import PopulationPicker from '@/components/flagship/reform/PopulationPicker';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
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
 * population choices, and a button that runs the report. It starts in the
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
  const titleId = useId();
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
    <section
      aria-labelledby={titleId}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.white,
      }}
    >
      <Text
        id={titleId}
        style={{
          margin: 0,
          fontSize: typography.fontSize.base,
          fontWeight: typography.fontWeight.semibold,
        }}
      >
        Create a report for this reform
      </Text>
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
        Choose the years and the population to simulate.
      </Text>
      {/* On a phone the two choices share a row, and the run takes the next, as in Build. */}
      <div
        className="tw:flex tw:flex-wrap tw:items-center tw:max-sm:flex-col tw:max-sm:items-stretch"
        style={{ gap: spacing.sm }}
      >
        <div
          className="tw:flex tw:flex-wrap tw:items-center tw:max-sm:grid tw:max-sm:grid-cols-2 tw:max-sm:[&>*]:w-full"
          style={{ gap: spacing.sm }}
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
        </div>
        <Button
          className="tw:ml-auto tw:h-11 tw:max-sm:ml-0 tw:max-sm:w-full"
          onClick={() => onRun({ year, windowYears, region })}
          disabled={disabled}
          title={disabledReason}
        >
          <IconChartBar size={16} aria-hidden />
          {createReportLabel(running)}
        </Button>
      </div>
    </section>
  );
}
