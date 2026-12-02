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
  /** The report's name: API v2's label, and the app's title on API v1. */
  title: string;
  /** The rate the reform changes. */
  parameterPath: string;
  /**
   * Whether the report page also starts a local-area breakdown, as it does
   * for a UK-wide report (`UKLocalAreaAutoStart`).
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
 * How much a run that is not a scheduled run's first attempt adds per step
 * of its seed (unscheduledRunSeed), on top of its week's value: a
 * hundredth of a week's step, so 1 to 99 of these never add up to a week's
 * step. Such a run then never takes a week's scheduled value, whose stored
 * result would leave that week's scheduled run with no new run, and never
 * repeats the attempt before it, whose stored failure it would answer.
 */
export const UNSCHEDULED_RUN_STEP = 0.000001;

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
 * otherwise a number that differs between runs and between attempts of a
 * run (a run started by hand, or any re-run), from which the run's reform
 * gets its own small extra steps.
 */
export function unscheduledRunSeed(run: WorkflowRun): number | null {
  if (run.eventName === 'schedule' && run.runAttempt === 1) {
    return null;
  }
  return run.runNumber * 100 + run.runAttempt;
}

/** A value rounded to the millionth, so equal steps give equal values. */
function roundToMillionths(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/**
 * The reform's value for a run: current law plus one step for each report
 * week, and, for a run with an unscheduled-run seed, 1 to 99 smaller steps
 * from that seed.
 */
export function weeklyReformValue(
  baselineValue: number,
  date: Date,
  unscheduledSeed: number | null
): number {
  const weeklySteps = reportWeekNumber(date) * WEEKLY_REFORM_STEP;
  const extraSteps =
    unscheduledSeed === null ? 0 : ((unscheduledSeed % 99) + 1) * UNSCHEDULED_RUN_STEP;
  return roundToMillionths(baselineValue + weeklySteps + extraSteps);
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

/** Placeholder until each run gets its own extra steps. */
export const unscheduledRunSteps = unscheduledRunSeed;
