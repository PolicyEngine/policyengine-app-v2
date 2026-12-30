import { cloneElement, type ReactElement } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";

import {
  BlogChart,
  formatChartValue,
  niceTicks,
  parseBlogChartSpec,
} from "@/components/blog/BlogChart";

// jsdom has no layout, so give the responsive container a fixed size.
vi.mock("recharts", async (importOriginal) => {
  const mod = await importOriginal<typeof import("recharts")>();
  return {
    ...mod,
    ResponsiveContainer: ({
      children,
      height,
    }: {
      children: ReactElement<{ width?: number; height?: number }>;
      height?: number | string;
    }) =>
      cloneElement(children, {
        width: 600,
        height: typeof height === "number" ? height : 240,
      }),
  };
});

const SPEC = {
  type: "line",
  title: "Income tax for a single pensioner, 2027-28",
  xKey: "income",
  xLabel: "Total income",
  series: [
    { key: "baseline", name: "Without the allowance", color: "quinary" },
    { key: "reform", name: "With the allowance", color: "primary" },
  ],
  data: [
    { income: 12000, baseline: 0, reform: 0 },
    { income: 12570, baseline: 0, reform: 0 },
    { income: 13036.4, baseline: 93.28, reform: 0 },
    { income: 13800, baseline: 246, reform: 246 },
  ],
  markers: [{ x: 12570, label: "Personal Allowance" }],
  format: { prefix: "£", decimals: 0, separator: true },
  xFormat: { prefix: "£", decimals: 0, separator: true },
  source: "PolicyEngine UK",
};

const parse = (spec: unknown) => parseBlogChartSpec(JSON.stringify(spec));

describe("line chart spec", () => {
  test("a valid spec parses as a line chart", () => {
    expect(parse(SPEC)?.type).toBe("line");
  });

  test("yIncludesZero false parses", () => {
    expect(parse({ ...SPEC, yIncludesZero: false })?.type).toBe("line");
  });

  test("a step series parses", () => {
    const spec = {
      ...SPEC,
      series: [{ key: "reform", name: "Rate", step: true }],
    };
    expect(parse(spec)?.type).toBe("line");
  });

  test.each([
    ["x values out of order", { data: [...SPEC.data].reverse() }],
    [
      "a row missing a series value",
      { data: [...SPEC.data.slice(0, 3), { income: 13800, baseline: 246 }] },
    ],
    [
      "a string x value",
      { data: [{ ...SPEC.data[0], income: "low" }, SPEC.data[1]] },
    ],
    ["one data row", { data: [SPEC.data[0]] }],
    ["a marker without a label", { markers: [{ x: 12570 }] }],
    [
      "a non-boolean step",
      { series: [{ key: "reform", name: "R", step: "yes" }] },
    ],
    ["a bad x format", { xFormat: { separator: "yes" } }],
    ["a bad x label", { xLabel: 3 }],
    ["a non-boolean yIncludesZero", { yIncludesZero: "no" }],
  ])("rejects %s", (_, override) => {
    expect(parse({ ...SPEC, ...override })).toBeNull();
  });
});

describe("line chart rendering", () => {
  test("renders the title, series names, marker label and source", () => {
    render(<BlogChart data={JSON.stringify(SPEC)} />);
    expect(
      screen.getByText("Income tax for a single pensioner, 2027-28"),
    ).toBeInTheDocument();
    expect(screen.getByText("Without the allowance")).toBeInTheDocument();
    expect(screen.getByText("With the allowance")).toBeInTheDocument();
    expect(screen.getByText("Personal Allowance")).toBeInTheDocument();
    expect(screen.getByText("PolicyEngine UK")).toBeInTheDocument();
  });

  test("an invalid spec renders nothing", () => {
    const { container } = render(
      <BlogChart data={JSON.stringify({ ...SPEC, data: [] })} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

const { data: LINE_DATA, markers: LINE_MARKERS, ...REST } = SPEC;
const VIEWS_SPEC = {
  ...REST,
  select: { label: "Household", default: "couple" },
  views: [
    {
      key: "single",
      name: "Single pensioner",
      data: LINE_DATA,
      markers: LINE_MARKERS,
    },
    {
      key: "couple",
      name: "Pensioner couple, both aged 70",
      data: LINE_DATA,
      markers: [{ x: 13000, label: "Couple threshold" }],
    },
  ],
};

describe("line chart views", () => {
  test("shows the default view, and the menu switches the data", () => {
    render(<BlogChart data={JSON.stringify(VIEWS_SPEC)} />);
    expect(screen.getByText("Couple threshold")).toBeInTheDocument();
    expect(screen.queryByText("Personal Allowance")).toBeNull();
    fireEvent.change(screen.getByLabelText("Household"), {
      target: { value: "single" },
    });
    expect(screen.getByText("Personal Allowance")).toBeInTheDocument();
    expect(screen.queryByText("Couple threshold")).toBeNull();
  });

  test("shows the chosen view's note, and nothing for a view without one", () => {
    const [single, couple] = VIEWS_SPEC.views;
    const spec = {
      ...VIEWS_SPEC,
      views: [{ ...single, note: "Why the line for one jumps." }, couple],
    };
    render(<BlogChart data={JSON.stringify(spec)} />);
    const box = screen.getByRole("status");
    expect(box).toBeEmptyDOMElement();
    const menu = screen.getByLabelText("Household");
    fireEvent.change(menu, { target: { value: "single" } });
    expect(box).toHaveTextContent(`${single.name}Why the line for one jumps.`);
    fireEvent.change(menu, { target: { value: couple.key } });
    expect(box).toBeEmptyDOMElement();
  });

  test("has no note box when no view has a note", () => {
    render(<BlogChart data={JSON.stringify(VIEWS_SPEC)} />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("rejects malformed views", () => {
    const [single, couple] = VIEWS_SPEC.views;
    const bad = [
      { ...VIEWS_SPEC, select: undefined },
      { ...VIEWS_SPEC, select: { label: " " } },
      { ...VIEWS_SPEC, select: { label: "Household", default: "none" } },
      { ...VIEWS_SPEC, views: [] },
      { ...VIEWS_SPEC, views: [single, { ...couple, key: "single" }] },
      { ...VIEWS_SPEC, views: [single, { ...couple, data: [] }] },
      { ...VIEWS_SPEC, views: [single, { ...couple, markers: [{ x: 1 }] }] },
      { ...VIEWS_SPEC, views: [single, { ...couple, note: " " }] },
      { ...VIEWS_SPEC, views: [single, { ...couple, note: 1 }] },
      { ...VIEWS_SPEC, data: LINE_DATA },
      { ...SPEC, select: { label: "Household" } },
    ];
    expect(parse(VIEWS_SPEC)?.type).toBe("line");
    for (const spec of bad) expect(parse(spec)).toBeNull();
  });
});

const MEASURES_SPEC = {
  type: "line",
  xKey: "x",
  series: [{ key: "a", name: "Series A" }],
  measureSelect: { label: "Show change as", default: "pct" },
  measures: [
    {
      key: "pct",
      name: "% of income",
      yLabel: "Share of income",
      format: { decimals: 0, suffix: "%" },
    },
    {
      key: "gbp",
      name: "£ a year",
      yLabel: "Pounds a year",
      format: { decimals: 0, prefix: "£" },
    },
  ],
  data: [
    { x: 0, a_pct: 4, a_gbp: 100 },
    { x: 1, a_pct: 2, a_gbp: 100 },
  ],
};

describe("line chart measures", () => {
  test("shows the default unit, and the switch changes axis and values", () => {
    render(<BlogChart data={JSON.stringify(MEASURES_SPEC)} />);
    expect(screen.getByText("Share of income")).toBeInTheDocument();
    expect(screen.getByText("4%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "£ a year" }));
    expect(screen.getByText("Pounds a year")).toBeInTheDocument();
    expect(screen.getByText("£100")).toBeInTheDocument();
    expect(screen.queryByText("Share of income")).toBeNull();
    expect(screen.queryByText("4%")).toBeNull();
  });

  test("the unit stays when the view changes", () => {
    const { data, ...rest } = MEASURES_SPEC;
    const spec = {
      ...rest,
      select: { label: "Household" },
      views: [
        { key: "one", name: "A single pensioner aged 70 or over", data },
        { key: "two", name: "A pensioner couple aged 70 or over", data },
      ],
    };
    render(<BlogChart data={JSON.stringify(spec)} />);
    fireEvent.click(screen.getByRole("radio", { name: "£ a year" }));
    fireEvent.change(screen.getByLabelText("Household"), {
      target: { value: "two" },
    });
    expect(screen.getByText("Pounds a year")).toBeInTheDocument();
  });

  test("a measure's note joins the view's note only while the measure shows", () => {
    const { data, ...rest } = MEASURES_SPEC;
    const [pct, gbp] = MEASURES_SPEC.measures;
    const spec = {
      ...rest,
      measures: [pct, { ...gbp, note: "The note is in percent." }],
      select: { label: "Household" },
      views: [{ key: "one", name: "One", data, note: "Why it falls." }],
    };
    render(<BlogChart data={JSON.stringify(spec)} />);
    const box = screen.getByRole("status");
    expect(box).toHaveTextContent(/^OneWhy it falls\.$/);
    fireEvent.click(screen.getByRole("radio", { name: gbp.name }));
    expect(box).toHaveTextContent("Why it falls.The note is in percent.");
    const bad = { ...spec, measures: [pct, { ...gbp, note: " " }] };
    expect(parse(bad)).toBeNull();
  });

  test("rejects malformed measures", () => {
    const [pct, gbp] = MEASURES_SPEC.measures;
    const bad = [
      { ...MEASURES_SPEC, measureSelect: undefined },
      { ...MEASURES_SPEC, measureSelect: { label: "Unit", default: "none" } },
      { ...MEASURES_SPEC, measures: undefined },
      { ...MEASURES_SPEC, measures: [] },
      { ...MEASURES_SPEC, measures: [pct, { ...gbp, key: "pct" }] },
      { ...MEASURES_SPEC, measures: [pct, { ...gbp, key: "eur" }] },
    ];
    expect(parse(MEASURES_SPEC)?.type).toBe("line");
    for (const spec of bad) expect(parse(spec)).toBeNull();
  });
});

describe("chart helpers", () => {
  test("the separator groups thousands", () => {
    expect(
      formatChartValue(13036.4, { prefix: "£", decimals: 2, separator: true }),
    ).toBe("£13,036.40");
    expect(formatChartValue(-1234567, { decimals: 0, separator: true })).toBe(
      "−1,234,567",
    );
    expect(formatChartValue(999, { decimals: 0, separator: true })).toBe("999");
  });

  test("without the separator, values stay ungrouped", () => {
    expect(formatChartValue(13036, { decimals: 0 })).toBe("13036");
  });

  test("niceTicks can leave zero out of the range", () => {
    const axis = niceTicks([12000, 13800], 6, false);
    expect(axis.domain[0]).toBeGreaterThan(0);
    expect(axis.ticks[0]).toBeLessThanOrEqual(12000);
    expect(axis.ticks.at(-1)).toBeGreaterThanOrEqual(13800);
  });

  test("niceTicks includes zero by default", () => {
    expect(niceTicks([12000, 13800]).domain[0]).toBe(0);
  });
});
