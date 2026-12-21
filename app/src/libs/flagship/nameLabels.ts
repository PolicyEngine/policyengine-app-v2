import type { ValuesList } from '@/types/subIngredients/valueInterval';
import { isNameList } from '@/utils/parameterValues';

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

/** Options shown together, an option a row after a dot (see BulletedLists). */
export interface NameBlock {
  /** What they are, such as "Removed"; a list on its own has none. Blocks in a row share theirs. */
  heading?: string;
  /** The list they belong to, where several lists show together. */
  listName?: string;
  /** Each option's label. */
  labels: string[];
}

/** What a change takes out of a list, and what it puts in. */
export const CHANGE_HEADINGS = { removed: 'Removed', added: 'Added' } as const;
/** Said for a list with no options. */
export const NO_OPTIONS = 'None';
/** Said where a reform leaves a list as current law has it. */
export const NO_CHANGE = 'No change';

/** The heading a block shows: none where the block before it already shows the same one. */
export function shownHeading(blocks: readonly NameBlock[], index: number): string | undefined {
  const { heading } = blocks[index];
  return index > 0 && blocks[index - 1].heading === heading ? undefined : heading;
}

/** Blocks as text, for hover text and labels, which hold no elements: an option a row after a dot. */
export function blocksText(blocks: readonly NameBlock[]): string {
  return blocks
    .flatMap(({ heading, listName, labels }, index) => [
      shownHeading(blocks, index),
      listName && `${listName}:`,
      ...labels.map((label) => `• ${label}`),
      !heading && labels.length === 0 && NO_OPTIONS,
    ])
    .filter(Boolean)
    .join('\n');
}

/** The words for one list's names. */
export interface ListWords {
  /** A name's label, or its code where the model gives none. */
  label: (name: string) => string;
  /** A list's options: each name's label, once for each name. */
  labels: (list: readonly string[]) => string[];
  /**
   * What a change takes out of a list ("Removed") and puts in ("Added"),
   * each block only where it holds a name. Empty for no change, or where
   * either is no list.
   */
  change: (baseline: unknown, value: unknown) => NameBlock[];
}

/** The words for a list's names, given current law's dated values and the reform's lists. */
export function listWords(
  variables: Variables,
  values: ValuesList | undefined | null,
  ...reformLists: unknown[]
): ListWords {
  const label = nameLabeler(variables, namesOfList(values, ...reformLists));
  // A list can hold a name twice; a reader needs it once.
  const labels = (list: readonly string[]) => [...new Set(list)].map(label);
  return {
    label,
    labels,
    change: (baseline, value) => {
      if (!isNameList(baseline) || !isNameList(value)) {
        return [];
      }
      return [
        {
          heading: CHANGE_HEADINGS.removed,
          labels: labels(baseline.filter((name) => !value.includes(name))),
        },
        {
          heading: CHANGE_HEADINGS.added,
          labels: labels(value.filter((name) => !baseline.includes(name))),
        },
      ].filter((block) => block.labels.length > 0);
    },
  };
}
