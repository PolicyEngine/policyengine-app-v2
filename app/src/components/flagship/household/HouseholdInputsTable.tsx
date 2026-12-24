import type { CSSProperties } from 'react';
import { colors, spacing, typography } from '@/designTokens';
import type { Household } from '@/models/Household';
import type { HouseholdScalar } from '@/models/household/appTypes';
import type { VariableInfo } from '@/utils/VariableResolver';

/** One input of a saved household: what it is, whose it is, and its value in the household's year. */
export interface HouseholdInputRow {
  key: string;
  /** The variable's label, such as "Employment income". */
  label: string;
  /** Whose input it is: a person ("You", "Your partner") or "Household". */
  whose: string;
  value: string;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  'currency-USD': '$',
  'currency-GBP': '£',
  'currency-EUR': '€',
};

/** A person as the household builder names them, capitalized: "you" is "You". */
/** Text that starts with a capital: "your partner" as "Your partner", "age" as "Age". */
function startWithCapital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** An input's value as a reader reads it: "$50,000", "30", "Yes", "California". */
export function householdInputValue(value: HouseholdScalar, variable?: VariableInfo): string {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  if (typeof value === 'number') {
    const symbol = variable?.unit ? CURRENCY_SYMBOLS[variable.unit] : undefined;
    if (variable?.unit === '/1') {
      return `${(value * 100).toLocaleString(undefined, { maximumFractionDigits: 2 })}%`;
    }
    const amount = Math.abs(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
    const sign = value < 0 ? '−' : '';
    return symbol ? `${sign}${symbol}${amount}` : `${sign}${amount}`;
  }
  const option = variable?.possibleValues?.find((possible) => possible.value === value);
  return option?.label ?? String(value);
}

/**
 * A saved household's own inputs in its year, as Build's household section
 * sets them: each person's, in the builder's order, then each group's
 * that sets any, such as the household's state or the tax unit's
 * childcare. None when its inputs have no year.
 */
export function householdInputRows(
  household: Household,
  variables?: Record<string, VariableInfo>
): HouseholdInputRow[] {
  if (household.year === null) {
    return [];
  }
  const year = String(household.year);
  const row = (whose: string, key: string, name: string, value: HouseholdScalar | undefined) =>
    value === undefined || value === null
      ? []
      : [
          {
            key,
            // The model names most inputs in lower case; a reform's changes start with a capital.
            label: startWithCapital(variables?.[name]?.label || name),
            whose,
            value: householdInputValue(value, variables?.[name]),
          },
        ];
  const people = household
    .getSortedPersonNames()
    .flatMap((personName) =>
      household
        .getPersonVariableEntries(personName)
        .flatMap(({ name }) =>
          row(
            startWithCapital(personName),
            `people:${personName}:${name}`,
            name,
            household.getPersonVariableAtYear(personName, name, year)
          )
        )
    );
  const groups = household
    .getConfiguredGroupsWithVariables()
    .flatMap(({ entityName, groupName, variables: entries }) =>
      entries.flatMap(({ name }) =>
        row(
          groupLabel(entityName, groupName),
          `${entityName}:${groupName}:${name}`,
          name,
          household.getGroupVariableAtYear(entityName, groupName, name, year)
        )
      )
    );
  return [...people, ...groups];
}

/** Each kind of group, as a group's name says it. */
const GROUP_KINDS: Record<string, string> = {
  households: 'household',
  taxUnits: 'tax unit',
  spmUnits: 'SPM unit',
  families: 'family',
  maritalUnits: 'marital unit',
  benunits: 'benefit unit',
};

/**
 * Whose a group's input is: the group's own name ("Your tax unit"),
 * followed by its kind when the name doesn't say it, since the builder
 * names the household and the SPM unit both "your household".
 */
function groupLabel(entityName: string, groupName: string): string {
  const name = startWithCapital(groupName.replace(/_/g, ' '));
  const kind = GROUP_KINDS[entityName] ?? entityName;
  return name.toLowerCase().includes(kind.toLowerCase()) ? name : `${name} (${kind})`;
}

const headerCell: CSSProperties = {
  padding: `0 0 ${spacing.sm}`,
  fontSize: typography.fontSize.xs,
  fontWeight: typography.fontWeight.medium,
  color: colors.text.secondary,
  whiteSpace: 'nowrap',
  borderBottom: `1px solid ${colors.border.light}`,
};

const bodyCell: CSSProperties = {
  padding: `${spacing.md} 0`,
  verticalAlign: 'top',
  borderBottom: `1px solid ${colors.border.light}`,
};

/**
 * A saved household's inputs, read only, as a saved reform's page shows
 * its changes: each input's name, whose it is under it, and its value in
 * the household's year.
 */
export default function HouseholdInputsTable({
  household,
  variables,
}: {
  household: Household;
  variables?: Record<string, VariableInfo>;
}) {
  const rows = householdInputRows(household, variables);
  return (
    <table
      aria-label="Household inputs"
      style={{
        width: '100%',
        borderCollapse: 'collapse',
        fontFamily: typography.fontFamily.primary,
      }}
    >
      <thead>
        <tr style={{ backgroundColor: 'transparent' }}>
          <th scope="col" style={{ ...headerCell, textAlign: 'left' }}>
            Input
          </th>
          <th scope="col" style={{ ...headerCell, textAlign: 'right' }}>
            {household.year ?? 'Value'}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((input) => (
          <tr key={input.key} style={{ backgroundColor: 'transparent' }}>
            <th
              scope="row"
              style={{ ...bodyCell, textAlign: 'left', fontWeight: typography.fontWeight.normal }}
            >
              <span
                style={{
                  display: 'block',
                  fontSize: typography.fontSize.sm,
                  color: colors.text.primary,
                }}
              >
                {input.label}
              </span>
              <span
                style={{
                  display: 'block',
                  fontSize: typography.fontSize.sm,
                  color: colors.text.secondary,
                }}
              >
                {input.whose}
              </span>
            </th>
            <td
              style={{
                ...bodyCell,
                textAlign: 'right',
                fontSize: typography.fontSize.sm,
                color: colors.text.primary,
                whiteSpace: 'nowrap',
              }}
            >
              {input.value}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
