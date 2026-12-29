import { setDraftLabel, type DraftReform } from '@/libs/draftReform';
import { UNTITLED_REFORM } from '@/libs/flagship/draftLabels';
import type { ParameterSearchEntry } from '@/libs/parameterSearch';
import DraftListSection from './DraftListSection';
import type { ParametersLoader } from './ParametersStatus';

/** The reform in Build: its name, its changes and the search that adds to them. */
export default function ReformPanel({
  draft,
  loader,
  onPick,
}: {
  draft: DraftReform;
  /** What the reform's table waits on; null once it is all in. */
  loader: ParametersLoader | null;
  onPick: (entry: ParameterSearchEntry) => void;
}) {
  return (
    <DraftListSection
      draft={draft}
      title="Reform"
      naming={{
        name: draft.label,
        onRename: setDraftLabel,
        // Unnamed, it reads as its saved reform, and a report of it, will be called.
        prompt: UNTITLED_REFORM,
        placeholder: 'Name your reform',
        inputLabel: 'Reform name',
        renameLabel: 'Rename the reform',
      }}
      loader={loader}
      onPick={onPick}
    />
  );
}
