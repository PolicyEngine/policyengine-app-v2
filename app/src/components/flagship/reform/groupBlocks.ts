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
}

/**
 * A group's values as blocks of rows: a row for each member or, for a
 * schedule, each bracket's name over a row for its threshold and one for
 * its rate or amount.
 */
export function groupBlocks(
  { label, members, brackets }: ParameterGroup,
  parameters: ParameterMetadataCollection,
  rowFor: (value: GroupValue) => ParameterValueRow
): ParameterValueBlock[] {
  if (!brackets) {
    return [
      {
        key: 'values',
        rows: namedMembers(members).map((member) =>
          rowFor({ path: member.path, name: member.label })
        ),
      },
    ];
  }
  return brackets.rows.map((bracket) => {
    const bracketName = bracketRowName(bracket, label);
    return {
      key: `bracket ${bracket.index}`,
      heading: { name: bracketName },
      rows: brackets.fields
        .filter((field) => bracket.cells[field])
        .map((field) => {
          const path = bracket.cells[field];
          return rowFor({
            path,
            name: bracketColumnHeading(field, parameters[path]?.unit, path),
            bracketName,
          });
        }),
    };
  });
}
