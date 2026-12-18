import { describeChange } from '@/libs/flagship/draftLabels';
import type { ValuesList } from '@/types/subIngredients/valueInterval';
import { formatNameList, isNameList } from '@/utils/parameterValues';

/**
 * The words for the names in a list, such as the programs that make a
 * family eligible for SNAP. The model doesn't say which enum a list's
 * names come from, so a name's label is the first of these that exists:
 *
 * 1. The label the model's enum variables give the name, when every enum
 *    variable that holds all the list's names (in current law on any date,
 *    and in the reform) gives it the same label: "Undocumented" for
 *    `UNDOCUMENTED` in the ACA's ineligible immigration statuses.
 * 2. When no enum variable holds all of them, the variable's own label,
 *    for a name that is a variable: "Eligibility for TANF non-cash benefit".
 * 3. The code, unchanged. Codes stay where enums disagree: SNAP's lists of
 *    states hold codes such as `AZ`, which `state_name` calls "Arizona" and
 *    `state_code` calls "AZ".
 *
 * Both APIs give these words: a variable's `label`, and its enum values'
 * labels in `possibleValues`. Nothing else makes up words.
 */

/** An enum variable's values and their labels. */
type EnumLabels = ReadonlyMap<string, string>;

/** The metadata's variables, as both APIs shape them. */
type Variables = Record<string, any> | null | undefined;

const enumsByVariables = new WeakMap<object, EnumLabels[]>();

/** Every enum variable's labels by value, built once per variables object. */
export function enumVariableLabels(variables: Variables): EnumLabels[] {
  if (!variables) {
    return [];
  }
  const built = enumsByVariables.get(variables);
  if (built) {
    return built;
  }
  const enums = Object.values(variables).flatMap((variable) => {
    const possibleValues = variable?.possibleValues;
    if (!Array.isArray(possibleValues) || possibleValues.length === 0) {
      return [];
    }
    return [
      new Map(
        possibleValues
          .filter((option) => option && typeof option.value === 'string')
          .map((option) => [option.value as string, String(option.label ?? option.value)])
      ),
    ];
  });
  enumsByVariables.set(variables, enums);
  return enums;
}

/** Every name a list holds in current law on any date, then in the given lists. */
export function namesOfList(values: ValuesList | undefined | null, ...lists: unknown[]): string[] {
  const names = new Set<string>();
  for (const list of [...Object.values(values ?? {}), ...lists]) {
    if (isNameList(list)) {
      list.forEach((name) => names.add(name));
    }
  }
  return [...names];
}

/** A name's label, by the rule above, for a list holding `names`. */
export function nameLabeler(
  variables: Variables,
  names: readonly string[]
): (name: string) => string {
  const enums = enumVariableLabels(variables).filter((labels) =>
    names.every((name) => labels.has(name))
  );
  return (name) => {
    if (enums.length > 0) {
      const labels = new Set(enums.map((labelsOfEnum) => labelsOfEnum.get(name)));
      const [label] = [...labels];
      return labels.size === 1 && label ? label : name;
    }
    const variableLabel = variables?.[name]?.label;
    return typeof variableLabel === 'string' && variableLabel ? variableLabel : name;
  };
}

/** The words for one list's names. */
export interface ListWords {
  /** A name's label, or its code where the model gives none. */
  label: (name: string) => string;
  /** A list as text: each name's label once, comma-separated, or "None" when empty. */
  listText: (list: readonly string[]) => string;
  /** A change as text: "removes …; adds …", or "no change". */
  changeText: (baseline: unknown, value: unknown) => string;
}

/** The words for a list's names, given current law's dated values and the reform's lists. */
export function listWords(
  variables: Variables,
  values: ValuesList | undefined | null,
  ...reformLists: unknown[]
): ListWords {
  const label = nameLabeler(variables, namesOfList(values, ...reformLists));
  return {
    label,
    listText: (list) => formatNameList([...new Set(list)].map(label)),
    changeText: (baseline, value) => describeChange(baseline, value, String, label),
  };
}
