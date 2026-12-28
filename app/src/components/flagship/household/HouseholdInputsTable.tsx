import {
  GroupedTable,
  GroupedTableGroup,
  GroupedTableRow,
} from '@/components/flagship/report/ReportTable';
import { colors } from '@/designTokens';
import { reportYearLabel } from '@/libs/flagship/draftLabels';
import { householdPersonNameOf } from '@/libs/flagship/householdDescription';
import type { Household, HouseholdVariableEntry } from '@/models/Household';
import type { HouseholdFieldValue, HouseholdScalar } from '@/models/household/appTypes';
import { isYearValueMap } from '@/models/household/utils';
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
  /** The value's year, when it isn't the household's: "2025". */
  year?: string;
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
 * An input's value in the household's year. One without a year holds in
 * every year, and one with none in this year gives each it has, with its
 * year: the household was calculated with them all.
 */
function valuesToList(
  value: HouseholdFieldValue,
  householdYear: string
): { year?: string; value: HouseholdScalar }[] {
  if (!isYearValueMap(value)) {
    return [{ value }];
  }
  return householdYear in value
    ? [{ value: value[householdYear] }]
    : Object.entries(value).map(([year, yearValue]) => ({ year, value: yearValue }));
}

/**
 * A saved household's own inputs, grouped, ordered and named as
 * Build's household section sets them: "Household details", with the
 * household's own, such as its state, then those of the groups within it,
 * such as the tax unit's childcare; then each person's, under that person's
 * name. A group with no inputs is left out. None for a household without a
 * year.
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
    unit?: string
  ): HouseholdInputRow[] =>
    entries.flatMap(({ name, value: stored }) =>
      valuesToList(stored, year)
        .filter(({ value }) => value !== undefined && value !== null)
        .map(({ year: otherYear, value }) => ({
          key: [ownerKey, name, otherYear].filter(Boolean).join(':'),
          // The model names most inputs in lower case; a reform's changes start with a capital.
          label: capitalizeFirst(variables?.[name]?.label || name),
          ...(unit && { unit }),
          ...(otherYear && { year: otherYear }),
          value: householdInputValue(value, variables?.[name], household.countryId),
        }))
    );
  // The model lists the household itself first, then the groups within it.
  const details = household
    .getConfiguredGroupsWithVariables()
    .flatMap(({ entityName, groupName, variables: entries }) =>
      rowsOf(
        `${entityName}:${groupName}`,
        entries,
        entityName === 'households' ? undefined : unitLabel(entityName, groupName)
      )
    );
  const personNameOf = householdPersonNameOf(household.countryId);
  const people = household.getSortedPersonNames().map((personName) => ({
    key: `people:${personName}`,
    label: capitalizeFirst(personNameOf?.(personName) ?? personName),
    rows: rowsOf(`people:${personName}`, household.getPersonVariableEntries(personName)),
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
 * household, such as its tax unit, names the group under it, and a value of
 * another year its year.
 */
export default function HouseholdInputsTable({
  household,
  variables,
}: {
  household: Household;
  variables?: Record<string, VariableInfo>;
}) {
  const yearLabel =
    household.year === null ? null : reportYearLabel(household.year, household.countryId);
  return (
    <GroupedTable label="Household inputs">
      {householdInputGroups(household, variables).map((group, groupIndex) => (
        <GroupedTableGroup
          key={group.key}
          label={group.label}
          columns={[{ heading: yearLabel }]}
          isFirst={groupIndex === 0}
        >
          {group.rows.map((input, index) => {
            const otherYear = input.year && reportYearLabel(input.year, household.countryId);
            const underLabel = [input.unit, otherYear].filter(Boolean).join(' · ');
            return (
              <GroupedTableRow
                key={input.key}
                index={index}
                name={
                  <>
                    <span style={{ display: 'block' }}>{input.label}</span>
                    {underLabel && (
                      <span style={{ display: 'block', color: colors.text.secondary }}>
                        {underLabel}
                      </span>
                    )}
                  </>
                }
                values={[{ text: input.value }]}
              />
            );
          })}
        </GroupedTableGroup>
      ))}
    </GroupedTable>
  );
}
