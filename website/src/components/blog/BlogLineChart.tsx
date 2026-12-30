"use client";

/**
 * Line body for ```chart blocks of type "line".
 *
 * Draws one or more series against a numeric x axis, such as a tax schedule
 * by income. Both axes round out to nice ticks; the y axis includes zero
 * unless "yIncludesZero" is false, and the x axis spans the data only. A series with "step": true holds each value
 * until the next point, for rates that jump at thresholds. Optional markers
 * draw dashed vertical lines at named x values, labelled horizontally in a
 * strip above the plot, one row per marker, so labels cross neither the
 * data nor each other.
 *
 * Spec:
 * {
 *   "type": "line",
 *   "title": "...", "subtitle": "...",
 *   "xKey": "income",
 *   "xLabel": "Total income",
 *   "series": [
 *     { "key": "baseline", "name": "Without the reform", "color": "quinary" },
 *     { "key": "reform", "name": "With the reform", "color": "primary", "step": false }
 *   ],
 *   "data": [{ "income": 12000, "baseline": 0, "reform": 0 }, ...],
 *   "markers": [{ "x": 12570, "label": "Personal Allowance" }],
 *   "yLabel": "...",
 *   "format": { "prefix": "£", "decimals": 0, "separator": true },
 *   "xFormat": { "prefix": "£", "decimals": 0, "separator": true },
 *   "source": "..."
 * }
 *
 * Data rows must be sorted by x, and every row needs a number for every
 * series, or the spec is rejected.
 *
 * "views" replaces "data" and "markers" to show one of several datasets at a
 * time, such as household types, with a labelled control above the chart:
 *   "select": { "label": "Household", "default": "lone" },
 *   "views": [{ "key": "lone", "name": "Lone parent", "data": [...], "markers": [...] }, ...]
 * Every view draws the same series; the y axis fits the view shown. A view's
 * optional "note" explains it in a box below the chart, under the view's name:
 *   { "key": "lone", "name": "Lone parent", "data": [...], "note": "..." }
 *
 * "measures" adds a switch between units for the same series, such as pounds
 * and a share of income, each with its own axis label and format:
 *   "measureSelect": { "label": "Show change as", "default": "pct" },
 *   "measures": [{ "key": "pct", "name": "% of net income", "yLabel": "...", "format": {...} }, ...]
 * Each row then holds a value for every series and measure, under
 * "<series key>_<measure key>" in place of "<series key>". A measure's
 * optional "note" joins the view's note while both show, such as to say which
 * unit the view's note uses.
 */

import { useState } from "react";

import {
  AXIS_STYLE,
  GRID_STYLE,
  LEGEND_STYLE,
  TOOLTIP_STYLE,
} from "@policyengine/ui-kit/charts";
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
  type BlogChartFormat,
  type BlogChartRow,
  type ChartColorName,
  chartColor,
  formatChartValue,
  isFiniteNumber,
  isRecord,
  niceTicks,
  validFormat,
} from "./blogChartUtils";
import { BlogOptionControl } from "./BlogOptionControl";

export interface BlogLineSeries {
  key: string;
  name: string;
  color?: ChartColorName;
  step?: boolean;
}

export interface BlogLineMarker {
  x: number;
  label: string;
}

/** One dataset of a line chart with a menu. */
export interface BlogLineView {
  key: string;
  name: string;
  data: BlogChartRow[];
  markers?: BlogLineMarker[];
  /** Shown in a box below the chart while the view is. */
  note?: string;
}

/** One unit of a line chart with a switch between units. */
export interface BlogLineMeasure {
  key: string;
  name: string;
  yLabel?: string;
  format?: BlogChartFormat;
  /** Added to the view's note while the measure shows. */
  note?: string;
}

export interface BlogLineSpec {
  type: "line";
  title?: string;
  subtitle?: string;
  xKey: string;
  xLabel?: string;
  series: BlogLineSeries[];
  /** Absent when "views" carries the data. */
  data?: BlogChartRow[];
  markers?: BlogLineMarker[];
  views?: BlogLineView[];
  select?: { label: string; default?: string };
  measures?: BlogLineMeasure[];
  measureSelect?: { label: string; default?: string };
  yLabel?: string;
  /** False fits the y axis to the data, for levels far from zero. */
  yIncludesZero?: boolean;
  format?: BlogChartFormat;
  xFormat?: BlogChartFormat;
  source?: string;
  height?: number;
}

function validLineData(data: unknown, xKey: string, keys: string[]): boolean {
  if (!Array.isArray(data) || data.length < 2) return false;
  let previous = -Infinity;
  for (const row of data) {
    if (!isRecord(row)) return false;
    const x = row[xKey];
    if (!isFiniteNumber(x) || x < previous) return false;
    previous = x;
    if (!keys.every((k) => isFiniteNumber(row[k]))) return false;
  }
  return true;
}

function validMarkers(markers: unknown): boolean {
  return (
    markers === undefined ||
    (Array.isArray(markers) &&
      markers.every(
        (m) =>
          isRecord(m) && isFiniteNumber(m.x) && typeof m.label === "string",
      ))
  );
}

function validNote(note: unknown): boolean {
  return note === undefined || (typeof note === "string" && note.trim() !== "");
}

/** A menu's label, and a default that is one of its option keys. */
function validSelect(select: unknown, optionKeys: string[]): boolean {
  return (
    new Set(optionKeys).size === optionKeys.length &&
    isRecord(select) &&
    typeof select.label === "string" &&
    select.label.trim() !== "" &&
    (select.default === undefined ||
      (typeof select.default === "string" &&
        optionKeys.includes(select.default)))
  );
}

/** "measures" needs a labelled "measureSelect" and unique keys. */
function validMeasures(s: Record<string, unknown>): boolean {
  const { measures, measureSelect } = s;
  if (measures === undefined) return measureSelect === undefined;
  return (
    Array.isArray(measures) &&
    measures.length > 0 &&
    measures.every(
      (m) =>
        isRecord(m) &&
        typeof m.key === "string" &&
        typeof m.name === "string" &&
        (m.yLabel === undefined || typeof m.yLabel === "string") &&
        validNote(m.note) &&
        validFormat(m.format),
    ) &&
    validSelect(
      measureSelect,
      (measures as BlogLineMeasure[]).map((m) => m.key),
    )
  );
}

const measureKey = (series: string, measure: string) => `${series}_${measure}`;

/** "views" needs a labelled "select", unique keys, and no top-level data. */
function validViews(
  s: Record<string, unknown>,
  xKey: string,
  keys: string[],
): boolean {
  const { views, select } = s;
  if (s.data !== undefined || s.markers !== undefined) return false;
  if (!Array.isArray(views) || views.length === 0) return false;
  if (
    !views.every(
      (v) =>
        isRecord(v) &&
        typeof v.key === "string" &&
        typeof v.name === "string" &&
        validLineData(v.data, xKey, keys) &&
        validMarkers(v.markers) &&
        validNote(v.note),
    )
  ) {
    return false;
  }
  return validSelect(
    select,
    (views as BlogLineView[]).map((v) => v.key),
  );
}

export function parseLineSpec(s: Record<string, unknown>): BlogLineSpec | null {
  if (s.type !== "line" || typeof s.xKey !== "string") return null;
  if (s.xLabel !== undefined && typeof s.xLabel !== "string") return null;
  if (!validFormat(s.xFormat)) return null;
  if (s.yIncludesZero !== undefined && typeof s.yIncludesZero !== "boolean") {
    return null;
  }
  if (!Array.isArray(s.series) || s.series.length === 0) return null;
  if (
    !s.series.every(
      (x) =>
        isRecord(x) &&
        typeof x.key === "string" &&
        typeof x.name === "string" &&
        (x.step === undefined || typeof x.step === "boolean"),
    )
  ) {
    return null;
  }
  if (!validMeasures(s)) return null;
  const measures = s.measures as BlogLineMeasure[] | undefined;
  const keys = (s.series as BlogLineSeries[]).flatMap((x) =>
    measures ? measures.map((m) => measureKey(x.key, m.key)) : [x.key],
  );
  if (s.views === undefined) {
    if (s.select !== undefined) return null;
    if (!validLineData(s.data, s.xKey, keys) || !validMarkers(s.markers)) {
      return null;
    }
  } else if (!validViews(s, s.xKey, keys)) {
    return null;
  }
  return s as unknown as BlogLineSpec;
}

const MARKER_ROW_HEIGHT = 16;

interface MarkerLabelProps {
  viewBox?: { x?: number; y?: number };
  value: string;
  row: number;
  rows: number;
  anchor: "start" | "end";
}

/** A marker's label in the strip above the plot, in its own row, beside its
 * line: right of it in the left half of the plot, left of it in the right
 * half. */
function MarkerLabel({ viewBox, value, row, rows, anchor }: MarkerLabelProps) {
  const x = Number(viewBox?.x);
  const y = Number(viewBox?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return (
    <text
      x={anchor === "start" ? x + 4 : x - 4}
      y={y - 6 - (rows - 1 - row) * MARKER_ROW_HEIGHT}
      textAnchor={anchor}
      style={{
        ...AXIS_STYLE,
        fill: "var(--text-secondary)",
        stroke: "var(--background)",
        strokeWidth: 3,
        paintOrder: "stroke",
      }}
    >
      {value}
    </text>
  );
}

/** A line chart, below a control for its "views" and one for its "measures". */
export function LineBody({ spec }: { spec: BlogLineSpec }) {
  const { views, measures } = spec;
  const [viewKey, setViewKey] = useState(spec.select?.default);
  const [unitKey, setUnitKey] = useState(spec.measureSelect?.default);
  const view = views?.find((v) => v.key === viewKey) ?? views?.[0];
  const measure = measures?.find((m) => m.key === unitKey) ?? measures?.[0];

  const shown: BlogLineSpec = { ...spec };
  if (view) shown.markers = view.markers;
  if (measure) {
    shown.yLabel = measure.yLabel;
    shown.format = measure.format;
    shown.series = spec.series.map((s) => ({
      ...s,
      key: measureKey(s.key, measure.key),
    }));
  }
  return (
    <>
      {(view || measure) && (
        <div className="tw:mb-3 tw:flex tw:flex-wrap tw:items-end tw:gap-x-6 tw:gap-y-3">
          {views && view && (
            <BlogOptionControl
              label={spec.select?.label ?? ""}
              options={views.map((v) => ({ value: v.key, label: v.name }))}
              value={view.key}
              onChange={setViewKey}
              className="tw:w-full tw:sm:max-w-[28rem] tw:sm:flex-1"
            />
          )}
          {measures && measure && (
            <BlogOptionControl
              label={spec.measureSelect?.label ?? ""}
              options={measures.map((m) => ({ value: m.key, label: m.name }))}
              value={measure.key}
              onChange={setUnitKey}
              className="tw:w-full tw:sm:w-auto"
            />
          )}
        </div>
      )}
      <LinePlot spec={shown} data={view?.data ?? spec.data ?? []} />
      {views?.some((v) => v.note) && (
        // Always in the page, so that screen readers announce a new view's note.
        <div role="status">
          {view?.note && (
            <ViewNote name={view.name} notes={[view.note, measure?.note]} />
          )}
        </div>
      )}
    </>
  );
}

/** What a view's lines show, in a box below the chart. */
function ViewNote({
  name,
  notes,
}: {
  name: string;
  notes: (string | undefined)[];
}) {
  return (
    <div
      style={{
        fontFamily: "var(--font-sans)",
        fontSize: 14,
        lineHeight: 1.5,
        color: "var(--foreground)",
        background: "color-mix(in srgb, var(--primary) 6%, var(--background))",
        borderLeft: "3px solid var(--primary)",
        borderRadius: 4,
        padding: "12px 16px",
        margin: "16px 0 0",
      }}
    >
      <p style={{ fontWeight: 600, margin: "0 0 4px" }}>{name}</p>
      {notes.filter(Boolean).map((note, i) => (
        <p key={i} style={{ margin: i ? "8px 0 0" : 0 }}>
          {note}
        </p>
      ))}
    </div>
  );
}

function LinePlot({
  spec,
  data,
}: {
  spec: BlogLineSpec;
  data: BlogChartRow[];
}) {
  const format = spec.format ?? {};
  const xFormat = spec.xFormat ?? {};
  const xs = data.map((row) => row[spec.xKey] as number);
  const values = data.flatMap((row) =>
    spec.series.map((s) => row[s.key] as number),
  );
  const yAxis = niceTicks(values, 4, spec.yIncludesZero ?? true);
  const xAxis = niceTicks(xs, 6, false);
  const xMin = Math.min(...xs);
  const xMax = Math.max(...xs);
  const xTicks = xAxis.ticks.filter((t) => t >= xMin && t <= xMax);
  const markerRows = spec.markers?.length ?? 0;
  const yTick = (v: number) =>
    formatChartValue(v, { ...format, decimals: yAxis.decimals });
  // Room for the longest tick label, plus the rotated axis title.
  const yAxisWidth =
    Math.max(...yAxis.ticks.map((t) => yTick(t).length)) * 7 +
    (spec.yLabel ? 28 : 12);
  const xTick = (v: number) =>
    formatChartValue(v, { ...xFormat, decimals: xAxis.decimals });

  return (
    <ResponsiveContainer width="100%" height={spec.height ?? 360}>
      <LineChart
        data={data}
        margin={{
          top: 16 + markerRows * MARKER_ROW_HEIGHT,
          right: 24,
          bottom: 8,
          left: 8,
        }}
      >
        <CartesianGrid {...GRID_STYLE} vertical={false} />
        <XAxis
          dataKey={spec.xKey}
          type="number"
          domain={[xMin, xMax]}
          ticks={xTicks}
          tick={AXIS_STYLE}
          axisLine={false}
          tickLine={false}
          // Drop the x tick labels below the lowest y tick label, which
          // sits on the axis line at the plot's corner.
          tickMargin={10}
          tickFormatter={xTick}
          label={
            spec.xLabel
              ? {
                  value: spec.xLabel,
                  position: "insideBottom",
                  offset: -14,
                  style: AXIS_STYLE,
                }
              : undefined
          }
        />
        <YAxis
          width={yAxisWidth}
          tick={AXIS_STYLE}
          axisLine={false}
          tickLine={false}
          tickFormatter={yTick}
          domain={yAxis.domain}
          ticks={yAxis.ticks}
          label={
            spec.yLabel
              ? {
                  value: spec.yLabel,
                  angle: -90,
                  position: "insideLeft",
                  style: { ...AXIS_STYLE, textAnchor: "middle" },
                }
              : undefined
          }
        />
        {(spec.markers ?? []).map((m, i) => (
          <ReferenceLine
            key={`${m.x}-${m.label}`}
            x={m.x}
            stroke="var(--border-dark)"
            strokeDasharray="4 4"
            label={(props: { viewBox?: { x?: number; y?: number } }) => (
              <MarkerLabel
                viewBox={props.viewBox}
                value={m.label}
                row={i}
                rows={markerRows}
                anchor={m.x < (xMin + xMax) / 2 ? "start" : "end"}
              />
            )}
          />
        ))}
        <Tooltip
          {...TOOLTIP_STYLE}
          labelFormatter={(x) => formatChartValue(Number(x), xFormat)}
          formatter={(value, name) => [
            formatChartValue(Number(value), format),
            String(name),
          ]}
        />
        <Legend
          {...LEGEND_STYLE}
          // Clear the x axis title, which sits below the tick labels.
          wrapperStyle={{
            ...LEGEND_STYLE.wrapperStyle,
            paddingTop: spec.xLabel ? 28 : LEGEND_STYLE.wrapperStyle.paddingTop,
          }}
          iconType="plainline"
        />
        {spec.series.map((s, i) => (
          <Line
            key={s.key}
            dataKey={s.key}
            name={s.name}
            type={s.step ? "stepAfter" : "linear"}
            stroke={chartColor(s.color, i)}
            strokeWidth={2.5}
            dot={false}
            isAnimationActive={false}
          />
        ))}
      </LineChart>
    </ResponsiveContainer>
  );
}
