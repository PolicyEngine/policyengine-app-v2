import { useId, useState, type ReactNode } from 'react';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';
import { ReportSectionHeading } from '@/components/flagship/report/ReportTabs';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import SectionPanel, { SECTION_NOTE_STYLE } from '@/components/flagship/report/SectionPanel';
import HouseholdIncomeChart from '@/components/flagship/report/survey-households/HouseholdIncomeChart';
import {
  HOUSEHOLD_COLOUR_OPTIONS,
  HOUSEHOLD_POSITION_OPTIONS,
  HOUSEHOLD_SIZE_OPTIONS,
  type HouseholdChoiceOption,
  type HouseholdColourChoice,
  type HouseholdPosition,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import { ErrorState } from '@/components/flagship/states';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Stack,
  Text,
} from '@/components/ui';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import {
  useV2BudgetWindowReportId,
  useV2BudgetWindowRunId,
} from '@/contexts/V2BudgetWindowContext';
import { useV2ShownReport } from '@/contexts/V2ShownReportContext';
import { colors, spacing, typography } from '@/designTokens';
import { useV2SurveyHouseholds, type SurveyHouseholdsRun } from '@/hooks/useV2SurveyHouseholds';
import { isRunOutOfDate } from '@/libs/flagship/reportRunVersions';

const CIRCLE_EXPLANATION =
  'Each circle is one household in the survey, sized by how many households it represents.';

/** What API v2's refusals mean to a reader, by code. */
const REFUSAL_NOTES: Record<string, string> = {
  simulation_output_gone: 'This run’s households are no longer stored.',
  survey_households_not_available: 'This run’s version of the model didn’t store its households.',
};
/** Said of a run on an older version: a run on the current one stores the households. */
const RUN_AGAIN_NOTE = 'Run the report again to see them.';

/** One of the choices above the chart: its name, and a list of its options. */
function HouseholdChoice<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly HouseholdChoiceOption<Value>[];
  onChange: (value: Value) => void;
}) {
  const labelId = useId();
  return (
    <div
      className="tw:max-sm:w-full"
      style={{ display: 'flex', alignItems: 'center', gap: spacing.sm }}
    >
      <span
        id={labelId}
        className="tw:max-sm:w-14"
        style={{
          flex: 'none',
          fontFamily: typography.fontFamily.primary,
          fontSize: typography.fontSize.sm,
          color: colors.text.secondary,
        }}
      >
        {label}
      </span>
      <Select value={value} onValueChange={(next) => onChange(next as Value)}>
        <SelectTrigger
          aria-labelledby={labelId}
          size="sm"
          className="tw:w-auto tw:cursor-pointer tw:bg-white tw:hover:border-primary-500 tw:max-sm:min-h-10 tw:max-sm:min-w-0 tw:max-sm:flex-1"
          style={{ fontFamily: typography.fontFamily.primary }}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {options.map((option) => (
            <SelectItem
              key={option.value}
              value={option.value}
              className="tw:cursor-pointer tw:max-sm:min-h-10"
            >
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/**
 * The run to read, of the report the page shows. A budget window's year is
 * read by the window's own run and the year: the year's report run belongs
 * to the window's run, and is no run of a report by itself.
 */
function useShownRun(report: V2EconomyReportItem | undefined): SurveyHouseholdsRun | null {
  const windowReportId = useV2BudgetWindowReportId();
  const windowRunId = useV2BudgetWindowRunId();
  if (!report?.run) {
    return null;
  }
  const countryId = report.country_id;
  if (windowReportId) {
    return windowRunId
      ? { countryId, reportId: windowReportId, runId: windowRunId, year: report.year ?? undefined }
      : null;
  }
  return { countryId, reportId: report.id, runId: report.run.id };
}

/**
 * A US nationwide report's Breakdowns tab: every household of the survey
 * that the shown run calculated, drawn by net income. The households load
 * when the tab first opens, and stay for the visit.
 */
export default function SurveyHouseholdsSection({
  open,
  pending,
}: {
  /** Whether the tab is open now: its content stays drawn, hidden, once it has opened. */
  open: boolean;
  /** Shown until the report's results are in; nothing once they are. */
  pending?: ReactNode;
}) {
  const report = useV2ShownReport()?.report;
  const run = useShownRun(report);
  const reportRerun = useReportRerun();
  const {
    data: households,
    error,
    isPending,
    refetch,
  } = useV2SurveyHouseholds(run, { enabled: open && !pending });
  const [position, setPosition] = useState<HouseholdPosition>('before');
  const [size, setSize] = useState<HouseholdSizeChoice>('households');
  const [colour, setColour] = useState<HouseholdColourChoice>('change');

  const refusalNote = isV2ApiError(error) ? REFUSAL_NOTES[error.code ?? ''] : undefined;
  // On the current version a re-run answers the run there is, with nothing more stored.
  const rerunStoresHouseholds = !!report && isRunOutOfDate(report.run, report.current_versions);
  const canRerun =
    rerunStoresHouseholds && reportRerun?.canRerun && reportRerun.state.status === 'idle';

  return (
    <Stack style={{ gap: spacing.md }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: spacing.xs }}>
        <ReportSectionHeading id="breakdowns" title="Households" />
        <InfoIconButton explanation={CIRCLE_EXPLANATION} />
      </div>
      {pending}
      {!pending && run && isPending && <RunLoading label="Loading households" />}
      {refusalNote && (
        <SectionPanel>
          <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
            <Text style={SECTION_NOTE_STYLE}>
              {rerunStoresHouseholds ? `${refusalNote} ${RUN_AGAIN_NOTE}` : refusalNote}
            </Text>
            {canRerun && (
              <Button
                type="button"
                size="sm"
                // A re-run that fails is reported above the report's results.
                onClick={() => void reportRerun.rerun({ force: false }).catch(() => undefined)}
              >
                Re-run the report
              </Button>
            )}
          </Stack>
        </SectionPanel>
      )}
      {error && !refusalNote && (
        <ErrorState title="Could not load the households" onRetry={() => refetch()} />
      )}
      {households && (
        <SectionPanel>
          <Stack style={{ gap: spacing.lg }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: `${spacing.sm} ${spacing.lg}` }}>
              <HouseholdChoice
                label="Position"
                value={position}
                options={HOUSEHOLD_POSITION_OPTIONS}
                onChange={setPosition}
              />
              <HouseholdChoice
                label="Size"
                value={size}
                options={HOUSEHOLD_SIZE_OPTIONS}
                onChange={setSize}
              />
              <HouseholdChoice
                label="Color"
                value={colour}
                options={HOUSEHOLD_COLOUR_OPTIONS}
                onChange={setColour}
              />
            </div>
            {/* As wide as the panel, whose own padding would leave a phone's chart too narrow. */}
            <div style={{ marginInline: `-${spacing.lg}` }}>
              <HouseholdIncomeChart
                // Another run's households start a new chart: none of its circles are the last one's.
                key={`${households.run_id}:${households.year}`}
                households={households}
                position={position}
                size={size}
                colour={colour}
              />
            </div>
          </Stack>
        </SectionPanel>
      )}
    </Stack>
  );
}
