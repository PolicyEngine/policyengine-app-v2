import { cloneElement, type ComponentProps, type ReactElement } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import DevToolsPage from "../../app/[countryId]/dev-tools/page";
import RunTimesPage, {
  metadata,
} from "../../app/[countryId]/dev-tools/run-times/page";
import { SegmentedControl } from "@/components/ui";
import {
  PACKAGE_VERSIONS,
  runTimesSummary,
} from "../helpers/runTimesSummaryFixtures";

// jsdom can't hover, so a test that reads a chart's tooltip turns this on
// to show each chart's tooltip at its first point.
const chartTooltip = vi.hoisted(() => ({ showFirstPoint: false }));

// jsdom has no layout, so give the responsive container a fixed size.
vi.mock("recharts", async (importOriginal) => {
  const recharts = await importOriginal<typeof import("recharts")>();
  return {
    ...recharts,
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
    Tooltip: (props: ComponentProps<typeof recharts.Tooltip>) =>
      chartTooltip.showFirstPoint ? (
        <recharts.Tooltip {...props} active defaultIndex={0} />
      ) : (
        <recharts.Tooltip {...props} />
      ),
  };
});

const DESCRIPTION = "How long PolicyEngine takes to run economy-wide reports.";

const BLANK = "—";

// The view switch's tabs become active on mouse down (Radix Tabs), so the
// tests press them with fireEvent.mouseDown.

function stubFetch(body: unknown, ok = true, status = 200) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, status, json: async () => body }) as Response),
  );
}

// The texts of a table row: its period, then each measure.
function rowTexts(row: HTMLElement): string[] {
  return [
    ...within(row).queryAllByRole("rowheader"),
    ...within(row).getAllByRole("cell"),
  ].map((cell) => cell.textContent ?? "");
}

// A table's data rows, without its header row.
function dataRows(table: HTMLElement): HTMLElement[] {
  return within(table).getAllByRole("row").slice(1);
}

// The tick labels Recharts draws for a chart's axis.
function axisTickLabels(figure: HTMLElement, axis: "xAxis" | "yAxis") {
  return [
    ...figure.querySelectorAll(
      `.recharts-${axis}-tick-labels .recharts-cartesian-axis-tick-value`,
    ),
  ].map((tickLabel) => tickLabel.textContent);
}

describe("Run times page", () => {
  afterEach(() => {
    chartTooltip.showFirstPoint = false;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("given the developer tools page then the run times card says only what the page measures", async () => {
    // When
    render(
      await DevToolsPage({ params: Promise.resolve({ countryId: "uk" }) }),
    );

    // Then
    expect(screen.getByRole("link", { name: /run times/i })).toHaveTextContent(
      "See how long PolicyEngine takes to run economy-wide reports.",
    );
    expect(
      screen.getByRole("link", { name: /run times/i }),
    ).not.toHaveTextContent("by week, month and .py version");
  });

  test("given the page then its description says only what it measures", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(await screen.findByText(DESCRIPTION)).toBeInTheDocument();
    expect(metadata.description).toBe(DESCRIPTION);
  });

  test("given the developer tools page then it links to run times for the current country", async () => {
    // When
    render(
      await DevToolsPage({ params: Promise.resolve({ countryId: "uk" }) }),
    );

    // Then
    expect(screen.getByRole("link", { name: /run times/i })).toHaveAttribute(
      "href",
      "/uk/dev-tools/run-times",
    );
  });

  test("given the summary then all six report rows are shown under their countries", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByRole("heading", { level: 2, name: "United Kingdom" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "United States" }),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual([
      "UK-wide",
      "UK-wide local areas",
      "US nationwide",
      "California",
      "Utah",
      "Rhode Island",
    ]);
  });

  test("given the weekly view then a row's weeks are listed newest first, month first, with each measure", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const table = await screen.findByRole("table", {
      name: "UK-wide run times by week",
    });

    // Then
    expect(dataRows(table).map(rowTexts)).toEqual([
      ["Nov 23, 2026", "8", "0", "150", "405", BLANK, "610"],
      ["Nov 16, 2026", "7", "0", "160", "381", BLANK, "590"],
      ["Nov 9, 2026", "24", "1", "120", "348", "521", "700"],
      ["Nov 2, 2026", "27", "0", "110", "200", "451", "640"],
    ]);
  });

  test("given each view then no chart marks the switch to API v2 and no table names an API", async () => {
    // Given
    stubFetch(runTimesSummary());
    render(<RunTimesPage />);
    const chartAndTableOf = async (view: string) => ({
      chart: await screen.findByRole("figure", {
        name: `UK-wide: p50 and p95 run times by ${view}`,
      }),
      table: screen.getByRole("table", {
        name: `UK-wide run times by ${view}`,
      }),
    });
    const weekly = await chartAndTableOf("week");

    // When
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Monthly" }));
    const monthly = await chartAndTableOf("month");
    fireEvent.mouseDown(screen.getByRole("tab", { name: "By .py version" }));
    const byVersion = await chartAndTableOf(".py version");

    // Then
    for (const { chart, table } of [weekly, monthly, byVersion]) {
      expect(
        chart.querySelectorAll('[class*="recharts-reference-line"]'),
      ).toHaveLength(0);
      expect(chart.querySelector("figcaption")).toBeNull();
      expect(
        within(table)
          .getAllByRole("columnheader")
          .map((heading) => heading.textContent),
      ).not.toContain("API");
    }
  });

  test("given a time over a thousand seconds then its thousands are separated", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const table = await screen.findByRole("table", {
      name: "US nationwide run times by week",
    });

    // Then
    expect(rowTexts(dataRows(table)[2])).toEqual([
      "Nov 9, 2026",
      "40",
      "3",
      "150",
      "210",
      "1,850",
      "3,600",
    ]);
  });

  test("given a week with no runs then the week is shown with blank times", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const table = await screen.findByRole("table", {
      name: "Rhode Island run times by week",
    });

    // Then
    expect(rowTexts(dataRows(table)[3])).toEqual([
      "Nov 2, 2026",
      "0",
      "0",
      BLANK,
      BLANK,
      BLANK,
      BLANK,
    ]);
  });

  test("given the summary then the date the data runs through is shown month first", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByText("Data through Dec 2, 2026, 14:40 UTC"),
    ).toBeInTheDocument();
  });

  test("given the page then it has no paragraph on what the times mean", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    await screen.findByRole("tablist", { name: "View" });

    // Then
    expect(screen.queryByText(/Times are worker run times/)).toBeNull();
    expect(screen.queryByText(/Modal's container choices/)).toBeNull();
  });

  test("given periods that the records cover only in part then no partial note is shown", async () => {
    // Given
    stubFetch(runTimesSummary());
    render(<RunTimesPage />);

    // Then: only the chosen view is rendered, so each is checked in turn.
    await screen.findByRole("table", { name: "UK-wide run times by week" });
    expect(screen.queryAllByText(/Partial/)).toEqual([]);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Monthly" }));
    await screen.findByRole("table", { name: "UK-wide run times by month" });
    expect(screen.queryAllByText(/Partial/)).toEqual([]);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "By .py version" }));
    await screen.findByRole("table", {
      name: "UK-wide run times by .py version",
    });
    expect(screen.queryAllByText(/Partial/)).toEqual([]);
  });

  test("given the monthly view is chosen then each row's months are listed", async () => {
    // Given
    stubFetch(runTimesSummary());
    render(<RunTimesPage />);

    // When
    fireEvent.mouseDown(await screen.findByRole("tab", { name: "Monthly" }));

    // Then
    const table = await screen.findByRole("table", {
      name: "UK-wide run times by month",
    });
    expect(dataRows(table).map(rowTexts)).toEqual([
      ["November 2026", "73", "1", "110", "331", "610", "700"],
    ]);
  });

  test("given the .py version view is chosen then each row's versions are listed newest first", async () => {
    // Given
    stubFetch(runTimesSummary());
    render(<RunTimesPage />);

    // When
    fireEvent.mouseDown(
      await screen.findByRole("tab", { name: "By .py version" }),
    );

    // Then
    const table = await screen.findByRole("table", {
      name: "UK-wide run times by .py version",
    });
    expect(dataRows(table).map(rowTexts)).toEqual([
      ["6.20.0Nov 12 to Nov 28, 2026", "30", "0", "150", "390", "600", "700"],
      ["6.19.0Nov 2 to Nov 12, 2026", "3", "0", "90", "101", BLANK, "121"],
    ]);
  });

  test.each([
    ["US nationwide", "6.20.0Nov 12 to Nov 28, 2026policyengine-us 2.2.2"],
    ["UK-wide", "6.20.0Nov 12 to Nov 28, 2026policyengine-uk 2.174.1"],
  ])(
    "given the .py version view then a %s row names its country's package version, and a row whose version is unknown names none",
    async (reportLabel, newestRow) => {
      // Given
      stubFetch({ ...runTimesSummary(), package_versions: PACKAGE_VERSIONS });
      render(<RunTimesPage />);

      // When
      fireEvent.mouseDown(
        await screen.findByRole("tab", { name: "By .py version" }),
      );

      // Then
      const table = await screen.findByRole("table", {
        name: `${reportLabel} run times by .py version`,
      });
      expect(dataRows(table).map((row) => rowTexts(row)[0])).toEqual([
        newestRow,
        "6.19.0Nov 2 to Nov 12, 2026",
      ]);
    },
  );

  test("given package versions then the weekly and monthly views name none", async () => {
    // Given
    stubFetch({ ...runTimesSummary(), package_versions: PACKAGE_VERSIONS });
    render(<RunTimesPage />);

    // Then: only the chosen view is rendered, so each is checked in turn.
    await screen.findByRole("table", { name: "UK-wide run times by week" });
    expect(screen.queryAllByText(/policyengine-(us|uk)/)).toEqual([]);

    fireEvent.mouseDown(screen.getByRole("tab", { name: "Monthly" }));
    await screen.findByRole("table", { name: "UK-wide run times by month" });
    expect(screen.queryAllByText(/policyengine-(us|uk)/)).toEqual([]);
  });

  test("given a .py version used on one day then its date is shown once", async () => {
    // Given
    const summary = runTimesSummary();
    stubFetch({
      ...summary,
      periods: summary.periods.map((summaryPeriod) =>
        summaryPeriod.view === "py_version" &&
        summaryPeriod.py_version === "6.20.0"
          ? {
              ...summaryPeriod,
              period_start: "2026-11-12",
              period_end: "2026-11-12",
            }
          : summaryPeriod,
      ),
    });
    render(<RunTimesPage />);

    // When
    fireEvent.mouseDown(
      await screen.findByRole("tab", { name: "By .py version" }),
    );

    // Then
    const table = await screen.findByRole("table", {
      name: "UK-wide run times by .py version",
    });
    expect(rowTexts(dataRows(table)[0])[0]).toBe("6.20.0Nov 12, 2026");
  });

  test("given a .py version used across a new year then its dates each show their year", async () => {
    // Given
    const summary = runTimesSummary();
    stubFetch({
      ...summary,
      periods: summary.periods.map((summaryPeriod) =>
        summaryPeriod.view === "py_version" &&
        summaryPeriod.py_version === "6.20.0"
          ? {
              ...summaryPeriod,
              period_start: "2026-12-28",
              period_end: "2027-01-04",
            }
          : summaryPeriod,
      ),
    });
    render(<RunTimesPage />);

    // When
    fireEvent.mouseDown(
      await screen.findByRole("tab", { name: "By .py version" }),
    );

    // Then
    const table = await screen.findByRole("table", {
      name: "UK-wide run times by .py version",
    });
    expect(rowTexts(dataRows(table)[0])[0]).toBe(
      "6.20.0Dec 28, 2026 to Jan 4, 2027",
    );
  });

  test("given the summary then each report row has a chart of p50 and p95", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByRole("figure", {
        name: "UK-wide: p50 and p95 run times by week",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("figure")).toHaveLength(6);
  });

  test("given a chart then its vertical axis is titled in minutes with ticks at whole minutes", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const ukWideChart = await screen.findByRole("figure", {
      name: "UK-wide: p50 and p95 run times by week",
    });
    const usNationwideChart = screen.getByRole("figure", {
      name: "US nationwide: p50 and p95 run times by week",
    });

    // Then
    expect(within(ukWideChart).getByText("Minutes")).toBeInTheDocument();
    expect(within(ukWideChart).queryByText("Seconds")).toBeNull();
    // UK-wide's largest time is 521 s; US nationwide's is 1,850 s.
    expect(axisTickLabels(ukWideChart, "yAxis")).toEqual([
      "0",
      "2",
      "4",
      "6",
      "8",
      "10",
    ]);
    expect(axisTickLabels(usNationwideChart, "yAxis")).toEqual([
      "0",
      "10",
      "20",
      "30",
      "40",
    ]);
  });

  test("given the weekly view then each chart's weeks are named month first", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const chart = await screen.findByRole("figure", {
      name: "UK-wide: p50 and p95 run times by week",
    });

    // Then
    expect(axisTickLabels(chart, "xAxis")).toEqual([
      "Nov 2",
      "Nov 9",
      "Nov 16",
      "Nov 23",
    ]);
  });

  test("given a chart's tooltip then it names the week with its year and lists p95 above p50 in minutes and seconds", async () => {
    // Given
    chartTooltip.showFirstPoint = true;
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const chart = await screen.findByRole("figure", {
      name: "UK-wide: p50 and p95 run times by week",
    });

    // Then
    const tooltip = within(chart).getByRole("status");
    expect(within(tooltip).getByText("Nov 2, 2026")).toBeInTheDocument();
    expect(
      within(tooltip)
        .getAllByRole("listitem")
        .map((tooltipItem) => tooltipItem.textContent),
    ).toEqual(["p95 : 7m 31s", "p50 : 3m 20s"]);
  });

  test("given times under a minute then the tooltip shows them as minutes and whole seconds", async () => {
    // Given
    chartTooltip.showFirstPoint = true;
    const summary = runTimesSummary();
    stubFetch({
      ...summary,
      periods: summary.periods.map((summaryPeriod) =>
        summaryPeriod.view === "week" &&
        summaryPeriod.row_id === "uk_wide" &&
        summaryPeriod.period_start === "2026-11-02"
          ? { ...summaryPeriod, p50_seconds: 44.6, p95_seconds: 59.6 }
          : summaryPeriod,
      ),
    });

    // When
    render(<RunTimesPage />);
    const chart = await screen.findByRole("figure", {
      name: "UK-wide: p50 and p95 run times by week",
    });

    // Then
    expect(
      within(within(chart).getByRole("status"))
        .getAllByRole("listitem")
        .map((tooltipItem) => tooltipItem.textContent),
    ).toEqual(["p95 : 1m 0s", "p50 : 0m 45s"]);
  });

  test("given the view switch then it is styled as app v3's extra-small switch", async () => {
    // Given
    stubFetch(runTimesSummary());
    render(<RunTimesPage />);
    const viewSwitch = await screen.findByRole("tablist", { name: "View" });

    // When
    const { container } = render(
      <SegmentedControl
        value="week"
        onValueChange={() => {}}
        size="xs"
        options={[
          { value: "week", label: "Weekly" },
          { value: "month", label: "Monthly" },
        ]}
      />,
    );

    // Then
    const segmentedControl = within(container).getByRole("tablist");
    const [chosenOption, otherOption] =
      within(segmentedControl).getAllByRole("tab");
    expect(viewSwitch.className).toBe(segmentedControl.className);
    expect(
      within(viewSwitch).getByRole("tab", { name: "Weekly" }).className,
    ).toBe(chosenOption.className);
    expect(
      within(viewSwitch).getByRole("tab", { name: "Monthly" }).className,
    ).toBe(otherOption.className);
  });

  test("given the view switch then it is a named tab list whose tabs control the rows below", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByRole("tablist", { name: "View" }),
    ).toBeInTheDocument();
    expect(
      within(screen.getByRole("tabpanel", { name: "Weekly" })).getByRole(
        "table",
        { name: "UK-wide run times by week" },
      ),
    ).toBeInTheDocument();
  });

  test("given the page then it reads the summary from the run-times route", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    await screen.findByRole("tablist", { name: "View" });

    // Then
    expect(fetch).toHaveBeenCalledWith("/api/run-times");
  });

  test("given a view with no periods then each row says nothing is recorded for it yet", async () => {
    // Given
    const summary = runTimesSummary();
    stubFetch({
      ...summary,
      periods: summary.periods.filter(
        (summaryPeriod) => summaryPeriod.view !== "py_version",
      ),
    });
    render(<RunTimesPage />);

    // When
    fireEvent.mouseDown(
      await screen.findByRole("tab", { name: "By .py version" }),
    );

    // Then
    expect(
      await screen.findAllByText("No .py version recorded yet."),
    ).toHaveLength(6);
  });

  test("given an error answer that is not JSON then its status is shown", async () => {
    // Given
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () =>
          ({
            ok: false,
            status: 504,
            json: async () => {
              throw new SyntaxError("Unexpected token '<'");
            },
          }) as unknown as Response,
      ),
    );

    // When
    render(<RunTimesPage />);

    // Then
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to read run times (504)",
    );
  });

  test("given the route cannot read the summary then the error is shown", async () => {
    // Given
    stubFetch(
      { error: "The run-time summary's address is not set" },
      false,
      503,
    );

    // When
    render(<RunTimesPage />);

    // Then
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Unable to read run times");
    expect(alert).toHaveTextContent(
      "The run-time summary's address is not set",
    );
  });
});
