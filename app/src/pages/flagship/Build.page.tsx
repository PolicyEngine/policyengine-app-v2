import { useEffect, useId, useMemo, useState } from 'react';
import { useStore } from 'react-redux';
import AddParameterBar from '@/components/flagship/reform/AddParameterBar';
import AssumptionsPanel from '@/components/flagship/reform/AssumptionsPanel';
import DraftHeader, { DraftRunBar } from '@/components/flagship/reform/DraftHeader';
import DraftTable from '@/components/flagship/reform/DraftTable';
import HouseholdPanel from '@/components/flagship/reform/HouseholdPanel';
import ParametersStatus from '@/components/flagship/reform/ParametersStatus';
import WorkspaceLayout from '@/components/flagship/WorkspaceLayout';
import { Title } from '@/components/ui';
import { colors, spacing } from '@/designTokens';
import { useCurrentCountry } from '@/hooks/useCurrentCountry';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import { useEnsureV3Parameters, useLoadV3Parameters } from '@/hooks/useV3Parameters';
import { useV3SearchCatalog } from '@/hooks/useV3SearchCatalog';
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
 * and breakdown values. The table's last row adds another parameter
 * (search, or browse the policy tree); an empty draft asks for the first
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
  // The reform's parameters and search, which its title's arrow hides.
  const reformTitleId = useId();
  const [reformOpen, setReformOpen] = useState(true);
  // All of these belong to the draft they were set for: a new draft (another
  // startedAt) starts with its reform open and the assumptions panel closed.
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
      setReformOpen(true);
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
  // How many picks are waiting for their parameters to load. A load that
  // fails is retried first, so the wait can run to several seconds.
  const [picksLoading, setPicksLoading] = useState(0);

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
      // Shown, if it was hidden while the parameter loaded.
      setReformOpen(true);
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
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: spacing.xl,
          width: '100%',
          // An empty page centers its one question; a reform starts at the top.
          paddingTop: current ? spacing.lg : '16vh',
          paddingBottom: spacing['4xl'],
        }}
      >
        {current ? (
          <>
            {/* The sections stand well apart, each with its own title. */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: spacing['4xl'] }}>
              <section
                aria-labelledby={reformTitleId}
                style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}
              >
                <DraftHeader
                  draft={current}
                  titleId={reformTitleId}
                  open={reformOpen}
                  onToggle={() => setReformOpen((open) => !open)}
                />
                {loader ? (
                  <ParametersStatus
                    paths={current.provisions.map((provision) => provision.path)}
                    loader={loader}
                  />
                ) : (
                  // The next parameter is added under the reform, in its own
                  // block: a reform takes as many as it needs.
                  reformOpen && (
                    <DraftTable
                      draft={current}
                      addRow={<AddParameterBar onPick={pick} inTable />}
                    />
                  )
                )}
              </section>
              {showAssumptions && (
                <AssumptionsPanel
                  draft={current}
                  // Asked for to add one: the cursor waits in its search.
                  autoFocus={assumptionsAsked}
                />
              )}
              {/* A household report (API v2 routes): the household it runs on. */}
              {V3_API_ROUTES === 'v2' && current.population?.scope === 'household' && (
                <HouseholdPanel draft={current} choices={householdChoices} />
              )}
            </div>
            <DraftRunBar
              draft={current}
              onAddAssumptions={showAssumptions ? undefined : () => setAssumptionsAsked(true)}
              onHouseholdChosen={() => setHouseholdChoices((count) => count + 1)}
              // On the v1 routes the values come with the whole metadata, as before.
              currentLawUnavailable={
                draftParameters.waiting ||
                (V3_API_ROUTES === 'v2' && draftParameters.status === 'error')
              }
            />
          </>
        ) : (
          <>
            <Title order={1} style={{ letterSpacing: '-0.02em', textAlign: 'center' }}>
              Build a reform
            </Title>
            <AddParameterBar onPick={pick} autoFocus />
          </>
        )}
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
      </div>
    </WorkspaceLayout>
  );
}
