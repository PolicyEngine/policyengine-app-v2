import { useCallback, useEffect, useRef, useState } from 'react';
import { IconListTree, IconX } from '@tabler/icons-react';
import { useSelector } from 'react-redux';
import ParameterSearchBox from '@/components/flagship/ParameterSearchBox';
import PolicyBrowser from '@/components/flagship/policyBrowser/PolicyBrowser';
import V3PolicyBrowser from '@/components/flagship/policyBrowser/V3PolicyBrowser';
import ParametersStatus from '@/components/flagship/reform/ParametersStatus';
import { colors, spacing, typography } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useEnsureV3Parameters } from '@/hooks/useV3Parameters';
import { draftListOf, useDraftReform } from '@/libs/draftReform';
import { PHONE_QUERY } from '@/libs/flagship/viewport';
import { getStateLabels } from '@/libs/metadataUtils';
import { ParameterSearchEntry, properNodeLabel } from '@/libs/parameterSearch';
import { trackParameterSearchSelected } from '@/utils/analytics';
import { formatValue, getCurrentValue } from '@/utils/parameterValues';
import { useDraftListEditor } from './draftListEditor';

const SEARCH_PLACEHOLDERS: Record<string, string> = {
  us: 'Add a parameter — search by name, e.g. child tax credit',
  uk: 'Add a parameter — search by name, e.g. personal allowance',
};

/** Once the reform has a parameter, the bar says a reform takes more than one. */
const ANOTHER_PLACEHOLDERS: Record<string, string> = {
  us: 'Add another parameter — search by name, e.g. earned income tax credit',
  uk: 'Add another parameter — search by name, e.g. child benefit',
};

/** A phone's bar has no room for the example, so it only asks. */
const PHONE_PLACEHOLDER = 'Add a parameter';
const PHONE_ANOTHER_PLACEHOLDER = 'Add another parameter';

/** The model assumptions panel's bar: what a run assumes, not what a reform changes. */
const ASSUMPTION_PLACEHOLDERS: Record<string, string> = {
  us: 'Add a model assumption — search by name, e.g. income elasticity',
  uk: 'Add a model assumption — search by name, e.g. income elasticity',
};
const ANOTHER_ASSUMPTION_PLACEHOLDERS: Record<string, string> = {
  us: 'Add another model assumption — search by name, e.g. substitution elasticity',
  uk: 'Add another model assumption — search by name, e.g. substitution elasticity',
};
const PHONE_ASSUMPTION_PLACEHOLDER = 'Add a model assumption';
const PHONE_ANOTHER_ASSUMPTION_PLACEHOLDER = 'Add another model assumption';

/** No parameters to load values for: one array, so the loader sees no change. */
const NO_PATHS: readonly string[] = [];

interface AddParameterBarProps {
  onPick: (entry: ParameterSearchEntry) => void;
  autoFocus?: boolean;
  /**
   * The bar under the reform table: it asks for another parameter, and
   * its results and the policy tree open in the page's flow under it —
   * scrolled into view — rather than over the page.
   */
  inTable?: boolean;
  /** Text the search opens with; the bar opens active, its results showing. */
  initialQuery?: string;
}

/**
 * The one way to add to a reform: type to search, or open the policy
 * tree to browse. Results and the tree drop down over the page and get
 * out of the way the moment a parameter is picked — the reform below
 * stays the page.
 */
export default function AddParameterBar({
  onPick,
  autoFocus = false,
  inTable = false,
  initialQuery,
}: AddParameterBarProps) {
  const countryId = useCurrentCountry();
  // The reform's parameters, or the run's model assumptions. The policy
  // search is from the whole metadata on the v1 routes, the search file on
  // v2; memoized outside the component, so mounts don't rebuild the index.
  const editor = useDraftListEditor();
  const assumptions = editor.noun === 'assumption';
  const { catalog } = editor;
  const { entries, clusters, entriesByPath, addablePaths } = catalog;
  const searchIndex = catalog.index;
  const stateLabels = useSelector(getStateLabels);
  // Current-law values, for the parameters loaded so far on the v2 routes.
  const { parameters } = editor;
  // API v2's search file carries no values, so the policy parameters with
  // rows on screen load theirs (GET /v2/model-catalog/parameters); the
  // model assumptions' catalog holds its own. On the API v1 routes the
  // whole metadata holds every value already, and nothing loads.
  const [shownPaths, setShownPaths] = useState<readonly string[]>(NO_PATHS);
  const showEntries = useCallback((shown: readonly ParameterSearchEntry[]) => {
    // A breakdown's row stands for every state and shows no value of its own.
    const paths = shown.filter((entry) => !entry.jurisdictionCount).map((entry) => entry.path);
    // The search can hand over equal rows in a new list on every render
    // (results narrowed by a filter while the full search runs); keeping
    // the list held stops each one from rendering the bar again.
    setShownPaths((current) =>
      current.length === paths.length && current.every((path, index) => path === paths[index])
        ? current
        : paths
    );
  }, []);
  useEnsureV3Parameters(assumptions ? NO_PATHS : shownPaths);
  const draft = useDraftReform();
  const draftPaths = new Set(
    draft?.countryId === countryId ? draftListOf(draft, editor.list).map((p) => p.path) : []
  );

  const phone = useMediaQuery(PHONE_QUERY);
  // The assumptions panel's table can be empty: its bar asks for another once it has one.
  const another = assumptions ? inTable && draftPaths.size > 0 : inTable;
  const placeholder = assumptions
    ? phone
      ? another
        ? PHONE_ANOTHER_ASSUMPTION_PLACEHOLDER
        : PHONE_ASSUMPTION_PLACEHOLDER
      : (another ? ANOTHER_ASSUMPTION_PLACEHOLDERS : ASSUMPTION_PLACEHOLDERS)[countryId]
    : phone
      ? inTable
        ? PHONE_ANOTHER_PLACEHOLDER
        : PHONE_PLACEHOLDER
      : (inTable ? ANOTHER_PLACEHOLDERS : SEARCH_PLACEHOLDERS)[countryId];
  const treeName = assumptions ? 'the model assumptions tree' : 'the policy tree';

  const containerRef = useRef<HTMLDivElement>(null);
  // Results show while the bar is in use; a click elsewhere puts them away.
  const [active, setActive] = useState(autoFocus || !!initialQuery);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browsePath, setBrowsePath] = useState<string | null>(null);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setActive(false);
        setBrowseOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBrowseOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const valueFor = (path: string) => {
    // A list reads as how many options it holds: they don't fit a search result.
    const value = getCurrentValue(parameters?.[path]?.values);
    return value === undefined
      ? null
      : formatValue(value, entriesByPath.get(path)?.unit ?? null, countryId);
  };

  const pick = (entry: ParameterSearchEntry) => {
    onPick(entry);
    setActive(false);
    setBrowseOpen(false);
  };
  const addFromTree = (path: string) => {
    const entry = entriesByPath.get(path);
    if (entry) {
      pick(entry);
    }
  };

  // At the foot of the reform, what opens under the bar — results, the
  // policy tree — would start below the screen. When the bar grows, bring
  // it up so what opened has the room. Results arrive a moment after the
  // typing (the search runs in the background), so the growth, not the
  // keystroke, is the cue.
  useEffect(() => {
    const container = containerRef.current;
    if (!inTable || !container || typeof ResizeObserver === 'undefined') {
      return;
    }
    let height = container.offsetHeight;
    const observer = new ResizeObserver(() => {
      const next = container.offsetHeight;
      if (next > height + 40) {
        container.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
      }
      height = next;
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [inTable, entries.length]);

  // Until the index is in, the bar's place holds its loading (or failed) state.
  if (catalog.status !== 'ready') {
    return <ParametersStatus loader={catalog} />;
  }

  return (
    <div
      ref={containerRef}
      onFocus={() => setActive(true)}
      // Typing or clicking in a bar that kept focus brings results back too.
      onInputCapture={() => setActive(true)}
      onMouseDownCapture={() => setActive(true)}
      onBlur={(event) => {
        // Tabbing out puts the results away; clicks are handled above.
        const next = event.relatedTarget as Node | null;
        if (next && !containerRef.current?.contains(next)) {
          setActive(false);
        }
      }}
      // Over the page, its dropdowns float above what follows; in the
      // table, they are the page and pass under the run bar like it.
      style={{ position: 'relative', zIndex: inTable ? undefined : 10 }}
    >
      <ParameterSearchBox
        entries={entries}
        clusters={clusters}
        stateLabels={stateLabels}
        index={searchIndex}
        onSelect={(entry, searchPick) => {
          trackParameterSearchSelected({ countryId, ...searchPick });
          pick(entry);
        }}
        labelFor={(path) => {
          const label = catalog.labelFor(path);
          return label ? properNodeLabel(path, label) : null;
        }}
        backgroundSearch
        autoFocus={autoFocus || !!initialQuery}
        initialQuery={initialQuery}
        placeholder={placeholder}
        searchLabel={assumptions ? 'Search model assumptions' : undefined}
        resultsNoun={assumptions ? 'model assumptions' : undefined}
        contributedFilter={!assumptions}
        resultsInFlow={inTable}
        hideResults={!active || browseOpen}
        // Typing a query puts the policy tree away, so the results show in its place.
        onQueryChange={(query) => {
          if (query !== '') {
            setBrowseOpen(false);
          }
        }}
        // A breakdown by state is in the draft once any state's value is.
        inDraft={(path) =>
          draftPaths.has(path) || [...draftPaths].some((p) => p.startsWith(`${path}.`))
        }
        onOpenFolder={(path) => {
          setBrowsePath(path);
          setBrowseOpen(true);
        }}
        currentValueFor={(entry) => valueFor(entry.path)}
        onShownEntriesChange={showEntries}
        filterActions={
          <button
            type="button"
            onClick={() => setBrowseOpen((open) => !open)}
            aria-expanded={browseOpen}
            // As tall as the run bar's controls, and as wide as its row on a phone.
            className="tw:h-11 tw:cursor-pointer tw:border tw:border-border-light tw:bg-white tw:hover:border-border-medium tw:max-sm:w-full tw:max-sm:justify-center"
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: spacing.xs,
              padding: `0 ${spacing.md}`,
              borderRadius: spacing.radius.container,
              fontSize: typography.fontSize.sm,
              fontFamily: typography.fontFamily.primary,
              color: browseOpen ? colors.primary[700] : colors.text.secondary,
            }}
          >
            <IconListTree size={16} aria-hidden />
            Browse {treeName}
          </button>
        }
      />

      {browseOpen && (
        <div
          // The tree starts under the close button, so the button sits on the
          // panel and not over the corner of the tree's top-right card.
          className="tw:p-lg tw:pt-4xl"
          style={{
            ...(inTable
              ? { position: 'relative' as const }
              : { position: 'absolute' as const, top: '100%', left: 0, right: 0 }),
            marginTop: spacing.sm,
            maxHeight: '70vh',
            overflowY: 'auto',
            border: `1px solid ${colors.border.light}`,
            borderRadius: spacing.radius.feature,
            background: colors.gray[50],
            boxShadow: `0 ${spacing.sm} ${spacing['2xl']} ${colors.shadow.medium}`,
          }}
        >
          <button
            type="button"
            onClick={() => setBrowseOpen(false)}
            aria-label={`Close ${treeName}`}
            className="tw:cursor-pointer tw:bg-transparent tw:text-gray-500 tw:hover:bg-gray-100 tw:max-sm:size-10 tw:max-sm:items-center tw:max-sm:justify-center"
            style={{
              position: 'absolute',
              top: spacing.sm,
              right: spacing.sm,
              display: 'inline-flex',
              padding: spacing.xs,
              border: 'none',
              borderRadius: spacing.radius.container,
            }}
          >
            <IconX size={16} />
          </button>
          {editor.tree ? (
            // The model assumptions' own tree, whole: the category is small.
            <PolicyBrowser
              tree={editor.tree}
              heading="Browse the model assumptions tree"
              topLabel="All model assumptions"
              addablePaths={addablePaths}
              draftPaths={draftPaths}
              path={browsePath}
              onNavigate={setBrowsePath}
              onAdd={addFromTree}
              valueFor={valueFor}
            />
          ) : (
            <V3PolicyBrowser
              addablePaths={addablePaths}
              draftPaths={draftPaths}
              path={browsePath}
              onNavigate={setBrowsePath}
              onAdd={addFromTree}
              valueFor={valueFor}
            />
          )}
        </div>
      )}
    </div>
  );
}
