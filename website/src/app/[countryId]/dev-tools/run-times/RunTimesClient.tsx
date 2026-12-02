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
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Spinner,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui";
import { colors, spacing, typography } from "@/designTokens";
import {
  isRecord,
  seriesForView,
  type RunTimeCountry,
  type RunTimePeriod,
  type RunTimeRowSeries,
  type RunTimesSummary,
  type RunTimeView,
} from "@/lib/runTimes";

const COUNTRY_SECTIONS: { country: RunTimeCountry; label: string }[] = [
  { country: "uk", label: "United Kingdom" },
  { country: "us", label: "United States" },
];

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

// What a row says when a view has no period for it: weeks and months
// appear once complete, and .py versions once a counted run recorded one.
const NO_PERIODS_TEXT: Record<RunTimeView, string> = {
  week: "No complete week yet.",
  month: "No complete month yet.",
  py_version: "No .py version recorded yet.",
};

const BLANK = "—";

const CHART_HEIGHT = 220;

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

const longMonth = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const shortMonth = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const dayAndMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function utcDate(isoDate: string): Date {
  return new Date(`${isoDate}T00:00:00Z`);
}

// Whole seconds, with thousands separated: 1850.2 -> "1,850".
function formatSeconds(value: number | null): string {
  return value === null ? BLANK : Math.round(value).toLocaleString("en-US");
}

// "2026-11-30 05:00 UTC".
function formatUtcTime(value: string): string {
  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return value;
  const iso = time.toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

// A period's name in the table: the week's Monday, the month, or the .py
// version.
function periodName(runTimePeriod: RunTimePeriod, view: RunTimeView): string {
  if (view === "month")
    return longMonth.format(utcDate(runTimePeriod.period_start));
  if (view === "py_version") return runTimePeriod.py_version ?? BLANK;
  return runTimePeriod.period_start;
}

// A period's shorter name on the chart's axis.
function periodTick(runTimePeriod: RunTimePeriod, view: RunTimeView): string {
  if (view === "month")
    return shortMonth.format(utcDate(runTimePeriod.period_start));
  if (view === "py_version") return runTimePeriod.py_version ?? BLANK;
  return dayAndMonth.format(utcDate(runTimePeriod.period_start));
}

function partialNote(runTimePeriod: RunTimePeriod): string | null {
  if (!runTimePeriod.partial) return null;
  return runTimePeriod.covered_from
    ? `Partial: from ${formatUtcTime(runTimePeriod.covered_from)}`
    : "Partial";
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
  return (
    <figure
      aria-label={`${series.row.label}: p50 and p95 seconds by ${VIEW_NAMES[view]}`}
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
            tickFormatter={(seconds: number) => formatSeconds(seconds)}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip
            {...TOOLTIP_STYLE}
            formatter={(seconds) =>
              typeof seconds === "number"
                ? `${formatSeconds(seconds)} s`
                : BLANK
            }
          />
          <Legend {...LEGEND_STYLE} />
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
          {periods.map((runTimePeriod) => {
            const note = partialNote(runTimePeriod);
            return (
              <tr
                key={`${runTimePeriod.period_start}|${runTimePeriod.py_version ?? ""}`}
                style={{ borderBottom: `1px solid ${colors.border.light}` }}
              >
                <th
                  scope="row"
                  className="tw:px-3 tw:py-2 tw:text-left tw:align-top tw:font-normal"
                >
                  <div style={{ fontFamily: typography.fontFamily.mono }}>
                    {periodName(runTimePeriod, view)}
                  </div>
                  {view === "py_version" && (
                    <div style={mutedText}>
                      {`${runTimePeriod.period_start} to ${runTimePeriod.period_end}`}
                    </div>
                  )}
                  {note && <div style={mutedText}>{note}</div>}
                </th>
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
            );
          })}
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
          <p style={mutedText}>
            Times are worker run times, in seconds. They change with the mix of
            reports and with Modal&apos;s container choices as well as with
            code. p95 is blank below 20 successful runs.
          </p>
          <p
            style={{
              ...mutedText,
              color: colors.text.primary,
              marginTop: spacing.sm,
              marginBottom: spacing.md,
            }}
          >
            {summary.data_through
              ? `Data through ${formatUtcTime(summary.data_through)}`
              : "No data yet"}
          </p>
          <TabsList aria-label="View">
            {VIEW_OPTIONS.map((option) => (
              <TabsTrigger key={option.value} value={option.value}>
                {option.label}
              </TabsTrigger>
            ))}
          </TabsList>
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
