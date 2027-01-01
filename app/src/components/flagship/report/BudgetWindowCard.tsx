import { useContext } from 'react';
import type { BudgetWindowYear } from '@/api/budgetWindow';
import { ReportFigure } from '@/components/flagship/report/ReportChartCard';
import { ReportTableScroll, useReportTableStyles } from '@/components/flagship/report/ReportTable';
import RunProgress from '@/components/flagship/report/RunProgress';
import ShareChartButton from '@/components/flagship/report/ShareChartButton';
import { ErrorState } from '@/components/flagship/states';
import { Group, Stack, Text, Title } from '@/components/ui';
import { ReportLookContext } from '@/contexts/ReportLookContext';
import { useSharedChart } from '@/contexts/SharedChartContext';
import { colors, spacing, typography } from '@/designTokens';
import { useBudgetWindow } from '@/hooks/useBudgetWindow';
import { formatCurrencyAbbr } from '@/utils/formatters';

/**
 * Below this a figure reads as nothing: the federal figure is the total
 * less the state's, and subtracting two large sums leaves a few dollars
 * of rounding where a state bill changes no federal revenue.
 */
const NEGLIGIBLE = 1000;
/** A typical 10-year window, for the bar until the API's progress arrives. */
const EXPECTED_MS = 20 * 60 * 1000;

interface BudgetWindowCardProps {
  countryId: string;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  /** The report's population, e.g. "state/de"; the whole country when absent. */
  region?: string;
  /** The years the report scores, chosen in Build or in the report's Modify reform panel. */
  window: { startYear: number; windowSize: number };
}

const headerCell: React.CSSProperties = {
  padding: `0 ${spacing.md} ${spacing.sm}`,
  textAlign: 'right',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  whiteSpace: 'nowrap',
};

const bodyCell: React.CSSProperties = {
  padding: `${spacing.sm} ${spacing.md}`,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
};

/** A column of the budget window's table: its name and the figure of each row it reads. */
export interface BudgetWindowColumn {
  label: string;
  value: (row: BudgetWindowYear) => number;
}

/**
 * The budget window's columns: a state column only where a state figure
 * exists (a state run, or a federal reform that moves state revenue too),
 * then benefit spending and the budgetary impact.
 */
export function budgetWindowColumns(
  countryId: string,
  region: string | undefined,
  rows: readonly BudgetWindowYear[]
): BudgetWindowColumn[] {
  const showState =
    countryId === 'us' &&
    (!!region?.startsWith('state/') ||
      rows.some((row) => Math.abs(row.stateTaxRevenueImpact) >= NEGLIGIBLE));
  return [
    showState
      ? { label: 'Federal tax revenue', value: (row) => row.federalTaxRevenueImpact }
      : { label: 'Tax revenue', value: (row) => row.taxRevenueImpact },
    ...(showState
      ? [
          {
            label: 'State tax revenue',
            value: (row: BudgetWindowYear) => row.stateTaxRevenueImpact,
          },
        ]
      : []),
    { label: 'Benefit spending', value: (row) => row.benefitSpendingImpact },
    { label: 'Budgetary impact', value: (row) => row.budgetaryImpact },
  ];
}

/** "Scoring 2026, 2027 (0 of 10 complete)..." reads without its trailing dots. */
const progressDetail = (message?: string | null) =>
  message ? message.replace(/[.…]+$/, '') : undefined;

/**
 * The reform's budget over several years: the same reform and baseline
 * scored for each year of the report's window, with the window's total.
 * The window is the report's own — chosen with the run, or in the
 * Modify reform panel — so this section only shows it.
 */
export default function BudgetWindowCard({
  countryId,
  reformPolicyId,
  baselinePolicyId,
  region,
  window,
}: BudgetWindowCardProps) {
  const { look } = useContext(ReportLookContext);
  const { ref: linkedCardRef } = useSharedChart('budget_by_year');
  const tableStyles = useReportTableStyles();
  const requested = { region: region ?? countryId, ...window };
  const budget = useBudgetWindow(countryId, reformPolicyId, baselinePolicyId, requested, {
    enabled: true,
  });
  const data = budget.data;
  const computing = (budget.isFetching || data?.status === 'computing') && !data?.result;
  const failed = !computing && (budget.isError || data?.status === 'error');
  const result = data?.status === 'ok' ? data.result : null;

  const money = (value: number) => {
    if (!Number.isFinite(value)) {
      return '—';
    }
    if (Math.abs(value) < NEGLIGIBLE) {
      return countryId === 'uk' ? '£0' : '$0';
    }
    const text = formatCurrencyAbbr(Math.abs(value), countryId as 'us' | 'uk', {
      maximumFractionDigits: 1,
    });
    return value > 0 ? `+${text}` : value < 0 ? `−${text}` : text;
  };

  const rows = result ? [...result.annualImpacts, result.totals] : [];
  const columns = budgetWindowColumns(countryId, region, rows);

  const lastYear = (params: { startYear: number; windowSize: number }) =>
    params.startYear + params.windowSize - 1;

  /** The table of the years and the total; only once the window's result is in. */
  const budgetTable = () => (
    <table
      style={tableStyles.table({
        width: '100%',
        borderCollapse: 'collapse',
        fontSize: typography.fontSize.sm,
        fontFamily: typography.fontFamily.primary,
      })}
    >
      <thead>
        <tr>
          <th
            scope="col"
            style={tableStyles.head({ ...headerCell, textAlign: 'left', paddingLeft: 0 })}
          >
            Year
          </th>
          {columns.map((column) => (
            <th key={column.label} scope="col" style={tableStyles.head(headerCell)}>
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => {
          const total = index === rows.length - 1;
          return (
            <tr
              key={String(row.year)}
              style={{
                ...tableStyles.row(index, {
                  borderTop: `1px solid ${total ? colors.border.medium : colors.border.light}`,
                }),
                fontWeight: total ? typography.fontWeight.semibold : undefined,
              }}
            >
              <th
                scope="row"
                style={{
                  ...tableStyles.rowName({
                    ...bodyCell,
                    textAlign: 'left',
                    paddingLeft: 0,
                  }),
                  fontWeight: total ? typography.fontWeight.semibold : typography.fontWeight.normal,
                }}
              >
                {total ? 'Total' : String(row.year)}
              </th>
              {columns.map((column) => (
                <td key={column.label} style={tableStyles.cell(bodyCell)}>
                  {money(column.value(row))}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  const budgetNote = (
    <Text
      style={{
        margin: `${spacing.sm} 0 0`,
        fontSize: typography.fontSize.xs,
        color: colors.text.secondary,
      }}
    >
      Budgetary impact is the change in tax revenue less the change in benefit spending. A negative
      value is a cost to the government.
    </Text>
  );
  const introduction = (
    <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
      The budgetary impact in each year from {window.startYear} to {lastYear(window)}, and the
      total.
    </Text>
  );
  const body = (
    <>
      {computing && (
        <RunProgress
          title={`Calculating the ${requested.startYear}–${lastYear(requested)} budget`}
          progress={typeof data?.progress === 'number' ? data.progress : undefined}
          detail={progressDetail(data?.message)}
          expectedMs={EXPECTED_MS}
        />
      )}

      {failed && (
        <ErrorState
          compact
          title="The budget window could not be calculated"
          // The latest request's failure, else the window's own error.
          description={budget.error?.message || data?.error}
          onRetry={() => budget.refetch()}
        />
      )}

      {result &&
        (look === 'article' ? (
          <div>
            <ReportTableScroll>{budgetTable()}</ReportTableScroll>
            {budgetNote}
          </div>
        ) : (
          // As on app v3's page before: the note scrolls with a table too wide for the card.
          <div style={{ overflowX: 'auto' }}>
            {budgetTable()}
            {look === 'app' && budgetNote}
          </div>
        ))}
    </>
  );

  if (look !== 'app') {
    return (
      <ReportFigure title="Budget window">
        {look === 'article' && introduction}
        {body}
      </ReportFigure>
    );
  }
  return (
    <section
      ref={linkedCardRef}
      aria-labelledby="budget-window-heading"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.md,
        padding: spacing.lg,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.container,
        background: colors.background.primary,
      }}
    >
      <Stack style={{ gap: spacing.xs }}>
        <Group justify="space-between" align="center" wrap="nowrap">
          <Title id="budget-window-heading" order={3} style={{ margin: 0 }}>
            Budget window
          </Title>
          {result && <ShareChartButton card="budget_by_year" positions={[]} />}
        </Group>
        {introduction}
      </Stack>
      {body}
    </section>
  );
}
