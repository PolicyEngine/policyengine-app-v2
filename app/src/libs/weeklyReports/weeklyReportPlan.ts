import type { ValuesList } from '@/types/subIngredients/valueInterval';

/**
 * The reports the weekly scheduled job submits
 * (`.github/workflows/weekly-scheduled-reports.yml`), so the developer
 * tools' Run times page has at least one new run for each of its rows every
 * week, even when no one submits that kind of report.
 *
 * Each week's reform changes one income tax rate a little more than the
 * week before: API v1 reuses a policy with the same values and answers
 * stored results for the same reform, baseline, region, year and versions,
 * so an unchanged reform would start no run.
 */
export interface WeeklyReportDefinition {
  /** The name the workflow's matrix gives the job (`WEEKLY_REPORT_ID`). */
  id: string;
  countryId: 'uk' | 'us';
  /** The population as both APIs name it; null for the whole country. */
  region: string | null;
  /**
   * The report's name, as the Run button's title: the browser record of a
   * report keeps it, and no request sends it (API v2 stores no report
   * name without a user).
   */
  title: string;
  /** The rate the reform changes. */
  parameterPath: string;
  /**
   * Whether the report also gets its local-area run, as a UK-wide report
   * does in the app: on API v1 the report page starts its local-area
   * breakdown at once (`UKLocalAreaAutoStart`); on API v2 the job submits
   * its local-area report (`data_source: local_area_dataset`), which app v3
   * submits when the report's Local areas tab opens.
   */
  withLocalAreas: boolean;
}

const UK_BASIC_RATE = 'gov.hmrc.income_tax.rates.uk[0].rate';
const US_TOP_RATE = 'gov.irs.income.bracket.rates.7';

export const WEEKLY_REPORTS: readonly WeeklyReportDefinition[] = [
  {
    id: 'uk',
    countryId: 'uk',
    region: null,
    title: 'Weekly scheduled report: UK',
    parameterPath: UK_BASIC_RATE,
    withLocalAreas: true,
  },
  {
    id: 'us',
    countryId: 'us',
    region: null,
    title: 'Weekly scheduled report: US',
    parameterPath: US_TOP_RATE,
    withLocalAreas: false,
  },
  {
    id: 'california',
    countryId: 'us',
    region: 'state/ca',
    title: 'Weekly scheduled report: California',
    parameterPath: US_TOP_RATE,
    withLocalAreas: false,
  },
  {
    id: 'utah',
    countryId: 'us',
    region: 'state/ut',
    title: 'Weekly scheduled report: Utah',
    parameterPath: US_TOP_RATE,
    withLocalAreas: false,
  },
  {
    id: 'rhode-island',
    countryId: 'us',
    region: 'state/ri',
    title: 'Weekly scheduled report: Rhode Island',
    parameterPath: US_TOP_RATE,
    withLocalAreas: false,
  },
];

/** The weekly report with this name; an unknown name throws, naming the known ones. */
export function findWeeklyReport(reportName: string): WeeklyReportDefinition {
  const definition = WEEKLY_REPORTS.find((candidate) => candidate.id === reportName);
  if (!definition) {
    const knownNames = WEEKLY_REPORTS.map((candidate) => candidate.id).join(', ');
    throw new Error(`Unknown weekly report "${reportName}". Known reports: ${knownNames}.`);
  }
  return definition;
}

/**
 * The Wednesday (UTC) the first report week starts: week 1. Report weeks
 * run from Wednesday to Tuesday, so the Sunday run sits in the middle of
 * its week, and a start GitHub delays, or a run on the Monday after,
 * keeps that Sunday's week.
 */
export const FIRST_REPORT_WEEK_START = '2026-12-02';

/** How much each week's reform adds to the rate: 0.01 percentage points. */
export const WEEKLY_REFORM_STEP = 0.0001;

/**
 * The extra step every run adds on top of its week's value: a
 * hundred-millionth. A scheduled run's first attempt takes one
 * (SCHEDULED_RUN_EXTRA_STEPS); any other run takes 2 to 9,990
 * (unscheduledRunSteps), always less than a week's step. So no run takes
 * another's value, whose stored result would leave it with no new run.
 */
export const EXTRA_STEP = 0.00000001;

/**
 * The extra steps of a scheduled run's first attempt. With none, some weeks
 * would reach round rates people also run (week 50 gives a UK basic rate of
 * 0.205 and a US top rate of 0.375), and API v1 would answer their stored
 * result.
 */
export const SCHEDULED_RUN_EXTRA_STEPS = 1;

/** Attempts of one run that get extra steps of their own; later ones share the ninth's. */
const ATTEMPTS_WITH_OWN_STEPS = 9;

/** Runs in a row whose extra steps differ; runs this many apart share them. */
const RUNS_WITH_OWN_STEPS = 999;

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

/** The report week a date falls in: 1 from Wednesday 2 December 2026 (UTC), 2 the week after. */
export function reportWeekNumber(date: Date): number {
  const firstWeekStart = Date.parse(`${FIRST_REPORT_WEEK_START}T00:00:00Z`);
  if (date.getTime() < firstWeekStart) {
    throw new Error(`The weekly reports start in the week of ${FIRST_REPORT_WEEK_START}`);
  }
  return Math.floor((date.getTime() - firstWeekStart) / WEEK_MS) + 1;
}

/** A workflow run as GitHub Actions names it (GITHUB_EVENT_NAME, _RUN_NUMBER, _RUN_ATTEMPT). */
export interface WorkflowRun {
  eventName: string;
  runNumber: number;
  runAttempt: number;
}

/**
 * Null for a scheduled run's first attempt, which takes its week's value;
 * otherwise the extra steps of a run started by hand or of a re-run: ten
 * for each run number and one for each attempt, so runs fewer than 999
 * apart, and each of a run's first nine attempts, get values of their own.
 * Such a run then never answers with the stored result or failure of
 * another run or attempt.
 */
export function unscheduledRunSteps(run: WorkflowRun): number | null {
  if (run.eventName === 'schedule' && run.runAttempt === 1) {
    return null;
  }
  const attempt = Math.min(Math.max(run.runAttempt, 1), ATTEMPTS_WITH_OWN_STEPS);
  return (run.runNumber % RUNS_WITH_OWN_STEPS) * 10 + attempt + 1;
}

/** A value rounded to the hundred-millionth, so equal steps give equal values. */
function roundToHundredMillionths(value: number): number {
  return Math.round(value * 100_000_000) / 100_000_000;
}

/**
 * The reform's value for a run: current law plus one step for each report
 * week, plus its extra steps: those of a run other than a scheduled run's
 * first attempt (unscheduledRunSteps), or, given null, a scheduled run's.
 */
export function weeklyReformValue(
  baselineValue: number,
  date: Date,
  extraSteps: number | null
): number {
  const weeklyChange = reportWeekNumber(date) * WEEKLY_REFORM_STEP;
  const extraChange = (extraSteps ?? SCHEDULED_RUN_EXTRA_STEPS) * EXTRA_STEP;
  return roundToHundredMillionths(baselineValue + weeklyChange + extraChange);
}

/** The number in force on an ISO date: the latest dated value starting on or before it. */
export function valueInForceOn(values: ValuesList, date: string): number {
  const startDates = Object.keys(values)
    .filter((startDate) => startDate <= date)
    .sort();
  const value = startDates.length > 0 ? values[startDates[startDates.length - 1]] : undefined;
  if (typeof value !== 'number') {
    throw new Error(`No numeric value is in force on ${date}`);
  }
  return value;
}
