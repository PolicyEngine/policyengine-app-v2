import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, userEvent, waitFor, within } from '@test-utils';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import type { V2ListedRun } from '@/api/v2ReportRuns';
import type { V2BudgetWindowReportItem, V2EconomyReportItem } from '@/api/v2Reports';
import EconomyRunHistory from '@/components/flagship/report/EconomyRunHistory';
import {
  jsonResponse,
  requestsSent,
  requestsTo,
  stubPublicApiFetch,
} from '@/tests/fixtures/api/publicApi/publicApiFetchStub';
import {
  V2_BUDGET_WINDOW_REPORT_ID,
  V2_BUDGET_WINDOW_RUN_ID,
  V2_ECONOMY_REPORT_ID,
  V2_REPORT_RUN_ID,
  v2BudgetWindowRun,
  v2BudgetWindowYear,
  v2BudgetWindowYearResult,
  v2EconomyReport,
  v2EconomyRun,
  v2FinishedBudgetWindowReport,
  v2ItemEnvelope,
} from '@/tests/fixtures/api/publicApi/v2ReportMocks';
import { REPORT_4332_OUTPUT } from '@/tests/fixtures/components/flagship/report/charts/reportChartMocks';
import { testQueryClient } from '@/tests/fixtures/hooks/v3MetadataWrapper';
import { A_MINUTE_LATER_MS, returnToWindowLater } from '@/tests/fixtures/hooks/windowFocusMocks';

// jsdom has no layout, so each chart draws at a fixed size, its bars at once.
vi.mock('recharts', async () => {
  const actual = await vi.importActual<typeof import('recharts')>('recharts');
  return {
    ...actual,
    Bar: (props: React.ComponentProps<typeof actual.Bar>) => (
      <actual.Bar {...props} isAnimationActive={false} />
    ),
    ResponsiveContainer: ({ children }: { children: React.ReactElement }) => (
      <div style={{ width: 700, height: 260 }}>
        {React.cloneElement(children, { width: 700, height: 260 } as any)}
      </div>
    ),
  };
});

const reportPath = (reportId: string) => `/v2/reports/${reportId}`;

/** A later run of the economy report, on newer versions. */
const NEWER_RUN_ID = 'e1f2a3b4-c5d6-4e7f-8a9b-0c1d2e3f4a5b';
const FAILED_RUN_ID = 'c5d6e7f8-a9b0-4c1d-8e2f-4a5b6c7d8e9f';
const NEWER_VERSIONS = { country_package_version: '1.430.0', policyengine_version: '4.20.0' };
const NEWER_DATE = '2026-11-26T12:00:00Z';
const OLDER_KEY = 'October 29, 2026 · policyengine.py v. 4.18.11';
const NEWER_KEY = 'November 26, 2026 · policyengine.py v. 4.20.0';

/** Report 4332's results with the budget changed to `budgetaryImpact` and its state share. */
function withBudget(budgetaryImpact: number, stateRevenue = -34515491.73181633) {
  return {
    ...REPORT_4332_OUTPUT,
    budget: {
      ...REPORT_4332_OUTPUT.budget,
      budgetary_impact: budgetaryImpact,
      tax_revenue_impact: budgetaryImpact,
      state_tax_revenue_impact: stateRevenue,
    },
  } as SocietyWideReportOutput;
}

const shownReport = (result: SocietyWideReportOutput = withBudget(-560.4e6)) =>
  v2EconomyReport({ result: result as unknown as V2EconomyReportItem['result'] });
const newerRun = (overrides: Parameters<typeof v2EconomyRun>[0] = {}) =>
  v2EconomyRun({
    id: NEWER_RUN_ID,
    ...NEWER_VERSIONS,
    created_at: NEWER_DATE,
    started_at: NEWER_DATE,
    completed_at: NEWER_DATE,
    ...overrides,
  });
const newerReport = (result: SocietyWideReportOutput = withBudget(-612.9e6)) =>
  v2EconomyReport({
    run: newerRun(),
    result: result as unknown as V2EconomyReportItem['result'],
  });

/** The report's reads by run: each answers its run's report, any other run 404. */
function stubReads(reportId: string, readByRun: Record<string, () => unknown>) {
  return stubPublicApiFetch({
    [reportPath(reportId)]: (url) => {
      const read = readByRun[url.searchParams.get('run_id') ?? ''];
      return read
        ? jsonResponse(v2ItemEnvelope(read()))
        : jsonResponse({ status: 'error', message: 'No such run', result: null }, 404);
    },
  });
}

/** Report 4332's results with the households' total net income under current law set to `netIncome`. */
function withNetIncome(netIncome: number) {
  return {
    ...REPORT_4332_OUTPUT,
    budget: { ...REPORT_4332_OUTPUT.budget, baseline_net_income: netIncome },
  } as SocietyWideReportOutput;
}

function renderHistory({
  report = shownReport(),
  runs,
  stateRevenue = false,
  currentLawOnly = false,
}: {
  report?: V2EconomyReportItem | V2BudgetWindowReportItem;
  runs: V2ListedRun[];
  stateRevenue?: boolean;
  currentLawOnly?: boolean;
}) {
  return render(
    <QueryClientProvider client={testQueryClient()}>
      <EconomyRunHistory
        countryId="us"
        report={report}
        stateRevenue={stateRevenue}
        currentLawOnly={currentLawOnly}
        shownRunId={report.run!.id}
        runs={runs}
        runsFailed={false}
        onRetryRuns={vi.fn()}
      />
    </QueryClientProvider>
  );
}

const historyTable = () => screen.getByRole('table', { name: 'Run history' });
const runRows = () => within(historyTable()).getAllByRole('row').slice(1);
/** Each run's figure, newest first, once every row has one. */
async function figures(count: number) {
  return waitFor(() => {
    const texts = runRows().map((row) => within(row).getAllByRole('cell')[1].textContent ?? '');
    expect(texts.filter((text) => text && !text.startsWith('Loading'))).toHaveLength(count);
    return texts;
  });
}

const keysOf = (list: HTMLElement) =>
  within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent);

describe('EconomyRunHistory', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test("given an economy report's runs then each succeeded run's row gives its budgetary impact in the Overview's words", async () => {
    // Given
    stubReads(V2_ECONOMY_REPORT_ID, { [NEWER_RUN_ID]: () => newerReport() });

    // When
    renderHistory({
      runs: [newerRun(), newerRun({ id: FAILED_RUN_ID, status: 'failed' }), v2EconomyRun()],
    });

    // Then
    expect(
      within(historyTable())
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Run', 'Budgetary impact', 'Compare versions']);
    expect(await figures(2)).toEqual([
      '$612.9m annual government cost',
      '',
      '$560.4m annual government cost',
    ]);
  });

  test("given a state reform's runs then each row gives the state revenue figure in the Overview's words", async () => {
    // Given
    stubReads(V2_ECONOMY_REPORT_ID, {
      [NEWER_RUN_ID]: () => newerReport(withBudget(-612.9e6, -478.1e6)),
    });

    // When
    renderHistory({
      report: shownReport(withBudget(-560.4e6, -470e6)),
      runs: [newerRun(), v2EconomyRun()],
      stateRevenue: true,
    });

    // Then
    expect(await figures(2)).toEqual([
      '$478.1m annual state revenue loss',
      '$470.0m annual state revenue loss',
    ]);
  });

  test("given a budget window's runs then each row gives the window's total in the Overview's words", async () => {
    // Given: the shown window's total is −$6.0bn; a newer run's −$5.2bn
    const finished = v2FinishedBudgetWindowReport();
    const newerWindow = newerWindowReport(-5.2e9);
    stubReads(V2_BUDGET_WINDOW_REPORT_ID, { [NEWER_RUN_ID]: () => newerWindow });

    // When
    renderHistory({ report: finished, runs: [newerWindow.run!, finished.run!] });

    // Then
    expect(await figures(2)).toEqual([
      '$5.2bn 3-year government cost',
      '$6.0bn 3-year government cost',
    ]);
  });

  test('given two economy runs checked then the five Economic impacts cards draw both runs, oldest first', async () => {
    // Given
    const user = userEvent.setup();
    stubReads(V2_ECONOMY_REPORT_ID, { [NEWER_RUN_ID]: () => newerReport() });
    renderHistory({ runs: [newerRun(), v2EconomyRun()] });
    await figures(2);

    // When: the newer run first
    for (const box of within(historyTable()).getAllByRole('checkbox')) {
      await user.click(box);
    }

    // Then
    expect(screen.getByRole('heading', { name: 'Comparing 2 versions' })).toBeInTheDocument();
    for (const title of [
      'Budgetary impact',
      'Income change by decile',
      'Winners and losers',
      'Poverty impact',
      'Inequality impact',
    ]) {
      expect(screen.getByRole('button', { name: `Expand ${title}` })).toBeInTheDocument();
    }
    const keys = screen.getAllByRole('list', { name: 'Versions' });
    expect(keys).toHaveLength(5);
    for (const key of keys) {
      expect(keysOf(key)).toEqual([OLDER_KEY, NEWER_KEY]);
    }
    // A comparison has no single run's table to download.
    const budgetCard = screen
      .getByRole('button', { name: 'Expand Budgetary impact' })
      .closest('section') as HTMLElement;
    await user.click(within(budgetCard).getByRole('button', { name: 'Download' }));
    expect(screen.getByRole('menuitem', { name: 'Download SVG' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Download CSV' })).not.toBeInTheDocument();
  });

  test('given three budget-window runs checked then the Budget window and Total cards compare the oldest and newest checked runs', async () => {
    // Given: three windows, the newest −$5.2bn in all, the oldest −$6.0bn
    const user = userEvent.setup();
    const oldest = v2FinishedBudgetWindowReport();
    const middle = newerWindowReport(-5.5e9, 'a1a1a1a1-0000-4000-8000-000000000000', '2026-11-12');
    const newest = newerWindowReport(-5.2e9);
    stubReads(V2_BUDGET_WINDOW_REPORT_ID, {
      [middle.run!.id]: () => middle,
      [V2_BUDGET_WINDOW_RUN_ID]: () => oldest,
    });
    renderHistory({ report: newest, runs: [newest.run!, middle.run!, oldest.run!] });
    await figures(3);

    // When
    for (const box of within(historyTable()).getAllByRole('checkbox')) {
      await user.click(box);
    }

    // Then
    expect(screen.getByRole('heading', { name: 'Comparing 3 versions' })).toBeInTheDocument();
    const windowCard = screen.getByRole('region', { name: 'Budget window' });
    const windowTable = within(windowCard).getByRole('table');
    expect(
      within(windowTable)
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Year', OLDER_KEY, NEWER_KEY, 'Difference']);
    const rowTexts = (table: HTMLElement) =>
      within(table)
        .getAllByRole('row')
        .slice(1)
        .map((row) => Array.from(row.querySelectorAll('th, td')).map((cell) => cell.textContent));
    expect(rowTexts(windowTable)).toEqual([
      ['2026', '−$1.0bn', '−$1.0bn', 'No change'],
      ['2027', '−$2.0bn', '−$1.5bn', '+$500.0m'],
      ['2028', '−$3.0bn', '−$2.7bn', '+$300.0m'],
      ['Total', '−$6.0bn', '−$5.2bn', '+$800.0m'],
    ]);
    const totalTable = within(screen.getByRole('region', { name: 'Total' })).getByRole('table');
    // The Budget window card's columns: a state report's has state tax revenue.
    expect(rowTexts(totalTable)).toEqual([
      ['Federal tax revenue', '−$6.0bn', '−$5.2bn', '+$800.0m'],
      ['State tax revenue', '$0.0', '$0.0', 'No change'],
      ['Benefit spending', '$0.0', '$0.0', 'No change'],
      ['Budgetary impact', '−$6.0bn', '−$5.2bn', '+$800.0m'],
    ]);
  });

  test('given the Run history opened then it reads each other succeeded run once, and checking boxes reads nothing more', async () => {
    // Given
    const user = userEvent.setup();
    const fetchStub = stubReads(V2_ECONOMY_REPORT_ID, { [NEWER_RUN_ID]: () => newerReport() });

    // When: the tab's content is drawn, with a failed run beside the shown and a newer one
    renderHistory({
      runs: [newerRun(), newerRun({ id: FAILED_RUN_ID, status: 'failed' }), v2EconomyRun()],
    });
    await figures(2);

    // Then: only the newer run is read; the shown run is the page's own read
    const reads = () => requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID));
    expect(reads().map((url) => url.searchParams.get('run_id'))).toEqual([NEWER_RUN_ID]);
    expect(reads().map((url) => url.searchParams.get('run_id'))).not.toContain(V2_REPORT_RUN_ID);

    // When
    const boxes = within(historyTable()).getAllByRole('checkbox');
    await user.click(boxes[0]);
    await user.click(boxes[1]);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(boxes[1]);

    // Then
    expect(reads()).toHaveLength(1);
    expect(requestsSent(fetchStub).every((request) => request.startsWith('GET '))).toBe(true);
  });

  test("given a current-law-only report's runs then each row gives its total household net income, and two checked runs compare the Overview's current-law figures", async () => {
    // Given: current law against itself, whose Overview is its current-law figures
    const user = userEvent.setup();
    stubReads(V2_ECONOMY_REPORT_ID, { [NEWER_RUN_ID]: () => newerReport(withNetIncome(17.9e12)) });
    renderHistory({
      report: shownReport(withNetIncome(17420807390172.06)),
      runs: [newerRun(), v2EconomyRun()],
      currentLawOnly: true,
    });
    expect(
      within(historyTable())
        .getAllByRole('columnheader')
        .map((heading) => heading.textContent)
    ).toEqual(['Run', 'Total household net income', 'Compare versions']);
    expect(await figures(2)).toEqual([
      '$17.9tn total household net income',
      '$17.4tn total household net income',
    ]);

    // When
    for (const box of within(historyTable()).getAllByRole('checkbox')) {
      await user.click(box);
    }

    // Then
    const currentLaw = within(screen.getByRole('region', { name: 'Current law' })).getByRole(
      'table'
    );
    const netIncomeRow = within(currentLaw)
      .getAllByRole('row')
      .map((row) => Array.from(row.querySelectorAll('th, td')).map((cell) => cell.textContent))
      .find(([name]) => name === 'Total household net income');
    expect(netIncomeRow).toEqual([
      'Total household net income',
      '$17,420,807,390,172',
      '$17,900,000,000,000',
      '+$479,192,609,828',
    ]);
    expect(screen.queryByRole('region', { name: 'Budgetary impact' })).not.toBeInTheDocument();
  });

  test('given a run read once then returning to the browser tab a minute later reads it no more', async () => {
    // Given
    const fetchStub = stubReads(V2_ECONOMY_REPORT_ID, { [NEWER_RUN_ID]: () => newerReport() });
    renderHistory({ runs: [newerRun(), v2EconomyRun()] });
    await figures(2);

    // When
    await returnToWindowLater(A_MINUTE_LATER_MS);

    // Then: a succeeded run's result doesn't change
    expect(requestsTo(fetchStub, reportPath(V2_ECONOMY_REPORT_ID))).toHaveLength(1);
  });
});

/**
 * A three-year window, a later run of the one the fixtures finish, whose
 * total is `total`: 2026 as before, the rest of the change in 2027 and 2028.
 */
function newerWindowReport(
  total: number,
  runId = NEWER_RUN_ID,
  day = NEWER_DATE.slice(0, 10)
): V2BudgetWindowReportItem {
  const finished = v2FinishedBudgetWindowReport();
  const at = `${day}T12:00:00Z`;
  const later = total + 1e9;
  const annualImpacts = [
    v2BudgetWindowYearResult(2026, -1e9),
    v2BudgetWindowYearResult(2027, later / 2),
    v2BudgetWindowYearResult(2028, later / 2),
  ];
  if (total === -5.2e9) {
    annualImpacts[1] = v2BudgetWindowYearResult(2027, -1.5e9);
    annualImpacts[2] = v2BudgetWindowYearResult(2028, -2.7e9);
  }
  const { spm_provenance: _provenance, ...totals } = v2BudgetWindowYearResult(0, total);
  return {
    ...finished,
    run: v2BudgetWindowRun({
      id: runId,
      status: 'succeeded',
      ...(runId === NEWER_RUN_ID ? NEWER_VERSIONS : { policyengine_version: '4.19.0' }),
      created_at: at,
      started_at: at,
      completed_at: at,
      years: annualImpacts.map((impact) => v2BudgetWindowYear(Number(impact.year))),
    }),
    result: { ...finished.result!, annualImpacts, totals: { ...totals, year: 'Total' } },
  };
}
