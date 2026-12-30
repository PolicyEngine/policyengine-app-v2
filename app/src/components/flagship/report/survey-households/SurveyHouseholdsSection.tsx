import { useId, useState, type ReactNode } from 'react';
import type { V2EconomyReportItem } from '@/api/v2Reports';
import { isV2ApiError } from '@/api/v2UserClient';
import { InfoIconButton } from '@/components/flagship/InfoIconButton';
import OptionSelect, {
  OPTION_MENU_CLASS,
  OPTION_ROW_CLASS,
  type SelectOption,
} from '@/components/flagship/OptionSelect';
import { ReportSectionHeading } from '@/components/flagship/report/ReportTabs';
import { RunLoading } from '@/components/flagship/report/RunProgress';
import SectionPanel, { SECTION_NOTE_STYLE } from '@/components/flagship/report/SectionPanel';
import HouseholdChangeChart from '@/components/flagship/report/survey-households/HouseholdChangeChart';
import HouseholdDistrictChart from '@/components/flagship/report/survey-households/HouseholdDistrictChart';
import HouseholdIncomeChart from '@/components/flagship/report/survey-households/HouseholdIncomeChart';
import {
  HIGHLIGHTED_STATE_OPTIONS,
  HOUSEHOLD_POSITION_OPTIONS,
  HOUSEHOLD_SIZE_OPTIONS,
  householdColourOptions,
  type HouseholdColourChoice,
  type HouseholdPosition,
  type HouseholdSizeChoice,
} from '@/components/flagship/report/survey-households/householdValues';
import { ErrorState } from '@/components/flagship/states';
import { Button, SearchableSelect, Stack, Text, Title } from '@/components/ui';
import { useReportRerun } from '@/contexts/ReportRerunContext';
import {
  useV2BudgetWindowReportId,
  useV2BudgetWindowRunId,
} from '@/contexts/V2BudgetWindowContext';
import { useV2ShownReport } from '@/contexts/V2ShownReportContext';
import { colors, spacing, typography } from '@/designTokens';
import { useV2SurveyHouseholds, type SurveyHouseholdsRun } from '@/hooks/useV2SurveyHouseholds';
import { cn } from '@/lib/utils';
import { isRunOutOfDate } from '@/libs/flagship/reportRunVersions';

const CIRCLE_EXPLANATION = 'Each circle is one household in the survey.';

const DISTRICT_CHART_EXPLANATION =
  'These are the national survey’s households, about 130 in each district. The Districts tab uses a larger survey, so its figures differ.';

/** What API v2's refusals mean to a reader, by code. */
const REFUSAL_NOTES: Record<string, string> = {
  simulation_output_gone: 'This run’s households are no longer stored.',
  survey_households_not_available: 'This run’s version of the model didn’t store its households.',
};
/** Said beside the button that does it. */
const RUN_AGAIN_NOTE = 'Run the report again to see them.';

/** As wide as the panel, whose own padding would leave a phone's chart too narrow. */
const PANEL_WIDE_STYLE = { marginInline: `-${spacing.lg}` };

/** A heading with the icon that says more about what is under it. */
function ExplainedHeading({ children, explanation }: { children: ReactNode; explanation: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: spacing.xs }}>
      {children}
      <InfoIconButton explanation={explanation} />
    </div>
  );
}

/** The heading of a chart after the first. */
function ChartHeading({ title, explanation }: { title: string; explanation?: string }) {
  const heading = (
    <Title order={3} style={{ margin: 0, fontSize: typography.fontSize.lg }}>
      {title}
    </Title>
  );
  return explanation ? (
    <ExplainedHeading explanation={explanation}>{heading}</ExplainedHeading>
  ) : (
    heading
  );
}

/** One of the choices above the chart: its name, beside its menu. */
function LabelledChoice({
  label,
  menu,
}: {
  label: string;
  /** The menu, which the text with this ID names. */
  menu: (labelId: string) => ReactNode;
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
      {menu(labelId)}
    </div>
  );
}

const MENU_STYLE = { fontFamily: typography.fontFamily.primary };

/** A choice among a few options. */
function HouseholdChoice<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: readonly SelectOption<Value>[];
  onChange: (value: Value) => void;
}) {
  return (
    <LabelledChoice
      label={label}
      menu={(labelId) => (
        <OptionSelect
          labelledBy={labelId}
          value={value}
          options={options}
          onChange={onChange}
          size="sm"
          className="tw:bg-white tw:max-sm:flex-1"
          style={MENU_STYLE}
        />
      )}
    />
  );
}

/** The state whose households are coloured: a menu with a search, as there are 51. */
function HighlightedStateChoice({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <LabelledChoice
      label="State"
      menu={(labelId) => (
        <SearchableSelect
          aria-labelledby={labelId}
          value={value}
          options={HIGHLIGHTED_STATE_OPTIONS}
          onValueChange={onChange}
          searchPlaceholder="Search states"
          emptyMessage="No matching state"
          size="sm"
          // As wide as the longest name.
          className={cn(OPTION_MENU_CLASS, 'tw:w-[200px] tw:bg-white tw:max-sm:flex-1')}
          optionClassName={OPTION_ROW_CLASS}
          style={MENU_STYLE}
        />
      )}
    />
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
 * A US nationwide or state report's Breakdowns tab: every household of the
 * survey that the shown run calculated, drawn by net income, by congressional
 * district, and by change in each income decile, with one set of choices for
 * all three. The households load when the tab first opens, and stay for the
 * visit. On a state report every household is in that state: there is no
 * colour by state, and the chart by district draws the state alone, from the
 * same run as its Districts tab, so nothing beside its heading compares them.
 */
export default function SurveyHouseholdsSection({
  open,
  pending,
  state,
}: {
  /** Whether the tab is open now: its content stays drawn, hidden, once it has opened. */
  open: boolean;
  /** Shown until the report's results are in; nothing once they are. */
  pending?: ReactNode;
  /** A state report's state, by its two-letter code in capitals; none on a nationwide report. */
  state?: string;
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
  const [highlightedState, setHighlightedState] = useState(HIGHLIGHTED_STATE_OPTIONS[0].value);

  const refusalNote = isV2ApiError(error) ? REFUSAL_NOTES[error.code ?? ''] : undefined;
  // On the current version a re-run answers the run there is, with nothing more stored.
  const canRerun =
    !!report &&
    isRunOutOfDate(report.run, report.current_versions) &&
    reportRerun?.canRerun &&
    reportRerun.state.status === 'idle';

  return (
    <Stack style={{ gap: spacing.md }}>
      <ExplainedHeading explanation={CIRCLE_EXPLANATION}>
        <ReportSectionHeading id="breakdowns" title="Households" />
      </ExplainedHeading>
      {pending}
      {!pending && run && isPending && <RunLoading label="Loading households" />}
      {refusalNote && (
        <SectionPanel>
          <Stack style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
            <Text style={SECTION_NOTE_STYLE}>
              {canRerun ? `${refusalNote} ${RUN_AGAIN_NOTE}` : refusalNote}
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
                options={householdColourOptions(state)}
                onChange={setColour}
              />
              {colour === 'state' && (
                <HighlightedStateChoice value={highlightedState} onChange={setHighlightedState} />
              )}
            </div>
            <div style={PANEL_WIDE_STYLE}>
              <HouseholdIncomeChart
                // Another run's households start a new chart: none of its circles are the last one's.
                key={`${households.run_id}:${households.year}`}
                households={households}
                position={position}
                size={size}
                colour={colour}
                highlightedState={highlightedState}
              />
            </div>
            <ChartHeading
              title="By congressional district"
              explanation={state ? undefined : DISTRICT_CHART_EXPLANATION}
            />
            <div style={PANEL_WIDE_STYLE}>
              <HouseholdDistrictChart
                key={`${households.run_id}:${households.year}`}
                households={households}
                size={size}
                colour={colour}
                highlightedState={highlightedState}
                state={state}
              />
            </div>
            <ChartHeading title="By income decile" />
            <div style={PANEL_WIDE_STYLE}>
              <HouseholdChangeChart
                key={`${households.run_id}:${households.year}`}
                households={households}
                size={size}
                colour={colour}
                highlightedState={highlightedState}
              />
            </div>
          </Stack>
        </SectionPanel>
      )}
    </Stack>
  );
}
