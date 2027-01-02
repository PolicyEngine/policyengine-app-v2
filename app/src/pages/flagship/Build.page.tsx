import { useEffect, useMemo, useState } from 'react';
import { useStore } from 'react-redux';
import AddParameterBar from '@/components/flagship/reform/AddParameterBar';
import AssumptionsPanel from '@/components/flagship/reform/AssumptionsPanel';
import { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import HouseholdPanel from '@/components/flagship/reform/HouseholdPanel';
import ReformPanel from '@/components/flagship/reform/ReformPanel';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Title } from '@/components/ui';
import { useAppLocation } from '@/contexts/LocationContext';
import { colors, spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters, useLoadV3Parameters } from '@/hooks/useV3Parameters';
import { useV3SearchCatalog } from '@/hooks/useV3SearchCatalog';
import { cn } from '@/lib/utils';
import {
  addDraftProvision,
  provisionFromSearchEntry,
  resumeDraftFor,
  separateDraftDynamics,
  useDraftReform,
} from '@/libs/draftReform';
import { takeAssumptionsPanelRequest } from '@/libs/flagship/assumptionsPanelRequest';
import { focusProvision } from '@/libs/flagship/draftEditorFocus';
import { isDynamicParameter } from '@/libs/flagship/modelAssumptionCatalog';
import { V3_API_ROUTES } from '@/libs/flagship/v3ApiRoutes';
import { draftParameterNames, groupMemberPaths } from '@/libs/flagship/v3ParameterNames';
import { ParameterSearchEntry } from '@/libs/parameterSearch';
import { RootState } from '@/store';

/**
 * Build — the reform is the page.
 *
 * Its name sits at the top; the reform itself is a table, each
 * parameter's new value typed in place and opened up for year-by-year
 * and breakdown values. The search under the table adds another parameter
 * (or browse the policy tree); an empty draft asks for the first
 * in the middle of the page. Picking a parameter lands on its value, so
 * finding and setting it are one motion. The year, who the report runs
 * on and the run come last, in a bar that stays in view under the reform.
 */
export default function BuildPage() {
  const countryId = useCurrentCountry();
  const store = useStore<RootState>();
  const draft = useDraftReform();
  // Each country keeps its own draft: one set aside while another
  // country's was built comes back on its own country's page.
  useEffect(() => {
    resumeDraftFor(countryId);
  }, [countryId]);
  const current = draft && draft.countryId === countryId ? draft : null;
  // Until the index is in, the add bar has nothing to search and the
  // table can't group breakdowns (their members would show apart, then
  // merge), so the page waits on one loader rather than two. On the v2
  // routes it waits for the draft's parameters too (with their groups and
  // the indexes a value can grow with), which load together (see
  // useEnsureV3Parameters).
  const catalog = useV3SearchCatalog();
  const provisions = current?.provisions;
  const draftNames = useMemo(
    () => (provisions ? draftParameterNames(provisions, catalog.addablePaths, countryId) : []),
    [provisions, catalog.addablePaths, countryId]
  );
  const draftParameters = useEnsureV3Parameters(draftNames);
  const loader =
    catalog.status !== 'ready'
      ? catalog
      : draftParameters.status !== 'ready'
        ? draftParameters
        : null;
  // On the API v2 routes dynamic parameters are the draft's model
  // assumptions, out of the reform (the assumptions panel edits them): this
  // country's draft, kept from before that and holding them as changes,
  // moves them there, with their values, once the category has loaded.
  // Build does not wait for it. On v1 the category is empty, so nothing moves.
  const modelAssumptions = useV3ModelAssumptions();
  const isDynamic = (path: string) => isDynamicParameter(modelAssumptions.catalog, path);
  useEffect(() => {
    if (V3_API_ROUTES === 'v2' && modelAssumptions.status === 'ready') {
      separateDraftDynamics(
        (path) => isDynamicParameter(modelAssumptions.catalog, path),
        countryId
      );
    }
  }, [modelAssumptions.status, modelAssumptions.catalog, provisions, countryId]);
  // The model assumptions panel (API v2 routes): open while the draft has
  // model assumptions, once "Add model assumptions" asks for it, or when
  // the report page sent the reader here to add some. Emptied, it stays
  // open until the reader leaves Build.
  // Asked for (by the bar or the report page), its search takes the cursor.
  const [assumptionsAsked, setAssumptionsAsked] = useState(takeAssumptionsPanelRequest);
  const [assumptionsShown, setAssumptionsShown] = useState(false);
  // Both belong to the draft they were set for: a new draft (another
  // startedAt) starts with no panel, unless it holds model assumptions.
  // A draft that only arrives after the first render (read from storage)
  // is the same draft, not a new one. The oldest stored drafts don't say
  // when they were started, and any draft after one is a new one.
  const draftKey = current ? (current.startedAt ?? 'not recorded') : undefined;
  const [panelDraftKey, setPanelDraftKey] = useState(draftKey);
  if (draftKey !== undefined && draftKey !== panelDraftKey) {
    setPanelDraftKey(draftKey);
    if (panelDraftKey !== undefined) {
      setAssumptionsAsked(false);
      setAssumptionsShown(false);
    }
  }
  const showAssumptions =
    V3_API_ROUTES === 'v2' &&
    (assumptionsAsked || assumptionsShown || (current?.dynamics?.length ?? 0) > 0);
  // Set while rendering, so a draft that arrives already holding model
  // assumptions (from another tab) keeps its panel once they are removed.
  if (showAssumptions && !assumptionsShown) {
    setAssumptionsShown(true);
  }
  // How many times a household was chosen in the run bar's Population
  // menu, which the household section starts afresh for.
  const [householdChoices, setHouseholdChoices] = useState(0);
  const loadParameters = useLoadV3Parameters();
  const [pickError, setPickError] = useState<string | null>(null);
  // A search term from a link (Explore's program buttons: `?q=SNAP`),
  // read once, so the box opens on it.
  const { search } = useAppLocation();
  const [initialQuery] = useState(() => new URLSearchParams(search).get('q') ?? undefined);
  // How many picks are waiting for their parameters to load. A load that
  // fails is retried first, so the wait can run to several seconds.
  const [picksLoading, setPicksLoading] = useState(0);
  // Whether the run bar is saving the draft, or starting its report. The
  // save took the draft as it stood, so nothing may change it meanwhile.
  const [draftSaving, setDraftSaving] = useState(false);

  // A picked parameter joins the draft at current law, so on the v2
  // routes its values (and its group's) load first; on v1 they are in.
  const pick = (entry: ParameterSearchEntry) => {
    // The search offers none, as the policy editor takes no dynamic parameter.
    if (isDynamic(entry.path)) {
      setPickError(
        'That is a model assumption: add it under Model assumptions, not in the reform.'
      );
      return;
    }
    const add = () => {
      setPickError(null);
      addDraftProvision(
        countryId,
        provisionFromSearchEntry(entry, store.getState().metadata.parameters?.[entry.path]?.values),
        'manual'
      );
      focusProvision(entry.path);
    };
    const pending = loadParameters(groupMemberPaths(entry.path, catalog.addablePaths));
    if (pending) {
      setPickError(null);
      setPicksLoading((count) => count + 1);
      pending
        .then(add, () => setPickError('Could not load that parameter. Try picking it again.'))
        .finally(() => setPicksLoading((count) => count - 1));
    } else {
      add();
    }
  };

  return (
    <WorkspaceLayout>
      <div
        // The run bar under a reform is sticky, and a sticky element stays
        // within its parent's content box: scrolled to the end, it stops at
        // the end of this column, less the column's bottom padding. So with
        // a draft open the bar is the column's last child and the column
        // has no bottom padding. Its negative bottom margin, as large as the
        // scroll area's bottom padding (FlagshipShell's p-lg and sm:p-2xl,
        // the sizes of the bar's negative bottom), shortens the scroll
        // area's scrollable height by that padding, so at the end of
        // scrolling the column's bottom edge is the scroll area's bottom
        // edge: where the bar sits while the page scrolls.
        className={cn(current && 'tw:-mb-lg tw:sm:-mb-2xl')}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.xl,
          width: '100%',
          // An empty page centers its one question; a reform starts at the top.
          paddingTop: current ? spacing.lg : '16vh',
          paddingBottom: current ? 0 : spacing['4xl'],
        }}
      >
        {current ? (
          // Everything that edits the draft above the bar goes in here, so
          // a save locks it: no clicks, typing or keyboard focus. The
          // sections stand well apart, each with its own title.
          <div
            inert={draftSaving}
            className={cn(draftSaving && 'tw:opacity-50')}
            style={{ display: 'flex', flexDirection: 'column', gap: spacing['4xl'] }}
          >
            <ReformPanel
              draft={current}
              loader={loader}
              onPick={pick}
              initialQuery={initialQuery}
            />
            {showAssumptions && (
              <AssumptionsPanel
                draft={current}
                // Asked for to add one: the cursor waits in its search.
                autoFocus={assumptionsAsked}
              />
            )}
            {/* A household report (API v2 routes): the household it runs on. */}
            {V3_API_ROUTES === 'v2' && current.population?.scope === 'household' && (
              <HouseholdPanel draft={current} choices={householdChoices} saving={draftSaving} />
            )}
          </div>
        ) : (
          <>
            <Title order={1} style={{ letterSpacing: '-0.02em', textAlign: 'center' }}>
              Build a reform
            </Title>
            <AddParameterBar onPick={pick} autoFocus initialQuery={initialQuery} />
          </>
        )}
        {/* What a pick says while its parameter loads, or once it has failed:
            under the search on the empty page, and above the run bar, which
            must end the column, with a draft. They are the same children of
            the column in both, so a message showing while the page switches
            between them stays the same element, which a screen reader
            doesn't announce again. */}
        {picksLoading > 0 && (
          <p
            role="status"
            aria-label="Loading the parameter"
            style={{ margin: 0, textAlign: 'center', color: colors.text.secondary }}
          >
            Loading the parameter…
          </p>
        )}
        {pickError && (
          <p role="alert" style={{ margin: 0, textAlign: 'center' }}>
            {pickError}
          </p>
        )}
        {current && (
          <DraftRunBar
            draft={current}
            onAddAssumptions={showAssumptions ? undefined : () => setAssumptionsAsked(true)}
            onHouseholdChosen={() => setHouseholdChoices((count) => count + 1)}
            onSavingChange={setDraftSaving}
            currentLawUnavailable={
              // On the v1 routes the values come with the whole metadata, as before.
              draftParameters.waiting ||
              (V3_API_ROUTES === 'v2' && draftParameters.status === 'error') ||
              // A picked parameter still loading joins the draft once it is
              // in: a save started before then would leave it out.
              picksLoading > 0
            }
          />
        )}
      </div>
    </WorkspaceLayout>
  );
}
