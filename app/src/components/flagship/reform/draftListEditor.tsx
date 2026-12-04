import { createContext, useContext, useMemo } from 'react';
import { useSelector } from 'react-redux';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3SearchCatalog, type V3SearchCatalog } from '@/hooks/useV3SearchCatalog';
import type { DraftList } from '@/libs/draftReform';
import type { RootState } from '@/store';
import type { ParameterTreeNode } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/**
 * What Build's reform editor (its table, a row's details and the search
 * row under them) edits: the reform's changes, or the run's model
 * assumptions. Both use the same components; this says which list they
 * write to, which parameters they read, what their search offers and what
 * a row is called. The reform's changes are the default, so the editor
 * needs no provider for them.
 */
export interface DraftListEditor {
  list: DraftList;
  /** What a row is: a policy parameter, or a model assumption. */
  noun: 'parameter' | 'assumption';
  /**
   * Labels, units and current-law values of the parameters the list can
   * hold, with the growth indexes a value can move with.
   */
  parameters: ParameterMetadataCollection | null | undefined;
  /** What the search row offers, and the paths the list can take. */
  catalog: V3SearchCatalog;
  /**
   * The tree "Browse" opens, whole: the model assumptions'. None for the
   * policy tree, which the browser reads as the routes give it.
   */
  tree?: ParameterTreeNode;
}

const DraftListEditorContext = createContext<DraftListEditor | null>(null);

export const DraftListEditorProvider = DraftListEditorContext.Provider;

/** The list the editor around this component edits: the reform's changes unless a provider says otherwise. */
export function useDraftListEditor(): DraftListEditor {
  const provided = useContext(DraftListEditorContext);
  const parameters = useSelector((state: RootState) => state.metadata.parameters);
  const catalog = useV3SearchCatalog();
  const reform = useMemo<DraftListEditor>(
    () => ({ list: 'provisions', noun: 'parameter', parameters, catalog }),
    [parameters, catalog]
  );
  return provided ?? reform;
}

const NO_CLUSTERS: string[][] = [];

/**
 * The editor for the run's model assumptions: their own category (labels,
 * current law, search and tree), with the policy metadata under it for the
 * growth indexes an amount can move with.
 */
export function useAssumptionsEditor(): DraftListEditor {
  const { status, message, retry, catalog } = useV3ModelAssumptions();
  const policyParameters = useSelector((state: RootState) => state.metadata.parameters);
  return useMemo<DraftListEditor>(
    () => ({
      list: 'dynamics',
      noun: 'assumption',
      parameters: { ...policyParameters, ...catalog.parameters },
      catalog: {
        status,
        message,
        retry,
        entries: catalog.entries,
        index: catalog.index,
        entriesByPath: catalog.entriesByPath,
        addablePaths: catalog.addablePaths,
        clusters: NO_CLUSTERS,
        labelFor: (path) => catalog.parameters[path]?.label ?? null,
      },
      tree: catalog.tree,
    }),
    [status, message, retry, catalog, policyParameters]
  );
}
