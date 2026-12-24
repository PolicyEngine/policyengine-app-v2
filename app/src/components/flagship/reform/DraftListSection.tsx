import { useState, type ReactNode } from 'react';
import { draftListOf, type DraftReform } from '@/libs/draftReform';
import { useProvisionFocus } from '@/libs/flagship/draftEditorFocus';
import type { ParameterSearchEntry } from '@/libs/parameterSearch';
import AddParameterBar from './AddParameterBar';
import { DraftListEditorProvider, type DraftListEditor } from './draftListEditor';
import DraftSection, { type DraftSectionNaming } from './DraftSection';
import DraftTable from './DraftTable';
import ParametersStatus, { type ParametersLoader } from './ParametersStatus';

/**
 * One of the draft's lists of parameters as a section of Build: the
 * reform's changes, or the run's model assumptions. Both are this one
 * component, from the title to the search under the table; they differ
 * only in the title, the name and the list `editor` says they edit.
 *
 * It opens again for another draft, and when a parameter picked while it
 * was closed joins its list. While its parameters load, or fail to, that
 * shows open or closed.
 */
export default function DraftListSection({
  draft,
  title,
  naming,
  editor = null,
  loader,
  onPick,
  autoFocusSearch = false,
  action,
  notice,
}: {
  draft: DraftReform;
  title: string;
  naming: DraftSectionNaming;
  /** The list it edits, and the words for it: the reform's changes without one. */
  editor?: DraftListEditor | null;
  /** What the table waits on; null once it is all in. */
  loader: ParametersLoader | null;
  /** Adds the parameter picked in the search to the list. */
  onPick: (entry: ParameterSearchEntry) => void;
  /** Puts the cursor in the search when it first shows. */
  autoFocusSearch?: boolean;
  /** At the right of the header, open or closed. */
  action?: ReactNode;
  /** Under the header, open or closed: a question that waits for an answer. */
  notice?: ReactNode;
}) {
  const changes = draftListOf(draft, editor?.list ?? 'provisions');
  const [open, setOpen] = useState(true);
  // The oldest stored drafts don't say when they were started, and any
  // draft after one is another draft.
  const draftKey = draft.startedAt ?? 'not recorded';
  const pick = useProvisionFocus();
  const [shownFor, setShownFor] = useState({ draftKey, pick });
  if (shownFor.draftKey !== draftKey || shownFor.pick !== pick) {
    setShownFor({ draftKey, pick });
    const joined =
      pick !== shownFor.pick && changes.some((provision) => provision.path === pick?.path);
    if (joined || shownFor.draftKey !== draftKey) {
      setOpen(true);
    }
  }

  return (
    <DraftSection
      title={title}
      naming={naming}
      open={open}
      onToggle={() => setOpen((current) => !current)}
      action={action}
    >
      {notice}
      {/* The placeholders as well as the table use the list's own words. */}
      <DraftListEditorProvider value={editor}>
        {loader ? (
          <ParametersStatus paths={changes.map((provision) => provision.path)} loader={loader} />
        ) : (
          // The next one is added under the table, in its own block: a list
          // takes as many as it needs.
          open && (
            <DraftTable
              draft={draft}
              addRow={<AddParameterBar onPick={onPick} inTable autoFocus={autoFocusSearch} />}
            />
          )
        )}
      </DraftListEditorProvider>
    </DraftSection>
  );
}
