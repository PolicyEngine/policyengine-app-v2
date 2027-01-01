import { createContext, useContext, useMemo } from 'react';
import { useSelector } from 'react-redux';
import type { ParameterSearcher } from '@/hooks/useParameterSearch';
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

/** The words the editor's components use for a list's values. */
export interface DraftListWords {
  /** The table's first column: what a row is. */
  item: string;
  /** The table's accessible name. */
  items: string;
  /** The values before any change: current law, or the model's default value. */
  baseline: string;
  /** The button that puts a value back to it. */
  reset: string;
  /** A value the reader set. */
  changedValue: string;
  /** The details' chart of a value's past and planned values. */
  history: string;
  /** Said in the table's place when its parameters fail to load. */
  loadFailed: string;
}

export const DRAFT_LIST_WORDS: Record<DraftListEditor['noun'], DraftListWords> = {
  parameter: {
    item: 'Parameter',
    items: 'Parameters',
    baseline: 'Current law',
    reset: 'Reset to current law',
    changedValue: 'Your reform',
    history: 'historic values',
    loadFailed: 'Could not load the parameters',
  },
  assumption: {
    item: 'Assumption',
    items: 'Assumptions',
    baseline: 'Default value',
    reset: 'Reset to default value',
    changedValue: 'Your assumption',
    history: 'assumptions over time',
    loadFailed: 'Could not load the model assumptions',
  },
};

/**
 * The words for the list the editor around this component edits: the
 * reform's unless a provider says otherwise. Reads only the context, so
 * any component can use it, with or without a provider.
 */
export function useDraftListWords(): DraftListWords {
  return DRAFT_LIST_WORDS[useContext(DraftListEditorContext)?.noun ?? 'parameter'];
}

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

/**
 * The editor for the run's model assumptions: their own category (labels,
 * current law, search and tree), with the policy metadata under it for the
 * growth indexes an amount can move with.
 */
export function useAssumptionsEditor(): DraftListEditor {
  const { status, message, retry, catalog } = useV3ModelAssumptions();
  const policyParameters = useSelector((state: RootState) => state.metadata.parameters);
  // Searched on the page and in the search box's own worker: the category is small.
  const searcher = useMemo<ParameterSearcher>(
    () => ({ kind: 'index', index: catalog.index }),
    [catalog.index]
  );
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
        searcher,
        entriesByPath: catalog.entriesByPath,
        addablePaths: catalog.addablePaths,
        labelFor: (path) => catalog.parameters[path]?.label ?? null,
      },
      tree: catalog.tree,
    }),
    [status, message, retry, catalog, policyParameters, searcher]
  );
}
