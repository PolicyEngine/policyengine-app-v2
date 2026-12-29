import { useEffect, useMemo, useRef, useState } from 'react';
import { IconTable } from '@tabler/icons-react';
import DisclosureButton from '@/components/flagship/DisclosureButton';
import PastValuesChart from '@/components/flagship/reform/PastValuesChart';
import { useReportTableStyles } from '@/components/flagship/report/ReportTable';
import { colors, spacing, typography } from '@/designTokens';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { ValueIntervalCollection, type ValueInterval } from '@/types/subIngredients/valueInterval';

/** A parameter with an indexed value, and its value in each year. */
export interface IndexedParameter {
  path: string;
  /** Its name, as the table of changes has it, or its place where another has the same name. */
  label: string;
  metadata: ParameterMetadata;
  /** The law the policies change, by date; none where it is not known. */
  law?: ValueIntervalCollection;
  /** Each policy that sets it: its dated values, year by year, under its heading. */
  policies: Array<{ heading: string; values: ValueInterval[] }>;
  /** Its values as text, a row for each year: the year, current law, then each of `headings`. */
  yearRows: () => Array<{ year: string; values: string[] }>;
}

/** How tall the yearly values are before they scroll: about ten rows. */
const YEARS_HEIGHT = 340;
/** How wide a column of yearly values gets: near enough to the next to read across. */
const YEARS_COLUMN_WIDTH = 180;

const yearCell: React.CSSProperties = {
  padding: `${spacing.xs} ${spacing.md} ${spacing.xs} 0`,
  textAlign: 'left',
  fontWeight: typography.fontWeight.normal,
  whiteSpace: 'nowrap',
};

const amountCell: React.CSSProperties = {
  ...yearCell,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
};

/** A parameter's value in each year, a column for current law and one for each policy. */
function YearlyValues({
  parameter,
  headings,
}: {
  parameter: IndexedParameter;
  headings: string[];
}) {
  const tableStyles = useReportTableStyles();
  const headCell: React.CSSProperties = {
    position: 'sticky',
    top: 0,
    background: colors.background.primary,
    fontSize: typography.fontSize.xs,
    fontWeight: typography.fontWeight.medium,
    color: colors.text.secondary,
  };
  return (
    <div
      role="region"
      aria-label={`Values by year of ${parameter.label}`}
      // It scrolls, so the keyboard can reach it.
      // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      style={{
        maxHeight: YEARS_HEIGHT,
        maxWidth: YEARS_COLUMN_WIDTH * (1 + headings.length),
        overflow: 'auto',
      }}
    >
      <table
        aria-label={`Values by year: ${parameter.label}`}
        style={tableStyles.table({
          width: '100%',
          borderCollapse: 'separate',
          borderSpacing: 0,
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.primary,
        })}
      >
        <thead>
          <tr>
            {['Year', ...headings].map((heading, index) => (
              <th
                key={index}
                scope="col"
                style={tableStyles.head({ ...(index === 0 ? yearCell : amountCell), ...headCell })}
              >
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {parameter.yearRows().map(({ year, values }, rowIndex) => (
            <tr key={year} style={tableStyles.row(rowIndex, { backgroundColor: 'transparent' })}>
              <th scope="row" style={tableStyles.rowName(yearCell)}>
                {year}
              </th>
              {values.map((value, index) => (
                <td
                  key={index}
                  style={{
                    ...tableStyles.cell(amountCell),
                    color: index === 0 ? colors.text.secondary : colors.text.primary,
                  }}
                >
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A parameter's chart: current law's values, and each policy's over them. */
function IndexedChart({
  parameter,
  lawHeading,
}: {
  parameter: IndexedParameter;
  lawHeading: string;
}) {
  const lines = useMemo(() => {
    const { law, policies } = parameter;
    return [
      ...(law ? [{ label: lawHeading, values: law }] : []),
      ...policies.map(({ heading, values }) => {
        // Outside its own dates a policy leaves current law.
        const collection = new ValueIntervalCollection(law);
        values
          // A collection takes no value of a single day, which a chart of years can't show.
          .filter(({ startDate, endDate }) => startDate < endDate)
          .forEach((interval) => collection.addInterval(interval));
        return { label: heading, values: collection };
      }),
    ];
  }, [parameter, lawHeading]);
  const [first, ...rest] = lines;
  const last = rest.at(-1);
  const between = rest.length > 1 ? rest[0] : undefined;
  return (
    <PastValuesChart
      param={parameter.metadata}
      baseValues={first.values}
      baselineLabel={first.label}
      reformValues={last?.values}
      reformLabel={last?.label ?? ''}
      compared={between}
    />
  );
}

/**
 * Under a table of changes, how a parameter's indexed values grow: a chart
 * over time, with a table of each year's value to open under it. An index in
 * the table (`IndexedTo`) opens it.
 */
export default function IndexedValues({
  parameter,
  headings,
  named,
}: {
  parameter: IndexedParameter;
  /** The value columns' headings, current law's first. */
  headings: string[];
  /** Whether to name the parameter: the table has other parameters too. */
  named: boolean;
}) {
  const [yearsOpen, setYearsOpen] = useState(false);
  const shown = useRef<HTMLDivElement>(null);
  // The index clicked can be rows above it, in a long table.
  useEffect(() => {
    shown.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [parameter.path]);
  return (
    <div
      ref={shown}
      role="region"
      aria-label={`Indexed values of ${parameter.label}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      {named && (
        <span
          style={{
            fontSize: typography.fontSize.sm,
            fontWeight: typography.fontWeight.medium,
            color: colors.text.primary,
          }}
        >
          {parameter.label}
        </span>
      )}
      <IndexedChart parameter={parameter} lawHeading={headings[0]} />
      <DisclosureButton
        open={yearsOpen}
        onToggle={() => setYearsOpen((open) => !open)}
        icon={<IconTable />}
      >
        values by year
      </DisclosureButton>
      {yearsOpen && <YearlyValues parameter={parameter} headings={headings} />}
    </div>
  );
}
