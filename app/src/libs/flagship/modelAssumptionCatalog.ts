import type { LoadedModelAssumptions } from '@/api/publicApi/catalogDynamicParameters';
import {
  createParameterSearchIndex,
  type ParameterSearchEntry,
  type ParameterSearchIndex,
} from '@/libs/parameterSearch';
import type { ParameterTreeNode } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/** Placeholder: the change that follows builds the category's tree and search. */

export interface ModelAssumptionCatalog {
  policyengineVersion: string | null;
  parameters: ParameterMetadataCollection;
  parameterIds: Record<string, string>;
  tree: ParameterTreeNode;
  entries: ParameterSearchEntry[];
  entriesByPath: Map<string, ParameterSearchEntry>;
  addablePaths: Set<string>;
  index: ParameterSearchIndex;
}

export function buildModelAssumptionCatalog(
  loaded: LoadedModelAssumptions
): ModelAssumptionCatalog {
  return {
    policyengineVersion: loaded.policyengineVersion,
    parameters: {},
    parameterIds: {},
    tree: { name: '', label: '', index: 0, children: [] },
    entries: [],
    entriesByPath: new Map(),
    addablePaths: new Set(),
    index: createParameterSearchIndex([]),
  };
}

export function filterModelAssumptions(
  _catalog: ModelAssumptionCatalog,
  _query: string
): ParameterSearchEntry[] {
  return [];
}
