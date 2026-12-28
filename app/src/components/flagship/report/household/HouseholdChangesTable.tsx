import {
  effectColor,
  money,
  signedMoney,
} from '@/components/flagship/report/household/householdMoney';
import {
  GroupedTable,
  GroupedTableGroup,
  GroupedTableRow,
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
  { heading: 'Change' },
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
  line: HouseholdLineChange;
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
 * The amounts of a household that a reform changes, in one table, so that
 * every number column stands over the same column in both of its groups: the
 * taxes and benefits that make up net income, with net income as their total,
 * then the credits and benefits within them. On a phone it folds as
 * PolicyValuesTable does.
 */
export default function HouseholdChangesTable({
  impact,
  countryId,
  describe,
}: {
  impact: FlagshipHouseholdImpact;
  countryId: CountryId;
  /** A model variable's description, for the tip beside each line. */
  describe?: DescribeVariable;
}) {
  const { netIncome, components, programs } = impact;
  const changes = Math.round(netIncome.change) !== 0;
  const amount = (value: number | null) => (value === null ? '—' : money(value, countryId));
  const total: HouseholdLineChange = {
    id: 'net_income',
    label: 'Net income',
    variable: 'household_net_income',
    baseline: netIncome.baseline,
    reform: netIncome.reform,
    change: netIncome.change,
    effect: netIncome.change,
  };
  const groups = [
    {
      label: 'Taxes and benefits',
      lines: components.length > 0 || changes ? [...components, total] : [],
    },
    { label: 'Credits and benefits', lines: programs },
  ].filter((group) => group.lines.length > 0);
  if (groups.length === 0) {
    return (
      <Text style={{ margin: 0, fontSize: typography.fontSize.sm, color: colors.text.secondary }}>
        No change in this household&apos;s taxes or benefits.
      </Text>
    );
  }
  return (
    <GroupedTable label="What changes">
      {groups.map(({ label, lines }, groupIndex) => (
        <GroupedTableGroup key={label} label={label} columns={COLUMNS} isFirst={groupIndex === 0}>
          {lines.map((line, index) => (
            <GroupedTableRow
              key={line.id}
              index={index}
              isTotal={line === total}
              name={
                <>
                  <LineName line={line} describe={describe} />
                  {/* On a phone both amounts fold under the name, as a policy's values do. */}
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
                </>
              }
              values={[
                { text: amount(line.baseline), wideOnly: true },
                { text: amount(line.reform), wideOnly: true },
                { text: signedMoney(line.change, countryId), color: effectColor(line.effect) },
              ]}
            />
          ))}
        </GroupedTableGroup>
      ))}
    </GroupedTable>
  );
}
