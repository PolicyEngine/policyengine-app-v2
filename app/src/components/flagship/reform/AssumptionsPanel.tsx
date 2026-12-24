import { useId, useState } from 'react';
import { IconChevronDown, IconChevronRight, IconPencil } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { ErrorState } from '@/components/flagship/states';
import { Button, Popover, PopoverContent, PopoverTrigger } from '@/components/ui';
import { colors, spacing, typography } from '@/designTokens';
import { useV3SavedWork } from '@/hooks/useFlagshipStores';
import { savedDynamicQueryKeys, useSavedDynamicStore } from '@/hooks/useSavedDynamicStore';
import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  addDraftProvision,
  DraftReform,
  draftYear,
  provisionAdjusts,
  provisionFromSearchEntry,
  setDraftSavedDynamic,
} from '@/libs/draftReform';
import { focusProvision } from '@/libs/flagship/draftEditorFocus';
import {
  SAVED_DYNAMIC_NAME_MAX_LENGTH,
  savedAssumptionsName,
  UNTITLED_ASSUMPTIONS,
} from '@/libs/flagship/draftLabels';
import { dynamicValues, findMatchingSavedDynamic } from '@/libs/flagship/dynamicMatch';
import { dynamicsFromPolicy } from '@/libs/flagship/reportProvenance';
import { ParameterSearchEntry } from '@/libs/parameterSearch';
import type { SavedDynamic } from '@/types/ingredients/SavedDynamic';
import AddParameterBar from './AddParameterBar';
import { DraftListEditorProvider, useAssumptionsEditor } from './draftListEditor';
import DraftTable from './DraftTable';
import ParametersStatus from './ParametersStatus';

interface AssumptionsPanelProps {
  draft: DraftReform;
  /** Put the cursor in the panel's search when it opens: the reader asked to add one. */
  autoFocus?: boolean;
}

const SMALL_TEXT = { fontSize: typography.fontSize.sm, color: colors.text.secondary } as const;

/**
 * The run's model assumptions in Build: under the reform, the reform's
 * own table and search row editing the draft's model assumptions instead
 * of its changes (see DraftListEditor), so a row, its value and its
 * details work as the reform's do. Its header collapses it, names the
 * assumptions and loads saved ones; the run bar's Save saves them with
 * the reform.
 */
export default function AssumptionsPanel({ draft, autoFocus = false }: AssumptionsPanelProps) {
  const editor = useAssumptionsEditor();
  const { catalog: modelAssumptions } = useV3ModelAssumptions();
  const [open, setOpen] = useState(true);
  const titleId = useId();
  const dynamics = draft.dynamics ?? [];
  const choice = useSavedAssumptionsChoice(draft);
  const changed = dynamics.filter((dynamic) =>
    provisionAdjusts(dynamic, editor.parameters?.[dynamic.path]?.values)
  ).length;

  // An assumption joins the run at current law, its values already in with the category.
  const pick = (entry: ParameterSearchEntry) => {
    addDraftProvision(
      draft.countryId,
      provisionFromSearchEntry(entry, modelAssumptions.parameters[entry.path]?.values),
      'manual',
      undefined,
      'dynamics'
    );
    focusProvision(entry.path);
  };

  // The placeholders as well as the table speak of assumptions.
  const body = (
    <DraftListEditorProvider value={editor}>
      {editor.catalog.status === 'error' ? (
        <ErrorState title="Could not load the model assumptions" onRetry={editor.catalog.retry} />
      ) : editor.catalog.status !== 'ready' ? (
        <ParametersStatus paths={dynamics.map((dynamic) => dynamic.path)} loader={editor.catalog} />
      ) : (
        <DraftTable
          draft={draft}
          addRow={<AddParameterBar onPick={pick} inTable autoFocus={autoFocus} />}
        />
      )}
    </DraftListEditorProvider>
  );

  return (
    <section
      aria-labelledby={titleId}
      style={{ display: 'flex', flexDirection: 'column', gap: spacing.md }}
    >
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: spacing.sm,
        }}
      >
        <h2 style={{ margin: 0 }}>
          <button
            type="button"
            onClick={() => setOpen((current) => !current)}
            aria-expanded={open}
            aria-label={`${open ? 'Collapse' : 'Expand'} model assumptions`}
            className="tw:cursor-pointer tw:rounded-md tw:bg-transparent tw:hover:bg-gray-100 tw:max-sm:min-h-10"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: spacing.xs,
              marginLeft: `-${spacing.xs}`,
              padding: `2px ${spacing.xs}`,
              border: 'none',
              fontSize: typography.fontSize.lg,
              fontWeight: typography.fontWeight.semibold,
              fontFamily: typography.fontFamily.primary,
              color: colors.text.primary,
            }}
          >
            {open ? (
              <IconChevronDown size={18} aria-hidden style={{ color: colors.text.secondary }} />
            ) : (
              <IconChevronRight size={18} aria-hidden style={{ color: colors.text.secondary }} />
            )}
            <span id={titleId}>Model assumptions</span>
          </button>
        </h2>
        <AssumptionsName draft={draft} />
        {changed > 0 && <span style={SMALL_TEXT}>{changed} changed</span>}
        <div style={{ marginLeft: 'auto' }}>
          <SavedAssumptionsPicker choice={choice} />
        </div>
      </header>

      {/* Asked open or collapsed: "Load saved" is in the header either way. */}
      {choice.pendingChoice && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: spacing.sm,
            fontSize: typography.fontSize.sm,
            color: colors.text.primary,
          }}
        >
          <span>
            The values set here are not saved. Replace them with{' '}
            {savedAssumptionsName(choice.pendingChoice)}?
          </span>
          <Button size="sm" onClick={() => choice.apply(choice.pendingChoice!)}>
            Replace values
          </Button>
          <Button size="sm" variant="outline" onClick={choice.keepValues}>
            Keep these values
          </Button>
        </div>
      )}
      {open && body}
    </section>
  );
}

/**
 * The assumptions' name, as the reform's title takes its own: the name
 * with a pencil after it, opened to typing by a click. It is the name the
 * bar's Save saves them under.
 */
function AssumptionsName({ draft }: { draft: DraftReform }) {
  const [editing, setEditing] = useState(false);
  const label = draft.savedDynamic?.label ?? '';
  const named = label.trim().length > 0;
  const rename = (next: string) =>
    setDraftSavedDynamic({
      ...(draft.savedDynamic?.id ? { id: draft.savedDynamic.id } : {}),
      label: next,
    });

  if (editing) {
    return (
      <input
        // Opened by the reader's click: the cursor goes straight to the name.
        autoFocus
        value={label}
        maxLength={SAVED_DYNAMIC_NAME_MAX_LENGTH}
        onChange={(event) => rename(event.target.value)}
        onFocus={(event) => event.target.select()}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'Escape') {
            event.currentTarget.blur();
          }
        }}
        placeholder={UNTITLED_ASSUMPTIONS}
        aria-label="Assumptions name"
        className="tw:rounded-md tw:border tw:border-primary-500 tw:bg-white tw:focus:outline-none"
        style={{
          width: 240,
          maxWidth: '100%',
          padding: `2px ${spacing.sm}`,
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.primary,
          color: colors.text.primary,
        }}
      />
    );
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      aria-label="Rename the assumptions"
      title="Rename the assumptions"
      className="tw:group tw:cursor-pointer tw:rounded-md tw:border tw:border-transparent tw:hover:border-border-light tw:max-sm:min-h-10"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: spacing.xs,
        maxWidth: '100%',
        padding: `2px ${spacing.sm}`,
        background: 'transparent',
        textAlign: 'left',
        fontSize: typography.fontSize.sm,
        fontFamily: typography.fontFamily.primary,
        color: named ? colors.text.primary : colors.text.tertiary,
      }}
    >
      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {named ? label : 'Name these assumptions'}
      </span>
      <IconPencil
        size={14}
        aria-hidden
        className="tw:shrink-0 tw:text-gray-500 tw:group-hover:text-primary-700"
      />
    </button>
  );
}

/**
 * The saved model assumptions to load into the draft, and the question
 * asked before values no saved assumptions hold are replaced.
 */
function useSavedAssumptionsChoice(draft: DraftReform) {
  const { scope } = useV3SavedWork();
  const store = useSavedDynamicStore();
  const { catalog } = useV3ModelAssumptions();
  const list = useQuery({
    queryKey: savedDynamicQueryKeys.mine(scope, draft.countryId),
    queryFn: () => store.findMine(draft.countryId),
  });
  const [pendingChoice, setPendingChoice] = useState<SavedDynamic | null>(null);
  const year = draftYear(draft);
  const currentLaw = (path: string) => catalog.parameters[path]?.values;

  const apply = (saved: SavedDynamic) => {
    setPendingChoice(null);
    setDraftSavedDynamic(
      { ...(saved.id ? { id: saved.id } : {}), label: saved.label ?? '' },
      dynamicsFromPolicy(saved.parameters, catalog, String(year), draft.countryId)
    );
  };
  // Values no saved assumptions hold would be lost: replacing them asks first.
  const choose = (saved: SavedDynamic) => {
    const values = dynamicValues(draft.dynamics ?? [], currentLaw, year);
    const unsaved =
      values.length > 0 && !findMatchingSavedDynamic(list.data ?? [], values, currentLaw);
    if (unsaved) {
      setPendingChoice(saved);
    } else {
      apply(saved);
    }
  };

  return {
    list,
    chosenId: draft.savedDynamic?.id,
    pendingChoice,
    choose,
    apply,
    keepValues: () => setPendingChoice(null),
  };
}

type SavedAssumptionsChoice = ReturnType<typeof useSavedAssumptionsChoice>;

/** "Load saved": the reader's saved model assumptions, by name, less any archived. */
function SavedAssumptionsPicker({ choice }: { choice: SavedAssumptionsChoice }) {
  const [open, setOpen] = useState(false);
  const { list } = choice;
  const listed = list.data?.filter((saved) => !saved.archived);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="outline" aria-label="Load saved assumptions">
          Load saved
          <IconChevronDown size={14} aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="tw:w-72"
        style={{ fontFamily: typography.fontFamily.primary }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: spacing.sm }}>
          <span
            style={{
              fontSize: typography.fontSize.sm,
              fontWeight: typography.fontWeight.semibold,
              color: colors.text.primary,
            }}
          >
            Saved assumptions
          </span>
          {list.isPending && (
            <span role="status" style={SMALL_TEXT}>
              Loading your saved assumptions…
            </span>
          )}
          {list.isError && (
            <ErrorState
              compact
              title="Could not load your saved assumptions"
              onRetry={() => list.refetch()}
            />
          )}
          {listed && listed.length === 0 && (
            <span style={SMALL_TEXT}>
              {list.data && list.data.length > 0
                ? 'All your saved dynamics are archived. Bring one back under Archived in Your library.'
                : 'No saved assumptions yet. Save saves the ones set here under their name.'}
            </span>
          )}
          {listed && listed.length > 0 && (
            <ul
              aria-label="Saved assumptions"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: spacing.xs,
                margin: 0,
                padding: 0,
                listStyle: 'none',
              }}
            >
              {listed.map((saved) => (
                <li key={saved.id}>
                  <Button
                    size="sm"
                    variant={saved.id === choice.chosenId ? 'default' : 'ghost'}
                    aria-pressed={saved.id === choice.chosenId}
                    // Saved assumptions whose values could not be read have none to put in.
                    disabled={saved.parametersUnavailable}
                    onClick={() => {
                      setOpen(false);
                      choice.choose(saved);
                    }}
                    style={{ width: '100%', justifyContent: 'flex-start' }}
                  >
                    {savedAssumptionsName(saved)}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
