import { createContext, useContext, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useV3SearchCatalog, type V3SearchCatalog } from '@/hooks/useV3SearchCatalog';
import {
  removeDraftProvision,
  setDraftProvisionIntervals,
  withoutProvision,
  withProvisionIntervals,
  type DraftList,
  type DraftReform,
} from '@/libs/draftReform';
import type { RootState } from '@/store';
import type { ParameterTreeNode } from '@/types/metadata';
import type { ParameterMetadataCollection } from '@/types/metadata/parameterMetadata';

/**
 * Where the editor's writes go: the draft the table shows. Build writes the
 * browser's draft; the report's Adjust panel writes a draft of its own,
 * so editing a report never touches the reform left in Build.
 */
export interface DraftWriter {
  /** Sets a provision's dated changes, with the parameters of setDraftProvisionIntervals. */
  setIntervals: typeof setDraftProvisionIntervals;
  /** Removes a provision, with the parameters of removeDraftProvision. */
  remove: typeof removeDraftProvision;
}

/** The browser's draft, which Build edits and which outlasts the page. */
export const BROWSER_DRAFT_WRITER: DraftWriter = {
  setIntervals: setDraftProvisionIntervals,
  remove: removeDraftProvision,
};

/**
 * A draft kept in React state, for an editor that must leave the browser's
 * draft alone: the draft, a writer that edits it, and its setter. Each write
 * applies to the latest state, so several writes in one event (removing
 * each member of a breakdown, setting each member's growth) all take effect.
 */
export function useDraftInState(initial: DraftReform | (() => DraftReform)) {
  const [draft, setDraft] = useState<DraftReform>(initial);
  const writer = useMemo<DraftWriter>(
    () => ({
      setIntervals: (_countryId, provision, intervals, growth, timing, list) =>
        setDraft((latest) =>
          withProvisionIntervals(latest, provision, intervals, growth, timing, list)
        ),
      remove: (path, list) => setDraft((latest) => withoutProvision(latest, path, list)),
    }),
    []
  );
  return { draft, writer, setDraft };
}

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
  /** Writes the draft the table shows: the browser's, unless a provider gives another. */
  writer: DraftWriter;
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
  /** The values before any change: current law, or the model's default assumption. */
  baseline: string;
  /** The same, beside a changed value ("Baseline: 2,200"). */
  baselineBeside: string;
  /** The button that puts a value back to it. */
  reset: string;
  /** A value the reader set. */
  changedValue: string;
  /** The details' chart of a value's past and planned values. */
  history: string;
}

export const DRAFT_LIST_WORDS: Record<DraftListEditor['noun'], DraftListWords> = {
  parameter: {
    item: 'Parameter',
    baseline: 'Current law',
    baselineBeside: 'Baseline',
    reset: 'Reset to current law',
    changedValue: 'Your reform',
    history: 'historic values',
  },
  assumption: {
    item: 'Assumption',
    baseline: 'Default assumption',
    baselineBeside: 'Default assumption',
    reset: 'Reset to default assumption',
    changedValue: 'Your assumption',
    history: 'assumptions over time',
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
    () => ({
      list: 'provisions',
      noun: 'parameter',
      parameters,
      catalog,
      writer: BROWSER_DRAFT_WRITER,
    }),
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
      writer: BROWSER_DRAFT_WRITER,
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
