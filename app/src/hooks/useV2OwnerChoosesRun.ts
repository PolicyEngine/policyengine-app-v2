import { useState } from 'react';
import type { FlagshipReportRecord } from '@/api/flagshipReportStore';
import { isAccountId } from '@/api/v2Associations';
import type { V2SaveCurrentRun } from '@/hooks/useV2SaveCurrentRun';

export interface UseV2OwnerChoosesRunInput {
  /** The reader's own saved report the link names; null for someone else's. */
  ownRecord: FlagshipReportRecord | null;
  /** The run the saved report shows as current. */
  currentRunId: string | null;
  /**
   * The run the page was opened at: the link's (`?run=`), else the saved
   * report's current run.
   */
  openedRunId: string | null;
  /** The run the link's `?run=` names; null when it names none. */
  linkRunId: string | null;
  /** The run whose results the page shows. */
  shownRunId: string | null | undefined;
  /** The report's run as read at the run shown, once read. */
  shownRun:
    | { id: string; status: 'pending' | 'running' | 'succeeded' | 'failed' }
    | null
    | undefined;
  /**
   * Opened at a run other than the current one, and not moved since by a
   * re-run: the page links back to the current results.
   */
  atOtherRun: boolean;
  saveCurrentRun: V2SaveCurrentRun;
}

/** What ReportRunNotices shows for a saved report whose owner chooses its current run. */
export interface OwnerChoosesRunNotices {
  /**
   * Whether the page links back to the current results: at another run,
   * and while it asks about a re-run's new run, even before the address
   * has moved there.
   */
  linksBack: boolean;
  ownerChoosesCurrentRun: boolean;
  newRunQuestion: { onYes: () => void; onNotNow: () => void; saving: boolean } | null;
  showOnLink: { onShowOnLink: () => void; saving: boolean } | null;
}

export interface V2OwnerChoosesRun {
  /** The owner's saved report in their account is flagged: its current run changes only when they choose. */
  ownerChoosesRun: boolean;
  /**
   * The run a re-run compares when it succeeds, to tell whether the owner
   * moved on meanwhile (useV2ReportPageRerun's `linkRunId`).
   */
  rerunLinkRunId: string | null;
  /** Where a re-run (or a first run) ends, once it has succeeded (useV2ReportPageRerun's `onSwitched`). */
  onRerunSwitched: (newRunId: string, options?: { leaveLink?: boolean }) => void;
  notices: OwnerChoosesRunNotices;
}

/**
 * A report page's handling of the owner's saved report whose current run
 * changes only when they choose (API v2 task D8 · 6's `owner_chooses_run`):
 * an author's or admin's user-report association, a team report, or a
 * reader's copy of one of those (Anthony's decisions of 2026-12-09 and
 * 2026-12-10). The economy and household report pages share it.
 *
 * Such a report never runs again by itself: each page leaves it out of its
 * automatic re-run (useV2ReportPageRerun's `automaticRerun`, with
 * `ownerChoosesRun`). A run a re-run (or a first run) ends on is saved as
 * the current run only when the report has none; otherwise the page moves
 * to the new run's own link (`?run=`) and asks once whether to show it on
 * the report's link. When the owner opened another run meanwhile, the
 * page stays there and asks nothing, and the new run is in the run
 * history. At another run that succeeded, the owner can make it current
 * ("Show this run on the link"); while the page asks about a re-run's new
 * run, the question's Yes takes that button's place (Anthony's decision
 * of 2026-12-10, 1A). A standard saved report is saved as before.
 */
export function useV2OwnerChoosesRun({
  ownRecord,
  currentRunId,
  openedRunId,
  linkRunId,
  shownRunId,
  shownRun,
  atOtherRun,
  saveCurrentRun,
}: UseV2OwnerChoosesRunInput): V2OwnerChoosesRun {
  const ownerChoosesRun = !!ownRecord?.ownerChoosesRun && isAccountId(ownRecord.id);
  // The new run a re-run moved the page to, which the page asks about
  // once: whether to show it on the link. "Not now" forgets it.
  const [newRunQuestion, setNewRunQuestion] = useState<string | null>(null);
  // Asked once: forgotten once its run is current, and once the page is
  // opened at another run (the move to the new run's own link keeps it).
  const [questionOpenedAt, setQuestionOpenedAt] = useState(openedRunId);
  if (questionOpenedAt !== openedRunId) {
    setQuestionOpenedAt(openedRunId);
    if (newRunQuestion && openedRunId !== newRunQuestion) {
      setNewRunQuestion(null);
    }
  }
  if (newRunQuestion && newRunQuestion === currentRunId) {
    setNewRunQuestion(null);
  }

  // A flagged report compares the run its link shows (its `?run=`, else
  // its current run), so an owner who makes another run current during a
  // re-run stays on it, as one who opens another run does.
  const rerunLinkRunId = ownerChoosesRun ? (linkRunId ?? currentRunId) : linkRunId;
  const onRerunSwitched = (newRunId: string, options?: { leaveLink?: boolean }) => {
    if (!ownerChoosesRun || !currentRunId || newRunId === currentRunId) {
      saveCurrentRun.save(newRunId, options);
      return;
    }
    if (options?.leaveLink) {
      return;
    }
    setNewRunQuestion(newRunId);
    saveCurrentRun.showRun(newRunId);
  };

  // The new run the page asks about: while it shows that run, the run isn't
  // current yet, and saving it hasn't failed (the failure says so instead).
  const questionRunId =
    ownerChoosesRun &&
    newRunQuestion &&
    shownRunId === newRunQuestion &&
    newRunQuestion !== currentRunId &&
    saveCurrentRun.failedRunId !== newRunQuestion
      ? newRunQuestion
      : null;
  // The run, opened by its link, that the owner can make current: one that
  // succeeded.
  const showOnLinkRunId =
    ownerChoosesRun &&
    atOtherRun &&
    !!openedRunId &&
    shownRun?.id === openedRunId &&
    shownRun.status === 'succeeded'
      ? openedRunId
      : null;

  return {
    ownerChoosesRun,
    rerunLinkRunId,
    onRerunSwitched,
    notices: {
      linksBack: atOtherRun || !!questionRunId,
      ownerChoosesCurrentRun: ownerChoosesRun && !!currentRunId,
      newRunQuestion: questionRunId
        ? {
            saving: saveCurrentRun.savingRunId === questionRunId,
            onYes: () => saveCurrentRun.save(questionRunId),
            onNotNow: () => setNewRunQuestion(null),
          }
        : null,
      showOnLink:
        showOnLinkRunId && !questionRunId
          ? {
              saving: saveCurrentRun.savingRunId === showOnLinkRunId,
              onShowOnLink: () => saveCurrentRun.save(showOnLinkRunId),
            }
          : null,
    },
  };
}
