"use client";

/**
 * Heatmap body for ```chart blocks of type "heatmap".
 *
 * Draws one value for each pair of a column and a row as a shaded HTML table,
 * so screen readers get the row and column headers with each value. Values
 * above zero shade toward the primary color and values below zero toward the
 * quinary one, both on the scale of the largest absolute value. Every cell
 * prints its value, so color is never the only cue.
 *
 * Spec:
 * {
 *   "type": "heatmap",
 *   "title": "...", "subtitle": "...",
 *   "xKey": "displaced", "xLabel": "Employees displaced",
 *   "yKey": "payRise", "yLabel": "Pay rise",
 *   "valueKey": "change",
 *   "data": [{ "displaced": 0, "payRise": 5, "change": 4.5 }, ...],
 *   "format": { "decimals": 1, "signed": true, "suffix": "%" },
 *   "xFormat": { "decimals": 0, "suffix": "%" },
 *   "yFormat": { "decimals": 0, "suffix": "%" },
 *   "note": "...", "source": "..."
 * }
 *
 * Columns and rows keep the order in which "data" first names them, and every
 * pair needs exactly one value, or the spec is rejected. Cells print the value
 * without the suffix, which the title or subtitle should name.
 */

import type { CSSProperties } from "react";

import {
  type BlogChartFormat,
  type BlogChartRow,
  chartColor,
  formatChartValue,
  isFiniteNumber,
  isRecord,
  validFormat,
} from "./blogChartUtils";

export interface BlogHeatmapSpec {
  type: "heatmap";
  title?: string;
  subtitle?: string;
  xKey: string;
  yKey: string;
  valueKey: string;
  xLabel: string;
  yLabel: string;
  data: BlogChartRow[];
  format?: BlogChartFormat;
  xFormat?: BlogChartFormat;
  yFormat?: BlogChartFormat;
  note?: string;
  source?: string;
}

type Category = string | number;

const isCategory = (v: unknown): v is Category =>
  typeof v === "string" || isFiniteNumber(v);

const cellKey = (x: Category, y: Category) => JSON.stringify([x, y]);

export function parseHeatmapSpec(
  s: Record<string, unknown>,
): BlogHeatmapSpec | null {
  const { xKey, yKey, valueKey, data } = s;
  if (s.type !== "heatmap") return null;
  if (
    typeof xKey !== "string" ||
    typeof yKey !== "string" ||
    typeof valueKey !== "string" ||
    typeof s.xLabel !== "string" ||
    typeof s.yLabel !== "string"
  ) {
    return null;
  }
  if (!validFormat(s.xFormat) || !validFormat(s.yFormat)) return null;
  if (!Array.isArray(data) || data.length === 0) return null;
  const xs = new Set<Category>();
  const ys = new Set<Category>();
  const cells = new Set<string>();
  for (const row of data) {
    if (!isRecord(row)) return null;
    const x = row[xKey];
    const y = row[yKey];
    if (!isCategory(x) || !isCategory(y) || !isFiniteNumber(row[valueKey])) {
      return null;
    }
    if (cells.has(cellKey(x, y))) return null;
    cells.add(cellKey(x, y));
    xs.add(x);
    ys.add(y);
  }
  if (cells.size !== xs.size * ys.size) return null;
  return s as unknown as BlogHeatmapSpec;
}

/**
 * Cell fill: the sign's color mixed into the background, up to 70 percent at
 * `max`, which keeps the dark text readable on the strongest cell.
 */
export function heatmapFill(value: number, max: number): string {
  const pct = max > 0 ? Math.round((70 * Math.abs(value)) / max) : 0;
  const color = value < 0 ? chartColor("quinary", 4) : "var(--primary)";
  return `color-mix(in srgb, ${color} ${pct}%, var(--background))`;
}

const HEADER_STYLE: CSSProperties = {
  padding: "4px 2px",
  border: "none",
  background: "transparent",
  color: "var(--text-secondary)",
  fontWeight: 400,
  textAlign: "center",
};

export function HeatmapBody({ spec }: { spec: BlogHeatmapSpec }) {
  const format = spec.format ?? {};
  const label = (v: Category, f?: BlogChartFormat) =>
    typeof v === "number" ? formatChartValue(v, f) : v;
  const xs = [...new Set(spec.data.map((row) => row[spec.xKey]))];
  const ys = [...new Set(spec.data.map((row) => row[spec.yKey]))];
  const values = new Map(
    spec.data.map((row) => [
      cellKey(row[spec.xKey], row[spec.yKey]),
      row[spec.valueKey] as number,
    ]),
  );
  const max = Math.max(...[...values.values()].map(Math.abs));

  return (
    <div style={{ containerType: "inline-size" }}>
      <table
        aria-label={spec.title}
        style={{
          width: "100%",
          margin: 0,
          tableLayout: "fixed",
          borderCollapse: "separate",
          borderSpacing: 2,
          fontFamily: "var(--font-sans)",
          fontSize: "clamp(8px, 1.9cqw, 13px)",
          lineHeight: 1.2,
          color: "var(--foreground)",
        }}
      >
        <thead>
          <tr>
            <th
              scope="col"
              rowSpan={2}
              style={{ ...HEADER_STYLE, width: "13%", verticalAlign: "bottom" }}
            >
              {spec.yLabel}
            </th>
            <th scope="colgroup" colSpan={xs.length} style={HEADER_STYLE}>
              {spec.xLabel}
            </th>
          </tr>
          <tr>
            {xs.map((x) => (
              <th key={x} scope="col" style={HEADER_STYLE}>
                {label(x, spec.xFormat)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ys.map((y) => (
            <tr key={y}>
              <th scope="row" style={HEADER_STYLE}>
                {label(y, spec.yFormat)}
              </th>
              {xs.map((x) => {
                const value = values.get(cellKey(x, y)) as number;
                return (
                  <td
                    key={x}
                    title={formatChartValue(value, format)}
                    style={{
                      height: "clamp(26px, 6cqw, 40px)",
                      padding: 0,
                      border: "none",
                      borderRadius: 3,
                      textAlign: "center",
                      background: heatmapFill(value, max),
                    }}
                  >
                    {formatChartValue(value, { ...format, suffix: "" })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {spec.note && (
        <p
          style={{
            fontFamily: "var(--font-sans)",
            fontSize: 13,
            lineHeight: 1.5,
            color: "var(--text-secondary)",
            margin: "12px 0 0",
          }}
        >
          {spec.note}
        </p>
      )}
    </div>
  );
}
