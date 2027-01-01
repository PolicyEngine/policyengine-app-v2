import type { CSSProperties } from 'react';
import type { Icon } from '@tabler/icons-react';
import ReportCard from '@/components/flagship/report/ReportCard';
import { ReportTableScroll, useReportTableStyles } from '@/components/flagship/report/ReportTable';
import { colors, spacing, typography } from '@/designTokens';

/** One figure of a section: its name and its value in the oldest and the newest compared run. */
export interface RunFigureRow {
  name: string;
  oldest: number | null;
  newest: number | null;
  /** Writes the row's values; the section's own way when absent. */
  format?: (value: number) => string;
  /** Writes the row's difference; the section's own way when absent. */
  formatDifference?: (value: number) => string;
  /** The section's total, drawn in bold below a heavier rule. */
  total?: boolean;
}

/** A card of figures, such as a household's net income or a budget window's years. */
export interface RunFigureSection {
  title: string;
  icon: Icon;
  /** The name of the column of figure names, such as "Year"; none when the title says it. */
  namesHeading?: string;
  rows: readonly RunFigureRow[];
  /** Writes a value. */
  format: (value: number) => string;
  /** Writes the difference between two values, signed; `format` when absent. */
  formatDifference?: (value: number) => string;
}

const headCell: CSSProperties = {
  padding: `0 ${spacing.md} ${spacing.sm}`,
  textAlign: 'right',
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  whiteSpace: 'nowrap',
};

const bodyCell: CSSProperties = {
  padding: `${spacing.sm} ${spacing.md}`,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
  whiteSpace: 'nowrap',
};

/** "No change" when the two values read alike; otherwise the difference, in bold. */
function Difference({
  row,
  formatDifference,
}: {
  row: RunFigureRow;
  formatDifference: (value: number) => string;
}) {
  if (row.oldest === null || row.newest === null) {
    return <>—</>;
  }
  const difference = formatDifference(row.newest - row.oldest);
  // Equal to the precision the difference is written in ("$0", "+$0.0m").
  if (!/[1-9]/.test(difference)) {
    return <>No change</>;
  }
  return <strong style={{ fontWeight: typography.fontWeight.semibold }}>{difference}</strong>;
}

/**
 * The figures of the oldest and the newest of the compared runs, one full-width
 * card per section: each a table of the figure's name, the oldest run's value,
 * the newest's (each headed by its run's key) and the difference.
 */
export default function RunFigureCards({
  sections,
  oldestKey,
  newestKey,
}: {
  sections: readonly RunFigureSection[];
  /** "December 16, 2026 · policyengine.py v. 6.25.2": the oldest compared run. */
  oldestKey: string;
  newestKey: string;
}) {
  const tableStyles = useReportTableStyles();
  return (
    <>
      {sections.map((section) => (
        <ReportCard key={section.title} title={section.title} icon={section.icon}>
          <ReportTableScroll>
            <table
              // One set of column widths from the small breakpoint up, so the cards' columns line up.
              className="tw:table-auto tw:sm:table-fixed"
              style={tableStyles.table({
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: typography.fontSize.sm,
                fontFamily: typography.fontFamily.primary,
              })}
            >
              <colgroup>
                <col style={{ width: '30%' }} />
                <col style={{ width: '26%' }} />
                <col style={{ width: '26%' }} />
                <col style={{ width: '18%' }} />
              </colgroup>
              <thead>
                <tr>
                  <th
                    scope="col"
                    style={tableStyles.head({ ...headCell, textAlign: 'left', paddingLeft: 0 })}
                  >
                    {section.namesHeading}
                  </th>
                  {[oldestKey, newestKey, 'Difference'].map((heading) => (
                    <th
                      key={heading}
                      scope="col"
                      // A run's name may take two lines in a narrow card.
                      style={tableStyles.head({ ...headCell, whiteSpace: 'normal' })}
                    >
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {section.rows.map((row, index) => {
                  const format = row.format ?? section.format;
                  const weight = row.total
                    ? typography.fontWeight.semibold
                    : typography.fontWeight.normal;
                  return (
                    <tr
                      key={row.name}
                      style={{
                        ...tableStyles.row(index, {
                          borderTop: `1px solid ${row.total ? colors.border.medium : colors.border.light}`,
                        }),
                        fontWeight: row.total ? typography.fontWeight.semibold : undefined,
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
                          fontWeight: weight,
                        }}
                      >
                        {row.name}
                      </th>
                      {[row.oldest, row.newest].map((value, column) => (
                        <td key={column} style={tableStyles.cell(bodyCell)}>
                          {value === null ? '—' : format(value)}
                        </td>
                      ))}
                      <td style={tableStyles.cell(bodyCell)}>
                        <Difference
                          row={row}
                          formatDifference={
                            row.formatDifference ?? section.formatDifference ?? section.format
                          }
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ReportTableScroll>
        </ReportCard>
      ))}
    </>
  );
}
