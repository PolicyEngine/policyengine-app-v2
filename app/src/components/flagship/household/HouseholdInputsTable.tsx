import {
  GroupedTable,
  GroupedTableGroup,
  GroupedTableRow,
} from '@/components/flagship/report/ReportTable';
import { SAVED_ITEM_SUMMARY_STYLE } from '@/components/flagship/SavedReformView';
import { Text } from '@/components/ui';
import { colors } from '@/designTokens';
import { reportYearLabel } from '@/libs/flagship/draftLabels';
import { householdPersonNameOf } from '@/libs/flagship/householdDescription';
import type { Household, HouseholdVariableEntry } from '@/models/Household';
import type { HouseholdFieldValue, HouseholdScalar } from '@/models/household/appTypes';
import { flattenForYear, isYearValueMap } from '@/models/household/utils';
import { capitalizeFirst } from '@/utils/parameterLabels';
import { displayValue } from '@/utils/parameterValues';
import type { VariableInfo } from '@/utils/VariableResolver';

/** One input of a household: what it is, and its value in the household's year. */
export interface HouseholdInputRow {
  key: string;
  /** The variable's label, such as "Employment income", or its name as words without one. */
  label: string;
  /**
   * The group it belongs to within the household, such as "Your tax unit";
   * none for the household's own, unless it has several households.
   */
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
 * year: the household was calculated with them all. A household with no year
 * gives its latest.
 */
function valuesToList(
  value: HouseholdFieldValue,
  householdYear: number | null
): { year?: string; value: HouseholdScalar }[] {
  const hasOnlyOtherYears =
    householdYear !== null && isYearValueMap(value) && !(String(householdYear) in value);
  return hasOnlyOtherYears
    ? Object.entries(value).map(([year, yearValue]) => ({ year, value: yearValue }))
    : [{ value: flattenForYear(value, householdYear) }];
}

/**
 * A key of the household model as words: "your first dependent" → "Your
 * first dependent", "employment_income" → "Employment income", and the
 * app's generated keys, "taxUnit1" → "Tax unit 1". Those start in lower
 * case, so a name someone typed, "DeShawn", keeps its own capitals.
 */
function readableKey(key: string): string {
  const isGeneratedKey = /^[a-z][A-Za-z0-9]*$/.test(key);
  const words = isGeneratedKey
    ? key.replace(
        /([a-z])([A-Z0-9])/g,
        (_match, before: string, after: string) => `${before} ${after.toLowerCase()}`
      )
    : key.replace(/_/g, ' ');
  return capitalizeFirst(words);
}

/** The household model's group kinds, as a group's name says them. */
const GROUP_KIND_NAMES: Record<string, string> = {
  households: 'household',
  taxUnits: 'tax unit',
  spmUnits: 'SPM unit',
  families: 'family',
  maritalUnits: 'marital unit',
  benunits: 'benefit unit',
};

/**
 * The group an input belongs to: its own key, which Build makes readable
 * ("your tax unit"), followed by its kind when the key doesn't say it, since
 * Build names the household and the SPM unit both "your household".
 */
function groupName(entityName: string, groupKey: string): string {
  const name = readableKey(groupKey);
  const kind = GROUP_KIND_NAMES[entityName] ?? readableKey(entityName).toLowerCase();
  return name.toLowerCase().includes(kind.toLowerCase()) ? name : `${name} (${kind})`;
}

/**
 * A household's inputs, grouped, ordered and named as Build's household
 * section sets them: "Household details", with the household's own, such as
 * its state, then those of the groups within it, such as the tax unit's
 * childcare; then each person's, under that person's name. A group with no
 * inputs is left out. Without `variables`, or for an input they lack, it is
 * named by its name in the model, with its stored value.
 */
export function householdInputGroups(
  household: Household,
  variables?: Record<string, VariableInfo>
): HouseholdInputGroup[] {
  const rowsOf = (
    ownerKey: string,
    entries: HouseholdVariableEntry[],
    unit?: string
  ): HouseholdInputRow[] =>
    entries.flatMap(({ name, value: stored }) =>
      valuesToList(stored, household.year)
        .filter(({ value }) => value !== undefined && value !== null)
        .map(({ year: otherYear, value }) => ({
          key: [ownerKey, name, otherYear].filter(Boolean).join(':'),
          // The model names most inputs in lower case; a reform's changes start with a capital.
          label: capitalizeFirst(variables?.[name]?.label || readableKey(name)),
          ...(unit && { unit }),
          ...(otherYear && { year: otherYear }),
          value: householdInputValue(value, variables?.[name], household.countryId),
        }))
    );
  const hasSeveralHouseholds = household.getHouseholdUnitCount() > 1;
  // The model lists the household itself first, then the groups within it.
  const details = household
    .getConfiguredGroupsWithVariables()
    .flatMap(({ entityName, groupName: groupKey, variables: entries }) =>
      rowsOf(
        `${entityName}:${groupKey}`,
        entries,
        entityName === 'households' && !hasSeveralHouseholds
          ? undefined
          : groupName(entityName, groupKey)
      )
    );
  const personNameOf = householdPersonNameOf(household.countryId);
  const people = household.getSortedPersonNames().map((personName) => ({
    key: `people:${personName}`,
    label: readableKey(personNameOf?.(personName) ?? personName),
    rows: rowsOf(`people:${personName}`, household.getPersonVariableEntries(personName)),
  }));
  return [{ key: 'household', label: 'Household details', rows: details }, ...people].filter(
    ({ rows }) => rows.length > 0
  );
}

/**
 * A household's inputs, read only, wherever app v3 shows them: "Household
 * details", then each person, each with its inputs' names and their values
 * in the household's year, in the table "What changes" has. An input of a
 * group within the household, such as its tax unit, names the group under
 * it, and a value of another year its year. A household with no people says
 * so.
 */
export default function HouseholdInputsTable({
  household,
  variables,
}: {
  household: Household;
  variables?: Record<string, VariableInfo>;
}) {
  if (household.isEmpty()) {
    return <Text style={SAVED_ITEM_SUMMARY_STYLE}>This household has no people.</Text>;
  }
  const valueHeading =
    household.year === null ? 'Value' : reportYearLabel(household.year, household.countryId);
  return (
    <GroupedTable label="Household inputs">
      {householdInputGroups(household, variables).map((group, groupIndex) => (
        <GroupedTableGroup
          key={group.key}
          label={group.label}
          columns={[{ heading: valueHeading }]}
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
