/**
 * Modified parameter with formatted changes for display
 */
export interface ModifiedParam {
  paramName: string;
  label: string;
  changes: Array<{
    index: number;
    period: string;
    value: string;
  }>;
}

/**
 * Props for PolicyCreationHeader component
 */
export interface PolicyCreationHeaderProps {
  policyLabel: string;
  isEditingLabel: boolean;
  modificationCount: number;
  onLabelChange: (label: string) => void;
  onEditingChange: (editing: boolean) => void;
  onClose: () => void;
}

/**
 * Props for ChangesCard component
 */
export interface ChangesCardProps {
  modifiedParams: ModifiedParam[];
  isReadOnly?: boolean;
  onRemoveChange?: (paramName: string, changeIndex: number) => void;
}
