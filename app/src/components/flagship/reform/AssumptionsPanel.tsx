import { useV3ModelAssumptions } from '@/hooks/useV3ModelAssumptions';
import {
  addDraftProvision,
  DraftReform,
  provisionFromSearchEntry,
  setDraftSavedDynamic,
} from '@/libs/draftReform';
import { focusProvision } from '@/libs/flagship/draftEditorFocus';
import { SAVED_DYNAMIC_NAME_MAX_LENGTH, UNTITLED_ASSUMPTIONS } from '@/libs/flagship/draftLabels';
import { ParameterSearchEntry } from '@/libs/parameterSearch';
import { useAssumptionsEditor } from './draftListEditor';
import DraftListSection from './DraftListSection';

interface AssumptionsPanelProps {
  draft: DraftReform;
  /** Put the cursor in the panel's search when it opens: the reader asked to add one. */
  autoFocus?: boolean;
}

/**
 * The run's model assumptions in Build, under the reform: the reform's
 * own section (DraftListSection) editing the draft's model assumptions
 * instead of its changes. The run bar's Save saves them with the reform.
 */
export default function AssumptionsPanel({ draft, autoFocus = false }: AssumptionsPanelProps) {
  const editor = useAssumptionsEditor();
  const { catalog: modelAssumptions } = useV3ModelAssumptions();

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

  return (
    <DraftListSection
      draft={draft}
      title="Model assumptions"
      naming={{
        name: draft.savedDynamic?.label ?? '',
        // The name the bar's Save saves them under.
        onRename: (label) =>
          setDraftSavedDynamic({
            ...(draft.savedDynamic?.id ? { id: draft.savedDynamic.id } : {}),
            label,
          }),
        prompt: UNTITLED_ASSUMPTIONS,
        placeholder: 'Name your assumptions',
        inputLabel: 'Assumptions name',
        renameLabel: 'Rename the assumptions',
        maxLength: SAVED_DYNAMIC_NAME_MAX_LENGTH,
      }}
      editor={editor}
      loader={editor.catalog.status === 'ready' ? null : editor.catalog}
      onPick={pick}
      autoFocusSearch={autoFocus}
    />
  );
}
