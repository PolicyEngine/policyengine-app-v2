import { useMemo, useState } from 'react';
import { IconChartLine, IconTable } from '@tabler/icons-react';
import DisclosureButton from '@/components/flagship/DisclosureButton';
import PastValuesChart from '@/components/flagship/reform/PastValuesChart';
import { useReportTableStyles } from '@/components/flagship/report/ReportTable';
import ValueChoices from '@/components/flagship/ValueChoices';
import { colors, spacing, typography } from '@/designTokens';
import type { ParameterMetadata } from '@/types/metadata/parameterMetadata';
import { ValueIntervalCollection, type ValueInterval } from '@/types/subIngredients/valueInterval';

/** A parameter with an indexed value, and its value in each year. */
export interface IndexedParameter {
  path: string;
  /** Its name, as the table of changes has it. */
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
 * Under a table of changes that has indexed values: a button that shows how
 * they grow, as a chart over time, with a table of each year's value to open
 * under it. Several indexed parameters are chosen from above the chart.
 */
export default function IndexedValues({
  parameters,
  headings,
}: {
  parameters: IndexedParameter[];
  /** The value columns' headings, current law's first. */
  headings: string[];
}) {
  const [open, setOpen] = useState(false);
  const [yearsOpen, setYearsOpen] = useState(false);
  const [chosenPath, setChosenPath] = useState<string | null>(null);
  const chosen = parameters.find(({ path }) => path === chosenPath) ?? parameters[0];
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: spacing.sm,
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <DisclosureButton
        open={open}
        onToggle={() => setOpen((shown) => !shown)}
        icon={<IconChartLine />}
      >
        indexed values
      </DisclosureButton>
      {open && (
        <>
          {parameters.length > 1 && (
            <ValueChoices
              label="Indexed values of"
              choices={parameters}
              chosen={chosen.path}
              onChoose={setChosenPath}
            />
          )}
          <IndexedChart parameter={chosen} lawHeading={headings[0]} />
          <DisclosureButton
            open={yearsOpen}
            onToggle={() => setYearsOpen((shown) => !shown)}
            icon={<IconTable />}
          >
            values by year
          </DisclosureButton>
          {yearsOpen && <YearlyValues parameter={chosen} headings={headings} />}
        </>
      )}
    </div>
  );
}
