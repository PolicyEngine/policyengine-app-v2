import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import { ReportTableScroll, useReportTableStyles } from '@/components/flagship/report/ReportTable';
import { gainAndLossShares, peopleShareText } from '@/components/flagship/ReportContents';
import { ErrorState } from '@/components/flagship/states';
import { Button, Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useBudgetWindow } from '@/hooks/useBudgetWindow';
import { reportYearLabel, reportYearSpanLabel } from '@/libs/flagship/draftLabels';
import { povertyFigureWords } from '@/libs/flagship/povertyMeasures';
import { currencySymbol, formatCurrencyAbbr } from '@/utils/formatters';
import type { YearStatus } from './ReportYearSwitcher';

/** A signed relative change, "−2.1%", or "No change". */
function relativeChange(values?: { baseline: number; reform: number }): string {
  if (!values || !Number.isFinite(values.baseline) || !Number.isFinite(values.reform)) {
    return '—';
  }
  if (values.reform === values.baseline) {
    return 'No change';
  }
  if (values.baseline === 0) {
    return 'n/a';
  }
  const change = ((values.reform - values.baseline) / values.baseline) * 100;
  const magnitude = Math.abs(change);
  return `${change < 0 ? '−' : '+'}${magnitude < 0.1 ? '<0.1' : magnitude.toFixed(1)}%`;
}

function money(value: number, countryId: string): string {
  if (!Number.isFinite(value)) {
    return '—';
  }
  if (Math.abs(value) < 1000) {
    return `${currencySymbol(countryId as 'us')}0`;
  }
  const amount = formatCurrencyAbbr(Math.abs(value), countryId as 'us', {
    maximumFractionDigits: 1,
  });
  return `${value < 0 ? '−' : '+'}${amount}`;
}

interface Row {
  label: string;
  /** What the figure means, under its label. */
  note?: string;
  cell: (output: SocietyWideReportOutput) => string;
}

/** On a published report's page, a table of more years than this has smaller type, so that its total stays in view. */
const YEARS_IN_FULL_SIZE = 7;

/** The table's rows under the budget, named as the report's country has them. */
function rowsFor(countryId: string): Row[] {
  const poverty = povertyFigureWords(countryId);
  return [
    // Both shares, each in its own row: a year's headline shows the larger, which
    // can be those gaining in one year and those losing in the next.
    {
      label: 'People gaining income',
      cell: (o) => peopleShareText(gainAndLossShares(o).gains),
    },
    {
      label: 'People losing income',
      cell: (o) => peopleShareText(gainAndLossShares(o).losses),
    },
    {
      label: poverty.everyone,
      note: poverty.rowNote,
      cell: (o) => relativeChange(o.poverty.poverty.all),
    },
    {
      label: poverty.children,
      note: poverty.rowNote,
      cell: (o) => relativeChange(o.poverty.poverty.child),
    },
    {
      label: 'Inequality (Gini)',
      note: poverty.changeNote,
      cell: (o) => relativeChange(o.inequality?.gini),
    },
  ];
}

/**
 * A budget window's report, all its years at once. The budget adds up
 * across years, so it has a total; the rest — who gains and who loses,
 * poverty, inequality — are rates within a year, which do not add up, so
 * each year shows its own. A year's figures fill in once its results are in.
 */
export default function AllYearsView({
  countryId,
  reformPolicyId,
  baselinePolicyId,
  region,
  years,
  outputs,
  statusByYear,
  onCalculateAll,
}: {
  countryId: string;
  reformPolicyId?: string;
  baselinePolicyId?: string;
  region?: string;
  years: string[];
  outputs: Record<string, SocietyWideReportOutput | null>;
  statusByYear: Record<string, YearStatus>;
  /** Asks for the years not run; absent where every year runs with the report (an API v2 budget window). */
  onCalculateAll?: () => void;
}) {
  const tableStyles = useReportTableStyles({ manyColumns: years.length > YEARS_IN_FULL_SIZE });
  const window = useBudgetWindow(
    countryId,
    reformPolicyId,
    baselinePolicyId,
    { region: region || countryId, startYear: Number(years[0]), windowSize: years.length },
    { enabled: true }
  );
  const budget = window.data?.status === 'ok' ? window.data.result : null;
  const budgetFor = (year: string) =>
    budget?.annualImpacts.find((impact) => String(impact.year) === year)?.budgetaryImpact;
  // As the Budget window card has it: a window being requested again is
  // calculating, and one that failed shows its error with a retry.
  const budgetFailed =
    !budget && !window.isFetching && (window.isError || window.data?.status === 'error');
  const budgetPending = !budget && !budgetFailed;
  const notRun = years.filter((year) => statusByYear[year] === 'not-run');
  const span = reportYearSpanLabel(years[0], years[years.length - 1], countryId);

  const pendingCell = (year: string) =>
    statusByYear[year] === 'computing'
      ? 'Calculating…'
      : statusByYear[year] === 'error'
        ? 'Failed'
        : '—';

  const cellStyle: React.CSSProperties = {
    padding: `${spacing.sm} ${spacing.md}`,
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
    borderTop: `1px solid ${colors.border.light}`,
  };
  const labelStyle: React.CSSProperties = {
    ...cellStyle,
    textAlign: 'left',
    whiteSpace: 'normal',
    color: colors.text.primary,
    fontWeight: typography.fontWeight.medium,
  };

  return (
    <section
      aria-label={`All years, ${span}`}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: spacing.sm,
        }}
      >
        <div>
          <Text
            style={{ margin: 0, fontSize: typography.fontSize.xs, color: colors.text.secondary }}
          >
            Budgetary impact, {span}
          </Text>
          {budgetFailed ? (
            <ErrorState
              compact
              title="The budget window could not be calculated"
              // The latest request's failure, else the window's own error.
              description={window.error?.message || window.data?.error}
              onRetry={() => window.refetch()}
            />
          ) : (
            <Text
              style={{
                margin: 0,
                fontSize: typography.fontSize['2xl'],
                fontWeight: typography.fontWeight.semibold,
                fontVariantNumeric: 'tabular-nums',
                color: colors.text.primary,
              }}
            >
              {budget ? money(budget.totals.budgetaryImpact, countryId) : 'Calculating…'}
            </Text>
          )}
        </div>
        {notRun.length > 0 && onCalculateAll && (
          <Button size="sm" variant="outline" onClick={onCalculateAll}>
            Calculate{' '}
            {notRun.length === 1
              ? reportYearLabel(notRun[0], countryId)
              : `the other ${notRun.length} years`}
          </Button>
        )}
      </div>

      <ReportTableScroll
        className="tw:overflow-x-auto"
        style={{
          border: `1px solid ${colors.border.light}`,
          borderRadius: 12,
          background: colors.background.primary,
        }}
      >
        <table
          style={tableStyles.table({
            width: '100%',
            borderCollapse: 'collapse',
            fontSize: typography.fontSize.sm,
          })}
        >
          <thead>
            <tr>
              <th
                scope="col"
                style={tableStyles.head({
                  ...labelStyle,
                  borderTop: 'none',
                  color: colors.text.secondary,
                  fontWeight: typography.fontWeight.medium,
                })}
              >
                <span className="tw:sr-only">Measure</span>
              </th>
              {years.map((year) => (
                <th
                  key={year}
                  scope="col"
                  style={tableStyles.head({
                    ...cellStyle,
                    borderTop: 'none',
                    color: colors.text.secondary,
                    fontWeight: typography.fontWeight.medium,
                  })}
                >
                  {reportYearLabel(year, countryId)}
                </th>
              ))}
              <th
                scope="col"
                style={tableStyles.head({
                  ...cellStyle,
                  borderTop: 'none',
                  color: colors.text.secondary,
                  fontWeight: typography.fontWeight.medium,
                })}
              >
                Total
              </th>
            </tr>
          </thead>
          <tbody>
            <tr style={tableStyles.row(0)}>
              <th scope="row" style={tableStyles.rowName(labelStyle)}>
                Budgetary impact
              </th>
              {years.map((year) => {
                const value = budgetFor(year);
                return (
                  <td key={year} style={tableStyles.cell(cellStyle)}>
                    {typeof value === 'number'
                      ? money(value, countryId)
                      : budgetPending
                        ? 'Calculating…'
                        : '—'}
                  </td>
                );
              })}
              <td
                style={{
                  ...tableStyles.cell(cellStyle),
                  fontWeight: typography.fontWeight.semibold,
                }}
              >
                {budget ? money(budget.totals.budgetaryImpact, countryId) : '—'}
              </td>
            </tr>
            {rowsFor(countryId).map((row, index) => (
              <tr key={row.label} style={tableStyles.row(index + 1)}>
                <th scope="row" style={tableStyles.rowName(labelStyle)}>
                  {row.label}
                  {row.note && (
                    <span
                      style={{
                        display: 'block',
                        fontSize: typography.fontSize.xs,
                        fontWeight: typography.fontWeight.normal,
                        color: colors.text.secondary,
                      }}
                    >
                      {row.note}
                    </span>
                  )}
                </th>
                {years.map((year) => {
                  const output = outputs[year];
                  return (
                    <td
                      key={year}
                      style={{
                        ...tableStyles.cell(cellStyle),
                        color: output ? colors.text.primary : colors.text.secondary,
                      }}
                    >
                      {output ? row.cell(output) : pendingCell(year)}
                    </td>
                  );
                })}
                <td
                  style={{ ...tableStyles.cell(cellStyle), color: colors.text.tertiary }}
                  title="Rates within a year do not add up across years"
                >
                  —
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ReportTableScroll>
    </section>
  );
}
