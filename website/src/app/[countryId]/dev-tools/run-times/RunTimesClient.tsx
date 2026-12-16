"use client";

import {
  AXIS_STYLE,
  GRID_STYLE,
  LEGEND_STYLE,
  TOOLTIP_STYLE,
} from "@policyengine/ui-kit/charts";
import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  SegmentedControlList,
  SegmentedControlTrigger,
  Spinner,
  Tabs,
  TabsContent,
} from "@/components/ui";
import { colors, spacing, typography } from "@/designTokens";
import {
  apiV2SwitchPeriodIndex,
  isRecord,
  seriesForView,
  type RunTimeCountry,
  type RunTimePeriod,
  type RunTimePeriodApi,
  type RunTimeRowSeries,
  type RunTimesSummary,
  type RunTimeView,
} from "@/lib/runTimes";

const COUNTRY_SECTIONS: { country: RunTimeCountry; label: string }[] = [
  { country: "uk", label: "United Kingdom" },
  { country: "us", label: "United States" },
];

// What a table's API column says for each period.
const PERIOD_API_NAMES: Record<RunTimePeriodApi, string> = {
  v1: "API v1",
  v2: "API v2",
  both: "Both",
};

const VIEW_OPTIONS: { value: RunTimeView; label: string }[] = [
  { value: "week", label: "Weekly" },
  { value: "month", label: "Monthly" },
  { value: "py_version", label: "By .py version" },
];

// "UK-wide run times by week".
const VIEW_NAMES: Record<RunTimeView, string> = {
  week: "week",
  month: "month",
  py_version: ".py version",
};

const PERIOD_HEADINGS: Record<RunTimeView, string> = {
  week: "Week starting",
  month: "Month",
  py_version: ".py version",
};

// What the text under a chart says its switch line marks.
const SWITCH_CAPTIONS: Record<RunTimeView, string> = {
  week: "The gray vertical line marks the week API v2 took over production reports from API v1.",
  month:
    "The gray vertical line marks the month API v2 took over production reports from API v1.",
  py_version:
    "The gray vertical line marks the first .py version that served production reports on API v2.",
};

// The API column heading's hover text. A period's API describes the whole
// period, not one report's runs in it.
const PERIOD_API_TITLES: Record<RunTimeView, string> = {
  week: "Which API served production reports that week: Both when API v2 took over during it",
  month:
    "Which API served production reports that month: Both when API v2 took over during it",
  py_version:
    "Which API served production reports while this .py version was in use: Both when API v2 took over during that time",
};

// What a row says when a view has no period for it: weeks and months
// appear once complete, and .py versions once a counted run recorded one.
const NO_PERIODS_TEXT: Record<RunTimeView, string> = {
  week: "No complete week yet.",
  month: "No complete month yet.",
  py_version: "No .py version recorded yet.",
};

const BLANK = "—";

const CHART_HEIGHT = 220;

// The vertical line at the week or month in which API v2 took over
// production reports, or at the first .py version that served production
// reports on API v2: gray, and partly see-through so the lines behind it show.
const SWITCH_LINE_STYLE = {
  stroke: colors.gray[500],
  strokeOpacity: 0.3,
  strokeWidth: 4,
};

// The vertical axis's tick steps in seconds, each a whole number of minutes.
const TIME_AXIS_STEPS = [60, 120, 180, 240, 300, 600, 900, 1200, 1800, 3600];
const TIME_AXIS_MAX_STEPS = 5;

const cardStyle = {
  backgroundColor: colors.white,
  border: `1px solid ${colors.border.light}`,
  borderRadius: spacing.radius.container,
};

const sectionStyle = {
  flex: 1,
  backgroundColor: colors.background.tertiary,
  paddingTop: spacing["4xl"],
  paddingBottom: spacing["4xl"],
  paddingLeft: "6.125%",
  paddingRight: "6.125%",
};

const mutedText = {
  fontSize: typography.fontSize.sm,
  color: colors.text.secondary,
  lineHeight: typography.lineHeight.relaxed,
};

// Dates read month first: "November 2026", "Nov 2026", "Nov 2" and
// "Nov 2, 2026".
const longMonth = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortMonth = new Intl.DateTimeFormat("en-US", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const monthAndDay = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const monthDayAndYear = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function utcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

// Whole seconds, with thousands separated: 1850.2 -> "1,850".
function formatSeconds(value: number | null): string {
  return value === null ? BLANK : Math.round(value).toLocaleString("en-US");
}

// A tick of the vertical axis, which falls on a whole minute: 600 -> "10".
function formatMinutes(seconds: number): string {
  return (seconds / 60).toLocaleString("en-US");
}

// Minutes and whole seconds: 454.3 -> "7m 34s", 44.6 -> "0m 45s".
function formatMinutesAndSeconds(seconds: number): string {
  const wholeSeconds = Math.round(seconds);
  return `${Math.floor(wholeSeconds / 60)}m ${wholeSeconds % 60}s`;
}

// "Nov 30, 2026, 05:00 UTC".
function formatUtcTime(value: string): string {
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return value;
  return `${monthDayAndYear.format(time)}, ${time.toISOString().slice(11, 16)} UTC`;
}

// "Nov 2 to Nov 12, 2026", "Dec 28, 2026 to Jan 4, 2027" across a year, or
// "Nov 2, 2026" for one day.
function formatDateRange(startDate: string, endDate: string): string {
  const start = utcDate(startDate);
  const end = utcDate(endDate);
  if (startDate === endDate) return monthDayAndYear.format(start);
  const startText =
    start.getUTCFullYear() === end.getUTCFullYear()
      ? monthAndDay.format(start)
      : monthDayAndYear.format(start);
  return `${startText} to ${monthDayAndYear.format(end)}`;
}

// A period's name in the table and the chart's tooltip: the week's Monday
// with its year, the month, or the .py version.
function periodName(runTimePeriod: RunTimePeriod, view: RunTimeView): string {
  if (view === "month")
    return longMonth.format(utcDate(runTimePeriod.period_start));
  if (view === "py_version") return runTimePeriod.py_version ?? BLANK;
  return monthDayAndYear.format(utcDate(runTimePeriod.period_start));
}

// A period's shorter name on the chart's axis.
function periodTick(runTimePeriod: RunTimePeriod, view: RunTimeView): string {
  if (view === "month")
    return shortMonth.format(utcDate(runTimePeriod.period_start));
  if (view === "py_version") return runTimePeriod.py_version ?? BLANK;
  return monthAndDay.format(utcDate(runTimePeriod.period_start));
}

// Ticks in seconds from 0, at the smallest step that reaches the largest time
// in at most five steps: 521 s gives 0, 120, ..., 600 (0 to 10 minutes). Past
// the last listed step, the step is a whole number of hours.
function timeAxisTicks(largestSeconds: number): number[] {
  const hour = 3600;
  const step =
    TIME_AXIS_STEPS.find(
      (candidateStep) => largestSeconds <= candidateStep * TIME_AXIS_MAX_STEPS,
    ) ?? hour * Math.ceil(largestSeconds / (hour * TIME_AXIS_MAX_STEPS));
  const stepCount = Math.max(1, Math.ceil(largestSeconds / step));
  return Array.from({ length: stepCount + 1 }, (_, index) => index * step);
}

function useRunTimes() {
  const [summary, setSummary] = useState<RunTimesSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const response = await fetch("/api/run-times");
        const body: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(
            isRecord(body) && typeof body.error === "string"
              ? body.error
              : `Failed to read run times (${response.status})`,
          );
        }
        if (!cancelled) setSummary(body as RunTimesSummary);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Failed to read run times",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return { summary, error, loading };
}

function RunTimesChart({
  series,
  view,
}: {
  series: RunTimeRowSeries;
  view: RunTimeView;
}) {
  // Oldest first; a period with no time leaves a gap in its line.
  const chartData = series.periods.map((runTimePeriod) => ({
    name: periodName(runTimePeriod, view),
    tick: periodTick(runTimePeriod, view),
    p50: runTimePeriod.p50_seconds,
    p95: runTimePeriod.p95_seconds,
  }));
  const tickByName = new Map(
    chartData.map((point) => [point.name, point.tick]),
  );
  const switchIndex = apiV2SwitchPeriodIndex(series.periods);
  const timeTicks = timeAxisTicks(
    Math.max(
      0,
      ...chartData.flatMap((point) =>
        [point.p50, point.p95].filter((seconds) => seconds !== null),
      ),
    ),
  );
  // Room for the longest tick label, about 7 px a character at the axis's
  // 12 px text, plus 28 px for the rotated axis title, as the blog's line
  // charts estimate it.
  const timeAxisWidth =
    Math.max(...timeTicks.map((seconds) => formatMinutes(seconds).length)) * 7 +
    28;
  return (
    <figure
      aria-label={`${series.row.label}: p50 and p95 run times by ${VIEW_NAMES[view]}`}
      style={{ margin: 0, marginBottom: spacing.md }}
    >
      <ResponsiveContainer width="100%" height={CHART_HEIGHT}>
        <LineChart
          data={chartData}
          margin={{ top: 8, right: 16, bottom: 0, left: 0 }}
        >
          <CartesianGrid {...GRID_STYLE} vertical={false} />
          <XAxis
            dataKey="name"
            tick={AXIS_STYLE}
            tickFormatter={(name: string) => tickByName.get(name) ?? name}
            axisLine={false}
            tickLine={false}
            tickMargin={8}
          />
          <YAxis
            tick={AXIS_STYLE}
            tickFormatter={(seconds: number) => formatMinutes(seconds)}
            axisLine={false}
            tickLine={false}
            width={timeAxisWidth}
            domain={[0, timeTicks[timeTicks.length - 1]]}
            ticks={timeTicks}
            interval={0}
            label={{
              value: "Minutes",
              angle: -90,
              position: "insideLeft",
              style: { ...AXIS_STYLE, textAnchor: "middle" },
            }}
          />
          <Tooltip
            {...TOOLTIP_STYLE}
            formatter={(seconds) =>
              typeof seconds === "number"
                ? formatMinutesAndSeconds(seconds)
                : BLANK
            }
            // p95 above p50.
            itemSorter={(tooltipItem) =>
              tooltipItem.dataKey === "p95" ? 0 : 1
            }
          />
          <Legend {...LEGEND_STYLE} />
          {switchIndex !== null && (
            <ReferenceLine
              x={chartData[switchIndex].name}
              {...SWITCH_LINE_STYLE}
            />
          )}
          <Line
            dataKey="p50"
            name="p50"
            stroke={colors.primary[500]}
            strokeWidth={2}
            dot={{ r: 3 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="p95"
            name="p95"
            stroke={colors.gray[500]}
            strokeWidth={2}
            strokeDasharray="4 4"
            // Solid markers: the line's dashes would break their outlines.
            dot={{ r: 3, strokeDasharray: "0" }}
            activeDot={{ r: 4, strokeDasharray: "0" }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
      {switchIndex !== null && (
        <figcaption
          style={{
            color: colors.text.secondary,
            fontSize: typography.fontSize.xs,
            marginTop: spacing.xs,
          }}
        >
          {SWITCH_CAPTIONS[view]}
        </figcaption>
      )}
    </figure>
  );
}

function RunTimesTable({
  series,
  view,
}: {
  series: RunTimeRowSeries;
  view: RunTimeView;
}) {
  const head = "tw:px-3 tw:py-2 tw:text-left tw:font-medium";
  const cell = "tw:px-3 tw:py-2 tw:align-top tw:text-right";
  const measureHeadings = [
    { label: "Runs" },
    {
      label: "Failed",
      title: "Ended in an error, was interrupted or has no recorded outcome",
    },
    { label: "Min (s)" },
    { label: "p50 (s)" },
    { label: "p95 (s)", title: "Blank below 20 successful runs" },
    { label: "Max (s)" },
  ];
  // Newest first.
  const periods = [...series.periods].reverse();
  return (
    <div className="tw:overflow-x-auto">
      <table
        aria-label={`${series.row.label} run times by ${VIEW_NAMES[view]}`}
        className="tw:w-full tw:min-w-[520px]"
        style={{ fontSize: typography.fontSize.sm }}
      >
        <thead>
          <tr
            style={{
              color: colors.text.secondary,
              fontSize: typography.fontSize.xs,
              borderBottom: `1px solid ${colors.border.light}`,
            }}
          >
            <th scope="col" className={head}>
              {PERIOD_HEADINGS[view]}
            </th>
            <th scope="col" title={PERIOD_API_TITLES[view]} className={head}>
              API
            </th>
            {measureHeadings.map((heading) => (
              <th
                key={heading.label}
                scope="col"
                title={heading.title}
                className={`${head} tw:text-right`}
              >
                {heading.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {periods.map((runTimePeriod) => (
            <tr
              key={`${runTimePeriod.period_start}|${runTimePeriod.py_version ?? ""}`}
              style={{ borderBottom: `1px solid ${colors.border.light}` }}
            >
              <th
                scope="row"
                className="tw:px-3 tw:py-2 tw:text-left tw:align-top tw:font-normal"
              >
                {/* Kept on one line, so the API column doesn't make a week's
                    or month's row twice as tall at narrow widths; the table
                    scrolls sideways instead. */}
                <div
                  className="tw:whitespace-nowrap"
                  style={{ fontFamily: typography.fontFamily.mono }}
                >
                  {periodName(runTimePeriod, view)}
                </div>
                {view === "py_version" && (
                  <div style={mutedText}>
                    {formatDateRange(
                      runTimePeriod.period_start,
                      runTimePeriod.period_end,
                    )}
                  </div>
                )}
              </th>
              <td className="tw:px-3 tw:py-2 tw:align-top tw:text-left tw:whitespace-nowrap">
                {PERIOD_API_NAMES[runTimePeriod.api]}
              </td>
              <td className={cell}>{runTimePeriod.runs}</td>
              <td className={cell}>{runTimePeriod.failed_runs}</td>
              <td className={cell}>
                {formatSeconds(runTimePeriod.min_seconds)}
              </td>
              <td className={cell}>
                {formatSeconds(runTimePeriod.p50_seconds)}
              </td>
              <td className={cell}>
                {formatSeconds(runTimePeriod.p95_seconds)}
              </td>
              <td className={cell}>
                {formatSeconds(runTimePeriod.max_seconds)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RunTimesRowCard({
  series,
  view,
}: {
  series: RunTimeRowSeries;
  view: RunTimeView;
}) {
  return (
    <div style={{ ...cardStyle, padding: spacing.xl }}>
      <h3
        style={{
          fontSize: typography.fontSize.lg,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text.primary,
          marginBottom: spacing.md,
        }}
      >
        {series.row.label}
      </h3>
      {series.periods.length === 0 ? (
        <p style={mutedText}>{NO_PERIODS_TEXT[view]}</p>
      ) : (
        <>
          <RunTimesChart series={series} view={view} />
          <RunTimesTable series={series} view={view} />
        </>
      )}
    </div>
  );
}

function CountrySections({
  summary,
  view,
}: {
  summary: RunTimesSummary;
  view: RunTimeView;
}) {
  const series = seriesForView(summary, view);
  return COUNTRY_SECTIONS.map((section) => (
    <section
      key={section.country}
      aria-labelledby={`run-times-${section.country}`}
      style={{ marginBottom: spacing["2xl"] }}
    >
      <h2
        id={`run-times-${section.country}`}
        style={{
          fontSize: typography.fontSize.xl,
          fontWeight: typography.fontWeight.semibold,
          color: colors.text.primary,
          marginBottom: spacing.md,
        }}
      >
        {section.label}
      </h2>
      <div className="tw:grid tw:grid-cols-1 tw:xl:grid-cols-2 tw:gap-xl">
        {series
          .filter((rowSeries) => rowSeries.row.country === section.country)
          .map((rowSeries) => (
            <RunTimesRowCard
              key={rowSeries.row.id}
              series={rowSeries}
              view={view}
            />
          ))}
      </div>
    </section>
  ));
}

export default function RunTimesClient() {
  const { summary, error, loading } = useRunTimes();

  if (loading) {
    return (
      <div
        className="tw:flex tw:items-center tw:justify-center"
        style={{ ...sectionStyle, minHeight: "320px" }}
      >
        <Spinner size="lg" />
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div style={sectionStyle}>
        <Alert variant="destructive">
          <AlertTitle>Unable to read run times</AlertTitle>
          <AlertDescription>{error ?? "No data returned"}</AlertDescription>
        </Alert>
      </div>
    );
  }

  // Each view is a tab panel holding the six report rows; only the chosen
  // one is rendered.
  return (
    <div style={sectionStyle}>
      <Tabs defaultValue="week" className="tw:gap-0">
        <div
          style={{
            ...cardStyle,
            padding: spacing.xl,
            marginBottom: spacing["2xl"],
          }}
        >
          <p
            style={{
              ...mutedText,
              color: colors.text.primary,
              marginBottom: spacing.sm,
            }}
          >
            {summary.data_through
              ? `Data through ${formatUtcTime(summary.data_through)}`
              : "No data yet"}
          </p>
          {/* Placed as app v3's report charts place their switches. */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: spacing.sm }}>
            <SegmentedControlList aria-label="View" size="xs">
              {VIEW_OPTIONS.map((option) => (
                <SegmentedControlTrigger
                  key={option.value}
                  value={option.value}
                  size="xs"
                >
                  {option.label}
                </SegmentedControlTrigger>
              ))}
            </SegmentedControlList>
          </div>
        </div>
        {VIEW_OPTIONS.map((option) => (
          <TabsContent
            key={option.value}
            value={option.value}
            // The panel takes keyboard focus; show where it is.
            className="tw:rounded-md tw:focus-visible:ring-[3px] tw:focus-visible:ring-ring/50"
          >
            <CountrySections summary={summary} view={option.value} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
