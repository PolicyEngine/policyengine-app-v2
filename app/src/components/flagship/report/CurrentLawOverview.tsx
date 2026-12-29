import type { ReactNode } from 'react';
import { IconHomeDollar, IconReceipt2, IconScale, IconUsers } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import type { SocietyWideReportOutput } from '@/api/societyWideCalculation';
import {
  isBenefit,
  isRepeatedRow,
  type ProgramBudgetItem,
} from '@/components/flagship/report/charts/BudgetaryImpactByProgramSubPage';
import { POVERTY_AGE_GROUPS } from '@/components/flagship/report/charts/povertyAgeGroups';
import { money } from '@/components/flagship/report/household/householdMoney';
import ReportCard from '@/components/flagship/report/ReportCard';
import ReportSectionCard from '@/components/flagship/report/ReportSectionCard';
import {
  GroupedTable,
  GroupedTableGroup,
  GroupedTableRow,
} from '@/components/flagship/report/ReportTable';
import ReportHeadlineNumbers from '@/components/flagship/ReportHeadlineNumbers';
import V3VariablesGate from '@/components/flagship/V3VariablesGate';
import type { CountryId } from '@/libs/countries';
import { reportYearLabel } from '@/libs/flagship/draftLabels';
import type { RootState } from '@/store';
import { formatCurrencyAbbr, formatNumberAbbr, formatPercent } from '@/utils/formatters';
import { capitalizeFirst } from '@/utils/parameterLabels';

/** What a figure the results don't have shows. */
const MISSING = '—';

/** A figure's values on both sides, of which only current law's (the baseline's) is read. */
type Figure = { baseline?: number | null } | null | undefined;

/** People's poverty rates by group: every group the results name, or none of them. */
type PovertyRates = Record<string, Figure> | null | undefined;

const isNumber = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function shown(value: number | null | undefined, format: (value: number) => string): string {
  return isNumber(value) ? format(value) : MISSING;
}

/** How the poverty rates are measured. */
const POVERTY_MEASURES: Partial<Record<CountryId, string>> = {
  uk: 'before housing costs',
  us: 'Supplemental Poverty Measure',
};

/**
 * What the results' `poverty` and `deep_poverty` are. API v2 answers the
 * UK's relative poverty as the first, and its absolute poverty as the second.
 */
const POVERTY_COLUMNS = ['Poverty rate', 'Deep poverty rate'];
const UK_POVERTY_COLUMNS = ['Relative poverty rate', 'Absolute poverty rate'];

/** Everyone first, then each age group. */
const AGE_ROWS = [
  ...POVERTY_AGE_GROUPS.filter(({ key }) => key === 'all'),
  ...POVERTY_AGE_GROUPS.filter(({ key }) => key !== 'all'),
];
const SEX_ROWS = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
];
const RACE_ROWS = [
  { key: 'white', label: 'White (non-Hispanic)' },
  { key: 'black', label: 'Black (non-Hispanic)' },
  { key: 'hispanic', label: 'Hispanic' },
  { key: 'other', label: 'Other' },
];

interface TableGroup {
  label: string;
  rows: { key: string; name: string; values: string[] }[];
}

/** One card with a table whose rows come in boxed groups, each value column under the same heading. */
function FiguresTable({
  label,
  columns,
  groups,
}: {
  label: string;
  columns: ReactNode[];
  groups: TableGroup[];
}) {
  return (
    <GroupedTable label={label}>
      {groups.map((group, groupIndex) => (
        <GroupedTableGroup
          key={group.label}
          label={group.label}
          columns={columns.map((heading) => ({ heading }))}
          isFirst={groupIndex === 0}
        >
          {group.rows.map(({ key, name, values }, index) => (
            <GroupedTableRow
              key={key}
              index={index}
              name={name}
              values={values.map((text) => ({ text }))}
            />
          ))}
        </GroupedTableGroup>
      ))}
    </GroupedTable>
  );
}

/** Each tax's and each benefit's total, by the name the model gives it. */
function ProgramTotals({
  detailedBudget,
  countryId,
  yearLabel,
}: {
  detailedBudget: Record<string, ProgramBudgetItem>;
  countryId: CountryId;
  yearLabel: string;
}) {
  const variables = useSelector((state: RootState) => state.metadata.variables);
  const programs = Object.entries(detailedBudget).filter(
    ([key, values]) => !!values && !isRepeatedRow(key, detailedBudget)
  );
  const programName = (key: string): string => {
    const label = variables?.[key]?.label;
    return label ? capitalizeFirst(label) : key;
  };
  const rowsOf = (listed: typeof programs): TableGroup['rows'] =>
    listed.map(([key, values]) => ({
      key,
      name: programName(key),
      values: [
        shown(values.baseline, (total) =>
          formatCurrencyAbbr(total, countryId, { maximumFractionDigits: 1 })
        ),
      ],
    }));
  const groups = [
    { label: 'Taxes', rows: rowsOf(programs.filter((program) => !isBenefit(...program))) },
    { label: 'Benefits', rows: rowsOf(programs.filter((program) => isBenefit(...program))) },
  ].filter(({ rows }) => rows.length > 0);
  return <FiguresTable label="Taxes and benefits" columns={[yearLabel]} groups={groups} />;
}

/**
 * The Overview of a society-wide report of current law alone: what current
 * law comes to, in place of a reform's changes. Both sides of such a report
 * are the same simulation, so its figures are the baseline's: households and
 * their net income, each tax's and benefit's total, poverty and inequality.
 */
export default function CurrentLawOverview({
  output,
  countryId,
  year,
  onOpenValidation,
}: {
  output: SocietyWideReportOutput;
  countryId: CountryId;
  year: string;
  /** Opens the report's "Validation" tab. */
  onOpenValidation: () => void;
}) {
  const yearLabel = reportYearLabel(year, countryId);
  const { households, baseline_net_income: netIncome } = output.budget;
  const averageNetIncome =
    isNumber(netIncome) && isNumber(households) && households > 0 ? netIncome / households : null;
  const detailedBudget = output.detailed_budget as Record<string, ProgramBudgetItem> | null;

  const percent = (rate: number) =>
    formatPercent(rate, countryId, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const povertyRows = (
    rows: { key: string; label: string }[],
    poverty: PovertyRates,
    deepPoverty: PovertyRates
  ): TableGroup['rows'] =>
    rows.map(({ key, label }) => ({
      key,
      name: label,
      values: [poverty, deepPoverty].map((rates) => shown(rates?.[key]?.baseline, percent)),
    }));
  const byGender = output.poverty_by_gender;
  const byRace = output.poverty_by_race;
  const { gini, top_10_pct_share: topTenth, top_1_pct_share: topHundredth } = output.inequality;
  const povertyMeasure = POVERTY_MEASURES[countryId];

  return (
    <>
      <ReportSectionCard
        title="Household net income"
        icon={IconUsers}
        action="Review validation"
        lead
        onOpen={onOpenValidation}
      >
        <ReportHeadlineNumbers
          metrics={[
            {
              label: 'Households',
              value: shown(households, (count) =>
                formatNumberAbbr(count, countryId, {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })
              ),
            },
            {
              label: 'Total household net income',
              value: shown(netIncome, (total) =>
                formatCurrencyAbbr(total, countryId, { maximumFractionDigits: 1 })
              ),
            },
            {
              label: 'Average household net income',
              value: shown(averageNetIncome, (average) => money(average, countryId)),
            },
          ]}
        />
      </ReportSectionCard>
      {detailedBudget && Object.keys(detailedBudget).length > 0 && (
        <ReportCard title="Taxes and benefits" icon={IconReceipt2}>
          {/* Program names are variable labels, which load in the background. */}
          <V3VariablesGate label={`Loading ${countryId === 'uk' ? 'programme' : 'program'} names`}>
            <ProgramTotals
              detailedBudget={detailedBudget}
              countryId={countryId}
              yearLabel={yearLabel}
            />
          </V3VariablesGate>
        </ReportCard>
      )}
      <ReportCard
        title={povertyMeasure ? `Poverty · ${povertyMeasure}` : 'Poverty'}
        icon={IconHomeDollar}
      >
        <FiguresTable
          label="Poverty"
          // The headings may wrap, so that both rates fit on a phone.
          columns={(countryId === 'uk' ? UK_POVERTY_COLUMNS : POVERTY_COLUMNS).map((heading) => (
            <span key={heading} style={{ whiteSpace: 'normal' }}>
              {heading}
            </span>
          ))}
          groups={[
            {
              label: 'By age',
              rows: povertyRows(AGE_ROWS, output.poverty.poverty, output.poverty.deep_poverty),
            },
            {
              label: 'By gender',
              rows: povertyRows(SEX_ROWS, byGender?.poverty, byGender?.deep_poverty),
            },
            // Only the US's results have poverty by race, and no deep poverty by race.
            ...(byRace
              ? [{ label: 'By race', rows: povertyRows(RACE_ROWS, byRace.poverty, null) }]
              : []),
          ]}
        />
      </ReportCard>
      <ReportCard title="Inequality" icon={IconScale}>
        <FiguresTable
          label="Inequality"
          columns={[yearLabel]}
          groups={[
            {
              label: 'Net income',
              rows: [
                {
                  key: 'gini',
                  name: 'Gini index',
                  values: [shown(gini?.baseline, (index) => index.toFixed(3))],
                },
                {
                  key: 'top_10_pct_share',
                  name: 'Top 10% share',
                  values: [shown(topTenth?.baseline, percent)],
                },
                {
                  key: 'top_1_pct_share',
                  name: 'Top 1% share',
                  values: [shown(topHundredth?.baseline, percent)],
                },
              ],
            },
          ]}
        />
      </ReportCard>
    </>
  );
}
