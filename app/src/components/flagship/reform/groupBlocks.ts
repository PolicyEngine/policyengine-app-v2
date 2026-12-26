import {
  bracketColumnHeading,
  bracketRowName,
  type ParameterGroup,
} from '@/libs/flagship/parameterGroups';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';
import {
  namedMembers,
  type ParameterValueBlock,
  type ParameterValueRow,
} from './ParameterValueRows';

/** One of a group's values: its parameter, what its row is called, and the bracket it is in. */
export interface GroupValue {
  path: string;
  name: string;
  bracketName?: string;
  /** What its box is called: as its row is, or a bracket's value by its own label. */
  boxName: string;
}

/** A group's values in the order its rows list them, each named as its row is. */
function groupValues(
  { label, members, brackets }: ParameterGroup,
  parameters: ParameterMetadataCollection
): GroupValue[] {
  if (!brackets) {
    return namedMembers(members).map(({ path, label: name }) => ({ path, name, boxName: name }));
  }
  return brackets.rows.flatMap((bracket) =>
    brackets.fields
      .filter((field) => bracket.cells[field])
      .map((field) => {
        const path = bracket.cells[field];
        const name = bracketColumnHeading(field, parameters[path]?.unit, path);
        return {
          path,
          name,
          bracketName: bracketRowName(bracket, label),
          boxName: members.find((member) => member.path === path)?.label ?? name,
        };
      })
  );
}

/** What each of a group's values is called in one row of text, by path: "Bracket 2 rate". */
export function groupValueNames(
  group: ParameterGroup,
  parameters: ParameterMetadataCollection
): Map<string, string> {
  return new Map(
    groupValues(group, parameters).map(({ path, name, bracketName }) => [
      path,
      bracketName ? `${bracketName} ${name.toLowerCase()}` : name,
    ])
  );
}

/**
 * A group's values as blocks of rows: a row for each member or, for a
 * schedule, each bracket's name over a row for its threshold and one for
 * its rate or amount.
 */
export function groupBlocks(
  group: ParameterGroup,
  parameters: ParameterMetadataCollection,
  rowFor: (value: GroupValue) => ParameterValueRow
): ParameterValueBlock[] {
  const values = groupValues(group, parameters);
  if (!group.brackets) {
    return [{ key: 'values', rows: values.map(rowFor) }];
  }
  return group.brackets.rows.map((bracket) => {
    const paths = Object.values(bracket.cells);
    return {
      key: `bracket ${bracket.index}`,
      heading: { name: bracketRowName(bracket, group.label) },
      rows: values.filter(({ path }) => paths.includes(path)).map(rowFor),
    };
  });
}
