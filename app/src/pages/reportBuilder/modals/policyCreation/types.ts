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
 * Props for ChangesCard component
 */
export interface ChangesCardProps {
  modifiedParams: ModifiedParam[];
  isReadOnly?: boolean;
  onRemoveChange?: (paramName: string, changeIndex: number) => void;
}
