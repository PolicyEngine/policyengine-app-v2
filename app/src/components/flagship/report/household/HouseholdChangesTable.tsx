import {
  effectColor,
  money,
  signedMoney,
} from '@/components/flagship/report/household/householdMoney';
import {
  GroupedTable,
  GroupedTableGroup,
  GroupedTableRow,
  NARROW_NEXT_LINE,
  NARROW_ONLY,
} from '@/components/flagship/report/ReportTable';
import VariableInfoTip from '@/components/household/VariableInfoTip';
import { Text } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import type { CountryId } from '@/libs/countries';
import type { FlagshipHouseholdImpact, HouseholdLineChange } from '@/libs/flagship/householdRun';

const COLUMNS = [
  { heading: 'Baseline', wideOnly: true },
  { heading: 'Reform', wideOnly: true },
  {
    heading: (
      <>
        Effect on <span className={NARROW_NEXT_LINE}>net income</span>
      </>
    ),
  },
];

/** A model variable's description, by its name; none for a variable without one. */
export type DescribeVariable = (variable: string) => string | undefined;

/**
 * A line's name with its tip: every amount in the result is for the year,
 * then the line's variable as the model describes it, where it has one.
 */
export function LineName({
  line,
  describe,
}: {
  line: Pick<HouseholdLineChange, 'label' | 'variable'>;
  describe?: DescribeVariable;
}) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: spacing.xs }}>
      {line.label}
      <VariableInfoTip
        label={line.label}
        period="Per year"
        description={line.variable ? describe?.(line.variable) : undefined}
      />
    </span>
  );
}

/**
 * The taxes, credits and benefits of a household that a reform changes, each
 * once, with net income as their total. The last column is what each does to
 * net income, so it adds up: a tax that rises lowers net income. On a phone
 * it folds as PolicyValuesTable does.
 */
export default function HouseholdChangesTable({
  impact,
  countryId,
  describe,
  showExplanations = true,
}: {
  impact: FlagshipHouseholdImpact;
  /** The household tab already gives these notes in its summary. */
  showExplanations?: boolean;
  countryId: CountryId;
  /** A model variable's description, for the tip beside each line. */
  describe?: DescribeVariable;
}) {
  const { netIncome, changes, explanations } = impact;
  if (!explanations?.length && changes.length === 0 && Math.round(netIncome.change) === 0) {
    return (
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
        No change in this household&apos;s taxes or benefits.
      </Text>
    );
  }
  const total: HouseholdLineChange = {
    id: 'net_income',
    label: 'Net income',
    variable: 'household_net_income',
    baseline: netIncome.baseline,
    reform: netIncome.reform,
    effect: netIncome.change,
  };
  const amount = (value: number | null) => (value === null ? '—' : money(value, countryId));
  const table = (
    <GroupedTable label="What changes">
      <GroupedTableGroup label="Taxes and benefits" columns={COLUMNS} isFirst>
        {[...changes, total].map((line, index) => (
          <GroupedTableRow
            key={line.id}
            index={index}
            isTotal={line === total}
            name={
              <>
                <LineName line={line} describe={describe} />
                {/* On a phone both amounts fold under the name, as a policy's values do. */}
                {line.baseline !== null && line.reform !== null && (
                  <span
                    className={NARROW_ONLY}
                    style={{
                      marginTop: spacing.xs,
                      color: colors.text.secondary,
                      fontWeight: typography.fontWeight.normal,
                      fontVariantNumeric: 'tabular-nums',
                    }}
                  >
                    {amount(line.baseline)} → {amount(line.reform)}
                  </span>
                )}
              </>
            }
            values={[
              { text: amount(line.baseline), wideOnly: true },
              { text: amount(line.reform), wideOnly: true },
              { text: signedMoney(line.effect, countryId), color: effectColor(line.effect) },
            ]}
          />
        ))}
      </GroupedTableGroup>
    </GroupedTable>
  );
  return showExplanations ? (
    <>
      {explanations?.map((text) => (
        <Text key={text}>{text}</Text>
      ))}
      {table}
    </>
  ) : (
    table
  );
}
