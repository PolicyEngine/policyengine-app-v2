import {
  GroupedTable,
  GroupedTableGroup,
  GroupedTableRow,
} from '@/components/flagship/report/ReportTable';
import { colors } from '@/designTokens';
import { householdPersonNameOf } from '@/libs/flagship/householdDescription';
import type { Household, HouseholdVariableEntry } from '@/models/Household';
import type { HouseholdScalar } from '@/models/household/appTypes';
import { capitalizeFirst } from '@/utils/parameterLabels';
import { displayValue } from '@/utils/parameterValues';
import type { VariableInfo } from '@/utils/VariableResolver';

/** One input of a saved household: what it is, and its value in the household's year. */
export interface HouseholdInputRow {
  key: string;
  /** The variable's label, such as "Employment income". */
  label: string;
  /** The group it belongs to within the household, such as "Your tax unit"; none for the household's own. */
  unit?: string;
  value: string;
}

/** The inputs a household's table lists under one heading. */
export interface HouseholdInputGroup {
  key: string;
  /** "Household details", or a person: "You", "Your partner", "Your first dependent". */
  label: string;
  rows: HouseholdInputRow[];
}

/**
 * An input's value as a reader reads it: a yes/no input as "Yes" or "No"
 * (Anthony, 2026-12-25), a choice as its option's label ("California"),
 * and anything else as the app writes every value, as on a saved
 * reform's page ("$50,000", "30", "12.5%").
 */
export function householdInputValue(
  value: HouseholdScalar,
  variable?: VariableInfo,
  countryId?: string
): string {
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  const option = variable?.possibleValues?.find((possible) => possible.value === value);
  return option?.label ?? displayValue(value, variable?.unit ?? null, countryId);
}

/**
 * A saved household's own inputs in its year, grouped, ordered and named as
 * Build's household section sets them: "Household details", with the
 * household's own, such as its state, then those of the groups within it,
 * such as the tax unit's childcare; then each person's, under that person's
 * name. A group with no inputs is left out. None when the household's
 * inputs have no year.
 */
export function householdInputGroups(
  household: Household,
  variables?: Record<string, VariableInfo>
): HouseholdInputGroup[] {
  if (household.year === null) {
    return [];
  }
  const year = String(household.year);
  const rowsOf = (
    ownerKey: string,
    entries: HouseholdVariableEntry[],
    valueOf: (name: string) => HouseholdScalar | undefined,
    unit?: string
  ): HouseholdInputRow[] =>
    entries.flatMap(({ name }) => {
      const value = valueOf(name);
      return value === undefined || value === null
        ? []
        : [
            {
              key: `${ownerKey}:${name}`,
              // The model names most inputs in lower case; a reform's changes start with a capital.
              label: capitalizeFirst(variables?.[name]?.label || name),
              ...(unit && { unit }),
              value: householdInputValue(value, variables?.[name], household.countryId),
            },
          ];
    });
  // The model lists the household itself first, then the groups within it.
  const details = household
    .getConfiguredGroupsWithVariables()
    .flatMap(({ entityName, groupName, variables: entries }) =>
      rowsOf(
        `${entityName}:${groupName}`,
        entries,
        (name) => household.getGroupVariableAtYear(entityName, groupName, name, year),
        entityName === 'households' ? undefined : unitLabel(entityName, groupName)
      )
    );
  const personNameOf = householdPersonNameOf(household.countryId);
  const people = household.getSortedPersonNames().map((personName) => ({
    key: `people:${personName}`,
    label: capitalizeFirst(personNameOf?.(personName) ?? personName),
    rows: rowsOf(`people:${personName}`, household.getPersonVariableEntries(personName), (name) =>
      household.getPersonVariableAtYear(personName, name, year)
    ),
  }));
  return [{ key: 'household', label: 'Household details', rows: details }, ...people].filter(
    ({ rows }) => rows.length > 0
  );
}

/** Each kind of group within a household, as a group's name says it. */
const UNIT_KINDS: Record<string, string> = {
  taxUnits: 'tax unit',
  spmUnits: 'SPM unit',
  families: 'family',
  maritalUnits: 'marital unit',
  benunits: 'benefit unit',
};

/**
 * The group an input belongs to: the group's own name ("Your tax unit"),
 * followed by its kind when the name doesn't say it, since the builder
 * names the household and the SPM unit both "your household".
 */
function unitLabel(entityName: string, groupName: string): string {
  const name = capitalizeFirst(groupName.replace(/_/g, ' '));
  const kind = UNIT_KINDS[entityName] ?? entityName;
  return name.toLowerCase().includes(kind.toLowerCase()) ? name : `${name} (${kind})`;
}

/**
 * A saved household's inputs, read only: "Household details", then each
 * person, each with its inputs' names and their values in the household's
 * year, in the table "What changes" has. An input of a group within the
 * household, such as its tax unit, names the group under it.
 */
export default function HouseholdInputsTable({
  household,
  variables,
}: {
  household: Household;
  variables?: Record<string, VariableInfo>;
}) {
  return (
    <GroupedTable label="Household inputs">
      {householdInputGroups(household, variables).map((group, groupIndex) => (
        <GroupedTableGroup
          key={group.key}
          label={group.label}
          columns={[{ heading: household.year }]}
          isFirst={groupIndex === 0}
        >
          {group.rows.map((input, index) => (
            <GroupedTableRow
              key={input.key}
              index={index}
              name={
                <>
                  <span style={{ display: 'block' }}>{input.label}</span>
                  {input.unit && (
                    <span style={{ display: 'block', color: colors.text.secondary }}>
                      {input.unit}
                    </span>
                  )}
                </>
              }
              values={[{ text: input.value }]}
            />
          ))}
        </GroupedTableGroup>
      ))}
    </GroupedTable>
  );
}
