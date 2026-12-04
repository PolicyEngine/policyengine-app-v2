import { cloneElement, type ReactElement } from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import DevToolsPage from "../../app/[countryId]/dev-tools/page";
import RunTimesPage from "../../app/[countryId]/dev-tools/run-times/page";
import { runTimesSummary } from "../helpers/runTimesSummaryFixtures";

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
  };
});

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

describe("Run times page", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  test("given the weekly view then a row's weeks are listed newest first with each measure", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);
    const table = await screen.findByRole("table", {
      name: "UK-wide run times by week",
    });

    // Then
    expect(dataRows(table).map(rowTexts)).toEqual([
      ["2026-11-23", "8", "0", "150", "405", BLANK, "610"],
      ["2026-11-16", "7", "0", "160", "381", BLANK, "590"],
      ["2026-11-09", "24", "1", "120", "348", "521", "700"],
      [
        "2026-11-02Partial: from 2026-11-02 13:34 UTC",
        "27",
        "0",
        "110",
        "200",
        "451",
        "640",
      ],
    ]);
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
      "2026-11-09",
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
      "2026-11-02Partial: from 2026-11-02 13:34 UTC",
      "0",
      "0",
      BLANK,
      BLANK,
      BLANK,
      BLANK,
    ]);
  });

  test("given the summary then the date the data runs through is shown", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByText("Data through 2026-12-02 14:40 UTC"),
    ).toBeInTheDocument();
  });

  test("given the page then it says what the times are and what changes them", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByText(
        "Times are worker run times, in seconds. They change with the mix of reports and with Modal's container choices as well as with code. p95 is blank below 20 successful runs.",
      ),
    ).toBeInTheDocument();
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
      [
        "November 2026Partial: from 2026-11-02 13:34 UTC",
        "73",
        "1",
        "110",
        "331",
        "610",
        "700",
      ],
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
      ["6.20.02026-11-12 to 2026-11-28", "30", "0", "150", "390", "600", "700"],
      [
        "6.19.02026-11-02 to 2026-11-12Partial: from 2026-11-02 13:34 UTC",
        "3",
        "0",
        "90",
        "101",
        BLANK,
        "121",
      ],
    ]);
  });

  test("given the summary then each report row has a chart of p50 and p95", async () => {
    // Given
    stubFetch(runTimesSummary());

    // When
    render(<RunTimesPage />);

    // Then
    expect(
      await screen.findByRole("figure", {
        name: "UK-wide: p50 and p95 seconds by week",
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("figure")).toHaveLength(6);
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
