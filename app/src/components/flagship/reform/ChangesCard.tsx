/**
 * ChangesCard - Displays list of modified parameters with their changes
 */

import React from 'react';
import { IconTrash } from '@tabler/icons-react';
import { Badge, Button, Group, Stack, Text } from '@/components/ui';
import { colors, spacing } from '@/designTokens';
import { BESIDE_WIDTH } from './ListValueInput';

/**
 * Modified parameter with formatted changes for display
 */
export interface ModifiedParam {
  paramName: string;
  label: string;
  changes: Array<{
    index: number;
    period: string;
    /** The value as it reads; a list says what the change removes and adds, an option a row. */
    value: React.ReactNode;
  }>;
}

/**
 * Props for ChangesCard component
 */
export interface ChangesCardProps {
  modifiedParams: ModifiedParam[];
  isReadOnly?: boolean;
  onRemoveChange?: (paramName: string, changeIndex: number) => void;
}

/** A list's change and its button: as wide as the narrowest box of a list beside current law. */
const LIST_CHANGE_WIDTH = BESIDE_WIDTH;

export function ChangesCard({
  modifiedParams,
  isReadOnly = false,
  onRemoveChange,
}: ChangesCardProps) {
  if (modifiedParams.length === 0) {
    return null;
  }

  const canRemoveChanges = !isReadOnly && Boolean(onRemoveChange);
  const changes = modifiedParams.flatMap((param) =>
    param.changes.map((change) => ({
      ...change,
      paramName: param.paramName,
    }))
  );

  return (
    <div
      data-changes-card
      style={{
        background: colors.white,
        border: `1px solid ${colors.border.light}`,
        borderRadius: spacing.radius.feature,
        padding: spacing.lg,
      }}
    >
      <Group justify="space-between" style={{ marginBottom: spacing.sm }}>
        <Text size="sm" fw={600} style={{ color: colors.gray[700] }}>
          Changes for this parameter
        </Text>
        <Badge variant="secondary">{changes.length}</Badge>
      </Group>
      <Stack gap="xs">
        {changes.map((change) => {
          // A list's change takes a row for each option: the period and the
          // button sit by the first, and every change starts at one place.
          const isList = typeof change.value !== 'string';
          return (
            <Group
              key={`${change.paramName}-${change.index}`}
              justify="space-between"
              align={isList ? 'start' : 'center'}
              style={{
                padding: spacing.sm,
                background: colors.gray[50],
                borderRadius: spacing.radius.element,
              }}
            >
              <Text size="xs" style={{ color: colors.gray[600] }}>
                {change.period}
              </Text>
              <Group
                gap="xs"
                justify="space-between"
                align={isList ? 'start' : 'center'}
                wrap="nowrap"
                style={isList ? { width: LIST_CHANGE_WIDTH, maxWidth: '100%' } : undefined}
              >
                {/* A list waiting for its names, or without them, holds block elements: no <p>. */}
                <Text component="div" size="xs" fw={600} style={{ color: colors.primary[700] }}>
                  {change.value}
                </Text>
                {canRemoveChanges && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={`Remove ${change.period} change`}
                    onClick={() => onRemoveChange?.(change.paramName, change.index)}
                  >
                    <IconTrash size={12} />
                  </Button>
                )}
              </Group>
            </Group>
          );
        })}
      </Stack>
    </div>
  );
}
