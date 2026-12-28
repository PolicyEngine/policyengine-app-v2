import { render, screen } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { parseBlogChartSpec } from "@/components/blog/BlogChart";
import {
  type BlogHeatmapSpec,
  HeatmapBody,
  heatmapFill,
  parseHeatmapSpec,
} from "@/components/blog/BlogHeatmap";

const SPEC = {
  type: "heatmap",
  title: "Change in income",
  xKey: "displaced",
  yKey: "rise",
  valueKey: "change",
  xLabel: "Employees displaced",
  yLabel: "Pay rise",
  data: [
    { displaced: 0, rise: 1, change: 2.5 },
    { displaced: 10, rise: 1, change: -3.5 },
    { displaced: 0, rise: 0, change: 2 },
    { displaced: 10, rise: 0, change: -4 },
  ],
  format: { decimals: 1, signed: true, suffix: "%" },
  xFormat: { decimals: 0, suffix: "%" },
  yFormat: { decimals: 0, suffix: "%" },
  note: "One draw.",
};

const parse = (change: Record<string, unknown>) =>
  parseHeatmapSpec({ ...SPEC, ...change });

describe("parseHeatmapSpec", () => {
  test("accepts a full grid, directly and through the chart parser", () => {
    expect(parse({})).not.toBeNull();
    expect(parseBlogChartSpec(JSON.stringify(SPEC))?.type).toBe("heatmap");
  });

  test.each([
    ["a missing cell", { data: SPEC.data.slice(1) }],
    ["a repeated cell", { data: [...SPEC.data, SPEC.data[0]] }],
    ["no data", { data: [] }],
    [
      "a value that is not a number",
      { data: [{ ...SPEC.data[0], change: "2.5" }] },
    ],
    ["a missing axis label", { xLabel: undefined }],
    ["a bad axis format", { yFormat: { decimals: "0" } }],
  ])("rejects %s", (_, change) => {
    expect(parse(change)).toBeNull();
  });
});

describe("heatmapFill", () => {
  test("shades by size and colors by sign", () => {
    expect(heatmapFill(4, 4)).toContain("var(--primary) 70%");
    expect(heatmapFill(2, 4)).toContain("var(--primary) 35%");
    expect(heatmapFill(-4, 4)).toContain("70%");
    expect(heatmapFill(-4, 4)).not.toContain("var(--primary)");
  });

  test("leaves an all-zero grid unshaded", () => {
    expect(heatmapFill(0, 0)).toContain(" 0%");
  });
});

describe("HeatmapBody", () => {
  test("prints every value under its row and column headers", () => {
    render(<HeatmapBody spec={SPEC as unknown as BlogHeatmapSpec} />);
    expect(
      screen.getByRole("table", { name: "Change in income" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "10%" })).toBeVisible();
    const rows = screen.getAllByRole("row").slice(2);
    expect(rows.map((r) => r.textContent)).toEqual([
      "1%+2.5−3.5",
      "0%+2.0−4.0",
    ]);
    expect(screen.getByText("One draw.")).toBeInTheDocument();
  });
});
